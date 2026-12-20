import hashlib
import logging
import threading
import time
from urllib.parse import urlparse

from django.conf import settings
from django.db import transaction
import requests

from .models import NotificationBroadcast
from .notification_service import deliver_broadcast_notifications, resolve_broadcast_recipients

logger = logging.getLogger(__name__)

_SYNC_LOCK = threading.Lock()
_TOKEN_CACHE = {"access": "", "obtained_at": 0.0}
_LAST_SYNC_AT = 0.0


def reset_ecommerce_sync_state():
    """Reset in-memory token and throttle timestamps (used in tests)."""
    global _LAST_SYNC_AT
    with _SYNC_LOCK:
        _TOKEN_CACHE["access"] = ""
        _TOKEN_CACHE["obtained_at"] = 0.0
        _LAST_SYNC_AT = 0.0


def _get_ecommerce_config():
    base_url = (getattr(settings, "ECOMMERCE_API_URL", "") or "").strip().rstrip("/")
    api_key = (getattr(settings, "AFFILIATE_SYNC_API_KEY", "") or "").strip()
    email = (getattr(settings, "ECOMMERCE_ADMIN_EMAIL", "") or "").strip()
    password = getattr(settings, "ECOMMERCE_ADMIN_PASSWORD", "") or ""
    interval = max(2, int(getattr(settings, "ECOMMERCE_SYNC_INTERVAL_SECONDS", 10) or 10))
    only_affiliates = bool(getattr(settings, "ECOMMERCE_SYNC_ONLY_AFFILIATES", False))
    return {
        "base_url": base_url,
        "api_key": api_key,
        "email": email,
        "password": password,
        "interval": interval,
        "only_affiliates": only_affiliates,
    }


def _login_ecommerce_admin(base_url, email, password):
    response = requests.post(
        f"{base_url}/api/users/login/",
        json={"email": email, "password": password},
        timeout=10,
    )
    response.raise_for_status()
    payload = response.json() or {}
    access = str(payload.get("access") or "").strip()
    if not access:
        raise ValueError("Ecommerce login response did not include an access token.")
    _TOKEN_CACHE["access"] = access
    _TOKEN_CACHE["obtained_at"] = time.monotonic()
    return access


def _fetch_sent_announcements(base_url, api_key, email, password, timeout=5):
    url = f"{base_url}/api/users/notifications/sent/"
    if api_key:
        response = requests.get(
            url,
            headers={"X-ZayloPe-Affiliate-Key": api_key},
            timeout=timeout,
        )
        if response.status_code not in (401, 403):
            response.raise_for_status()
            data = response.json() or {}
            announcements = data.get("announcements")
            return announcements if isinstance(announcements, list) else []
        if not email or not password:
            response.raise_for_status()

    token = _TOKEN_CACHE["access"]
    if not token or (time.monotonic() - _TOKEN_CACHE["obtained_at"]) > 2400:
        token = _login_ecommerce_admin(base_url, email, password)

    response = requests.get(
        url,
        headers={"Authorization": f"Bearer {token}"},
        timeout=timeout,
    )
    if response.status_code == 401:
        token = _login_ecommerce_admin(base_url, email, password)
        response = requests.get(
            url,
            headers={"Authorization": f"Bearer {token}"},
            timeout=timeout,
        )
    response.raise_for_status()
    data = response.json() or {}
    announcements = data.get("announcements")
    return announcements if isinstance(announcements, list) else []


def _sanitize_image_url(raw_url):
    if not isinstance(raw_url, str):
        return ""
    candidate = raw_url.strip()
    if not candidate:
        return ""
    parsed = urlparse(candidate)
    if parsed.scheme != "https" or not parsed.netloc:
        return ""
    return candidate[:500]


def _compute_batch_key(title, message, created_at):
    minute_bucket = created_at[:16] if len(created_at) >= 16 else created_at
    raw_key = f"{title}\n{message}\n{minute_bucket}"
    return hashlib.sha256(raw_key.encode("utf-8")).hexdigest()[:64]


def _group_announcements(items):
    batches = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        title = str(item.get("title") or "").strip()[:200]
        message = str(item.get("message") or "").strip()
        if not title or not message:
            continue
        created_at = str(item.get("created_at") or "").strip()
        batch_key = _compute_batch_key(title, message, created_at)

        entry = batches.get(batch_key)
        role = str(item.get("recipient_role") or "").strip().lower()
        audience = str(item.get("target_audience") or "").strip().lower()
        recipient_email = str(item.get("recipient_email") or "").strip().lower()
        image_url = _sanitize_image_url(item.get("image"))
        if entry is None:
            batches[batch_key] = {
                "key": batch_key,
                "title": title,
                "message": message,
                "image_url": image_url,
                "roles": {role} if role else set(),
                "audiences": {audience} if audience else set(),
                "emails": {recipient_email} if recipient_email else set(),
            }
        else:
            if role:
                entry["roles"].add(role)
            if audience:
                entry["audiences"].add(audience)
            if recipient_email:
                entry["emails"].add(recipient_email)
            if not entry["image_url"] and image_url:
                entry["image_url"] = image_url
    return list(batches.values())


def _batch_targets_affiliate(batch):
    roles = batch["roles"]
    audiences = batch["audiences"]
    affiliate_roles = {"affiliate", "zp-affiliate"}
    return bool((roles & affiliate_roles) or ("zp-affiliate" in audiences))


def _deliver_batch(batch, only_affiliates=False):
    roles = batch["roles"]
    audiences = batch["audiences"]
    targets_affiliate = _batch_targets_affiliate(batch)

    # Announcements that never targeted any ZP-Affiliate belong only in Ecommerce.
    if not targets_affiliate:
        return 0

    if only_affiliates and "customer" in roles and "zp-affiliate" not in audiences:
        return 0

    target_audience = (
        "AFFILIATES"
        if targets_affiliate and "customer" not in roles and "all" not in audiences
        else "ALL"
    )

    recipients = resolve_broadcast_recipients(
        target_audience=target_audience,
        recipient_emails=sorted(batch["emails"])
        if target_audience == "AFFILIATES" and batch["emails"]
        else None,
    )
    if not recipients:
        return 0

    with transaction.atomic():
        existing = NotificationBroadcast.objects.filter(
            external_source="ecommerce",
            external_key=batch["key"],
        ).first()
        if existing is not None:
            if existing.deliveries.exists():
                return 0
            broadcast = existing
        else:
            broadcast = NotificationBroadcast.objects.create(
                title=batch["title"],
                message=batch["message"],
                category="system",
                action_label="Explore Zaylo Store",
                action_route="/dashboard/store",
                image_url=batch["image_url"],
                external_source="ecommerce",
                external_key=batch["key"],
                target_audience=target_audience,
            )
        deliver_broadcast_notifications(
            broadcast=broadcast,
            recipients=recipients,
        )
        return 1


def ingest_ecommerce_announcement(payload):
    """Ingest a pushed Ecommerce announcement immediately without waiting for poll."""
    if not isinstance(payload, dict):
        raise ValueError("Invalid announcement payload.")

    title = str(payload.get("title") or "").strip()[:200]
    message = str(payload.get("message") or "").strip()
    if not title or not message:
        raise ValueError("Title and message are required.")

    created_at = str(payload.get("created_at") or "").strip()
    batch_key = str(payload.get("batch_key") or "").strip()[:64] or _compute_batch_key(
        title, message, created_at
    )
    audience = str(payload.get("target_audience") or "").strip().lower()
    raw_emails = payload.get("recipient_emails") or []
    if isinstance(raw_emails, str):
        raw_emails = [raw_emails]
    emails = {
        str(email).strip().lower()
        for email in raw_emails
        if str(email or "").strip()
    }
    roles = {"zp-affiliate"} if audience == "zp-affiliate" else ({"customer"} if audience == "customer" else set())
    batch = {
        "key": batch_key,
        "title": title,
        "message": message,
        "image_url": _sanitize_image_url(payload.get("image")),
        "roles": roles,
        "audiences": {audience} if audience else set(),
        "emails": emails,
    }
    cfg = _get_ecommerce_config()
    synced = _deliver_batch(batch, only_affiliates=cfg["only_affiliates"])
    return {"synced": synced, "batch_key": batch_key}


def sync_ecommerce_announcements(force=False):
    """
    Poll Ecommerce-final-main sent admin announcements and deliver any unseen
    announcements to HyperTest-Venu users via UserNotification.
    """
    global _LAST_SYNC_AT

    cfg = _get_ecommerce_config()
    has_auth = bool(cfg["api_key"] or (cfg["email"] and cfg["password"]))
    if not cfg["base_url"] or not has_auth:
        return {"configured": False, "synced": 0}

    with _SYNC_LOCK:
        now = time.monotonic()
        if not force and _LAST_SYNC_AT > 0 and (now - _LAST_SYNC_AT) < cfg["interval"]:
            return {"configured": True, "synced": 0, "throttled": True}
        _LAST_SYNC_AT = now

        request_timeout = 10 if force else 5
        try:
            items = _fetch_sent_announcements(
                cfg["base_url"],
                cfg["api_key"],
                cfg["email"],
                cfg["password"],
                timeout=request_timeout,
            )

            batches = _group_announcements(items)
            if not batches:
                return {"configured": True, "synced": 0}

            non_affiliate_keys = [
                batch["key"] for batch in batches if not _batch_targets_affiliate(batch)
            ]
            if non_affiliate_keys:
                NotificationBroadcast.objects.filter(
                    external_source="ecommerce",
                    external_key__in=non_affiliate_keys,
                ).delete()

            delivered_keys = set(
                NotificationBroadcast.objects.filter(
                    external_source="ecommerce",
                    external_key__in=[batch["key"] for batch in batches],
                    deliveries__isnull=False,
                ).values_list("external_key", flat=True)
            )

            synced_count = 0
            for batch in batches:
                if batch["key"] in delivered_keys or not _batch_targets_affiliate(batch):
                    continue
                synced_count += _deliver_batch(batch, only_affiliates=cfg["only_affiliates"])

            return {"configured": True, "synced": synced_count}
        except Exception as exc:
            logger.warning("Unable to sync Ecommerce announcements: %s", exc)
            return {"configured": True, "synced": 0, "error": str(exc)}
