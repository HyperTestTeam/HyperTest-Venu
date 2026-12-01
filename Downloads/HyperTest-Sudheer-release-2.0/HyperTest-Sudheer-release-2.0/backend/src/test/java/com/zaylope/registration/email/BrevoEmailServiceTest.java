package com.zaylope.registration.email;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import com.sun.net.httpserver.HttpServer;
import com.zaylope.registration.config.BrevoProperties;
import com.zaylope.registration.verification.VerificationDeliveryUnavailableException;
import com.zaylope.registration.verification.VerificationDeliveryUnavailableException.Reason;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

class BrevoEmailServiceTest {

	private static final ObjectMapper OBJECT_MAPPER = new ObjectMapper();
	private static final String TEST_API_KEY = "xkeysib-test-secret-key-do-not-log";
	private static final String TEST_SENDER_EMAIL = "hypproject70@gmail.com";
	private static final String TEST_SENDER_NAME = "Hypertest-1";

	private static BrevoProperties validProperties(String apiUrl) {
		return new BrevoProperties(
				apiUrl,
				TEST_API_KEY,
				TEST_SENDER_EMAIL,
				TEST_SENDER_NAME,
				Duration.ofSeconds(2),
				Duration.ofSeconds(3));
	}

	@Test
	void sendsTransactionalEmailWithExpectedBrevoRestRequestAndHeaders() throws Exception {
		AtomicReference<String> capturedMethod = new AtomicReference<>();
		AtomicReference<String> capturedPath = new AtomicReference<>();
		AtomicReference<String> capturedApiKey = new AtomicReference<>();
		AtomicReference<String> capturedContentType = new AtomicReference<>();
		AtomicReference<String> capturedAccept = new AtomicReference<>();
		AtomicReference<String> capturedBody = new AtomicReference<>();

		HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
		server.createContext("/v3/smtp/email", exchange -> {
			capturedMethod.set(exchange.getRequestMethod());
			capturedPath.set(exchange.getRequestURI().getPath());
			capturedApiKey.set(exchange.getRequestHeaders().getFirst("api-key"));
			capturedContentType.set(exchange.getRequestHeaders().getFirst("content-type"));
			capturedAccept.set(exchange.getRequestHeaders().getFirst("accept"));
			capturedBody.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8));

			byte[] responseBytes = "{\"messageId\":\"<msg-123@brevo.test>\"}".getBytes(StandardCharsets.UTF_8);
			exchange.getResponseHeaders().add("Content-Type", "application/json");
			exchange.sendResponseHeaders(201, responseBytes.length);
			exchange.getResponseBody().write(responseBytes);
			exchange.close();
		});
		server.start();

		Logger logger = (Logger) LoggerFactory.getLogger(BrevoEmailService.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			String url = "http://127.0.0.1:" + server.getAddress().getPort() + "/v3/smtp/email";
			BrevoEmailService service = new BrevoEmailService(validProperties(url), OBJECT_MAPPER);
			String recipient = "applicant.secret@example.com";
			String otpMessage = "Your six-digit verification code is 654321.";

			service.sendEmail(recipient, "Your ZAYLOPE verification code", otpMessage);

			assertEquals("POST", capturedMethod.get());
			assertEquals("/v3/smtp/email", capturedPath.get());
			assertEquals(TEST_API_KEY, capturedApiKey.get());
			assertEquals("application/json", capturedContentType.get());
			assertEquals("application/json", capturedAccept.get());

			JsonNode json = OBJECT_MAPPER.readTree(capturedBody.get());
			assertEquals(TEST_SENDER_NAME, json.path("sender").path("name").asText());
			assertEquals(TEST_SENDER_EMAIL, json.path("sender").path("email").asText());
			assertEquals(1, json.path("to").size());
			assertEquals(recipient, json.path("to").get(0).path("email").asText());
			assertEquals("Your ZAYLOPE verification code", json.path("subject").asText());
			assertEquals(otpMessage, json.path("textContent").asText());

			String combinedLogs = appender.list.stream()
					.map(ILoggingEvent::getFormattedMessage)
					.reduce("", (a, b) -> a + "\n" + b);
			assertTrue(combinedLogs.contains("status=201"));
			assertFalse(combinedLogs.contains(TEST_API_KEY));
			assertFalse(combinedLogs.contains(recipient));
			assertFalse(combinedLogs.contains("654321"));
		} finally {
			logger.detachAppender(appender);
			appender.stop();
			server.stop(0);
		}
	}

	@Test
	void missingConfigurationFailsWithoutCallingHttpClient() {
		HttpClient client = mock(HttpClient.class);
		for (BrevoProperties invalid : new BrevoProperties[] {
				new BrevoProperties(BrevoProperties.DEFAULT_API_URL, "", TEST_SENDER_EMAIL, TEST_SENDER_NAME, Duration.ofSeconds(5), Duration.ofSeconds(10)),
				new BrevoProperties(BrevoProperties.DEFAULT_API_URL, TEST_API_KEY, "", TEST_SENDER_NAME, Duration.ofSeconds(5), Duration.ofSeconds(10)),
				new BrevoProperties(BrevoProperties.DEFAULT_API_URL, TEST_API_KEY, TEST_SENDER_EMAIL, "", Duration.ofSeconds(5), Duration.ofSeconds(10)),
				new BrevoProperties("not-a-valid-uri", TEST_API_KEY, TEST_SENDER_EMAIL, TEST_SENDER_NAME, Duration.ofSeconds(5), Duration.ofSeconds(10))
		}) {
			BrevoEmailService service = new BrevoEmailService(invalid, OBJECT_MAPPER, client);
			assertFalse(service.isConfigured());
			VerificationDeliveryUnavailableException failure = assertThrows(
					VerificationDeliveryUnavailableException.class,
					() -> service.sendEmail("user@example.com", "Subject", "Body"));
			assertEquals(Reason.NOT_CONFIGURED, failure.reason());
		}
		verifyNoInteractions(client);
	}

	@Test
	@SuppressWarnings("unchecked")
	void authenticationAndClientRejectionsMapToProviderRejectedWithoutLeakingDetails() throws Exception {
		for (int status : new int[] {400, 401, 403, 422}) {
			HttpClient client = mock(HttpClient.class);
			HttpResponse<String> response = mock(HttpResponse.class);
			when(response.statusCode()).thenReturn(status);
			when(response.body()).thenReturn("{\"code\":\"unauthorized\",\"message\":\"Secret key invalid for user@example.com\"}");
			when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

			BrevoEmailService service = new BrevoEmailService(
					validProperties(BrevoProperties.DEFAULT_API_URL), OBJECT_MAPPER, client);

			VerificationDeliveryUnavailableException failure = assertThrows(
					VerificationDeliveryUnavailableException.class,
					() -> service.sendEmail("user@example.com", "Subject", "Body"));
			assertEquals(Reason.PROVIDER_REJECTED, failure.reason());
			assertNull(failure.getCause());
			assertNull(failure.getMessage());

			ArgumentCaptor<HttpRequest> requestCaptor = ArgumentCaptor.forClass(HttpRequest.class);
			verify(client).send(requestCaptor.capture(), any());
			assertEquals(Duration.ofSeconds(3), requestCaptor.getValue().timeout().orElseThrow());
		}
	}

	@Test
	@SuppressWarnings("unchecked")
	void rateLimitServerErrorsAndIoFailuresMapToTemporaryUnavailable() throws Exception {
		for (int status : new int[] {408, 429, 500, 502, 503}) {
			HttpClient client = mock(HttpClient.class);
			HttpResponse<String> response = mock(HttpResponse.class);
			when(response.statusCode()).thenReturn(status);
			when(response.body()).thenReturn("{\"code\":\"server_error\",\"message\":\"Temporary failure\"}");
			when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class))).thenReturn(response);

			BrevoEmailService service = new BrevoEmailService(
					validProperties(BrevoProperties.DEFAULT_API_URL), OBJECT_MAPPER, client);
			VerificationDeliveryUnavailableException failure = assertThrows(
					VerificationDeliveryUnavailableException.class,
					() -> service.sendEmail("user@example.com", "Subject", "Body"));
			assertEquals(Reason.TEMPORARY_UNAVAILABLE, failure.reason());
			assertNull(failure.getCause());
			assertNull(failure.getMessage());
		}

		HttpClient ioFailingClient = mock(HttpClient.class);
		when(ioFailingClient.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
				.thenThrow(new IOException("Connection reset by peer for user@example.com"));
		BrevoEmailService ioService = new BrevoEmailService(
				validProperties(BrevoProperties.DEFAULT_API_URL), OBJECT_MAPPER, ioFailingClient);
		VerificationDeliveryUnavailableException ioFailure = assertThrows(
				VerificationDeliveryUnavailableException.class,
				() -> ioService.sendEmail("user@example.com", "Subject", "Body"));
		assertEquals(Reason.TEMPORARY_UNAVAILABLE, ioFailure.reason());
		assertNull(ioFailure.getCause());
		assertNull(ioFailure.getMessage());
	}

	@Test
	@SuppressWarnings("unchecked")
	void timeoutMapsToTemporaryUnavailableAndLogsSafelyWithoutSecrets() throws Exception {
		HttpClient client = mock(HttpClient.class);
		when(client.send(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
				.thenThrow(new HttpTimeoutException("request timed out"));

		Logger logger = (Logger) LoggerFactory.getLogger(BrevoEmailService.class);
		ListAppender<ILoggingEvent> appender = new ListAppender<>();
		appender.start();
		logger.addAppender(appender);
		try {
			BrevoEmailService service = new BrevoEmailService(
					validProperties(BrevoProperties.DEFAULT_API_URL), OBJECT_MAPPER, client);
			String recipient = "timeout-user@example.com";
			String secretOtp = "987654";

			VerificationDeliveryUnavailableException failure = assertThrows(
					VerificationDeliveryUnavailableException.class,
					() -> service.sendEmail(recipient, "Subject", "Code " + secretOtp));
			assertEquals(Reason.TEMPORARY_UNAVAILABLE, failure.reason());
			assertNull(failure.getCause());
			assertNull(failure.getMessage());

			String combinedLogs = appender.list.stream()
					.map(ILoggingEvent::getFormattedMessage)
					.reduce("", (a, b) -> a + "\n" + b);
			assertTrue(combinedLogs.contains("timed out"));
			assertFalse(combinedLogs.contains(TEST_API_KEY));
			assertFalse(combinedLogs.contains(recipient));
			assertFalse(combinedLogs.contains(secretOtp));
		} finally {
			logger.detachAppender(appender);
			appender.stop();
		}
	}
}
