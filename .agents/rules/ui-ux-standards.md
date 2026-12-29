# Aturan Standar UI/UX Garuda Cerdas

Aturan ini berlaku untuk seluruh perubahan antarmuka di `frontend/`:

1. **Zero System Jargon di UI:** Jangan pernah menampilkan label status internal/teknis seperti `Mode Preview Lokal`, `Auto-Sync DB`, `PostgreSQL`, `Mode Demo`, `Mockup`, `Argon2id`, `E.164`, `(CORE)`, `TERMS-v1...`, atau kode enum mentah (`PENDING_CONSENT`, `ACTIVE`, dll.) pada teks yang dilihat pengguna. Gunakan bahasa Indonesia yang bersih, ramah, dan natural.
2. **Tanpa Card & Border Berlapis:** Hindari membungkus daftar info, ilustrasi pendamping, atau checkbox dengan kotak border tambahan di dalam card. Gunakan maksimal 1 lapisan permukaan utama dan biarkan elemen pendamping bernapas langsung di atas kanvas.
3. **Tanpa Badge Dekoratif Berlebihan:** Hindari pil/badge status yang tidak fungsional, terutama di header/navbar.
4. **Auto-Responsive Wajib:** Pastikan setiap layar bekerja bersih tanpa horizontal scroll atau teks terpotong pada mobile (`390px`), laptop (`1024px`), desktop (`1440px`), dan widescreen (`1920px`).
5. **Acuan Lengkap:** Ikuti token warna, tipografi, dan pola tata letak di `docs/DESIGN-SYSTEM.md` serta skill `.agents/skills/garuda-ui-ux/SKILL.md`.
