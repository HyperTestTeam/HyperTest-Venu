
from django.db import models
from django.utils import timezone

from applicants.models import Applicant
from payments.models import Payment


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


# ==========================================
# MEMBERSHIP
# ==========================================

class Membership(models.Model):

    MEMBERSHIP_STATUS = [
        ('ACTIVE', 'Active'),
        ('INACTIVE', 'Inactive'),
    ]

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name='membership'
    )

    payment = models.OneToOneField(
        Payment,
        on_delete=models.PROTECT,
        related_name='membership'
    )

    status = models.CharField(
        max_length=20,
        choices=MEMBERSHIP_STATUS,
        default='ACTIVE'
    )

    activated_at = models.DateTimeField(
        default=timezone.now
    )

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - {self.status}"


# ==========================================
# COUPON COIN WALLET
# ==========================================

class CouponCoinWallet(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name='coupon_coin_wallet'
    )

    balance = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.applicant.full_name} - {self.balance} Coins"


# ==========================================
# COUPON COIN TRANSACTION HISTORY
# ==========================================

class CouponCoinTransaction(models.Model):

    TRANSACTION_TYPES = [
        ('CREDIT', 'Credit'),
        ('DEBIT', 'Debit'),
    ]

    wallet = models.ForeignKey(
        CouponCoinWallet,
        on_delete=models.CASCADE,
        related_name='transactions'
    )

    transaction_type = models.CharField(
        max_length=10,
        choices=TRANSACTION_TYPES
    )

    amount = models.PositiveIntegerField()

    balance_after = models.PositiveIntegerField()

    payment = models.OneToOneField(
        Payment,
        on_delete=models.PROTECT,
        related_name='coupon_coin_transaction',
        null=True,
        blank=True
    )

    description = models.CharField(
        max_length=255,
        blank=True
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return (
            f"{self.wallet.applicant.full_name} - "
            f"{self.transaction_type} - {self.amount} Coins"
        )
