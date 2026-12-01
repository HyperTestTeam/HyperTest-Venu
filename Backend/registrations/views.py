
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from applicants.models import Applicant
from .models import CouponCoinWallet, CouponCoinTransaction


class CouponCoinWalletView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            applicant = Applicant.objects.get(
                email=request.user.email
            )

            wallet, created = CouponCoinWallet.objects.get_or_create(
                applicant=applicant
            )

            transactions = CouponCoinTransaction.objects.filter(
                wallet=wallet
            ).order_by('-created_at')

            transaction_history = []

            for transaction in transactions:
                transaction_history.append({
                    "id": transaction.id,
                    "type": transaction.transaction_type,
                    "amount": transaction.amount,
                    "balance_after": transaction.balance_after,
                    "description": transaction.description,
                    "created_at": transaction.created_at,
                })

            return Response({
                "success": True,
                "balance": wallet.balance,
                "transactions": transaction_history,
            })

        except Applicant.DoesNotExist:
            return Response({
                "success": False,
                "message": "Applicant account not found."
            }, status=404)
