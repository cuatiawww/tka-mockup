"""GC-07 Payments per Test & Vouchers + End-to-End SMA Voluntary Mentoring endpoints."""

from __future__ import annotations

import math
from datetime import datetime, timedelta, timezone
from typing import Any, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import AuthBundle, get_full_scope_bundle
from app.db.session import get_db
from app.models.cbt_attempts import CbtAttempt
from app.models.payments import (
    MentoringRequest,
    Order,
    PaymentRefund,
    PaymentTransaction,
    PaymentVoucher,
    PaymentWebhookEvent,
    VoucherPackageScope,
    VoucherRedemption,
)
from app.models.registration import AuditLog, Grade, Level, StudentProfile
from app.models.tryout_packages import (
    PackageQuestionItem,
    PackageSection,
    StudentPackageGrant,
    TryoutPackage,
    TryoutPackageVersion,
)
from app.models.user import User
from app.services.payment_gateway import (
    SUPPORTED_METHODS,
    compute_payload_hash,
    create_payment,
    request_refund as gw_request_refund,
    sign_webhook_payload,
    verify_webhook_signature,
)

router = APIRouter(tags=["payments"])

ORDER_TTL_MINUTES = 30


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _req_id(request: Request) -> str:
    return request.headers.get("X-Request-Id") or str(uuid4())


def _resolve_active_student(bundle: AuthBundle, db: Session) -> StudentProfile:
    student_id = bundle.session.active_student_id if bundle.session else None
    stu = db.get(StudentProfile, student_id) if student_id else None
    if not stu:
        stu = db.scalar(select(StudentProfile).where(StudentProfile.user_id == bundle.user.id))
    if not stu:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Profil siswa aktif tidak ditemukan untuk akun ini.",
        )
    return stu


def _require_counselor_or_admin(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN", "GURU", "TEACHER", "PSIKOLOG"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Anda tidak memiliki akses ke pengelolaan bimbingan dan konsultasi.",
    )


def _require_finance_admin(bundle: AuthBundle = Depends(get_full_scope_bundle)) -> User:
    allowed = {"SUPER_ADMIN", "ADMIN"}
    if bundle.user.role.upper() in allowed or bool({c.upper() for c in bundle.role_codes} & allowed):
        return bundle.user
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Hanya Admin / Finance yang berwenang mengelola voucher dan pengembalian dana.",
    )


def _generate_order_no() -> str:
    ts = _utcnow().strftime("%Y%m%d")
    return f"GC-ORD-{ts}-{uuid4().hex[:6].upper()}"


# ---------------------------------------------------------------------------
# Pydantic Schemas
# ---------------------------------------------------------------------------


class QuoteIn(BaseModel):
    package_version_id: UUID
    voucher_code: str | None = Field(default=None, max_length=48)


class OrderCreateIn(BaseModel):
    package_version_id: UUID
    voucher_code: str | None = Field(default=None, max_length=48)
    payment_method: Literal["QRIS", "VIRTUAL_ACCOUNT", "EWALLET", "ZERO_TOTAL"] = "QRIS"
    terms_accepted: bool = True
    idempotency_key: str | None = Field(default=None, max_length=120)


class SandboxSimulateIn(BaseModel):
    outcome: Literal["SETTLED", "EXPIRED", "FAILED"] = "SETTLED"


class WebhookIn(BaseModel):
    event_id: str = Field(min_length=4, max_length=120)
    order_no: str = Field(min_length=4, max_length=64)
    provider_ref: str = Field(min_length=3, max_length=120)
    amount_idr: int = Field(ge=0)
    currency: str = Field(default="IDR", max_length=8)
    status: Literal["SETTLED", "EXPIRED", "FAILED"]


class VoucherCreateIn(BaseModel):
    code: str = Field(min_length=3, max_length=48)
    title: str = Field(default="Voucher Try Out", min_length=3, max_length=160)
    discount_type: Literal["PERCENT", "FIXED"] = "PERCENT"
    value: int = Field(gt=0)
    max_discount_idr: int | None = Field(default=None, ge=0)
    min_order_idr: int = Field(default=0, ge=0)
    starts_at: datetime | None = None
    ends_at: datetime | None = None
    quota: int = Field(default=100, ge=1)
    per_student_limit: int = Field(default=1, ge=1)
    active: bool = True
    package_version_ids: list[UUID] = Field(default_factory=list)


class VoucherUpdateIn(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    quota: int | None = Field(default=None, ge=1)
    per_student_limit: int | None = Field(default=None, ge=1)
    ends_at: datetime | None = None
    active: bool | None = None


class RefundRequestIn(BaseModel):
    reason: str = Field(min_length=5, max_length=500)


class MentoringCreateIn(BaseModel):
    result_id: UUID | None = None
    mentor_type: Literal["TEACHER", "PSYCHOLOGIST"] = "TEACHER"
    preferred_schedule: str = Field(min_length=3, max_length=120)
    topic_note: str = Field(min_length=5, max_length=800)
    consent_accepted: bool = True


class MentoringStatusIn(BaseModel):
    status: Literal["PENDING", "OFFERED", "CONFIRMED", "COMPLETED", "CANCELLED"]
    confirmed_schedule: str | None = Field(default=None, max_length=160)
    meeting_link: str | None = Field(default=None, max_length=300)
    counselor_note: str | None = Field(default=None, max_length=1000)


class MentoringOfferIn(BaseModel):
    student_id: UUID
    mentor_type: Literal["TEACHER", "PSYCHOLOGIST"] = "TEACHER"
    proposed_schedule: str = Field(min_length=3, max_length=160)
    topic_note: str = Field(min_length=5, max_length=800)
    meeting_link: str | None = Field(default=None, max_length=300)
    counselor_note: str | None = Field(default=None, max_length=1000)


class MentoringOfferResponseIn(BaseModel):
    action: Literal["ACCEPT", "DECLINE"]
    student_note: str | None = Field(default=None, max_length=400)


class MentoringReviewIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    review: str = Field(min_length=5, max_length=1000)


PROPOSAL_TEACHER_SESSION_FEE_IDR = 150_000
PROPOSAL_PSYCHOLOGIST_SESSION_FEE_IDR = 130_000
PROPOSAL_QUESTION_FEE_IDR = 60_000


def _compute_feedback_bonus(rating: int | None) -> tuple[int, str | None]:
    """Bonus honor when student submits feedback & star rating after a completed session."""
    if rating is None:
        return 0, None
    if rating >= 5:
        return 25_000, "Bonus Ulasan 5★"
    if rating == 4:
        return 15_000, "Bonus Ulasan 4★"
    return 5_000, "Bonus Feedback Siswa"


# ---------------------------------------------------------------------------
# Core Pricing, Voucher & Atomic Grant Helpers (PAY-01..PAY-12)
# ---------------------------------------------------------------------------


def _release_expired_pending_orders(db: Session, now: datetime) -> None:
    """Release expired voucher reservations cleanly without auto-granting (PAY-10)."""
    expired_redemptions = list(
        db.scalars(
            select(VoucherRedemption).where(
                VoucherRedemption.status == "RESERVED",
                VoucherRedemption.expires_at <= now,
            )
        ).all()
    )
    for red in expired_redemptions:
        red.status = "RELEASED"
        ord_row = db.get(Order, red.order_id)
        if ord_row and ord_row.status == "PENDING":
            ord_row.status = "EXPIRED"
            for tx in db.scalars(
                select(PaymentTransaction).where(
                    PaymentTransaction.order_id == ord_row.id,
                    PaymentTransaction.status == "PENDING",
                )
            ).all():
                tx.status = "EXPIRED"
    if expired_redemptions:
        db.flush()


def _evaluate_voucher_for_checkout(
    db: Session,
    *,
    voucher_code: str | None,
    subtotal_idr: int,
    package_version_id: UUID,
    student_id: UUID,
    now: datetime,
    lock_voucher: bool = False,
) -> tuple[PaymentVoucher | None, int, str | None]:
    """Server-authoritative voucher validation & floor rupiah rounding (PAY-02, PAY-03, PAY-04)."""
    if not voucher_code or not voucher_code.strip():
        return None, 0, None

    norm_code = voucher_code.strip().upper()
    stmt = select(PaymentVoucher).where(PaymentVoucher.code_normalized == norm_code)
    if lock_voucher:
        stmt = stmt.with_for_update()
    voucher = db.scalar(stmt)
    if not voucher:
        return None, 0, f"Kode voucher '{norm_code}' tidak ditemukan."
    if not voucher.active:
        return None, 0, f"Voucher '{norm_code}' sudah tidak aktif."
    if voucher.starts_at and now < voucher.starts_at:
        return None, 0, f"Voucher '{norm_code}' belum memasuki masa berlaku."
    if voucher.ends_at and now > voucher.ends_at:
        return None, 0, f"Voucher '{norm_code}' sudah melewati masa berlaku."
    if subtotal_idr < voucher.min_order_idr:
        return (
            None,
            0,
            f"Minimal transaksi untuk voucher '{norm_code}' adalah Rp{voucher.min_order_idr:,}.".replace(
                ",", "."
            ),
        )

    # Package scope check (empty scope = all eligible published packages)
    scopes = list(
        db.scalars(
            select(VoucherPackageScope.package_version_id).where(
                VoucherPackageScope.voucher_id == voucher.id
            )
        ).all()
    )
    if scopes and package_version_id not in set(scopes):
        return None, 0, f"Voucher '{norm_code}' tidak berlaku untuk paket try out ini."

    # Count active RESERVED (unexpired) + REDEEMED globally and per-student (PAY-04)
    active_global = int(
        db.scalar(
            select(func.count(VoucherRedemption.id)).where(
                VoucherRedemption.voucher_id == voucher.id,
                or_(
                    VoucherRedemption.status == "REDEEMED",
                    (VoucherRedemption.status == "RESERVED") & (VoucherRedemption.expires_at > now),
                ),
            )
        )
        or 0
    )
    if active_global >= voucher.quota:
        return None, 0, f"Kuota voucher '{norm_code}' telah habis."

    active_student = int(
        db.scalar(
            select(func.count(VoucherRedemption.id)).where(
                VoucherRedemption.voucher_id == voucher.id,
                VoucherRedemption.student_id == student_id,
                or_(
                    VoucherRedemption.status == "REDEEMED",
                    (VoucherRedemption.status == "RESERVED") & (VoucherRedemption.expires_at > now),
                ),
            )
        )
        or 0
    )
    if active_student >= voucher.per_student_limit:
        return None, 0, f"Anda sudah mencapai batas pemakaian voucher '{norm_code}'."

    if voucher.discount_type == "PERCENT":
        pct = min(100, max(0, int(voucher.value)))
        discount = math.floor(subtotal_idr * pct / 100)
        if voucher.max_discount_idr is not None and voucher.max_discount_idr > 0:
            discount = min(discount, int(voucher.max_discount_idr))
    else:
        discount = int(voucher.value)

    discount = max(0, min(subtotal_idr, discount))
    return voucher, discount, None


def _activate_grant_for_order_locked(
    db: Session,
    order: Order,
    pv: TryoutPackageVersion,
    *,
    source_type: str,
    now: datetime,
) -> StudentPackageGrant:
    """Atomically activate exactly one StudentPackageGrant per settled order (PAY-05, PAY-06, PAY-07)."""
    if order.grant_id:
        existing = db.get(StudentPackageGrant, order.grant_id)
        if existing:
            return existing

    existing_by_ref = db.scalar(
        select(StudentPackageGrant).where(
            StudentPackageGrant.source_type == source_type,
            StudentPackageGrant.source_ref == order.order_no,
            StudentPackageGrant.student_id == order.student_id,
            StudentPackageGrant.package_version_id == order.package_version_id,
        )
    )
    if existing_by_ref:
        order.grant_id = existing_by_ref.id
        return existing_by_ref

    grant = StudentPackageGrant(
        student_id=order.student_id,
        package_version_id=order.package_version_id,
        source_type=source_type,
        source_ref=order.order_no,
        status="ACTIVE",
        granted_at=now,
        expires_at=now + timedelta(days=max(1, pv.access_days)),
        max_attempts=1,  # GC-07: One payment = one grant for one attempt
        used_attempts=0,
        price_snapshot_idr=int(order.total_idr),
        note=(
            f"Aktivasi otomatis pesanan {order.order_no}"
            + (f" (voucher {order.voucher_code_snapshot})" if order.voucher_code_snapshot else "")
        ),
    )
    db.add(grant)
    db.flush()
    order.grant_id = grant.id
    return grant


def _serialize_order(
    db: Session,
    order: Order,
    *,
    include_student: bool = False,
) -> dict[str, Any]:
    pv = db.get(TryoutPackageVersion, order.package_version_id)
    pkg = db.get(TryoutPackage, pv.package_id) if pv else None
    lv = db.get(Level, pv.level_id) if pv else None
    tx = db.scalar(
        select(PaymentTransaction)
        .where(PaymentTransaction.order_id == order.id)
        .order_by(PaymentTransaction.created_at.desc())
        .limit(1)
    )
    grant = db.get(StudentPackageGrant, order.grant_id) if order.grant_id else None
    refund = db.scalar(
        select(PaymentRefund)
        .where(PaymentRefund.order_id == order.id)
        .order_by(PaymentRefund.created_at.desc())
        .limit(1)
    )

    now = _utcnow()
    effective_status = order.status
    if effective_status == "PENDING" and order.expires_at <= now:
        effective_status = "EXPIRED"

    out: dict[str, Any] = {
        "order_id": str(order.id),
        "order_no": order.order_no,
        "status": effective_status,
        "package_id": str(pkg.id) if pkg else "",
        "package_code": pkg.code if pkg else "",
        "package_version_id": str(order.package_version_id),
        "package_version_no": pv.version_no if pv else 1,
        "package_title": pv.title if pv else "Paket Try Out",
        "level_code": lv.code if lv else "",
        "duration_minutes": max(1, round(pv.duration_seconds / 60)) if pv else 25,
        "access_days": pv.access_days if pv else 30,
        "subtotal_idr": int(order.subtotal_idr),
        "discount_idr": int(order.discount_idr),
        "total_idr": int(order.total_idr),
        "currency": order.currency,
        "payment_method": order.payment_method,
        "voucher_code": order.voucher_code_snapshot,
        "grant_id": str(order.grant_id) if order.grant_id else None,
        "grant_status": grant.status if grant else None,
        "grant_used_attempts": grant.used_attempts if grant else 0,
        "expires_at": order.expires_at.isoformat(),
        "paid_at": order.paid_at.isoformat() if order.paid_at else None,
        "created_at": order.created_at.isoformat(),
        "transaction": (
            {
                "id": str(tx.id),
                "provider": tx.provider,
                "provider_ref": tx.provider_ref,
                "method": tx.method,
                "amount_idr": int(tx.amount_idr),
                "status": tx.status,
                "payment_code": tx.payment_code if effective_status == "PENDING" else None,
                "paid_at": tx.paid_at.isoformat() if tx.paid_at else None,
            }
            if tx
            else None
        ),
        "refund": (
            {
                "id": str(refund.id),
                "status": refund.status,
                "amount_idr": int(refund.amount_idr),
                "reason": refund.reason,
                "created_at": refund.created_at.isoformat(),
            }
            if refund
            else None
        ),
    }
    if include_student:
        stu = db.get(StudentProfile, order.student_id)
        stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
        out["student_id"] = str(order.student_id)
        out["student_name"] = stu.full_name if stu else "-"
        out["student_email"] = stu_user.email if stu_user else None
    return out


# ---------------------------------------------------------------------------
# 1. Student Checkout, Quote, Orders & Sandbox Verification (PAY-01..PAY-11)
# ---------------------------------------------------------------------------


@router.get("/packages/{package_id}/checkout")
def student_get_package_checkout(
    package_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    pkg = db.get(TryoutPackage, package_id)
    if not pkg:
        raise HTTPException(status_code=404, detail="Paket try out tidak ditemukan.")

    pv = db.scalar(
        select(TryoutPackageVersion)
        .where(
            TryoutPackageVersion.package_id == pkg.id,
            TryoutPackageVersion.status == "PUBLISHED",
        )
        .order_by(TryoutPackageVersion.version_no.desc())
        .limit(1)
    )
    if not pv:
        raise HTTPException(
            status_code=404, detail="Paket try out ini belum dipublikasikan untuk pendaftaran."
        )
    if pv.level_id != student.level_id:
        raise HTTPException(
            status_code=422, detail="Jenjang paket try out tidak sesuai dengan jenjang profil siswa."
        )

    lv = db.get(Level, pv.level_id)
    gr = db.get(Grade, pv.grade_id)
    secs = list(
        db.scalars(
            select(PackageSection)
            .where(PackageSection.package_version_id == pv.id)
            .order_by(PackageSection.position.asc())
        ).all()
    )
    total_q = 0
    for s in secs:
        cnt = int(
            db.scalar(
                select(func.count(PackageQuestionItem.id)).where(
                    PackageQuestionItem.section_id == s.id
                )
            )
            or 0
        )
        total_q += cnt

    now = _utcnow()
    active_grant = db.scalar(
        select(StudentPackageGrant).where(
            StudentPackageGrant.student_id == student.id,
            StudentPackageGrant.package_version_id == pv.id,
            StudentPackageGrant.status == "ACTIVE",
            StudentPackageGrant.expires_at > now,
            StudentPackageGrant.used_attempts < StudentPackageGrant.max_attempts,
        )
    )

    return {
        "package_id": str(pkg.id),
        "package_version_id": str(pv.id),
        "code": pkg.code,
        "title": pv.title,
        "description": pv.description or "",
        "level_code": lv.code if lv else "",
        "grade_name": gr.name if gr else "",
        "question_count": total_q or sum(s.target_count for s in secs),
        "duration_minutes": max(1, round(pv.duration_seconds / 60)),
        "access_days": pv.access_days,
        "max_attempts": 1,
        "price_idr": int(pv.price_idr),
        "currency": "IDR",
        "access_type": pv.access_type,
        "methods": SUPPORTED_METHODS,
        "existing_active_grant_id": str(active_grant.id) if active_grant else None,
        "refund_policy_summary": (
            "Pengembalian dana dapat diajukan jika hak akses belum digunakan untuk memulai CBT. "
            "Jika ujian sudah dimulai, pengajuan melalui peninjauan tim layanan."
        ),
    }


@router.post("/checkout/quote")
def student_checkout_quote(
    payload: QuoteIn,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Read-only server price & voucher simulation — never consumes voucher quota (PAY-02, PAY-03)."""
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    _release_expired_pending_orders(db, now)

    pv = db.get(TryoutPackageVersion, payload.package_version_id)
    if not pv or pv.status != "PUBLISHED":
        raise HTTPException(status_code=404, detail="Versi paket tidak tersedia untuk checkout.")
    if pv.level_id != student.level_id:
        raise HTTPException(status_code=422, detail="Jenjang paket tidak sesuai profil siswa.")

    subtotal = int(pv.price_idr)
    voucher, discount, err = _evaluate_voucher_for_checkout(
        db,
        voucher_code=payload.voucher_code,
        subtotal_idr=subtotal,
        package_version_id=pv.id,
        student_id=student.id,
        now=now,
        lock_voucher=False,
    )
    if err:
        return {
            "valid_voucher": False,
            "voucher_code": (payload.voucher_code or "").strip().upper() or None,
            "voucher_message": err,
            "subtotal_idr": subtotal,
            "discount_idr": 0,
            "total_idr": subtotal,
            "currency": "IDR",
            "is_zero_total": subtotal == 0,
        }

    total = max(0, subtotal - discount)
    msg = None
    if voucher:
        if voucher.discount_type == "PERCENT":
            msg = f"Voucher {voucher.value}% diterapkan."
        else:
            msg = f"Potongan Rp{discount:,} diterapkan.".replace(",", ".")

    return {
        "valid_voucher": bool(voucher),
        "voucher_code": voucher.code_normalized if voucher else None,
        "voucher_title": voucher.title if voucher else None,
        "voucher_message": msg,
        "subtotal_idr": subtotal,
        "discount_idr": discount,
        "total_idr": total,
        "currency": "IDR",
        "is_zero_total": total == 0,
    }


@router.post("/orders", status_code=status.HTTP_201_CREATED)
def student_create_order(
    payload: OrderCreateIn,
    request: Request,
    idempotency_key_header: str | None = Header(default=None, alias="Idempotency-Key"),
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Idempotent order creation with atomic voucher reservation & zero-total server settlement (PAY-01..05)."""
    student = _resolve_active_student(bundle, db)
    if not payload.terms_accepted:
        raise HTTPException(
            status_code=422, detail="Setujui syarat akses dan kebijakan pengembalian terlebih dahulu."
        )

    idemp_key = (idempotency_key_header or payload.idempotency_key or str(uuid4())).strip()
    existing_order = db.scalar(
        select(Order).where(
            Order.student_id == student.id,
            Order.idempotency_key == idemp_key,
        )
    )
    if existing_order:
        return _serialize_order(db, existing_order)

    now = _utcnow()
    _release_expired_pending_orders(db, now)

    pv = db.get(TryoutPackageVersion, payload.package_version_id)
    if not pv or pv.status != "PUBLISHED":
        raise HTTPException(status_code=404, detail="Paket try out tidak tersedia untuk pembelian.")
    if pv.level_id != student.level_id:
        raise HTTPException(status_code=422, detail="Jenjang paket tidak sesuai dengan profil siswa.")

    subtotal = int(pv.price_idr)
    # Lock voucher row transactionally to enforce last-quota race protection (PAY-04)
    voucher, discount, err = _evaluate_voucher_for_checkout(
        db,
        voucher_code=payload.voucher_code,
        subtotal_idr=subtotal,
        package_version_id=pv.id,
        student_id=student.id,
        now=now,
        lock_voucher=True,
    )
    if err:
        raise HTTPException(status_code=422, detail=err)

    total = max(0, subtotal - discount)
    expires_at = now + timedelta(minutes=ORDER_TTL_MINUTES)

    order = Order(
        order_no=_generate_order_no(),
        student_id=student.id,
        package_version_id=pv.id,
        status="CREATED",
        subtotal_idr=subtotal,
        discount_idr=discount,
        total_idr=total,
        currency="IDR",
        payment_method="ZERO_TOTAL" if total == 0 else payload.payment_method,
        voucher_id=voucher.id if voucher else None,
        voucher_code_snapshot=voucher.code_normalized if voucher else None,
        idempotency_key=idemp_key,
        expires_at=expires_at,
    )
    db.add(order)
    db.flush()

    if total == 0:
        # PAY-05: Atomic zero-total checkout without calling external gateway!
        if voucher:
            db.add(
                VoucherRedemption(
                    voucher_id=voucher.id,
                    order_id=order.id,
                    student_id=student.id,
                    status="REDEEMED",
                    expires_at=expires_at,
                )
            )
        order.status = "PAID"
        order.paid_at = now
        grant = _activate_grant_for_order_locked(
            db, order, pv, source_type="VOUCHER" if voucher else "ORDER", now=now
        )
        db.add(
            AuditLog(
                actor_user_id=bundle.user.id,
                action="ORDER_PAID_ZERO_TOTAL",
                object_type="order",
                object_id=order.id,
                request_id=_req_id(request),
                event_metadata={
                    "order_no": order.order_no,
                    "subtotal_idr": subtotal,
                    "discount_idr": discount,
                    "voucher": order.voucher_code_snapshot,
                    "grant_id": str(grant.id),
                },
            )
        )
        db.commit()
        return _serialize_order(db, order)

    # PAY-01: Total > 0 -> Reserve voucher, call gateway adapter, set PENDING (NO grant yet!)
    if voucher:
        db.add(
            VoucherRedemption(
                voucher_id=voucher.id,
                order_id=order.id,
                student_id=student.id,
                status="RESERVED",
                expires_at=expires_at,
            )
        )

    gw = create_payment(
        order_no=order.order_no,
        amount_idr=total,
        method=order.payment_method,
        provider="SANDBOX",
    )
    order.status = "PENDING"
    db.add(
        PaymentTransaction(
            order_id=order.id,
            provider=gw.provider,
            provider_ref=gw.provider_ref,
            method=order.payment_method,
            amount_idr=total,
            status="PENDING",
            checkout_url=gw.checkout_url,
            payment_code=gw.payment_code,
        )
    )
    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="ORDER_CREATED_PENDING",
            object_type="order",
            object_id=order.id,
            request_id=_req_id(request),
            event_metadata={
                "order_no": order.order_no,
                "total_idr": total,
                "method": order.payment_method,
                "provider_ref": gw.provider_ref,
            },
        )
    )
    db.commit()
    return _serialize_order(db, order)


@router.get("/orders")
def student_list_my_orders(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    student = _resolve_active_student(bundle, db)
    now = _utcnow()
    _release_expired_pending_orders(db, now)
    db.commit()
    orders = list(
        db.scalars(
            select(Order)
            .where(Order.student_id == student.id)
            .order_by(Order.created_at.desc())
            .limit(50)
        ).all()
    )
    return [_serialize_order(db, o) for o in orders]


@router.get("/orders/{order_id}")
def get_order_detail(
    order_id: UUID,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    now = _utcnow()
    _release_expired_pending_orders(db, now)
    db.commit()

    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")

    is_admin = bundle.user.role.upper() in {"SUPER_ADMIN", "ADMIN"} or bool(
        {c.upper() for c in bundle.role_codes} & {"SUPER_ADMIN", "ADMIN"}
    )
    if not is_admin:
        stu = _resolve_active_student(bundle, db)
        if order.student_id != stu.id:
            raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")
    return _serialize_order(db, order, include_student=is_admin)


def _process_verified_webhook(
    db: Session,
    *,
    provider: str,
    payload_dict: dict[str, Any],
    signature: str | None,
    request_id: str,
) -> dict[str, Any]:
    """Core idempotent webhook verification & settlement state machine (PAY-06..PAY-10)."""
    prov = provider.strip().upper()
    event_id = str(payload_dict.get("event_id") or "")
    p_hash = compute_payload_hash(payload_dict)
    now = _utcnow()

    # PAY-07: Deduplicate by (provider, event_id)
    existing_ev = db.scalar(
        select(PaymentWebhookEvent).where(
            PaymentWebhookEvent.provider == prov,
            PaymentWebhookEvent.event_id == event_id,
        )
    )
    if existing_ev:
        return {
            "ack": True,
            "duplicate": True,
            "verification_status": existing_ev.verification_status,
        }

    # PAY-08: Verify HMAC signature strictly
    if not verify_webhook_signature(prov, payload_dict, signature):
        db.add(
            PaymentWebhookEvent(
                provider=prov,
                event_id=event_id,
                verification_status="REJECTED_SIGNATURE",
                payload_hash=p_hash,
                received_at=now,
                processed_at=now,
            )
        )
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Signature webhook pembayaran tidak valid.",
        )

    order_no = str(payload_dict.get("order_no") or "")
    order = db.scalar(select(Order).where(Order.order_no == order_no).with_for_update())
    if not order:
        db.add(
            PaymentWebhookEvent(
                provider=prov,
                event_id=event_id,
                verification_status="REJECTED_AMOUNT",
                payload_hash=p_hash,
                received_at=now,
                processed_at=now,
            )
        )
        db.commit()
        raise HTTPException(status_code=404, detail="Order tidak ditemukan.")

    amount_idr = int(payload_dict.get("amount_idr") or 0)
    currency = str(payload_dict.get("currency") or "IDR").upper()
    gw_status = str(payload_dict.get("status") or "").upper()
    provider_ref = str(payload_dict.get("provider_ref") or "")

    # PAY-08: Amount & currency match guard
    if amount_idr != int(order.total_idr) or currency != order.currency:
        db.add(
            PaymentWebhookEvent(
                provider=prov,
                event_id=event_id,
                order_id=order.id,
                verification_status="REJECTED_AMOUNT",
                payload_hash=p_hash,
                received_at=now,
                processed_at=now,
            )
        )
        db.commit()
        raise HTTPException(
            status_code=422, detail="Nominal atau mata uang webhook tidak cocok dengan pesanan."
        )

    tx = db.scalar(
        select(PaymentTransaction).where(
            PaymentTransaction.provider == prov,
            PaymentTransaction.provider_ref == provider_ref,
        )
    )
    redemption = db.scalar(
        select(VoucherRedemption).where(VoucherRedemption.order_id == order.id)
    )

    # PAY-10: Late settlement on EXPIRED order enters reconciliation (never auto-grants!)
    if gw_status == "SETTLED" and (order.status == "EXPIRED" or order.expires_at <= now):
        order.status = "EXPIRED"
        if redemption and redemption.status == "RESERVED":
            redemption.status = "RELEASED"
        db.add(
            PaymentWebhookEvent(
                provider=prov,
                event_id=event_id,
                order_id=order.id,
                verification_status="LATE_RECONCILE",
                payload_hash=p_hash,
                received_at=now,
                processed_at=now,
            )
        )
        db.add(
            AuditLog(
                actor_user_id=None,
                action="PAYMENT_LATE_RECONCILE",
                object_type="order",
                object_id=order.id,
                request_id=request_id,
                event_metadata={"order_no": order.order_no, "provider_ref": provider_ref},
            )
        )
        db.commit()
        return {"ack": True, "duplicate": False, "verification_status": "LATE_RECONCILE"}

    if gw_status == "SETTLED":
        if order.status != "PAID":
            order.status = "PAID"
            order.paid_at = now
            if tx:
                tx.status = "SETTLED"
                tx.paid_at = now
            if redemption and redemption.status == "RESERVED":
                redemption.status = "REDEEMED"
            pv = db.get(TryoutPackageVersion, order.package_version_id)
            assert pv is not None
            grant = _activate_grant_for_order_locked(
                db, order, pv, source_type="ORDER", now=now
            )
            db.add(
                AuditLog(
                    actor_user_id=None,
                    action="ORDER_SETTLED_GRANT_ACTIVATED",
                    object_type="order",
                    object_id=order.id,
                    request_id=request_id,
                    event_metadata={
                        "order_no": order.order_no,
                        "provider": prov,
                        "provider_ref": provider_ref,
                        "grant_id": str(grant.id),
                    },
                )
            )
    elif gw_status in {"EXPIRED", "FAILED"}:
        if order.status == "PENDING":
            order.status = gw_status
            if tx:
                tx.status = gw_status
            if redemption and redemption.status == "RESERVED":
                redemption.status = "RELEASED"

    db.add(
        PaymentWebhookEvent(
            provider=prov,
            event_id=event_id,
            order_id=order.id,
            verification_status="VERIFIED",
            payload_hash=p_hash,
            received_at=now,
            processed_at=now,
        )
    )
    db.commit()
    return {
        "ack": True,
        "duplicate": False,
        "verification_status": "VERIFIED",
        "order_status": order.status,
        "grant_id": str(order.grant_id) if order.grant_id else None,
    }


@router.post("/webhooks/payments/{provider}")
def receive_payment_webhook(
    provider: str,
    payload: WebhookIn,
    request: Request,
    x_signature: str | None = Header(default=None, alias="X-Payment-Signature"),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    return _process_verified_webhook(
        db,
        provider=provider,
        payload_dict=payload.model_dump(),
        signature=x_signature,
        request_id=_req_id(request),
    )


@router.post("/orders/{order_id}/sandbox-simulate")
def sandbox_simulate_order_webhook(
    order_id: UUID,
    payload: SandboxSimulateIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Server-signed SANDBOX webhook simulator for staging E2E testing (never available for live gateways)."""
    order = db.get(Order, order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")

    is_admin = bundle.user.role.upper() in {"SUPER_ADMIN", "ADMIN"} or bool(
        {c.upper() for c in bundle.role_codes} & {"SUPER_ADMIN", "ADMIN"}
    )
    if not is_admin:
        stu = _resolve_active_student(bundle, db)
        if order.student_id != stu.id:
            raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")

    tx = db.scalar(
        select(PaymentTransaction)
        .where(PaymentTransaction.order_id == order.id)
        .order_by(PaymentTransaction.created_at.desc())
        .limit(1)
    )
    if not tx or tx.provider != "SANDBOX":
        raise HTTPException(
            status_code=422, detail="Simulasi hanya tersedia untuk transaksi pada kanal sandbox."
        )

    webhook_body = {
        "event_id": f"sbx-evt-{order.order_no}-{payload.outcome}-{uuid4().hex[:6]}",
        "order_no": order.order_no,
        "provider_ref": tx.provider_ref,
        "amount_idr": int(order.total_idr),
        "currency": order.currency,
        "status": payload.outcome,
    }
    sig = sign_webhook_payload("SANDBOX", webhook_body)
    _process_verified_webhook(
        db,
        provider="SANDBOX",
        payload_dict=webhook_body,
        signature=sig,
        request_id=_req_id(request),
    )
    refreshed = db.get(Order, order.id)
    assert refreshed is not None
    return _serialize_order(db, refreshed, include_student=is_admin)


# ---------------------------------------------------------------------------
# 2. Admin / Finance Vouchers, Payments & Audited Refunds (PAY-12)
# ---------------------------------------------------------------------------


@router.get("/admin/vouchers")
def admin_list_vouchers(
    _: User = Depends(_require_finance_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    now = _utcnow()
    vouchers = list(
        db.scalars(select(PaymentVoucher).order_by(PaymentVoucher.created_at.desc())).all()
    )
    out: list[dict[str, Any]] = []
    for v in vouchers:
        redeemed = int(
            db.scalar(
                select(func.count(VoucherRedemption.id)).where(
                    VoucherRedemption.voucher_id == v.id,
                    VoucherRedemption.status == "REDEEMED",
                )
            )
            or 0
        )
        reserved = int(
            db.scalar(
                select(func.count(VoucherRedemption.id)).where(
                    VoucherRedemption.voucher_id == v.id,
                    VoucherRedemption.status == "RESERVED",
                    VoucherRedemption.expires_at > now,
                )
            )
            or 0
        )
        out.append(
            {
                "id": str(v.id),
                "code": v.code_normalized,
                "title": v.title,
                "discount_type": v.discount_type,
                "value": int(v.value),
                "max_discount_idr": int(v.max_discount_idr) if v.max_discount_idr is not None else None,
                "min_order_idr": int(v.min_order_idr),
                "starts_at": v.starts_at.isoformat() if v.starts_at else None,
                "ends_at": v.ends_at.isoformat() if v.ends_at else None,
                "quota": v.quota,
                "per_student_limit": v.per_student_limit,
                "redeemed_count": redeemed,
                "reserved_count": reserved,
                "remaining_quota": max(0, v.quota - redeemed - reserved),
                "active": v.active,
                "created_at": v.created_at.isoformat(),
            }
        )
    return out


@router.post("/admin/vouchers", status_code=status.HTTP_201_CREATED)
def admin_create_voucher(
    payload: VoucherCreateIn,
    request: Request,
    actor: User = Depends(_require_finance_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    norm = payload.code.strip().upper()
    if payload.discount_type == "PERCENT" and payload.value > 100:
        raise HTTPException(status_code=422, detail="Diskon persentase tidak boleh lebih dari 100%.")
    if db.scalar(select(PaymentVoucher.id).where(PaymentVoucher.code_normalized == norm)):
        raise HTTPException(status_code=409, detail=f"Kode voucher '{norm}' sudah terdaftar.")

    v = PaymentVoucher(
        code_normalized=norm,
        title=payload.title.strip(),
        discount_type=payload.discount_type,
        value=payload.value,
        max_discount_idr=payload.max_discount_idr,
        min_order_idr=payload.min_order_idr,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        quota=payload.quota,
        per_student_limit=payload.per_student_limit,
        active=payload.active,
        created_by=actor.id,
    )
    db.add(v)
    db.flush()

    for pv_id in payload.package_version_ids:
        if db.get(TryoutPackageVersion, pv_id):
            db.add(VoucherPackageScope(voucher_id=v.id, package_version_id=pv_id))

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PAYMENT_VOUCHER_CREATED",
            object_type="payment_voucher",
            object_id=v.id,
            request_id=_req_id(request),
            event_metadata={"code": norm, "discount_type": v.discount_type, "value": v.value},
        )
    )
    db.commit()
    return {
        "id": str(v.id),
        "code": v.code_normalized,
        "title": v.title,
        "discount_type": v.discount_type,
        "value": int(v.value),
        "max_discount_idr": int(v.max_discount_idr) if v.max_discount_idr is not None else None,
        "min_order_idr": int(v.min_order_idr),
        "quota": v.quota,
        "per_student_limit": v.per_student_limit,
        "redeemed_count": 0,
        "reserved_count": 0,
        "remaining_quota": v.quota,
        "active": v.active,
        "created_at": v.created_at.isoformat(),
    }


@router.patch("/admin/vouchers/{voucher_id}")
def admin_update_voucher(
    voucher_id: UUID,
    payload: VoucherUpdateIn,
    request: Request,
    actor: User = Depends(_require_finance_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    v = db.get(PaymentVoucher, voucher_id)
    if not v:
        raise HTTPException(status_code=404, detail="Voucher tidak ditemukan.")
    if payload.title is not None:
        v.title = payload.title.strip()
    if payload.quota is not None:
        v.quota = payload.quota
    if payload.per_student_limit is not None:
        v.per_student_limit = payload.per_student_limit
    if payload.ends_at is not None:
        v.ends_at = payload.ends_at
    if payload.active is not None:
        v.active = payload.active

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="PAYMENT_VOUCHER_UPDATED",
            object_type="payment_voucher",
            object_id=v.id,
            request_id=_req_id(request),
            event_metadata={"code": v.code_normalized, "active": v.active, "quota": v.quota},
        )
    )
    db.commit()
    return {"id": str(v.id), "code": v.code_normalized, "active": v.active, "quota": v.quota}


@router.get("/admin/payments")
def admin_list_payments(
    status_filter: str | None = Query(default=None, alias="status"),
    query: str | None = Query(default=None, max_length=120),
    _: User = Depends(_require_finance_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    now = _utcnow()
    _release_expired_pending_orders(db, now)
    db.commit()

    orders = list(
        db.scalars(select(Order).order_by(Order.created_at.desc()).limit(150)).all()
    )
    rows = [_serialize_order(db, o, include_student=True) for o in orders]
    if status_filter and status_filter != "ALL":
        rows = [r for r in rows if r["status"] == status_filter]
    if query and query.strip():
        ql = query.strip().lower()
        rows = [
            r
            for r in rows
            if ql in r["order_no"].lower()
            or ql in (r.get("student_name") or "").lower()
            or ql in (r.get("student_email") or "").lower()
            or ql in r["package_title"].lower()
        ]
    return rows


@router.post("/admin/orders/{order_id}/refund")
def admin_refund_order(
    order_id: UUID,
    payload: RefundRequestIn,
    request: Request,
    actor: User = Depends(_require_finance_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Audited refund (PAY-12): revokes unused grant; post-attempt goes to MANUAL_REVIEW & never deletes results."""
    order = db.scalar(select(Order).where(Order.id == order_id).with_for_update())
    if not order:
        raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")
    if order.status != "PAID":
        raise HTTPException(
            status_code=422, detail="Pengembalian dana hanya dapat diajukan untuk pesanan berstatus Lunas."
        )
    if order.total_idr <= 0:
        raise HTTPException(
            status_code=422, detail="Pesanan bernilai Rp0 tidak memiliki pembayaran untuk dikembalikan."
        )

    existing_ref = db.scalar(select(PaymentRefund).where(PaymentRefund.order_id == order.id))
    if existing_ref:
        return _serialize_order(db, order, include_student=True)

    now = _utcnow()
    grant = db.get(StudentPackageGrant, order.grant_id) if order.grant_id else None
    has_attempt = bool(
        grant
        and (
            grant.used_attempts > 0
            or db.scalar(select(CbtAttempt.id).where(CbtAttempt.grant_id == grant.id))
        )
    )
    tx = db.scalar(
        select(PaymentTransaction)
        .where(PaymentTransaction.order_id == order.id, PaymentTransaction.status == "SETTLED")
        .limit(1)
    )

    if has_attempt:
        # PAY-12: Post-attempt requires manual review; NEVER deletes CBT attempt or GC-09 results!
        order.status = "REFUND_PENDING"
        ref_row = PaymentRefund(
            order_id=order.id,
            provider_ref=tx.provider_ref if tx else None,
            amount_idr=int(order.total_idr),
            status="MANUAL_REVIEW",
            reason=payload.reason.strip(),
            approved_by=actor.id,
        )
        db.add(ref_row)
    else:
        gw_ref = gw_request_refund(
            provider=tx.provider if tx else "SANDBOX",
            provider_ref=tx.provider_ref if tx else order.order_no,
            amount_idr=int(order.total_idr),
            reason=payload.reason.strip(),
        )
        order.status = "REFUNDED"
        if grant:
            grant.status = "REVOKED"
            grant.revoked_reason = f"Dicabut otomatis karena pengembalian dana ({order.order_no})."
        ref_row = PaymentRefund(
            order_id=order.id,
            provider_ref=gw_ref["refund_ref"],
            amount_idr=int(order.total_idr),
            status="REFUNDED",
            reason=payload.reason.strip(),
            approved_by=actor.id,
            decided_at=now,
        )
        db.add(ref_row)

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="ORDER_REFUND_PROCESSED",
            object_type="order",
            object_id=order.id,
            request_id=_req_id(request),
            event_metadata={
                "order_no": order.order_no,
                "has_attempt": has_attempt,
                "refund_status": ref_row.status,
                "reason": ref_row.reason,
            },
        )
    )
    db.commit()
    return _serialize_order(db, order, include_student=True)


# ---------------------------------------------------------------------------
# 3. Voluntary Teacher / Psychologist Mentoring Requests (End-to-End SMA Step 9, E2E-07)
# ---------------------------------------------------------------------------


def _mentoring_is_unread(r: MentoringRequest) -> bool:
    if r.status == "PENDING" or r.status_changed_at is None:
        return False
    return r.student_seen_at is None or r.student_seen_at < r.status_changed_at


@router.get("/me/mentoring-requests")
def student_list_mentoring_requests(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    student = _resolve_active_student(bundle, db)
    rows = list(
        db.scalars(
            select(MentoringRequest)
            .where(MentoringRequest.student_id == student.id)
            .order_by(MentoringRequest.created_at.desc())
            .limit(30)
        ).all()
    )
    return [
        {
            "is_unread": _mentoring_is_unread(r),
            "status_changed_at": r.status_changed_at.isoformat() if r.status_changed_at else None,
            "student_seen_at": r.student_seen_at.isoformat() if r.student_seen_at else None,
            "id": str(r.id),
            "result_id": str(r.result_id) if r.result_id else None,
            "mentor_type": r.mentor_type,
            "initiated_by": r.initiated_by or "STUDENT",
            "preferred_schedule": r.preferred_schedule,
            "topic_note": r.topic_note,
            "consent_accepted": r.consent_accepted,
            "status": r.status,
            "confirmed_schedule": r.confirmed_schedule,
            "meeting_link": r.meeting_link,
            "counselor_note": r.counselor_note,
            "assigned_counselor_name": (
                getattr(db.get(User, r.assigned_user_id), "name", None)
                if r.assigned_user_id
                else None
            ),
            "student_rating": r.student_rating,
            "student_review": r.student_review,
            "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
            "session_fee_idr": r.session_fee_idr,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/me/mentoring-requests/mark-seen")
def student_mark_mentoring_seen(
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Mark every unread schedule/status update of the active student as seen."""
    student = _resolve_active_student(bundle, db)
    rows = list(
        db.scalars(
            select(MentoringRequest).where(
                MentoringRequest.student_id == student.id,
                MentoringRequest.status_changed_at.is_not(None),
            )
        ).all()
    )
    now = _utcnow()
    updated = 0
    for r in rows:
        if _mentoring_is_unread(r):
            r.student_seen_at = now
            updated += 1
    if updated:
        db.commit()
    return {"updated": updated}


@router.post("/me/mentoring-requests", status_code=status.HTTP_201_CREATED)
def student_create_mentoring_request(
    payload: MentoringCreateIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    student = _resolve_active_student(bundle, db)
    if not payload.consent_accepted:
        raise HTTPException(
            status_code=422,
            detail="Persetujuan pembagian ringkasan akademik diperlukan sebelum mengajukan bimbingan.",
        )

    req_row = MentoringRequest(
        student_id=student.id,
        result_id=payload.result_id,
        mentor_type=payload.mentor_type,
        initiated_by="STUDENT",
        preferred_schedule=payload.preferred_schedule.strip(),
        topic_note=payload.topic_note.strip(),
        consent_accepted=True,
        status="PENDING",
    )
    db.add(req_row)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="MENTORING_REQUEST_CREATED",
            object_type="mentoring_request",
            object_id=req_row.id,
            request_id=_req_id(request),
            event_metadata={"mentor_type": req_row.mentor_type, "consent_accepted": True},
        )
    )
    db.commit()
    return {
        "id": str(req_row.id),
        "result_id": str(req_row.result_id) if req_row.result_id else None,
        "mentor_type": req_row.mentor_type,
        "initiated_by": "STUDENT",
        "preferred_schedule": req_row.preferred_schedule,
        "topic_note": req_row.topic_note,
        "consent_accepted": req_row.consent_accepted,
        "status": req_row.status,
        "confirmed_schedule": req_row.confirmed_schedule,
        "meeting_link": req_row.meeting_link,
        "counselor_note": req_row.counselor_note,
        "assigned_counselor_name": None,
        "student_rating": None,
        "student_review": None,
        "reviewed_at": None,
        "session_fee_idr": None,
        "created_at": req_row.created_at.isoformat(),
    }


@router.post("/me/mentoring-requests/{request_id}/respond-offer")
def student_respond_mentoring_offer(
    request_id: UUID,
    payload: MentoringOfferResponseIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Student accepts or declines a teacher-initiated mentoring offer."""
    student = _resolve_active_student(bundle, db)
    row = db.get(MentoringRequest, request_id)
    if not row or row.student_id != student.id:
        raise HTTPException(status_code=404, detail="Tawaran bimbingan tidak ditemukan.")
    if row.status != "OFFERED":
        raise HTTPException(status_code=409, detail="Tawaran bimbingan ini sudah diproses sebelumnya.")

    now = _utcnow()
    if payload.action == "ACCEPT":
        row.status = "CONFIRMED"
        row.consent_accepted = True
        if not row.confirmed_schedule:
            row.confirmed_schedule = row.preferred_schedule
    else:
        row.status = "CANCELLED"
        if payload.student_note and payload.student_note.strip():
            row.topic_note = f"{row.topic_note}\n[Catatan siswa: {payload.student_note.strip()}]"
    row.student_seen_at = now
    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="MENTORING_OFFER_RESPONDED",
            object_type="mentoring_request",
            object_id=row.id,
            request_id=_req_id(request),
            event_metadata={"action": payload.action, "status": row.status},
        )
    )
    db.commit()
    assigned = db.get(User, row.assigned_user_id) if row.assigned_user_id else None
    return {
        "id": str(row.id),
        "status": row.status,
        "confirmed_schedule": row.confirmed_schedule,
        "meeting_link": row.meeting_link,
        "counselor_note": row.counselor_note,
        "assigned_counselor_name": assigned.name if assigned else None,
        "is_unread": False,
    }


@router.post("/me/mentoring-requests/{request_id}/review")
def student_review_mentoring(
    request_id: UUID,
    payload: MentoringReviewIn,
    request: Request,
    bundle: AuthBundle = Depends(get_full_scope_bundle),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Student submits 1-5 star rating & feedback after a COMPLETED mentoring session."""
    student = _resolve_active_student(bundle, db)
    row = db.get(MentoringRequest, request_id)
    if not row or row.student_id != student.id:
        raise HTTPException(status_code=404, detail="Sesi bimbingan tidak ditemukan.")
    if row.status != "COMPLETED":
        raise HTTPException(
            status_code=422,
            detail="Ulasan hanya dapat dikirim setelah sesi bimbingan dinyatakan selesai oleh guru.",
        )

    now = _utcnow()
    row.student_rating = payload.rating
    row.student_review = payload.review.strip()
    row.reviewed_at = now
    row.student_seen_at = now
    db.add(
        AuditLog(
            actor_user_id=bundle.user.id,
            action="MENTORING_REVIEW_SUBMITTED",
            object_type="mentoring_request",
            object_id=row.id,
            request_id=_req_id(request),
            event_metadata={"rating": row.student_rating},
        )
    )
    db.commit()
    return {
        "id": str(row.id),
        "student_rating": row.student_rating,
        "student_review": row.student_review,
        "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None,
    }


@router.get("/admin/mentoring-requests")
def admin_list_mentoring_requests(
    _: User = Depends(_require_counselor_or_admin),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    from app.models.cbt_attempts import CbtAttempt
    from app.models.results_evaluation import AttemptResult
    from app.models.study_planner import StudentGoal

    rows = list(
        db.scalars(
            select(MentoringRequest).order_by(MentoringRequest.created_at.desc()).limit(100)
        ).all()
    )
    out: list[dict[str, Any]] = []
    for r in rows:
        stu = db.get(StudentProfile, r.student_id)
        stu_user = db.get(User, stu.user_id) if stu and stu.user_id else None
        assigned = db.get(User, r.assigned_user_id) if r.assigned_user_id else None
        goal = db.scalar(select(StudentGoal).where(StudentGoal.student_id == r.student_id))
        latest_res = (
            db.get(AttemptResult, r.result_id)
            if r.result_id
            else db.scalar(
                select(AttemptResult)
                .join(CbtAttempt, AttemptResult.attempt_id == CbtAttempt.id)
                .where(
                    CbtAttempt.student_id == r.student_id,
                    AttemptResult.is_current.is_(True),
                    AttemptResult.state == "READY",
                )
                .order_by(AttemptResult.created_at.desc())
                .limit(1)
            )
        )
        target_label = None
        if goal and goal.exploration_mode == "TARGETED" and goal.target_program_label:
            target_label = (
                f"{goal.target_program_label} — {goal.target_institution_name}"
                if goal.target_institution_name
                else goal.target_program_label
            )

        out.append(
            {
                "id": str(r.id),
                "student_id": str(r.student_id),
                "student_name": stu.full_name if stu else "-",
                "student_email": stu_user.email if stu_user else None,
                "result_id": str(r.result_id) if r.result_id else None,
                "latest_score": float(latest_res.score) if latest_res and latest_res.score is not None else None,
                "target_program_label": target_label or "Eksplorasi Jurusan",
                "mentor_type": r.mentor_type,
                "initiated_by": r.initiated_by or "STUDENT",
                "preferred_schedule": r.preferred_schedule,
                "topic_note": r.topic_note,
                "consent_accepted": r.consent_accepted,
                "status": r.status,
                "confirmed_schedule": r.confirmed_schedule,
                "meeting_link": r.meeting_link,
                "counselor_note": r.counselor_note,
                "assigned_counselor_name": assigned.name if assigned else None,
                "student_rating": r.student_rating,
                "student_review": r.student_review,
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
                "session_fee_idr": r.session_fee_idr,
                "created_at": r.created_at.isoformat(),
            }
        )
    return out


@router.post("/admin/mentoring-requests/offer", status_code=status.HTTP_201_CREATED)
def admin_offer_mentoring(
    payload: MentoringOfferIn,
    request: Request,
    actor: User = Depends(_require_counselor_or_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Proactive teacher/counselor offer to a student needing attention -> triggers student notification."""
    stu = db.get(StudentProfile, payload.student_id)
    if not stu:
        raise HTTPException(status_code=404, detail="Profil siswa tidak ditemukan.")

    now = _utcnow()
    row = MentoringRequest(
        student_id=stu.id,
        result_id=None,
        mentor_type=payload.mentor_type,
        initiated_by="TEACHER",
        preferred_schedule=payload.proposed_schedule.strip(),
        confirmed_schedule=payload.proposed_schedule.strip(),
        topic_note=payload.topic_note.strip(),
        meeting_link=(payload.meeting_link or "").strip() or None,
        counselor_note=(payload.counselor_note or "").strip() or None,
        consent_accepted=True,
        status="OFFERED",
        assigned_user_id=actor.id,
        status_changed_at=now,
    )
    db.add(row)
    db.flush()
    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="MENTORING_OFFER_SENT",
            object_type="mentoring_request",
            object_id=row.id,
            request_id=_req_id(request),
            event_metadata={"student_id": str(stu.id), "proposed_schedule": row.confirmed_schedule},
        )
    )
    db.commit()
    stu_user = db.get(User, stu.user_id) if stu.user_id else None
    return {
        "id": str(row.id),
        "student_id": str(stu.id),
        "student_name": stu.full_name,
        "student_email": stu_user.email if stu_user else None,
        "mentor_type": row.mentor_type,
        "initiated_by": "TEACHER",
        "preferred_schedule": row.preferred_schedule,
        "confirmed_schedule": row.confirmed_schedule,
        "topic_note": row.topic_note,
        "meeting_link": row.meeting_link,
        "counselor_note": row.counselor_note,
        "status": row.status,
        "assigned_counselor_name": actor.name,
        "created_at": row.created_at.isoformat(),
    }


@router.patch("/admin/mentoring-requests/{request_id}")
def admin_update_mentoring_request(
    request_id: UUID,
    payload: MentoringStatusIn,
    request: Request,
    actor: User = Depends(_require_counselor_or_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    row = db.get(MentoringRequest, request_id)
    if not row:
        raise HTTPException(status_code=404, detail="Permintaan bimbingan tidak ditemukan.")
    before = (row.status, row.confirmed_schedule, row.meeting_link, row.counselor_note)
    row.status = payload.status
    row.assigned_user_id = actor.id
    if payload.confirmed_schedule is not None:
        row.confirmed_schedule = payload.confirmed_schedule.strip() or None
    if payload.meeting_link is not None:
        row.meeting_link = payload.meeting_link.strip() or None
    if payload.counselor_note is not None:
        row.counselor_note = payload.counselor_note.strip() or None
    if row.status == "COMPLETED" and row.session_fee_idr is None:
        row.session_fee_idr = (
            PROPOSAL_PSYCHOLOGIST_SESSION_FEE_IDR
            if row.mentor_type == "PSYCHOLOGIST"
            else PROPOSAL_TEACHER_SESSION_FEE_IDR
        )
    after = (row.status, row.confirmed_schedule, row.meeting_link, row.counselor_note)
    if after != before and row.status != "PENDING":
        # New student-facing update -> shows up as an unread notification.
        row.status_changed_at = _utcnow()

    db.add(
        AuditLog(
            actor_user_id=actor.id,
            action="MENTORING_REQUEST_UPDATED",
            object_type="mentoring_request",
            object_id=row.id,
            request_id=_req_id(request),
            event_metadata={
                "status": row.status,
                "confirmed_schedule": row.confirmed_schedule,
                "session_fee_idr": row.session_fee_idr,
            },
        )
    )
    db.commit()
    return {
        "id": str(row.id),
        "status": row.status,
        "confirmed_schedule": row.confirmed_schedule,
        "meeting_link": row.meeting_link,
        "counselor_note": row.counselor_note,
        "assigned_counselor_name": actor.name,
        "session_fee_idr": row.session_fee_idr,
    }


@router.get("/guru/earnings")
def guru_earnings_summary(
    actor: User = Depends(_require_counselor_or_admin),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    """Proposal-aligned honor & student review summary for Guru/Psikolog (and global view for Admin)."""
    from app.models.question_bank import QuestionBankItem, QuestionVersion
    from app.models.academic import Subject

    is_admin = actor.role.upper() in {"SUPER_ADMIN", "ADMIN"}
    is_psych = actor.role.upper() == "PSIKOLOG"

    m_stmt = select(MentoringRequest).order_by(MentoringRequest.updated_at.desc())
    if not is_admin:
        m_stmt = m_stmt.where(MentoringRequest.assigned_user_id == actor.id)
    m_rows = list(db.scalars(m_stmt).all())

    completed_sessions = [r for r in m_rows if r.status == "COMPLETED"]
    confirmed_sessions = [r for r in m_rows if r.status == "CONFIRMED"]
    mentoring_earnings_idr = sum(
        (
            r.session_fee_idr
            if r.session_fee_idr is not None
            else (
                PROPOSAL_PSYCHOLOGIST_SESSION_FEE_IDR
                if r.mentor_type == "PSYCHOLOGIST"
                else PROPOSAL_TEACHER_SESSION_FEE_IDR
            )
        )
        for r in completed_sessions
    )

    rated = [r for r in completed_sessions if r.student_rating is not None]
    avg_rating = (
        round(sum(r.student_rating or 0 for r in rated) / len(rated), 2) if rated else None
    )
    rating_breakdown = {str(star): sum(1 for r in rated if r.student_rating == star) for star in range(5, 0, -1)}

    reviews_out: list[dict[str, Any]] = []
    feedback_bonus_idr = 0
    for r in completed_sessions[:30]:
        stu = db.get(StudentProfile, r.student_id)
        fee = (
            r.session_fee_idr
            if r.session_fee_idr is not None
            else (
                PROPOSAL_PSYCHOLOGIST_SESSION_FEE_IDR
                if r.mentor_type == "PSYCHOLOGIST"
                else PROPOSAL_TEACHER_SESSION_FEE_IDR
            )
        )
        bonus_fee, bonus_label = _compute_feedback_bonus(r.student_rating)
        reviews_out.append(
            {
                "id": str(r.id),
                "student_name": stu.full_name if stu else "-",
                "mentor_type": r.mentor_type,
                "confirmed_schedule": r.confirmed_schedule or r.preferred_schedule,
                "topic_note": r.topic_note,
                "student_rating": r.student_rating,
                "student_review": r.student_review,
                "reviewed_at": r.reviewed_at.isoformat() if r.reviewed_at else None,
                "session_fee_idr": fee,
                "bonus_fee_idr": bonus_fee,
                "bonus_label": bonus_label,
            }
        )
    for r in completed_sessions:
        b_fee, _ = _compute_feedback_bonus(r.student_rating)
        feedback_bonus_idr += b_fee

    # Question contributions authored by this teacher (Rp60.000 per published question per Proposal Slide 9)
    latest_sub = (
        select(
            QuestionVersion.question_id,
            func.max(QuestionVersion.version_no).label("max_ver"),
        )
        .group_by(QuestionVersion.question_id)
        .subquery()
    )
    q_stmt = (
        select(QuestionVersion, QuestionBankItem)
        .join(QuestionBankItem, QuestionBankItem.id == QuestionVersion.question_id)
        .join(
            latest_sub,
            (QuestionVersion.question_id == latest_sub.c.question_id)
            & (QuestionVersion.version_no == latest_sub.c.max_ver),
        )
        .where(QuestionBankItem.created_by == actor.id)
        .order_by(QuestionVersion.updated_at.desc())
    )
    q_rows = list(db.execute(q_stmt).all())
    published_q = [qv for qv, _ in q_rows if qv.status == "PUBLISHED"]
    in_review_q = [qv for qv, _ in q_rows if qv.status == "IN_REVIEW"]
    draft_q = [qv for qv, _ in q_rows if qv.status in {"DRAFT", "REVISION_REQUIRED"}]
    question_earnings_idr = len(published_q) * PROPOSAL_QUESTION_FEE_IDR

    subj_map = {s.id: s.name for s in db.scalars(select(Subject)).all()}
    level_map = {lv.id: lv.code for lv in db.scalars(select(Level)).all()}
    q_contributions = [
        {
            "id": str(qi.id),
            "code": qi.code,
            "subject_name": subj_map.get(qv.subject_id, qv.subject_id),
            "level_code": level_map.get(qv.level_id, "-"),
            "status": qv.status,
            "fee_idr": PROPOSAL_QUESTION_FEE_IDR if qv.status == "PUBLISHED" else 0,
            "updated_at": qv.updated_at.isoformat(),
        }
        for qv, qi in q_rows[:30]
    ]

    return {
        "counselor_name": actor.name,
        "role": actor.role,
        "mentoring_rate_idr": (
            PROPOSAL_PSYCHOLOGIST_SESSION_FEE_IDR if is_psych else PROPOSAL_TEACHER_SESSION_FEE_IDR
        ),
        "question_fee_idr": PROPOSAL_QUESTION_FEE_IDR,
        "completed_sessions_count": len(completed_sessions),
        "upcoming_sessions_count": len(confirmed_sessions),
        "mentoring_earnings_idr": mentoring_earnings_idr,
        "feedback_bonus_idr": feedback_bonus_idr,
        "published_questions_count": len(published_q),
        "in_review_questions_count": len(in_review_q),
        "draft_questions_count": len(draft_q),
        "question_earnings_idr": question_earnings_idr,
        "total_earnings_idr": mentoring_earnings_idr + feedback_bonus_idr + question_earnings_idr,
        "average_rating": avg_rating,
        "total_reviews": len(rated),
        "rating_breakdown": rating_breakdown,
        "reviews": reviews_out,
        "question_contributions": q_contributions,
    }
