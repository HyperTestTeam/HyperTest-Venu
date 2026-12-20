from django.contrib.auth import get_user_model
from django.db import transaction

from registrations.models import Membership

from .models import Applicant, NotificationBroadcast, UserNotification

User = get_user_model()


def parse_target_emails(raw_emails):
    """Normalize comma/newline-separated email lists to lowercase sets."""
    if not raw_emails:
        return set()
    if isinstance(raw_emails, (list, tuple, set)):
        tokens = raw_emails
    else:
        tokens = str(raw_emails).replace("\n", ",").split(",")
    return {str(token).strip().lower() for token in tokens if str(token or "").strip()}


def get_user_applicant(user, applicant=None):
    """Resolve the Applicant record matching the logged-in Django user by email."""
    if applicant is not None:
        return applicant
    if user is None:
        return None
    for candidate in (getattr(user, "email", ""), getattr(user, "username", "")):
        email = str(candidate or "").strip()
        if email:
            found = Applicant.objects.filter(email__iexact=email).first()
            if found is not None:
                return found
    return None


def _user_identity(user, applicant=None):
    resolved_applicant = get_user_applicant(user, applicant=applicant)
    emails = {
        str(val).strip().lower()
        for val in (
            getattr(resolved_applicant, "email", ""),
            getattr(user, "email", ""),
            getattr(user, "username", ""),
        )
        if str(val or "").strip()
    }
    role = (getattr(resolved_applicant, "role", "") or "").strip().lower()
    return resolved_applicant, emails, role == "zp-affiliate"


def _users_by_emails(emails):
    normalized = sorted(parse_target_emails(emails))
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
    """Return active User recipients matching the requested audience/role and optional emails."""
    if recipient_ids:
        return list(User.objects.filter(id__in=recipient_ids, is_active=True).distinct())

    explicit_emails = parse_target_emails(recipient_emails)

    if target_audience == "AFFILIATES":
        affiliate_qs = Applicant.objects.filter(role__iexact="ZP-Affiliate")
        affiliate_emails = parse_target_emails(list(affiliate_qs.values_list("email", flat=True)))
        if explicit_emails:
            # Must match BOTH the explicit email sent by admin AND ZP-Affiliate role.
            matched_emails = affiliate_emails & explicit_emails
            return _users_by_emails(matched_emails)
        return _users_by_emails(affiliate_emails)

    if explicit_emails:
        return _users_by_emails(explicit_emails)

    if target_audience == "ACTIVE_MEMBERS":
        active_emails = list(
            Membership.objects.filter(status="ACTIVE")
            .select_related("applicant")
            .values_list("applicant__email", flat=True)
        )
        return _users_by_emails(active_emails)

    return list(User.objects.filter(is_active=True).distinct())


def user_matches_broadcast(user, applicant, broadcast):
    """Check whether a logged-in ZayloPe user matches the broadcast's email and role."""
    _, user_emails, is_zp_affiliate = _user_identity(user, applicant=applicant)
    if not getattr(user, "is_active", False):
        return False

    if broadcast.target_audience == "ALL":
        target_emails = parse_target_emails(broadcast.target_emails)
        return not target_emails or bool(user_emails & target_emails)

    if broadcast.target_audience == "AFFILIATES":
        if not is_zp_affiliate:
            return False
        target_emails = parse_target_emails(broadcast.target_emails)
        return not target_emails or bool(user_emails & target_emails)

    if broadcast.target_audience == "ACTIVE_MEMBERS":
        if applicant is None:
            return False
        return Membership.objects.filter(applicant=applicant, status="ACTIVE").exists()

    if broadcast.target_audience == "SELECTED":
        target_emails = parse_target_emails(broadcast.target_emails)
        return bool(target_emails and (user_emails & target_emails))

    return False


def deliver_broadcast_notifications(
    broadcast,
    sender=None,
    recipients=None,
):
    """Create missing per-user UserNotification records atomically for a NotificationBroadcast."""
    target_users = (
        list(recipients)
        if recipients is not None
        else resolve_broadcast_recipients(
            target_audience=broadcast.target_audience,
            recipient_emails=broadcast.target_emails or None,
        )
    )
    if not target_users:
        return []

    existing_user_ids = set(
        UserNotification.objects.filter(
            broadcast=broadcast,
            recipient_id__in=[user.id for user in target_users],
        ).values_list("recipient_id", flat=True)
    )
    pending_users = [user for user in target_users if user.id not in existing_user_ids]
    if not pending_users:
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
        for user in pending_users
    ]
    with transaction.atomic():
        return UserNotification.objects.bulk_create(items)


def reconcile_user_notifications(user, applicant=None):
    """
    Compare the logged-in user's email and Applicant role against broadcasts,
    delivering any missed matching announcements and pruning mismatched role ones.
    """
    if user is None or not getattr(user, "is_authenticated", False):
        return 0

    resolved_applicant, _, is_zp_affiliate = _user_identity(user, applicant=applicant)

    # Remove synced affiliate-only items if the user's Applicant role is not ZP-Affiliate,
    # or if specific target_emails on the broadcast do not include this user's email.
    existing_synced = list(
        UserNotification.objects.filter(
            recipient=user,
            broadcast__isnull=False,
        ).select_related("broadcast")
    )
    remove_ids = []
    delivered_broadcast_ids = set()
    for item in existing_synced:
        broadcast = item.broadcast
        if broadcast.target_audience == "SELECTED" and not broadcast.target_emails:
            delivered_broadcast_ids.add(broadcast.id)
            continue
        if user_matches_broadcast(user, resolved_applicant, broadcast):
            delivered_broadcast_ids.add(broadcast.id)
        elif broadcast.external_source == "ecommerce" or (
            broadcast.target_audience == "AFFILIATES" and not is_zp_affiliate
        ):
            remove_ids.append(item.id)

    if remove_ids:
        UserNotification.objects.filter(id__in=remove_ids).delete()

    candidate_audiences = ["ALL", "AFFILIATES"] if is_zp_affiliate else ["ALL"]
    candidates = NotificationBroadcast.objects.filter(
        target_audience__in=candidate_audiences
    ).exclude(id__in=delivered_broadcast_ids)

    to_create = []
    for broadcast in candidates:
        if not user_matches_broadcast(user, resolved_applicant, broadcast):
            continue
        to_create.append(
            UserNotification(
                broadcast=broadcast,
                recipient=user,
                sender=broadcast.created_by,
                title=broadcast.title,
                message=broadcast.message,
                category=broadcast.category or "system",
                action_label=broadcast.action_label or "",
                action_route=broadcast.action_route or "",
                image_url=broadcast.image_url or "",
            )
        )

    if to_create:
        with transaction.atomic():
            UserNotification.objects.bulk_create(to_create)

    return len(to_create)
