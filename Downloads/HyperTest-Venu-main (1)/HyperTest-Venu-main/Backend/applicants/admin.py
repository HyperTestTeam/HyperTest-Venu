from django.contrib import admin
from .models import Applicant, UserSession


@admin.register(Applicant)


@admin.register(Applicant)
class ApplicantAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'full_name',
        'mobile_number',
        'email',
        'mobile_verified',
        'email_verified',
        'created_at',
    )

    search_fields = (
        'full_name',
        'mobile_number',
        'email',
    )

    list_filter = (
        'mobile_verified',
        'email_verified',
    )


@admin.register(UserSession)
class UserSessionAdmin(admin.ModelAdmin):

    list_display = (
        'session_id',
        'user',
        'is_active',
        'expires_at',
        'refresh_expires_at',
        'last_activity_at',
        'revoked_at',
        'created_at',
    )

    search_fields = (
        'user__email',
        'user__username',
        'session_id',
    )

    list_filter = (
        'is_active',
    )

    readonly_fields = (
        'session_id',
        'access_token_hash',
        'refresh_token_hash',
        'created_at',
    )