from django.utils import timezone
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.authtoken.models import Token
from rest_framework.exceptions import AuthenticationFailed

from .models import UserSession
from .session_service import hash_session_token


class ExpiringSessionTokenAuthentication(BaseAuthentication):
    """
    Authenticate requests against server-side UserSession records with token/session expiry,
    falling back to legacy DRF Token objects when no UserSession matches.
    """

    keywords = ("token", "bearer")
    activity_update_interval_seconds = 60

    def authenticate(self, request):
        auth = get_authorization_header(request).split()
        if not auth:
            return None

        scheme = auth[0].decode("utf-8", errors="ignore").lower()
        if scheme not in self.keywords:
            return None

        if len(auth) == 1:
            raise AuthenticationFailed("Invalid token header. No credentials provided.")
        if len(auth) > 2:
            raise AuthenticationFailed("Invalid token header. Token string should not contain spaces.")

        try:
            raw_token = auth[1].decode("utf-8")
        except UnicodeError as exc:
            raise AuthenticationFailed("Invalid token header. Token string is not valid UTF-8.") from exc

        return self.authenticate_credentials(raw_token)

    def authenticate_credentials(self, raw_token):
        token_hash = hash_session_token(raw_token)
        session = (
            UserSession.objects.select_related("user", "applicant")
            .filter(access_token_hash=token_hash)
            .first()
        )

        if session is not None:
            if not session.user.is_active:
                raise AuthenticationFailed("User inactive or deleted.")

            if not session.is_active or session.revoked_at is not None:
                raise AuthenticationFailed("Session has been logged out.")

            now = timezone.now()
            if session.is_session_expired(now):
                session.revoke(now)
                raise AuthenticationFailed("Session has expired. Please log in again.")

            if session.is_access_expired(now):
                raise AuthenticationFailed("Access token has expired. Please refresh your session.")

            if (now - session.last_activity_at).total_seconds() >= self.activity_update_interval_seconds:
                UserSession.objects.filter(pk=session.pk).update(last_activity_at=now)

            return (session.user, session)

        # Fallback for any existing legacy DRF static tokens.
        legacy_token = (
            Token.objects.select_related("user")
            .filter(key=raw_token)
            .first()
        )
        if legacy_token is not None:
            if not legacy_token.user.is_active:
                raise AuthenticationFailed("User inactive or deleted.")
            return (legacy_token.user, legacy_token)

        raise AuthenticationFailed("Invalid token.")

    def authenticate_header(self, request):
        return "Token"
