from datetime import timedelta
from unittest.mock import MagicMock, patch

import requests
from django.test import override_settings
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from .models import Applicant, ApplicantOTP, UserSession
from .otp_service import hash_otp
from .session_service import hash_session_token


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
class GoogleLoginTests(APITestCase):
    def setUp(self):
        self.google_login_url = reverse("google-login")

    def test_missing_credential_returns_400(self):
        res = self.client.post(self.google_login_url, {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    @patch("applicants.views.verify_google_id_token")
    def test_google_login_success_issues_token(self, mock_verify):
        Applicant.objects.create(
            full_name="Google Verified User",
            mobile_number="9876543210",
            email="guser@gmail.com",
            email_verified=True,
        )
        mock_verify.return_value = {
            "email": "guser@gmail.com",
            "name": "Google Verified User",
            "sub": "google-sub-123",
        }

        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-jwt"},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("token", res.data)
        self.assertEqual(res.data["email"], "guser@gmail.com")
        self.assertEqual(res.data["user"]["full_name"], "Google Verified User")
        self.assertEqual(res.data["user"]["first_name"], "Google")

    @patch("applicants.views.verify_google_id_token")
    def test_google_login_unregistered_user_returns_404_with_profile(self, mock_verify):
        mock_verify.return_value = {
            "email": "newuser@gmail.com",
            "name": "New Google User",
            "sub": "google-sub-456",
        }

        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-jwt"},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(res.data["needs_registration"])
        self.assertEqual(res.data["email"], "newuser@gmail.com")
        self.assertEqual(res.data["name"], "New Google User")

    @patch("applicants.views.verify_google_id_token")
    def test_google_login_unverified_applicant_returns_403(self, mock_verify):
        Applicant.objects.create(
            full_name="Pending User",
            mobile_number="9876543210",
            email="pending@gmail.com",
            email_verified=False,
        )
        mock_verify.return_value = {
            "email": "pending@gmail.com",
            "name": "Pending User",
            "sub": "google-sub-789",
        }

        res = self.client.post(
            self.google_login_url,
            {"credential": "valid-google-jwt"},
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    @patch("applicants.google_auth_service.requests.get")
    @patch("applicants.google_auth_service.google_id_token", None)
    def test_tokeninfo_fallback_verifies_claims_and_rejects_bad_token(self, mock_get):
        from .google_auth_service import GoogleTokenInvalidError, verify_google_id_token

        mock_get.return_value = _mock_response(
            200,
            {
                "aud": "test-google-client-id.apps.googleusercontent.com",
                "iss": "https://accounts.google.com",
                "exp": "9999999999",
                "email": "fallback@gmail.com",
                "email_verified": "true",
                "name": "Fallback User",
                "sub": "sub-1",
            },
        )
        claims = verify_google_id_token("fake-jwt")
        self.assertEqual(claims["email"], "fallback@gmail.com")

        mock_get.return_value = _mock_response(400, {"error_description": "Invalid Value"})
        with self.assertRaises(GoogleTokenInvalidError):
            verify_google_id_token("expired-jwt")


class SessionManagementTests(APITestCase):
    def setUp(self):
        self.login_otp_verify_url = reverse("login-otp-verify")
        self.refresh_url = reverse("auth-token-refresh")
        self.logout_url = reverse("auth-logout")
        self.logout_all_url = reverse("auth-logout-all")
        self.session_status_url = reverse("auth-session-status")
        self.my_account_url = reverse("my-account")
        self.applicant = Applicant.objects.create(
            full_name="Session User",
            mobile_number="9876543210",
            email="sessionuser@gmail.com",
            email_verified=True,
        )

    def _login_with_otp(self, otp_code="123456"):
        ApplicantOTP.objects.create(
            applicant=self.applicant,
            verification_type="email",
            otp_hash=hash_otp(otp_code),
            expires_at=timezone.now() + timedelta(minutes=5),
        )
        return self.client.post(
            self.login_otp_verify_url,
            {"email": self.applicant.email, "otp": otp_code},
            format="json",
        )

    def test_login_issues_persistent_session_with_hashed_tokens_and_expiry(self):
        res = self._login_with_otp()
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("token", res.data)
        self.assertIn("access_token", res.data)
        self.assertIn("refresh_token", res.data)
        self.assertIn("session_id", res.data)
        self.assertIn("expires_at", res.data)
        self.assertIn("refresh_expires_at", res.data)
        self.assertGreater(res.data["expires_in"], 0)
        self.assertGreater(res.data["refresh_expires_in"], res.data["expires_in"])

        session = UserSession.objects.get(session_id=res.data["session_id"])
        self.assertTrue(session.is_active)
        self.assertEqual(session.access_token_hash, hash_session_token(res.data["access_token"]))
        self.assertEqual(session.refresh_token_hash, hash_session_token(res.data["refresh_token"]))
        self.assertNotEqual(session.access_token_hash, res.data["access_token"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {res.data['access_token']}")
        status_res = self.client.get(self.session_status_url)
        self.assertEqual(status_res.status_code, status.HTTP_200_OK)
        self.assertTrue(status_res.data["authenticated"])
        self.assertEqual(status_res.data["session_id"], res.data["session_id"])

    def test_access_expiry_refresh_rotation_and_session_expiry(self):
        login_res = self._login_with_otp()
        old_access = login_res.data["access_token"]
        old_refresh = login_res.data["refresh_token"]
        session = UserSession.objects.get(session_id=login_res.data["session_id"])

        # Expire only the access token.
        session.expires_at = timezone.now() - timedelta(minutes=1)
        session.save(update_fields=["expires_at"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {old_access}")
        expired_res = self.client.get(self.my_account_url)
        self.assertEqual(expired_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Refresh rotates both tokens and restores access.
        self.client.credentials()
        refresh_res = self.client.post(
            self.refresh_url,
            {"refresh_token": old_refresh},
            format="json",
        )
        self.assertEqual(refresh_res.status_code, status.HTTP_200_OK)
        new_access = refresh_res.data["access_token"]
        new_refresh = refresh_res.data["refresh_token"]
        self.assertNotEqual(new_access, old_access)
        self.assertNotEqual(new_refresh, old_refresh)

        # Old refresh token cannot be reused.
        replay_res = self.client.post(
            self.refresh_url,
            {"refresh_token": old_refresh},
            format="json",
        )
        self.assertEqual(replay_res.status_code, status.HTTP_401_UNAUTHORIZED)

        # New access token works.
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {new_access}")
        profile_res = self.client.get(self.my_account_url)
        self.assertEqual(profile_res.status_code, status.HTTP_200_OK)

        # Expire the overall persistent session.
        session.refresh_from_db()
        session.refresh_expires_at = timezone.now() - timedelta(minutes=1)
        session.save(update_fields=["refresh_expires_at"])

        expired_session_api = self.client.get(self.my_account_url)
        self.assertEqual(expired_session_api.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.credentials()
        expired_refresh_res = self.client.post(
            self.refresh_url,
            {"refresh_token": new_refresh},
            format="json",
        )
        self.assertEqual(expired_refresh_res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(expired_refresh_res.data["code"], "session_expired")

    def test_logout_revokes_session_and_rejects_tokens(self):
        login_res = self._login_with_otp()
        access = login_res.data["access_token"]
        refresh = login_res.data["refresh_token"]

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {access}")
        logout_res = self.client.post(self.logout_url, {}, format="json")
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        self.assertTrue(logout_res.data["logged_out"])

        # Subsequent requests and refreshes with revoked tokens fail.
        self.assertEqual(self.client.get(self.my_account_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials()
        self.assertEqual(
            self.client.post(self.refresh_url, {"refresh_token": refresh}, format="json").status_code,
            status.HTTP_401_UNAUTHORIZED,
        )

        # Unauthenticated logout returns 401.
        self.assertEqual(self.client.post(self.logout_url, {}, format="json").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_logout_with_expired_access_token_and_valid_refresh_token(self):
        login_res = self._login_with_otp()
        access = login_res.data["access_token"]
        refresh = login_res.data["refresh_token"]
        session = UserSession.objects.get(session_id=login_res.data["session_id"])
        session.expires_at = timezone.now() - timedelta(minutes=2)
        session.save(update_fields=["expires_at"])

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {access}")
        logout_res = self.client.post(
            self.logout_url,
            {"refresh_token": refresh},
            format="json",
        )
        self.assertEqual(logout_res.status_code, status.HTTP_200_OK)
        session.refresh_from_db()
        self.assertFalse(session.is_active)

    def test_logout_all_sessions_revokes_all_user_sessions(self):
        res1 = self._login_with_otp("111111")
        res2 = self._login_with_otp("222222")

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {res1.data['access_token']}")
        logout_all_res = self.client.post(self.logout_all_url, {}, format="json")
        self.assertEqual(logout_all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(logout_all_res.data["revoked_sessions"], 2)

        self.assertEqual(self.client.get(self.my_account_url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.credentials(HTTP_AUTHORIZATION=f"Token {res2.data['access_token']}")
        self.assertEqual(self.client.get(self.my_account_url).status_code, status.HTTP_401_UNAUTHORIZED)


@override_settings(
    ECOMMERCE_API_URL="https://ecommerce-final-1-lemn.onrender.com",
    AFFILIATE_SYNC_API_KEY="sync-secret-123",
    ECOMMERCE_SYNC_INTERVAL_SECONDS=10,
    ECOMMERCE_SYNC_ONLY_AFFILIATES=False,
)
class NotificationAndEcommerceSyncTests(APITestCase):
    def setUp(self):
        from django.contrib.auth import get_user_model
        from .ecommerce_sync import reset_ecommerce_sync_state

        reset_ecommerce_sync_state()
        User = get_user_model()
        self.affiliate_user = User.objects.create_user(
            username="aff@zaylope.test",
            email="aff@zaylope.test",
            password="StrongPassword123!",
        )
        self.second_affiliate_user = User.objects.create_user(
            username="aff2@zaylope.test",
            email="aff2@zaylope.test",
            password="StrongPassword123!",
        )
        self.other_user = User.objects.create_user(
            username="nonaff@zaylope.test",
            email="nonaff@zaylope.test",
            password="StrongPassword123!",
        )
        Applicant.objects.create(
            full_name="Affiliate One",
            mobile_number="9876543211",
            email="aff@zaylope.test",
            role="ZP-Affiliate",
            email_verified=True,
        )
        Applicant.objects.create(
            full_name="Affiliate Two",
            mobile_number="9876543212",
            email="aff2@zaylope.test",
            role="ZP-Affiliate",
            email_verified=True,
        )
        self.list_url = reverse("notifications-list")
        self.unread_url = reverse("notifications-unread-count")
        self.read_all_url = reverse("notifications-read-all")
        self.sync_url = reverse("notifications-sync-ecommerce")
        self.push_url = reverse("notifications-ecommerce-push")

    @patch("applicants.ecommerce_sync.requests.get")
    def test_pull_sync_and_frontend_notification_contract(self, mock_get):
        from .ecommerce_sync import _compute_batch_key
        from .models import NotificationBroadcast, UserNotification

        # Pre-seed an accidentally synced legacy customer announcement to verify cleanup
        stale = NotificationBroadcast.objects.create(
            title="saadddasnd",
            message="Legacy customer notice with target_audience=all.",
            external_source="ecommerce",
            external_key=_compute_batch_key(
                "saadddasnd",
                "Legacy customer notice with target_audience=all.",
                "2026-12-17T09:29:00Z",
            ),
            target_audience="ALL",
        )
        UserNotification.objects.create(
            broadcast=stale,
            recipient=self.affiliate_user,
            title=stale.title,
            message=stale.message,
        )

        mock_get.return_value = _mock_response(
            200,
            {
                "total": 5,
                "announcements": [
                    {
                        "id": 1,
                        "title": "Customer Only Promo",
                        "message": "Should stay in Ecommerce.",
                        "recipient_email": "shopper@zaylo.test",
                        "recipient_role": "customer",
                        "target_audience": "customer",
                        "image": None,
                        "created_at": "2026-12-20T00:10:00Z",
                    },
                    {
                        "id": 2,
                        "title": "saadddasnd",
                        "message": "Legacy customer notice with target_audience=all.",
                        "recipient_email": "shopper@zaylo.test",
                        "recipient_role": "customer",
                        "target_audience": "all",
                        "image": None,
                        "created_at": "2026-12-17T09:29:00Z",
                    },
                    {
                        "id": 3,
                        "title": "Personal Affiliate Bonus",
                        "message": "Just for Affiliate One.",
                        "recipient_email": "aff@zaylope.test",
                        "recipient_role": "zp-affiliate",
                        "target_audience": "zp-affiliate",
                        "image": "https://ecommerce-final-1-lemn.onrender.com/media/notifications/bonus.png",
                        "created_at": "2026-12-20T00:12:00Z",
                    },
                    {
                        "id": 4,
                        "title": "Store Holiday Notice",
                        "message": "For all users.",
                        "recipient_email": "shopper@zaylo.test",
                        "recipient_role": "customer",
                        "target_audience": "all",
                        "image": None,
                        "created_at": "2026-12-20T00:15:00Z",
                    },
                    {
                        "id": 5,
                        "title": "Store Holiday Notice",
                        "message": "For all users.",
                        "recipient_email": "aff@zaylope.test",
                        "recipient_role": "zp-affiliate",
                        "target_audience": "all",
                        "image": None,
                        "created_at": "2026-12-20T00:15:00Z",
                    },
                ],
            },
        )

        self.client.force_authenticate(user=self.affiliate_user)
        unread_res = self.client.get(self.unread_url)
        self.assertEqual(unread_res.status_code, status.HTTP_200_OK)
        self.assertEqual(unread_res.data["unread_count"], 2)

        list_res = self.client.get(self.list_url)
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        titles = [item["title"] for item in list_res.data["items"]]
        self.assertEqual(titles, ["Store Holiday Notice", "Personal Affiliate Bonus"])
        self.assertEqual(
            list_res.data["items"][1]["image_url"],
            "https://ecommerce-final-1-lemn.onrender.com/media/notifications/bonus.png",
        )
        self.assertEqual(list_res.data["items"][1]["action"]["destination"], "/dashboard/store")

        # Mark one read and then read-all
        first_id = list_res.data["items"][0]["id"]
        mark_res = self.client.post(reverse("notifications-mark-read", args=[first_id]))
        self.assertEqual(mark_res.status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get(self.unread_url).data["unread_count"], 1)

        self.client.post(self.read_all_url)
        self.assertEqual(self.client.get(self.unread_url).data["unread_count"], 0)

        # Second affiliate only got Store Holiday Notice, not Personal Affiliate Bonus
        self.client.force_authenticate(user=self.second_affiliate_user)
        second_titles = [item["title"] for item in self.client.get(self.list_url).data["items"]]
        self.assertEqual(second_titles, ["Store Holiday Notice"])

        # Non-affiliate user only got Store Holiday Notice
        self.client.force_authenticate(user=self.other_user)
        other_titles = [item["title"] for item in self.client.get(self.list_url).data["items"]]
        self.assertEqual(other_titles, ["Store Holiday Notice"])

    def test_ecommerce_push_endpoint_delivers_immediately_and_deduplicates(self):
        unauth = self.client.post(
            self.push_url,
            {"title": "Hi", "message": "Body", "target_audience": "zp-affiliate"},
            format="json",
        )
        self.assertEqual(unauth.status_code, status.HTTP_403_FORBIDDEN)

        payload = {
            "title": "Instant Affiliate Payout",
            "message": "Commission settled.",
            "target_audience": "zp-affiliate",
            "recipient_emails": ["aff@zaylope.test"],
            "created_at": "2026-12-20T00:20:00Z",
        }
        res = self.client.post(
            self.push_url,
            payload,
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="sync-secret-123",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["synced"], 1)

        # Duplicate push does not create duplicate notifications
        dup = self.client.post(
            self.push_url,
            payload,
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="sync-secret-123",
        )
        self.assertEqual(dup.status_code, status.HTTP_200_OK)
        self.assertEqual(dup.data["synced"], 0)

        from .models import UserNotification
        self.assertEqual(UserNotification.objects.filter(recipient=self.affiliate_user).count(), 1)
        self.assertEqual(UserNotification.objects.filter(recipient=self.second_affiliate_user).count(), 0)
        self.assertEqual(UserNotification.objects.filter(recipient=self.other_user).count(), 0)

    def test_reconcile_compares_email_and_role_when_user_logs_in(self):
        from django.contrib.auth import get_user_model
        from .models import NotificationBroadcast
        from .notification_service import reconcile_user_notifications

        User = get_user_model()
        # Simulate broadcast synced before this user logged into ZayloPe.
        NotificationBroadcast.objects.create(
            title="For Late Affiliate Only",
            message="Email and role must match.",
            external_source="ecommerce",
            external_key="late-aff-only",
            target_audience="AFFILIATES",
            target_emails="late_aff@zaylope.test",
        )
        NotificationBroadcast.objects.create(
            title="For Other Affiliate",
            message="Should not appear for late_aff.",
            external_source="ecommerce",
            external_key="other-aff-only",
            target_audience="AFFILIATES",
            target_emails="aff@zaylope.test",
        )

        # Applicant initially has no ZP-Affiliate role -> should NOT receive affiliate notice on login.
        pending_applicant = Applicant.objects.create(
            full_name="Pending User",
            mobile_number="9876543299",
            email="late_aff@zaylope.test",
            role="",
            email_verified=True,
        )
        late_user = User.objects.create_user(
            username="late_aff@zaylope.test",
            email="late_aff@zaylope.test",
            password="StrongPassword123!",
        )

        reconcile_user_notifications(late_user, applicant=pending_applicant)
        self.client.force_authenticate(user=late_user)
        self.assertEqual(self.client.get(self.list_url).data["items"], [])

        # Once role becomes ZP-Affiliate, comparing email + role shows only their announcement.
        pending_applicant.role = "ZP-Affiliate"
        pending_applicant.save(update_fields=["role"])
        reconcile_user_notifications(late_user, applicant=pending_applicant)
        items = self.client.get(self.list_url).data["items"]
        self.assertEqual([item["title"] for item in items], ["For Late Affiliate Only"])
