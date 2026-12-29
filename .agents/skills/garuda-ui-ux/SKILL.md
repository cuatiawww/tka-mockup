---
name: garuda-ui-ux
description: "Garuda Cerdas UI/UX & Design System skill. Gunakan setiap kali merancang, membuat, atau merapikan halaman, komponen, formulir, dashboard, warna, layout responsif, animasi karakter, dan label teks antarmuka di proyek Garuda Cerdas."
---

# Garuda Cerdas — Skill UI/UX & Design System

Gunakan panduan ini untuk setiap pekerjaan desain atau perubahan antarmuka di `frontend/`.

## 1. Aturan Wajib Copywriting & Labeling (Zero System Jargon)

Antarmuka harus terasa seperti produk produksi yang matang, bersih, dan ramah bagi siswa, orang tua, dan guru.

- **DILARANG KERAS** menampilkan bahasa sistem internal, status debug, mode lokal/preview, nama teknologi/database, atau kode enum mentah di teks yang dilihat pengguna:
  - Jangan pernah tampilkan: `Mode Preview Lokal`, `Auto-Sync DB`, `Auto-Sync PostgreSQL`, `Tersambung PostgreSQL API`, `Mode Demo`, `Mockup`, `localStorage`, `Argon2id`, `Format E.164`, `TERMS-v1.0-2026`, `(CORE)`, `PENDING_CONSENT`, `PENDING_VERIFICATION`, `ACTIVE`.
- Gunakan selalu label bahasa Indonesia yang alami dan langsung dipahami:
  - `PENDING_CONSENT` → `Menunggu Persetujuan Orang Tua`
  - `ACTIVE` → `Aktif`
  - `pemrosesan data inti (CORE)` → `pemrosesan data belajar` / `pemrosesan data pendidikan anak`
  - Footer publik → `© 2026 Garuda Cerdas • Platform Try Out TKA Indonesia`

## 2. Aturan Tata Letak Bersih (Anti Nested-Card & Anti Badge Clutter)

- **Maksimal 1 lapisan card:** Form utama atau matriks tabel boleh menggunakan 1 permukaan putih bersih (`bg-white rounded-3xl shadow-[0_8px_30px_rgba(15,23,42,0.05)]`).
- **Jangan membungkus semuanya dengan border/card:**
  - Kolom pendamping (ilustrasi maskot, karakter sekolah, daftar langkah, checklist keamanan) diletakkan **langsung di atas kanvas** tanpa card border dan tanpa kotak kecil di dalamnya.
  - Checkbox persetujuan dan teks bantuan tidak perlu dibungkus kotak ber-border.
  - Ringkasan data gunakan pemisah tipis (`divide-y divide-[#F1F5F9]`), bukan kotak di dalam kotak.
- **Minimalkan badge/pil dekoratif:** Hanya tampilkan badge jika benar-benar fungsional (jenjang, status penting, atau nilai). Jangan menaruh badge status sistem di navbar/header.

## 3. Palet Warna Resmi Garuda Cerdas

- **Brand Crimson:** `#B91C1C` (primary CTA, active step), `#991B1B` (hover), `#FFF6F6` / `#FEF2F2` (soft blush canvas), `#FECACA` / `#F1E4E4` (soft border).
- **Accent Gold:** `#D97706` / `#F59E0B` (waiting/warning), `#FFFBEB` (soft tint).
- **Success Emerald:** `#0F766E` / `#10B981` (completed/active), `#ECFDF5` (soft tint).
- **Neutral Slate:** `#0F172A` (headings & dark CMS sidebar), `#334155` / `#475569` (body), `#64748B` / `#94A3B8` (muted), `#F8FAFC` / `#FFFFFF` (surfaces), `#CBD5E1` / `#E2E8F0` (inputs & borders).

## 4. Standar Auto-Responsive (Wajib Dicek di Semua Ukuran)

- **Header:** Gunakan container `max-w-6xl mx-auto` dengan `shrink-0 whitespace-nowrap`; jangan sampai tautan header terpotong di `1024px` maupun `390px`.
- **Root wrapper:** Selalu gunakan `overflow-x-hidden` agar tidak pernah muncul horizontal scroll.
- **Grid adaptif:**
  - Mobile (`375px–639px`): `grid-cols-1`, tap target minimal `44px–48px` (`min-h-[46px]`).
  - Tablet (`640px–1023px`): `sm:grid-cols-2`, stepper `flex-wrap`.
  - Desktop (`1024px–1440px+`): `lg:grid-cols-12` dengan `items-center` agar kolom kiri & kanan selalu serasi secara vertikal.
  - Widescreen (`1920×1080`): Dashboard LMS & CMS memakai kanvas fluid penuh (hindari `max-w-5xl` sempit yang menyisakan ruang kosong berlebihan di kiri/kanan).

## 5. Diferensiasi Peran & Aset Visual

- **Auth / Registrasi:** Gradasi hangat `from-[#FFF6F6] via-[#FFFBFB] to-white`, maskot `GarudaMascot`, karakter sekolah (`/assets/characters/student-{sd,smp,sma}.svg`), dan animasi Lottie lokal (`/assets/lottie/*.json`).
- **Portal Siswa (`/lms/*`):** `StudentShell` cerah ramah siswa; CBT `/lms/ujian/[examId]` fokus 1 halaman tanpa sidebar; hasil ujian `/lms/hasil/[attemptId]` memakai tab interaktif.
- **Panel Admin/Guru (`/cms/*`):** `AdminShell` sidebar gelap `#0F172A`, halaman daftar wajib berbentuk **Matriks + Filter + `PaginationBar`**, detail & editor di halaman terpisah.
- **Keamanan DOM:** Jangan pernah menaruh `<LottieBadge />` di dalam tag `<p>` (gunakan `<div>` atau `<span>`) agar tidak memicu error hydration React.

## 6. Checklist Verifikasi Sebelum Selesai

1. Pastikan tidak ada istilah teknis/debug/preview yang bocor ke teks UI.
2. Pastikan tidak ada nested card atau border list yang tidak perlu.
3. Jalankan `npm run build` di `frontend/`.
4. Verifikasi tampilan di browser minimal pada desktop (`1440×900`), laptop (`1024×768`), dan mobile (`390×844`) dengan 0 error console dan 0 horizontal overflow.
