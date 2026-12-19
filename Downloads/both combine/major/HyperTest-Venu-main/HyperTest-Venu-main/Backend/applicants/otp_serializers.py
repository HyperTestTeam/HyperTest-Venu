
from rest_framework import serializers
from .models import ApplicantOTP


class OTPRequestSerializer(serializers.Serializer):

    applicant_id = serializers.IntegerField()

    verification_type = serializers.ChoiceField(
        choices=ApplicantOTP.VERIFICATION_CHOICES
    )


class OTPVerifySerializer(serializers.Serializer):

    applicant_id = serializers.IntegerField()

    verification_type = serializers.ChoiceField(
        choices=ApplicantOTP.VERIFICATION_CHOICES
    )

    otp = serializers.CharField(
        min_length=6,
        max_length=6,
        trim_whitespace=True
    )

    def validate_otp(self, value):

        if not value.isdigit():
            raise serializers.ValidationError(
                "OTP must contain only 6 digits."
            )

        return value
