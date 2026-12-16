
import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class Applicant(models.Model):

    ROLE_CHOICES = [
        ("", "Not Assigned"),
        ("ZP-Affiliate", "ZP-Affiliate"),
    ]

    GENDER_CHOICES = [
        ("Male", "Male"),
        ("Female", "Female"),
    ]

    full_name = models.CharField(max_length=150)
    mobile_number = models.CharField(max_length=15)
    email = models.EmailField(max_length=254, unique=True)

    # Role is assigned only after successful ₹599 payment
    role = models.CharField(
        max_length=30,
        choices=ROLE_CHOICES,
        default="",
        blank=True
    )

    # Profile information
    date_of_birth = models.DateField(null=True, blank=True)

    gender = models.CharField(
        max_length=10,
        choices=GENDER_CHOICES,
        blank=True,
        default=""
    )

    whatsapp_link = models.URLField(
        max_length=255,
        blank=True,
        default=""
    )

    pan_name = models.CharField(
        max_length=150,
        blank=True,
        default=""
    )

    pan_number = models.CharField(
        max_length=10,
        blank=True,
        default=""
    )

    gst_applicable = models.BooleanField(default=False)

    # Verification information
    mobile_verified = models.BooleanField(default=False)
    email_verified = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.full_name} ({self.role or 'No Role'})"


class ApplicantBankDetails(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name="bank_details"
    )

    account_holder_name = models.CharField(max_length=150)
    bank_name = models.CharField(max_length=150)

    account_number = models.CharField(max_length=255)

    account_number_is_encrypted = models.BooleanField(
        default=False,
        editable=False
    )

    ifsc_code = models.CharField(max_length=11)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - Bank Details"


class ApplicantAddress(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name="address"
    )

    house = models.CharField(max_length=150, blank=True, default="")
    area = models.CharField(max_length=150, blank=True, default="")
    landmark = models.CharField(max_length=150, blank=True, default="")
    pin_code = models.CharField(max_length=6, blank=True, default="")
    locality = models.CharField(max_length=150, blank=True, default="")
    city = models.CharField(max_length=100, blank=True, default="")
    state = models.CharField(max_length=100, blank=True, default="")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - Address"


class ApplicantNotification(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name="notification_preferences"
    )

    email_notifications = models.BooleanField(default=True)
    sms_notifications = models.BooleanField(default=False)
    whatsapp_notifications = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - Notifications"


class ApplicantOTP(models.Model):

    VERIFICATION_CHOICES = [
        ("mobile", "Mobile"),
        ("email", "Email"),
    ]

    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name="otp_records"
    )

    verification_type = models.CharField(
        max_length=10,
        choices=VERIFICATION_CHOICES
    )

    otp_hash = models.CharField(max_length=255)
    expires_at = models.DateTimeField()
    attempts = models.PositiveIntegerField(default=0)
    is_verified = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.applicant.full_name} - {self.verification_type} OTP"


class UserSession(models.Model):
    """Server-side persistent authentication session with expiring access and refresh tokens."""

    session_id = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="auth_sessions",
    )
    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="auth_sessions",
    )
    access_token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    refresh_token_hash = models.CharField(max_length=64, unique=True, db_index=True)
    expires_at = models.DateTimeField(db_index=True)
    refresh_expires_at = models.DateTimeField(db_index=True)
    last_activity_at = models.DateTimeField(default=timezone.now)
    revoked_at = models.DateTimeField(null=True, blank=True)
    is_active = models.BooleanField(default=True, db_index=True)
    user_agent = models.CharField(max_length=255, blank=True, default="")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def is_access_expired(self, now=None):
        current = now or timezone.now()
        return current >= self.expires_at

    def is_session_expired(self, now=None):
        current = now or timezone.now()
        return current >= self.refresh_expires_at

    def revoke(self, now=None):
        if self.is_active or self.revoked_at is None:
            self.is_active = False
            self.revoked_at = self.revoked_at or now or timezone.now()
            self.save(update_fields=["is_active", "revoked_at"])

    def __str__(self):
        status_label = "Active" if self.is_active and self.revoked_at is None else "Revoked"
        return f"{self.user.username} - {self.session_id} ({status_label})"


class NotificationBroadcast(models.Model):
    """Admin-authored notification broadcast dispatched to HyperTest-Venu users."""

    CATEGORY_CHOICES = [
        ("Announcement", "Announcement"),
        ("Product", "Product"),
        ("Offer", "Offer"),
        ("Earnings", "Earnings"),
        ("System", "System"),
    ]

    AUDIENCE_CHOICES = [
        ("ALL", "All Users"),
        ("AFFILIATES", "All Affiliates"),
        ("ACTIVE_MEMBERS", "Active Members"),
        ("SELECTED", "Selected Recipients"),
    ]

    title = models.CharField(max_length=200)
    message = models.TextField()
    category = models.CharField(
        max_length=50,
        choices=CATEGORY_CHOICES,
        default="Announcement",
    )
    action_label = models.CharField(max_length=80, blank=True, default="")
    action_route = models.CharField(max_length=120, blank=True, default="")
    target_audience = models.CharField(
        max_length=20,
        choices=AUDIENCE_CHOICES,
        default="ALL",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="sent_notification_broadcasts",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.title} ({self.target_audience})"


class UserNotification(models.Model):
    """Per-recipient notification item supporting real-time delivery and read tracking."""

    broadcast = models.ForeignKey(
        NotificationBroadcast,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name="deliveries",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="user_notifications",
    )
    sender = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="dispatched_notifications",
    )
    title = models.CharField(max_length=200)
    message = models.TextField()
    category = models.CharField(max_length=50, default="Announcement")
    action_label = models.CharField(max_length=80, blank=True, default="")
    action_route = models.CharField(max_length=120, blank=True, default="")
    is_read = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        indexes = [
            models.Index(
                fields=["recipient", "is_read", "-created_at"],
                name="usernotif_rec_read_idx",
            ),
            models.Index(
                fields=["recipient", "-id"],
                name="usernotif_rec_id_idx",
            ),
        ]

    def __str__(self):
        return f"{self.title} -> {self.recipient.username}"
