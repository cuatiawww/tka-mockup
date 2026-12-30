# Progress & Status Pengerjaan — Garuda Cerdas

Dokumen ini mencatat seluruh pekerjaan yang sudah diselesaikan, posisi proyek saat ini (*current state*), hasil verifikasi teknis, serta rencana pengerjaan tahap berikutnya.

> **Terakhir diperbarui:** 30 Desember 2026  
> **Posisi Proyek Saat Ini:** **GC-00 (Landing Page), GC-01 (Registrasi), GC-02 (Auth & Access Management), GC-03 (Dashboard Siswa), Logo & Aset Resmi, serta Staging HTTPS Live di `https://staging.garudacerdas.id` Selesai!** → Menuju modul berikutnya (GC-04+ Master Data/Katalog/Checkout/CBT Backend).

---

## Ringkasan Posisi Saat Ini

| Area | Status | Ringkasan |
| --- | --- | --- |
| **UI/UX, Brand & Aset Resmi** | ✅ Selesai | Logo resmi transparan, favicon, 5 ikon GIF animasi (`prefers-reduced-motion` fallback PNG), 3 ikon jenjang, 8 pose maskot kontekstual, karakter 3D SD/SMP/SMA, 0 jargon sistem, 0 tombol demo. |
| **GC-00 Landing Page & Sales Funnel** | ✅ Selesai & Live | Landing 1 halaman (`/`), pilih jenjang, 5 langkah cara kerja (GIF animasi), katalog & modal paket transparan, voucher strip, FAQ accordion, API `/public/packages`, `/public/landing`, `/analytics/events`. |
| **GC-01 Modul Registrasi (FTS v0.2)** | ✅ Selesai & Live | 15 tabel PostgreSQL (`0002_registration_module`), 12 endpoint FastAPI, wizard multi-tahap (SD via wali, SMP/SMA, verifikasi email, undangan & persetujuan wali). |
| **GC-02 Authentication & Access Management** | ✅ Selesai & Live | Migrasi `0003_auth_access_management`, cookie sesi opaque `HttpOnly` + CSRF double-submit, 11 endpoint auth/RBAC, lupa/reset password, portal orang tua `/guardian/dashboard` + switch konteks anak SD, halaman gate status akun. |
| **GC-03 Dashboard Siswa** | ✅ Selesai & Live | Sidebar 6 menu + mobile accessible drawer, tampilan siswa aktif & empty state siswa baru (tanpa skor nol palsu), sub-halaman `/lms/paket`, `/lms/latihan-ai`, `/lms/akun`, API `/student/dashboard`. |
| **CMS Admin & Guru (`/cms`)** | ✅ Selesai (Frontend + Seed DB) | Dashboard chart interaktif, Matriks Bank Soal/Paket Ujian/Siswa dengan filter & pagination, editor halaman terpisah, manajemen akun & kelas, Panduan CMS. |
| **VPS Staging & Auto-Migration** | ✅ Live HTTPS | Hostinger KVM 4 (`/opt/projects/tka-garuda-cerdas`), PostgreSQL 16 persisten, Caddy HTTPS otomatis di `https://staging.garudacerdas.id`, auto `alembic upgrade head` + idempotent seed. |
| **Unit Testing & Build Frontend** | ✅ Lulus | 7/7 unit test Vitest lulus, Next.js 16.5.3 build 35/35 route bersih, 0 error TypeScript/hydration. |

---

## Linimasa Pekerjaan yang Sudah Dilakukan

### Fase 0 — Inisialisasi Proyek (23 Desember 2026)
- Bootstrap proyek **Next.js 16.5.3** (App Router, Turbopack, React 19, TypeScript 5, Tailwind CSS 4) pada commit `db7a1af`.

### Fase 1 — Pembangunan Prototype Aplikasi TKA Mockup (23 Desember 2026)
Diselesaikan pada commit `52e52ea` (*feat: build TKA Mockup CMS, LMS CBT, AI adaptive diagnostics, and image questions*):

1. **Design System & Shell Navigasi**
   - Menyusun panduan visual di `DESIGN.md` (palet Royal Academic Blue `#1D4ED8`, Warm Sunset Coral `#C2410C`, Fresh Emerald Teal `#0F766E`, kontras WCAG AA).
   - Membangun `AppShell` dengan navigasi berbasis peran (*role-based*), sidebar kiri collapsible (`Ctrl+B`), panel kanan riwayat/aktivitas collapsible + onboarding 3 langkah bagi murid baru, serta fitur *Quick Demo Role Switcher* & *Reset JSON*.
2. **Autentikasi & Manajemen Akun (Client-side Store)**
   - Halaman `/login` (email/password + tombol login cepat akun demo) dan `/register` (pendaftaran murid dengan NISN, jenjang, kelas, dan mapel pilihan).
   - 3 peran aktif: `super_admin`, `guru`, dan `murid` beserta 4 akun seed demo (`superadmin@tkamockup.id`, `guru@tkamockup.id`, `siswa@tkamockup.id`, `dimas@tkamockup.id`).
3. **CMS (Ruang Kerja Guru & Super Admin)**
   - `/cms`: Ringkasan metrik bank soal, paket ujian, dan aktivitas siswa.
   - `/cms/bank-soal`: CRUD soal lengkap untuk 3 jenjang (`SD`, `SMP`, `SMA_SMK`), 10 mata pelajaran, 3 bentuk soal (`pg`, `pgk_mcma`, `pgk_kategori`), upload/kompresi gambar WebP/SVG pada soal & opsi (`ImageFieldInput`), filter multi-kriteria, serta **Import & Export JSON**.
   - `/cms/paket-ujian`: CRUD paket ujian, pemilihan butir soal, pengaturan durasi, dan status `published`/`draft`.
   - `/cms/siswa`: Monitoring profil diagnostik AI dan performa per murid.
   - `/cms/pengguna`: Manajemen akun (tambah akun, ubah peran, aktif/nonaktifkan akun) khusus `super_admin`.
4. **LMS & Mesin Ujian CBT (Portal Murid)**
   - `/lms`: Beranda tryout & daftar paket ujian yang tersedia sesuai jenjang.
   - `/lms/ujian/[examId]`: Sesi CBT dengan hitung mundur timer, pelacakan waktu per soal, auto-save draft ke `localStorage`, penanda ragu-ragu, pengatur ukuran font (`sm`/`md`/`lg`), modal zoom gambar, navigasi nomor soal responsif, *Quick Demo Fill*, dan animasi transparan 3 tahap analisis AI saat submit.
   - `/lms/hasil/[attemptId]`: Rapor skor mentah & terbobot, predikat TKA (`Istimewa`/`Baik`/`Memadai`/`Kurang`), breakdown subtopik, pratinjau & peluncuran langsung paket latihan adaptif AI, serta pembahasan per soal (filter Semua/Salah/Benar).
   - `/lms/profil-ai`: Profil diagnostik AI komprehensif (skor kesiapan, breakdown mapel, level kognitif, format soal, delta progres antar-sesi, narasi bahasa Indonesia, dan rencana aksi belajar).
   - `/lms/riwayat`: Arsip seluruh riwayat percobaan ujian murid.
5. **AI Adaptive Diagnostics Engine & Data Seed**
   - `ai-engine.ts`: Penilaian otomatis dengan bobot kesulitan (`mudah` 1.0, `sedang` 1.25, `sulit` 1.5) & level kognitif (`pemahaman` 1.0, `aplikasi` 1.15, `penalaran` 1.3), *partial credit* untuk PGK MCMA & PGK Kategori, faktor keterbaruan (*recency factor* `1.4x`), dan algoritma komposisi paket latihan adaptif (~70% remediasi subtopik terlemah, urutan `mudah → sedang → sulit`, prioritas soal belum pernah dikerjakan).
   - Dataset seed: **42 butir soal** (37 SMA/SMK, 3 SMP, 2 SD; termasuk soal bergambar & opsi bergambar SVG di `public/images/tka/`), **10 mata pelajaran**, **5 paket ujian**, dan **1 riwayat demo** (`attempt-demo-alya-1`).
6. **Pengujian Otomatis**
   - Unit test Vitest di `src/lib/__tests__/ai-engine.test.ts` (4 test) dan `src/lib/__tests__/store.test.ts` (3 test).

### Fase 2 — Restrukturisasi Monorepo, Backend Scaffold & DevOps (29 Desember 2026)
1. **Restrukturisasi ke `frontend/`**
   - Memindahkan seluruh file Next.js ke folder `frontend/` menggunakan `git mv` agar riwayat git terjaga.
   - Mengaktifkan `output: "standalone"` di `frontend/next.config.ts` sesuai panduan Next.js 16.5.3.
   - Menambahkan `frontend/Dockerfile` (multi-stage `development` & `production` berbasis `node:24-alpine`, non-root user `nextjs`) dan `frontend/.dockerignore`.
2. **Scaffold `backend/` (FastAPI + SQLAlchemy + Alembic + PostgreSQL)**
   - Membuat struktur `backend/app/` (`main.py`, `core/config.py`, `db/base.py`, `db/session.py`, `models/__init__.py`, `api/v1/router.py`, `api/v1/endpoints/health.py`).
   - Menyiapkan konfigurasi migrasi `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/script.py.mako`, dan `backend/alembic/versions/.gitkeep`.
   - Menambahkan `backend/requirements.txt`, `backend/Dockerfile` (`development` & `production` berbasis `python:3.12-slim`, non-root user `appuser`, healthcheck), dan `backend/.dockerignore`.
3. **Orkestrasi Docker Compose & CI/CD**
   - `compose.yaml`: Development stack (`db` PostgreSQL 16 + `backend` reload + `frontend` Next.js dev).
   - `compose.production.yaml`: Production stack siap VPS (GHCR image/production build, healthcheck, `restart: unless-stopped`).
   - `.github/workflows/deploy.yml`: Workflow GitHub Actions untuk build & push image `frontend` dan `backend` ke GHCR, lalu SSH ke VPS menjalankan `git pull`, `docker compose pull`, `alembic upgrade head`, dan `up -d`.
   - Memperbarui `.env.example`, `.gitignore`, dan `README.md`.
4. **Dokumentasi Proyek (`docs/`)**
   - Membuat `docs/README.md`, `docs/PROGRESS.md`, `docs/FEATURE-MATRIX.md`, dan `docs/BRD.md`.

### Fase 3A — PostgreSQL Auto-Migration, Auth API & Rebranding UI Garuda Cerdas (29 Desember 2026)
1. **Skema PostgreSQL & Migrasi Otomatis Tanpa DBeaver (`backend/`)**
   - Menambahkan 6 model SQLAlchemy 2.0 selaras proposal **GARUDACERDAS**: `users` (termasuk `parent_name`, `parent_consent`, `school_name`, multi-role), `subjects`, `questions` (termasuk `curation_status`), `exam_packages` (termasuk `price_idr`), `attempts`, dan `vouchers`.
   - Membuat migrasi awal Alembic `backend/alembic/versions/0001_initial_schema.py`.
   - Menambahkan `backend/entrypoint.sh` (auto-wait PostgreSQL → auto `alembic upgrade head` → auto idempotent seed `backend/app/db/seed.py` untuk akun demo & voucher `PILOTGARUDA`).
   - Implementasi Auth & Akun berbasis PostgreSQL + `bcrypt` + JWT (`POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET/POST/PATCH /api/v1/users`).
   - Menambahkan `frontend/src/lib/api.ts` dan menghubungkan `loginWithBackend` / `registerWithBackend` di `TKAProvider.tsx` (otomatis ke PostgreSQL API bila backend aktif, fallback mulus ke mode demo lokal bila offline).
2. **Perombakan UI Garuda Cerdas & Asset Animasi Karakter Sekolah (`frontend/`)**
   - Menyelaraskan identitas visual ke **GARUDACERDAS** (`garudacerdas.id`: merah crimson `#B91C1C`, aksen emas `#D97706`, bersih & ringkas tanpa teks bertele-tele).
   - Mengunduh dan menyimpan lokal **11 animasi Lottie JSON open-source** (Google Noto Animated) di `frontend/public/assets/lottie/` + memasang `lottie-react` (`LottieBadge.tsx`).
   - Menyimpan aset karakter lokal di `frontend/public/assets/characters/` (`garuda-mascot.svg`, `student-sd.svg`, `student-smp.svg`, `student-sma.svg`) dan membangun komponen beranimasi `GarudaMascot.tsx` & `SchoolCharactersScene.tsx`.
   - Merombak `/`, `/login`, `/register` (dengan pilihan jenjang karakter interaktif & persetujuan orang tua/wali), `/lms`, `/cms`, dan `AppShell`.

### Fase 3B — GC-01 Registrasi, Pembersihan UI & Deploy Staging VPS (29–30 Desember 2026)
- Implementasi penuh **GC-01 Modul Registrasi (FTS v0.2)**: migrasi `0002_registration_module.py` (15 tabel), 12 endpoint registrasi/verifikasi/persetujuan wali, serta wizard multi-tahap responsif.
- Pembersihan total jargon internal sistem dan penghapusan seluruh tombol akun demo; penyusunan `docs/DESIGN-SYSTEM.md`, `.agents/skills/garuda-ui-ux/SKILL.md`, dan `.agents/rules/ui-ux-standards.md`.
- Deployment live ke Hostinger VPS (`/opt/projects/tka-garuda-cerdas`) dengan Caddy HTTPS di **`https://staging.garudacerdas.id`** tanpa menyentuh aplikasi utama di `https://garudacerdas.id`.

### Fase 3C — GC-02 Auth, GC-00 Landing Page, GC-03 Dashboard Siswa & Aset Resmi (30 Desember 2026)
- **GC-02 Authentication & Access Management**: migrasi `0003_auth_access_management.py` (`auth_sessions`, `permissions`, `role_permissions`, `mfa_credentials`, `mfa_recovery_codes`, `users.password_changed_at`), cookie sesi `HttpOnly` + CSRF double-submit, 11 endpoint auth/RBAC, halaman `/login`, `/auth/forgot-password`, `/auth/reset-password`, `/guardian/dashboard` (dengan anak SD `Nara Pratama` & `Raka Pratama`), `/auth/verify-pending`, `/auth/consent-pending`, `/auth/access-restricted`.
- **Logo & Aset Resmi**: penggantian logo global (`BrandLogo.tsx` & `app/icon.png`), 5 ikon GIF animasi dengan fallback PNG (`prefers-reduced-motion`), 3 ikon jenjang (`06/07/08`), 8 pose maskot kontekstual (`01`–`08`), dan karakter 3D SD/SMP/SMA.
- **GC-00 Landing Page & Sales Funnel**: perombakan `/` + endpoint `/api/v1/public/packages`, `/api/v1/public/landing`, `/api/v1/analytics/events`.
- **GC-03 Dashboard Siswa**: perombakan `/lms` (active & empty state tanpa skor nol palsu), navigasi 6 menu + mobile drawer, sub-halaman `/lms/paket`, `/lms/latihan-ai`, `/lms/akun`, serta endpoint `/api/v1/student/dashboard`, `/student/attempts`, `/student/packages`.
- Dipush pada commit `10fdef9` dan diverifikasi live `200 OK` di **`https://staging.garudacerdas.id`**.

---

## Status Verifikasi Teknis

| Pemeriksaan | Hasil | Catatan |
| --- | --- | --- |
| `cd frontend && npm test` | ✅ Lulus | 2 test suites, 7/7 test lulus (Vitest). |
| `cd frontend && npm run build` | ✅ Lulus | Next.js 16.5.3 Turbopack + TypeScript sukses (35/35 route). |
| `alembic upgrade head` (VPS) | ✅ Lulus | `0001` → `0002_registration_module` → `0003_auth_access_management` otomatis sukses di PostgreSQL 16. |
| Verifikasi Live HTTPS | ✅ Lulus | `https://staging.garudacerdas.id/` (`200`), `/login` (`200`), `/api/v1/health` (`200`), `/api/v1/public/packages` (`200`), aset logo & GIF (`200`). |
| Verifikasi Visual Browser | ✅ Lulus | Desktop `1440×900` & Mobile `390×844` di `/`, `/login`, `/auth/*`, `/lms`, `/lms/paket`, `/lms/latihan-ai`, `/lms/profil-ai` (0 broken image, 0 JS/hydration error, 0 overflow). |

---

## Roadmap Tahap Berikutnya (Backlog Terprioritas)

### Fase 3 — Implementasi Backend & Database (Prioritas Tinggi)
- [ ] Uji runtime `docker compose up --build` dan verifikasi `/api/v1/health` + `/api/v1/health/db`.
- [ ] Desain & implementasi model SQLAlchemy di `backend/app/models/`: `users`, `subjects`, `topics`, `questions`, `exam_packages`, `exam_questions`, `attempts`, `attempt_answers`.
- [ ] Buat migrasi awal Alembic (`alembic revision --autogenerate -m "initial schema"`) + script seeding data awal dari `frontend/src/data/`.
- [ ] Implementasi autentikasi aman (hashing password dengan Argon2/bcrypt + JWT access/refresh token + RBAC middleware).
- [ ] Implementasi REST API CRUD untuk Bank Soal, Paket Ujian, Pengguna, Submit Attempt CBT, dan Profil Diagnostik AI.
- [ ] Penanganan upload gambar soal ke Object Storage (S3/MinIO/R2) atau volume persisten backend (menggantikan Data URL base64 di `localStorage`).

### Fase 4 — Integrasi Frontend–Backend & Pengujian E2E
- [ ] Buat API client di `frontend/src/lib/api.ts` menggunakan `NEXT_PUBLIC_API_URL`.
- [ ] Migrasi `TKAProvider` dari `localStorage` ke REST API backend (dengan opsi fallback mode demo bila diperlukan).
- [ ] Tambahkan unit & integration test backend (`pytest` + `httpx`) serta CI check (lint + test) di GitHub Actions sebelum deploy.

### Fase 5 — Production Hardening & Go-Live
- [ ] Setup reverse proxy HTTPS (Nginx/Caddy) di VPS untuk domain frontend & API.
- [ ] Konfigurasi GitHub Secrets & Variables untuk `.github/workflows/deploy.yml`.
- [ ] Backup otomatis PostgreSQL, logging terstruktur, dan monitoring uptime.
