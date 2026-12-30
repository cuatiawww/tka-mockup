# Akun Uji Staging — Garuda Cerdas

Dokumen ini mencatat daftar akun *seed* otomatis (`backend/app/db/seed.py`) yang aktif pada lingkungan **staging** (`https://staging.garudacerdas.id`) maupun pengembangan lokal berbasis PostgreSQL untuk kebutuhan QA, uji alur peran (*role*), dan demonstrasi internal.

> **PERINGATAN KEAMANAN:**
> Akun di bawah ini **KHUSUS untuk lingkungan development & staging**.
> Sebelum rilis produksi (`garudacerdas.id`):
> 1. Nonaktifkan atau hapus akun *seed* uji.
> 2. Ganti seluruh kata sandi akun admin dan guru dengan kredensial unik yang disimpan di password manager (bukan di repository).
> 3. Aktifkan kewajiban MFA untuk akun `SUPER_ADMIN` dan `ADMIN` (`REQUIRE_ADMIN_MFA=true`).

---

## 1. Daftar Akun Staging (PostgreSQL Seed)

| Peran | Role Code (RBAC) | Nama Lengkap | Email | Password | Rute Awal Setelah Login |
| --- | --- | --- | --- | --- | --- |
| **Super Admin** | `SUPER_ADMIN` | Nadia Kusuma | `superadmin@garudacerdas.id` | `AdminGaruda#2026!` | `/cms` |
| **Guru** | `GURU` | Hendra Wijaya | `guru@garudacerdas.id` | `GuruGaruda#2026!` | `/cms` |
| **Orang Tua / Wali** | `GUARDIAN` | Budi Pratama | `wali@garudacerdas.id` | `WaliGaruda#2026!` | `/guardian/dashboard` |
| **Siswa SMA** | `STUDENT` | Alya Pratama | `siswa@garudacerdas.id` | `SiswaGaruda#2026!` | `/lms` |

---

## 2. Profil Anak SD di Bawah Akun Orang Tua / Wali

Sesuai spesifikasi **GC-01** dan **GC-02**, siswa jenjang SD tidak memiliki email/password sendiri dan masuk melalui sesi pendampingan akun orang tua (`wali@garudacerdas.id` → `/guardian/dashboard` → tombol **Masuk sebagai siswa**):

| Nama Anak | Jenjang | Kelas | Sekolah (Master NPSN) | Status Profil |
| --- | --- | --- | --- | --- |
| **Nara Pratama** | SD | Kelas 5 | SDN Menteng 01 Jakarta (`20100101`) | Aktif |
| **Raka Pratama** | SD | Kelas 3 | SDN Menteng 01 Jakarta (`20100101`) | Aktif |

---

## 3. Cakupan Hak Akses Utama per Peran

- **Super Admin (`superadmin@garudacerdas.id`)**:
  - Ringkasan CMS (`/cms`), Bank Soal (`/cms/bank-soal`), Paket Ujian (`/cms/paket-ujian`), Analitik Siswa (`/cms/siswa`), Manajemen Akun & Guru (`/cms/pengguna`), Kelas & Master (`/cms/kelas`), serta pengelolaan peran (`POST /api/v1/admin/users/{user_id}/roles`).
  - Catatan GC-02: Opsi *Ingat saya* otomatis dinonaktifkan untuk akun admin dan sesi memiliki *idle timeout* lebih ketat.
- **Guru (`guru@garudacerdas.id`)**:
  - Ringkasan CMS, kurasi & kelola Bank Soal, penyusunan Paket Ujian, serta monitoring Analitik Siswa.
- **Orang Tua / Wali (`wali@garudacerdas.id`)**:
  - Portal Pilih Profil Belajar (`/guardian/dashboard`), berpindah ke konteks belajar anak SD (`POST /api/v1/auth/switch-context` dengan rotasi sesi otomatis), serta keluar kembali ke dashboard orang tua melalui banner pendampingan.
- **Siswa SMA (`siswa@garudacerdas.id`)**:
  - Dashboard Siswa GC-03 (`/lms`), Katalog Paket & Voucher (`/lms/paket`), CBT Ujian (`/lms/ujian/[examId]`), Riwayat & Hasil (`/lms/riwayat`), Latihan AI (`/lms/latihan-ai`), Profil Kemampuan (`/lms/profil-ai`), dan Akun & Keamanan (`/lms/akun`).

---

## 4. Sumber Data & Auto-Seed

Seluruh akun di atas dibuat secara **idempoten** (tidak menimpa data yang sudah ada) setiap kali container `backend` menyala melalui:
- Auto-migration: `alembic upgrade head` (`0001_initial_schema` → `0002_registration_module` → `0003_auth_access_management`)
- Seeder: [`backend/app/db/seed.py`](../backend/app/db/seed.py)
