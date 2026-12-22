import hmac

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAdminUser, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .ecommerce_sync import ingest_ecommerce_announcement, sync_ecommerce_announcements
from .models import NotificationBroadcast, UserNotification
from .notification_service import (
    deliver_broadcast_notifications,
    reconcile_user_notifications,
    resolve_broadcast_recipients,
)


def _has_valid_sync_key(request):
    expected_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
    supplied_key = (request.headers.get("X-ZayloPe-Affiliate-Key", "") or "").strip()
    return bool(
        expected_key and supplied_key and hmac.compare_digest(supplied_key, expected_key)
    )


def _serialize_notification(item):
    destination = item.action_route or "/dashboard/store"
    if not destination.startswith("/dashboard"):
        destination = f"/dashboard/{destination.lstrip('/')}"
    return {
        "id": item.id,
        "category": item.category or "system",
        "title": item.title,
        "message": item.message,
        "image_url": item.image_url or None,
        "created_at": item.created_at,
        "read_at": item.read_at,
        "is_read": item.is_read,
        "action": {"destination": destination} if destination else None,
    }


def _parse_positive_int(raw_value, default=0):
    try:
        parsed = int(raw_value)
        return parsed if parsed > 0 else default
    except (TypeError, ValueError):
        return default


class NotificationListView(APIView):
    """List the authenticated user's notifications matching the ZayloPe Frontend contract."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        sync_ecommerce_announcements()
        reconcile_user_notifications(
            request.user,
            applicant=getattr(request.auth, "applicant", None),
        )

        queryset = UserNotification.objects.filter(recipient=request.user, is_deleted=False)
        unread_param = str(request.query_params.get("unread", "")).strip().lower()
        if unread_param in {"1", "true", "yes"}:
            queryset = queryset.filter(is_read=False)

        cursor_id = _parse_positive_int(request.query_params.get("cursor"), default=0)
        if cursor_id > 0:
            queryset = queryset.filter(id__lt=cursor_id)

        limit = min(_parse_positive_int(request.query_params.get("limit"), default=20), 100)
        rows = list(queryset.order_by("-id")[: limit + 1])
        has_more = len(rows) > limit
        page_rows = rows[:limit]
        next_cursor = str(page_rows[-1].id) if has_more and page_rows else None

        return Response(
            {
                "items": [_serialize_notification(item) for item in page_rows],
                "next_cursor": next_cursor,
            },
            status=status.HTTP_200_OK,
        )


class NotificationUnreadCountView(APIView):
    """Return unread notification count for the ZayloPe bell badge."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        sync_ecommerce_announcements()
        reconcile_user_notifications(
            request.user,
            applicant=getattr(request.auth, "applicant", None),
        )
        unread_count = UserNotification.objects.filter(
            recipient=request.user,
            is_read=False,
            is_deleted=False,
        ).count()
        return Response({"unread_count": unread_count}, status=status.HTTP_200_OK)


class NotificationMarkReadView(APIView):
    """Mark a single notification belonging to the current user as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request, notification_id):
        notification = UserNotification.objects.filter(
            id=notification_id,
            recipient=request.user,
            is_deleted=False,
        ).first()
        if not notification:
            return Response(
                {"error": "Notification not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save(update_fields=["is_read", "read_at"])

        return Response(
            {"success": True, "id": notification.id, "is_read": True},
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadView(APIView):
    """Mark all unread notifications belonging to the current user as read."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        now = timezone.now()
        updated_count = UserNotification.objects.filter(
            recipient=request.user,
            is_read=False,
            is_deleted=False,
        ).update(is_read=True, read_at=now)
        return Response(
            {"success": True, "updated_count": updated_count},
            status=status.HTTP_200_OK,
        )


class NotificationDeleteView(APIView):
    """Soft-delete a single notification belonging to the current user."""

    permission_classes = [IsAuthenticated]

    def delete(self, request, notification_id):
        notification = UserNotification.objects.filter(
            id=notification_id,
            recipient=request.user,
            is_deleted=False,
        ).first()
        if not notification:
            return Response(
                {"error": "Notification not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        notification.is_deleted = True
        notification.save(update_fields=["is_deleted"])
        return Response(
            {"success": True, "id": notification.id, "deleted": True},
            status=status.HTTP_200_OK,
        )


class NotificationClearAllView(APIView):
    """Soft-delete all notifications belonging to the current user."""

    permission_classes = [IsAuthenticated]

    def _clear(self, request):
        deleted_count = UserNotification.objects.filter(
            recipient=request.user,
            is_deleted=False,
        ).update(is_deleted=True)
        return Response(
            {"success": True, "deleted_count": deleted_count},
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        return self._clear(request)

    def delete(self, request):
        return self._clear(request)


class EcommerceAnnouncementSyncView(APIView):
    """Trigger immediate pull-sync of sent announcements from Ecommerce."""

    permission_classes = [AllowAny]

    def post(self, request):
        is_admin = bool(
            request.user
            and request.user.is_authenticated
            and (request.user.is_staff or request.user.is_superuser)
        )
        if not is_admin and not _has_valid_sync_key(request):
            return Response(
                {"success": False, "error": "Unauthorized access."},
                status=status.HTTP_403_FORBIDDEN,
            )

        result = sync_ecommerce_announcements(force=True)
        return Response({"success": True, **result}, status=status.HTTP_200_OK)


class EcommerceAnnouncementPushView(APIView):
    """Receive an announcement pushed directly when Ecommerce Admin sends it."""

    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        if not _has_valid_sync_key(request):
            return Response(
                {"success": False, "error": "Unauthorized access."},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            result = ingest_ecommerce_announcement(request.data)
        except ValueError as exc:
            return Response(
                {"success": False, "error": str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {"success": True, **result},
            status=status.HTTP_201_CREATED if result["synced"] else status.HTTP_200_OK,
        )


class AdminNotificationSendView(APIView):
    """Admin-only endpoint to broadcast announcements from ZayloPe."""

    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request):
        title = str(request.data.get("title") or "").strip()[:200]
        message = str(request.data.get("message") or "").strip()
        if not title or not message:
            return Response(
                {"success": False, "error": "Title and message are required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        target_audience = str(request.data.get("target_audience") or "ALL").strip().upper()
        if target_audience not in {"ALL", "AFFILIATES", "ACTIVE_MEMBERS", "SELECTED"}:
            return Response(
                {"success": False, "error": "Invalid target_audience."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        recipient_ids = request.data.get("recipient_ids") or None
        recipient_emails = request.data.get("recipient_emails") or None
        if recipient_ids or recipient_emails:
            target_audience = "SELECTED"

        recipients = resolve_broadcast_recipients(
            target_audience=target_audience,
            recipient_ids=recipient_ids,
            recipient_emails=recipient_emails,
        )
        if not recipients:
            return Response(
                {"success": False, "error": "No active recipients found."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            broadcast = NotificationBroadcast.objects.create(
                title=title,
                message=message,
                category=str(request.data.get("category") or "system").strip()[:40],
                action_label=str(request.data.get("action_label") or "").strip()[:80],
                action_route=str(request.data.get("action_route") or "/dashboard/store").strip()[:120],
                image_url=str(request.data.get("image_url") or "").strip()[:500],
                target_audience=target_audience,
                created_by=request.user,
            )
            created = deliver_broadcast_notifications(
                broadcast=broadcast,
                sender=request.user,
                recipients=recipients,
            )

        return Response(
            {
                "success": True,
                "message": "Notification sent successfully.",
                "broadcast_id": broadcast.id,
                "recipients_count": len(created),
            },
            status=status.HTTP_201_CREATED,
        )
