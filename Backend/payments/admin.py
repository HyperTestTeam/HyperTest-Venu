from django.contrib import admin
from .models import Payment


@admin.register(Payment)
class PaymentAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'applicant',
        'amount',
        'currency',
        'status',
        'created_at',
    )

    list_filter = ('status', 'currency')
    search_fields = (
        'applicant__full_name',
        'gateway_transaction_reference',
    )