import json
import time

from django.db import close_old_connections, transaction
from django.http import StreamingHttpResponse
from rest_framework import status
from rest_framework.permissions import IsAdminUser, IsAuthenticated
from rest_framework.renderers import BaseRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import NotificationBroadcast, UserNotification
from .notification_service import (
    deliver_broadcast_notifications,
    resolve_broadcast_recipients,
)
from .serializers import (
    AdminNotificationSendSerializer,
    UserNotificationSerializer,
)


class ServerSentEventRenderer(BaseRenderer):
    media_type = "text/event-stream"
    format = "event-stream"
    charset = "utf-8"

    def render(self, data, accepted_media_type=None, renderer_context=None):
        return data


def _parse_positive_int(raw_value, default=0):
    try:
        parsed = int(raw_value)
        return parsed if parsed > 0 else default
    except (TypeError, ValueError):
        return default


class NotificationListView(APIView):
    """List the authenticated user's notifications with optional read/since_id filtering."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        filter_type = str(request.query_params.get("filter", "all")).strip().lower()
        if filter_type not in {"all", "read", "unread"}:
            return Response(
                {"success": False, "error": "Invalid notification filter."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        base_queryset = UserNotification.objects.filter(
            recipient=request.user,
        ).select_related("sender")

        unread_count = base_queryset.filter(is_read=False).count()
        latest_id = (
            base_queryset.order_by("-id").values_list("id", flat=True).first() or 0
        )

        since_id = _parse_positive_int(request.query_params.get("since_id"), default=0)
        queryset = base_queryset
        if since_id > 0:
            queryset = queryset.filter(id__gt=since_id)

        if filter_type == "read":
            queryset = queryset.filter(is_read=True)
        elif filter_type == "unread":
            queryset = queryset.filter(is_read=False)

        limit = _parse_positive_int(request.query_params.get("limit"), default=50)
        limit = min(limit, 100)
        items = list(queryset.order_by("-created_at", "-id")[:limit])

        serializer = UserNotificationSerializer(items, many=True)
        return Response(
            {
                "success": True,
                "total": len(serializer.data),
                "unread_count": unread_count,
                "latest_id": latest_id,
                "can_send": bool(request.user.is_staff or request.user.is_superuser),
                "notifications": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class NotificationStreamView(APIView):
    """Server-Sent Events stream delivering new admin notifications in real time."""

    permission_classes = [IsAuthenticated]
    renderer_classes = [ServerSentEventRenderer]

    def get(self, request):
        user_id = request.user.pk
        cursor_id = _parse_positive_int(
            request.query_params.get("last_id") or request.headers.get("Last-Event-ID"),
            default=0,
        )

        def event_stream():
            nonlocal cursor_id
            yield "retry: 3000\n\n"
            try:
                for tick in range(12):
                    close_old_connections()
                    new_items = list(
                        UserNotification.objects.filter(
                            recipient_id=user_id,
                            id__gt=cursor_id,
                        )
                        .select_related("sender")
                        .order_by("id")[:25]
                    )
                    if new_items:
                        serialized = UserNotificationSerializer(new_items, many=True).data
                        for item in serialized:
                            cursor_id = max(cursor_id, int(item["id"]))
                            payload = json.dumps(item, default=str)
                            yield f"id: {item['id']}\nevent: notification\ndata: {payload}\n\n"
                    elif tick % 6 == 5:
                        yield ": keepalive\n\n"

                    if tick < 11:
                        time.sleep(1.5)

                yield f"event: reconnect\ndata: {json.dumps({'last_id': cursor_id})}\n\n"
            finally:
                close_old_connections()

        response = StreamingHttpResponse(
            event_stream(),
            content_type="text/event-stream; charset=utf-8",
        )
        response["Cache-Control"] = "no-cache, no-transform"
        response["X-Accel-Buffering"] = "no"
        return response


class AdminNotificationSendView(APIView):
    """Admin-only endpoint to broadcast real-time notifications to users."""

    permission_classes = [IsAuthenticated, IsAdminUser]

    def post(self, request):
        serializer = AdminNotificationSendSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {"success": False, "errors": serializer.errors},
                status=status.HTTP_400_BAD_REQUEST,
            )

        data = serializer.validated_data
        target_audience = data.get("target_audience", "ALL")
        recipient_ids = data.get("recipient_ids") or None
        recipient_emails = data.get("recipient_emails") or None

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
                title=data["title"],
                message=data["message"],
                category=data.get("category") or "Announcement",
                action_label=data.get("action_label") or "",
                action_route=data.get("action_route") or "",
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
                "created_at": broadcast.created_at,
            },
            status=status.HTTP_201_CREATED,
        )


class NotificationDetailView(APIView):
    """Update read state or delete a single notification belonging to the current user."""

    permission_classes = [IsAuthenticated]

    def patch(self, request, notification_id):
        notification = UserNotification.objects.filter(
            id=notification_id,
            recipient=request.user,
        ).first()
        if not notification:
            return Response(
                {"success": False, "error": "Notification not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if "is_read" not in request.data:
            return Response(
                {"success": False, "error": "is_read field is required."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        raw_read = request.data.get("is_read")
        if isinstance(raw_read, str):
            is_read = raw_read.strip().lower() in {"1", "true", "yes"}
        else:
            is_read = bool(raw_read)

        notification.is_read = is_read
        notification.save(update_fields=["is_read"])

        return Response(
            {
                "success": True,
                "id": notification.id,
                "is_read": notification.is_read,
            },
            status=status.HTTP_200_OK,
        )

    def delete(self, request, notification_id):
        notification = UserNotification.objects.filter(
            id=notification_id,
            recipient=request.user,
        ).first()
        if not notification:
            return Response(
                {"success": False, "error": "Notification not found."},
                status=status.HTTP_404_NOT_FOUND,
            )

        notification.delete()
        return Response(
            {"success": True, "message": "Notification deleted."},
            status=status.HTTP_200_OK,
        )


class NotificationMarkAllReadView(APIView):
    """Mark all unread notifications as read for the authenticated user."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        updated_count = UserNotification.objects.filter(
            recipient=request.user,
            is_read=False,
        ).update(is_read=True)

        return Response(
            {
                "success": True,
                "updated_count": updated_count,
            },
            status=status.HTTP_200_OK,
        )


class NotificationClearView(APIView):
    """Delete all (or read-only) notifications belonging to the authenticated user."""

    permission_classes = [IsAuthenticated]

    def delete(self, request):
        scope = str(request.query_params.get("scope", "all")).strip().lower()
        queryset = UserNotification.objects.filter(recipient=request.user)
        if scope == "read":
            queryset = queryset.filter(is_read=True)

        deleted_count, _ = queryset.delete()
        return Response(
            {
                "success": True,
                "deleted_count": deleted_count,
            },
            status=status.HTTP_200_OK,
        )
