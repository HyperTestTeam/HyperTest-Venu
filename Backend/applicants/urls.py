
from django.urls import path

from .views import (
    ApplicantRegistrationView,
    OTPRequestView,
    OTPVerifyView,
    OTPResendView,
    LoginOTPRequestView,
    LoginOTPVerifyView,
    GoogleLoginView,
    TokenRefreshView,
    LogoutView,
    LogoutAllSessionsView,
    SessionStatusView,
    MyAccountProfileView,
    MyAccountAddressView,
    MyAccountNotificationView,
    MyAccountChangePasswordView,
)

urlpatterns = [

    # =====================================================
    # APPLICANT REGISTRATION
    # =====================================================

    path(
        '',
        ApplicantRegistrationView.as_view(),
        name='applicant-registration'
    ),

    # =====================================================
    # REGISTRATION OTP
    # =====================================================

    path(
        'otp/request/',
        OTPRequestView.as_view(),
        name='otp-request'
    ),

    path(
        'otp/verify/',
        OTPVerifyView.as_view(),
        name='otp-verify'
    ),

    path(
        'otp/resend/',
        OTPResendView.as_view(),
        name='otp-resend'
    ),

    # =====================================================
    # LOGIN OTP
    # =====================================================

    path(
        'login/otp/request/',
        LoginOTPRequestView.as_view(),
        name='login-otp-request'
    ),

    path(
        'login/otp/verify/',
        LoginOTPVerifyView.as_view(),
        name='login-otp-verify'
    ),

    path(
        'login/google/',
        GoogleLoginView.as_view(),
        name='google-login'
    ),

    # PERSISTENT SESSION / TOKEN REFRESH / LOGOUT
    path(
        'auth/refresh/',
        TokenRefreshView.as_view(),
        name='auth-token-refresh'
    ),

    path(
        'auth/logout/',
        LogoutView.as_view(),
        name='auth-logout'
    ),

    path(
        'auth/logout-all/',
        LogoutAllSessionsView.as_view(),
        name='auth-logout-all'
    ),

    path(
        'auth/session/',
        SessionStatusView.as_view(),
        name='auth-session-status'
    ),

    # =====================================================
    # MY ACCOUNT - PROFILE
    # GET / PATCH
    # =====================================================

    path(
        'my-account/',
        MyAccountProfileView.as_view(),
        name='my-account'
    ),

    # =====================================================
    # MY ACCOUNT - ADDRESS
    # GET / PUT / PATCH
    # =====================================================

    path(
        'address/',
        MyAccountAddressView.as_view(),
        name='my-account-address'
    ),

    # =====================================================
    # MY ACCOUNT - NOTIFICATIONS
    # GET / PATCH
    # =====================================================

    path(
        'notifications/',
        MyAccountNotificationView.as_view(),
        name='my-account-notifications'
    ),

    # =====================================================
    # MY ACCOUNT - CHANGE PASSWORD
    # POST
    # =====================================================

    path(
        'change-password/',
        MyAccountChangePasswordView.as_view(),
        name='my-account-change-password'
    ),

]
