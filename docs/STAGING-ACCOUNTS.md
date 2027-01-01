# Akun Uji Staging — Garuda Cerdas

Dokumen ini mencatat daftar akun *seed* otomatis (`backend/app/db/seed.py`) yang aktif pada lingkungan **staging** (`https://staging.garudacerdas.id`) maupun pengembangan lokal berbasis PostgreSQL untuk kebutuhan QA, uji alur peran (*role*), dan demonstrasi internal.

> **PERINGATAN KEAMANAN:**
> Akun di bawah ini **KHUSUS untuk lingkungan development & staging**.
> Sebelum rilis produksi (`garudacerdas.id`):
> 1. Nonaktifkan atau hapus akun *seed* uji.
> 2. Ganti seluruh kata sandi akun admin dan guru dengan kredensial unik yang disimpan di password manager (bukan di repository).
> 3. Aktifkan kewajiban MFA untuk akun `SUPER_ADMIN` dan `ADMIN` (`REQUIRE_ADMIN_MFA=true`).

---

## 1. Akun Rekomendasi Demo End-to-End (Murid Ber-riwayat Tes & Guru)

Gunakan pasangan akun berikut saat mendemokan alur lengkap **Murid ↔ Guru** di **https://staging.garudacerdas.id/login** karena sudah memiliki data riwayat tes, latihan adaptif, target kampus, dan jadwal bimbingan:

| Peran | Nama | Email | Password | Data Riwayat Aktif di Staging |
| --- | --- | --- | --- | --- |
| **Murid SMA (Multi-Tes)** | Alya Pratama | `siswa@garudacerdas.id` | `SiswaGaruda#2026!` | **2× Try Out selesai** (rata-rata skor `42,5`), invoice lunas, latihan adaptif `100/100`, target `Ilmu Komunikasi — Universitas Indonesia (UI)`, dan **1 sesi Bimbingan terjadwal** bersama Guru |
| **Guru** | Hendra Wijaya | `guru@garudacerdas.id` | `GuruGaruda#2026!` | Akses penuh `/cms`, notifikasi & penjadwalan `/cms/bimbingan`, analitik `/cms/siswa` (termasuk data Alya), Bank Soal (`93` soal), dan Paket Ujian |

---

## 2. Daftar Lengkap Akun Staging (PostgreSQL Seed)

| Peran | Role Code (RBAC) | Nama Lengkap | Email | Password | Rute Awal Setelah Login |
| --- | --- | --- | --- | --- | --- |
| **Super Admin** | `SUPER_ADMIN` | Nadia Kusuma | `superadmin@garudacerdas.id` | `AdminGaruda#2026!` | `/cms` |
| **Guru** | `GURU` | Hendra Wijaya | `guru@garudacerdas.id` | `GuruGaruda#2026!` | `/cms` |
| **Orang Tua / Wali** | `GUARDIAN` | Budi Pratama | `wali@garudacerdas.id` | `WaliGaruda#2026!` | `/guardian/dashboard` |
| **Siswa SMA** | `STUDENT` | Alya Pratama | `siswa@garudacerdas.id` | `SiswaGaruda#2026!` | `/lms` |

---

## 3. Profil Anak SD di Bawah Akun Orang Tua / Wali

Sesuai spesifikasi **GC-01** dan **GC-02**, siswa jenjang SD tidak memiliki email/password sendiri dan masuk melalui sesi pendampingan akun orang tua (`wali@garudacerdas.id` → `/guardian/dashboard` → tombol **Masuk sebagai siswa**):

| Nama Anak | Jenjang | Kelas | Sekolah (Master NPSN) | Status Profil |
| --- | --- | --- | --- | --- |
| **Nara Pratama** | SD | Kelas 5 | SDN Menteng 01 Jakarta (`20100101`) | Aktif |
| **Raka Pratama** | SD | Kelas 3 | SDN Menteng 01 Jakarta (`20100101`) | Aktif |

---

## 4. Cakupan Hak Akses Utama per Peran

- **Super Admin (`superadmin@garudacerdas.id`)**:
  - Ringkasan CMS (`/cms`), Konsultasi & Bimbingan (`/cms/bimbingan`), Bank Soal (`/cms/bank-soal`), Paket Ujian (`/cms/paket-ujian`), Analitik Siswa (`/cms/siswa`), Manajemen Akun & Guru (`/cms/pengguna`), Master Data (`/cms/master/*`), Pembayaran (`/cms/pembayaran`), serta pengelolaan peran (`POST /api/v1/admin/users/{user_id}/roles`).
  - Catatan GC-02: Opsi *Ingat saya* otomatis dinonaktifkan untuk akun admin dan sesi memiliki *idle timeout* lebih ketat.
- **Guru (`guru@garudacerdas.id`)**:
  - Ringkasan CMS (`/cms`), notifikasi & penjadwalan Konsultasi & Bimbingan (`/cms/bimbingan`), kurasi & kelola Bank Soal (`/cms/bank-soal`), penyusunan Paket Ujian (`/cms/paket-ujian`), serta monitoring Analitik Siswa (`/cms/siswa`).
- **Orang Tua / Wali (`wali@garudacerdas.id`)**:
  - Portal Pilih Profil Belajar (`/guardian/dashboard`), berpindah ke konteks belajar anak SD (`POST /api/v1/auth/switch-context` dengan rotasi sesi otomatis), serta keluar kembali ke dashboard orang tua melalui banner pendampingan.
- **Siswa SMA (`siswa@garudacerdas.id`)**:
  - Dashboard Siswa (`/lms`) dengan kartu sesi bimbingan terjadwal & lonceng notifikasi, Katalog Paket & Voucher (`/lms/paket`), CBT Ujian (`/lms/cbt/[attemptId]`), Riwayat & Hasil (`/lms/riwayat`), Transaksi (`/lms/transaksi`), Latihan AI (`/lms/latihan-ai`), Target & Karier (`/lms/profil-ai`), menu khusus **Bimbingan** (`/lms/bimbingan`), dan Akun (`/lms/akun`).

---

## 5. Sumber Data & Auto-Seed

Seluruh akun di atas dibuat secara **idempoten** (tidak menimpa data yang sudah ada) setiap kali container `backend` menyala melalui:
- Auto-migration: `alembic upgrade head` (`0001_initial_schema` → `0013_mentoring_notifications`)
- Seeder: [`backend/app/db/seed.py`](../backend/app/db/seed.py)
