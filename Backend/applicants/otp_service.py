
<<<<<<< HEAD
import logging
=======
>>>>>>> ed5288ef922ae7f1beda695f4b3a1361b535ca04
import secrets
from datetime import timedelta

from django.contrib.auth.hashers import make_password, check_password
from django.utils import timezone

<<<<<<< HEAD
from .gmail_service import send_gmail_api_email

logger = logging.getLogger(__name__)

=======
>>>>>>> ed5288ef922ae7f1beda695f4b3a1361b535ca04

OTP_EXPIRY_MINUTES = 5
MAX_OTP_ATTEMPTS = 5


def generate_otp():
    return f"{secrets.randbelow(1000000):06d}"


def hash_otp(otp):
    return make_password(otp)


def verify_otp(otp, otp_hash):
    return check_password(otp, otp_hash)


def get_otp_expiry():
    return timezone.now() + timedelta(minutes=OTP_EXPIRY_MINUTES)


def validate_otp_record(otp_record, entered_otp):

    if otp_record.is_verified:
        return False, "OTP has already been used."

    if timezone.now() > otp_record.expires_at:
        return False, "OTP has expired. Please request a new OTP."

    if otp_record.attempts >= MAX_OTP_ATTEMPTS:
        return False, "Maximum attempts reached. Please request a new OTP."

    otp_record.attempts += 1

    if check_password(entered_otp, otp_record.otp_hash):

        otp_record.is_verified = True

        otp_record.save(update_fields=["attempts", "is_verified"])

        return True, "OTP verified successfully."

    otp_record.save(update_fields=["attempts"])

    if otp_record.attempts >= MAX_OTP_ATTEMPTS:
        return False, "Maximum attempts reached. Please request a new OTP."

    return False, "Invalid OTP."
<<<<<<< HEAD


def send_otp_email(subject, message, recipient_email):
    """Send an OTP email via the official Gmail API over HTTPS."""
    message_id = send_gmail_api_email(
        subject=subject,
        message=message,
        recipient_email=recipient_email,
    )
    return 1 if message_id else 0
=======
>>>>>>> ed5288ef922ae7f1beda695f4b3a1361b535ca04
