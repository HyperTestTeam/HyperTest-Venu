
from datetime import timedelta

from django.utils import timezone
from django.core.mail import send_mail
from django.conf import settings

from rest_framework import generics, status
from rest_framework.response import Response
from rest_framework.views import APIView

from django.contrib.auth.models import User
from rest_framework.authtoken.models import Token

from .models import Applicant, ApplicantOTP
from .serializers import ApplicantSerializer
from .otp_serializers import OTPRequestSerializer, OTPVerifySerializer
from .otp_service import (
    generate_otp,
    hash_otp,
    get_otp_expiry,
    validate_otp_record,
)


# =========================================================
# APPLICANT REGISTRATION
# =========================================================

class ApplicantRegistrationView(generics.CreateAPIView):
    queryset = Applicant.objects.all()
    serializer_class = ApplicantSerializer


# =========================================================
# OTP REQUEST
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

        # OTP REQUEST LIMIT: 5 PER HOUR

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

        # OTP COOLDOWN: 60 SECONDS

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

        # MOBILE OTP

        if verification_type == "mobile":
            return Response(
                {
                    "message": "SMS delivery is not configured yet.",
                    "verification_type": "mobile",
                    "delivery_configured": False
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE
            )

        # EMAIL OTP GENERATION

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

        try:

            sent_count = send_mail(
                subject=email_subject,
                message=email_message,
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[applicant.email],
                fail_silently=False,
            )

            if sent_count != 1:
                otp_record.delete()

                return Response(
                    {
                        "error": "Unable to send OTP email. Please try again."
                    },
                    status=status.HTTP_502_BAD_GATEWAY
                )

        except Exception:

            otp_record.delete()

            return Response(
                {
                    "error": "Email delivery failed. Please try again later."
                },
                status=status.HTTP_502_BAD_GATEWAY
            )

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
# OTP VERIFICATION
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

            applicant.save(
                update_fields=["mobile_verified"]
            )

        elif verification_type == "email":

            applicant.email_verified = True

            applicant.save(
                update_fields=["email_verified"]
            )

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
    """
    Reuses OTP request validation, rate limiting,
    cooldown restrictions, and email delivery.
    """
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
                {"error": "Please verify your email during registration first."},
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

        try:
            sent_count = send_mail(
                subject="ZayloPe Login OTP",
                message=(
                    f"Hello {applicant.full_name},\n\n"
                    f"Your login OTP is: {otp}\n\n"
                    "This OTP is valid for 5 minutes.\n"
                    "Do not share this code with anyone.\n\n"
                    "Regards,\nZayloPe Team"
                ),
                from_email=settings.DEFAULT_FROM_EMAIL,
                recipient_list=[applicant.email],
                fail_silently=False
            )

            if sent_count != 1:
                otp_record.delete()

                return Response(
                    {"error": "Unable to send login OTP."},
                    status=status.HTTP_502_BAD_GATEWAY
                )

        except Exception:
            otp_record.delete()

            return Response(
                {"error": "Email delivery failed."},
                status=status.HTTP_502_BAD_GATEWAY
            )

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
