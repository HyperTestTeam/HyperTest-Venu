from django.urls import path

from .views import (
    CouponCoinWalletView,
    AffiliateEarningsWalletView,
    WithdrawalView,
    RazorpayXWebhookView,
    AffiliateLinkView,
    AffiliateLinkActionView,
    PublicAffiliateReferralView,
    AffiliateCommissionCreditView,
    GeneratedCouponView,
    CouponValidateView,
    CouponRedeemView,
)

urlpatterns = [
    # Coupon coin wallet
    path(
        "coupon-coins/",
        CouponCoinWalletView.as_view(),
        name="coupon-coin-wallet"
    ),

    # Affiliate earnings wallet
    path(
        "earnings/",
        AffiliateEarningsWalletView.as_view(),
        name="affiliate-earnings-wallet"
    ),

    # Withdrawal requests and history
    path(
        "withdrawals/",
        WithdrawalView.as_view(),
        name="withdrawal-list-create"
    ),

    path(
        "razorpayx/webhook/",
        RazorpayXWebhookView.as_view(),
        name='razorpayx-withdrawal-webhook'
    ),

    # Affiliate link save and history
    path(
        'affiliate/links/',
        AffiliateLinkView.as_view(),
        name='affiliate-links'
    ),

    # Affiliate link action tracking
    path(
        'affiliate/links/<int:link_id>/actions/',
        AffiliateLinkActionView.as_view(),
        name='affiliate-link-actions'
    ),

    # Public affiliate referral lookup
    path(
        'affiliate/resolve/<str:membership_id>/<str:unique_id>/',
        PublicAffiliateReferralView.as_view(),
        name='public-affiliate-referral'
    ),

    # Internal affiliate commission credit after Ecommerce order dispatch
    path(
        'affiliate/commissions/credit/',
        AffiliateCommissionCreditView.as_view(),
        name='affiliate-commission-credit'
    ),

    path(
        "coupons/",
        GeneratedCouponView.as_view(),
        name="generated-coupons"
    ),

    path(
        "coupons/generate/",
        GeneratedCouponView.as_view(),
        name="generate-coupon"
    ),

    path(
        "coupons/validate/",
        CouponValidateView.as_view(),
        name="validate-coupon"
    ),

    path(
        "coupons/redeem/",
        CouponRedeemView.as_view(),
        name="redeem-coupon"
    ),
]