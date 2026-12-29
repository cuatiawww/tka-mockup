# Progress & Status Pengerjaan — TKA Mockup

Dokumen ini mencatat seluruh pekerjaan yang sudah diselesaikan, posisi proyek saat ini (*current state*), hasil verifikasi teknis, serta rencana pengerjaan tahap berikutnya.

> **Terakhir diperbarui:** 29 Desember 2026  
> **Posisi Proyek Saat Ini:** Fase 2 Selesai (Frontend Prototype Lengkap + Arsitektur Monorepo Full-Stack & DevOps Scaffold Siap) → Menuju Fase 3 (Implementasi Database Schema & REST API Backend).

---

## Ringkasan Posisi Saat Ini

| Area | Status | Ringkasan |
| --- | --- | --- |
| **UI/UX & Design System** | ✅ Selesai | Vibrant Academic UX (`DESIGN.md`), WCAG AA, responsif desktop/tablet/mobile, sidebar & panel kanan collapsible (`Ctrl+B`). |
| **Frontend CMS (Admin & Guru)** | ✅ Selesai (Mockup / LocalStorage) | Dashboard ringkasan, CRUD Bank Soal + gambar + Import/Export JSON, CRUD Paket Ujian, Analitik Siswa, Manajemen Pengguna (`super_admin`). |
| **Frontend LMS & CBT (Murid)** | ✅ Selesai (Mockup / LocalStorage) | Portal ujian, CBT runner (timer, auto-save draft, ragu-ragu, zoom gambar, skala huruf, demo quick-fill), halaman hasil & pembahasan, riwayat. |
| **AI Adaptive Diagnostics Engine** | ✅ Selesai (Client-side) | Penilaian berbobot (kesulitan & kognitif), partial credit PGK, profil kelemahan per subtopik, progres antar-sesi, generator paket latihan adaptif (65%–75% fokus remediasi). |
| **Unit Testing Frontend** | ✅ Selesai | 7 unit test lulus via Vitest (`ai-engine.test.ts` & `store.test.ts`). |
| **Struktur Monorepo** | ✅ Selesai | Migrasi Next.js ke `frontend/` (dengan `git mv`) + scaffold `backend/` + root Docker/CI-CD. |
| **Backend Scaffold (`backend/`)** | ✅ Scaffold Siap | FastAPI, Pydantic Settings, CORS, SQLAlchemy 2.0 session, Alembic migration setup, endpoint `/api/v1/health` & `/api/v1/health/db`. |
| **Containerization & CI/CD** | ✅ Siap Pakai | Multi-stage `Dockerfile` (`frontend` standalone & `backend`), `compose.yaml`, `compose.production.yaml`, `.github/workflows/deploy.yml` (GHCR + VPS SSH). |
| **Database Schema & API Bisnis** | ⏳ Belum Dimulai (Fase 3) | Model tabel SQLAlchemy, migrasi awal Alembic, autentikasi JWT, dan migrasi `TKAProvider` dari `localStorage` ke REST API. |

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

---

## Status Verifikasi Teknis

| Pemeriksaan | Hasil | Catatan |
| --- | --- | --- |
| `cd frontend && npm ci` | ✅ Lulus | 391 paket terpasang bersih di `frontend/node_modules`. |
| `cd frontend && npm test` | ✅ Lulus | 2 test suites, 7/7 test lulus (Vitest). |
| `cd frontend && npm run build` | ✅ Lulus | Next.js 16.5.3 Turbopack + TypeScript sukses; `.next/standalone/server.js` terverifikasi terbentuk. |
| `docker compose up --build` | ⏳ Pending (butuh Docker lokal) | Docker belum terpasang di mesin development saat ini; siap diuji saat Docker tersedia. |
| `alembic upgrade head` & `uvicorn` | ⏳ Pending (butuh Python/Docker) | Python belum terpasang di mesin host; siap dijalankan via container `backend` atau venv lokal. |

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
