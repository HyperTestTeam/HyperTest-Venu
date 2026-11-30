
from django.urls import path

from .views import (
    ApplicantRegistrationView,
    OTPRequestView,
    OTPVerifyView,
    OTPResendView,
    LoginOTPRequestView,
    LoginOTPVerifyView,
)

urlpatterns = [

    # Applicant registration
    path(
        '',
        ApplicantRegistrationView.as_view(),
        name='applicant-registration'
    ),

    # Registration OTP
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

    # Login OTP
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

]
