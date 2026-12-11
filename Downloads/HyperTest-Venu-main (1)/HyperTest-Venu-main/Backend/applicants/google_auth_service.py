import time

import requests
from django.conf import settings

try:
    from google.auth.exceptions import TransportError as GoogleTransportError
    from google.auth.transport import requests as google_requests
    from google.oauth2 import id_token as google_id_token
except ImportError:
    GoogleTransportError = Exception
    google_requests = None
    google_id_token = None


GOOGLE_TOKENINFO_URL = "https://oauth2.googleapis.com/tokeninfo"


class GoogleAuthError(Exception):
    """Base exception for Google ID token verification failures."""


class GoogleAuthConfigurationError(GoogleAuthError):
    """Raised when GOOGLE_CLIENT_ID is missing from settings."""


class GoogleTokenInvalidError(GoogleAuthError):
    """Raised when a Google ID token is invalid, expired, or unverified."""


class GoogleAuthServiceError(GoogleAuthError):
    """Raised when Google verification servers cannot be reached."""


def _clean_env_value(value):
    return (value or "").strip().strip('"').strip("'").strip()


def _verify_via_tokeninfo(credential, client_id):
    try:
        response = requests.get(
            GOOGLE_TOKENINFO_URL,
            params={"id_token": credential},
            timeout=10,
        )
    except requests.RequestException as exc:
        raise GoogleAuthServiceError(
            "Unable to verify Google login right now. Please try again."
        ) from exc

    if response.status_code != 200:
        raise GoogleTokenInvalidError("Invalid or expired Google sign-in token.")

    try:
        data = response.json()
    except ValueError as exc:
        raise GoogleAuthServiceError("Unexpected response from Google verification.") from exc

    if data.get("aud") != client_id:
        raise GoogleTokenInvalidError("Google token does not belong to this application.")

    issuer = str(data.get("iss") or "").strip()
    if issuer and issuer not in ("accounts.google.com", "https://accounts.google.com"):
        raise GoogleTokenInvalidError("Invalid Google token issuer.")

    exp = data.get("exp")
    if exp is not None:
        try:
            if int(exp) <= int(time.time()):
                raise GoogleTokenInvalidError("Google sign-in token has expired.")
        except ValueError as exc:
            raise GoogleTokenInvalidError("Invalid Google token expiry.") from exc

    return data


def verify_google_id_token(credential):
    """Verify a Google Identity Services ID token and return normalized profile claims."""
    client_id = _clean_env_value(getattr(settings, "GOOGLE_CLIENT_ID", None))
    if not client_id:
        raise GoogleAuthConfigurationError(
            "Google login is not configured on the server."
        )

    token = str(credential or "").strip()
    if not token:
        raise GoogleTokenInvalidError("Google credential token is required.")

    if google_id_token is not None and google_requests is not None:
        try:
            idinfo = google_id_token.verify_oauth2_token(
                token,
                google_requests.Request(),
                client_id,
            )
        except ValueError as exc:
            raise GoogleTokenInvalidError(
                "Invalid or expired Google sign-in token."
            ) from exc
        except GoogleTransportError as exc:
            raise GoogleAuthServiceError(
                "Unable to verify Google login right now. Please try again."
            ) from exc
    else:
        idinfo = _verify_via_tokeninfo(token, client_id)

    if str(idinfo.get("email_verified")).lower() != "true":
        raise GoogleTokenInvalidError("Google account email is not verified.")

    email = str(idinfo.get("email") or "").strip().lower()
    if not email:
        raise GoogleTokenInvalidError("Google account email was not provided.")

    return {
        "email": email,
        "name": str(idinfo.get("name") or "").strip(),
        "sub": str(idinfo.get("sub") or "").strip(),
    }
