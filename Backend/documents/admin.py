from django.contrib import admin
from .models import ApplicantDocument


@admin.register(ApplicantDocument)
class ApplicantDocumentAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'applicant',
        'document_type',
        'status',
        'uploaded_at',
    )

    list_filter = ('status',)
    search_fields = ('applicant__full_name', 'document_type')