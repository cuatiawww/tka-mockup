# Garuda Cerdas — UI/UX & Design System

Panduan resmi desain antarmuka, warna, tipografi, tata letak responsif, animasi, dan standar penulisan teks (*UX copywriting*) untuk platform **Garuda Cerdas (`garudacerdas.id`)**.

---

## 1. Prinsip Utama UI/UX

1. **Bersih & Tanpa Kotak Berlapis (*Anti Nested-Card*):**
   - Jangan membungkus semua elemen dengan card dan border. Gunakan maksimal **1 lapisan permukaan** (`bg-white rounded-3xl`) untuk form atau tabel utama.
   - Elemen pendukung seperti ilustrasi pendamping, daftar langkah singkat, checkbox persetujuan, dan catatan info diletakkan **langsung di atas kanvas** atau dipisahkan dengan garis tipis (`divide-y`) dan ruang kosong (*whitespace*) — **bukan** kotak border di dalam kotak border.
2. **Tanpa Badge Dekoratif Berlebihan:**
   - Hindari menumpuk pil/badge status yang tidak memberi aksi atau nilai langsung bagi pengguna.
   - Badge hanya dipakai untuk informasi fungsional penting (misalnya: jenjang `SD / SMP / SMA`, predikat nilai, atau status aktif/menunggu yang relevan untuk pengguna).
3. **Bahasa Produk yang Manusiawi (*Zero System Jargon*):**
   - **DILARANG** menampilkan teks teknis internal, status debug, mode simulasi/preview, nama database, nama algoritma, atau kode enum mentah di layar pengguna.
   - Daftar istilah yang **terlarang** muncul di UI publik/pengguna:
     - `Mode Preview Lokal`, `Auto-Sync DB`, `Auto-Sync PostgreSQL`, `Tersambung PostgreSQL API`, `Mode Demo`, `localStorage`, `Mockup`, `Argon2id`, `Format E.164`, `TERMS-v1.0-2026`, `(CORE)`, `PENDING_CONSENT`, `PENDING_VERIFICATION`, `ACTIVE`.
   - Ganti selalu dengan bahasa Indonesia yang singkat, ramah, jelas, dan langsung dipahami siswa, orang tua, maupun guru senior.
4. **Ramah Semua Kalangan Usia (*Senior-Friendly & Accessible*):**
   - Target klik minimal `44px–48px` (`min-h-[46px]`).
   - Ukuran teks input & isi minimal `14px–16px` dengan kontras teks ≥ WCAG AA (`#0F172A` / `#334155` di atas putih).
   - Alur kerja terstruktur lintas halaman (matriks + filter + pagination di halaman daftar; halaman terpisah untuk detail/editor), bukan menumpuk semua fitur dalam satu halaman panjang.

---

## 2. Sistem Warna (Brand Tokens)

| Token / Peran | Hex | Penggunaan |
| --- | --- | --- |
| **Crimson Primary** | `#B91C1C` | Tombol utama (CTA), indikator langkah aktif, tautan penting, aksen brand Garuda Cerdas |
| **Crimson Hover** | `#991B1B` | State hover tombol utama |
| **Crimson Soft Tint** | `#FEF2F2` / `#FFF6F6` | Latar lembut halaman registrasi/onboarding & highlight baris terpilih |
| **Crimson Border Soft** | `#FECACA` / `#F1E4E4` | Garis pemisah halus & border elemen fokus |
| **Gold Accent** | `#D97706` / `#F59E0B` | Status menunggu, peringatan ringan, aksen mahkota/paruh maskot |
| **Gold Soft Tint** | `#FFFBEB` | Latar lembut informasi persetujuan / catatan orang tua |
| **Emerald Success** | `#0F766E` / `#10B981` | Status berhasil, langkah selesai, akun aktif, akurasi tinggi |
| **Emerald Soft Tint** | `#ECFDF5` | Highlight keberhasilan & konfirmasi |
| **Ink Primary** | `#0F172A` | Judul utama, teks penting, sidebar eksekutif Admin/Guru (`AdminShell`) |
| **Ink Secondary** | `#334155` / `#475569` | Label form, paragraf deskripsi |
| **Ink Muted** | `#64748B` / `#94A3B8` | Teks pembantu, placeholder, footer |
| **Canvas Neutral** | `#F8FAFC` / `#FFFFFF` | Latar utama portal belajar & panel manajemen |
| **Border Default** | `#CBD5E1` / `#E2E8F0` | Border input form & garis pemisah tabel (`#F1F5F9` untuk divider halus) |

---

## 3. Tipografi & Hierarki

- **Font Utama:** Sans-serif modern (`Plus Jakarta Sans` / sistem UI sans), `tabular-nums` untuk skor, waktu ujian, NISN, dan angka statistik.
- **Skala Judul:**
  - Hero / Judul Halaman: `text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-[#0F172A]`
  - Subjudul Seksi: `text-lg sm:text-xl font-extrabold text-[#0F172A]`
  - Label Input: `text-xs font-bold text-[#334155] mb-1.5`
  - Isi & Input: `text-sm text-[#0F172A]`
  - Keterangan Pendamping: `text-xs text-[#64748B]`

---

## 4. Arsitektur Tata Letak Berbasis Peran

Setiap jenis halaman wajib dibedakan secara visual agar pengguna langsung mengenali konteksnya:

1. **Halaman Autentikasi & Registrasi (`/register`, `/login`):**
   - Latar gradasi hangat `from-[#FFF6F6] via-[#FFFBFB] to-white`.
   - Header bersih satu baris (`GARUDACERDAS` di kiri; `Tentang Sistem` + `Masuk` di kanan, `whitespace-nowrap`, tidak boleh terpotong).
   - Maksimal 1 permukaan form putih (`shadow-[0_8px_30px_rgba(15,23,42,0.05)]`) dengan kolom ilustrasi pendamping terbuka langsung di atas kanvas (`items-center`).
2. **Portal Murid (`/lms/*` — `StudentShell`):**
   - Sidebar kiri cerah & ramah di desktop + bottom navigation bar di mobile.
   - **Mode Ujian CBT (`/lms/ujian/[examId]`):** 100% bebas distraksi tanpa sidebar, 1 soal per layar, tombol `← Kembali`, timer hitung mundur menonjol, dan daftar nomor soal popup on-demand.
   - **Halaman Hasil (`/lms/hasil/[attemptId]`):** Interaktif berbasis Tab (`Ringkasan`, `Analisis AI`, `Pembahasan`).
3. **Panel Manajemen Admin & Guru (`/cms/*` — `AdminShell`):**
   - Sidebar gelap eksekutif `#0F172A` + kanvas penuh (`fluid full-width`) tanpa ruang mati kiri/kanan di layar lebar (`1920×1080`).
   - Halaman indeks memakai standar **Matriks Tabel + Filter + `PaginationBar`**, lalu klik item membuka halaman detail/editor terpisah.

---

## 5. Standar Auto-Responsive

Setiap halaman dan komponen **wajib** bekerja mulus tanpa *horizontal scroll* (`overflow-x-hidden`) dan tanpa teks terpotong di semua ukuran layar:

| Breakpoint | Lebar Acuan | Perilaku Tata Letak |
| --- | --- | --- |
| **Mobile** | `375px – 639px` | 1 kolom vertikal (`grid-cols-1`), header ringkas, tombol penuh bila perlu, tap target ≥ 44px |
| **Tablet** | `640px – 1023px` | 2 kolom seimbang untuk field pendek (`sm:grid-cols-2`), stepper tetap rapi (`flex-wrap`) |
| **Laptop** | `1024px – 1439px` | Split 2 kolom (`lg:grid-cols-12`, rasio 7:5 untuk form + ilustrasi), header penuh tanpa terpotong |
| **Desktop / Widescreen** | `1440px – 1920px+` | Form/onboarding terpusat (`max-w-5xl` / `max-w-4xl`); dashboard LMS & CMS menggunakan kanvas fluid penuh agar tidak ada whitespace mati di sisi kiri/kanan |

---

## 6. Aset Karakter & Animasi

- **Maskot:** `GarudaMascot` (`sm`, `md`, `lg`) dengan animasi halus (`gc-float`, `gc-blink`, `gc-sway`). Ukuran `sm` tidak menampilkan pil `"Siap TKA!"` agar tidak menutupi ilustrasi.
- **Karakter Sekolah Lokal (`/assets/characters/`):** `student-sd.svg`, `student-smp.svg`, `student-sma.svg`.
- **Animasi Lottie Lokal (`/assets/lottie/`):** `sparkles`, `books`, `lightbulb`, `grad-cap`, `trophy`, `rocket`, `direct-hit`, `laptop`, `owl`, `eagle`, `writing-hand`.
- **Aturan DOM Lottie:** Bungkus `<LottieBadge />` dengan `<div>` atau `<span>` — **jangan** di dalam `<p>` untuk mencegah error hydration React (`<div> cannot be a descendant of <p>`).
