
import uuid
from django.db import models
from applicants.models import Applicant


class Payment(models.Model):

    PAYMENT_STATUS = [
        ('INITIATED', 'Initiated'),
        ('PENDING', 'Pending'),
        ('SUCCESSFUL', 'Successful'),
        ('FAILED', 'Failed'),
        ('CANCELLED', 'Cancelled'),
        ('REFUNDED', 'Refunded'),
    ]

    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name='payments'
    )

    internal_transaction_reference = models.UUIDField(
        default=uuid.uuid4,
        unique=True,
        editable=False
    )

    gateway_transaction_reference = models.CharField(
        max_length=150,
        blank=True,
        null=True
    )

    amount = models.DecimalField(
        max_digits=10,
        decimal_places=2
    )

    currency = models.CharField(max_length=3)

    status = models.CharField(
        max_length=20,
        choices=PAYMENT_STATUS,
        default='INITIATED'
    )

    failure_details = models.TextField(blank=True)

    paid_at = models.DateTimeField(
        null=True,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - {self.status}"
