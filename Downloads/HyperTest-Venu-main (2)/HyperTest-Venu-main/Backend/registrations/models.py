
from django.db import models
from django.utils import timezone
from applicants.models import Applicant


class Registration(models.Model):

    REGISTRATION_STATUS = [
        ('DRAFT', 'Draft'),
        ('SUBMITTED', 'Submitted'),
        ('VERIFICATION_PENDING', 'Verification Pending'),
        ('PAYMENT_PENDING', 'Payment Pending'),
        ('PAYMENT_FAILED', 'Payment Failed'),
        ('REGISTERED', 'Registered'),
        ('UNDER_REVIEW', 'Under Review'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
    ]

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name='registration'
    )

    registration_id = models.CharField(
        max_length=20,
        unique=True,
        null=True,
        blank=True
    )

    status = models.CharField(
        max_length=30,
        choices=REGISTRATION_STATUS,
        default='DRAFT'
    )

    registered_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):

        if self.status == 'REGISTERED':

            if not self.registration_id:
                year = timezone.now().year

                last_registration = (
                    Registration.objects
                    .filter(registration_id__startswith=f'REG-{year}-')
                    .order_by('-registration_id')
                    .first()
                )

                if last_registration:
                    last_number = int(
                        last_registration.registration_id.split('-')[-1]
                    )
                    next_number = last_number + 1
                else:
                    next_number = 1

                self.registration_id = (
                    f'REG-{year}-{next_number:06d}'
                )

            if not self.registered_at:
                self.registered_at = timezone.now()

        super().save(*args, **kwargs)

    def __str__(self):
        return self.registration_id or f"Registration - {self.applicant.full_name}"
