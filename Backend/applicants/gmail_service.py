import base64
import logging
from email.message import EmailMessage

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

GOOGLE_OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token"
GMAIL_API_SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"


class GmailAPIError(Exception):
    """Base exception for Gmail API email delivery errors."""


class GmailConfigurationError(GmailAPIError):
    """Raised when required Gmail API OAuth2 settings are missing."""


class GmailAuthError(GmailAPIError):
    """Raised when OAuth2 token refresh or Gmail API auth fails."""


class GmailRateLimitError(GmailAPIError):
    """Raised when Google OAuth2 or Gmail API returns a rate-limit error."""


class GmailDeliveryError(GmailAPIError):
    """Raised when a network or Gmail API delivery error occurs."""


def _get_gmail_config():
    client_id = (getattr(settings, "GOOGLE_CLIENT_ID", None) or "").strip()
    client_secret = (getattr(settings, "GOOGLE_CLIENT_SECRET", None) or "").strip()
    refresh_token = (getattr(settings, "GMAIL_REFRESH_TOKEN", None) or "").strip()
    sender_email = (getattr(settings, "GMAIL_SENDER_EMAIL", None) or "").strip()
    timeout = getattr(settings, "GMAIL_API_TIMEOUT", 15) or 15

    if not all([client_id, client_secret, refresh_token, sender_email]):
        logger.error(
            "Gmail API OAuth2 configuration incomplete "
            "(GOOGLE_CLIENT_ID=%s, GOOGLE_CLIENT_SECRET=%s, "
            "GMAIL_REFRESH_TOKEN=%s, GMAIL_SENDER_EMAIL=%s).",
            bool(client_id),
            bool(client_secret),
            bool(refresh_token),
            bool(sender_email),
        )
        raise GmailConfigurationError("Gmail API OAuth2 credentials are not configured.")

    return {
        "client_id": client_id,
        "client_secret": client_secret,
        "refresh_token": refresh_token,
        "sender_email": sender_email,
        "timeout": timeout,
    }


def _safe_json(response):
    try:
        data = response.json()
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def get_gmail_access_token(config=None):
    """Exchange OAuth2 refresh token for a short-lived Gmail API access token."""
    if config is None:
        config = _get_gmail_config()

    try:
        response = requests.post(
            GOOGLE_OAUTH_TOKEN_URL,
            data={
                "client_id": config["client_id"],
                "client_secret": config["client_secret"],
                "refresh_token": config["refresh_token"],
                "grant_type": "refresh_token",
            },
            timeout=config["timeout"],
        )
    except requests.Timeout as exc:
        logger.error("Google OAuth2 token request timed out after %ss.", config["timeout"])
        raise GmailDeliveryError("Timed out authenticating with Google OAuth2.") from exc
    except requests.RequestException as exc:
        logger.error(
            "Google OAuth2 token request failed due to network error (%s).",
            type(exc).__name__,
        )
        raise GmailDeliveryError("Network error while authenticating with Google OAuth2.") from exc

    if response.status_code == 429:
        logger.warning("Google OAuth2 token endpoint rate-limited the request (HTTP 429).")
        raise GmailRateLimitError("Google OAuth2 rate limit exceeded.")

    if not (200 <= response.status_code < 300):
        error_data = _safe_json(response)
        error_code = error_data.get("error", "unknown_error")
        error_description = error_data.get("error_description", "")

        if error_code == "invalid_grant":
            logger.error(
                "Google OAuth2 refresh token is expired or invalid (status=%s, error=%s).",
                response.status_code,
                error_code,
            )
            raise GmailAuthError("Gmail OAuth2 refresh token is expired or invalid.")

        if response.status_code in (400, 401, 403):
            logger.error(
                "Google OAuth2 authentication failed (status=%s, error=%s, description=%s).",
                response.status_code,
                error_code,
                error_description,
            )
            raise GmailAuthError("Gmail OAuth2 authentication failed.")

        logger.error(
            "Google OAuth2 token endpoint returned unexpected status=%s (error=%s).",
            response.status_code,
            error_code,
        )
        raise GmailDeliveryError(
            f"Google OAuth2 token request failed with status {response.status_code}."
        )

    token_data = _safe_json(response)
    access_token = (token_data.get("access_token") or "").strip()
    if not access_token:
        logger.error("Google OAuth2 token response succeeded but omitted access_token.")
        raise GmailAuthError("Google OAuth2 response did not contain an access token.")

    return access_token


def _build_raw_mime_message(sender_email, recipient_email, subject, message):
    mime_message = EmailMessage()
    mime_message["To"] = recipient_email
    mime_message["From"] = sender_email
    mime_message["Subject"] = subject
    mime_message.set_content(message)
    return base64.urlsafe_b64encode(mime_message.as_bytes()).decode("ascii")


def send_gmail_api_email(subject, message, recipient_email):
    """Send a plain-text email via the official Gmail API over HTTPS."""
    config = _get_gmail_config()
    access_token = get_gmail_access_token(config=config)
    raw_message = _build_raw_mime_message(
        sender_email=config["sender_email"],
        recipient_email=recipient_email,
        subject=subject,
        message=message,
    )

    try:
        response = requests.post(
            GMAIL_API_SEND_URL,
            headers={
                "Authorization": f"Bearer {access_token}",
                "Content-Type": "application/json",
            },
            json={"raw": raw_message},
            timeout=config["timeout"],
        )
    except requests.Timeout as exc:
        logger.error(
            "Gmail API send request timed out after %ss for recipient=%s.",
            config["timeout"],
            recipient_email,
        )
        raise GmailDeliveryError("Timed out sending email via Gmail API.") from exc
    except requests.RequestException as exc:
        logger.error(
            "Gmail API send request failed due to network error (%s) for recipient=%s.",
            type(exc).__name__,
            recipient_email,
        )
        raise GmailDeliveryError("Network error while sending email via Gmail API.") from exc

    if response.status_code == 429:
        logger.warning(
            "Gmail API rate limit exceeded (HTTP 429) for recipient=%s.",
            recipient_email,
        )
        raise GmailRateLimitError("Gmail API rate limit exceeded.")

    if not (200 <= response.status_code < 300):
        error_data = _safe_json(response)
        api_error = error_data.get("error") if isinstance(error_data.get("error"), dict) else {}
        api_message = api_error.get("message", "")
        api_reasons = [
            err.get("reason", "")
            for err in (api_error.get("errors") or [])
            if isinstance(err, dict)
        ]

        if any(
            reason in ("rateLimitExceeded", "userRateLimitExceeded", "quotaExceeded")
            for reason in api_reasons
        ):
            logger.warning(
                "Gmail API quota/rate limit error (status=%s, reasons=%s) for recipient=%s.",
                response.status_code,
                api_reasons,
                recipient_email,
            )
            raise GmailRateLimitError("Gmail API rate limit exceeded.")

        if response.status_code in (401, 403):
            logger.error(
                "Gmail API authorization failed (status=%s, reasons=%s, message=%s) for recipient=%s.",
                response.status_code,
                api_reasons,
                api_message,
                recipient_email,
            )
            raise GmailAuthError("Gmail API authentication or permission error.")

        logger.error(
            "Gmail API delivery failed (status=%s, reasons=%s, message=%s) for recipient=%s.",
            response.status_code,
            api_reasons,
            api_message,
            recipient_email,
        )
        raise GmailDeliveryError(
            f"Gmail API send failed with status {response.status_code}."
        )

    response_data = _safe_json(response)
    message_id = response_data.get("id")
    if not message_id:
        logger.error(
            "Gmail API returned HTTP %s without a message id for recipient=%s.",
            response.status_code,
            recipient_email,
        )
        raise GmailDeliveryError("Gmail API did not confirm message delivery.")

    logger.info(
        "Gmail API email delivered successfully to recipient=%s (message_id=%s).",
        recipient_email,
        message_id,
    )
    return message_id
