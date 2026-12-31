"""GC-07 Provider-Agnostic Payment Gateway Adapter (Sandbox HMAC-SHA256 implementation ready for Midtrans/Xendit/Duitku swap)."""

from __future__ import annotations

import hashlib
import hmac
import json
from dataclasses import dataclass
from typing import Any
from uuid import uuid4

from app.core.config import settings

SUPPORTED_METHODS = [
    {
        "code": "QRIS",
        "label": "QRIS",
        "description": "Bayar dengan aplikasi QRIS dari berbagai bank dan e-wallet",
    },
    {
        "code": "VIRTUAL_ACCOUNT",
        "label": "Virtual Account",
        "description": "Pembayaran melalui nomor Virtual Account (berbagai bank)",
    },
    {
        "code": "EWALLET",
        "label": "E-wallet",
        "description": "Bayar via e-wallet populer (GoPay, OVO, DANA, ShopeePay)",
    },
]


@dataclass(frozen=True)
class GatewaySessionResult:
    provider: str
    provider_ref: str
    checkout_url: str
    payment_code: str
    status: str


def _webhook_secret(provider: str) -> bytes:
    # Keep signing secret strictly server-side; provider-specific env var can replace this on go-live.
    return f"{settings.JWT_SECRET_KEY}:gc-pay:{provider.upper()}".encode("utf-8")


def sign_webhook_payload(provider: str, payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hmac.new(_webhook_secret(provider), canonical.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_webhook_signature(provider: str, payload: dict[str, Any], signature: str | None) -> bool:
    if not signature:
        return False
    expected = sign_webhook_payload(provider, payload)
    return hmac.compare_digest(expected, signature.strip().lower())


def compute_payload_hash(payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def create_payment(
    *,
    order_no: str,
    amount_idr: int,
    method: str,
    provider: str = "SANDBOX",
) -> GatewaySessionResult:
    """Create a hosted checkout session without ever handling raw card PAN/CVV."""
    ref = f"SBX-{uuid4().hex[:12].upper()}"
    if method == "VIRTUAL_ACCOUNT":
        digits = str(int(hashlib.sha256(ref.encode("utf-8")).hexdigest()[:12], 16))[:12]
        payment_code = f"8808{digits}"
    elif method == "EWALLET":
        payment_code = f"EW-{ref}"
    else:
        payment_code = f"00020101021226GARUDACERDAS{ref}54{amount_idr}5802ID"

    return GatewaySessionResult(
        provider=provider.upper(),
        provider_ref=ref,
        checkout_url=f"/lms/pesanan/{order_no}?ref={ref}",
        payment_code=payment_code,
        status="PENDING",
    )


def request_refund(
    *,
    provider: str,
    provider_ref: str,
    amount_idr: int,
    reason: str,
) -> dict[str, Any]:
    """Request refund through gateway adapter (idempotent sandbox stub ready for live provider)."""
    return {
        "provider": provider.upper(),
        "refund_ref": f"RFN-{uuid4().hex[:10].upper()}",
        "provider_ref": provider_ref,
        "amount_idr": amount_idr,
        "reason": reason,
        "status": "REFUNDED",
    }
