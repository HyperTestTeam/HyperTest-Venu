
from datetime import timedelta

from django.utils import timezone
from django.conf import settings

from rest_framework import generics, status
from rest_framework.permissions import IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Applicant, ApplicantBankDetails, ApplicantOTP
from .serializers import ApplicantSerializer
from .bank_serializers import ApplicantBankDetailsSerializer
from .otp_serializers import OTPRequestSerializer, OTPVerifySerializer
from .otp_service import (
    generate_otp,
    hash_otp,
    get_otp_expiry,
    validate_otp_record,
)


# Applicant Registration
class ApplicantRegistrationView(generics.CreateAPIView):

    queryset = Applicant.objects.all()
    serializer_class = ApplicantSerializer


# Applicant Bank Details
class ApplicantBankDetailsView(generics.CreateAPIView):

    queryset = ApplicantBankDetails.objects.all()
    serializer_class = ApplicantBankDetailsSerializer
    permission_classes = [IsAdminUser]


# OTP Request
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

        # Check whether this type is already verified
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

        # Limit OTP requests to 5 per hour
        one_hour_ago = timezone.now() - timedelta(hours=1)

        recent_requests = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type,
            created_at__gte=one_hour_ago
        ).count()

        if recent_requests >= 5:
            return Response(
                {"error": "OTP request limit reached. Try again later."},
                status=status.HTTP_429_TOO_MANY_REQUESTS
            )

        # Cooldown of 60 seconds between requests
        latest_otp = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type
        ).order_by("-created_at").first()

        if latest_otp:
            cooldown_end = latest_otp.created_at + timedelta(seconds=60)

            if timezone.now() < cooldown_end:
                return Response(
                    {"error": "Please wait 60 seconds before requesting another OTP."},
                    status=status.HTTP_429_TOO_MANY_REQUESTS
                )

        # SMS and email delivery are not configured yet.
        # Do not create an OTP record until delivery is available.

        return Response(
    {
        "message": "OTP delivery is not configured yet.",
        "verification_type": verification_type,
        "delivery_configured": False
    },
    status=status.HTTP_503_SERVICE_UNAVAILABLE
)

        # Delivery is not configured yet.
        # OTP is intentionally not returned or logged.
        return Response(
            {
                "message": "OTP created, but delivery is not configured yet.",
                "verification_type": verification_type,
                "delivery_configured": False
            },
            status=status.HTTP_503_SERVICE_UNAVAILABLE
        )


# OTP Verification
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

        # Already verified?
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

        # Find the latest unverified OTP
        otp_record = ApplicantOTP.objects.filter(
            applicant=applicant,
            verification_type=verification_type,
            is_verified=False
        ).order_by("-created_at").first()

        if not otp_record:
            return Response(
                {"error": "No active OTP found. Please request a new OTP."},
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

        # Update applicant verification status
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


# OTP Resend
class OTPResendView(OTPRequestView):
    pass
