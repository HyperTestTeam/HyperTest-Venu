
import razorpay

from django.conf import settings
from django.utils import timezone
from django.shortcuts import get_object_or_404
from django.db import transaction
from django.db.models import F

from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status

from applicants.models import Applicant
from .models import Payment

from registrations.models import (
    Registration,
    Membership,
    CouponCoinWallet,
    CouponCoinTransaction,
)


# ==========================================
# REGISTRATION PAYMENT SETTINGS
# ==========================================

REGISTRATION_AMOUNT = 599
REGISTRATION_CURRENCY = "INR"
INITIAL_COUPON_COINS = 2000
AFFILIATE_ROLE = "ZP-Affiliate"


# ==========================================
# RAZORPAY CLIENT
# ==========================================

def get_razorpay_client():

    key_id = getattr(settings, "RAZORPAY_KEY_ID", None)
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", None)

    if not key_id or not key_secret:
        raise ValueError("Razorpay credentials are not configured.")

    return razorpay.Client(
        auth=(key_id, key_secret)
    )


# ==========================================
# CREATE PAYMENT
# ==========================================

class PaymentCreateView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        applicant_id = request.data.get("applicant_id")
        payment_method = request.data.get("payment_method")

        if not applicant_id:
            return Response(
                {"error": "Applicant ID is required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        allowed_methods = [
            "UPI",
            "CREDIT_CARD",
            "DEBIT_CARD"
        ]

        if payment_method not in allowed_methods:
            return Response(
                {"error": "Please select a valid payment method."},
                status=status.HTTP_400_BAD_REQUEST
            )

        applicant = get_object_or_404(
            Applicant,
            id=applicant_id
        )

        payment = Payment.objects.create(
            applicant=applicant,
            amount=REGISTRATION_AMOUNT,
            currency=REGISTRATION_CURRENCY,
            status="INITIATED"
        )

        try:

            client = get_razorpay_client()

            order_data = {
                "amount": REGISTRATION_AMOUNT * 100,
                "currency": REGISTRATION_CURRENCY,
                "receipt": str(payment.internal_transaction_reference),
                "notes": {
                    "applicant_id": str(applicant.id),
                    "payment_id": str(payment.id),
                    "payment_method": payment_method
                }
            }

            razorpay_order = client.order.create(
                data=order_data
            )

            payment.gateway_transaction_reference = razorpay_order["id"]
            payment.status = "PENDING"

            payment.save(
                update_fields=[
                    "gateway_transaction_reference",
                    "status",
                    "updated_at"
                ]
            )

            Registration.objects.update_or_create(
                applicant=applicant,
                defaults={
                    "status": "PAYMENT_PENDING"
                }
            )

            return Response(
                {
                    "message": "Razorpay order created successfully.",
                    "payment_id": payment.id,
                    "razorpay_key_id": settings.RAZORPAY_KEY_ID,
                    "razorpay_order_id": razorpay_order["id"],
                    "amount": REGISTRATION_AMOUNT * 100,
                    "currency": REGISTRATION_CURRENCY,
                    "applicant_name": applicant.full_name,
                    "applicant_email": applicant.email,
                    "applicant_mobile": applicant.mobile_number
                },
                status=status.HTTP_201_CREATED
            )

        except Exception as e:

            print("RAZORPAY ORDER ERROR:", repr(e))

            payment.status = "FAILED"
            payment.failure_details = str(e)

            payment.save(
                update_fields=[
                    "status",
                    "failure_details",
                    "updated_at"
                ]
            )

            Registration.objects.filter(
                applicant=applicant
            ).exclude(
                status="REGISTERED"
            ).update(
                status="PAYMENT_FAILED"
            )

            return Response(
                {
                    "error": "Unable to create Razorpay order.",
                    "details": str(e)
                },
                status=status.HTTP_502_BAD_GATEWAY
            )


# ==========================================
# VERIFY PAYMENT AND ACTIVATE MEMBERSHIP
# ==========================================

class PaymentVerifyView(APIView):

    permission_classes = [AllowAny]

    def post(self, request):

        payment_record_id = request.data.get("payment_id")
        razorpay_order_id = request.data.get("razorpay_order_id")
        razorpay_payment_id = request.data.get("razorpay_payment_id")
        razorpay_signature = request.data.get("razorpay_signature")

        if not all([
            payment_record_id,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        ]):

            return Response(
                {"error": "Payment verification details are required."},
                status=status.HTTP_400_BAD_REQUEST
            )

        payment = get_object_or_404(
            Payment,
            id=payment_record_id
        )

        # ==========================================
        # CHECK ALREADY VERIFIED PAYMENT
        # ==========================================

        if payment.status == "SUCCESSFUL":

            if payment.gateway_transaction_reference == razorpay_payment_id:

                membership = Membership.objects.filter(
                    applicant=payment.applicant
                ).first()

                if membership and membership.status == "ACTIVE":

                    # Assign role for an already completed registration.
                    if payment.applicant.role != AFFILIATE_ROLE:
                        payment.applicant.role = AFFILIATE_ROLE
                        payment.applicant.save(
                            update_fields=["role"]
                        )

                    if not membership.membership_id:
                        membership.save()
                        membership.refresh_from_db()

                wallet = CouponCoinWallet.objects.filter(
                    applicant=payment.applicant
                ).first()

                return Response({
                    "message": "Payment already verified successfully.",
                    "verified": True,
                    "payment_status": payment.status,
                    "role": payment.applicant.role,
                    "membership_status": (
                        membership.status if membership else ""
                    ),
                    "membership_id": (
                        membership.membership_id if membership else ""
                    ),
                    "coupon_coins": wallet.balance if wallet else 0
                })

        # ==========================================
        # VERIFY ORDER ID
        # ==========================================

        if payment.gateway_transaction_reference != razorpay_order_id:

            return Response(
                {"error": "Razorpay order does not match this payment."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            client = get_razorpay_client()

            # Verify Razorpay signature.
            client.utility.verify_payment_signature({
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": razorpay_payment_id,
                "razorpay_signature": razorpay_signature
            })

            # Fetch payment details from Razorpay.
            razorpay_payment = client.payment.fetch(
                razorpay_payment_id
            )

            if razorpay_payment.get("order_id") != razorpay_order_id:

                return Response(
                    {
                        "error": "Payment does not belong to this Razorpay order."
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Verify amount and currency.
            if (
                razorpay_payment.get("amount") != REGISTRATION_AMOUNT * 100
                or razorpay_payment.get("currency") != REGISTRATION_CURRENCY
            ):

                return Response(
                    {
                        "error": "Payment amount or currency does not match."
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Capture authorized payment.
            if razorpay_payment.get("status") == "authorized":

                razorpay_payment = client.payment.capture(
                    razorpay_payment_id,
                    REGISTRATION_AMOUNT * 100,
                    {"currency": REGISTRATION_CURRENCY}
                )

            # Confirm captured status.
            if razorpay_payment.get("status") != "captured":

                return Response(
                    {
                        "error": "Payment has not been captured yet.",
                        "payment_status": razorpay_payment.get("status")
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # ==========================================
            # ATOMIC PAYMENT, MEMBERSHIP AND COIN CREDIT
            # ==========================================

            with transaction.atomic():

                locked_payment = Payment.objects.select_for_update().get(
                    id=payment.id
                )

                # Check again after obtaining database lock.
                if locked_payment.status == "SUCCESSFUL":

                    membership = Membership.objects.filter(
                        applicant=locked_payment.applicant
                    ).first()

                    if membership and membership.status == "ACTIVE":

                        applicant = Applicant.objects.select_for_update().get(
                            id=locked_payment.applicant_id
                        )

                        if applicant.role != AFFILIATE_ROLE:
                            applicant.role = AFFILIATE_ROLE
                            applicant.save(update_fields=["role"])

                        if not membership.membership_id:
                            membership.save()
                            membership.refresh_from_db()

                    else:
                        applicant = locked_payment.applicant

                    wallet = CouponCoinWallet.objects.filter(
                        applicant=locked_payment.applicant
                    ).first()

                    return Response({
                        "message": "Payment already verified successfully.",
                        "verified": True,
                        "payment_status": locked_payment.status,
                        "role": applicant.role,
                        "membership_status": (
                            membership.status if membership else ""
                        ),
                        "membership_id": (
                            membership.membership_id if membership else ""
                        ),
                        "coupon_coins": wallet.balance if wallet else 0
                    })

                # ==========================================
                # UPDATE PAYMENT
                # ==========================================

                locked_payment.gateway_transaction_reference = razorpay_payment_id
                locked_payment.status = "SUCCESSFUL"
                locked_payment.paid_at = timezone.now()
                locked_payment.failure_details = ""

                locked_payment.save(
                    update_fields=[
                        "gateway_transaction_reference",
                        "status",
                        "paid_at",
                        "failure_details",
                        "updated_at"
                    ]
                )

                # ==========================================
                # CREATE OR UPDATE REGISTRATION
                # ==========================================

                registration, _ = Registration.objects.get_or_create(
                    applicant=locked_payment.applicant
                )

                registration.status = "REGISTERED"
                registration.save()

                # ==========================================
                # CREATE OR ACTIVATE MEMBERSHIP
                # ==========================================

                membership, membership_created = Membership.objects.get_or_create(
                    applicant=locked_payment.applicant,
                    defaults={
                        "payment": locked_payment,
                        "status": "ACTIVE"
                    }
                )

                if not membership_created:

                    membership.payment = locked_payment
                    membership.status = "ACTIVE"
                    membership.save()

                # Ensure every active membership has an ID.
                if membership.status == "ACTIVE" and not membership.membership_id:

                    membership.save()

                # Refresh membership after ID generation.
                membership.refresh_from_db()

                # ==========================================
                # ASSIGN AFFILIATE ROLE
                # ==========================================

                applicant = Applicant.objects.select_for_update().get(
                    id=locked_payment.applicant_id
                )

                if membership.status == "ACTIVE":

                    applicant.role = AFFILIATE_ROLE

                    applicant.save(
                        update_fields=["role"]
                    )

                # ==========================================
                # CREATE OR RETRIEVE COUPON COIN WALLET
                # ==========================================

                wallet, _ = CouponCoinWallet.objects.get_or_create(
                    applicant=locked_payment.applicant
                )

                # ==========================================
                # CREDIT INITIAL COUPON COINS ONLY ONCE
                # ==========================================

                existing_credit = CouponCoinTransaction.objects.filter(
                    wallet=wallet,
                    transaction_type="CREDIT"
                ).exists()

                if not existing_credit:

                    wallet.balance = F("balance") + INITIAL_COUPON_COINS

                    wallet.save(
                        update_fields=["balance", "updated_at"]
                    )

                    wallet.refresh_from_db()

                    CouponCoinTransaction.objects.create(
                        wallet=wallet,
                        transaction_type="CREDIT",
                        amount=INITIAL_COUPON_COINS,
                        balance_after=wallet.balance,
                        payment=locked_payment,
                        description="Initial membership Coupon Coins"
                    )

                else:

                    wallet.refresh_from_db()

            # ==========================================
            # SUCCESS RESPONSE
            # ==========================================

            return Response({

                "message": (
                    "Payment verified and membership activated successfully."
                ),

                "verified": True,

                "payment_id": locked_payment.id,

                "razorpay_payment_id": razorpay_payment_id,

                "payment_status": locked_payment.status,

                "role": applicant.role,

                "membership_status": membership.status,

                "membership_id": membership.membership_id,

                "coupon_coins_credited": (
                    INITIAL_COUPON_COINS if not existing_credit else 0
                ),

                "coupon_coin_balance": wallet.balance,

                "registration_id": registration.registration_id

            })

        except Exception as e:

            print("RAZORPAY VERIFICATION ERROR:", repr(e))

            return Response(
                {
                    "error": "Payment verification failed.",
                    "details": str(e),
                    "verified": False
                },
                status=status.HTTP_400_BAD_REQUEST
            )
