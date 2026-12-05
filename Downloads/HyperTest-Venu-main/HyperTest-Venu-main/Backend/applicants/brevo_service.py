import logging

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

BREVO_API_URL = "https://api.brevo.com/v3/smtp/email"


class BrevoAPIError(Exception):
    """Base exception for Brevo REST API email delivery errors."""

    def __init__(self, message, *, stage="brevo_api", http_status=None, error_code=None):
        super().__init__(message)
        self.stage = stage
        self.http_status = http_status
        self.error_code = error_code


class BrevoConfigurationError(BrevoAPIError):
    """Raised when required Brevo API settings are missing."""


class BrevoAuthError(BrevoAPIError):
    """Raised when Brevo rejects authentication or sender permissions (401/403)."""


class BrevoRateLimitError(BrevoAPIError):
    """Raised when Brevo returns HTTP 429 rate limit exceeded."""


class BrevoDeliveryError(BrevoAPIError):
    """Raised when a network or Brevo API delivery error occurs."""


def _clean_env_value(value):
    return (value or "").strip().strip('"').strip("'").strip()


def _get_brevo_config():
    api_key = _clean_env_value(getattr(settings, "BREVO_API_KEY", None))
    sender_email = _clean_env_value(getattr(settings, "BREVO_SENDER_EMAIL", None))
    sender_name = _clean_env_value(getattr(settings, "BREVO_SENDER_NAME", None)) or "ZayloPe"
    timeout = getattr(settings, "BREVO_API_TIMEOUT", 15) or 15

    if not api_key or not sender_email:
        logger.error(
            "Brevo API configuration incomplete "
            "(BREVO_API_KEY=%s, BREVO_SENDER_EMAIL=%s, BREVO_SENDER_NAME=%s).",
            bool(api_key),
            bool(sender_email),
            bool(sender_name),
        )
        raise BrevoConfigurationError(
            "Brevo API credentials are not configured.",
            stage="config",
            error_code="missing_credentials",
        )

    return {
        "api_key": api_key,
        "sender_email": sender_email,
        "sender_name": sender_name,
        "timeout": timeout,
    }


def _safe_json(response):
    try:
        data = response.json()
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def send_brevo_email(subject, message, recipient_email, recipient_name=None):
    """Send a plain-text transactional email via Brevo's REST API over HTTPS."""
    config = _get_brevo_config()

    to_entry = {"email": recipient_email}
    if recipient_name:
        to_entry["name"] = recipient_name

    payload = {
        "sender": {
            "name": config["sender_name"],
            "email": config["sender_email"],
        },
        "to": [to_entry],
        "subject": subject,
        "textContent": message,
    }

    try:
        response = requests.post(
            BREVO_API_URL,
            headers={
                "accept": "application/json",
                "api-key": config["api_key"],
                "content-type": "application/json",
            },
            json=payload,
            timeout=config["timeout"],
        )
    except requests.Timeout as exc:
        logger.error(
            "Brevo API request timed out after %ss for recipient=%s.",
            config["timeout"],
            recipient_email,
        )
        raise BrevoDeliveryError(
            "Timed out sending email via Brevo API.",
            stage="brevo_api_send",
            error_code="timeout",
        ) from exc
    except requests.RequestException as exc:
        logger.error(
            "Brevo API request failed due to network error (%s) for recipient=%s.",
            type(exc).__name__,
            recipient_email,
        )
        raise BrevoDeliveryError(
            "Network error while sending email via Brevo API.",
            stage="brevo_api_send",
            error_code="network_error",
        ) from exc

    if response.status_code == 429:
        logger.warning(
            "Brevo API rate limit exceeded (HTTP 429) for recipient=%s.",
            recipient_email,
        )
        raise BrevoRateLimitError(
            "Brevo API rate limit exceeded.",
            stage="brevo_api_send",
            http_status=429,
            error_code="rate_limit",
        )

    if not (200 <= response.status_code < 300):
        error_data = _safe_json(response)
        brevo_code = error_data.get("code") or f"http_{response.status_code}"
        brevo_message = error_data.get("message") or ""

        if response.status_code in (401, 403):
            logger.error(
                "Brevo API authentication failed "
                "(stage=brevo_api_send, status=%s, code=%s, message=%s) for recipient=%s.",
                response.status_code,
                brevo_code,
                brevo_message,
                recipient_email,
            )
            raise BrevoAuthError(
                "Brevo API authentication or permission error.",
                stage="brevo_api_send",
                http_status=response.status_code,
                error_code=brevo_code,
            )

        logger.error(
            "Brevo API delivery failed "
            "(stage=brevo_api_send, status=%s, code=%s, message=%s) for recipient=%s.",
            response.status_code,
            brevo_code,
            brevo_message,
            recipient_email,
        )
        raise BrevoDeliveryError(
            f"Brevo API send failed with status {response.status_code}.",
            stage="brevo_api_send",
            http_status=response.status_code,
            error_code=brevo_code,
        )

    response_data = _safe_json(response)
    message_id = response_data.get("messageId")
    if not message_id:
        logger.error(
            "Brevo API returned HTTP %s without a messageId for recipient=%s.",
            response.status_code,
            recipient_email,
        )
        raise BrevoDeliveryError(
            "Brevo API did not confirm message delivery.",
            stage="brevo_api_send",
            http_status=response.status_code,
            error_code="missing_message_id",
        )

    logger.info(
        "Brevo email delivered successfully to recipient=%s (message_id=%s).",
        recipient_email,
        message_id,
    )
    return message_id
