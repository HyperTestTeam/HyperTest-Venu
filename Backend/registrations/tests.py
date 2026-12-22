import hashlib
import hmac
import json
from decimal import Decimal
from unittest.mock import MagicMock, patch

import requests
from cryptography.fernet import Fernet
from django.contrib.auth.models import User
from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from applicants.encryption import encrypt_account_number
from applicants.models import Applicant, ApplicantBankDetails, UserNotification
from payments.models import Payment

from .models import (
    AffiliateCommissionTransaction,
    AffiliateEarningsWallet,
    AffiliateLink,
    AffiliateLinkAction,
    CouponCoinTransaction,
    CouponCoinWallet,
    GeneratedCoupon,
    Membership,
    Withdrawal,
)


TEST_FERNET_KEY = Fernet.generate_key().decode()

RAZORPAYX_TEST_SETTINGS = {
    "RAZORPAYX_KEY_ID": "rzp_test_x_key",
    "RAZORPAYX_KEY_SECRET": "rzp_test_x_secret",
    "RAZORPAYX_ACCOUNT_NUMBER": "2323230041626905",
    "RAZORPAYX_WEBHOOK_SECRET": "whsec_test_secret_123",
    "RAZORPAYX_API_TIMEOUT": 15,
    "BANK_ENCRYPTION_KEY": TEST_FERNET_KEY,
}


def _mock_response(status_code, json_data):
    resp = MagicMock()
    resp.status_code = status_code
    resp.json.return_value = json_data
    return resp


@override_settings(**RAZORPAYX_TEST_SETTINGS)
class RazorpayXWithdrawalTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="affiliate@example.com",
            email="affiliate@example.com",
            password="StrongPassword123!",
        )
        self.applicant = Applicant.objects.create(
            full_name="Affiliate User",
            mobile_number="9876543210",
            email="affiliate@example.com",
            email_verified=True,
        )
        self.wallet = AffiliateEarningsWallet.objects.create(
            applicant=self.applicant,
            total_earnings=Decimal("1000.00"),
            available_balance=Decimal("1000.00"),
            pending_withdrawal=Decimal("0.00"),
            withdrawn_balance=Decimal("0.00"),
        )
        self.client.force_authenticate(user=self.user)
        self.withdrawals_url = reverse("withdrawal-list-create")
        self.webhook_url = reverse("razorpayx-withdrawal-webhook")

    @patch("registrations.razorpayx_service.requests.request")
    def test_upi_withdrawal_creates_razorpayx_payout_and_sets_processing(self, mock_request):
        mock_request.side_effect = [
            _mock_response(200, {"id": "cont_upi_1"}),
            _mock_response(200, {"id": "fa_upi_1"}),
            _mock_response(200, {"id": "pout_upi_1", "status": "processing"}),
        ]

        res = self.client.post(
            self.withdrawals_url,
            {
                "amount": "250.00",
                "payment_method": "UPI",
                "upi_id": "affiliate@okaxis",
            },
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["success"])
        self.assertEqual(res.data["withdrawal"]["status"], "PROCESSING")
        self.assertEqual(res.data["withdrawal"]["payout_reference"], "pout_upi_1")
        self.assertEqual(res.data["available_balance"], "750.00")
        self.assertEqual(res.data["pending_withdrawal"], "250.00")

        self.assertEqual(mock_request.call_count, 3)
        payout_call = mock_request.call_args_list[2]
        self.assertEqual(payout_call.args[1], "https://api.razorpay.com/v1/payouts")
        self.assertEqual(payout_call.kwargs["json"]["amount"], 25000)
        self.assertEqual(payout_call.kwargs["json"]["mode"], "UPI")
        self.assertEqual(payout_call.kwargs["json"]["account_number"], "2323230041626905")

    @patch("registrations.razorpayx_service.requests.request")
    def test_bank_withdrawal_decrypts_account_number_and_creates_imps_payout(self, mock_request):
        ApplicantBankDetails.objects.create(
            applicant=self.applicant,
            account_holder_name="Affiliate User",
            bank_name="HDFC Bank",
            account_number=encrypt_account_number("123456789012"),
            account_number_is_encrypted=True,
            ifsc_code="HDFC0001234",
        )
        mock_request.side_effect = [
            _mock_response(200, {"id": "cont_bank_1"}),
            _mock_response(200, {"id": "fa_bank_1"}),
            _mock_response(200, {"id": "pout_bank_1", "status": "queued"}),
        ]

        res = self.client.post(
            self.withdrawals_url,
            {
                "amount": "400.00",
                "payment_method": "BANK",
            },
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["withdrawal"]["status"], "PROCESSING")
        fund_account_call = mock_request.call_args_list[1]
        self.assertEqual(
            fund_account_call.kwargs["json"]["bank_account"]["account_number"],
            "123456789012",
        )
        payout_call = mock_request.call_args_list[2]
        self.assertEqual(payout_call.kwargs["json"]["mode"], "IMPS")

    @patch("registrations.razorpayx_service.requests.request")
    def test_razorpayx_error_marks_withdrawal_failed_and_refunds_balance(self, mock_request):
        mock_request.side_effect = [
            _mock_response(200, {"id": "cont_err_1"}),
            _mock_response(200, {"id": "fa_err_1"}),
            _mock_response(400, {"error": {"code": "BAD_REQUEST_ERROR", "description": "Insufficient balance in RazorpayX"}}),
        ]

        res = self.client.post(
            self.withdrawals_url,
            {
                "amount": "150.00",
                "payment_method": "UPI",
                "upi_id": "affiliate@okaxis",
            },
            format="json",
        )

        self.assertEqual(res.status_code, status.HTTP_502_BAD_GATEWAY)
        self.assertFalse(res.data["success"])
        self.assertEqual(res.data["withdrawal"]["status"], "FAILED")
        self.assertIn("Insufficient balance", res.data["withdrawal"]["failure_reason"])

        self.wallet.refresh_from_db()
        self.assertEqual(self.wallet.available_balance, Decimal("1000.00"))
        self.assertEqual(self.wallet.pending_withdrawal, Decimal("0.00"))

    @patch("registrations.razorpayx_service.requests.request")
    def test_get_withdrawals_syncs_processing_payout_to_success(self, mock_request):
        self.wallet.available_balance = Decimal("700.00")
        self.wallet.pending_withdrawal = Decimal("300.00")
        self.wallet.save()
        withdrawal = Withdrawal.objects.create(
            wallet=self.wallet,
            amount=Decimal("300.00"),
            payment_method="UPI",
            upi_id="affiliate@okaxis",
            status="PROCESSING",
            payout_reference="pout_sync_1",
        )

        mock_request.return_value = _mock_response(
            200,
            {"id": "pout_sync_1", "status": "processed"},
        )

        res = self.client.get(self.withdrawals_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["withdrawals"][0]["status"], "SUCCESS")

        withdrawal.refresh_from_db()
        self.wallet.refresh_from_db()
        self.assertEqual(withdrawal.status, "SUCCESS")
        self.assertIsNotNone(withdrawal.completed_at)
        self.assertEqual(self.wallet.pending_withdrawal, Decimal("0.00"))
        self.assertEqual(self.wallet.withdrawn_balance, Decimal("300.00"))

    @patch("registrations.razorpayx_service.requests.request")
    def test_get_withdrawals_sync_zero_skips_razorpayx_polling(self, mock_request):
        Withdrawal.objects.create(
            wallet=self.wallet,
            amount=Decimal("100.00"),
            payment_method="UPI",
            upi_id="affiliate@okaxis",
            status="PROCESSING",
            payout_reference="pout_skip_1",
        )

        res = self.client.get(f"{self.withdrawals_url}?sync=0")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["withdrawals"]), 1)
        mock_request.assert_not_called()

    @patch("registrations.razorpayx_service.requests.request")
    def test_get_withdrawals_stops_sync_after_timeout(self, mock_request):
        Withdrawal.objects.create(
            wallet=self.wallet,
            amount=Decimal("100.00"),
            payment_method="UPI",
            upi_id="affiliate@okaxis",
            status="PROCESSING",
            payout_reference="pout_timeout_1",
        )
        Withdrawal.objects.create(
            wallet=self.wallet,
            amount=Decimal("200.00"),
            payment_method="UPI",
            upi_id="affiliate@okaxis",
            status="PROCESSING",
            payout_reference="pout_timeout_2",
        )
        mock_request.side_effect = requests.Timeout("timed out")

        res = self.client.get(self.withdrawals_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data["withdrawals"]), 2)
        self.assertEqual(mock_request.call_count, 1)
        self.assertEqual(mock_request.call_args.kwargs["timeout"], 4)

    def test_razorpayx_webhook_processed_and_reversed_updates_status_and_wallet(self):
        self.wallet.available_balance = Decimal("800.00")
        self.wallet.pending_withdrawal = Decimal("200.00")
        self.wallet.save()
        withdrawal = Withdrawal.objects.create(
            wallet=self.wallet,
            amount=Decimal("200.00"),
            payment_method="UPI",
            upi_id="affiliate@okaxis",
            status="PROCESSING",
            payout_reference="pout_wh_1",
        )

        processed_body = json.dumps({
            "event": "payout.processed",
            "payload": {
                "payout": {
                    "entity": {
                        "id": "pout_wh_1",
                        "status": "processed",
                        "reference_id": f"withdrawal_{withdrawal.id}",
                    }
                }
            },
        }).encode("utf-8")
        bad_res = self.client.post(
            self.webhook_url,
            data=processed_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE="invalid_sig",
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        valid_sig = hmac.new(
            b"whsec_test_secret_123",
            processed_body,
            hashlib.sha256,
        ).hexdigest()
        ok_res = self.client.post(
            self.webhook_url,
            data=processed_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=valid_sig,
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)

        withdrawal.refresh_from_db()
        self.wallet.refresh_from_db()
        self.assertEqual(withdrawal.status, "SUCCESS")
        self.assertEqual(self.wallet.pending_withdrawal, Decimal("0.00"))
        self.assertEqual(self.wallet.withdrawn_balance, Decimal("200.00"))

        reversed_body = json.dumps({
            "event": "payout.reversed",
            "payload": {
                "payout": {
                    "entity": {
                        "id": "pout_wh_1",
                        "status": "reversed",
                        "failure_reason": "Beneficiary bank reversed payout",
                        "reference_id": f"withdrawal_{withdrawal.id}",
                    }
                }
            },
        }).encode("utf-8")
        rev_sig = hmac.new(
            b"whsec_test_secret_123",
            reversed_body,
            hashlib.sha256,
        ).hexdigest()
        rev_res = self.client.post(
            self.webhook_url,
            data=reversed_body,
            content_type="application/json",
            HTTP_X_RAZORPAY_SIGNATURE=rev_sig,
        )
        self.assertEqual(rev_res.status_code, status.HTTP_200_OK)

        withdrawal.refresh_from_db()
        self.wallet.refresh_from_db()
        self.assertEqual(withdrawal.status, "FAILED")
        self.assertEqual(withdrawal.failure_reason, "Beneficiary bank reversed payout")
        self.assertEqual(self.wallet.withdrawn_balance, Decimal("0.00"))
        self.assertEqual(self.wallet.available_balance, Decimal("1000.00"))


@override_settings(AFFILIATE_SYNC_API_KEY="commission-sync-secret")
class AffiliateCommissionCreditTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="aff.earner@example.com",
            email="aff.earner@example.com",
            password="StrongPassword123!",
        )
        self.applicant = Applicant.objects.create(
            full_name="Affiliate Earner",
            mobile_number="9876543211",
            email="aff.earner@example.com",
            role="ZP-Affiliate",
            email_verified=True,
        )
        self.payment = Payment.objects.create(
            applicant=self.applicant,
            amount=Decimal("599.00"),
            currency="INR",
            status="SUCCESSFUL",
        )
        self.membership = Membership.objects.create(
            applicant=self.applicant,
            payment=self.payment,
            status="ACTIVE",
        )
        self.affiliate_link = AffiliateLink.objects.create(
            membership=self.membership,
            product_id="PROD-101",
            variant_id="",
            unique_id="tok12345",
            affiliate_url=f"https://zaylope.test/r/{self.membership.membership_id}/tok12345?product=PROD-101",
        )
        self.url = reverse("affiliate-commission-credit")

    def test_requires_valid_sync_key(self):
        res = self.client.post(
            self.url,
            {
                "order_number": "ZYL-20261220-001",
                "membership_id": self.membership.membership_id,
                "commission_amount": "150.00",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="wrong-key",
        )
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_credits_wallet_idempotently_and_creates_notification(self):
        res = self.client.post(
            self.url,
            {
                "order_number": "ZYL-20261220-002",
                "membership_id": self.membership.membership_id,
                "unique_id": "tok12345",
                "commission_amount": "149.50",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="commission-sync-secret",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertTrue(res.data["credited"])
        self.assertEqual(res.data["amount"], "149.50")
        self.assertEqual(res.data["available_balance"], "149.50")
        self.assertEqual(res.data["total_earnings"], "149.50")

        wallet = AffiliateEarningsWallet.objects.get(applicant=self.applicant)
        self.assertEqual(wallet.available_balance, Decimal("149.50"))
        self.assertEqual(wallet.total_earnings, Decimal("149.50"))
        self.assertEqual(AffiliateCommissionTransaction.objects.count(), 1)
        self.assertEqual(UserNotification.objects.filter(recipient=self.user).count(), 1)

        # Second call with same order_number must be idempotent
        dup_res = self.client.post(
            self.url,
            {
                "order_number": "ZYL-20261220-002",
                "membership_id": self.membership.membership_id,
                "commission_amount": "149.50",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="commission-sync-secret",
        )
        self.assertEqual(dup_res.status_code, status.HTTP_200_OK)
        self.assertFalse(dup_res.data["credited"])
        self.assertTrue(dup_res.data["duplicate"])
        wallet.refresh_from_db()
        self.assertEqual(wallet.available_balance, Decimal("149.50"))
        self.assertEqual(AffiliateCommissionTransaction.objects.count(), 1)

    def test_resolves_membership_via_unique_id_when_membership_omitted(self):
        res = self.client.post(
            self.url,
            {
                "order_number": "ZYL-20261220-003",
                "unique_id": "tok12345",
                "commission_amount": "75.00",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="commission-sync-secret",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["membership_id"], self.membership.membership_id)
        wallet = AffiliateEarningsWallet.objects.get(applicant=self.applicant)
        self.assertEqual(wallet.total_earnings, Decimal("75.00"))


class AffiliateLinkClickTrackingTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="click.tester@example.com",
            email="click.tester@example.com",
            password="StrongPassword123!",
        )
        self.applicant = Applicant.objects.create(
            full_name="Click Tester",
            mobile_number="9876543212",
            email="click.tester@example.com",
            role="ZP-Affiliate",
            email_verified=True,
        )
        self.payment = Payment.objects.create(
            applicant=self.applicant,
            amount=Decimal("599.00"),
            currency="INR",
            status="SUCCESSFUL",
        )
        self.membership = Membership.objects.create(
            applicant=self.applicant,
            payment=self.payment,
            status="ACTIVE",
        )
        self.link = AffiliateLink.objects.create(
            membership=self.membership,
            product_id="ZAYLO-CLICK-1",
            variant_id="",
            unique_id="clickTok1234",
            affiliate_url=f"https://hyper-test-venu.vercel.app/r/{self.membership.membership_id}/clickTok1234?product=ZAYLO-CLICK-1",
        )

    def test_public_resolve_increments_click_count_and_links_api_reports_totals(self):
        resolve_url = reverse(
            "public-affiliate-referral",
            args=[self.membership.membership_id, self.link.unique_id],
        )
        res1 = self.client.get(resolve_url, {"product": "ZAYLO-CLICK-1"})
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data["click_count"], 1)

        res2 = self.client.get(resolve_url, {"product": "ZAYLO-CLICK-1"})
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data["click_count"], 2)

        self.link.refresh_from_db()
        self.assertEqual(self.link.click_count, 2)
        self.assertEqual(
            AffiliateLinkAction.objects.filter(
                affiliate_link=self.link, action_type="CLICK"
            ).count(),
            2,
        )

        self.client.force_authenticate(user=self.user)
        links_res = self.client.get(reverse("affiliate-links"))
        self.assertEqual(links_res.status_code, status.HTTP_200_OK)
        self.assertEqual(links_res.data["summary"]["total_clicks"], 2)
        self.assertEqual(links_res.data["links"][0]["click_count"], 2)


@override_settings(AFFILIATE_SYNC_API_KEY="coupon-sync-secret")
class ZayloPeCouponLifecycleTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username="coupon.owner@example.com",
            email="coupon.owner@example.com",
            password="StrongPassword123!",
        )
        self.applicant = Applicant.objects.create(
            full_name="Coupon Owner",
            mobile_number="9876543213",
            email="coupon.owner@example.com",
            role="ZP-Affiliate",
            email_verified=True,
        )
        self.wallet = CouponCoinWallet.objects.create(
            applicant=self.applicant,
            balance=2000,
        )
        CouponCoinTransaction.objects.create(
            wallet=self.wallet,
            transaction_type="CREDIT",
            amount=2000,
            balance_after=2000,
            description="Initial coupon coins",
        )
        self.coupon = GeneratedCoupon.objects.create(
            applicant=self.applicant,
            coupon_code="ZP-TEST123456",
        )
        self.validate_url = reverse("validate-coupon")
        self.redeem_url = reverse("redeem-coupon")

    def test_validate_redeem_expires_coupon_and_deducts_coins(self):
        val_res = self.client.post(
            self.validate_url,
            {"coupon_code": "zp-test123456"},
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="coupon-sync-secret",
        )
        self.assertEqual(val_res.status_code, status.HTTP_200_OK)
        self.assertTrue(val_res.data["valid"])
        self.assertEqual(val_res.data["discount_percent"], 15)
        self.assertEqual(val_res.data["available_coins"], 2000)

        redeem_res = self.client.post(
            self.redeem_url,
            {
                "coupon_code": "ZP-TEST123456",
                "order_number": "ZYL-20261220-CPN1",
                "subtotal": "1000.00",
                "discount_amount": "150.00",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="coupon-sync-secret",
        )
        self.assertEqual(redeem_res.status_code, status.HTTP_200_OK)
        self.assertTrue(redeem_res.data["redeemed"])
        self.assertEqual(redeem_res.data["status"], "EXPIRED")
        self.assertTrue(redeem_res.data["is_used"])
        self.assertEqual(redeem_res.data["coins_deducted"], 150)
        self.assertEqual(redeem_res.data["remaining_coins"], 1850)

        self.wallet.refresh_from_db()
        self.coupon.refresh_from_db()
        self.assertEqual(self.wallet.balance, 1850)
        self.assertEqual(self.coupon.status, "EXPIRED")
        self.assertTrue(self.coupon.is_used)
        self.assertEqual(self.coupon.used_order_number, "ZYL-20261220-CPN1")
        self.assertEqual(self.coupon.coins_deducted, 150)

        debit = CouponCoinTransaction.objects.filter(
            wallet=self.wallet, transaction_type="DEBIT"
        ).first()
        self.assertIsNotNone(debit)
        self.assertEqual(debit.amount, 150)
        self.assertEqual(debit.balance_after, 1850)
        self.assertEqual(UserNotification.objects.filter(recipient=self.user).count(), 1)

        # Validation after redemption must fail because coupon is expired
        reval_res = self.client.post(
            self.validate_url,
            {"coupon_code": "ZP-TEST123456"},
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="coupon-sync-secret",
        )
        self.assertEqual(reval_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertTrue(reval_res.data["expired"])

        # Re-redeem with a different order must fail
        dup_other = self.client.post(
            self.redeem_url,
            {
                "coupon_code": "ZP-TEST123456",
                "order_number": "ZYL-20261220-CPN2",
                "discount_amount": "150.00",
            },
            format="json",
            HTTP_X_ZAYLOPE_AFFILIATE_KEY="coupon-sync-secret",
        )
        self.assertEqual(dup_other.status_code, status.HTTP_400_BAD_REQUEST)
