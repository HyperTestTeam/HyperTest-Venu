import logging

from django.conf import settings
from google.auth.exceptions import GoogleAuthError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

logger = logging.getLogger(__name__)

VALID_GOOGLE_ISSUERS = (
    "accounts.google.com",
    "https://accounts.google.com",
)


class GoogleAuthServiceError(Exception):
    """Base error for Google ID token verification."""


class GoogleAuthConfigError(GoogleAuthServiceError):
    """Raised when server-side Google OAuth configuration is missing."""


class GoogleAuthVerificationError(GoogleAuthServiceError):
    """Raised when a Google ID token is invalid, expired, or fails claim checks."""


class GoogleEmailNotVerifiedError(GoogleAuthServiceError):
    """Raised when the Google account email is not verified."""


class GoogleAuthTransportError(GoogleAuthServiceError):
    """Raised when Google public certificates cannot be fetched."""


def _clean_env_value(value):
    return (value or "").strip().strip('"').strip("'").strip()


def verify_google_id_token(credential):
    """Verify a Google ID token's signature, audience, issuer, expiry, and email status."""
    client_id = _clean_env_value(getattr(settings, "GOOGLE_CLIENT_ID", None))
    if not client_id:
        logger.error("GOOGLE_CLIENT_ID is not configured on the backend.")
        raise GoogleAuthConfigError("Google authentication is not configured.")

    if not isinstance(credential, str) or not credential.strip():
        raise GoogleAuthVerificationError("Google credential token is required.")

    token = credential.strip()

    try:
        idinfo = id_token.verify_oauth2_token(
            token,
            google_requests.Request(),
            audience=client_id,
        )
    except ValueError as exc:
        logger.warning("Google ID token verification failed: %s", exc)
        raise GoogleAuthVerificationError(
            "Invalid or expired Google credential. Please try again."
        ) from exc
    except GoogleAuthError as exc:
        logger.warning("Google ID token transport/verification error: %s", exc)
        raise GoogleAuthTransportError(
            "Unable to verify Google credentials right now. Please try again."
        ) from exc

    if not isinstance(idinfo, dict):
        raise GoogleAuthVerificationError("Invalid Google credential payload.")

    if idinfo.get("aud") != client_id:
        raise GoogleAuthVerificationError("Google token audience mismatch.")

    if idinfo.get("iss") not in VALID_GOOGLE_ISSUERS:
        raise GoogleAuthVerificationError("Invalid Google token issuer.")

    if idinfo.get("email_verified") is not True:
        raise GoogleEmailNotVerifiedError(
            "Your Google account email address must be verified."
        )

    email = (idinfo.get("email") or "").strip().lower()
    sub = (idinfo.get("sub") or "").strip()

    if not email or not sub:
        raise GoogleAuthVerificationError(
            "Google account did not provide required email and identity information."
        )

    full_name = (idinfo.get("name") or "").strip()
    if not full_name:
        given_name = (idinfo.get("given_name") or "").strip()
        family_name = (idinfo.get("family_name") or "").strip()
        full_name = " ".join(part for part in (given_name, family_name) if part)

    if not full_name:
        full_name = email.split("@")[0]

    return {
        "sub": sub,
        "email": email,
        "email_verified": True,
        "full_name": full_name,
    }
