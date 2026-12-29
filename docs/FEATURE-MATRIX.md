# Matriks Fitur — TKA Mockup

Dokumen ini memetakan seluruh fitur yang sudah dibangun dan direncanakan pada platform **TKA Mockup**, lengkap dengan hak akses peran (*role*), rute/endpoint, status implementasi saat ini (**Frontend Mockup** vs **Backend Production**), serta lokasi modulnya.

> **Legenda Status:**
> - ✅ **Selesai (Mockup)** — Berjalan penuh di frontend menggunakan `localStorage` + seed JSON.
> - ✅ **Selesai (Infra/Backend)** — Sudah tersedia di layer backend / Docker / CI-CD.
> - 🟡 **Parsial / Scaffold** — Kerangka dasar tersedia, siap diisi logika bisnis/integrasi API.
> - ⏳ **Rencana (Fase 3+)** — Belum diimplementasikan di backend/database.

---

## 1. Ringkasan Hak Akses per Peran (RBAC Matrix)

| Modul / Kapabilitas | Super Admin (`super_admin`) | Guru (`guru`) | Murid (`murid`) |
| --- | :---: | :---: | :---: |
| Login & Logout | ✅ | ✅ | ✅ |
| Registrasi Mandiri | — | — | ✅ |
| Quick Demo Role Switcher & Reset Data | ✅ | ✅ | ✅ |
| CMS — Ringkasan Dashboard (`/cms`) | ✅ | ✅ | ❌ |
| CMS — Bank Soal CRUD, Upload Gambar, Import/Export JSON (`/cms/bank-soal`) | ✅ | ✅ | ❌ |
| CMS — Paket Ujian CRUD & Publish (`/cms/paket-ujian`) | ✅ | ✅ | ❌ |
| CMS — Analitik & Profil AI Siswa (`/cms/siswa`) | ✅ | ✅ | ❌ |
| CMS — Manajemen Pengguna & Peran (`/cms/pengguna`) | ✅ | ❌ | ❌ |
| LMS — Beranda Tryout & Daftar Ujian (`/lms`) | ❌ | ❌ | ✅ |
| LMS — Sesi CBT Ujian (`/lms/ujian/[examId]`) | ❌ | ❌ | ✅ |
| LMS — Hasil, Rapor & Pembahasan (`/lms/hasil/[attemptId]`) | ❌ | ❌ | ✅ |
| LMS — Profil Diagnostik AI & Generate Latihan Adaptif (`/lms/profil-ai`) | ❌ | ❌ | ✅ |
| LMS — Riwayat Ujian (`/lms/riwayat`) | ❌ | ❌ | ✅ |

---

## 2. Matriks Fitur Detail per Modul

### A. Autentikasi, Navigasi & Pengalaman Pengguna (UX)

| ID | Fitur | Deskripsi | Rute / File | Frontend | Backend / DB |
| --- | --- | --- | --- | :---: | :---: |
| AUTH-01 | Landing Page & Pengenalan TKA | Halaman awal memperkenalkan TKA, fitur CMS/LMS/AI, dan akses masuk. | `/` (`frontend/src/app/page.tsx`) | ✅ Selesai | — |
| AUTH-02 | Login Email & Password | Validasi email terdaftar, status akun aktif, dan kata sandi. | `/login` (`frontend/src/app/login/page.tsx`) | ✅ Selesai (Mockup) | ⏳ JWT & Hash Password |
| AUTH-03 | Quick Login Akun Demo | Login 1-klik ke 4 akun demo (`super_admin`, `guru`, `murid` dengan riwayat, `murid` baru). | `/login`, `AppShell.tsx` | ✅ Selesai (Mockup) | ⏳ Opsional (Dev/Staging) |
| AUTH-04 | Registrasi Murid | Pendaftaran akun murid baru (nama, email, password min. 6 karakter, NISN, jenjang, kelas, mapel pilihan). | `/register` (`frontend/src/app/register/page.tsx`) | ✅ Selesai (Mockup) | ⏳ `POST /api/v1/auth/register` |
| AUTH-05 | Role-Based Route Guard | Pengalihan otomatis jika pengguna belum login atau membuka rute di luar perannya. | `AppShell.tsx` | ✅ Selesai (Client) | ⏳ Middleware / Dependency RBAC |
| UX-01 | Collapsible Workspace Shell | Sidebar kiri collapsible (`Ctrl+B`), panel kanan aktivitas/progres collapsible, preferensi tersimpan di `localStorage`. | `AppShell.tsx` | ✅ Selesai | — |
| UX-02 | Onboarding Murid Baru | Panel kanan menampilkan panduan 3 langkah TKA (bukan area kosong) bagi murid yang belum punya riwayat ujian. | `AppShell.tsx` | ✅ Selesai | — |
| UX-03 | Reset Data Demo JSON | Mengembalikan seluruh state `localStorage` ke data seed awal 1-klik. | `AppShell.tsx`, `store.ts` | ✅ Selesai (Mockup) | — |

---

### B. CMS — Manajemen Konten & Akademik (`super_admin` & `guru`)

| ID | Fitur | Deskripsi | Rute / File | Frontend | Backend / DB |
| --- | --- | --- | --- | :---: | :---: |
| CMS-01 | Ringkasan Dashboard CMS | Ringkasan statistik total soal, paket ujian terbit, total murid, dan percobaan terbaru. | `/cms` (`frontend/src/app/cms/page.tsx`) | ✅ Selesai (Mockup) | ⏳ Endpoint Statistik |
| CMS-02 | CRUD Bank Soal | Tambah, ubah, dan hapus soal dengan metadata lengkap (jenjang, mapel, topik, subtopik, format, kesulitan, level kognitif, stimulus, stem, kunci, pembahasan). | `/cms/bank-soal` (`frontend/src/app/cms/bank-soal/page.tsx`) | ✅ Selesai (Mockup) | ⏳ CRUD `/api/v1/questions` |
| CMS-03 | Multi-Format Soal Resmi TKA | Mendukung 3 format: Pilihan Ganda Tunggal (`pg`), PG Kompleks Multi-Jawaban (`pgk_mcma`), dan PG Kompleks Benar/Salah (`pgk_kategori`). | `bank-soal/page.tsx`, `types/tka.ts` | ✅ Selesai (Mockup) | ⏳ Skema JSONB / Relasional |
| CMS-04 | Soal & Opsi Bergambar | Upload gambar soal dan gambar pada tiap opsi jawaban dengan kompresi otomatis WebP/JPEG via canvas, dukungan SVG tajam, dan input URL gambar. | `ImageFieldInput.tsx`, `public/images/tka/` | ✅ Selesai (Data URL / Static) | ⏳ Object Storage (S3/MinIO) |
| CMS-05 | Pencarian & Filter Bank Soal | Filter soal berdasarkan kata kunci, jenjang (`SD`/`SMP`/`SMA_SMK`), mata pelajaran, dan format soal. | `/cms/bank-soal` | ✅ Selesai (Client) | ⏳ Query Param & Pagination |
| CMS-06 | Import & Export Bank Soal JSON | Impor massal soal lewat unggah file/tempel teks JSON (dengan validasi & upsert ID), serta ekspor hasil filter ke file `.json`. | `/cms/bank-soal`, `store.ts` | ✅ Selesai (Mockup) | ⏳ Bulk Import/Export API |
| CMS-07 | CRUD Paket Ujian | Menyusun paket ujian (judul, deskripsi, jenjang, mapel, durasi menit, pemilihan butir soal, status `published`/`draft`). | `/cms/paket-ujian` (`frontend/src/app/cms/paket-ujian/page.tsx`) | ✅ Selesai (Mockup) | ⏳ CRUD `/api/v1/exams` |
| CMS-08 | Analitik & Profil AI Siswa | Guru & Super Admin memantau daftar murid, skor kesiapan AI, subtopik terlemah, dan progres tiap murid. | `/cms/siswa` (`frontend/src/app/cms/siswa/page.tsx`, `StudentProfileView.tsx`) | ✅ Selesai (Mockup) | ⏳ `GET /api/v1/analytics/students` |
| CMS-09 | Manajemen Pengguna | Tambah akun baru (staff/guru/murid), ubah peran, dan aktifkan/nonaktifkan akun (khusus `super_admin`). | `/cms/pengguna` (`frontend/src/app/cms/pengguna/page.tsx`) | ✅ Selesai (Mockup) | ⏳ CRUD `/api/v1/users` |

---

### C. LMS & Mesin Ujian CBT (`murid`)

| ID | Fitur | Deskripsi | Rute / File | Frontend | Backend / DB |
| --- | --- | --- | --- | :---: | :---: |
| LMS-01 | Beranda Portal Ujian | Daftar paket tryout terbit (umum & paket adaptif personal), ringkasan skor kesiapan AI, dan akses cepat mulai ujian. | `/lms` (`frontend/src/app/lms/page.tsx`) | ✅ Selesai (Mockup) | ⏳ `GET /api/v1/exams` |
| LMS-02 | Sesi Ujian CBT Interaktif | Render soal `pg`, `pgk_mcma`, `pgk_kategori` beserta stimulus & gambar; navigasi nomor soal desktop (collapsible) & mobile drawer. | `/lms/ujian/[examId]` (`frontend/src/app/lms/ujian/[examId]/page.tsx`) | ✅ Selesai (Mockup) | ⏳ Start/Submit Attempt API |
| LMS-03 | Timer & Pelacakan Waktu per Soal | Hitung mundur waktu ujian (auto-submit saat habis) + pencatatan durasi pengerjaan (`timeSpentSeconds`) per butir soal. | `ujian/[examId]/page.tsx` | ✅ Selesai (Client) | ⏳ Validasi Server Timestamp |
| LMS-04 | Auto-Save Draft Ujian | Menyimpan progres jawaban, nomor soal aktif, dan sisa waktu otomatis ke `localStorage` agar tahan refresh browser. | `store.ts` (`saveExamDraft`, `loadExamDraft`) | ✅ Selesai (LocalStorage) | ⏳ Autosave Endpoint / Draft Table |
| LMS-05 | Penanda Ragu-Ragu, Skala Font & Zoom Gambar | Fitur *flag* ragu-ragu pada navigasi nomor soal, pengaturan ukuran teks (`sm`/`md`/`lg`), dan modal perbesar gambar diagram/grafik. | `ujian/[examId]/page.tsx` | ✅ Selesai | — |
| LMS-06 | Quick Demo Fill (Mode Presentasi) | Mengisi jawaban simulasi 1-klik (campuran benar/salah di tryout standar; mayoritas benar di latihan adaptif) untuk demonstrasi alur AI ke stakeholder. | `ujian/[examId]/page.tsx` | ✅ Selesai (Demo) | — |
| LMS-07 | Halaman Hasil & Pembahasan | Skor mentah & terbobot, predikat TKA, breakdown subtopik sesi, filter review soal (`Semua`/`Salah`/`Benar`), serta kunci jawaban & pembahasan lengkap. | `/lms/hasil/[attemptId]` (`frontend/src/app/lms/hasil/[attemptId]/page.tsx`) | ✅ Selesai (Mockup) | ⏳ `GET /api/v1/attempts/{id}` |
| LMS-08 | Riwayat Ujian Murid | Daftar kronologis seluruh sesi tryout & latihan adaptif yang pernah diselesaikan beserta skor dan tautan pembahasan. | `/lms/riwayat` (`frontend/src/app/lms/riwayat/page.tsx`) | ✅ Selesai (Mockup) | ⏳ `GET /api/v1/attempts` |

---

### D. AI Adaptive Diagnostics Engine

| ID | Fitur | Deskripsi | Lokasi File | Frontend | Backend / DB |
| --- | --- | --- | --- | :---: | :---: |
| AI-01 | Penilaian Multi-Format & Partial Credit | PG (0 atau 1), PGK MCMA (`(benar - 0.5 * salah) / total_kunci`, dibatasi `[0, 1]`), PGK Kategori (`jumlah_pernyataan_benar / total_pernyataan`). | `frontend/src/lib/ai-engine.ts` (`gradeQuestion`) | ✅ Selesai & Teruji | ⏳ Porting ke Backend Service |
| AI-02 | Skor Terbobot & Klasifikasi Predikat TKA | Bobot kesulitan (`1.0 / 1.25 / 1.5`) × bobot kognitif (`1.0 / 1.15 / 1.3`); predikat `Istimewa` (≥85), `Baik` (≥70), `Memadai` (≥55), `Kurang` (<55). | `ai-engine.ts` (`evaluateAttempt`, `classifyTKACategory`) | ✅ Selesai & Teruji | ⏳ Porting ke Backend Service |
| AI-03 | Pemetaan Profil Kelemahan Multi-Dimensi | Agregasi penguasaan per subtopik, mata pelajaran, level kognitif, dan format soal dengan bobot keterbaruan (*recency factor* `1.4x` pada sesi terbaru). | `ai-engine.ts` (`buildStudentAIProfile`) | ✅ Selesai & Teruji | ⏳ Porting ke Backend Service |
| AI-04 | Status Penguasaan Subtopik | Klasifikasi `prioritas_remediasi` (<55%), `perlu_penguatan` (55%–74%), dan `dikuasai` (≥75%). | `ai-engine.ts` (`classifyMasteryStatus`) | ✅ Selesai & Teruji | ⏳ Porting ke Backend Service |
| AI-05 | Narasi Diagnostik & Rencana Aksi | Ringkasan naratif otomatis berbahasa Indonesia (tanpa buzzword) + daftar rekomendasi belajar konkret + perbandingan delta skor & subtopik meningkat antar-sesi. | `ai-engine.ts`, `StudentProfileView.tsx`, `/lms/profil-ai` | ✅ Selesai | ⏳ Porting / Opsional LLM |
| AI-06 | Generator Paket Latihan Adaptif | Menyusun paket latihan personal (default 8 soal): ~70% fokus subtopik remediasi, prioritas soal belum pernah dikerjakan, diurutkan `mudah → sedang → sulit`, lengkap dengan pratinjau alokasi (`AdaptivePreviewModal`). | `ai-engine.ts` (`generateAdaptiveExamPackage`), `AdaptivePreviewModal.tsx` | ✅ Selesai & Teruji | ⏳ `POST /api/v1/adaptive/generate` |

---

### E. Infrastruktur, Backend & DevOps

| ID | Komponen | Deskripsi | Lokasi File | Status |
| --- | --- | --- | --- | :---: |
| INF-01 | Monorepo Structure | Pemisahan bersih `frontend/`, `backend/`, `.github/`, `docs/`, dan file konfigurasi root. | Root repository | ✅ Selesai |
| INF-02 | FastAPI App & Settings | Entrypoint FastAPI, CORS terkonfigurasi via env, Pydantic Settings (`DATABASE_URL`, `APP_ENV`, `CORS_ORIGINS`). | `backend/app/main.py`, `backend/app/core/config.py` | ✅ Selesai |
| INF-03 | Healthcheck API & DB | Endpoint `GET /`, `GET /api/v1/health`, dan `GET /api/v1/health/db` (`SELECT 1` ke PostgreSQL). | `backend/app/api/v1/endpoints/health.py` | ✅ Selesai |
| INF-04 | SQLAlchemy & Alembic Migration | Setup SQLAlchemy 2.0 `DeclarativeBase`, session dependency `get_db()`, dan Alembic (`alembic.ini`, `alembic/env.py`) yang otomatis mengambil `DATABASE_URL` & `Base.metadata`. | `backend/app/db/`, `backend/alembic/` | ✅ Selesai (Scaffold) |
| INF-05 | Multi-Stage Dockerfiles | Image `development` (hot-reload) & `production` (non-root user; Next.js `output: "standalone"` & Uvicorn 2 workers) untuk frontend & backend. | `frontend/Dockerfile`, `backend/Dockerfile` | ✅ Selesai |
| INF-06 | Docker Compose Dev & Prod | Orkestrasi PostgreSQL 16 + Backend + Frontend untuk lokal (`compose.yaml`) dan production VPS (`compose.production.yaml`). | `compose.yaml`, `compose.production.yaml` | ✅ Selesai |
| INF-07 | CI/CD Pipeline GitHub Actions | Build & push image ke GHCR (dengan GHA cache) + SSH deploy ke VPS + `alembic upgrade head` otomatis saat push ke `main`. | `.github/workflows/deploy.yml` | ✅ Selesai |
| INF-08 | Automated Testing | Frontend: 7 unit test Vitest lulus. Backend: test suite `pytest` & CI test gate akan ditambahkan pada Fase 3–4. | `frontend/src/lib/__tests__/` | 🟡 Frontend ✅ / Backend ⏳ |
