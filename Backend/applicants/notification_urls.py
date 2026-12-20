from django.urls import path

from .notification_views import (
    AdminNotificationSendView,
    EcommerceAnnouncementPushView,
    EcommerceAnnouncementSyncView,
    NotificationListView,
    NotificationMarkAllReadView,
    NotificationMarkReadView,
    NotificationUnreadCountView,
)

urlpatterns = [
    path("", NotificationListView.as_view(), name="notifications-list"),
    path("unread-count/", NotificationUnreadCountView.as_view(), name="notifications-unread-count"),
    path("read-all/", NotificationMarkAllReadView.as_view(), name="notifications-read-all"),
    path("send/", AdminNotificationSendView.as_view(), name="notifications-send"),
    path("sync-ecommerce/", EcommerceAnnouncementSyncView.as_view(), name="notifications-sync-ecommerce"),
    path("ecommerce-push/", EcommerceAnnouncementPushView.as_view(), name="notifications-ecommerce-push"),
    path("<int:notification_id>/read/", NotificationMarkReadView.as_view(), name="notifications-mark-read"),
]
