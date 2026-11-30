<<<<<<< HEAD
from unittest.mock import MagicMock, patch

from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from applicants.models import Applicant
from .models import Payment


@override_settings(RAZORPAY_KEY_ID="rzp_test_key", RAZORPAY_KEY_SECRET="rzp_test_secret")
class RazorpayPaymentFlowTests(APITestCase):
    def setUp(self):
        self.applicant = Applicant.objects.create(
            full_name="Payment User",
            mobile_number="9876543210",
            email="payer@gmail.com",
            email_verified=True,
        )
        self.create_url = reverse("payment-create")
        self.verify_url = reverse("payment-verify")

    @patch("payments.views.get_razorpay_client")
    def test_create_and_verify_razorpay_payment(self, mock_get_client):
        mock_client = MagicMock()
        mock_client.order.create.return_value = {"id": "order_test_123"}
        mock_client.payment.fetch.return_value = {
            "order_id": "order_test_123",
            "amount": 59900,
            "currency": "INR",
            "status": "captured",
        }
        mock_get_client.return_value = mock_client

        create_res = self.client.post(
            self.create_url,
            {"applicant_id": self.applicant.id, "payment_method": "UPI"},
            format="json",
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        payment_id = create_res.data["payment_id"]
        self.assertEqual(create_res.data["razorpay_order_id"], "order_test_123")

        verify_res = self.client.post(
            self.verify_url,
            {
                "payment_id": payment_id,
                "razorpay_order_id": "order_test_123",
                "razorpay_payment_id": "pay_test_123",
                "razorpay_signature": "sig_test_123",
            },
            format="json",
        )
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertTrue(verify_res.data["verified"])
        payment = Payment.objects.get(id=payment_id)
        self.assertEqual(payment.status, "SUCCESSFUL")
=======
from django.test import TestCase

# Create your tests here.
>>>>>>> ed5288ef922ae7f1beda695f4b3a1361b535ca04
