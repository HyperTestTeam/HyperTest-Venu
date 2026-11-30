from django.contrib import admin
from .models import Registration


@admin.register(Registration)
class RegistrationAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'applicant',
        'registration_id',
        'status',
        'registered_at',
    )

    list_filter = ('status',)

    search_fields = (
        'registration_id',
        'applicant__full_name',
    )