
from django.contrib import admin
from django.utils.html import format_html

from .models import (
    Applicant,
    NotificationBroadcast,
    UserNotification,
    UserSession,
)
from .notification_service import deliver_broadcast_notifications


@admin.register(Applicant)
class ApplicantAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'full_name',
        'mobile_number',
        'email',
        'profile_image',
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

    readonly_fields = (
        'profile_image_preview',
    )

    def profile_image_preview(self, obj):
        if obj and obj.profile_image:
            return format_html(
                '<img src="{}" width="120" height="120" '
                'style="object-fit:cover; border-radius:10px;" />',
                obj.profile_image.url,
            )

        return "No profile image uploaded"

    profile_image_preview.short_description = "Profile Image Preview"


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

    list_filter = ('is_active',)

    readonly_fields = (
        'session_id',
        'access_token_hash',
        'refresh_token_hash',
        'created_at',
    )


@admin.register(NotificationBroadcast)
class NotificationBroadcastAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'title',
        'category',
        'target_audience',
        'external_source',
        'created_by',
        'created_at',
    )

    list_filter = (
        'category',
        'target_audience',
        'external_source',
        'created_at',
    )

    search_fields = ('title', 'message')

    readonly_fields = ('created_by', 'created_at')

    def save_model(self, request, obj, form, change):
        if not change and obj.created_by_id is None:
            obj.created_by = request.user

        super().save_model(request, obj, form, change)

        if not change:
            deliver_broadcast_notifications(
                obj,
                sender=request.user,
            )


@admin.register(UserNotification)
class UserNotificationAdmin(admin.ModelAdmin):

    list_display = (
        'id',
        'recipient',
        'title',
        'category',
        'is_read',
        'created_at',
    )

    list_filter = (
        'is_read',
        'category',
        'created_at',
    )

    search_fields = (
        'recipient__email',
        'recipient__username',
        'title',
        'message',
    )

    readonly_fields = ('created_at',)
