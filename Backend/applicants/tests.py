<<<<<<< HEAD
import base64
from datetime import timedelta
from email import message_from_bytes
from unittest.mock import MagicMock, patch

import requests
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Applicant, ApplicantOTP
from .otp_service import hash_otp


GMAIL_TEST_SETTINGS = {
    "GOOGLE_CLIENT_ID": "test-client-id.apps.googleusercontent.com",
    "GOOGLE_CLIENT_SECRET": "test-client-secret",
    "GMAIL_REFRESH_TOKEN": "test-refresh-token",
    "GMAIL_SENDER_EMAIL": "sender@gmail.com",
    "GMAIL_API_TIMEOUT": 15,
}


def _mock_response(status_code, json_data):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    return resp


@override_settings(**GMAIL_TEST_SETTINGS)
class ApplicantOTPFlowTests(APITestCase):
    def setUp(self):
        self.register_url = reverse("applicant-registration")
        self.otp_request_url = reverse("otp-request")
        self.otp_verify_url = reverse("otp-verify")
        self.otp_resend_url = reverse("otp-resend")

    def test_applicant_registration_success(self):
        res = self.client.post(
            self.register_url,
            {
                "full_name": "Test Applicant",
                "mobile_number": "9876543210",
                "email": "testuser@gmail.com",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Applicant.objects.count(), 1)
        self.assertEqual(res.data["email"], "testuser@gmail.com")

    @patch("applicants.gmail_service.requests.post")
    def test_otp_email_delivery_via_gmail_api(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="testuser@gmail.com",
        )
        mock_post.side_effect = [
            _mock_response(200, {"access_token": "ya29.test-access-token"}),
            _mock_response(200, {"id": "gmail-msg-123", "threadId": "thread-123"}),
        ]

        res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["delivery_configured"])
        self.assertEqual(ApplicantOTP.objects.filter(applicant=applicant).count(), 1)
        self.assertEqual(mock_post.call_count, 2)

        token_call, send_call = mock_post.call_args_list
        self.assertEqual(token_call.args[0], "https://oauth2.googleapis.com/token")
        self.assertEqual(
            send_call.args[0],
            "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        )
        self.assertEqual(
            send_call.kwargs["headers"]["Authorization"],
            "Bearer ya29.test-access-token",
        )
        raw_bytes = base64.urlsafe_b64decode(send_call.kwargs["json"]["raw"])
        parsed_email = message_from_bytes(raw_bytes)
        self.assertEqual(parsed_email["From"], "sender@gmail.com")
        self.assertEqual(parsed_email["To"], "testuser@gmail.com")
        self.assertEqual(parsed_email["Subject"], "ZayloPe Email Verification")

    @patch("applicants.gmail_service.requests.post")
    def test_otp_delivery_failure_expired_refresh_token_cleans_otp_and_reuses_applicant(
        self, mock_post
    ):
        reg_res = self.client.post(
            self.register_url,
            {
                "full_name": "Test Applicant",
                "mobile_number": "9876543210",
                "email": "retry@gmail.com",
            },
            format="json",
        )
        applicant_id = reg_res.data["id"]

        mock_post.return_value = _mock_response(
            400, {"error": "invalid_grant", "error_description": "Token expired"}
        )

        otp_res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant_id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(otp_res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(ApplicantOTP.objects.count(), 0)

        # Retrying registration before verification must not create duplicate applicants.
        retry_res = self.client.post(
            self.register_url,
            {
                "full_name": "Test Applicant Updated",
                "mobile_number": "9876543211",
                "email": "retry@gmail.com",
            },
            format="json",
        )
        self.assertEqual(retry_res.status_code, status.HTTP_200_OK)
        self.assertEqual(retry_res.data["id"], applicant_id)
        self.assertEqual(Applicant.objects.count(), 1)

    @patch("applicants.gmail_service.requests.post")
    def test_otp_delivery_rate_limit_and_network_error(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="ratelimit@gmail.com",
        )

        mock_post.side_effect = [
            _mock_response(200, {"access_token": "ya29.test-token"}),
            _mock_response(429, {"error": {"message": "Rate limit exceeded"}}),
        ]
        rate_res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(rate_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertEqual(ApplicantOTP.objects.count(), 0)

        mock_post.side_effect = requests.Timeout("timed out")
        net_res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(net_res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(ApplicantOTP.objects.count(), 0)

    def test_otp_verification_success(self):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="verify@gmail.com",
        )
        ApplicantOTP.objects.create(
            applicant=applicant,
            verification_type="email",
            otp_hash=hash_otp("123456"),
            expires_at=timezone.now() + timedelta(minutes=5),
        )

        res = self.client.post(
            self.otp_verify_url,
            {
                "applicant_id": applicant.id,
                "verification_type": "email",
                "otp": "123456",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["verified"])
        applicant.refresh_from_db()
        self.assertTrue(applicant.email_verified)

    @patch("applicants.gmail_service.requests.post")
    def test_resend_otp_cooldown_and_success(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="resend@gmail.com",
        )
        old_otp = ApplicantOTP.objects.create(
            applicant=applicant,
            verification_type="email",
            otp_hash=hash_otp("111111"),
            expires_at=timezone.now() + timedelta(minutes=5),
        )

        cooldown_res = self.client.post(
            self.otp_resend_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(cooldown_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        ApplicantOTP.objects.filter(id=old_otp.id).update(
            created_at=timezone.now() - timedelta(seconds=65)
        )
        mock_post.side_effect = [
            _mock_response(200, {"access_token": "ya29.test-token"}),
            _mock_response(200, {"id": "gmail-msg-456"}),
        ]
        resend_res = self.client.post(
            self.otp_resend_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(resend_res.status_code, status.HTTP_200_OK)

    def test_invalid_otp_and_expired_otp(self):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="invalid@gmail.com",
        )
        record = ApplicantOTP.objects.create(
            applicant=applicant,
            verification_type="email",
            otp_hash=hash_otp("654321"),
            expires_at=timezone.now() + timedelta(minutes=5),
        )

        bad_res = self.client.post(
            self.otp_verify_url,
            {
                "applicant_id": applicant.id,
                "verification_type": "email",
                "otp": "000000",
            },
            format="json",
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)
        record.refresh_from_db()
        self.assertEqual(record.attempts, 1)

        record.expires_at = timezone.now() - timedelta(minutes=1)
        record.save(update_fields=["expires_at"])
        exp_res = self.client.post(
            self.otp_verify_url,
            {
                "applicant_id": applicant.id,
                "verification_type": "email",
                "otp": "654321",
            },
            format="json",
        )
        self.assertEqual(exp_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("expired", exp_res.data["error"].lower())

    def test_duplicate_verified_email_rejected(self):
        Applicant.objects.create(
            full_name="Verified User",
            mobile_number="9876543210",
            email="verified@gmail.com",
            email_verified=True,
        )
        res = self.client.post(
            self.register_url,
            {
                "full_name": "Another User",
                "mobile_number": "9999999999",
                "email": "verified@gmail.com",
            },
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Applicant.objects.count(), 1)
=======
from django.test import TestCase

# Create your tests here.
>>>>>>> ed5288ef922ae7f1beda695f4b3a1361b535ca04
