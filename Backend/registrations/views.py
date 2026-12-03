
from decimal import Decimal, InvalidOperation

from django.db import transaction

from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework import status

from applicants.models import Applicant, ApplicantBankDetails

from .models import (
    CouponCoinWallet,
    CouponCoinTransaction,
    AffiliateEarningsWallet,
    Withdrawal,
)


# ==========================================
# COMMON APPLICANT LOOKUP
# ==========================================

def get_logged_in_applicant(request):
    try:
        return Applicant.objects.get(email=request.user.email)
    except Applicant.DoesNotExist:
        return None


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

        # Every applicant gets their own wallet.
        # Model defaults are ₹0.00.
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
# WITHDRAWAL REQUEST AND HISTORY API
# ==========================================

class WithdrawalView(APIView):
    permission_classes = [IsAuthenticated]

    # --------------------------------------
    # GET: Logged-in user's withdrawal history
    # --------------------------------------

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
        ).order_by('-created_at')

        history = []

        for item in withdrawals:
            history.append({
                "id": item.id,
                "amount": str(item.amount),
                "payment_method": item.payment_method,
                "status": item.status,
                "payout_reference": item.payout_reference,
                "failure_reason": item.failure_reason,
                "created_at": item.created_at,
                "updated_at": item.updated_at,
                "completed_at": item.completed_at,
            })

        return Response({
            "success": True,
            "withdrawals": history,
        })

    # --------------------------------------
    # POST: Create withdrawal request
    # --------------------------------------

    def post(self, request):

        applicant = get_logged_in_applicant(request)

        if not applicant:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=status.HTTP_404_NOT_FOUND)

        amount_value = request.data.get("amount")
        payment_method = request.data.get("payment_method")
        upi_id = str(request.data.get("upi_id") or "").strip()

        # Validate withdrawal amount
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
                "message": "Withdrawal amount can have at most two decimal places."
            }, status=status.HTTP_400_BAD_REQUEST)

        if payment_method not in ["BANK", "UPI"]:
            return Response({
                "success": False,
                "message": "Select Bank Account or UPI."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Validate bank details
        if payment_method == "BANK":

            bank_exists = ApplicantBankDetails.objects.filter(
                applicant=applicant
            ).exists()

            if not bank_exists:
                return Response({
                    "success": False,
                    "message": "Please add your bank details before requesting withdrawal."
                }, status=status.HTTP_400_BAD_REQUEST)

        # Validate UPI ID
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

                # Create or retrieve only this applicant's wallet.
                wallet, created = AffiliateEarningsWallet.objects.get_or_create(
                    applicant=applicant
                )

                # Lock the wallet to prevent simultaneous withdrawals
                # from spending the same available balance.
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

                # Reserve withdrawal amount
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

            return Response({
                "success": True,
                "message": "Withdrawal request submitted successfully.",
                "withdrawal": {
                    "id": withdrawal.id,
                    "amount": str(withdrawal.amount),
                    "payment_method": withdrawal.payment_method,
                    "status": withdrawal.status,
                    "created_at": withdrawal.created_at,
                },
                "total_earnings": str(locked_wallet.total_earnings),
                "available_balance": str(locked_wallet.available_balance),
                "pending_withdrawal": str(
                    locked_wallet.pending_withdrawal
                ),
                "withdrawn_balance": str(
                    locked_wallet.withdrawn_balance
                ),
            }, status=status.HTTP_201_CREATED)

        except Exception as error:

            print("WITHDRAWAL REQUEST ERROR:", repr(error))

            return Response({
                "success": False,
                "message": "Unable to submit withdrawal request. Please try again."
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
