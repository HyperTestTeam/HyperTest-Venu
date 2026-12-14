
from django.db import models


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
