
from rest_framework import serializers

from .models import (
    Applicant,
    ApplicantAddress,
    ApplicantNotification,
    NotificationBroadcast,
    UserNotification,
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

    def validate_pan_number(self, value):
        value = value.strip().upper()

        if value and not serializers.RegexField(
            regex=r'^[A-Z]{5}[0-9]{4}[A-Z]$'
        ).run_validation(value):
            raise serializers.ValidationError(
                "Enter a valid PAN number."
            )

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


# ==========================================
# REAL-TIME USER NOTIFICATIONS SERIALIZERS
# ==========================================

class UserNotificationSerializer(serializers.ModelSerializer):

    sender = serializers.SerializerMethodField()

    class Meta:
        model = UserNotification
        fields = [
            'id',
            'title',
            'message',
            'category',
            'action_label',
            'action_route',
            'is_read',
            'sender',
            'created_at',
        ]

    def get_sender(self, obj):
        if obj.sender:
            return obj.sender.get_full_name() or obj.sender.username or "ZayloPe Admin"
        return "ZayloPe Admin"


class AdminNotificationSendSerializer(serializers.Serializer):

    title = serializers.CharField(max_length=200, trim_whitespace=True)
    message = serializers.CharField(trim_whitespace=True)
    category = serializers.ChoiceField(
        choices=[choice[0] for choice in NotificationBroadcast.CATEGORY_CHOICES],
        default="Announcement",
        required=False,
    )
    action_label = serializers.CharField(max_length=80, required=False, allow_blank=True, default="")
    action_route = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    target_audience = serializers.ChoiceField(
        choices=[choice[0] for choice in NotificationBroadcast.AUDIENCE_CHOICES],
        default="ALL",
        required=False,
    )
    recipient_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1),
        required=False,
        allow_empty=True,
    )
    recipient_emails = serializers.ListField(
        child=serializers.EmailField(),
        required=False,
        allow_empty=True,
    )
