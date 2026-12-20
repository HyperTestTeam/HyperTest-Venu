from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
import hmac
import json
import logging
import re
import secrets
import string
from urllib.parse import parse_qs, urlparse

from django.conf import settings
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Sum
from django.utils import timezone

from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from applicants.models import Applicant, ApplicantBankDetails, UserNotification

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

REFERRAL_UNIQUE_ID_PATTERN = re.compile(r"^[A-Za-z0-9]{12}$")


def get_logged_in_applicant(request):
    """Return the Applicant matching the authenticated user's email, or None."""
    email = (getattr(request.user, "email", "") or "").strip()
    if not email:
        return None
    return Applicant.objects.filter(email__iexact=email).first()


def _is_valid_production_affiliate_url(affiliate_url, membership_id, unique_id, product_id):
    """Validate that an affiliate referral URL uses HTTPS, an approved host, and exact path/query."""
    if not isinstance(affiliate_url, str) or not affiliate_url.strip():
        return False

    try:
        parsed_url = urlparse(affiliate_url.strip())
        query = parse_qs(parsed_url.query, keep_blank_values=True)
    except (TypeError, ValueError):
        return False

    if parsed_url.scheme != "https":
        return False

    allowed_hosts = set(ALLOWED_REFERRAL_HOSTS)
    for origin in getattr(settings, "CSRF_TRUSTED_ORIGINS", []) or []:
        host = urlparse(origin).hostname
        if host:
            allowed_hosts.add(host.lower())

    hostname = (parsed_url.hostname or "").lower()
    if hostname not in allowed_hosts:
        return False

    if parsed_url.username or parsed_url.password or parsed_url.fragment:
        return False

    expected_path = f"/r/{membership_id}/{unique_id}"
    if parsed_url.path != expected_path:
        return False

    if "demo" in query:
        return False

    if list(query.keys()) != ["product"]:
        return False

    return query.get("product") == [product_id]


def _serialize_affiliate_link(
    link,
    membership_id,
    order_count=0,
    commission_earned=Decimal("0.00"),
):
    return {
        "id": link.id,
        "membership_id": membership_id,
        "product_id": link.product_id,
        "variant_id": link.variant_id,
        "unique_id": link.unique_id,
        "affiliate_url": link.affiliate_url,
        "click_count": int(getattr(link, "click_count", 0) or 0),
        "order_count": int(order_count or 0),
        "commission_earned": f"{Decimal(str(commission_earned or 0)):.2f}",
        "created_at": link.created_at,
        "updated_at": link.updated_at,
    }


# ==========================================
# AFFILIATE LINK SAVE AND HISTORY API
# ==========================================

class AffiliateLinkView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE",
        ).first()
        if not membership or not membership.membership_id:
            return Response(
                {"success": False, "message": "Active membership not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        links = list(
            AffiliateLink.objects.filter(membership=membership).order_by("-created_at")
        )
        per_link_rows = (
            AffiliateCommissionTransaction.objects.filter(
                applicant=applicant,
                affiliate_link__isnull=False,
            )
            .values("affiliate_link_id")
            .annotate(
                order_count=Count("id"),
                commission_total=Sum("amount"),
            )
        )
        per_link_stats = {
            row["affiliate_link_id"]: (
                int(row["order_count"] or 0),
                row["commission_total"] or Decimal("0.00"),
            )
            for row in per_link_rows
        }
        overall_stats = AffiliateCommissionTransaction.objects.filter(
            applicant=applicant
        ).aggregate(
            total_orders=Count("id"),
            total_commission=Sum("amount"),
        )
        total_clicks = sum(int(getattr(item, "click_count", 0) or 0) for item in links)
        total_orders = int(overall_stats.get("total_orders") or 0)
        total_commission = overall_stats.get("total_commission") or Decimal("0.00")

        serialized_links = []
        for item in links:
            order_count, commission_earned = per_link_stats.get(
                item.id, (0, Decimal("0.00"))
            )
            serialized_links.append(
                _serialize_affiliate_link(
                    item,
                    membership.membership_id,
                    order_count=order_count,
                    commission_earned=commission_earned,
                )
            )

        return Response(
            {
                "success": True,
                "links": serialized_links,
                "summary": {
                    "total_clicks": total_clicks,
                    "total_orders": total_orders,
                    "total_commission": f"{Decimal(str(total_commission)):.2f}",
                },
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE",
        ).first()
        if not membership:
            return Response(
                {"success": False, "message": "Active membership not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not membership.membership_id:
            membership.save()
            membership.refresh_from_db()

        product_id = str(
            request.data.get("productId") or request.data.get("product_id") or ""
        ).strip()
        variant_id = str(
            request.data.get("variantId") or request.data.get("variant_id") or ""
        ).strip()
        unique_id = str(
            request.data.get("uniqueId") or request.data.get("unique_id") or ""
        ).strip()
        affiliate_url = str(
            request.data.get("affiliateUrl") or request.data.get("affiliate_url") or ""
        ).strip()

        if not product_id or len(product_id) > 150:
            return Response(
                {"success": False, "message": "A valid product ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if len(variant_id) > 150:
            return Response(
                {"success": False, "message": "Variant ID is too long."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not REFERRAL_UNIQUE_ID_PATTERN.match(unique_id):
            return Response(
                {"success": False, "message": "Invalid referral unique ID."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not _is_valid_production_affiliate_url(
            affiliate_url,
            membership.membership_id,
            unique_id,
            product_id,
        ):
            return Response(
                {
                    "success": False,
                    "message": "Invalid production affiliate URL. Demo URLs are not accepted.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            locked_membership = Membership.objects.select_for_update().get(pk=membership.pk)

            link = (
                AffiliateLink.objects.filter(
                    membership=locked_membership,
                    product_id=product_id,
                    variant_id=variant_id,
                )
                .order_by("-created_at")
                .first()
            )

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
                link.save(
                    update_fields=[
                        "unique_id",
                        "affiliate_url",
                        "updated_at",
                    ]
                )

        return Response(
            {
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
                },
            },
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


# ==========================================
# AFFILIATE LINK ACTION TRACKING API
# ==========================================

class AffiliateLinkActionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, link_id):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        action_type = str(request.data.get("actionType") or "").strip().upper()
        allowed_actions = {"COPY", "WHATSAPP", "SHARE"}

        if action_type not in allowed_actions:
            return Response(
                {
                    "success": False,
                    "message": "Invalid action. Use COPY, WHATSAPP or SHARE.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        membership = Membership.objects.filter(
            applicant=applicant,
            status="ACTIVE",
        ).first()
        if not membership:
            return Response(
                {"success": False, "message": "Active membership not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        link = AffiliateLink.objects.filter(
            pk=link_id,
            membership=membership,
        ).first()
        if not link:
            return Response(
                {"success": False, "message": "Affiliate link not found for this member."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            parsed_url = urlparse(link.affiliate_url)
            query = parse_qs(parsed_url.query, keep_blank_values=True)
        except (TypeError, ValueError):
            return Response(
                {"success": False, "message": "Invalid affiliate URL."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if "demo" in query:
            return Response(
                {
                    "success": False,
                    "message": "Demo links cannot be tracked as production actions.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        action = AffiliateLinkAction.objects.create(
            affiliate_link=link,
            action_type=action_type,
        )

        return Response(
            {
                "success": True,
                "message": "Sharing action recorded successfully.",
                "action": {
                    "id": action.id,
                    "membership_id": membership.membership_id,
                    "product_id": link.product_id,
                    "action_type": action.action_type,
                    "created_at": action.created_at,
                },
            },
            status=status.HTTP_201_CREATED,
        )


# ==========================================
# PUBLIC AFFILIATE REFERRAL LOOKUP API
# ==========================================

class PublicAffiliateReferralView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, membership_id, unique_id):
        product_ids = request.query_params.getlist("product")
        if len(product_ids) != 1 or not product_ids[0].strip():
            return Response(
                {"success": False, "message": "A valid product ID is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        product_id = product_ids[0].strip()

        membership = Membership.objects.filter(
            membership_id=membership_id,
            status="ACTIVE",
        ).first()
        if not membership:
            return Response(
                {"success": False, "message": "Invalid or inactive membership."},
                status=status.HTTP_404_NOT_FOUND,
            )

        affiliate_link = AffiliateLink.objects.filter(
            membership=membership,
            unique_id=unique_id,
            product_id=product_id,
        ).first()
        if not affiliate_link:
            return Response(
                {"success": False, "message": "Invalid affiliate referral link."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not _is_valid_production_affiliate_url(
            affiliate_link.affiliate_url,
            membership.membership_id,
            unique_id,
            product_id,
        ):
            return Response(
                {"success": False, "message": "Invalid affiliate referral link."},
                status=status.HTTP_404_NOT_FOUND,
            )

        AffiliateLink.objects.filter(pk=affiliate_link.pk).update(
            click_count=F("click_count") + 1
        )
        AffiliateLinkAction.objects.create(
            affiliate_link=affiliate_link,
            action_type="CLICK",
        )
        affiliate_link.refresh_from_db(fields=["click_count"])

        return Response(
            {
                "success": True,
                "membership_id": membership.membership_id,
                "product_id": affiliate_link.product_id,
                "unique_id": affiliate_link.unique_id,
                "click_count": int(affiliate_link.click_count or 0),
            },
            status=status.HTTP_200_OK,
        )


# ==========================================
# COUPON COIN WALLET API
# ==========================================

class CouponCoinWalletView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        wallet, _ = CouponCoinWallet.objects.get_or_create(applicant=applicant)
        transactions = CouponCoinTransaction.objects.filter(wallet=wallet).order_by("-created_at")

        transaction_history = [
            {
                "id": item.id,
                "type": item.transaction_type,
                "amount": item.amount,
                "balance_after": item.balance_after,
                "description": item.description,
                "created_at": item.created_at,
            }
            for item in transactions
        ]

        return Response(
            {
                "success": True,
                "balance": wallet.balance,
                "transactions": transaction_history,
            }
        )


# ==========================================
# GENERATED COUPON API
# ==========================================

class GeneratedCouponView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        coupons = GeneratedCoupon.objects.filter(applicant=applicant).order_by("-created_at")
        coupon_history = [
            {
                "id": coupon.id,
                "coupon_code": coupon.coupon_code,
                "status": coupon.status,
                "is_used": coupon.is_used,
                "used_at": coupon.used_at,
                "used_order_number": coupon.used_order_number,
                "coins_deducted": coupon.coins_deducted,
                "created_at": coupon.created_at,
            }
            for coupon in coupons
        ]

        return Response(
            {"success": True, "coupons": coupon_history},
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        characters = string.ascii_uppercase + string.digits
        for _ in range(10):
            random_code = "".join(secrets.choice(characters) for _ in range(10))
            coupon_code = f"ZP-{random_code}"

            try:
                with transaction.atomic():
                    coupon = GeneratedCoupon.objects.create(
                        applicant=applicant,
                        coupon_code=coupon_code,
                    )
                return Response(
                    {
                        "success": True,
                        "message": "Coupon generated successfully.",
                        "coupon": {
                            "id": coupon.id,
                            "coupon_code": coupon.coupon_code,
                            "status": coupon.status,
                            "is_used": coupon.is_used,
                            "used_at": coupon.used_at,
                            "used_order_number": coupon.used_order_number,
                            "coins_deducted": coupon.coins_deducted,
                            "created_at": coupon.created_at,
                        },
                    },
                    status=status.HTTP_201_CREATED,
                )
            except IntegrityError:
                continue

        return Response(
            {
                "success": False,
                "message": "Unable to generate a unique coupon. Please try again.",
            },
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )


def _compute_coupon_coins_to_deduct(data):
    raw_coins = data.get("coins_to_deduct")
    if raw_coins not in (None, ""):
        try:
            parsed = int(Decimal(str(raw_coins)))
            if parsed >= 0:
                return parsed
        except (InvalidOperation, TypeError, ValueError):
            pass

    raw_discount = data.get("discount_amount")
    if raw_discount not in (None, ""):
        try:
            discount_dec = Decimal(str(raw_discount))
            if discount_dec > Decimal("0"):
                return max(
                    1,
                    int(discount_dec.quantize(Decimal("1"), rounding=ROUND_HALF_UP)),
                )
        except (InvalidOperation, TypeError, ValueError):
            pass

    raw_subtotal = data.get("subtotal")
    if raw_subtotal not in (None, ""):
        try:
            subtotal_dec = Decimal(str(raw_subtotal))
            if subtotal_dec > Decimal("0"):
                pct_discount = (subtotal_dec * Decimal("0.15")).quantize(
                    Decimal("1"), rounding=ROUND_HALF_UP
                )
                return max(1, int(pct_discount))
        except (InvalidOperation, TypeError, ValueError):
            pass

    return 0


class CouponValidateView(APIView):
    """
    POST /api/v1/registrations/coupons/validate/
    Internal sync endpoint called by Ecommerce to check whether a ZayloPe
    coupon is active, unused, and eligible for the 15% discount.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        expected_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
        if not expected_key:
            return Response(
                {
                    "success": False,
                    "valid": False,
                    "message": "AFFILIATE_SYNC_API_KEY is not configured.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if not _has_valid_affiliate_sync_key(request):
            return Response(
                {
                    "success": False,
                    "valid": False,
                    "message": "Unauthorized coupon validation request.",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        data = request.data if isinstance(request.data, dict) else {}
        coupon_code = str(data.get("coupon_code") or data.get("code") or "").strip().upper()
        if not coupon_code:
            return Response(
                {"success": False, "valid": False, "message": "Coupon code is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        coupon = (
            GeneratedCoupon.objects.select_related("applicant")
            .filter(coupon_code__iexact=coupon_code)
            .first()
        )
        if coupon is None:
            return Response(
                {"success": False, "valid": False, "message": "Invalid coupon code."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if coupon.is_used or coupon.status == "EXPIRED":
            return Response(
                {
                    "success": False,
                    "valid": False,
                    "expired": True,
                    "message": "This ZayloPe coupon has expired and cannot be reused.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        wallet = CouponCoinWallet.objects.filter(applicant=coupon.applicant).first()
        available_coins = int(wallet.balance or 0) if wallet else 0
        if available_coins <= 0:
            return Response(
                {
                    "success": False,
                    "valid": False,
                    "message": "No Coupon Coins remaining for this ZayloPe coupon.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "success": True,
                "valid": True,
                "coupon_code": coupon.coupon_code,
                "discount_percent": 15,
                "available_coins": available_coins,
                "status": coupon.status,
            },
            status=status.HTTP_200_OK,
        )


class CouponRedeemView(APIView):
    """
    POST /api/v1/registrations/coupons/redeem/
    Internal sync endpoint called by Ecommerce when a customer completes an order
    using a ZayloPe coupon: deducts Coupon Coins and expires the coupon.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        expected_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
        if not expected_key:
            return Response(
                {
                    "success": False,
                    "message": "AFFILIATE_SYNC_API_KEY is not configured.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if not _has_valid_affiliate_sync_key(request):
            return Response(
                {"success": False, "message": "Unauthorized coupon redeem request."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        data = request.data if isinstance(request.data, dict) else {}
        coupon_code = str(data.get("coupon_code") or data.get("code") or "").strip().upper()
        order_number = str(data.get("order_number") or "").strip()[:80]
        if not coupon_code:
            return Response(
                {"success": False, "message": "coupon_code is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        requested_coins = _compute_coupon_coins_to_deduct(data)

        with transaction.atomic():
            coupon = (
                GeneratedCoupon.objects.select_for_update()
                .select_related("applicant")
                .filter(coupon_code__iexact=coupon_code)
                .first()
            )
            if coupon is None:
                return Response(
                    {"success": False, "message": "Invalid ZayloPe coupon code."},
                    status=status.HTTP_404_NOT_FOUND,
                )

            if order_number and coupon.used_order_number == order_number and coupon.is_used:
                wallet = CouponCoinWallet.objects.filter(applicant=coupon.applicant).first()
                return Response(
                    {
                        "success": True,
                        "redeemed": True,
                        "duplicate": True,
                        "coupon_code": coupon.coupon_code,
                        "status": coupon.status,
                        "is_used": coupon.is_used,
                        "coins_deducted": int(coupon.coins_deducted or 0),
                        "remaining_coins": int(wallet.balance or 0) if wallet else 0,
                    },
                    status=status.HTTP_200_OK,
                )

            if coupon.is_used or coupon.status == "EXPIRED":
                return Response(
                    {
                        "success": False,
                        "expired": True,
                        "message": "This ZayloPe coupon has already expired.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            wallet, _ = CouponCoinWallet.objects.get_or_create(applicant=coupon.applicant)
            locked_wallet = CouponCoinWallet.objects.select_for_update().get(pk=wallet.pk)
            current_balance = int(locked_wallet.balance or 0)
            if current_balance <= 0:
                return Response(
                    {
                        "success": False,
                        "message": "No Coupon Coins remaining for this ZayloPe coupon.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            actual_deduction = min(current_balance, max(1, int(requested_coins or 1)))
            new_balance = current_balance - actual_deduction
            locked_wallet.balance = new_balance
            locked_wallet.save(update_fields=["balance", "updated_at"])

            desc = (
                f"15% discount coupon {coupon.coupon_code} used on order #{order_number}"
                if order_number
                else f"15% discount coupon {coupon.coupon_code} redeemed"
            )
            CouponCoinTransaction.objects.create(
                wallet=locked_wallet,
                transaction_type="DEBIT",
                amount=actual_deduction,
                balance_after=new_balance,
                description=desc[:255],
            )

            coupon.is_used = True
            coupon.status = "EXPIRED"
            coupon.used_at = timezone.now()
            coupon.used_order_number = order_number
            coupon.coins_deducted = actual_deduction
            coupon.save(
                update_fields=[
                    "is_used",
                    "status",
                    "used_at",
                    "used_order_number",
                    "coins_deducted",
                ]
            )

        user_model = get_user_model()
        recipient_user = (
            user_model.objects.filter(email__iexact=coupon.applicant.email)
            .order_by("id")
            .first()
        )
        if recipient_user is not None:
            UserNotification.objects.create(
                recipient=recipient_user,
                title="Coupon Redeemed & Expired",
                message=(
                    f"Coupon {coupon.coupon_code} was used for a 15% discount"
                    + (f" on order #{order_number}" if order_number else "")
                    + f". {actual_deduction} Coupon Coins were deducted (remaining: {new_balance})."
                ),
                category="coupon",
                action_label="View Coins",
                action_route="/dashboard/earnings",
            )

        return Response(
            {
                "success": True,
                "redeemed": True,
                "duplicate": False,
                "coupon_code": coupon.coupon_code,
                "status": coupon.status,
                "is_used": coupon.is_used,
                "coins_deducted": actual_deduction,
                "remaining_coins": new_balance,
            },
            status=status.HTTP_200_OK,
        )


# ==========================================
# AFFILIATE EARNINGS WALLET API
# ==========================================

class AffiliateEarningsWalletView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        wallet, _ = AffiliateEarningsWallet.objects.get_or_create(applicant=applicant)
        return Response(
            {
                "success": True,
                "total_earnings": str(wallet.total_earnings),
                "available_balance": str(wallet.available_balance),
                "pending_withdrawal": str(wallet.pending_withdrawal),
                "withdrawn_balance": str(wallet.withdrawn_balance),
            }
        )


# ==========================================
# WITHDRAWAL PAYOUT STATUS TRANSITION
# ==========================================

def apply_payout_status_to_withdrawal(withdrawal_id, payout_data):
    """Apply a RazorpayX payout payload status transition atomically to a Withdrawal and wallet."""
    raw_status = str((payout_data or {}).get("status") or "").strip().lower()
    target_status = map_razorpayx_status(raw_status)
    payout_id = str((payout_data or {}).get("id") or "").strip()

    with transaction.atomic():
        withdrawal = Withdrawal.objects.select_for_update().get(pk=withdrawal_id)
        wallet = AffiliateEarningsWallet.objects.select_for_update().get(pk=withdrawal.wallet_id)

        if payout_id and not withdrawal.payout_reference:
            withdrawal.payout_reference = payout_id

        if target_status == "PROCESSING":
            if withdrawal.status in ("PENDING", "APPROVED", "PROCESSING"):
                withdrawal.status = "PROCESSING"
                withdrawal.failure_reason = ""
                withdrawal.save(
                    update_fields=[
                        "payout_reference",
                        "status",
                        "failure_reason",
                        "updated_at",
                    ]
                )

        elif target_status == "SUCCESS":
            if withdrawal.status in ("PENDING", "APPROVED", "PROCESSING"):
                wallet.pending_withdrawal = max(
                    Decimal("0.00"),
                    wallet.pending_withdrawal - withdrawal.amount,
                )
                wallet.withdrawn_balance += withdrawal.amount
                wallet.save(
                    update_fields=[
                        "pending_withdrawal",
                        "withdrawn_balance",
                        "updated_at",
                    ]
                )

                withdrawal.status = "SUCCESS"
                withdrawal.failure_reason = ""
                withdrawal.completed_at = withdrawal.completed_at or timezone.now()
                withdrawal.save(
                    update_fields=[
                        "payout_reference",
                        "status",
                        "failure_reason",
                        "completed_at",
                        "updated_at",
                    ]
                )

        elif target_status == "FAILED":
            failure_reason = extract_payout_failure_reason(payout_data)

            if withdrawal.status in ("PENDING", "APPROVED", "PROCESSING"):
                wallet.pending_withdrawal = max(
                    Decimal("0.00"),
                    wallet.pending_withdrawal - withdrawal.amount,
                )
                wallet.available_balance += withdrawal.amount
                wallet.save(
                    update_fields=[
                        "available_balance",
                        "pending_withdrawal",
                        "updated_at",
                    ]
                )

                withdrawal.status = "FAILED"
                withdrawal.failure_reason = failure_reason
                withdrawal.completed_at = withdrawal.completed_at or timezone.now()
                withdrawal.save(
                    update_fields=[
                        "payout_reference",
                        "status",
                        "failure_reason",
                        "completed_at",
                        "updated_at",
                    ]
                )

            elif withdrawal.status == "SUCCESS" and raw_status == "reversed":
                wallet.withdrawn_balance = max(
                    Decimal("0.00"),
                    wallet.withdrawn_balance - withdrawal.amount,
                )
                wallet.available_balance += withdrawal.amount
                wallet.save(
                    update_fields=[
                        "available_balance",
                        "withdrawn_balance",
                        "updated_at",
                    ]
                )

                withdrawal.status = "FAILED"
                withdrawal.failure_reason = failure_reason
                withdrawal.completed_at = timezone.now()
                withdrawal.save(
                    update_fields=[
                        "payout_reference",
                        "status",
                        "failure_reason",
                        "completed_at",
                        "updated_at",
                    ]
                )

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
            payout_data = fetch_razorpayx_payout(item.payout_reference, timeout=4)
            apply_payout_status_to_withdrawal(item.id, payout_data)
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
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        wallet, _ = AffiliateEarningsWallet.objects.get_or_create(applicant=applicant)
        if request.query_params.get("sync") != "0":
            _sync_processing_withdrawals(wallet)

        withdrawals = Withdrawal.objects.filter(wallet=wallet).order_by("-created_at")
        return Response(
            {
                "success": True,
                "withdrawals": [_serialize_withdrawal(item) for item in withdrawals],
            }
        )

    def post(self, request):
        applicant = get_logged_in_applicant(request)
        if not applicant:
            return Response(
                {"success": False, "message": "Applicant account not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            amount = Decimal(str(request.data.get("amount")))
        except (InvalidOperation, TypeError, ValueError):
            return Response(
                {"success": False, "message": "Please enter a valid withdrawal amount."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not amount.is_finite() or amount <= Decimal("0.00"):
            return Response(
                {"success": False, "message": "Withdrawal amount must be greater than zero."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if amount.as_tuple().exponent < -2:
            return Response(
                {
                    "success": False,
                    "message": "Withdrawal amount can have at most two decimal places.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        payment_method = str(request.data.get("payment_method") or "").strip().upper()
        upi_id = str(request.data.get("upi_id") or "").strip()

        if payment_method not in ["BANK", "UPI"]:
            return Response(
                {"success": False, "message": "Select Bank Account or UPI."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        bank_details = None
        if payment_method == "BANK":
            bank_details = ApplicantBankDetails.objects.filter(applicant=applicant).first()
            if not bank_details:
                return Response(
                    {
                        "success": False,
                        "message": "Please add your bank details before requesting withdrawal.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if payment_method == "UPI":
            if (
                not upi_id
                or "@" not in upi_id
                or len(upi_id) > 100
                or any(character.isspace() for character in upi_id)
            ):
                return Response(
                    {"success": False, "message": "Please enter a valid UPI ID."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            with transaction.atomic():
                wallet, _ = AffiliateEarningsWallet.objects.get_or_create(applicant=applicant)
                locked_wallet = AffiliateEarningsWallet.objects.select_for_update().get(
                    pk=wallet.pk,
                    applicant=applicant,
                )

                if amount > locked_wallet.available_balance:
                    return Response(
                        {
                            "success": False,
                            "message": "Insufficient available balance.",
                            "available_balance": str(locked_wallet.available_balance),
                        },
                        status=status.HTTP_400_BAD_REQUEST,
                    )

                locked_wallet.available_balance -= amount
                locked_wallet.pending_withdrawal += amount
                locked_wallet.save(
                    update_fields=[
                        "available_balance",
                        "pending_withdrawal",
                        "updated_at",
                    ]
                )

                withdrawal = Withdrawal.objects.create(
                    wallet=locked_wallet,
                    amount=amount,
                    payment_method=payment_method,
                    upi_id=upi_id if payment_method == "UPI" else "",
                    status="PENDING",
                )
        except Exception as error:
            logger.exception("Withdrawal reservation failed for applicant %s: %r", applicant.id, error)
            return Response(
                {"success": False, "message": "Unable to reserve withdrawal balance."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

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
                "RazorpayX payout failed for withdrawal %s (stage=%s code=%s): %s",
                withdrawal.id,
                error.stage,
                error.error_code,
                error,
            )
            if error.stage == "payout" and error.error_code in ("timeout", "network_error"):
                withdrawal.status = "PROCESSING"
                withdrawal.save(update_fields=["status", "updated_at"])
                locked_wallet.refresh_from_db()
                return Response(
                    {
                        "success": True,
                        "message": (
                            "Payout status is pending confirmation from RazorpayX. "
                            "Please check withdrawal history shortly."
                        ),
                        "withdrawal": _serialize_withdrawal(withdrawal),
                        "available_balance": str(locked_wallet.available_balance),
                        "pending_withdrawal": str(locked_wallet.pending_withdrawal),
                    },
                    status=status.HTTP_202_ACCEPTED,
                )

            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                {"status": "failed", "failure_reason": str(error)},
            )
            return Response(
                {
                    "success": False,
                    "message": str(error),
                    "withdrawal": _serialize_withdrawal(withdrawal),
                    "available_balance": str(locked_wallet.available_balance),
                    "pending_withdrawal": str(locked_wallet.pending_withdrawal),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )
        except Exception as error:
            logger.exception("Unexpected error during payout for withdrawal %s: %r", withdrawal.id, error)
            withdrawal, locked_wallet = apply_payout_status_to_withdrawal(
                withdrawal.id,
                {"status": "failed", "failure_reason": "Unable to initiate RazorpayX payout."},
            )
            return Response(
                {
                    "success": False,
                    "message": "Unable to initiate RazorpayX payout. The reserved amount has been returned.",
                    "withdrawal": _serialize_withdrawal(withdrawal),
                    "available_balance": str(locked_wallet.available_balance),
                    "pending_withdrawal": str(locked_wallet.pending_withdrawal),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )

        if withdrawal.status == "SUCCESS":
            response_message = "Withdrawal completed successfully via RazorpayX."
        elif withdrawal.status == "FAILED":
            response_message = (
                withdrawal.failure_reason
                or "Withdrawal failed in RazorpayX. The amount has been returned to your available balance."
            )
        else:
            response_message = "Withdrawal initiated with RazorpayX and is processing."

        return Response(
            {
                "success": withdrawal.status != "FAILED",
                "message": response_message,
                "withdrawal": _serialize_withdrawal(withdrawal),
                "available_balance": str(locked_wallet.available_balance),
                "pending_withdrawal": str(locked_wallet.pending_withdrawal),
            },
            status=status.HTTP_201_CREATED,
        )


# ==========================================
# RAZORPAYX PAYOUT WEBHOOK API
# ==========================================

class RazorpayXWebhookView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        signature = request.headers.get("X-Razorpay-Signature", "")
        if not verify_razorpayx_webhook_signature(request.body, signature):
            return Response(
                {"success": False, "message": "Invalid webhook signature."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            payload = json.loads(request.body.decode("utf-8") or "{}")
        except (json.JSONDecodeError, UnicodeDecodeError):
            return Response(
                {"success": False, "message": "Invalid webhook JSON."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payout_entity = (
            payload.get("payload", {})
            .get("payout", {})
            .get("entity", {})
        )
        if not isinstance(payout_entity, dict) or not payout_entity:
            return Response(
                {"success": False, "message": "Payout ID missing."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        payout_id = str(payout_entity.get("id") or "").strip()
        reference_id = str(payout_entity.get("reference_id") or "").strip()
        withdrawal = None

        if payout_id:
            withdrawal = Withdrawal.objects.filter(payout_reference=payout_id).first()

        if withdrawal is None and reference_id.startswith("withdrawal_"):
            raw_id = reference_id.replace("withdrawal_", "", 1)
            if raw_id.isdigit():
                withdrawal = Withdrawal.objects.filter(pk=int(raw_id)).first()

        if withdrawal is None:
            return Response({"success": True, "matched": False}, status=status.HTTP_200_OK)

        apply_payout_status_to_withdrawal(withdrawal.id, payout_entity)
        return Response({"success": True, "matched": True}, status=status.HTTP_200_OK)


# ==========================================
# AFFILIATE COMMISSION CREDIT API (ECOMMERCE DISPATCH WEBHOOK)
# ==========================================

def _has_valid_affiliate_sync_key(request):
    expected_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
    supplied_key = (request.headers.get("X-ZayloPe-Affiliate-Key", "") or "").strip()
    return bool(
        expected_key
        and supplied_key
        and hmac.compare_digest(supplied_key, expected_key)
    )


class AffiliateCommissionCreditView(APIView):
    """
    POST /api/v1/registrations/affiliate/commissions/credit/
    Idempotently credits an affiliate's ZayloPe earnings wallet when an
    affiliate-referred Ecommerce order is dispatched.
    """

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        expected_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
        if not expected_key:
            return Response(
                {
                    "success": False,
                    "message": "AFFILIATE_SYNC_API_KEY is not configured.",
                },
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        if not _has_valid_affiliate_sync_key(request):
            return Response(
                {
                    "success": False,
                    "message": "Unauthorized affiliate commission request.",
                },
                status=status.HTTP_401_UNAUTHORIZED,
            )

        data = request.data if isinstance(request.data, dict) else {}
        order_number = str(data.get("order_number") or "").strip()[:80]
        if not order_number:
            return Response(
                {"success": False, "message": "order_number is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_amount = data.get("commission_amount")
        if raw_amount in (None, ""):
            raw_amount = data.get("amount")

        try:
            amount = Decimal(str(raw_amount)).quantize(
                Decimal("0.01"), rounding=ROUND_HALF_UP
            )
        except (InvalidOperation, TypeError, ValueError):
            return Response(
                {"success": False, "message": "Invalid commission_amount."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if amount <= Decimal("0.00"):
            return Response(
                {
                    "success": False,
                    "message": "commission_amount must be greater than 0.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        membership_id = str(data.get("membership_id") or "").strip()
        unique_id = str(data.get("unique_id") or data.get("ref") or "").strip()

        affiliate_link = None
        if unique_id:
            link_qs = AffiliateLink.objects.select_related(
                "membership", "membership__applicant"
            ).filter(unique_id__iexact=unique_id)
            if membership_id:
                link_qs = link_qs.filter(membership__membership_id__iexact=membership_id)
            affiliate_link = link_qs.first()
            if affiliate_link is None and membership_id:
                affiliate_link = (
                    AffiliateLink.objects.select_related(
                        "membership", "membership__applicant"
                    )
                    .filter(unique_id__iexact=unique_id)
                    .first()
                )

        membership = None
        if membership_id:
            membership = (
                Membership.objects.select_related("applicant")
                .filter(membership_id__iexact=membership_id)
                .first()
            )
        if membership is None and affiliate_link is not None:
            membership = affiliate_link.membership

        if membership is None or membership.applicant_id is None:
            return Response(
                {"success": False, "message": "Affiliate membership not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            with transaction.atomic():
                existing = (
                    AffiliateCommissionTransaction.objects.select_for_update()
                    .filter(order_number=order_number)
                    .first()
                )
                if existing is not None:
                    wallet = AffiliateEarningsWallet.objects.filter(
                        applicant=existing.applicant
                    ).first()
                    return Response(
                        {
                            "success": True,
                            "credited": False,
                            "duplicate": True,
                            "order_number": order_number,
                            "membership_id": membership.membership_id,
                            "amount": f"{existing.amount:.2f}",
                            "available_balance": (
                                f"{wallet.available_balance:.2f}" if wallet else "0.00"
                            ),
                            "total_earnings": (
                                f"{wallet.total_earnings:.2f}" if wallet else "0.00"
                            ),
                        },
                        status=status.HTTP_200_OK,
                    )

                wallet, _ = AffiliateEarningsWallet.objects.get_or_create(
                    applicant=membership.applicant
                )
                locked_wallet = AffiliateEarningsWallet.objects.select_for_update().get(
                    pk=wallet.pk
                )

                AffiliateCommissionTransaction.objects.create(
                    wallet=locked_wallet,
                    applicant=membership.applicant,
                    affiliate_link=affiliate_link,
                    order_number=order_number,
                    amount=amount,
                )

                locked_wallet.total_earnings = (
                    locked_wallet.total_earnings or Decimal("0.00")
                ) + amount
                locked_wallet.available_balance = (
                    locked_wallet.available_balance or Decimal("0.00")
                ) + amount
                locked_wallet.save(
                    update_fields=[
                        "total_earnings",
                        "available_balance",
                        "updated_at",
                    ]
                )
        except IntegrityError:
            existing = AffiliateCommissionTransaction.objects.filter(
                order_number=order_number
            ).first()
            wallet = (
                AffiliateEarningsWallet.objects.filter(
                    applicant=existing.applicant
                ).first()
                if existing
                else None
            )
            return Response(
                {
                    "success": True,
                    "credited": False,
                    "duplicate": True,
                    "order_number": order_number,
                    "membership_id": membership.membership_id,
                    "amount": f"{existing.amount:.2f}" if existing else f"{amount:.2f}",
                    "available_balance": (
                        f"{wallet.available_balance:.2f}" if wallet else "0.00"
                    ),
                    "total_earnings": (
                        f"{wallet.total_earnings:.2f}" if wallet else "0.00"
                    ),
                },
                status=status.HTTP_200_OK,
            )

        user_model = get_user_model()
        recipient_user = (
            user_model.objects.filter(email__iexact=membership.applicant.email)
            .order_by("id")
            .first()
        )
        if recipient_user is not None:
            UserNotification.objects.create(
                recipient=recipient_user,
                title="Affiliate Commission Credited",
                message=(
                    f"₹{amount:.2f} commission has been credited to your earnings wallet "
                    f"for dispatched order #{order_number}."
                ),
                category="commission",
                action_label="View Wallet",
                action_route="/dashboard/wallet",
            )

        return Response(
            {
                "success": True,
                "credited": True,
                "duplicate": False,
                "order_number": order_number,
                "membership_id": membership.membership_id,
                "amount": f"{amount:.2f}",
                "available_balance": f"{locked_wallet.available_balance:.2f}",
                "total_earnings": f"{locked_wallet.total_earnings:.2f}",
            },
            status=status.HTTP_201_CREATED,
        )
