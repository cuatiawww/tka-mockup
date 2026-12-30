# Dokumentasi Proyek — Garuda Cerdas

Folder `docs/` berisi dokumentasi terpusat mengenai perkembangan pengerjaan, standar UI/UX, pemetaan fitur, dan kebutuhan bisnis platform **Garuda Cerdas**.

## Daftar Dokumen

| Dokumen | Deskripsi |
| --- | --- |
| [DESIGN-SYSTEM.md](./DESIGN-SYSTEM.md) | Standar resmi UI/UX, sistem warna brand, tipografi, aturan anti nested-card, standar auto-responsive, animasi/aset, dan pedoman copywriting bebas jargon sistem. |
| [STAGING-ACCOUNTS.md](./STAGING-ACCOUNTS.md) | Daftar akun uji/staging (Super Admin, Guru, Orang Tua/Wali beserta anak SD, dan Siswa) yang di-seed otomatis di PostgreSQL beserta catatan keamanan produksi. |
| [PROGRESS.md](./PROGRESS.md) | Catatan progres pengerjaan dari Fase 0 hingga kondisi saat ini, hasil verifikasi teknis, dan roadmap tahap berikutnya. |
| [FEATURE-MATRIX.md](./FEATURE-MATRIX.md) | Matriks fitur lengkap lintas peran (`super_admin`, `guru`, `murid`), daftar rute/modul, serta perbandingan status Frontend vs Backend. |
| [BRD.md](./BRD.md) | *Business Requirements Document* (BRD): latar belakang, tujuan bisnis, ruang lingkup, persona, kebutuhan fungsional & non-fungsional, aturan penilaian & AI adaptif, model data, dan rencana rilis. |

## Dokumen Terkait di Repository

- [README.md](../README.md) — Panduan setup lokal, Docker Compose, Alembic auto-migration, dan CI/CD deployment.
- [.agents/skills/garuda-ui-ux/SKILL.md](../.agents/skills/garuda-ui-ux/SKILL.md) — Skill UI/UX & Design System untuk agent saat merancang atau memperbarui tampilan.
- [.agents/rules/ui-ux-standards.md](../.agents/rules/ui-ux-standards.md) — Aturan wajib UI/UX proyek (kebersihan label, anti-card berlapis, dan auto-responsive).
