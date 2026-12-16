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


class RealTimeNotificationTests(APITestCase):
    def setUp(self):
        from django.contrib.auth.models import User
        from .models import NotificationBroadcast, UserNotification

        self.User = User
        self.NotificationBroadcast = NotificationBroadcast
        self.UserNotification = UserNotification

        self.admin_user = User.objects.create_user(
            username="admin@zaylope.test",
            email="admin@zaylope.test",
            password="AdminPassword123!",
            is_staff=True,
            is_superuser=True,
        )
        self.member_user = User.objects.create_user(
            username="member@zaylope.test",
            email="member@zaylope.test",
            password="MemberPassword123!",
        )
        self.other_user = User.objects.create_user(
            username="other@zaylope.test",
            email="other@zaylope.test",
            password="OtherPassword123!",
        )

        self.list_url = reverse("notifications-list")
        self.send_url = reverse("notifications-send")
        self.stream_url = reverse("notifications-stream")
        self.mark_all_url = reverse("notifications-mark-all-read")
        self.clear_url = reverse("notifications-clear")

    def test_admin_can_send_broadcast_and_member_receives_and_manages_notifications(self):
        # Non-admin cannot send
        self.client.force_authenticate(user=self.member_user)
        forbidden_res = self.client.post(
            self.send_url,
            {"title": "Unauthorized", "message": "Should fail"},
            format="json",
        )
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Admin sends broadcast to all users
        self.client.force_authenticate(user=self.admin_user)
        send_res = self.client.post(
            self.send_url,
            {
                "title": "Flash Deal Live",
                "message": "New high-commission Zaylo products are live now!",
                "category": "Product",
                "action_label": "Explore Zaylo Store",
                "action_route": "store",
                "target_audience": "ALL",
            },
            format="json",
        )
        self.assertEqual(send_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(send_res.data["recipients_count"], 3)

        # Member fetches notifications
        self.client.force_authenticate(user=self.member_user)
        list_res = self.client.get(self.list_url)
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data["unread_count"], 1)
        self.assertFalse(list_res.data["can_send"])
        notif = list_res.data["notifications"][0]
        self.assertEqual(notif["title"], "Flash Deal Live")
        self.assertEqual(notif["category"], "Product")
        self.assertFalse(notif["is_read"])

        # Mark single notification read
        detail_url = reverse("notifications-detail", kwargs={"notification_id": notif["id"]})
        patch_res = self.client.patch(detail_url, {"is_read": True}, format="json")
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertTrue(patch_res.data["is_read"])

        # Send another notification and test since_id + mark-all-read + delete
        self.client.force_authenticate(user=self.admin_user)
        self.client.post(
            self.send_url,
            {"title": "Bonus Alert", "message": "Earn extra coins today.", "category": "Offer"},
            format="json",
        )

        self.client.force_authenticate(user=self.member_user)
        delta_res = self.client.get(self.list_url, {"since_id": notif["id"]})
        self.assertEqual(delta_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(delta_res.data["notifications"]), 1)
        self.assertEqual(delta_res.data["notifications"][0]["title"], "Bonus Alert")

        mark_all_res = self.client.post(self.mark_all_url, {}, format="json")
        self.assertEqual(mark_all_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_all_res.data["updated_count"], 1)

        clear_res = self.client.delete(self.clear_url)
        self.assertEqual(clear_res.status_code, status.HTTP_200_OK)
        self.assertEqual(clear_res.data["deleted_count"], 2)

    def test_django_admin_save_model_delivers_notifications_and_stream_emits_sse(self):
        from django.contrib.admin.sites import AdminSite
        from django.test import RequestFactory
        from .admin import NotificationBroadcastAdmin

        admin_view = NotificationBroadcastAdmin(self.NotificationBroadcast, AdminSite())
        req = RequestFactory().post("/admin/applicants/notificationbroadcast/add/")
        req.user = self.admin_user
        broadcast = self.NotificationBroadcast(
            title="Admin Panel Alert",
            message="Sent directly from Django Admin",
            category="Announcement",
            target_audience="ALL",
        )
        admin_view.save_model(req, broadcast, form=None, change=False)

        self.assertEqual(self.UserNotification.objects.filter(recipient=self.member_user).count(), 1)

        self.client.force_authenticate(user=self.member_user)
        with patch("applicants.notification_views.time.sleep", return_value=None):
            stream_res = self.client.get(self.stream_url, {"last_id": "0"})
            self.assertEqual(stream_res.status_code, status.HTTP_200_OK)
            self.assertIn("text/event-stream", stream_res["Content-Type"])
            body = b"".join(stream_res.streaming_content).decode("utf-8")
            self.assertIn("event: notification", body)
            self.assertIn("Admin Panel Alert", body)

    def test_affiliate_audience_targets_only_zp_affiliates(self):
        Applicant.objects.create(
            full_name="Affiliate Member",
            mobile_number="9876543211",
            email="member@zaylope.test",
            role="ZP-Affiliate",
            email_verified=True,
        )
        Applicant.objects.create(
            full_name="Non Affiliate",
            mobile_number="9876543212",
            email="other@zaylope.test",
            role="",
            email_verified=True,
        )

        self.client.force_authenticate(user=self.admin_user)
        send_res = self.client.post(
            self.send_url,
            {
                "title": "Affiliates Only Bonus",
                "message": "Exclusive update for affiliates.",
                "target_audience": "AFFILIATES",
            },
            format="json",
        )
        self.assertEqual(send_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(send_res.data["recipients_count"], 1)
        self.assertEqual(self.UserNotification.objects.filter(recipient=self.member_user).count(), 1)
        self.assertEqual(self.UserNotification.objects.filter(recipient=self.other_user).count(), 0)
