
from datetime import timedelta
import logging

from django.utils import timezone
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.authtoken.models import Token
from rest_framework.permissions import IsAuthenticated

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
    GoogleAuthConfigError,
    GoogleAuthTransportError,
    GoogleAuthVerificationError,
    GoogleEmailNotVerifiedError,
    verify_google_id_token,
)

from registrations.models import (
    AffiliateEarningsWallet,
    Membership,
    Registration,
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
            {"error": "Email delivery failed. Please try again later."},
            status=status.HTTP_502_BAD_GATEWAY,
        )


# =========================================================
# APPLICANT REGISTRATION
# =========================================================

class ApplicantRegistrationView(generics.CreateAPIView):

    queryset = Applicant.objects.all()
    serializer_class = ApplicantSerializer

    def perform_create(self, serializer):

        # Create applicant and wallet together.
        # A new wallet starts with the model's ₹0.00 defaults.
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

        user, created = User.objects.get_or_create(
            username=applicant.email.lower(),
            defaults={
                "email": applicant.email,
                "first_name": applicant.full_name.split()[0]
            }
        )

        if not user.is_active:
            return Response(
                {"error": "This account is inactive."},
                status=status.HTTP_403_FORBIDDEN
            )

        token, created = Token.objects.get_or_create(user=user)

        return Response(
            {
                "message": "Login successful.",
                "token": token.key,
                "email": applicant.email,
                "user": {
                    "first_name": user.first_name,
                    "email": user.email
                }
            },
            status=status.HTTP_200_OK
        )


# =========================================================
# GOOGLE AUTHENTICATION HELPERS
# =========================================================

def _verify_google_credential_or_error(request):
    credential = request.data.get("credential")

    if not isinstance(credential, str) or not credential.strip():
        return None, Response(
            {"error": "Google credential token is required."},
            status=status.HTTP_400_BAD_REQUEST,
        )

    try:
        google_user = verify_google_id_token(credential)
        return google_user, None

    except GoogleAuthConfigError as exc:
        return None, Response(
            {"error": str(exc)},
            status=status.HTTP_503_SERVICE_UNAVAILABLE,
        )

    except GoogleEmailNotVerifiedError as exc:
        return None, Response(
            {"error": str(exc)},
            status=status.HTTP_403_FORBIDDEN,
        )

    except GoogleAuthVerificationError as exc:
        return None, Response(
            {"error": str(exc)},
            status=status.HTTP_401_UNAUTHORIZED,
        )

    except GoogleAuthTransportError as exc:
        return None, Response(
            {"error": str(exc)},
            status=status.HTTP_502_BAD_GATEWAY,
        )


def _get_applicant_onboarding_state(applicant):
    registration = Registration.objects.filter(applicant=applicant).first()
    membership = Membership.objects.filter(applicant=applicant).first()
    has_successful_payment = applicant.payments.filter(status="SUCCESSFUL").exists()
    is_membership_active = bool(membership and membership.status == "ACTIVE")
    is_registration_complete = bool(
        registration
        and registration.status in ("REGISTERED", "UNDER_REVIEW", "APPROVED")
    )
    return {
        "registration": registration,
        "membership": membership,
        "has_successful_payment": has_successful_payment,
        "is_membership_active": is_membership_active,
        "is_registration_complete": is_registration_complete,
    }


# =========================================================
# GOOGLE REGISTRATION PREFILL / VERIFICATION
# =========================================================

class GoogleRegisterVerifyView(APIView):

    def post(self, request):
        google_user, error_response = _verify_google_credential_or_error(request)
        if error_response is not None:
            return error_response

        existing_applicant = Applicant.objects.filter(
            email__iexact=google_user["email"]
        ).first()

        if existing_applicant:
            onboarding = _get_applicant_onboarding_state(existing_applicant)
            registration = onboarding["registration"]

            if (
                existing_applicant.email_verified
                or existing_applicant.mobile_verified
                or existing_applicant.payments.exists()
                or onboarding["is_membership_active"]
                or onboarding["is_registration_complete"]
                or (registration and registration.status == "REJECTED")
            ):
                return Response(
                    {
                        "error": (
                            "An account with this email already exists. "
                            "Please log in instead."
                        ),
                        "code": "ACCOUNT_EXISTS",
                    },
                    status=status.HTTP_409_CONFLICT,
                )

        return Response(
            {
                "verified": True,
                "message": (
                    "Google account verified. Please enter your mobile number "
                    "and complete OTP verification."
                ),
                "google_user": {
                    "email": google_user["email"],
                    "full_name": google_user["full_name"],
                },
            },
            status=status.HTTP_200_OK,
        )


# =========================================================
# GOOGLE LOGIN
# =========================================================

class GoogleLoginView(APIView):

    def post(self, request):
        google_user, error_response = _verify_google_credential_or_error(request)
        if error_response is not None:
            return error_response

        applicants = Applicant.objects.filter(email__iexact=google_user["email"])
        applicant_count = applicants.count()

        if applicant_count == 0:
            return Response(
                {
                    "error": (
                        "No ZayloPe account found with this Google email. "
                        "Please complete registration first."
                    ),
                    "code": "ACCOUNT_NOT_FOUND",
                    "registered": False,
                    "redirect_to": "/register",
                    "google_user": {
                        "email": google_user["email"],
                        "full_name": google_user["full_name"],
                    },
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        if applicant_count > 1:
            return Response(
                {"error": "No unique applicant found with this email."},
                status=status.HTTP_409_CONFLICT,
            )

        applicant = applicants.first()

        if not applicant.email_verified and not applicant.mobile_verified:
            return Response(
                {
                    "error": "Please complete OTP verification and registration first.",
                    "code": "VERIFICATION_REQUIRED",
                    "registered": False,
                    "redirect_to": "/register",
                    "next_step": 1,
                    "google_user": {
                        "email": applicant.email,
                        "full_name": applicant.full_name,
                    },
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        onboarding = _get_applicant_onboarding_state(applicant)
        registration = onboarding["registration"]
        membership = onboarding["membership"]

        if registration and registration.status == "REJECTED":
            return Response(
                {
                    "error": (
                        "Your registration application was rejected. "
                        "Please contact support."
                    ),
                    "code": "REGISTRATION_REJECTED",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if membership and membership.status == "INACTIVE":
            return Response(
                {
                    "error": (
                        "Your membership is currently inactive. "
                        "Please contact support."
                    ),
                    "code": "MEMBERSHIP_INACTIVE",
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        if not (
            onboarding["is_membership_active"]
            or onboarding["has_successful_payment"]
            or onboarding["is_registration_complete"]
        ):
            return Response(
                {
                    "error": (
                        "Please complete your membership payment to finish "
                        "registration."
                    ),
                    "code": "PAYMENT_REQUIRED",
                    "registered": False,
                    "redirect_to": "/register",
                    "next_step": 3,
                    "applicant_id": applicant.id,
                    "verification_type": (
                        "email" if applicant.email_verified else "mobile"
                    ),
                    "google_user": {
                        "email": applicant.email,
                        "full_name": applicant.full_name,
                    },
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        first_name = (
            applicant.full_name.split()[0]
            if applicant.full_name and applicant.full_name.split()
            else applicant.email.split("@")[0]
        )

        user = User.objects.filter(username=applicant.email.lower()).first()
        if not user:
            user = User.objects.filter(email__iexact=applicant.email).first()

        if not user:
            user = User(
                username=applicant.email.lower(),
                email=applicant.email,
                first_name=first_name,
            )
            user.set_unusable_password()
            user.save()
        else:
            update_fields = []
            if not user.email:
                user.email = applicant.email
                update_fields.append("email")
            if not user.first_name:
                user.first_name = first_name
                update_fields.append("first_name")
            if update_fields:
                user.save(update_fields=update_fields)

        if not user.is_active:
            return Response(
                {"error": "This account is inactive."},
                status=status.HTTP_403_FORBIDDEN,
            )

        token, _ = Token.objects.get_or_create(user=user)

        return Response(
            {
                "message": "Login successful.",
                "token": token.key,
                "email": applicant.email,
                "user": {
                    "first_name": user.first_name,
                    "email": user.email,
                    "full_name": applicant.full_name,
                },
                "registration_status": registration.status if registration else None,
                "membership_status": membership.status if membership else None,
                "redirect_to": "/dashboard",
            },
            status=status.HTTP_200_OK,
        )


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

        return Response(serializer.data)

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

        return Response({
            "message": "Profile updated successfully.",
            "profile": serializer.data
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

        # First-time password setup for OTP login users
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
