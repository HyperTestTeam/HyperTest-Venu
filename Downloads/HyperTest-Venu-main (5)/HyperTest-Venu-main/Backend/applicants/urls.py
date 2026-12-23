from django.urls import path

from .views import (
    ApplicantRegistrationView,
    OTPRequestView,
    OTPVerifyView,
    OTPResendView,
    LoginOTPRequestView,
    LoginOTPVerifyView,
    PasswordLoginView,
    GoogleLoginView,
    TokenRefreshView,
    LogoutView,
    LogoutAllSessionsView,
    SessionStatusView,
    MyAccountProfileView,
    ApplicantProfileImageView,
    MyAccountAddressView,
    MyAccountNotificationView,
    MyAccountChangePasswordView,
    ForgotPasswordView,
    ResetPasswordView,
    AffiliateMembersExportView,
    AffiliateAnnouncementReceiveView,
    AffiliateAnnouncementListView,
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

    # =====================================================
    # PASSWORD LOGIN
    # =====================================================

    path(
        'login/password/',
        PasswordLoginView.as_view(),
        name='password-login'
    ),

    # =====================================================
    # GOOGLE LOGIN
    # =====================================================

    path(
        'login/google/',
        GoogleLoginView.as_view(),
        name='google-login'
    ),

    # =====================================================
    # FORGOT PASSWORD
    # =====================================================

    path(
        'forgot-password/',
        ForgotPasswordView.as_view(),
        name='forgot-password'
    ),

    # =====================================================
    # RESET PASSWORD
    # =====================================================

    path(
        'reset-password/',
        ResetPasswordView.as_view(),
        name='reset-password'
    ),

    # =====================================================
    # PERSISTENT SESSION / TOKEN REFRESH / LOGOUT
    # =====================================================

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
    # =====================================================

    path(
        'my-account/',
        MyAccountProfileView.as_view(),
        name='my-account'
    ),

    path(
        'profile-image/<str:filename>',
        ApplicantProfileImageView.as_view(),
        name='profile-image-detail'
    ),

    # =====================================================
    # MY ACCOUNT - ADDRESS
    # =====================================================

    path(
        'address/',
        MyAccountAddressView.as_view(),
        name='my-account-address'
    ),

    # =====================================================
    # MY ACCOUNT - NOTIFICATION PREFERENCES
    # =====================================================

    path(
        'notifications/',
        MyAccountNotificationView.as_view(),
        name='my-account-notifications'
    ),

    # =====================================================
    # MY ACCOUNT - CHANGE PASSWORD
    # =====================================================

    path(
        'change-password/',
        MyAccountChangePasswordView.as_view(),
        name='my-account-change-password'
    ),

    # =====================================================
    # AFFILIATE MEMBERS EXPORT
    # =====================================================

    path(
        'affiliate-members/export/',
        AffiliateMembersExportView.as_view(),
        name='affiliate-members-export'
    ),

    # =====================================================
    # RECEIVE ANNOUNCEMENTS FROM ZAYLO E-COMMERCE
    # =====================================================

    path(
        'affiliate-announcements/receive/',
        AffiliateAnnouncementReceiveView.as_view(),
        name='affiliate-announcement-receive'
    ),

    # =====================================================
    # AFFILIATE ANNOUNCEMENTS
    # =====================================================

    path(
        'affiliate-announcements/',
        AffiliateAnnouncementListView.as_view(),
        name='affiliate-announcements'
    ),

    path(
        'affiliate-announcements/<int:announcement_id>/',
        AffiliateAnnouncementListView.as_view(),
        name='affiliate-announcement-detail'
    ),
]