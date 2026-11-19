
from django.urls import path

from .views import (
    ApplicantRegistrationView,
    ApplicantBankDetailsView,
    OTPRequestView,
    OTPVerifyView,
    OTPResendView,
)

urlpatterns = [
    path(
        '',
        ApplicantRegistrationView.as_view(),
        name='applicant-registration'
    ),

    path(
        'bank-details/',
        ApplicantBankDetailsView.as_view(),
        name='applicant-bank-details'
    ),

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
]
