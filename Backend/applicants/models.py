
from django.db import models


class Applicant(models.Model):

    full_name = models.CharField(max_length=150)

    mobile_number = models.CharField(max_length=15)

    email = models.EmailField(
        max_length=254,
        unique=True
    )

    mobile_verified = models.BooleanField(default=False)

    email_verified = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.full_name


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
