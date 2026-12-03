from datetime import timedelta
from unittest.mock import MagicMock, patch

import requests
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Applicant, ApplicantOTP
from .otp_service import hash_otp
from .google_auth_service import (
    GoogleAuthConfigError,
    GoogleAuthVerificationError,
    GoogleEmailNotVerifiedError,
    verify_google_id_token,
)
from payments.models import Payment
from registrations.models import Membership, Registration


BREVO_TEST_SETTINGS = {
    "BREVO_API_KEY": "xkeysib-test-api-key",
    "BREVO_SENDER_EMAIL": "verified-sender@gmail.com",
    "BREVO_SENDER_NAME": "ZayloPe",
    "BREVO_API_TIMEOUT": 15,
}


def _mock_response(status_code, json_data):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    return resp


@override_settings(**BREVO_TEST_SETTINGS)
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

    @patch("applicants.brevo_service.requests.post")
    def test_otp_email_delivery_via_brevo_api(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="testuser@gmail.com",
        )
        mock_post.return_value = _mock_response(201, {"messageId": "<msg-123@smtp-relay.mailin.fr>"})

        res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant.id, "verification_type": "email"},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["delivery_configured"])
        self.assertEqual(ApplicantOTP.objects.filter(applicant=applicant).count(), 1)
        self.assertEqual(mock_post.call_count, 1)

        call_args = mock_post.call_args
        self.assertEqual(call_args.args[0], "https://api.brevo.com/v3/smtp/email")
        self.assertEqual(call_args.kwargs["headers"]["api-key"], "xkeysib-test-api-key")
        payload = call_args.kwargs["json"]
        self.assertEqual(
            payload["sender"],
            {"name": "ZayloPe", "email": "verified-sender@gmail.com"},
        )
        self.assertEqual(
            payload["to"],
            [{"email": "testuser@gmail.com", "name": "Test Applicant"}],
        )
        self.assertEqual(payload["subject"], "ZayloPe Email Verification")
        self.assertIn("verification code is:", payload["textContent"])

    @patch("applicants.brevo_service.requests.post")
    def test_otp_delivery_auth_failure_cleans_otp_and_reuses_applicant(self, mock_post):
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
            401, {"code": "unauthorized", "message": "Key not found"}
        )

        otp_res = self.client.post(
            self.otp_request_url,
            {"applicant_id": applicant_id, "verification_type": "email"},
            format="json",
        )
        self.assertEqual(otp_res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertEqual(otp_res.data["stage"], "brevo_api_send")
        self.assertEqual(otp_res.data["error_code"], "unauthorized")
        self.assertEqual(otp_res.data["upstream_status"], 401)
        self.assertEqual(ApplicantOTP.objects.count(), 0)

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

    @patch("applicants.brevo_service.requests.post")
    def test_otp_delivery_rate_limit_and_network_error(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Test Applicant",
            mobile_number="9876543210",
            email="ratelimit@gmail.com",
        )

        mock_post.return_value = _mock_response(429, {"message": "Rate limit exceeded"})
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
        self.assertEqual(net_res.data["error_code"], "timeout")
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

    @patch("applicants.brevo_service.requests.post")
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
        mock_post.return_value = _mock_response(201, {"messageId": "<msg-456>"})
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

    @patch("applicants.brevo_service.requests.post")
    def test_cors_options_preflight_allows_vercel_without_sending_email(self, mock_post):
        for url in (self.register_url, self.otp_request_url):
            res = self.client.options(
                url,
                HTTP_ORIGIN="https://hyper-test-venu.vercel.app",
                HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
                HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type",
            )
            self.assertEqual(res.status_code, status.HTTP_200_OK)
            self.assertEqual(
                res["Access-Control-Allow-Origin"],
                "https://hyper-test-venu.vercel.app",
            )
            self.assertNotIn("Access-Control-Allow-Credentials", res)

        preview_res = self.client.options(
            self.register_url,
            HTTP_ORIGIN="https://hyper-test-venu-git-main-team.vercel.app",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
            HTTP_ACCESS_CONTROL_REQUEST_HEADERS="content-type",
        )
        self.assertEqual(preview_res.status_code, status.HTTP_200_OK)
        self.assertEqual(
            preview_res["Access-Control-Allow-Origin"],
            "https://hyper-test-venu-git-main-team.vercel.app",
        )

        disallowed_res = self.client.options(
            self.register_url,
            HTTP_ORIGIN="https://evil.example.com",
            HTTP_ACCESS_CONTROL_REQUEST_METHOD="POST",
        )
        self.assertNotIn("Access-Control-Allow-Origin", disallowed_res)
        mock_post.assert_not_called()


@override_settings(GOOGLE_CLIENT_ID="test-google-client-id.apps.googleusercontent.com")
class GoogleAuthenticationTests(APITestCase):
    def setUp(self):
        self.google_register_url = reverse("google-register-verify")
        self.google_login_url = reverse("google-login")
        self.my_account_url = reverse("my-account")

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_verify_google_id_token_validates_claims(self, mock_verify):
        mock_verify.return_value = {
            "sub": "google-sub-123",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "User@Gmail.com",
            "email_verified": True,
            "name": "Test User",
        }
        result = verify_google_id_token("valid.jwt.token")
        self.assertEqual(result["email"], "user@gmail.com")
        self.assertEqual(result["full_name"], "Test User")
        self.assertEqual(result["sub"], "google-sub-123")

        mock_verify.return_value = {
            "sub": "google-sub-123",
            "aud": "wrong-client-id",
            "iss": "https://accounts.google.com",
            "email": "user@gmail.com",
            "email_verified": True,
        }
        with self.assertRaises(GoogleAuthVerificationError):
            verify_google_id_token("bad-aud.jwt.token")

        mock_verify.return_value = {
            "sub": "google-sub-123",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://evil-issuer.example.com",
            "email": "user@gmail.com",
            "email_verified": True,
        }
        with self.assertRaises(GoogleAuthVerificationError):
            verify_google_id_token("bad-iss.jwt.token")

        mock_verify.return_value = {
            "sub": "google-sub-123",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "user@gmail.com",
            "email_verified": False,
        }
        with self.assertRaises(GoogleEmailNotVerifiedError):
            verify_google_id_token("unverified.jwt.token")

        mock_verify.side_effect = ValueError("Token expired")
        with self.assertRaises(GoogleAuthVerificationError):
            verify_google_id_token("expired.jwt.token")

    @override_settings(GOOGLE_CLIENT_ID="")
    def test_google_auth_fails_closed_when_client_id_missing(self):
        with self.assertRaises(GoogleAuthConfigError):
            verify_google_id_token("some.jwt.token")

        res = self.client.post(
            self.google_login_url,
            {"credential": "some.jwt.token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_register_new_account_returns_verified_profile(self, mock_verify):
        mock_verify.return_value = {
            "sub": "sub-new-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "accounts.google.com",
            "email": "newgoogle@gmail.com",
            "email_verified": True,
            "name": "New Google User",
        }
        res = self.client.post(
            self.google_register_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["verified"])
        self.assertEqual(res.data["google_user"]["email"], "newgoogle@gmail.com")
        self.assertEqual(res.data["google_user"]["full_name"], "New Google User")
        self.assertEqual(Applicant.objects.count(), 0)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_register_rejects_duplicate_existing_account(self, mock_verify):
        Applicant.objects.create(
            full_name="Existing User",
            mobile_number="9876543210",
            email="existing@gmail.com",
            email_verified=True,
        )
        mock_verify.return_value = {
            "sub": "sub-dup-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "existing@gmail.com",
            "email_verified": True,
            "name": "Existing User",
        }
        res = self.client.post(
            self.google_register_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_409_CONFLICT)
        self.assertEqual(res.data["code"], "ACCOUNT_EXISTS")

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_register_allows_unverified_draft_prefill(self, mock_verify):
        Applicant.objects.create(
            full_name="Draft User",
            mobile_number="9876543210",
            email="draft@gmail.com",
            email_verified=False,
            mobile_verified=False,
        )
        mock_verify.return_value = {
            "sub": "sub-draft-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "draft@gmail.com",
            "email_verified": True,
            "name": "Draft User",
        }
        res = self.client.post(
            self.google_register_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data["verified"])

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_existing_active_member_issues_token_and_authenticates(self, mock_verify):
        applicant = Applicant.objects.create(
            full_name="Active Member",
            mobile_number="9876543210",
            email="active@gmail.com",
            email_verified=True,
        )
        payment = Payment.objects.create(
            applicant=applicant,
            amount="599.00",
            currency="INR",
            status="SUCCESSFUL",
        )
        Registration.objects.create(applicant=applicant, status="REGISTERED")
        Membership.objects.create(
            applicant=applicant,
            payment=payment,
            status="ACTIVE",
        )
        mock_verify.return_value = {
            "sub": "sub-active-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "active@gmail.com",
            "email_verified": True,
            "name": "Active Member",
        }

        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("token", res.data)
        self.assertEqual(res.data["email"], "active@gmail.com")
        self.assertEqual(res.data["redirect_to"], "/dashboard")
        self.assertEqual(res.data["membership_status"], "ACTIVE")

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {res.data['token']}")
        profile_res = self.client.get(self.my_account_url)
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)
        self.assertEqual(profile_res.data["email"], "active@gmail.com")

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_mobile_verified_member_links_safely(self, mock_verify):
        applicant = Applicant.objects.create(
            full_name="Mobile Member",
            mobile_number="9876543210",
            email="mobilemember@gmail.com",
            mobile_verified=True,
            email_verified=False,
        )
        payment = Payment.objects.create(
            applicant=applicant,
            amount="599.00",
            currency="INR",
            status="SUCCESSFUL",
        )
        Registration.objects.create(applicant=applicant, status="REGISTERED")
        Membership.objects.create(
            applicant=applicant,
            payment=payment,
            status="ACTIVE",
        )
        mock_verify.return_value = {
            "sub": "sub-mobile-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "mobilemember@gmail.com",
            "email_verified": True,
            "name": "Mobile Member",
        }

        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("token", res.data)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_unregistered_account_redirects_to_register(self, mock_verify):
        mock_verify.return_value = {
            "sub": "sub-unreg-1",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "unregistered@gmail.com",
            "email_verified": True,
            "name": "Unregistered User",
        }
        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(res.data["code"], "ACCOUNT_NOT_FOUND")
        self.assertEqual(res.data["redirect_to"], "/register")
        self.assertEqual(res.data["google_user"]["email"], "unregistered@gmail.com")
        self.assertNotIn("token", res.data)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_blocks_unverified_applicant_unsafe_linking(self, mock_verify):
        Applicant.objects.create(
            full_name="Unverified Applicant",
            mobile_number="9876543210",
            email="unverifiedapp@gmail.com",
            email_verified=False,
            mobile_verified=False,
        )
        mock_verify.return_value = {
            "sub": "sub-unverified-app",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "unverifiedapp@gmail.com",
            "email_verified": True,
            "name": "Unverified Applicant",
        }
        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res.data["code"], "VERIFICATION_REQUIRED")
        self.assertNotIn("token", res.data)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_pending_payment_redirects_to_payment_step(self, mock_verify):
        applicant = Applicant.objects.create(
            full_name="Unpaid Applicant",
            mobile_number="9876543210",
            email="unpaid@gmail.com",
            email_verified=True,
        )
        mock_verify.return_value = {
            "sub": "sub-unpaid",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "unpaid@gmail.com",
            "email_verified": True,
            "name": "Unpaid Applicant",
        }
        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res.data["code"], "PAYMENT_REQUIRED")
        self.assertEqual(res.data["next_step"], 3)
        self.assertEqual(res.data["applicant_id"], applicant.id)
        self.assertEqual(res.data["redirect_to"], "/register")
        self.assertNotIn("token", res.data)

    def test_google_login_missing_credential_rejected(self):
        res = self.client.post(self.google_login_url, {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_invalid_credential_rejected(self, mock_verify):
        mock_verify.side_effect = ValueError("Invalid token")
        res = self.client.post(
            self.google_login_url,
            {"credential": "invalid.token"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertNotIn("token", res.data)

    @patch("applicants.google_auth_service.id_token.verify_oauth2_token")
    def test_google_login_rejects_unverified_google_email_and_inactive_membership(self, mock_verify):
        mock_verify.return_value = {
            "sub": "sub-unverified-google",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "unverifiedgoogle@gmail.com",
            "email_verified": False,
        }
        unverified_res = self.client.post(
            self.google_login_url,
            {"credential": "unverified-email-token"},
            format="json",
        )
        self.assertEqual(unverified_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertNotIn("token", unverified_res.data)

        applicant = Applicant.objects.create(
            full_name="Inactive Member",
            mobile_number="9876543210",
            email="inactive@gmail.com",
            email_verified=True,
        )
        payment = Payment.objects.create(
            applicant=applicant,
            amount="599.00",
            currency="INR",
            status="SUCCESSFUL",
        )
        Membership.objects.create(
            applicant=applicant,
            payment=payment,
            status="INACTIVE",
        )
        mock_verify.return_value = {
            "sub": "sub-inactive",
            "aud": "test-google-client-id.apps.googleusercontent.com",
            "iss": "https://accounts.google.com",
            "email": "inactive@gmail.com",
            "email_verified": True,
        }
        inactive_res = self.client.post(
            self.google_login_url,
            {"credential": "valid-token"},
            format="json",
        )
        self.assertEqual(inactive_res.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(inactive_res.data["code"], "MEMBERSHIP_INACTIVE")
        self.assertNotIn("token", inactive_res.data)

    @override_settings(**BREVO_TEST_SETTINGS)
    @patch("applicants.brevo_service.requests.post")
    def test_existing_email_otp_login_preserved(self, mock_post):
        applicant = Applicant.objects.create(
            full_name="Email OTP User",
            mobile_number="9876543210",
            email="emailotp@gmail.com",
            email_verified=True,
        )
        mock_post.return_value = _mock_response(201, {"messageId": "<msg-login>"})

        req_res = self.client.post(
            reverse("login-otp-request"),
            {"email": "emailotp@gmail.com"},
            format="json",
        )
        self.assertEqual(req_res.status_code, status.HTTP_200_OK)

        ApplicantOTP.objects.filter(applicant=applicant).update(otp_hash=hash_otp("246810"))
        ver_res = self.client.post(
            reverse("login-otp-verify"),
            {"email": "emailotp@gmail.com", "otp": "246810"},
            format="json",
        )
        self.assertEqual(ver_res.status_code, status.HTTP_200_OK)
        self.assertIn("token", ver_res.data)
