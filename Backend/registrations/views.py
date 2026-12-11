
import hashlib
import hmac
import json
import requests
import secrets
import string

from decimal import Decimal, InvalidOperation

from django.conf import settings
from django.db import transaction, IntegrityError
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework import status

from applicants.models import Applicant, ApplicantBankDetails
from applicants.encryption import decrypt_account_number

from .models import (
    CouponCoinWallet,
    CouponCoinTransaction,
    GeneratedCoupon,
    AffiliateEarningsWallet,
    Withdrawal,
)


# ==========================================================
# RAZORPAYX CONFIGURATION
# ==========================================================

RAZORPAYX_BASE_URL = "https://api.razorpay.com/v1"
RAZORPAYX_TIMEOUT = (10, 30)


class RazorpayXAPIError(Exception):
    """A definitive API rejection returned by RazorpayX."""


class RazorpayXAmbiguousError(Exception):
    """The payout request may have reached RazorpayX, but its result is unknown."""


def razorpayx_request(
    endpoint,
    payload,
    idempotency_key=None,
    payout_creation=False
):

    key_id = getattr(settings, "RAZORPAYX_KEY_ID", "")
    key_secret = getattr(settings, "RAZORPAYX_KEY_SECRET", "")

    if not key_id or not key_secret:
        raise RazorpayXAPIError(
            "RazorpayX API credentials are missing."
        )

    headers = {"Content-Type": "application/json"}

    if idempotency_key:
        headers["X-Payout-Idempotency"] = idempotency_key

    try:
        response = requests.post(
            f"{RAZORPAYX_BASE_URL}/{endpoint}",
            auth=(key_id, key_secret),
            json=payload,
            headers=headers,
            timeout=RAZORPAYX_TIMEOUT,
        )

    except requests.RequestException as error:

        if payout_creation:
            raise RazorpayXAmbiguousError(
                "The payout request outcome is unknown."
            ) from error

        raise RazorpayXAPIError(
            "Unable to connect to RazorpayX."
        ) from error

    try:
        data = response.json()
    except ValueError:
        data = {}

    if response.status_code >= 500:

        if payout_creation:
            raise RazorpayXAmbiguousError(
                "RazorpayX returned a server error. "
                "The payout outcome is unknown."
            )

        raise RazorpayXAPIError(
            "RazorpayX is temporarily unavailable."
        )

    if not response.ok:

        error_data = data.get("error", {})

        message = (
            error_data.get("description")
            or "RazorpayX rejected the request."
        )

        raise RazorpayXAPIError(message)

    return data


# ==========================================================
# COMMON HELPERS
# ==========================================================

def get_logged_in_applicant(request):

    try:
        return Applicant.objects.get(
            email=request.user.email
        )

    except Applicant.DoesNotExist:
        return None


def serialize_withdrawal(item):

    return {
        "id": item.id,
        "amount": str(item.amount),
        "payment_method": item.payment_method,
        "status": item.status,
        "payout_reference": item.payout_reference,
        "failure_reason": item.failure_reason,
        "created_at": item.created_at,
        "updated_at": item.updated_at,
        "completed_at": item.completed_at,
    }


def refund_reserved_withdrawal(withdrawal_id, reason):
    """
    Refund a withdrawal that is known not to have been accepted.

    The row lock and status check prevent duplicate refunds.
    """

    with transaction.atomic():

        withdrawal = (
            Withdrawal.objects
            .select_for_update()
            .get(pk=withdrawal_id)
        )

        if withdrawal.status in [
            "SUCCESS",
            "FAILED",
            "REJECTED"
        ]:
            return withdrawal

        wallet = (
            AffiliateEarningsWallet.objects
            .select_for_update()
            .get(pk=withdrawal.wallet_id)
        )

        wallet.pending_withdrawal = max(
            Decimal("0.00"),
            wallet.pending_withdrawal - withdrawal.amount
        )

        wallet.available_balance += withdrawal.amount

        wallet.save(update_fields=[
            "available_balance",
            "pending_withdrawal",
            "updated_at",
        ])

        withdrawal.status = "FAILED"
        withdrawal.failure_reason = str(reason)[:500]
        withdrawal.completed_at = timezone.now()

        withdrawal.save()

        return withdrawal


# ==========================================================
# COUPON COIN WALLET API
# ==========================================================

class CouponCoinWalletView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        wallet, created = CouponCoinWallet.objects.get_or_create(
            applicant=applicant
        )

        transactions = CouponCoinTransaction.objects.filter(
            wallet=wallet
        ).order_by("-created_at")

        history = []

        for item in transactions:

            history.append({
                "id": item.id,
                "type": item.transaction_type,
                "amount": str(item.amount),
                "balance_after": str(item.balance_after),
                "description": item.description,
                "created_at": item.created_at,
            })

        return Response({
            "success": True,
            "balance": str(wallet.balance),
            "transactions": history,
        })


# ==========================================================
# GENERATED COUPON API
# ==========================================================

class GeneratedCouponView(APIView):

    permission_classes = [IsAuthenticated]

    # ------------------------------------------------------
    # GET: FETCH GENERATED COUPONS
    # ------------------------------------------------------

    def get(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        coupons = GeneratedCoupon.objects.filter(
            applicant=applicant
        ).order_by("-created_at")

        coupon_history = []

        for coupon in coupons:

            coupon_history.append({
                "id": coupon.id,
                "coupon_code": coupon.coupon_code,
                "created_at": coupon.created_at,
            })

        return Response({
            "success": True,
            "coupons": coupon_history,
        }, status=status.HTTP_200_OK)

    # ------------------------------------------------------
    # POST: GENERATE A UNIQUE COUPON
    # ------------------------------------------------------

    def post(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        characters = string.ascii_uppercase + string.digits

        for attempt in range(10):

            random_code = "".join(
                secrets.choice(characters)
                for _ in range(10)
            )

            coupon_code = f"ZP-{random_code}"

            try:

                with transaction.atomic():

                    coupon = GeneratedCoupon.objects.create(
                        applicant=applicant,
                        coupon_code=coupon_code
                    )

                return Response({
                    "success": True,
                    "message": "Coupon generated successfully.",
                    "coupon": {
                        "id": coupon.id,
                        "coupon_code": coupon.coupon_code,
                        "created_at": coupon.created_at,
                    },
                }, status=status.HTTP_201_CREATED)

            except IntegrityError:
                # Retry if the generated code already exists.
                continue

        return Response({
            "success": False,
            "message": (
                "Unable to generate a unique coupon. "
                "Please try again."
            )
        }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


# ==========================================================
# AFFILIATE EARNINGS WALLET API
# ==========================================================

class AffiliateEarningsWalletView(APIView):

    permission_classes = [IsAuthenticated]

    def get(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        wallet, created = AffiliateEarningsWallet.objects.get_or_create(
            applicant=applicant
        )

        return Response({
            "success": True,
            "total_earnings": str(wallet.total_earnings),
            "available_balance": str(wallet.available_balance),
            "pending_withdrawal": str(wallet.pending_withdrawal),
            "withdrawn_balance": str(wallet.withdrawn_balance),
        })


# ==========================================================
# RAZORPAYX CONTACT
# ==========================================================

def create_razorpayx_contact(applicant, withdrawal):

    contact_name = (applicant.full_name or "").strip()

    if len(contact_name) < 3:
        raise RazorpayXAPIError(
            "Applicant name must contain at least 3 characters."
        )

    payload = {
        "name": contact_name[:50],
        "type": "customer",
        "reference_id": f"ZP-C-{withdrawal.id}",
    }

    if applicant.email:
        payload["email"] = applicant.email

    if applicant.mobile_number:

        phone = "".join(
            character
            for character in str(applicant.mobile_number)
            if character.isdigit()
        )[-15:]

        if phone:
            payload["contact"] = phone

    response_data = razorpayx_request(
        "contacts",
        payload
    )

    contact_id = response_data.get("id")

    if not contact_id:
        raise RazorpayXAPIError(
            "RazorpayX did not return a contact ID."
        )

    return contact_id


# ==========================================================
# RAZORPAYX FUND ACCOUNT
# ==========================================================

def create_razorpayx_fund_account(
    applicant,
    withdrawal,
    contact_id,
    upi_id=""
):

    if withdrawal.payment_method == "UPI":

        payload = {
            "contact_id": contact_id,
            "account_type": "vpa",
            "vpa": {
                "address": upi_id,
            },
        }

    else:

        bank_details = ApplicantBankDetails.objects.filter(
            applicant=applicant
        ).first()

        if not bank_details:
            raise RazorpayXAPIError(
                "Applicant bank details were not found."
            )

        account_number = bank_details.account_number

        if bank_details.account_number_is_encrypted:
            account_number = decrypt_account_number(
                account_number
            )

        payload = {
            "contact_id": contact_id,
            "account_type": "bank_account",
            "bank_account": {
                "name": bank_details.account_holder_name,
                "ifsc": bank_details.ifsc_code,
                "account_number": account_number,
            },
        }

    response_data = razorpayx_request(
        "fund_accounts",
        payload
    )

    fund_account_id = response_data.get("id")

    if not fund_account_id:
        raise RazorpayXAPIError(
            "RazorpayX did not return a fund account ID."
        )

    return fund_account_id


# ==========================================================
# RAZORPAYX PAYOUT
# ==========================================================

def create_razorpayx_payout(withdrawal, fund_account_id):

    account_number = getattr(
        settings,
        "RAZORPAYX_ACCOUNT_NUMBER",
        ""
    )

    if not account_number:
        raise RazorpayXAPIError(
            "RazorpayX Customer Identifier is missing."
        )

    amount_paise = int(
        withdrawal.amount * Decimal("100")
    )

    # This exact reference is saved locally before payout creation.
    reference_id = f"ZP-WD-{withdrawal.id}"

    payload = {
        "account_number": account_number,
        "fund_account_id": fund_account_id,
        "amount": amount_paise,
        "currency": "INR",
        "mode": (
            "UPI"
            if withdrawal.payment_method == "UPI"
            else "IMPS"
        ),
        "purpose": "payout",
        "queue_if_low_balance": True,
        "reference_id": reference_id,
        "narration": f"ZayloPe Withdrawal {withdrawal.id}",
    }

    return razorpayx_request(
        "payouts",
        payload,
        idempotency_key=f"zp-withdrawal-{withdrawal.id}",
        payout_creation=True,
    )


# ==========================================================
# WITHDRAWAL REQUEST AND HISTORY API
# ==========================================================

class WithdrawalView(APIView):

    permission_classes = [IsAuthenticated]

    # ------------------------------------------------------
    # GET: WITHDRAWAL HISTORY
    # ------------------------------------------------------

    def get(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        wallet, created = AffiliateEarningsWallet.objects.get_or_create(
            applicant=applicant
        )

        withdrawals = Withdrawal.objects.filter(
            wallet=wallet
        ).order_by("-created_at")

        return Response({
            "success": True,
            "withdrawals": [
                serialize_withdrawal(item)
                for item in withdrawals
            ],
        })

    # ------------------------------------------------------
    # POST: INITIATE PAYOUT
    # ------------------------------------------------------

    def post(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        try:
            amount = Decimal(
                str(request.data.get("amount"))
            )

        except (InvalidOperation, TypeError, ValueError):
            return Response({
                "success": False,
                "message": "Enter a valid withdrawal amount."
            }, status=status.HTTP_400_BAD_REQUEST)

        if not amount.is_finite() or amount <= Decimal("0.00"):
            return Response({
                "success": False,
                "message": "Withdrawal amount must be greater than zero."
            }, status=status.HTTP_400_BAD_REQUEST)

        if amount.as_tuple().exponent < -2:
            return Response({
                "success": False,
                "message": "Maximum two decimal places are allowed."
            }, status=status.HTTP_400_BAD_REQUEST)

        if amount < Decimal("1.00"):
            return Response({
                "success": False,
                "message": "Minimum RazorpayX payout is ₹1."
            }, status=status.HTTP_400_BAD_REQUEST)

        payment_method = str(
            request.data.get("payment_method", "")
        ).upper().strip()

        upi_id = str(
            request.data.get("upi_id") or ""
        ).strip()

        if payment_method not in ["BANK", "UPI"]:
            return Response({
                "success": False,
                "message": "Select Bank Account or UPI."
            }, status=status.HTTP_400_BAD_REQUEST)

        if payment_method == "UPI":

            if (
                not upi_id
                or "@" not in upi_id
                or len(upi_id) > 100
                or any(character.isspace() for character in upi_id)
            ):
                return Response({
                    "success": False,
                    "message": "Enter a valid UPI ID."
                }, status=status.HTTP_400_BAD_REQUEST)

        else:

            bank_details = ApplicantBankDetails.objects.filter(
                applicant=applicant
            ).first()

            if not bank_details:
                return Response({
                    "success": False,
                    "message": "Please add your bank details first."
                }, status=status.HTTP_400_BAD_REQUEST)

        if (
            not getattr(settings, "RAZORPAYX_KEY_ID", "")
            or not getattr(settings, "RAZORPAYX_KEY_SECRET", "")
        ):
            return Response({
                "success": False,
                "message": "RazorpayX API credentials are not configured."
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        if not getattr(settings, "RAZORPAYX_ACCOUNT_NUMBER", ""):
            return Response({
                "success": False,
                "message": "RazorpayX Customer Identifier is missing."
            }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

        # --------------------------------------------------
        # RESERVE WALLET BALANCE AND CREATE LOCAL RECORD
        # --------------------------------------------------

        try:

            with transaction.atomic():

                wallet, created = AffiliateEarningsWallet.objects.get_or_create(
                    applicant=applicant
                )

                locked_wallet = (
                    AffiliateEarningsWallet.objects
                    .select_for_update()
                    .get(pk=wallet.pk)
                )

                if amount > locked_wallet.available_balance:
                    return Response({
                        "success": False,
                        "message": "Insufficient available balance.",
                        "available_balance": str(
                            locked_wallet.available_balance
                        ),
                    }, status=status.HTTP_400_BAD_REQUEST)

                locked_wallet.available_balance -= amount
                locked_wallet.pending_withdrawal += amount

                locked_wallet.save(update_fields=[
                    "available_balance",
                    "pending_withdrawal",
                    "updated_at",
                ])

                withdrawal = Withdrawal.objects.create(
                    wallet=locked_wallet,
                    amount=amount,
                    payment_method=payment_method,
                    upi_id=upi_id if payment_method == "UPI" else "",
                    status="PENDING",
                    payout_reference="",
                )

                withdrawal.payout_reference = (
                    f"ZP-WD-{withdrawal.id}"
                )

                withdrawal.save(
                    update_fields=["payout_reference"]
                )

                withdrawal_id = withdrawal.id

        except Exception as error:

            print(
                "WITHDRAWAL RESERVATION ERROR:",
                repr(error)
            )

            return Response({
                "success": False,
                "message": "Unable to reserve withdrawal balance."
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        # --------------------------------------------------
        # CREATE CONTACT AND FUND ACCOUNT
        # --------------------------------------------------

        try:

            contact_id = create_razorpayx_contact(
                applicant,
                withdrawal
            )

            fund_account_id = create_razorpayx_fund_account(
                applicant,
                withdrawal,
                contact_id,
                upi_id
            )

        except Exception as error:

            print(
                "RAZORPAYX BENEFICIARY ERROR:",
                repr(error)
            )

            failed_withdrawal = refund_reserved_withdrawal(
                withdrawal_id,
                error
            )

            return Response({
                "success": False,
                "message": (
                    "Unable to create the RazorpayX beneficiary. "
                    "The reserved amount has been returned."
                ),
                "withdrawal": serialize_withdrawal(
                    failed_withdrawal
                ),
            }, status=status.HTTP_400_BAD_REQUEST)

        # --------------------------------------------------
        # CREATE PAYOUT
        # --------------------------------------------------

        try:

            payout_data = create_razorpayx_payout(
                withdrawal,
                fund_account_id
            )

        except RazorpayXAmbiguousError as error:

            print(
                "RAZORPAYX PAYOUT OUTCOME UNKNOWN:",
                withdrawal_id,
                repr(error)
            )

            current_withdrawal = Withdrawal.objects.get(
                pk=withdrawal_id
            )

            return Response({
                "success": True,
                "test_mode": True,
                "message": (
                    "The payout result is not yet confirmed. "
                    "The amount remains reserved. Please check "
                    "withdrawal history before trying again."
                ),
                "withdrawal": serialize_withdrawal(
                    current_withdrawal
                ),
            }, status=status.HTTP_202_ACCEPTED)

        except Exception as error:

            print(
                "RAZORPAYX PAYOUT REJECTED:",
                repr(error)
            )

            failed_withdrawal = refund_reserved_withdrawal(
                withdrawal_id,
                error
            )

            return Response({
                "success": False,
                "message": (
                    "RazorpayX rejected the payout request. "
                    "The reserved amount has been returned."
                ),
                "withdrawal": serialize_withdrawal(
                    failed_withdrawal
                ),
            }, status=status.HTTP_400_BAD_REQUEST)

        # --------------------------------------------------
        # SAVE PAYOUT RESPONSE
        # --------------------------------------------------

        payout_id = payout_data.get("id")

        if not payout_id:

            current_withdrawal = Withdrawal.objects.get(
                pk=withdrawal_id
            )

            return Response({
                "success": True,
                "test_mode": True,
                "message": (
                    "RazorpayX did not return a payout ID. "
                    "The amount remains reserved pending reconciliation."
                ),
                "withdrawal": serialize_withdrawal(
                    current_withdrawal
                ),
            }, status=status.HTTP_202_ACCEPTED)

        payout_status = str(
            payout_data.get("status", "queued")
        ).lower()

        status_mapping = {
            "queued": "PENDING",
            "pending": "PENDING",
            "processing": "PROCESSING",
            "processed": "SUCCESS",
            "reversed": "FAILED",
            "failed": "FAILED",
            "rejected": "REJECTED",
        }

        new_status = status_mapping.get(
            payout_status,
            "PENDING"
        )

        try:

            with transaction.atomic():

                locked_withdrawal = (
                    Withdrawal.objects
                    .select_for_update()
                    .get(pk=withdrawal_id)
                )

                wallet = (
                    AffiliateEarningsWallet.objects
                    .select_for_update()
                    .get(pk=locked_withdrawal.wallet_id)
                )

                if locked_withdrawal.status not in [
                    "SUCCESS",
                    "FAILED",
                    "REJECTED"
                ]:

                    locked_withdrawal.payout_reference = payout_id
                    locked_withdrawal.status = new_status

                    if new_status == "SUCCESS":

                        locked_withdrawal.completed_at = timezone.now()
                        locked_withdrawal.failure_reason = ""

                        wallet.pending_withdrawal = max(
                            Decimal("0.00"),
                            wallet.pending_withdrawal - amount
                        )

                        wallet.withdrawn_balance += amount

                    elif new_status in ["FAILED", "REJECTED"]:

                        locked_withdrawal.completed_at = timezone.now()

                        wallet.pending_withdrawal = max(
                            Decimal("0.00"),
                            wallet.pending_withdrawal - amount
                        )

                        wallet.available_balance += amount

                        locked_withdrawal.failure_reason = (
                            payout_data.get(
                                "status_details", {}
                            ).get("description")
                            or payout_data.get("failure_reason")
                            or (
                                "RazorpayX payout status: "
                                f"{payout_status}"
                            )
                        )

                    if new_status in [
                        "SUCCESS",
                        "FAILED",
                        "REJECTED"
                    ]:

                        wallet.save(update_fields=[
                            "available_balance",
                            "pending_withdrawal",
                            "withdrawn_balance",
                            "updated_at",
                        ])

                    locked_withdrawal.save()

            return Response({
                "success": True,
                "test_mode": True,
                "message": (
                    "RazorpayX test payout created. "
                    "The final status will be updated through the webhook."
                ),
                "withdrawal": serialize_withdrawal(
                    locked_withdrawal
                ),
                "razorpayx_status": payout_status,
            }, status=status.HTTP_201_CREATED)

        except Exception as error:

            print(
                "PAYOUT DATABASE UPDATE ERROR:",
                withdrawal_id,
                repr(error)
            )

            current_withdrawal = Withdrawal.objects.get(
                pk=withdrawal_id
            )

            return Response({
                "success": True,
                "test_mode": True,
                "message": (
                    "The payout was created, but its local status "
                    "could not be updated. The amount remains reserved."
                ),
                "withdrawal": serialize_withdrawal(
                    current_withdrawal
                ),
                "razorpayx_payout_id": payout_id,
            }, status=status.HTTP_202_ACCEPTED)


# ==========================================================
# RAZORPAYX WEBHOOK
# ==========================================================

class RazorpayXWebhookView(APIView):

    permission_classes = [AllowAny]
    authentication_classes = []

    # ------------------------------------------------------
    # VERIFY SIGNATURE
    # ------------------------------------------------------

    def verify_signature(self, request):

        webhook_secret = getattr(
            settings,
            "RAZORPAYX_WEBHOOK_SECRET",
            ""
        )

        if not webhook_secret:
            return False

        received_signature = request.headers.get(
            "X-Razorpay-Signature",
            ""
        )

        if not received_signature:
            return False

        expected_signature = hmac.new(
            webhook_secret.encode("utf-8"),
            request.body,
            hashlib.sha256
        ).hexdigest()

        return hmac.compare_digest(
            expected_signature,
            received_signature
        )

    # ------------------------------------------------------
    # POST: PROCESS WEBHOOK
    # ------------------------------------------------------

    def post(self, request):

        if not self.verify_signature(request):
            return Response({
                "success": False,
                "message": "Invalid webhook signature."
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            payload = json.loads(
                request.body.decode("utf-8")
            )

        except (json.JSONDecodeError, UnicodeDecodeError):
            return Response({
                "success": False,
                "message": "Invalid webhook JSON."
            }, status=status.HTTP_400_BAD_REQUEST)

        event = payload.get("event", "")

        supported_events = {
            "payout.pending",
            "payout.queued",
            "payout.initiated",
            "payout.processed",
            "payout.reversed",
            "payout.failed",
            "payout.rejected",
        }

        if event not in supported_events:
            return Response({
                "success": True,
                "message": "Webhook event ignored."
            }, status=status.HTTP_200_OK)

        payout_entity = (
            payload.get("payload", {})
            .get("payout", {})
            .get("entity", {})
        )

        payout_id = payout_entity.get("id")
        reference_id = payout_entity.get("reference_id")

        if not payout_id:
            return Response({
                "success": False,
                "message": "Payout ID missing."
            }, status=status.HTTP_400_BAD_REQUEST)

        try:

            with transaction.atomic():

                withdrawal = (
                    Withdrawal.objects
                    .select_for_update()
                    .filter(
                        payout_reference__in=[
                            payout_id,
                            reference_id or "",
                        ]
                    )
                    .first()
                )

                if not withdrawal:
                    return Response({
                        "success": True,
                        "message": "Payout reference not found."
                    }, status=status.HTTP_200_OK)

                wallet = (
                    AffiliateEarningsWallet.objects
                    .select_for_update()
                    .get(pk=withdrawal.wallet_id)
                )

                current_status = withdrawal.status

                # ------------------------------------------
                # ALREADY PROCESSED: ALLOW LATER REVERSAL
                # ------------------------------------------

                if current_status == "SUCCESS":

                    if event == "payout.reversed":

                        wallet.withdrawn_balance = max(
                            Decimal("0.00"),
                            wallet.withdrawn_balance - withdrawal.amount
                        )

                        wallet.available_balance += withdrawal.amount

                        wallet.save(update_fields=[
                            "available_balance",
                            "withdrawn_balance",
                            "updated_at",
                        ])

                        withdrawal.status = "FAILED"

                        withdrawal.failure_reason = (
                            payout_entity.get("failure_reason")
                            or (
                                "RazorpayX reversed the processed payout."
                            )
                        )

                        withdrawal.completed_at = timezone.now()
                        withdrawal.payout_reference = payout_id

                        withdrawal.save()

                    return Response({
                        "success": True,
                        "message": "Webhook processed."
                    }, status=status.HTTP_200_OK)

                # ------------------------------------------
                # DUPLICATE TERMINAL EVENTS
                # ------------------------------------------

                if current_status in ["FAILED", "REJECTED"]:
                    return Response({
                        "success": True,
                        "message": "Withdrawal already completed."
                    }, status=status.HTTP_200_OK)

                # ------------------------------------------
                # NON-FINAL EVENTS
                # ------------------------------------------

                if event == "payout.pending":

                    if current_status != "PROCESSING":
                        withdrawal.status = "PENDING"

                elif event == "payout.queued":

                    if current_status != "PROCESSING":
                        withdrawal.status = "PENDING"

                elif event == "payout.initiated":

                    withdrawal.status = "PROCESSING"

                # ------------------------------------------
                # SUCCESS
                # ------------------------------------------

                elif event == "payout.processed":

                    withdrawal.status = "SUCCESS"
                    withdrawal.failure_reason = ""
                    withdrawal.completed_at = timezone.now()

                    wallet.pending_withdrawal = max(
                        Decimal("0.00"),
                        wallet.pending_withdrawal - withdrawal.amount
                    )

                    wallet.withdrawn_balance += withdrawal.amount

                # ------------------------------------------
                # FAILURE / REJECTION / REVERSAL
                # ------------------------------------------

                elif event in [
                    "payout.reversed",
                    "payout.failed",
                    "payout.rejected",
                ]:

                    withdrawal.status = (
                        "REJECTED"
                        if event == "payout.rejected"
                        else "FAILED"
                    )

                    status_details = payout_entity.get(
                        "status_details",
                        {}
                    )

                    withdrawal.failure_reason = (
                        payout_entity.get("failure_reason")
                        or status_details.get("description")
                        or status_details.get("reason")
                        or f"RazorpayX event: {event}"
                    )

                    withdrawal.completed_at = timezone.now()

                    wallet.pending_withdrawal = max(
                        Decimal("0.00"),
                        wallet.pending_withdrawal - withdrawal.amount
                    )

                    wallet.available_balance += withdrawal.amount

                withdrawal.payout_reference = payout_id
                withdrawal.save()

                wallet.save(update_fields=[
                    "available_balance",
                    "pending_withdrawal",
                    "withdrawn_balance",
                    "updated_at",
                ])

            return Response({
                "success": True,
                "message": "Webhook processed successfully."
            }, status=status.HTTP_200_OK)

        except Exception as error:

            print(
                "RAZORPAYX WEBHOOK ERROR:",
                repr(error)
            )

            return Response({
                "success": False,
                "message": "Unable to process webhook."
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
