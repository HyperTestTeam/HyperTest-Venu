import hashlib
import hmac
import logging
from decimal import Decimal

import requests
from django.conf import settings

from applicants.encryption import decrypt_account_number

logger = logging.getLogger(__name__)

RAZORPAYX_BASE_URL = "https://api.razorpay.com/v1"

RAZORPAYX_SUCCESS_STATUSES = {"processed"}
RAZORPAYX_FAILURE_STATUSES = {"rejected", "cancelled", "failed", "reversed"}
RAZORPAYX_PROCESSING_STATUSES = {"queued", "pending", "processing"}


class RazorpayXError(Exception):
    """Base exception for RazorpayX payout API errors."""

    def __init__(self, message, *, stage="razorpayx", http_status=None, error_code=None):
        super().__init__(message)
        self.stage = stage
        self.http_status = http_status
        self.error_code = error_code


class RazorpayXConfigurationError(RazorpayXError):
    """Raised when required RazorpayX settings are missing."""


class RazorpayXAPIError(RazorpayXError):
    """Raised when a RazorpayX HTTP request fails or returns an error."""


def _clean_env_value(value):
    return (value or "").strip().strip('"').strip("'").strip()


def _safe_json(response):
    try:
        data = response.json()
        return data if isinstance(data, dict) else {}
    except ValueError:
        return {}


def get_razorpayx_config():
    """Return validated RazorpayX credentials and account settings."""
    key_id = _clean_env_value(
        getattr(settings, "RAZORPAYX_KEY_ID", None)
        or getattr(settings, "RAZORPAY_KEY_ID", None)
    )
    key_secret = _clean_env_value(
        getattr(settings, "RAZORPAYX_KEY_SECRET", None)
        or getattr(settings, "RAZORPAY_KEY_SECRET", None)
    )
    account_number = _clean_env_value(
        getattr(settings, "RAZORPAYX_ACCOUNT_NUMBER", None)
    )
    webhook_secret = _clean_env_value(
        getattr(settings, "RAZORPAYX_WEBHOOK_SECRET", None)
    )
    timeout = getattr(settings, "RAZORPAYX_API_TIMEOUT", 20) or 20

    if not key_id or not key_secret or not account_number:
        logger.error(
            "RazorpayX configuration incomplete "
            "(RAZORPAYX_KEY_ID=%s, RAZORPAYX_KEY_SECRET=%s, RAZORPAYX_ACCOUNT_NUMBER=%s).",
            bool(key_id),
            bool(key_secret),
            bool(account_number),
        )
        raise RazorpayXConfigurationError(
            "RazorpayX payout credentials are not configured.",
            stage="config",
            error_code="missing_credentials",
        )

    return {
        "key_id": key_id,
        "key_secret": key_secret,
        "account_number": account_number,
        "webhook_secret": webhook_secret,
        "timeout": timeout,
    }


def _razorpayx_request(method, path, *, config, stage, payload=None, extra_headers=None):
    url = f"{RAZORPAYX_BASE_URL}{path}"
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)

    try:
        response = requests.request(
            method,
            url,
            auth=(config["key_id"], config["key_secret"]),
            headers=headers,
            json=payload,
            timeout=config["timeout"],
        )
    except requests.Timeout as exc:
        logger.error("RazorpayX %s timed out after %ss.", path, config["timeout"])
        raise RazorpayXAPIError(
            "Timed out communicating with RazorpayX.",
            stage=stage,
            error_code="timeout",
        ) from exc
    except requests.RequestException as exc:
        logger.error("RazorpayX %s network error (%s).", path, type(exc).__name__)
        raise RazorpayXAPIError(
            "Unable to reach RazorpayX payout service.",
            stage=stage,
            error_code="network_error",
        ) from exc

    data = _safe_json(response)

    if response.status_code >= 400:
        err = data.get("error") if isinstance(data.get("error"), dict) else {}
        description = (
            err.get("description")
            or err.get("reason")
            or data.get("message")
            or f"RazorpayX request failed with status {response.status_code}."
        )
        error_code = err.get("code") or err.get("reason") or "razorpayx_error"
        logger.warning(
            "RazorpayX %s failed: status=%s code=%s description=%s",
            path,
            response.status_code,
            error_code,
            description,
        )
        raise RazorpayXAPIError(
            description,
            stage=stage,
            http_status=response.status_code,
            error_code=error_code,
        )

    return data


def map_razorpayx_status(payout_status):
    """Map a RazorpayX payout status string to internal Withdrawal.status."""
    normalized = str(payout_status or "").strip().lower()
    if normalized in RAZORPAYX_SUCCESS_STATUSES:
        return "SUCCESS"
    if normalized in RAZORPAYX_FAILURE_STATUSES:
        return "FAILED"
    return "PROCESSING"


def extract_payout_failure_reason(payout_data):
    """Extract a readable failure reason from a RazorpayX payout payload."""
    if not isinstance(payout_data, dict):
        return "Payout failed in RazorpayX."
    status_details = payout_data.get("status_details")
    if not isinstance(status_details, dict):
        status_details = {}
    return (
        payout_data.get("failure_reason")
        or status_details.get("description")
        or status_details.get("reason")
        or "Payout failed in RazorpayX."
    )


def create_razorpayx_contact(*, applicant, config):
    """Create a RazorpayX Contact for the given applicant."""
    name = (applicant.full_name or "Affiliate User").strip()[:50] or "Affiliate User"
    payload = {
        "name": name,
        "type": "vendor",
        "reference_id": f"applicant_{applicant.id}",
    }
    if applicant.email:
        payload["email"] = applicant.email.strip()
    mobile = str(applicant.mobile_number or "").strip()
    if mobile:
        payload["contact"] = mobile

    return _razorpayx_request(
        "POST",
        "/contacts",
        config=config,
        stage="contact",
        payload=payload,
    )


def create_razorpayx_fund_account(*, contact_id, payment_method, upi_id="", bank_details=None, config):
    """Create a RazorpayX Fund Account for UPI (VPA) or Bank Account."""
    if payment_method == "UPI":
        payload = {
            "contact_id": contact_id,
            "account_type": "vpa",
            "vpa": {
                "address": upi_id.strip(),
            },
        }
    elif payment_method == "BANK":
        if bank_details is None:
            raise RazorpayXAPIError(
                "Bank details are required for bank payout.",
                stage="fund_account",
                error_code="missing_bank_details",
            )
        account_number = bank_details.account_number
        if getattr(bank_details, "account_number_is_encrypted", False):
            account_number = decrypt_account_number(account_number)
        payload = {
            "contact_id": contact_id,
            "account_type": "bank_account",
            "bank_account": {
                "name": (bank_details.account_holder_name or "").strip()[:120],
                "ifsc": (bank_details.ifsc_code or "").strip().upper(),
                "account_number": str(account_number or "").strip(),
            },
        }
    else:
        raise RazorpayXAPIError(
            "Unsupported payout method.",
            stage="fund_account",
            error_code="unsupported_method",
        )

    return _razorpayx_request(
        "POST",
        "/fund_accounts",
        config=config,
        stage="fund_account",
        payload=payload,
    )


def create_razorpayx_payout(*, withdrawal, applicant, upi_id="", bank_details=None):
    """Create a RazorpayX Contact, Fund Account, and Payout for a withdrawal."""
    config = get_razorpayx_config()

    contact = create_razorpayx_contact(applicant=applicant, config=config)
    contact_id = contact.get("id")
    if not contact_id:
        raise RazorpayXAPIError(
            "RazorpayX did not return a contact ID.",
            stage="contact",
            error_code="missing_contact_id",
        )

    fund_account = create_razorpayx_fund_account(
        contact_id=contact_id,
        payment_method=withdrawal.payment_method,
        upi_id=upi_id,
        bank_details=bank_details,
        config=config,
    )
    fund_account_id = fund_account.get("id")
    if not fund_account_id:
        raise RazorpayXAPIError(
            "RazorpayX did not return a fund account ID.",
            stage="fund_account",
            error_code="missing_fund_account_id",
        )

    amount_paise = int((withdrawal.amount * Decimal("100")).to_integral_value())
    mode = "UPI" if withdrawal.payment_method == "UPI" else "IMPS"
    payload = {
        "account_number": config["account_number"],
        "fund_account_id": fund_account_id,
        "amount": amount_paise,
        "currency": "INR",
        "mode": mode,
        "purpose": "payout",
        "queue_if_low_balance": True,
        "reference_id": f"withdrawal_{withdrawal.id}",
        "narration": f"ZayloPe Withdrawal {withdrawal.id}"[:30],
    }

    return _razorpayx_request(
        "POST",
        "/payouts",
        config=config,
        stage="payout",
        payload=payload,
        extra_headers={"X-Payout-Idempotency": f"withdrawal-{withdrawal.id}"},
    )


def fetch_razorpayx_payout(payout_id, timeout=None):
    """Fetch current RazorpayX payout details by payout ID."""
    config = get_razorpayx_config()
    if timeout is not None:
        config = {**config, "timeout": timeout}
    return _razorpayx_request(
        "GET",
        f"/payouts/{payout_id}",
        config=config,
        stage="payout_fetch",
    )


def verify_razorpayx_webhook_signature(raw_body, signature):
    """Verify RazorpayX webhook HMAC-SHA256 signature."""
    secret = _clean_env_value(getattr(settings, "RAZORPAYX_WEBHOOK_SECRET", None))
    if not secret or not signature:
        return False
    expected = hmac.new(
        secret.encode("utf-8"),
        raw_body,
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, str(signature).strip())
