from django.urls import path

from .views import (
    CouponCoinWalletView,
    AffiliateEarningsWalletView,
    WithdrawalView,
    RazorpayXWebhookView,
    GeneratedCouponView,
)

urlpatterns = [
    path(
        "coupon-coins/",
        CouponCoinWalletView.as_view(),
        name="coupon-coin-wallet"
    ),

    path(
        "earnings/",
        AffiliateEarningsWalletView.as_view(),
        name="affiliate-earnings-wallet"
    ),

    path(
        "withdrawals/",
        WithdrawalView.as_view(),
        name="withdrawal-list-create"
    ),

    path(
        "razorpayx/webhook/",
        RazorpayXWebhookView.as_view(),
        name="razorpayx-webhook"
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
]