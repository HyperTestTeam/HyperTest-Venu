
import hashlib
import hmac
import json
import requests
import secrets
import string

from decimal import Decimal, InvalidOperation
import json
import logging
import re
from urllib.parse import urlparse, parse_qs

from django.conf import settings
from django.db import transaction, IntegrityError
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status

from applicants.models import Applicant, ApplicantBankDetails

from .models import (
    CouponCoinWallet,
    CouponCoinTransaction,
    GeneratedCoupon,
    AffiliateEarningsWallet,
    Withdrawal,
    Membership,
    AffiliateLink,
    AffiliateLinkAction,
)

from .razorpayx_service import (
    RazorpayXConfigurationError,
    RazorpayXError,
    create_razorpayx_payout,
    extract_payout_failure_reason,
    fetch_razorpayx_payout,
    map_razorpayx_status,
    verify_razorpayx_webhook_signature,
)

logger = logging.getLogger(__name__)

# ==========================================
# AFFILIATE REFERRAL DOMAIN CONFIGURATION
# ==========================================

ALLOWED_REFERRAL_HOSTS = {
    "zaylope.in",
    "www.zaylope.in",
    "hyper-test-venu.vercel.app",
}


# ==========================================
# COMMON APPLICANT LOOKUP
# ==========================================

def get_logged_in_applicant(request):
    try:
        return Applicant.objects.get(email=request.user.email)
    except Applicant.DoesNotExist:
        return None


def razorpayx_request(
    endpoint,
    payload,
    idempotency_key=None,
    payout_creation=False
):

class AffiliateLinkView(APIView):
    permission_classes = [IsAuthenticated]

    if not key_id or not key_secret:
        raise RazorpayXAPIError(
            "RazorpayX API credentials are missing."
        )

    def get(self, request):

        applicant = get_logged_in_applicant(request)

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

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE"
        ).first()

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

            expected_path = (
                f"/r/{membership.membership_id}/{unique_id}"
            )

    if not response.ok:

        error_data = data.get("error", {})

        message = (
            error_data.get("description")
            or "RazorpayX rejected the request."
        )

        raise RazorpayXAPIError(message)

        except (TypeError, ValueError):
            valid_url = False

        if not valid_url:
            return Response({
                "success": False,
                "message": (
                    "Invalid production affiliate URL. "
                    "Demo URLs are not accepted."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        # Save or update this member's product link.
        with transaction.atomic():

def get_logged_in_applicant(request):

    try:
        return Applicant.objects.get(
            email=request.user.email
        )

    except Applicant.DoesNotExist:
        return None

            link = AffiliateLink.objects.filter(
                membership=locked_membership,
                product_id=product_id,
                variant_id=variant_id,
            ).order_by("-created_at").first()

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

            if created:

                link = AffiliateLink.objects.create(
                    membership=locked_membership,
                    product_id=product_id,
                    variant_id=variant_id,
                    unique_id=unique_id,
                    affiliate_url=affiliate_url,
                )

            else:

                link.unique_id = unique_id
                link.affiliate_url = affiliate_url

                link.save(update_fields=[
                    "unique_id",
                    "affiliate_url",
                    "updated_at",
                ])

        return Response({
            "success": True,
            "created": created,
            "message": "Affiliate link saved successfully.",
            "link": {
                "id": link.id,
                "membership_id": locked_membership.membership_id,
                "product_id": link.product_id,
                "variant_id": link.variant_id,
                "unique_id": link.unique_id,
                "affiliate_url": link.affiliate_url,
            }
        }, status=(
            status.HTTP_201_CREATED
            if created
            else status.HTTP_200_OK
        ))


# ==========================================
# AFFILIATE LINK ACTION TRACKING API
# ==========================================

class AffiliateLinkActionView(APIView):
    permission_classes = [IsAuthenticated]

        if withdrawal.status in [
            "SUCCESS",
            "FAILED",
            "REJECTED"
        ]:
            return withdrawal

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        action_type = str(
            request.data.get("actionType") or ""
        ).strip().upper()

        allowed_actions = {
            "COPY",
            "WHATSAPP",
            "SHARE",
        }

        if action_type not in allowed_actions:
            return Response({
                "success": False,
                "message": (
                    "Invalid action. Use COPY, WHATSAPP or SHARE."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE"
        ).first()

        if not membership:
            return Response({
                "success": False,
                "message": "Active membership not found."
            }, status=status.HTTP_404_NOT_FOUND)

        # Verify that the link belongs to this member.
        link = AffiliateLink.objects.filter(
            pk=link_id,
            membership=membership,
        ).first()

        if not link:
            return Response({
                "success": False,
                "message": (
                    "Affiliate link not found for this member."
                )
            }, status=status.HTTP_404_NOT_FOUND)

        # Reject demo URLs.
        try:
            parsed_url = urlparse(link.affiliate_url)
            query = parse_qs(
                parsed_url.query,
                keep_blank_values=True
            )
        except (TypeError, ValueError):
            return Response({
                "success": False,
                "message": "Invalid affiliate URL."
            }, status=status.HTTP_400_BAD_REQUEST)

        if "demo" in query:
            return Response({
                "success": False,
                "message": (
                    "Demo links cannot be tracked as production actions."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        action = AffiliateLinkAction.objects.create(
            affiliate_link=link,
            action_type=action_type,
        )

        return Response({
            "success": True,
            "message": "Sharing action recorded successfully.",
            "action": {
                "id": action.id,
                "membership_id": membership.membership_id,
                "product_id": link.product_id,
                "action_type": action.action_type,
                "created_at": action.created_at,
            }
        }, status=status.HTTP_201_CREATED)


# ==========================================
# PUBLIC AFFILIATE REFERRAL LOOKUP API
# ==========================================

class PublicAffiliateReferralView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, membership_id, unique_id):

        product_ids = request.query_params.getlist("product")

        if (
            len(product_ids) != 1
            or not product_ids[0].strip()
        ):
            return Response({
                "success": False,
                "message": "A valid product ID is required."
            }, status=status.HTTP_400_BAD_REQUEST)

        product_id = product_ids[0].strip()

        membership = Membership.objects.filter(
            membership_id=membership_id,
            status="ACTIVE",
        ).first()

        if not membership:
            return Response({
                "success": False,
                "message": "Invalid or inactive membership."
            }, status=status.HTTP_404_NOT_FOUND)

        affiliate_link = AffiliateLink.objects.filter(
            membership=membership,
            unique_id=unique_id,
            product_id=product_id,
        ).first()

        if not affiliate_link:
            return Response({
                "success": False,
                "message": "Invalid affiliate referral link."
            }, status=status.HTTP_404_NOT_FOUND)

        # Verify the saved URL is a genuine production URL.
        try:
            parsed_url = urlparse(affiliate_link.affiliate_url)

            query = parse_qs(
                parsed_url.query,
                keep_blank_values=True
            )

            expected_path = (
                f"/r/{membership.membership_id}/{unique_id}"
            )

        withdrawal.status = "FAILED"
        withdrawal.failure_reason = str(reason)[:500]
        withdrawal.completed_at = timezone.now()

        withdrawal.save()

        return Response({
            "success": True,
            "membership_id": membership.membership_id,
            "product_id": affiliate_link.product_id,
            "unique_id": affiliate_link.unique_id,
        }, status=status.HTTP_200_OK)


# ==========================================
# COUPON COIN WALLET API
# ==========================================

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
        ).order_by('-created_at')

        transaction_history = []

        for item in transactions:

            history.append({
                "id": item.id,
                "type": item.transaction_type,
                "amount": item.amount,
                "balance_after": item.balance_after,
                "description": item.description,
                "created_at": item.created_at,
            })

        return Response({
            "success": True,
            "balance": wallet.balance,
            "transactions": transaction_history,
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
# ==========================================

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


# ==========================================
# WITHDRAWAL PAYOUT STATUS TRANSITION
# ==========================================

def apply_payout_status_to_withdrawal(withdrawal_id, payout_data):

    raw_status = str(
        (payout_data or {}).get("status") or ""
    ).strip().lower()

    target_status = map_razorpayx_status(raw_status)

    payout_id = str(
        (payout_data or {}).get("id") or ""
    ).strip()

    with transaction.atomic():

        withdrawal = Withdrawal.objects.select_for_update().get(
            pk=withdrawal_id
        )

        wallet = AffiliateEarningsWallet.objects.select_for_update().get(
            pk=withdrawal.wallet_id
        )

        if payout_id and not withdrawal.payout_reference:
            withdrawal.payout_reference = payout_id

    if applicant.mobile_number:

        phone = "".join(
            character
            for character in str(applicant.mobile_number)
            if character.isdigit()
        )[-15:]

            if withdrawal.status in (
                "PENDING",
                "APPROVED",
                "PROCESSING"
            ):

    response_data = razorpayx_request(
        "contacts",
        payload
    )

                withdrawal.save(update_fields=[
                    "payout_reference",
                    "status",
                    "failure_reason",
                    "updated_at",
                ])

        elif target_status == "SUCCESS":

            if withdrawal.status in (
                "PENDING",
                "APPROVED",
                "PROCESSING"
            ):

                wallet.pending_withdrawal = max(
                    Decimal("0.00"),
                    wallet.pending_withdrawal - withdrawal.amount,
                )

                wallet.withdrawn_balance += withdrawal.amount

                wallet.save(update_fields=[
                    "pending_withdrawal",
                    "withdrawn_balance",
                    "updated_at",
                ])

                withdrawal.status = "SUCCESS"
                withdrawal.failure_reason = ""

                withdrawal.completed_at = (
                    withdrawal.completed_at or timezone.now()
                )

                withdrawal.save(update_fields=[
                    "payout_reference",
                    "status",
                    "failure_reason",
                    "completed_at",
                    "updated_at",
                ])

        elif target_status == "FAILED":

            failure_reason = extract_payout_failure_reason(
                payout_data
            )

            if withdrawal.status in (
                "PENDING",
                "APPROVED",
                "PROCESSING"
            ):

        if bank_details.account_number_is_encrypted:
            account_number = decrypt_account_number(
                account_number
            )

                wallet.available_balance += withdrawal.amount

                wallet.save(update_fields=[
                    "available_balance",
                    "pending_withdrawal",
                    "updated_at",
                ])

                withdrawal.status = "FAILED"
                withdrawal.failure_reason = failure_reason

                withdrawal.completed_at = (
                    withdrawal.completed_at or timezone.now()
                )

                withdrawal.save(update_fields=[
                    "payout_reference",
                    "status",
                    "failure_reason",
                    "completed_at",
                    "updated_at",
                ])

            elif (
                withdrawal.status == "SUCCESS"
                and raw_status == "reversed"
            ):

                wallet.withdrawn_balance = max(
                    Decimal("0.00"),
                    wallet.withdrawn_balance - withdrawal.amount,
                )

                wallet.available_balance += withdrawal.amount

                wallet.save(update_fields=[
                    "available_balance",
                    "withdrawn_balance",
                    "updated_at",
                ])

                withdrawal.status = "FAILED"
                withdrawal.failure_reason = failure_reason
                withdrawal.completed_at = timezone.now()

                withdrawal.save(update_fields=[
                    "payout_reference",
                    "status",
                    "failure_reason",
                    "completed_at",
                    "updated_at",
                ])

        return withdrawal, wallet


def _serialize_withdrawal(item):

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


def _sync_processing_withdrawals(wallet):

    processing_items = (
        Withdrawal.objects.filter(
            wallet=wallet,
            status="PROCESSING",
        )
        .exclude(payout_reference="")
        .order_by("-created_at")[:3]
    )

    for item in processing_items:

        try:

            payout_data = fetch_razorpayx_payout(
                item.payout_reference,
                timeout=4,
            )

            apply_payout_status_to_withdrawal(
                item.id,
                payout_data,
            )

        except RazorpayXConfigurationError as exc:

            logger.warning(
                "Skipping RazorpayX payout sync (%s): %s",
                item.payout_reference,
                exc,
            )
            break

        except RazorpayXError as exc:

            logger.warning(
                "Unable to sync RazorpayX payout %s for withdrawal %s: %s",
                item.payout_reference,
                item.id,
                exc,
            )
            if exc.error_code in ("timeout", "network_error"):
                break

        except Exception as exc:

            logger.warning(
                "Unexpected error syncing payout %s for withdrawal %s: %s",
                item.payout_reference,
                item.id,
                exc,
            )


# ==========================================
# WITHDRAWAL REQUEST AND HISTORY API
# ==========================================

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

        if request.query_params.get("sync") != "0":
            _sync_processing_withdrawals(wallet)

        withdrawals = Withdrawal.objects.filter(
            wallet=wallet
        ).order_by('-created_at')

        history = [
            _serialize_withdrawal(item)
            for item in withdrawals
        ]

        return Response({
            "success": True,
            "withdrawals": history,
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
                "message": "Please enter a valid withdrawal amount."
            }, status=status.HTTP_400_BAD_REQUEST)

        if not amount.is_finite() or amount <= Decimal("0.00"):

            return Response({
                "success": False,
                "message": "Withdrawal amount must be greater than zero."
            }, status=status.HTTP_400_BAD_REQUEST)

        if amount.as_tuple().exponent < -2:

            return Response({
                "success": False,
                "message": (
                    "Withdrawal amount can have at most two decimal places."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        if payment_method not in ["BANK", "UPI"]:

            return Response({
                "success": False,
                "message": "Select Bank Account or UPI."
            }, status=status.HTTP_400_BAD_REQUEST)

        bank_details = None

        if payment_method == "BANK":

            bank_details = ApplicantBankDetails.objects.filter(
                applicant=applicant
            ).first()

            if not bank_details:

                return Response({
                    "success": False,
                    "message": (
                        "Please add your bank details before requesting withdrawal."
                    )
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
                    "message": "Please enter a valid UPI ID."
                }, status=status.HTTP_400_BAD_REQUEST)

        try:

            with transaction.atomic():

                wallet, created = AffiliateEarningsWallet.objects.get_or_create(
                    applicant=applicant
                )

                locked_wallet = (
                    AffiliateEarningsWallet.objects
                    .select_for_update()
                    .get(
                        pk=wallet.pk,
                        applicant=applicant
                    )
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
                withdrawal=withdrawal,
                applicant=applicant,
                upi_id=upi_id,
                bank_details=bank_details,
            )

            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                payout_data,
            )

            print(
                "RAZORPAYX PAYOUT OUTCOME UNKNOWN:",
                withdrawal_id,
                repr(error)
            )

            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                {
                    "status": "failed",
                    "failure_reason": str(error)
                },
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

        except Exception as error:

            current_withdrawal = Withdrawal.objects.get(
                pk=withdrawal_id
            )

            return Response({
                "success": False,
                "message": (
                    "Unable to initiate RazorpayX payout. Please try again."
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

        if withdrawal.status == "SUCCESS":

            response_message = (
                "Withdrawal completed successfully via RazorpayX."
            )

        elif withdrawal.status == "FAILED":

            response_message = (
                withdrawal.failure_reason
                or (
                    "Withdrawal failed in RazorpayX. "
                    "The amount has been returned to your available balance."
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

        else:

            response_message = (
                "Withdrawal initiated with RazorpayX and is processing."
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


# ==========================================
# RAZORPAYX PAYOUT WEBHOOK API
# ==========================================

class RazorpayXWebhookView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):

        signature = request.headers.get(
            "X-Razorpay-Signature",
            ""
        )

        if not verify_razorpayx_webhook_signature(
            request.body,
            signature
        ):

            return Response(
                {
                    "success": False,
                    "message": "Invalid webhook signature."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:

            payload = json.loads(
                request.body.decode("utf-8") or "{}"
            )

        except (json.JSONDecodeError, UnicodeDecodeError):
            return Response({
                "success": False,
                "message": "Invalid webhook JSON."
            }, status=status.HTTP_400_BAD_REQUEST)

        event = payload.get("event", "")

        except (UnicodeDecodeError, json.JSONDecodeError):

            return Response(
                {
                    "success": False,
                    "message": "Invalid JSON payload."
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        payout_entity = (
            payload.get("payload", {})
            .get("payout", {})
            .get("entity", {})
        )

        if not isinstance(payout_entity, dict) or not payout_entity:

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

        payout_id = str(
            payout_entity.get("id") or ""
        ).strip()

        reference_id = str(
            payout_entity.get("reference_id") or ""
        ).strip()

        withdrawal = None

        if payout_id:

            withdrawal = Withdrawal.objects.filter(
                payout_reference=payout_id
            ).first()

        if (
            withdrawal is None
            and reference_id.startswith("withdrawal_")
        ):

            raw_id = reference_id.replace(
                "withdrawal_",
                "",
                1
            )

            if raw_id.isdigit():

                withdrawal = Withdrawal.objects.filter(
                    pk=int(raw_id)
                ).first()

        if withdrawal is None:

            return Response({
                "success": True,
                "matched": False
            })

        apply_payout_status_to_withdrawal(
            withdrawal.id,
            payout_entity
        )

        return Response({
            "success": True,
            "matched": True
        })
