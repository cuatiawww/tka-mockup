# TKA Mockup

Full-stack monorepo untuk **TKA Mockup** (Next.js frontend + FastAPI/SQLAlchemy/Alembic backend + PostgreSQL + Docker Compose + GitHub Actions CI/CD).

## Dokumentasi Proyek (`docs/`)

- [docs/PROGRESS.md](./docs/PROGRESS.md) — Progres pengerjaan sampai saat ini, hasil verifikasi, dan roadmap tahap berikutnya.
- [docs/FEATURE-MATRIX.md](./docs/FEATURE-MATRIX.md) — Matriks fitur lengkap lintas peran (`super_admin`, `guru`, `murid`) dan status Frontend vs Backend.
- [docs/BRD.md](./docs/BRD.md) — *Business Requirements Document* (kebutuhan bisnis, aturan penilaian/AI adaptif, model data, dan rencana rilis).

## Struktur Proyek

```text
tka-garuda-cerdas/
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   └── Dockerfile
├── backend/
│   ├── app/
│   ├── alembic/
│   ├── alembic.ini
│   ├── requirements.txt
│   └── Dockerfile
├── docs/
│   ├── README.md
│   ├── PROGRESS.md
│   ├── FEATURE-MATRIX.md
│   └── BRD.md
├── .github/
│   └── workflows/
│       └── deploy.yml
├── compose.yaml
├── compose.production.yaml
├── .env.example
├── .gitignore
└── README.md
```

## Quick Start (Docker Compose)

1. Salin file environment:

   ```bash
   cp .env.example .env
   ```

2. Jalankan seluruh service (PostgreSQL, FastAPI backend, Next.js frontend):

   ```bash
   docker compose up --build
   ```

3. Akses aplikasi:
   - Frontend: http://localhost:3000
   - Backend API Docs (Swagger): http://localhost:8000/docs
   - Backend Healthcheck: http://localhost:8000/api/v1/health
   - Database Healthcheck: http://localhost:8000/api/v1/health/db

## Development Lokal (Tanpa Docker)

### Frontend (`frontend/`)

```bash
cd frontend
npm ci
npm run dev
```

Menjalankan test & build frontend:

```bash
cd frontend
npm test
npm run build
```

### Backend (`backend/`)

```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### Migrasi Database (Alembic)

Pastikan PostgreSQL berjalan dan `DATABASE_URL` sudah sesuai, lalu:

```bash
# Buat revisi migrasi baru setelah menambahkan model di backend/app/models/
alembic revision --autogenerate -m "initial schema"

# Terapkan migrasi ke database
alembic upgrade head
```

Atau via Docker Compose:

```bash
docker compose exec backend alembic upgrade head
```

## Production & CI/CD Deployment

File `.github/workflows/deploy.yml` otomatis melakukan:
1. Build & push image production (`frontend` dan `backend`) ke **GitHub Container Registry (GHCR)** setiap push ke branch `main`.
2. SSH ke VPS untuk pull image terbaru, menjalankan `alembic upgrade head`, dan restart container lewat `compose.production.yaml`.

### Konfigurasi GitHub Repository

Tambahkan di **Settings → Secrets and variables → Actions**:

**Secrets:**
- `VPS_HOST` — IP atau hostname VPS
- `VPS_USER` — User SSH di VPS
- `VPS_SSH_KEY` — Private SSH key untuk login ke VPS
- `VPS_PORT` — *(opsional)* Port SSH (default `22`)
- `VPS_APP_DIR` — Path folder repo di VPS (mis. `/opt/projects/tka-garuda-cerdas`)
- `GHCR_TOKEN` — *(opsional jika repo private)* Personal Access Token dengan scope `read:packages` agar VPS bisa pull dari GHCR

**Variables:**
- `NEXT_PUBLIC_API_URL` — URL publik API backend (mis. `https://api.domain-anda.com/api/v1`)

### Menjalankan Production Manual di VPS

```bash
cp .env.example .env
# Edit .env (isi POSTGRES_PASSWORD, DATABASE_URL, CORS_ORIGINS, NEXT_PUBLIC_API_URL, dll.)
docker compose -f compose.production.yaml up -d --build
docker compose -f compose.production.yaml run --rm backend alembic upgrade head
```
