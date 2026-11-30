
import razorpay

from django.conf import settings
from django.utils import timezone
from django.shortcuts import get_object_or_404

from rest_framework.views import APIView
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework import status

from applicants.models import Applicant
from .models import Payment


# FIXED REGISTRATION AMOUNT
REGISTRATION_AMOUNT = 599
REGISTRATION_CURRENCY = "INR"


def get_razorpay_client():

    key_id = getattr(settings, "RAZORPAY_KEY_ID", None)
    key_secret = getattr(settings, "RAZORPAY_KEY_SECRET", None)

    if not key_id or not key_secret:
        raise ValueError("Razorpay credentials are not configured.")

    return razorpay.Client(
        auth=(key_id, key_secret)
    )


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

        # Create local payment record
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

            # Create Razorpay order
            razorpay_order = client.order.create(
                data=order_data
            )

            # Save Razorpay order ID
            payment.gateway_transaction_reference = razorpay_order["id"]
            payment.status = "PENDING"

            payment.save(
                update_fields=[
                    "gateway_transaction_reference",
                    "status",
                    "updated_at"
                ]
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

            # Print the actual error in Django terminal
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

            return Response(
                {
                    "error": "Unable to create Razorpay order.",
                    "details": str(e)
                },
                status=status.HTTP_502_BAD_GATEWAY
            )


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

        # Handle repeated verification requests
        if (
            payment.status == "SUCCESSFUL"
            and payment.gateway_transaction_reference == razorpay_payment_id
        ):

            return Response({
                "message": "Payment already verified successfully.",
                "verified": True,
                "payment_status": payment.status
            })

        # Verify Razorpay order ID
        if payment.gateway_transaction_reference != razorpay_order_id:

            return Response(
                {"error": "Razorpay order does not match this payment."},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:

            client = get_razorpay_client()

            # Verify Razorpay signature
            client.utility.verify_payment_signature({
                "razorpay_order_id": razorpay_order_id,
                "razorpay_payment_id": razorpay_payment_id,
                "razorpay_signature": razorpay_signature
            })

            # Fetch payment details from Razorpay
            razorpay_payment = client.payment.fetch(
                razorpay_payment_id
            )

            if razorpay_payment.get("order_id") != razorpay_order_id:

                return Response(
                    {"error": "Payment does not belong to this Razorpay order."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Verify amount and currency
            if (
                razorpay_payment.get("amount") != REGISTRATION_AMOUNT * 100
                or razorpay_payment.get("currency") != REGISTRATION_CURRENCY
            ):

                return Response(
                    {"error": "Payment amount or currency does not match."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Capture authorized payment
            if razorpay_payment.get("status") == "authorized":

                razorpay_payment = client.payment.capture(
                    razorpay_payment_id,
                    REGISTRATION_AMOUNT * 100,
                    {"currency": REGISTRATION_CURRENCY}
                )

            # Confirm captured status
            if razorpay_payment.get("status") != "captured":

                return Response(
                    {
                        "error": "Payment has not been captured yet.",
                        "payment_status": razorpay_payment.get("status")
                    },
                    status=status.HTTP_400_BAD_REQUEST
                )

            # Update successful payment
            payment.gateway_transaction_reference = razorpay_payment_id
            payment.status = "SUCCESSFUL"
            payment.paid_at = timezone.now()
            payment.failure_details = ""

            payment.save(
                update_fields=[
                    "gateway_transaction_reference",
                    "status",
                    "paid_at",
                    "failure_details",
                    "updated_at"
                ]
            )

            return Response({
                "message": "Payment verified successfully.",
                "verified": True,
                "payment_id": payment.id,
                "razorpay_payment_id": razorpay_payment_id,
                "payment_status": payment.status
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
