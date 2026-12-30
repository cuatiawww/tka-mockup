"""GC-00 Public Landing Page, Package Catalog & Anonymous Funnel Analytics endpoints."""

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

router = APIRouter(tags=["public-landing"])


class PublicPackageItem(BaseModel):
    id: str
    slug: str
    level_code: Literal["SD", "SMP", "SMA"]
    level_label: str
    name: str
    short_description: str
    subjects: list[str]
    question_count: int
    duration_minutes: int
    price_idr: int
    price_unit: str
    price_note: str
    requires_guardian_registration: bool
    status: Literal["PUBLISHED"] = "PUBLISHED"


class PublicLandingResponse(BaseModel):
    hero: dict[str, str]
    levels: list[dict[str, str]]
    how_it_works: list[dict[str, str]]
    voucher_banner: dict[str, str]
    faq: list[dict[str, str]]
    feature_flags: dict[str, bool]


class AnalyticsEventRequest(BaseModel):
    event_name: Literal[
        "landing_view",
        "level_selected",
        "package_viewed",
        "package_selected",
        "cta_register_clicked",
        "cta_packages_clicked",
    ]
    level_code: Literal["SD", "SMP", "SMA"] | None = None
    package_slug: str | None = Field(default=None, max_length=80)
    anonymous_session_id: str | None = Field(default=None, max_length=80)
    campaign_code: str | None = Field(default=None, max_length=64)


PUBLIC_PACKAGES: list[PublicPackageItem] = [
    PublicPackageItem(
        id="exam-sd-1",
        slug="try-out-tka-sd-paket-pengenalan",
        level_code="SD",
        level_label="SD / MI",
        name="Try Out TKA SD — Literasi & Numerasi",
        short_description="Simulasi TKA tingkat Sekolah Dasar untuk mengenali kemampuan literasi dan numerasi anak dengan pendampingan orang tua.",
        subjects=["Matematika SD", "Bahasa Indonesia SD"],
        question_count=20,
        duration_minutes=45,
        price_idr=20000,
        price_unit="per tes",
        price_note="Harga usulan • 2 mata pelajaran wajib SD",
        requires_guardian_registration=True,
    ),
    PublicPackageItem(
        id="exam-smp-1",
        slug="try-out-tka-smp-literasi-numerasi",
        level_code="SMP",
        level_label="SMP / MTs",
        name="Try Out TKA SMP — Literasi & Numerasi",
        short_description="Latihan TKA berwaktu untuk siswa SMP guna memetakan kesiapan materi utama dan arah lanjut ke SMA/SMK.",
        subjects=["Matematika SMP", "Bahasa Indonesia SMP"],
        question_count=30,
        duration_minutes=60,
        price_idr=20000,
        price_unit="per tes",
        price_note="Harga usulan • 2 mata pelajaran wajib SMP",
        requires_guardian_registration=False,
    ),
    PublicPackageItem(
        id="exam-sma-1",
        slug="try-out-tka-sma-paket-diagnostik",
        level_code="SMA",
        level_label="SMA / SMK",
        name="Try Out TKA SMA — Mapel Wajib & Pilihan",
        short_description="Simulasi TKA komprehensif mencakup 3 mata pelajaran wajib dan mata pelajaran pilihan dengan skor per kompetensi serta pembahasan.",
        subjects=["Matematika Wajib", "Bahasa Indonesia", "Bahasa Inggris", "Mapel Pilihan"],
        question_count=40,
        duration_minutes=90,
        price_idr=25000,
        price_unit="per tes",
        price_note="Harga usulan • 3 mapel wajib + 2 pilihan",
        requires_guardian_registration=False,
    ),
]


@router.get("/public/packages", response_model=list[PublicPackageItem])
def get_public_packages(
    level: Literal["SD", "SMP", "SMA"] | None = Query(default=None),
) -> list[PublicPackageItem]:
    if level is None:
        return PUBLIC_PACKAGES
    return [pkg for pkg in PUBLIC_PACKAGES if pkg.level_code == level]


@router.get("/public/landing", response_model=PublicLandingResponse)
def get_public_landing() -> PublicLandingResponse:
    return PublicLandingResponse(
        hero={
            "headline": "Siap TKA, Lebih Percaya Diri.",
            "subheadline": "Try out TKA untuk SD, SMP, dan SMA. Kenali kemampuanmu, baca hasil per kompetensi, dan belajar lebih terarah.",
            "primary_cta_label": "Daftar Gratis",
            "primary_cta_route": "/register",
            "secondary_cta_label": "Lihat Paket",
            "secondary_cta_route": "#paket-try-out",
            "helper_note": "Daftar tanpa biaya. Pilih paket sesuai kebutuhan.",
        },
        levels=[
            {
                "code": "SD",
                "title": "SD",
                "description": "Try out TKA tingkat Sekolah Dasar dengan pendampingan orang tua.",
                "cta_label": "Lihat paket",
                "register_route": "/register?jenjang=SD",
            },
            {
                "code": "SMP",
                "title": "SMP",
                "description": "Try out TKA tingkat Sekolah Menengah Pertama untuk memetakan kompetensi.",
                "cta_label": "Lihat paket",
                "register_route": "/register?jenjang=SMP",
            },
            {
                "code": "SMA",
                "title": "SMA",
                "description": "Try out TKA tingkat Sekolah Menengah Atas mencakup mapel wajib dan pilihan.",
                "cta_label": "Lihat paket",
                "register_route": "/register?jenjang=SMA_SMK",
            },
        ],
        how_it_works=[
            {"step": "1", "title": "Daftar gratis", "description": "Buat akun Garuda Cerdas tanpa biaya."},
            {"step": "2", "title": "Pilih paket", "description": "Tentukan jenjang dan paket try out."},
            {"step": "3", "title": "Bayar / pakai voucher", "description": "Lakukan pembayaran atau gunakan voucher saat checkout."},
            {"step": "4", "title": "Kerjakan try out", "description": "Ikuti tes berwaktu sesuai paket yang dipilih."},
            {"step": "5", "title": "Lihat hasil", "description": "Cek skor per kompetensi, pembahasan, dan lanjutkan latihan."},
        ],
        voucher_banner={
            "title": "Punya voucher?",
            "body": "Gunakan kode voucher sekolah atau voucher promo saat checkout sesuai kuota dan masa berlaku.",
        },
        faq=[
            {
                "question": "Apakah mendaftar di Garuda Cerdas gratis?",
                "answer": "Ya, pendaftaran akun di Garuda Cerdas gratis tanpa biaya. Kamu hanya perlu memilih paket atau memasukkan voucher ketika ingin mengerjakan try out berbayar.",
            },
            {
                "question": "Siapa yang mendaftarkan akun untuk siswa SD?",
                "answer": "Untuk jenjang SD, akun dibuat dan dikelola melalui orang tua/wali terlebih dahulu. Anak tidak memerlukan email atau kata sandi sendiri, dan orang tua dapat mendampingi profil belajar anak dari satu akun.",
            },
            {
                "question": "Bagaimana cara menggunakan voucher try out?",
                "answer": "Jika kamu memiliki kode voucher dari sekolah mitra atau program resmi Garuda Cerdas, masukkan kode tersebut pada halaman checkout paket untuk menerapkan potongan sesuai ketentuan kuota dan masa berlaku.",
            },
            {
                "question": "Kapan hasil try out dan pembahasan tampil?",
                "answer": "Setelah kamu menyelesaikan try out dan mengirim jawaban, skor akhir, rincian per kompetensi, serta pembahasan soal dapat langsung dilihat di menu Riwayat & Hasil.",
            },
        ],
        feature_flags={
            "ai_practice_enabled": True,
            "ability_profile_enabled": True,
            "voucher_checkout_enabled": True,
        },
    )


@router.post("/analytics/events")
def record_anonymous_analytics_event(payload: AnalyticsEventRequest) -> dict[str, str]:
    """Allowlisted anonymous marketing funnel event endpoint (strictly zero PII)."""
    return {
        "status": "accepted",
        "event_name": payload.event_name,
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }
