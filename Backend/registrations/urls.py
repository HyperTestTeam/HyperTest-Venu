
from django.urls import path
from .views import CouponCoinWalletView

urlpatterns = [
    path(
        'coupon-coins/',
        CouponCoinWalletView.as_view(),
        name='coupon-coin-wallet'
    ),
]
