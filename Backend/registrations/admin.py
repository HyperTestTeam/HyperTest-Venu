
from django.contrib import admin
from .models import (
    AffiliateCommissionTransaction,
    AffiliateEarningsWallet,
    GeneratedCoupon,
    Registration,
    Withdrawal,
)


@admin.register(Registration)
class RegistrationAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'applicant',
        'registration_id',
        'status',
        'registered_at',
    )

    list_filter = ('status',)

    search_fields = (
        'registration_id',
        'applicant__full_name',
    )


@admin.register(AffiliateEarningsWallet)
class AffiliateEarningsWalletAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'applicant',
        'total_earnings',
        'available_balance',
        'pending_withdrawal',
        'withdrawn_balance',
    )

    search_fields = (
        'applicant__full_name',
        'applicant__email',
    )


@admin.register(Withdrawal)
class WithdrawalAdmin(admin.ModelAdmin):
    list_display = (
        'id',
        'wallet',
        'amount',
        'payment_method',
        'status',
        'created_at',
    )

    list_filter = (
        'status',
        'payment_method',
        'created_at',
    )

    search_fields = (
        'wallet__applicant__full_name',
        'wallet__applicant__email',
        'payout_reference',
    )

    readonly_fields = (
        'created_at',
        'updated_at',
    )


@admin.register(AffiliateCommissionTransaction)
class AffiliateCommissionTransactionAdmin(admin.ModelAdmin):

    list_display = (
        'order_number',
        'applicant',
        'amount',
        'affiliate_link',
        'created_at',
    )

    search_fields = (
        'order_number',
        'applicant__full_name',
        'applicant__email',
    )

    readonly_fields = (
        'created_at',
    )


@admin.register(GeneratedCoupon)
class GeneratedCouponAdmin(admin.ModelAdmin):

    list_display = (
        'coupon_code',
        'applicant',
        'status',
        'is_used',
        'coins_deducted',
        'used_order_number',
        'used_at',
        'created_at',
    )

    list_filter = ('status', 'is_used')

    search_fields = (
        'coupon_code',
        'used_order_number',
        'applicant__full_name',
        'applicant__email',
    )

    readonly_fields = (
        'created_at',
        'used_at',
    )
