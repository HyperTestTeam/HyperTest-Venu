from datetime import timedelta
import hashlib
import ipaddress
import secrets

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.authtoken.models import Token

from .models import Applicant, UserSession


DEFAULT_ACCESS_TOKEN_LIFETIME_MINUTES = 60
DEFAULT_REFRESH_TOKEN_LIFETIME_DAYS = 30
DEFAULT_MAX_SESSIONS_PER_USER = 10


class SessionServiceError(Exception):
    """Base error for session validation and refresh failures."""

    def __init__(self, message, code="session_error", status_code=401):
        super().__init__(message)
        self.message = message
        self.code = code
        self.status_code = status_code


class SessionInvalidError(SessionServiceError):
    """Raised when a refresh token is missing, unknown, or revoked."""


class SessionExpiredError(SessionServiceError):
    """Raised when the persistent session has passed its expiry time."""


class SessionInactiveUserError(SessionServiceError):
    """Raised when the underlying user account is inactive."""

    def __init__(self, message="This account is inactive.", code="user_inactive"):
        super().__init__(message, code=code, status_code=403)


def hash_session_token(raw_token):
    return hashlib.sha256(str(raw_token or "").encode("utf-8")).hexdigest()


def generate_raw_token(num_bytes=32):
    return secrets.token_urlsafe(num_bytes)


def get_access_token_lifetime():
    minutes = int(
        getattr(
            settings,
            "AUTH_ACCESS_TOKEN_LIFETIME_MINUTES",
            DEFAULT_ACCESS_TOKEN_LIFETIME_MINUTES,
        )
    )
    return timedelta(minutes=max(1, minutes))


def get_session_lifetime():
    days = int(
        getattr(
            settings,
            "AUTH_REFRESH_TOKEN_LIFETIME_DAYS",
            DEFAULT_REFRESH_TOKEN_LIFETIME_DAYS,
        )
    )
    return timedelta(days=max(1, days))


def get_max_sessions_per_user():
    limit = int(
        getattr(
            settings,
            "AUTH_MAX_SESSIONS_PER_USER",
            DEFAULT_MAX_SESSIONS_PER_USER,
        )
    )
    return max(1, limit)


def extract_client_ip(request):
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    candidate = forwarded.split(",")[0].strip() if forwarded else request.META.get("REMOTE_ADDR", "")
    if not candidate:
        return None
    try:
        return str(ipaddress.ip_address(candidate.strip()))
    except ValueError:
        return None


def extract_user_agent(request):
    if request is None:
        return ""
    return str(request.META.get("HTTP_USER_AGENT", "") or "")[:255]


def create_user_session(user, applicant=None, request=None):
    """Create a new persistent UserSession and return (session, raw_access_token, raw_refresh_token)."""
    now = timezone.now()
    raw_access = generate_raw_token(32)
    raw_refresh = generate_raw_token(48)

    if applicant is None and getattr(user, "email", ""):
        applicant = Applicant.objects.filter(email__iexact=user.email).first()

    with transaction.atomic():
        session = UserSession.objects.create(
            user=user,
            applicant=applicant,
            access_token_hash=hash_session_token(raw_access),
            refresh_token_hash=hash_session_token(raw_refresh),
            expires_at=now + get_access_token_lifetime(),
            refresh_expires_at=now + get_session_lifetime(),
            last_activity_at=now,
            is_active=True,
            user_agent=extract_user_agent(request),
            ip_address=extract_client_ip(request),
        )

        max_sessions = get_max_sessions_per_user()
        excess_ids = list(
            UserSession.objects.filter(user=user, is_active=True)
            .order_by("-last_activity_at", "-created_at")
            .values_list("id", flat=True)[max_sessions:]
        )
        if excess_ids:
            UserSession.objects.filter(id__in=excess_ids).update(
                is_active=False,
                revoked_at=now,
            )

    return session, raw_access, raw_refresh


def rotate_session_tokens(refresh_token, request=None):
    """Validate a refresh token and rotate access + refresh tokens for the active session."""
    cleaned = str(refresh_token or "").strip()
    if not cleaned:
        raise SessionInvalidError("Refresh token is required.", code="refresh_token_required", status_code=400)

    token_hash = hash_session_token(cleaned)
    now = timezone.now()

    with transaction.atomic():
        session = (
            UserSession.objects.select_for_update()
            .select_related("user", "applicant")
            .filter(refresh_token_hash=token_hash)
            .first()
        )

        if session is None:
            raise SessionInvalidError("Invalid refresh token.", code="invalid_refresh_token", status_code=401)

        if session.is_session_expired(now):
            session.revoke(now)
            raise SessionExpiredError(
                "Session has expired. Please log in again.",
                code="session_expired",
                status_code=401,
            )

        if not session.is_active or session.revoked_at is not None:
            raise SessionInvalidError("Session has been logged out.", code="session_revoked", status_code=401)

        if not session.user.is_active:
            session.revoke(now)
            raise SessionInactiveUserError()

        raw_access = generate_raw_token(32)
        raw_refresh = generate_raw_token(48)

        session.access_token_hash = hash_session_token(raw_access)
        session.refresh_token_hash = hash_session_token(raw_refresh)
        session.expires_at = now + get_access_token_lifetime()
        session.last_activity_at = now
        update_fields = [
            "access_token_hash",
            "refresh_token_hash",
            "expires_at",
            "last_activity_at",
        ]

        user_agent = extract_user_agent(request)
        if user_agent:
            session.user_agent = user_agent
            update_fields.append("user_agent")

        client_ip = extract_client_ip(request)
        if client_ip:
            session.ip_address = client_ip
            update_fields.append("ip_address")

        session.save(update_fields=update_fields)

    return session, raw_access, raw_refresh


def revoke_session_by_refresh_token(refresh_token):
    cleaned = str(refresh_token or "").strip()
    if not cleaned:
        return False
    now = timezone.now()
    session = UserSession.objects.filter(refresh_token_hash=hash_session_token(cleaned)).first()
    if session is None:
        return False
    session.revoke(now)
    return True


def revoke_all_user_sessions(user):
    now = timezone.now()
    revoked_count = UserSession.objects.filter(user=user, is_active=True).update(
        is_active=False,
        revoked_at=now,
    )
    deleted_tokens, _ = Token.objects.filter(user=user).delete()
    return revoked_count + deleted_tokens


def build_auth_payload(user, applicant, session, raw_access, raw_refresh, message="Login successful."):
    now = timezone.now()
    email = applicant.email if applicant is not None else user.email
    full_name = applicant.full_name if applicant is not None else (user.get_full_name() or user.first_name or email)
    first_name = user.first_name or (full_name.split()[0] if full_name else email.split("@")[0])

    return {
        "message": message,
        "token": raw_access,
        "access_token": raw_access,
        "refresh_token": raw_refresh,
        "token_type": "Token",
        "session_id": str(session.session_id),
        "expires_in": max(0, int((session.expires_at - now).total_seconds())),
        "expires_at": session.expires_at.isoformat(),
        "refresh_expires_in": max(0, int((session.refresh_expires_at - now).total_seconds())),
        "refresh_expires_at": session.refresh_expires_at.isoformat(),
        "email": email,
        "user": {
            "first_name": first_name,
            "full_name": full_name,
            "email": user.email or email,
        },
    }
