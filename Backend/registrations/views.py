
from decimal import Decimal, InvalidOperation
import json
import logging
import re
from urllib.parse import urlparse, parse_qs

from django.db import transaction
from django.utils import timezone

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework import status

from applicants.models import Applicant, ApplicantBankDetails

from .models import (
    CouponCoinWallet,
    CouponCoinTransaction,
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


# ==========================================
# AFFILIATE LINK SAVE AND HISTORY API
# ==========================================

class AffiliateLinkView(APIView):
    permission_classes = [IsAuthenticated]

    # --------------------------------------
    # GET: Retrieve member's affiliate links
    # and sharing action history
    # --------------------------------------

    def get(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE"
        ).first()

        if not membership:
            return Response({
                "success": False,
                "message": "Active membership not found."
            }, status=status.HTTP_404_NOT_FOUND)

        links = AffiliateLink.objects.filter(
            membership=membership
        ).prefetch_related("actions").order_by("-created_at")

        results = []

        for link in links:

            actions = [
                {
                    "id": action.id,
                    "action_type": action.action_type,
                    "created_at": action.created_at,
                }
                for action in link.actions.all()
            ]

            results.append({
                "id": link.id,
                "membership_id": membership.membership_id,
                "product_id": link.product_id,
                "variant_id": link.variant_id,
                "unique_id": link.unique_id,
                "affiliate_url": link.affiliate_url,
                "created_at": link.created_at,
                "actions": actions,
                "action_counts": {
                    "COPY": sum(
                        a["action_type"] == "COPY"
                        for a in actions
                    ),
                    "WHATSAPP": sum(
                        a["action_type"] == "WHATSAPP"
                        for a in actions
                    ),
                    "SHARE": sum(
                        a["action_type"] == "SHARE"
                        for a in actions
                    ),
                }
            })

        return Response({
            "success": True,
            "membership_id": membership.membership_id,
            "links": results,
        })

    # --------------------------------------
    # POST: Save frontend-generated
    # production affiliate URL
    # --------------------------------------

    def post(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        product_id = str(
            request.data.get("productId") or ""
        ).strip()

        variant_id = str(
            request.data.get("variantId") or ""
        ).strip()

        unique_id = str(
            request.data.get("uniqueId") or ""
        ).strip()

        affiliate_url = str(
            request.data.get("affiliateUrl") or ""
        ).strip()

        if not product_id or not unique_id or not affiliate_url:
            return Response({
                "success": False,
                "message": (
                    "productId, uniqueId and affiliateUrl are required."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        if (
            len(product_id) > 150
            or len(variant_id) > 150
        ):
            return Response({
                "success": False,
                "message": "Invalid product or variant ID."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Validate the production affiliate token.
        if not re.fullmatch(r"[A-Za-z0-9]{12}", unique_id):
            return Response({
                "success": False,
                "message": "Invalid affiliate link token."
            }, status=status.HTTP_400_BAD_REQUEST)

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE"
        ).first()

        if not membership or not membership.membership_id:
            return Response({
                "success": False,
                "message": "Active membership not found."
            }, status=status.HTTP_404_NOT_FOUND)

        # Validate URL format and membership ownership.
        try:

            parsed_url = urlparse(affiliate_url)

            query = parse_qs(
                parsed_url.query,
                keep_blank_values=True
            )

            expected_path = (
                f"/r/{membership.membership_id}/{unique_id}"
            )

            valid_url = (
                parsed_url.scheme == "https"
                and parsed_url.hostname in ALLOWED_REFERRAL_HOSTS
                and parsed_url.port in (None, 443)
                and parsed_url.username is None
                and parsed_url.password is None
                and parsed_url.path == expected_path
                and query.get("product") == [product_id]
                and set(query.keys()) == {"product"}
                and not parsed_url.fragment
            )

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

            locked_membership = (
                Membership.objects.select_for_update().get(
                    pk=membership.pk
                )
            )

            link = AffiliateLink.objects.filter(
                membership=locked_membership,
                product_id=product_id,
                variant_id=variant_id,
            ).order_by("-created_at").first()

            created = link is None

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

    def post(self, request, link_id):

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

            valid_url = (
                parsed_url.scheme == "https"
                and parsed_url.hostname in ALLOWED_REFERRAL_HOSTS
                and parsed_url.port in (None, 443)
                and parsed_url.username is None
                and parsed_url.password is None
                and parsed_url.path == expected_path
                and query.get("product") == [product_id]
                and set(query.keys()) == {"product"}
                and not parsed_url.fragment
            )

        except (TypeError, ValueError):
            valid_url = False

        if not valid_url:
            return Response({
                "success": False,
                "message": "Invalid production referral URL."
            }, status=status.HTTP_400_BAD_REQUEST)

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
            transaction_history.append({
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


# ==========================================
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

        if target_status == "PROCESSING":

            if withdrawal.status in (
                "PENDING",
                "APPROVED",
                "PROCESSING"
            ):

                withdrawal.status = "PROCESSING"
                withdrawal.failure_reason = ""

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

                wallet.pending_withdrawal = max(
                    Decimal("0.00"),
                    wallet.pending_withdrawal - withdrawal.amount,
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

    def post(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        amount_value = request.data.get("amount")
        payment_method = request.data.get("payment_method")

        upi_id = str(
            request.data.get("upi_id") or ""
        ).strip()

        try:
            amount = Decimal(str(amount_value))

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

        except Exception as error:

            logger.exception(
                "WITHDRAWAL RESERVATION ERROR: %r",
                error
            )

            return Response({
                "success": False,
                "message": (
                    "Unable to submit withdrawal request. Please try again."
                )
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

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

        except RazorpayXError as error:

            logger.warning(
                "RAZORPAYX PAYOUT ERROR for withdrawal %s: %s",
                withdrawal.id,
                error,
            )

            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                {
                    "status": "failed",
                    "failure_reason": str(error)
                },
            )

            http_status = (
                status.HTTP_503_SERVICE_UNAVAILABLE
                if isinstance(error, RazorpayXConfigurationError)
                else status.HTTP_502_BAD_GATEWAY
            )

            return Response({
                "success": False,
                "message": str(error),
                "withdrawal": _serialize_withdrawal(withdrawal),
                "total_earnings": str(locked_wallet.total_earnings),
                "available_balance": str(locked_wallet.available_balance),
                "pending_withdrawal": str(locked_wallet.pending_withdrawal),
                "withdrawn_balance": str(locked_wallet.withdrawn_balance),
            }, status=http_status)

        except Exception as error:

            logger.exception(
                "UNEXPECTED RAZORPAYX PAYOUT ERROR for withdrawal %s: %r",
                withdrawal.id,
                error,
            )

            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                {
                    "status": "failed",
                    "failure_reason": (
                        "Unexpected error while initiating payout."
                    ),
                },
            )

            return Response({
                "success": False,
                "message": (
                    "Unable to initiate RazorpayX payout. Please try again."
                ),
                "withdrawal": _serialize_withdrawal(withdrawal),
                "total_earnings": str(locked_wallet.total_earnings),
                "available_balance": str(locked_wallet.available_balance),
                "pending_withdrawal": str(locked_wallet.pending_withdrawal),
                "withdrawn_balance": str(locked_wallet.withdrawn_balance),
            }, status=status.HTTP_502_BAD_GATEWAY)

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
            )

        else:

            response_message = (
                "Withdrawal initiated with RazorpayX and is processing."
            )

        return Response({
            "success": withdrawal.status != "FAILED",
            "message": response_message,
            "withdrawal": _serialize_withdrawal(withdrawal),
            "total_earnings": str(locked_wallet.total_earnings),
            "available_balance": str(locked_wallet.available_balance),
            "pending_withdrawal": str(locked_wallet.pending_withdrawal),
            "withdrawn_balance": str(locked_wallet.withdrawn_balance),
        }, status=status.HTTP_201_CREATED)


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
                "success": True,
                "ignored": True
            })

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
