
from django.urls import path

from .views import (
    CouponCoinWalletView,
    AffiliateEarningsWalletView,
    WithdrawalView,
    RazorpayXWebhookView,
)

urlpatterns = [
    path(
        'coupon-coins/',
        CouponCoinWalletView.as_view(),
        name='coupon-coin-wallet'
    ),

    path(
        'earnings/',
        AffiliateEarningsWalletView.as_view(),
        name='affiliate-earnings-wallet'
    ),

    path(
        'withdrawals/',
        WithdrawalView.as_view(),
        name='withdrawal-list-create'
    ),

    path(
        'withdrawals/webhook/',
        RazorpayXWebhookView.as_view(),
        name='razorpayx-withdrawal-webhook'
    ),
]
