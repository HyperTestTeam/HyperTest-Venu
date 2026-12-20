
from decimal import Decimal

from django.db import models, transaction
from django.utils import timezone
from django.core.validators import MinValueValidator

from applicants.models import Applicant
from payments.models import Payment


# ==========================================
# REGISTRATION
# ==========================================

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
                    .filter(
                        registration_id__startswith=f'REG-{year}-'
                    )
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
        return (
            self.registration_id
            or f"Registration - {self.applicant.full_name}"
        )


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

    membership_id = models.CharField(
        max_length=30,
        unique=True,
        null=True,
        blank=True,
        editable=False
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

    def save(self, *args, **kwargs):

        # Generate Membership ID only for active memberships.
        if self.status == 'ACTIVE' and not self.membership_id:

            with transaction.atomic():

                # Save first to obtain the database primary key.
                super().save(*args, **kwargs)

                # Generate permanent unique Membership ID.
                self.membership_id = (
                    f"ZP-MEM-{self.pk:06d}"
                )

                # Save generated Membership ID.
                super().save(
                    update_fields=[
                        'membership_id',
                        'updated_at'
                    ]
                )

            return

        super().save(*args, **kwargs)

    def __str__(self):
        return (
            f"{self.membership_id or 'Pending ID'} - "
            f"{self.applicant.full_name}"
        )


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
        return (
            f"{self.applicant.full_name} - "
            f"{self.balance} Coins"
        )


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
            f"{self.transaction_type} - "
            f"{self.amount} Coins"
        )


# ==========================================
# AFFILIATE EARNINGS WALLET
# ==========================================

class AffiliateEarningsWallet(models.Model):

    applicant = models.OneToOneField(
        Applicant,
        on_delete=models.CASCADE,
        related_name='affiliate_earnings_wallet'
    )

    total_earnings = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00')
    )

    available_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00')
    )

    pending_withdrawal = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00')
    )

    withdrawn_balance = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=Decimal('0.00')
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return (
            f"{self.applicant.full_name} - "
            f"₹{self.available_balance}"
        )


# ==========================================
# WITHDRAWAL TRANSACTION HISTORY
# ==========================================

class Withdrawal(models.Model):

    PAYMENT_METHODS = [
        ('BANK', 'Bank Account'),
        ('UPI', 'UPI'),
    ]

    WITHDRAWAL_STATUS = [
        ('PENDING', 'Pending'),
        ('APPROVED', 'Approved'),
        ('PROCESSING', 'Processing'),
        ('SUCCESS', 'Successful'),
        ('FAILED', 'Failed'),
        ('REJECTED', 'Rejected'),
    ]

    wallet = models.ForeignKey(
        AffiliateEarningsWallet,
        on_delete=models.PROTECT,
        related_name='withdrawals'
    )

    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        validators=[
            MinValueValidator(Decimal('0.01'))
        ]
    )

    payment_method = models.CharField(
        max_length=10,
        choices=PAYMENT_METHODS
    )

    upi_id = models.CharField(
        max_length=100,
        blank=True,
        default=''
    )

    status = models.CharField(
        max_length=20,
        choices=WITHDRAWAL_STATUS,
        default='PENDING'
    )

    payout_reference = models.CharField(
        max_length=150,
        blank=True,
        default=''
    )

    failure_reason = models.TextField(
        blank=True,
        default=''
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    reviewed_at = models.DateTimeField(
        null=True,
        blank=True
    )

    completed_at = models.DateTimeField(
        null=True,
        blank=True
    )

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return (
            f"{self.wallet.applicant.full_name} - "
            f"₹{self.amount} - {self.status}"
        )

# ==========================================
# GENERATED COUPONS
# ==========================================

class GeneratedCoupon(models.Model):

    COUPON_STATUS = [
        ('ACTIVE', 'Active'),
        ('EXPIRED', 'Expired'),
    ]

    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name='generated_coupons'
    )

    coupon_code = models.CharField(
        max_length=20,
        unique=True,
        db_index=True
    )

    status = models.CharField(
        max_length=20,
        choices=COUPON_STATUS,
        default='ACTIVE',
        db_index=True,
    )

    is_used = models.BooleanField(
        default=False,
        db_index=True,
    )

    used_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    used_order_number = models.CharField(
        max_length=80,
        blank=True,
        default='',
    )

    coins_deducted = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return self.coupon_code


# ==========================================
# AFFILIATE LINKS & ACTION TRACKING
# ==========================================

class AffiliateLink(models.Model):

    membership = models.ForeignKey(
        Membership,
        on_delete=models.CASCADE,
        related_name='affiliate_links',
    )

    product_id = models.CharField(
        max_length=150,
        db_index=True,
    )

    variant_id = models.CharField(
        max_length=150,
        blank=True,
        default='',
    )

    unique_id = models.CharField(
        max_length=150,
        blank=True,
        default='',
    )

    affiliate_url = models.TextField()
    click_count = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(
                fields=['membership', 'product_id'],
                name='afflink_member_product_idx',
            ),
        ]

    def __str__(self):
        return f"{self.membership.membership_id or self.membership_id} - {self.product_id}"


class AffiliateLinkAction(models.Model):

    ACTION_TYPES = [
        ('WHATSAPP', 'WhatsApp Share'),
        ('SHARE', 'More Sharing Options'),
        ('COPY', 'Copy Link'),
        ('CLICK', 'Link Click'),
    ]

    affiliate_link = models.ForeignKey(
        AffiliateLink,
        on_delete=models.CASCADE,
        related_name='actions',
    )

    action_type = models.CharField(
        max_length=20,
        choices=ACTION_TYPES,
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(
                fields=['action_type', 'created_at'],
                name='affaction_type_date_idx',
            ),
        ]

    def __str__(self):
        return f"{self.affiliate_link_id} - {self.action_type}"


class AffiliateCommissionTransaction(models.Model):
    """Idempotent ledger entry for affiliate commission credited after Ecommerce order dispatch."""

    wallet = models.ForeignKey(
        AffiliateEarningsWallet,
        on_delete=models.CASCADE,
        related_name='commission_transactions',
    )
    applicant = models.ForeignKey(
        Applicant,
        on_delete=models.CASCADE,
        related_name='commission_transactions',
    )
    affiliate_link = models.ForeignKey(
        AffiliateLink,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='commission_transactions',
    )
    order_number = models.CharField(max_length=80, unique=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.order_number} -> {self.applicant.email} (₹{self.amount})"
