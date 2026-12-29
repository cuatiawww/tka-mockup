# Business Requirements Document (BRD) — Platform TKA Mockup

| Atribut Dokumen | Detail |
| --- | --- |
| **Nama Produk** | TKA Mockup (CMS Bank Soal, LMS CBT & AI Adaptive Diagnostics) |
| **Versi Dokumen** | 1.0 |
| **Tanggal** | 29 Desember 2026 |
| **Status Produk** | Prototype Fungsional Lengkap (Frontend) + Arsitektur Full-Stack & DevOps Siap (Fase 2) |
| **Target Pengguna** | Satuan Pendidikan (SD/MI, SMP/MTs, SMA/MA/SMK), Guru, Admin Sekolah, dan Murid |

---

## 1. Latar Belakang & Pernyataan Masalah

Pelaksanaan **Tes Kemampuan Akademik (TKA)** mengacu pada standar evaluasi Kemendikdasmen yang mencakup tiga bentuk soal utama (**Pilihan Ganda Tunggal**, **Pilihan Ganda Kompleks Multi-Jawaban**, dan **Pilihan Ganda Kompleks Benar/Salah**) lintas jenjang **SD**, **SMP**, dan **SMA/SMK** untuk mata pelajaran wajib maupun pilihan.

Permasalahan utama yang dihadapi sekolah, guru, dan murid dalam persiapan TKA:
1. **Latihan masih seragam (*one-size-fits-all*):** Murid mengerjakan paket soal yang sama tanpa pemetaan subtopik kelemahan individu, sehingga waktu belajar tidak fokus pada materi yang belum dikuasai.
2. **Kurangnya simulasi CBT sesuai format TKA:** Banyak latihan konvensional hanya berbentuk pilihan ganda tunggal dan tidak melatih ketelitian pada soal PG Kompleks (MCMA & Kategori) maupun soal bergambar/diagram.
3. **Beban koreksi dan analisis guru tinggi:** Guru kesulitan mengidentifikasi pola kelemahan per subtopik, level kognitif (Pemahaman, Aplikasi, Penalaran/HOTS), dan kecepatan pengerjaan tiap murid secara cepat.
4. **Pengelolaan bank soal terfragmentasi:** Soal tersebar di dokumen terpisah tanpa taksonomi terstruktur (jenjang → mata pelajaran → topik → subtopik → tingkat kesulitan → level kognitif) dan sulit diimpor/ekspor.

---

## 2. Tujuan Bisnis (*Business Objectives*)

1. **Menyediakan platform terpadu CMS + LMS CBT** untuk penyusunan bank soal, perakitan paket tryout, pelaksanaan simulasi ujian berbasis komputer, dan pelaporan hasil secara real-time.
2. **Menghadirkan diagnostik adaptif berbasis data pengerjaan** yang secara otomatis memetakan celah penguasaan murid hingga level subtopik dan menghasilkan paket latihan remediasi personal.
3. **Meningkatkan efektivitas pembelajaran terarah** dengan memfokuskan porsi latihan lanjutan (65%–75% soal) pada subtopik dengan indeks penguasaan terendah, bertahap dari tingkat kesulitan mudah ke sulit.
4. **Memudahkan transisi dari tahap validasi/prototype ke produksi penuh** melalui arsitektur monorepo modern (`Next.js` + `FastAPI` + `PostgreSQL` + `Docker` + `CI/CD`).

### Indikator Keberhasilan (*Success Metrics / KPI*)
- Murid menyelesaikan minimal 1 paket diagnostik dan 1 paket latihan adaptif AI dalam satu siklus belajar.
- Terjadi peningkatan skor terbobot (*progression delta > 0*) pada subtopik prioritas remediasi setelah murid menyelesaikan latihan adaptif.
- Guru dapat membuat, mengimpor (JSON), dan menerbitkan paket ujian baru dalam waktu kurang dari 5 menit.
- Waktu respon evaluasi hasil ujian dan pembentukan profil diagnostik AI < 2 detik setelah submit.

---

## 3. Ruang Lingkup Proyek (*Scope*)

### 3.1 Termasuk dalam Ruang Lingkup (*In Scope*)
- **Portal CMS** untuk `super_admin` dan `guru`: dashboard ringkasan, CRUD Bank Soal (termasuk gambar soal/opsi & Import/Export JSON), CRUD Paket Ujian, Analitik Siswa, dan Manajemen Pengguna (`super_admin`).
- **Portal LMS & CBT** untuk `murid`: daftar tryout sesuai jenjang, ruang ujian CBT berwaktu dengan auto-save draft, halaman rapor hasil & pembahasan, riwayat ujian, serta halaman Profil AI & Latihan Adaptif.
- **AI Adaptive Diagnostics Engine**: perhitungan skor mentah & terbobot, dukungan *partial credit*, klasifikasi predikat TKA, klasifikasi penguasaan subtopik, narasi diagnostik + rencana aksi, dan generator paket latihan adaptif.
- **Cakupan Kurikulum**:
  - **SMA/SMK:** Mata Pelajaran Wajib (*Matematika Wajib, Bahasa Indonesia, Bahasa Inggris*) dan Pilihan (*Fisika, Ekonomi, Biologi*).
  - **SMP/MTs:** *Matematika SMP, Bahasa Indonesia SMP*.
  - **SD/MI:** *Matematika SD, Bahasa Indonesia SD*.
- **Infrastruktur Full-Stack**: monorepo `frontend/` & `backend/`, PostgreSQL + Alembic migration, Docker Compose (dev & prod), dan GitHub Actions CI/CD ke VPS.

### 3.2 Di Luar Ruang Lingkup Tahap Awal (*Out of Scope — v1.0*)
- Integrasi pembayaran/billing atau langganan komersial.
- Pengawasan ujian berbasis kamera/proctoring AI (*anti-cheating webcam*).
- Aplikasi native mobile (Android/iOS) — versi v1.0 menggunakan antarmuka web responsif.
- Integrasi langsung ke DAPODIK / SSO sekolah eksternal (dapat dijadwalkan pada fase lanjutan).

---

## 4. Pemangku Kepentingan & Persona Pengguna

| Persona / Role | Deskripsi | Kebutuhan Utama |
| --- | --- | --- |
| **Super Admin** (`super_admin`) | Pengelola sistem tingkat sekolah/institusi. | Mengelola akun pengguna (guru/murid/admin), mengaktifkan/menonaktifkan akses, serta memiliki seluruh kewenangan CMS. |
| **Guru / Penyusun Soal** (`guru`) | Pendidik mata pelajaran yang menyusun soal dan memantau kesiapan siswa. | Input & edit bank soal (teks + gambar), impor/ekspor JSON, merakit paket ujian, dan membaca profil kelemahan AI tiap siswa. |
| **Murid / Peserta TKA** (`murid`) | Siswa SD, SMP, atau SMA/SMK yang berlatih menghadapi TKA. | Mengerjakan tryout CBT yang nyaman, melihat pembahasan kesalahan, memahami kelemahan per subtopik, dan langsung berlatih soal adaptif. |

---

## 5. Kebutuhan Fungsional (*Functional Requirements*)

### 5.1 Autentikasi & Manajemen Akun
- **FR-01:** Sistem menyediakan autentikasi berbasis email dan kata sandi dengan pembatasan akses rute sesuai peran (`super_admin`, `guru`, `murid`).
- **FR-02:** Sistem menyediakan registrasi mandiri untuk `murid` mencakup nama lengkap, email, kata sandi (min. 6 karakter), NISN (opsional), jenjang (`SD`/`SMP`/`SMA_SMK`), kelas, dan mata pelajaran pilihan.
- **FR-03:** Akun yang dinonaktifkan (`active = false`) oleh `super_admin` tidak diperbolehkan masuk ke sistem.
- **FR-04:** `super_admin` dapat menambah akun baru (staff/murid), mengubah peran, dan mengubah status aktif akun melalui halaman Manajemen Pengguna.

### 5.2 Manajemen Bank Soal & Paket Ujian (CMS)
- **FR-05:** Guru dan Super Admin dapat membuat, mengubah, mencari, memfilter, dan menghapus butir soal berdasarkan jenjang, mata pelajaran, topik, subtopik, format soal, tingkat kesulitan (`mudah`/`sedang`/`sulit`), dan level kognitif (`pemahaman`/`aplikasi`/`penalaran`).
- **FR-06:** Setiap soal wajib mendukung stimulus (opsional), teks pertanyaan (`stem`), gambar soal + keterangan gambar (opsional), gambar per opsi jawaban (opsional), kunci jawaban sesuai format, dan pembahasan (`explanation`).
- **FR-07:** Sistem mendukung unggah gambar langsung (dikompresi ke WebP/JPEG atau SVG asli) maupun tautan URL gambar.
- **FR-08:** Sistem mendukung **Import JSON** (validasi field wajib `subjectId` & `stem`, upsert berdasarkan `id`) dan **Export JSON** sesuai filter aktif.
- **FR-09:** Guru dan Super Admin dapat membuat, mengedit, memublikasikan (`published`/`draft`), dan menghapus Paket Ujian dengan daftar soal terpilih serta durasi ujian (dalam menit). Menghapus soal dari bank soal otomatis membersihkan referensinya dari paket ujian terkait.

### 5.3 Pelaksanaan Ujian CBT (LMS)
- **FR-10:** Murid dapat melihat paket ujian yang berstatus `published` sesuai jenjangnya serta paket latihan adaptif personal miliknya.
- **FR-11:** Selama sesi CBT berlangsung, sistem menyediakan:
  - Timer hitung mundur dan auto-submit saat waktu habis.
  - Pencatatan waktu pengerjaan per butir soal (`timeSpentSeconds`).
  - Auto-save draft jawaban, indeks soal aktif, dan sisa waktu agar progres tidak hilang saat halaman dimuat ulang.
  - Navigasi nomor soal dengan indikator status (terjawab, belum dijawab, ditandai ragu-ragu).
  - Pengaturan ukuran huruf (`sm`/`md`/`lg`) dan fitur zoom untuk gambar soal/opsi.
- **FR-12:** Setelah submit, murid langsung diarahkan ke halaman hasil berisi skor mentah, skor terbobot, predikat TKA, pemetaan subtopik sesi, serta pembahasan detail yang dapat difilter (`Semua`, `Salah`, `Benar`).

### 5.4 Diagnostik AI & Latihan Adaptif
- **FR-13:** Sistem mengevaluasi seluruh riwayat percobaan murid untuk membangun **Profil AI Siswa** yang memuat: skor kesiapan keseluruhan, predikat TKA, breakdown per mata pelajaran, breakdown per subtopik (akurasi, indeks penguasaan, rata-rata waktu, status penguasaan), breakdown per level kognitif, breakdown per format soal, narasi ringkasan berbahasa Indonesia, dan rencana aksi belajar.
- **FR-14:** Jika murid memiliki ≥ 2 riwayat ujian, sistem menghitung **Progression Delta** (selisih skor terbaru vs sebelumnya serta daftar subtopik yang mengalami peningkatan).
- **FR-15:** Murid dapat mempratinjau dan membuat **Paket Latihan Adaptif AI** secara otomatis, lalu langsung mengerjakannya di mesin CBT yang sama.
- **FR-16:** Guru dan Super Admin dapat membuka tampilan Profil AI seluruh murid pada menu Analitik Siswa (`/cms/siswa`) untuk intervensi bimbingan belajar.

---

## 6. Aturan Bisnis (*Business Rules*)

### 6.1 Aturan Penilaian per Format Soal
1. **Pilihan Ganda Tunggal (`pg`):** Benar = `1.0`, Salah/Kosong = `0.0`.
2. **PG Kompleks Multi-Jawaban (`pgk_mcma`):** Mendukung *partial credit* dengan penalti pilihan salah:
   $$\text{scoreRatio} = \operatorname{clamp}\left(\frac{\text{benar} - 0.5 \times \text{salah}}{|\text{kunci}|},\ 0,\ 1\right)$$
3. **PG Kompleks Benar/Salah (`pgk_kategori`):** Mendukung *partial credit* proporsional:
   $$\text{scoreRatio} = \frac{\text{jumlah pernyataan benar}}{\text{total pernyataan}}$$

### 6.2 Pembobotan Skor & Klasifikasi Predikat TKA
- **Bobot Kesulitan:** `mudah = 1.0`, `sedang = 1.25`, `sulit = 1.5`.
- **Bobot Kognitif:** `pemahaman = 1.0`, `aplikasi = 1.15`, `penalaran = 1.3`.
- **Bobot Keterbaruan (*Recency Factor*):** Pada profil agregat dengan > 1 sesi, sesi terbaru diberi faktor `1.4x` agar progres pasca-remediasi segera tercermin.
- **Predikat TKA (berdasarkan skor terbobot 0–100):**
  - `Istimewa`: 85 – 100
  - `Baik`: 70 – 84
  - `Memadai`: 55 – 69
  - `Kurang`: 0 – 54

### 6.3 Status Penguasaan & Alokasi Latihan Adaptif
- **Status Penguasaan Subtopik (`masteryIndex`):**
  - `prioritas_remediasi`: < 55% (rekomendasi tambahan ≥ 3 soal)
  - `perlu_penguatan`: 55% – 74% (rekomendasi tambahan 2 soal)
  - `dikuasai`: ≥ 75% (retensi)
- **Aturan Perakitan Paket Adaptif (default 8 soal, durasi `max(10, jumlah_soal × 2)` menit):**
  - Sekitar **70%** kuota dialokasikan ke subtopik `prioritas_remediasi`.
  - Sisa kuota diisi subtopik `perlu_penguatan` lalu retensi (`dikuasai`) / fallback bank soal satu jenjang.
  - Memprioritaskan **soal yang belum pernah dikerjakan** oleh murid, diurutkan dari kesulitan **`mudah → sedang → sulit`** untuk membangun ulang penguasaan secara bertahap.

---

## 7. Kebutuhan Non-Fungsional (*Non-Functional Requirements*)

| Kategori | Persyaratan |
| --- | --- |
| **Aksesibilitas & UI/UX** | Memenuhi kontras warna WCAG AA (merujuk `DESIGN.md`), target klik minimal `42–44px`, navigasi keyboard (`Escape` tutup modal, `Ctrl+B` toggle sidebar), responsif untuk desktop, tablet, dan ponsel. |
| **Performa** | Build frontend menggunakan Next.js `output: "standalone"` (ukuran container ringan); evaluasi skor dan profil AI selesai < 1 detik untuk ratusan riwayat soal. |
| **Keamanan (Target Produksi)** | Password disimpan dengan hash aman (Argon2/bcrypt), autentikasi JWT, validasi RBAC di server, CORS terbatas pada domain frontend resmi, container berjalan sebagai non-root user (`nextjs` & `appuser`), tidak menyimpan kredensial di repository (`.env` di-ignore). |
| **Keandalan & Portabilitas** | Seluruh service (`frontend`, `backend`, `db`) dikontainerisasi via Docker & Docker Compose; migrasi skema database dikelola terversi dengan Alembic (`alembic upgrade head`). |
| **Deployment & Maintainability** | Otomatisasi CI/CD melalui GitHub Actions (build & push ke GHCR, deploy via SSH ke VPS); pemisahan tegas kode `frontend/` dan `backend/`. |

---

## 8. Model Data Utama (*Conceptual Data Entities*)

Entitas inti yang saat ini didefinisikan di `frontend/src/types/tka.ts` dan menjadi acuan skema PostgreSQL pada Fase 3:

1. **UserAccount (`users`):** `id`, `name`, `email` (unik), `password_hash`, `role` (`super_admin`/`guru`/`murid`), `active`, `nisn`, `jenjang`, `kelas`, `chosen_subject_ids`, `created_at`.
2. **Subject (`subjects`) & Topic:** `id`, `code`, `name`, `jenjang[]`, `category` (`wajib`/`pilihan`), `description`, `topics` (beserta daftar `subtopics`).
3. **Question (`questions`):** `id`, `jenjang`, `subject_id`, `topic`, `subtopic`, `format`, `difficulty`, `cognitive_level`, `stimulus`, `image_url`, `image_caption`, `stem`, `options`, `correct_key`, `correct_keys`, `statements`, `explanation`, `created_by`, `created_at`, `updated_at`.
4. **ExamPackage (`exam_packages`):** `id`, `title`, `description`, `jenjang`, `subject_ids`, `duration_minutes`, `question_ids`, `status` (`published`/`draft`), `is_adaptive`, `target_user_id`, `adaptive_summary`, `created_by`, `created_at`.
5. **AttemptRecord (`attempts`):** `id`, `user_id`, `exam_id`, `exam_title`, `jenjang`, `is_adaptive`, `started_at`, `submitted_at`, `duration_used_seconds`, `question_ids`, `answers`, `evaluation` (skor mentah, skor terbobot, predikat TKA, hasil per butir).

---

## 9. Asumsi, Ketergantungan & Batasan Saat Ini

- **Status Penyimpanan Data:** Pada versi saat ini (akhir Fase 2), aplikasi frontend masih berjalan menggunakan penyimpanan lokal browser (`localStorage`) dengan seed JSON (`42` soal, `10` mapel, `5` paket ujian, `4` akun demo) sehingga perubahan data bersifat per-browser dan tidak dibagikan antar-perangkat.
- **Transisi ke Production:** Folder `backend/` sudah memiliki scaffold FastAPI + SQLAlchemy + Alembic + PostgreSQL beserta healthcheck, namun tabel database dan endpoint bisnis baru akan diimplementasikan di **Fase 3** (lihat `docs/PROGRESS.md`).
- **Keterbatasan Media di Mode Mockup:** Gambar yang diunggah lewat CMS saat ini disimpan sebagai Data URL base64 di `localStorage` (terbatas kuota browser); pada versi produksi harus dipindahkan ke Object Storage (S3/R2/MinIO) atau file storage backend.

---

## 10. Rencana Implementasi Bertahap (*Release Plan*)

| Fase | Fokus Utama | Status |
| --- | --- | :---: |
| **Fase 1** | Prototype Frontend CMS, LMS CBT, AI Adaptive Engine, & Soal Bergambar | ✅ Selesai |
| **Fase 2** | Restrukturisasi Monorepo (`frontend/` + `backend/`), Docker Compose, & GitHub Actions CI/CD | ✅ Selesai |
| **Fase 3** | Skema PostgreSQL + Migrasi Alembic + Auth JWT + REST API Backend + Porting AI Engine | ⏳ Berikutnya |
| **Fase 4** | Integrasi Frontend ke API Backend, Storage Gambar, & Pengujian E2E/CI | ⏳ Terjadwal |
| **Fase 5** | Deployment Production VPS + HTTPS Reverse Proxy + Monitoring & Backup | ⏳ Terjadwal |
