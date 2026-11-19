
from django.db import models


class Applicant(models.Model):

    full_name = models.CharField(max_length=150)

    mobile_number = models.CharField(max_length=15)

    email = models.EmailField(max_length=254)

    mobile_verified = models.BooleanField(default=False)

    email_verified = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.full_name


class ApplicantBankDetails(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name='bank_details'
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

    def save(self, *args, **kwargs):

        if self.account_number and not self.account_number_is_encrypted:

            from .encryption import encrypt_account_number

            self.account_number = encrypt_account_number(
                self.account_number
            )

            self.account_number_is_encrypted = True

        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.applicant.full_name} - Bank Details"


class ApplicantOTP(models.Model):

    VERIFICATION_CHOICES = [
        ('mobile', 'Mobile'),
        ('email', 'Email'),
    ]

    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name='otp_records'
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
