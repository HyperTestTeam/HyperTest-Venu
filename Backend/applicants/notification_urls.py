from django.urls import path

from .notification_views import (
    AdminNotificationSendView,
    NotificationClearView,
    NotificationDetailView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationStreamView,
)

urlpatterns = [
    path(
        "",
        NotificationListView.as_view(),
        name="notifications-list",
    ),
    path(
        "stream/",
        NotificationStreamView.as_view(),
        name="notifications-stream",
    ),
    path(
        "send/",
        AdminNotificationSendView.as_view(),
        name="notifications-send",
    ),
    path(
        "mark-all-read/",
        NotificationMarkAllReadView.as_view(),
        name="notifications-mark-all-read",
    ),
    path(
        "clear/",
        NotificationClearView.as_view(),
        name="notifications-clear",
    ),
    path(
        "<int:notification_id>/",
        NotificationDetailView.as_view(),
        name="notifications-detail",
    ),
]
