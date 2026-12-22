
from rest_framework import serializers

from .models import (
    Applicant,
    ApplicantAddress,
    ApplicantNotification,
)


# ==========================================
# APPLICANT REGISTRATION SERIALIZER
# ==========================================

class ApplicantSerializer(serializers.ModelSerializer):

    class Meta:
        model = Applicant

        fields = [
            'id',
            'full_name',
            'mobile_number',
            'email',
            'mobile_verified',
            'email_verified',
            'created_at',
            'updated_at',
        ]

        read_only_fields = [
            'id',
            'mobile_verified',
            'email_verified',
            'created_at',
            'updated_at',
        ]

    def validate_email(self, value):
        email = value.strip().lower()

        existing_applicant = Applicant.objects.filter(
            email__iexact=email
        )

        if self.instance:
            existing_applicant = existing_applicant.exclude(
                id=self.instance.id
            )

        if existing_applicant.exists():
            raise serializers.ValidationError(
                "An account with this email already exists."
            )

        return email


# ==========================================
# MY ACCOUNT PROFILE SERIALIZER
# ==========================================

class ApplicantProfileSerializer(serializers.ModelSerializer):

    membership_id = serializers.SerializerMethodField()

    profile_image = serializers.ImageField(
        required=False,
        allow_null=True
    )

    class Meta:
        model = Applicant

        fields = [
            'id',
            'membership_id',
            'role',
            'full_name',
            'mobile_number',
            'email',
            'date_of_birth',
            'gender',
            'whatsapp_link',
            'pan_name',
            'pan_number',
            'gst_applicable',
            'profile_image',
            'mobile_verified',
            'email_verified',
        ]

        read_only_fields = [
            'id',
            'membership_id',
            'role',
            'email',
            'mobile_verified',
            'email_verified',
        ]

    def get_membership_id(self, obj):
        try:
            membership = obj.membership

            if membership.status == 'ACTIVE':
                return membership.membership_id or ""

            return ""

        except Applicant.membership.RelatedObjectDoesNotExist:
            return ""

    # ==========================================
    # PROFILE IMAGE VALIDATION
    # ==========================================

    def validate_profile_image(self, value):

        if value is None:
            return value

        # Maximum upload size: 5 MB
        max_size = 5 * 1024 * 1024

        if value.size > max_size:
            raise serializers.ValidationError(
                "Profile image must not exceed 5 MB."
            )

        # Django ImageField validates the image content.
        # Pillow provides the actual decoded image format.
        image = getattr(value, "image", None)

        if image is None:
            raise serializers.ValidationError(
                "Invalid image file."
            )

        actual_format = getattr(image, "format", None)

        # Only actual PNG and JPEG images are accepted.
        allowed_formats = [
            "PNG",
            "JPEG",
        ]

        if actual_format not in allowed_formats:
            raise serializers.ValidationError(
                "Only PNG, JPG and JPEG images are allowed."
            )

        return value

    # ==========================================
    # PAN NUMBER VALIDATION
    # ==========================================

    def validate_pan_number(self, value):

        value = value.strip().upper()

        if value:
            pan_validator = serializers.RegexField(
                regex=r'^[A-Z]{5}[0-9]{4}[A-Z]$'
            )

            pan_validator.run_validation(value)

        if (
            self.instance
            and self.instance.pan_number
            and value != self.instance.pan_number
        ):
            raise serializers.ValidationError(
                "PAN number cannot be changed once added."
            )

        return value


# ==========================================
# MY ACCOUNT ADDRESS SERIALIZER
# ==========================================

class ApplicantAddressSerializer(serializers.ModelSerializer):

    class Meta:
        model = ApplicantAddress

        fields = [
            'id',
            'house',
            'area',
            'landmark',
            'pin_code',
            'locality',
            'city',
            'state',
        ]

        read_only_fields = ['id']

    def validate_pin_code(self, value):

        value = value.strip()

        if value and not value.isdigit():
            raise serializers.ValidationError(
                "PIN code must contain only numbers."
            )

        if value and len(value) != 6:
            raise serializers.ValidationError(
                "PIN code must contain exactly 6 digits."
            )

        return value


# ==========================================
# MY ACCOUNT NOTIFICATION SERIALIZER
# ==========================================

class ApplicantNotificationSerializer(serializers.ModelSerializer):

    class Meta:
        model = ApplicantNotification

        fields = [
            'email_notifications',
            'sms_notifications',
            'whatsapp_notifications',
        ]
