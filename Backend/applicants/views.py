from datetime import timedelta
import logging
import hmac

from django.conf import settings

from django.utils import timezone
from django.contrib.auth import logout as django_logout
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction

from rest_framework import generics, status
from rest_framework.exceptions import AuthenticationFailed
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token
from rest_framework.permissions import AllowAny, IsAuthenticated

from .authentication import ExpiringSessionTokenAuthentication
from .session_service import (
    SessionServiceError,
    build_auth_payload,
    create_user_session,
    revoke_all_user_sessions,
    revoke_session_by_refresh_token,
    rotate_session_tokens,
)
from .notification_service import reconcile_user_notifications

from .models import (
    Applicant,
    ApplicantOTP,
    ApplicantAddress,
    ApplicantNotification,
)

from .serializers import (
    ApplicantSerializer,
    ApplicantProfileSerializer,
    ApplicantAddressSerializer,
    ApplicantNotificationSerializer,
)

from .otp_serializers import (
    OTPRequestSerializer,
    OTPVerifySerializer,
)

from .brevo_service import (
    BrevoAuthError,
    BrevoConfigurationError,
    BrevoDeliveryError,
    BrevoRateLimitError,
)

from .otp_service import (
    generate_otp,
    hash_otp,
    get_otp_expiry,
    validate_otp_record,
    send_otp_email,
)

from .google_auth_service import (
    GoogleAuthConfigurationError,
    GoogleAuthServiceError,
    GoogleTokenInvalidError,
    verify_google_id_token,
)

from registrations.models import (
    AffiliateEarningsWallet,
    Membership,
)

logger = logging.getLogger(__name__)


# =========================================================
# OTP EMAIL DELIVERY HELPER
# =========================================================

def _deliver_otp_email_or_error(
    otp_record,
    subject,
    message,
    recipient_email,
    context_label,
    recipient_name=None,
):
    try:
        sent_count = send_otp_email(
            subject=subject,
            message=message,
            recipient_email=recipient_email,
            recipient_name=recipient_name,
        )

        if sent_count != 1:
            logger.warning(
                "Unexpected sent_count=%s when sending %s OTP email to %s",
                sent_count,
                context_label,
                recipient_email,
            )

            otp_record.delete()

            return Response(
                {"error": "Unable to send OTP email. Please try again."},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        return None

    except BrevoRateLimitError as exc:
        logger.warning(
            "%s OTP email rate-limited for %s",
            context_label.capitalize(),
            recipient_email,
        )

        otp_record.delete()

        return Response(
            {
                "error": "Email rate limit reached. Please try again later.",
                "stage": exc.stage,
                "error_code": exc.error_code,
            },
            status=status.HTTP_429_TOO_MANY_REQUESTS,
        )

    except (BrevoConfigurationError, BrevoAuthError) as exc:
        logger.exception(
            "%s OTP email authentication/config failed for %s",
            context_label.capitalize(),
            recipient_email,
        )

        otp_record.delete()

        return Response(
            {
                "error": "Email service authentication failed. Please try again later.",
                "stage": exc.stage,
                "error_code": exc.error_code,
                "upstream_status": exc.http_status,
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )

    except BrevoDeliveryError as exc:
        logger.exception(
            "%s OTP email delivery failed for %s",
            context_label.capitalize(),
            recipient_email,
        )

        otp_record.delete()

        return Response(
            {
                "error": "Email delivery failed. Please try again later.",
                "stage": exc.stage,
                "error_code": exc.error_code,
                "upstream_status": exc.http_status,
            },
            status=status.HTTP_502_BAD_GATEWAY,
        )

    except Exception as exc:
        logger.exception(
            "%s OTP email delivery failed unexpectedly for %s (%s)",
            context_label.capitalize(),
            recipient_email,
            type(exc).__name__,
        )

        otp_record.delete()

        return Response(
            {"error": "Email delivery failed. Please try again."},
            status=status.HTTP_502_BAD_GATEWAY,
        )


# =========================================================
# APPLICANT REGISTRATION
# =========================================================

class ApplicantRegistrationView(generics.CreateAPIView):

    queryset = Applicant.objects.all()
    serializer_class = ApplicantSerializer

    def perform_create(self, serializer):

        with transaction.atomic():

            applicant = serializer.save()

            AffiliateEarningsWallet.objects.get_or_create(
                applicant=applicant
            )

    def create(self, request, *args, **kwargs):

        email = (request.data.get("email") or "").strip().lower()

        if email:

            existing_applicant = Applicant.objects.filter(
                email__iexact=email
            ).first()

            if (
                existing_applicant
                and not existing_applicant.email_verified
                and not existing_applicant.mobile_verified
                and not existing_applicant.payments.exists()
            ):

                serializer = self.get_serializer(
                    existing_applicant,
                    data=request.data,
                )

                serializer.is_valid(raise_exception=True)

                with transaction.atomic():

                    applicant = serializer.save()

                    AffiliateEarningsWallet.objects.get_or_create(
                        applicant=applicant
                    )

                return Response(
                    serializer.data,
                    status=status.HTTP_200_OK
                )

        return super().create(request, *args, **kwargs)


# =========================================================
# REGISTRATION OTP REQUEST
# =========================================================

class OTPRequestView(APIView):

    def post(self, request):

        serializer = OTPRequestSerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        applicant_id = serializer.validated_data["applicant_id"]
        verification_type = serializer.validated_data["verification_type"]

        try:
            applicant = Applicant.objects.get(id=applicant_id)

        except Applicant.DoesNotExist:
            return Response(
                {"error": "Applicant not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        if verification_type == "mobile" and applicant.mobile_verified:
            return Response(
                {"message": "Mobile number is already verified."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if verification_type == "email" and applicant.email_verified:
            return Response(
                {"message": "Email is already verified."},
                status=status.HTTP_400_BAD_REQUEST
            )

        one_hour_ago = timezone.now() - timedelta(hours=1)

        recent_requests = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type,
            created_at__gte=one_hour_ago
        ).count()

        if recent_requests >= 5:
            return Response(
                {
                    "error": "OTP request limit reached. Try again later."
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        latest_otp = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type
        ).order_by("-created_at").first()

        if latest_otp:

            cooldown_end = latest_otp.created_at + timedelta(seconds=60)

            if timezone.now() < cooldown_end:
                return Response(
                    {
                        "error": (
                            "Please wait 60 seconds before "
                            "requesting another OTP."
                        )
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )

        if verification_type == "mobile":
            return Response(
                {
                    "message": "SMS delivery is not configured yet.",
                    "verification_type": "mobile",
                    "delivery_configured": False
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        otp = generate_otp()

        otp_record = ApplicantOTP.objects.create(
            applicant=applicant,
            verification_type="email",
            otp_hash=hash_otp(otp),
            expires_at=get_otp_expiry(),
        )

        email_subject = "ZayloPe Email Verification"

        email_message = (
            f"Hello {applicant.full_name},\n\n"
            f"Your ZayloPe email verification code is: {otp}\n\n"
            "This OTP is valid for 5 minutes.\n"
            "Do not share this code with anyone.\n\n"
            "If you did not request this code, please ignore this email.\n\n"
            "Regards,\n"
            "ZayloPe Team"
        )

        error_response = _deliver_otp_email_or_error(
            otp_record=otp_record,
            subject=email_subject,
            message=email_message,
            recipient_email=applicant.email,
            context_label="registration",
            recipient_name=applicant.full_name,
        )

        if error_response is not None:
            return error_response

        return Response(
            {
                "message": "OTP sent successfully to your registered email.",
                "verification_type": "email",
                "delivery_configured": True,
                "expires_in_minutes": 5
            },
            status=status.HTTP_200_OK
        )


# =========================================================
# REGISTRATION OTP VERIFICATION
# =========================================================

class OTPVerifyView(APIView):

    def post(self, request):

        serializer = OTPVerifySerializer(data=request.data)

        if not serializer.is_valid():
            return Response(
                serializer.errors,
                status=status.HTTP_400_BAD_REQUEST
            )

        applicant_id = serializer.validated_data["applicant_id"]
        verification_type = serializer.validated_data["verification_type"]
        entered_otp = serializer.validated_data["otp"]

        try:
            applicant = Applicant.objects.get(id=applicant_id)

        except Applicant.DoesNotExist:
            return Response(
                {"error": "Applicant not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        if verification_type == "mobile" and applicant.mobile_verified:
            return Response(
                {"message": "Mobile number is already verified."},
                status=status.HTTP_400_BAD_REQUEST
            )

        if verification_type == "email" and applicant.email_verified:
            return Response(
                {"message": "Email is already verified."},
                status=status.HTTP_400_BAD_REQUEST
            )

        otp_record = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type,
            is_verified=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {
                    "error": "No active OTP found. Please request a new OTP."
                },
                status=status.HTTP_400_BAD_REQUEST
            )

        success, message = validate_otp_record(
            otp_record,
            entered_otp
        )

        if not success:
            return Response(
                {"error": message},
                status=status.HTTP_400_BAD_REQUEST
            )

        if verification_type == "mobile":

            applicant.mobile_verified = True
            applicant.save(update_fields=["mobile_verified"])

        elif verification_type == "email":

            applicant.email_verified = True
            applicant.save(update_fields=["email_verified"])

        return Response(
            {
                "message": message,
                "verification_type": verification_type,
                "verified": True
            },
            status=status.HTTP_200_OK
        )


# =========================================================
# OTP RESEND
# =========================================================

class OTPResendView(OTPRequestView):
    pass


# =========================================================
# LOGIN OTP REQUEST
# =========================================================

class LoginOTPRequestView(APIView):

    def post(self, request):

        email = request.data.get("email", "").strip().lower()

        if not email:
            return Response(
                {"error": "Email address is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        applicants = Applicant.objects.filter(email__iexact=email)

        if applicants.count() != 1:
            return Response(
                {"error": "No unique applicant found with this email."},
                status=status.HTTP_404_NOT_FOUND
            )

        applicant = applicants.first()

        if not applicant.email_verified:
            return Response(
                {
                    "error": "Please verify your email during registration first."
                },
                status=status.HTTP_403_FORBIDDEN
            )

        one_hour_ago = timezone.now() - timedelta(hours=1)

        recent_requests = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type="email",
            created_at__gte=one_hour_ago
        ).count()

        if recent_requests >= 5:
            return Response(
                {"error": "OTP request limit reached. Try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        latest_otp = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type="email"
        ).order_by("-created_at").first()

        if latest_otp:

            cooldown_end = latest_otp.created_at + timedelta(seconds=60)

            if timezone.now() < cooldown_end:
                return Response(
                    {
                        "error": "Please wait 60 seconds before requesting another OTP."
                    },
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )

        otp = generate_otp()

        otp_record = ApplicantOTP.objects.create(
            applicant=applicant,
            verification_type="email",
            otp_hash=hash_otp(otp),
            expires_at=get_otp_expiry()
        )

        error_response = _deliver_otp_email_or_error(
            otp_record=otp_record,
            subject="ZayloPe Login OTP",
            message=(
                f"Hello {applicant.full_name},\n\n"
                f"Your login OTP is: {otp}\n\n"
                "This OTP is valid for 5 minutes.\n"
                "Do not share this code with anyone.\n\n"
                "Regards,\nZayloPe Team"
            ),
            recipient_email=applicant.email,
            context_label="login",
            recipient_name=applicant.full_name,
        )

        if error_response is not None:
            return error_response

        return Response(
            {"message": "Login OTP sent successfully."},
            status=status.HTTP_200_OK
        )


# =========================================================
# LOGIN TOKEN RESPONSE HELPER
# =========================================================

def _issue_applicant_auth_response(applicant, request=None):
    """Create a persistent UserSession and return auth tokens + serialized user info."""
    name_parts = (applicant.full_name or "").split()
    first_name = name_parts[0] if name_parts else applicant.email.split("@")[0]

    user, _ = User.objects.get_or_create(
        username=applicant.email.lower(),
        defaults={
            "email": applicant.email,
            "first_name": first_name,
        },
    )

    if not user.is_active:
        return Response(
            {"error": "This account is inactive."},
            status=status.HTTP_403_FORBIDDEN,
        )

    session, raw_access, raw_refresh = create_user_session(
        user=user,
        applicant=applicant,
        request=request,
    )

    reconcile_user_notifications(user, applicant=applicant)

    return Response(
        build_auth_payload(
            user=user,
            applicant=applicant,
            session=session,
            raw_access=raw_access,
            raw_refresh=raw_refresh,
            message="Login successful.",
        ),
        status=status.HTTP_200_OK,
    )


# =========================================================
# LOGIN OTP VERIFICATION
# =========================================================

class LoginOTPVerifyView(APIView):

    def post(self, request):

        email = request.data.get("email", "").strip().lower()
        entered_otp = request.data.get("otp", "").strip()

        if not email or not entered_otp:
            return Response(
                {"error": "Email and OTP are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        applicants = Applicant.objects.filter(email__iexact=email)

        if applicants.count() != 1:
            return Response(
                {"error": "Applicant not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        applicant = applicants.first()

        if not applicant.email_verified:
            return Response(
                {"error": "Email is not verified."},
                status=status.HTTP_403_FORBIDDEN
            )

        otp_record = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type="email",
            is_verified=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "No active OTP found. Request a new OTP."},
                status=status.HTTP_400_BAD_REQUEST
            )

        success, message = validate_otp_record(
            otp_record,
            entered_otp
        )

        if not success:
            return Response(
                {"error": message},
                status=status.HTTP_400_BAD_REQUEST
            )

        return _issue_applicant_auth_response(applicant, request=request)


# =========================================================
# GOOGLE OAUTH LOGIN
# =========================================================

class GoogleLoginView(APIView):

    def post(self, request):
        credential = (
            request.data.get("credential")
            or request.data.get("id_token")
            or request.data.get("token")
            or ""
        ).strip()

        if not credential:
            return Response(
                {"error": "Google credential token is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            google_user = verify_google_id_token(credential)
        except GoogleAuthConfigurationError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )
        except GoogleTokenInvalidError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        except GoogleAuthServiceError as exc:
            return Response(
                {"error": str(exc)},
                status=status.HTTP_502_BAD_GATEWAY,
            )

        applicants = Applicant.objects.filter(email__iexact=google_user["email"])

        if not applicants.exists():
            return Response(
                {
                    "error": "No account found with this Google email. Please complete registration.",
                    "needs_registration": True,
                    "email": google_user["email"],
                    "name": google_user.get("name", ""),
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if applicants.count() != 1:
            return Response(
                {"error": "Multiple applicant accounts found for this email."},
                status=status.HTTP_409_CONFLICT,
            )

        applicant = applicants.first()

        if not applicant.email_verified:
            return Response(
                {"error": "Please verify your email during registration first."},
                status=status.HTTP_403_FORBIDDEN,
            )

        return _issue_applicant_auth_response(applicant, request=request)


# =========================================================
# SESSION MANAGEMENT: REFRESH, LOGOUT, STATUS
# =========================================================

class TokenRefreshView(APIView):
    """Rotate and renew expiring access + refresh tokens for an active persistent session."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_token = (
            request.data.get("refresh_token")
            or request.data.get("refresh")
            or ""
        )

        try:
            session, raw_access, raw_refresh = rotate_session_tokens(
                refresh_token,
                request=request,
            )
        except SessionServiceError as exc:
            return Response(
                {"error": exc.message, "code": exc.code},
                status=exc.status_code,
            )

        return Response(
            build_auth_payload(
                user=session.user,
                applicant=session.applicant,
                session=session,
                raw_access=raw_access,
                raw_refresh=raw_refresh,
                message="Token refreshed successfully.",
            ),
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    """Securely terminate the current server-side session and revoke its tokens."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        revoked = False
        refresh_token = (
            request.data.get("refresh_token")
            or request.data.get("refresh")
            or ""
        )

        try:
            auth_result = ExpiringSessionTokenAuthentication().authenticate(request)
        except AuthenticationFailed:
            auth_result = None

        if auth_result is not None:
            _user, auth_obj = auth_result
            if hasattr(auth_obj, "revoke"):
                auth_obj.revoke()
                revoked = True
            elif isinstance(auth_obj, Token):
                auth_obj.delete()
                revoked = True

        if refresh_token and revoke_session_by_refresh_token(refresh_token):
            revoked = True

        django_user = getattr(request._request, "user", None)
        if django_user is not None and getattr(django_user, "is_authenticated", False):
            django_logout(request._request)
            revoked = True

        if not revoked:
            return Response(
                {"error": "Authentication credentials were not provided or are invalid."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        return Response(
            {
                "message": "Logged out successfully.",
                "logged_out": True,
            },
            status=status.HTTP_200_OK,
        )


class LogoutAllSessionsView(APIView):
    """Revoke all active persistent sessions and tokens for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        revoked_count = revoke_all_user_sessions(request.user)
        if getattr(request._request, "user", None) and request._request.user.is_authenticated:
            django_logout(request._request)

        return Response(
            {
                "message": "Logged out from all active sessions.",
                "logged_out": True,
                "revoked_sessions": revoked_count,
            },
            status=status.HTTP_200_OK,
        )


class SessionStatusView(APIView):
    """Return current session metadata and expiry timestamps for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        now = timezone.now()
        auth_obj = request.auth
        applicant = get_authenticated_applicant(request.user)
        email = applicant.email if applicant else request.user.email
        full_name = applicant.full_name if applicant else (request.user.get_full_name() or request.user.first_name or email)

        payload = {
            "authenticated": True,
            "session_id": None,
            "expires_at": None,
            "expires_in": None,
            "refresh_expires_at": None,
            "refresh_expires_in": None,
            "email": email,
            "user": {
                "first_name": request.user.first_name,
                "full_name": full_name,
                "email": request.user.email or email,
            },
        }

        if hasattr(auth_obj, "session_id"):
            payload.update(
                {
                    "session_id": str(auth_obj.session_id),
                    "expires_at": auth_obj.expires_at.isoformat(),
                    "expires_in": max(0, int((auth_obj.expires_at - now).total_seconds())),
                    "refresh_expires_at": auth_obj.refresh_expires_at.isoformat(),
                    "refresh_expires_in": max(0, int((auth_obj.refresh_expires_at - now).total_seconds())),
                }
            )

        return Response(payload, status=status.HTTP_200_OK)


# =========================================================
# MY ACCOUNT - APPLICANT LOOKUP
# =========================================================

def get_authenticated_applicant(user):

    try:
        return Applicant.objects.get(email__iexact=user.email)

    except Applicant.DoesNotExist:
        return None


# =========================================================
# MY ACCOUNT - PROFILE
# GET / PATCH
# =========================================================

class MyAccountProfileView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ApplicantProfileSerializer(applicant)

        # Retrieve the applicant's membership.
        membership = Membership.objects.filter(
            applicant=applicant
        ).first()

        membership_id = ""

        if membership and membership.status == "ACTIVE":

            # Repair an active membership with a missing ID.
            if not membership.membership_id:
                membership.save()
                membership.refresh_from_db()

            membership_id = membership.membership_id or ""

        # Explicitly include membership_id in the API response.
        profile_data = dict(serializer.data)
        profile_data["membership_id"] = membership_id

        logger.info(
            "MY ACCOUNT PROFILE API DATA: %s",
            profile_data
        )

        return Response(profile_data)

    def patch(self, request):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        serializer = ApplicantProfileSerializer(
            applicant,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        # Include membership ID in the updated profile response too.
        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE"
        ).first()

        membership_id = ""

        if membership:

            if not membership.membership_id:
                membership.save()
                membership.refresh_from_db()

            membership_id = membership.membership_id or ""

        profile_data = dict(serializer.data)
        profile_data["membership_id"] = membership_id

        return Response({
            "message": "Profile updated successfully.",
            "profile": profile_data
        })


# =========================================================
# MY ACCOUNT - ADDRESS
# GET / PUT / PATCH
# =========================================================

class MyAccountAddressView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        address, created = ApplicantAddress.objects.get_or_create(
            applicant=applicant
        )

        serializer = ApplicantAddressSerializer(address)

        return Response(serializer.data)

    def put(self, request):
        return self.save_address(request)

    def patch(self, request):
        return self.save_address(request, partial=True)

    def save_address(self, request, partial=False):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        address, created = ApplicantAddress.objects.get_or_create(
            applicant=applicant
        )

        serializer = ApplicantAddressSerializer(
            address,
            data=request.data,
            partial=partial
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response({
            "message": "Address saved successfully.",
            "address": serializer.data
        })


# =========================================================
# MY ACCOUNT - NOTIFICATIONS
# GET / PATCH
# =========================================================

class MyAccountNotificationView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        preferences, created = ApplicantNotification.objects.get_or_create(
            applicant=applicant
        )

        serializer = ApplicantNotificationSerializer(preferences)

        return Response(serializer.data)

    def patch(self, request):

        applicant = get_authenticated_applicant(request.user)

        if not applicant:
            return Response(
                {"error": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND
            )

        preferences, created = ApplicantNotification.objects.get_or_create(
            applicant=applicant
        )

        serializer = ApplicantNotificationSerializer(
            preferences,
            data=request.data,
            partial=True
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response({
            "message": "Notification preferences updated.",
            "notifications": serializer.data
        })


# =========================================================
# MY ACCOUNT - CHANGE PASSWORD
# POST
# =========================================================

class MyAccountChangePasswordView(APIView):

    permission_classes = [IsAuthenticated]

    def post(self, request):

        current_password = request.data.get(
            "current_password", ""
        )

        new_password = request.data.get(
            "new_password", ""
        )

        if not new_password:
            return Response(
                {"error": "New password is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        user = request.user

        # First-time password setup for OTP login users.
        if user.has_usable_password():

            if not current_password:
                return Response(
                    {"error": "Current password is required."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            if not user.check_password(current_password):
                return Response(
                    {"error": "Current password is incorrect."},
                    status=status.HTTP_400_BAD_REQUEST
                )

        try:
            validate_password(new_password, user=user)

        except DjangoValidationError as exc:
            return Response(
                {"error": list(exc.messages)},
                status=status.HTTP_400_BAD_REQUEST
            )

        user.set_password(new_password)
        user.save()

        return Response({
            "message": "Password set successfully."
        })


# =========================================================
# AFFILIATE MEMBERS EXPORT API
# Used by Zaylo E-commerce backend
# =========================================================

class AffiliateMembersExportView(APIView):

    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):

        # Get API key from Django settings
        expected_key = getattr(
            settings,
            "AFFILIATE_SYNC_API_KEY",
            ""
        )

        # Get API key from request header
        supplied_key = request.headers.get(
            "X-ZayloPe-Affiliate-Key",
            ""
        )

        # Verify API key
        if not expected_key or not supplied_key:
            return Response(
                {"error": "Unauthorized access."},
                status=status.HTTP_403_FORBIDDEN
            )

        if not hmac.compare_digest(
            supplied_key,
            expected_key
        ):
            return Response(
                {"error": "Unauthorized access."},
                status=status.HTTP_403_FORBIDDEN
            )

        # Retrieve existing affiliate members
        affiliates = Applicant.objects.filter(
            role="ZP-Affiliate"
        ).order_by("-created_at")

        results = list(
            affiliates.values(
                "id",
                "full_name",
                "email",
                "mobile_number",
                "role",
                "gender",
                "whatsapp_link",
                "mobile_verified",
                "email_verified",
                "created_at"
            )
        )

        return Response({
            "count": len(results),
            "results": results
        })
