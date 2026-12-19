from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Q

from registrations.models import Membership

from .models import Applicant, UserNotification

User = get_user_model()


def _users_by_emails(emails):
    normalized = sorted({str(email).strip().lower() for email in emails if str(email or "").strip()})
    if not normalized:
        return []
    email_set = set(normalized)
    return [
        user
        for user in User.objects.filter(is_active=True)
        if (user.email or "").strip().lower() in email_set
        or (user.username or "").strip().lower() in email_set
    ]


def resolve_broadcast_recipients(
    target_audience="ALL",
    recipient_ids=None,
    recipient_emails=None,
):
    """Return active User recipients matching the requested audience or explicit targets."""
    if recipient_ids:
        return list(User.objects.filter(id__in=recipient_ids, is_active=True).distinct())

    if recipient_emails:
        return _users_by_emails(recipient_emails)

    if target_audience == "AFFILIATES":
        affiliate_emails = list(
            Applicant.objects.filter(
                Q(role="ZP-Affiliate") | Q(membership__status="ACTIVE")
            ).values_list("email", flat=True)
        )
        return _users_by_emails(affiliate_emails)

    if target_audience == "ACTIVE_MEMBERS":
        active_emails = list(
            Membership.objects.filter(status="ACTIVE")
            .select_related("applicant")
            .values_list("applicant__email", flat=True)
        )
        return _users_by_emails(active_emails)

    return list(User.objects.filter(is_active=True).distinct())


def deliver_broadcast_notifications(
    broadcast,
    sender=None,
    recipients=None,
):
    """Create per-user UserNotification records atomically for a NotificationBroadcast."""
    target_users = (
        list(recipients)
        if recipients is not None
        else resolve_broadcast_recipients(target_audience=broadcast.target_audience)
    )
    if not target_users:
        return []

    resolved_sender = sender or broadcast.created_by
    items = [
        UserNotification(
            broadcast=broadcast,
            recipient=user,
            sender=resolved_sender,
            title=broadcast.title,
            message=broadcast.message,
            category=broadcast.category or "system",
            action_label=broadcast.action_label or "",
            action_route=broadcast.action_route or "",
            image_url=getattr(broadcast, "image_url", "") or "",
        )
        for user in target_users
    ]
    with transaction.atomic():
        return UserNotification.objects.bulk_create(items)
