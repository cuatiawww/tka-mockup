"""GC-10 Adaptive Isomorphic Question Generator & Explainable AI Career/Study Planner Engine.

Generates fresh randomized mathematical variations (same pattern/competency, new numbers)
and parallel Kemendikdasmen-style TKA SMA literacy items targeted at a student's missed items,
plus transparent, non-clinical study strategy & university exploration guidance (Section 7).
"""

from __future__ import annotations

import math
import random
from typing import Any
from uuid import uuid4


# ---------------------------------------------------------------------------
# 1. Parametric Isomorphic Math Generators (Same Pattern, Fresh Numbers!)
# ---------------------------------------------------------------------------


def _make_options(correct_val: str, distractors: list[str], rng: random.Random) -> tuple[list[dict[str, str]], str]:
    pool = [correct_val]
    for d in distractors:
        if d != correct_val and d not in pool:
            pool.append(d)
    while len(pool) < 4:
        pool.append(f"{int(correct_val) + rng.choice([-7, -5, 5, 7])}" if correct_val.lstrip("-").isdigit() else f"Opsi {len(pool)+1}")
    pool = pool[:4]
    rng.shuffle(pool)
    labels = ["A", "B", "C", "D"]
    opts = [{"label": labels[i], "text": pool[i]} for i in range(4)]
    correct_label = labels[pool.index(correct_val)]
    return opts, correct_label


def _gen_spldv(rng: random.Random) -> dict[str, Any]:
    x = rng.randint(2, 9)
    y = rng.randint(1, 8)
    a1 = rng.randint(2, 5)
    b1 = rng.randint(1, 4)
    c1 = a1 * x + b1 * y
    diff = x - y
    k1 = rng.randint(2, 4)
    k2 = rng.randint(1, 3)
    ans = k1 * x + k2 * y
    opts, corr = _make_options(str(ans), [str(ans - 2), str(ans + 2), str(ans + 4), str(ans - 3)], rng)
    sign_txt = f"x − y = {diff}" if diff >= 0 else f"y − x = {abs(diff)}"
    return {
        "id": f"iso-mtk-spldv-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Persamaan Linear (SPLDV)",
        "variation_tag": "Variasi Angka Baru • Pola SPLDV",
        "stimulus": None,
        "stem": f"Diketahui sistem persamaan linear {a1}x + {b1}y = {c1} dan {sign_txt}. Berapakah nilai dari {k1}x + {k2}y?",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Dari persamaan kedua diperoleh hubungan x = y + ({diff}). "
            f"Substitusikan ke persamaan pertama sehingga ditemukan x = {x} dan y = {y}. "
            f"Maka {k1}({x}) + {k2}({y}) = {k1 * x} + {k2 * y} = {ans}."
        ),
    }


def _gen_quadratic_product(rng: random.Random) -> dict[str, Any]:
    r1 = rng.randint(2, 8)
    r2 = rng.randint(r1 + 1, 13)
    s = r1 + r2
    d = r2 - r1
    prod = r1 * r2
    opts, corr = _make_options(str(prod), [str(prod - r1), str(prod + r2), str(prod + 4), str(max(1, prod - 6))], rng)
    return {
        "id": f"iso-mtk-quad-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Aljabar & Persamaan Kuadrat",
        "variation_tag": "Variasi Angka Baru • Pola Jumlah & Selisih",
        "stimulus": None,
        "stem": f"Jumlah dua bilangan bulat positif adalah {s} dan selisih keduanya adalah {d}. Hasil kali kedua bilangan tersebut adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Misalkan kedua bilangan adalah a dan b dengan a + b = {s} dan a − b = {d}. "
            f"Jumlahkan kedua persamaan: 2a = {s + d} sehingga a = {r2}, lalu b = {s} − {r2} = {r1}. "
            f"Hasil kalinya adalah {r2} × {r1} = {prod}."
        ),
    }


def _gen_arithmetic_seq(rng: random.Random) -> dict[str, Any]:
    a = rng.randint(3, 12)
    b = rng.randint(2, 6)
    n1 = rng.randint(3, 5)
    n2 = rng.randint(7, 10)
    u_n1 = a + (n1 - 1) * b
    u_n2 = a + (n2 - 1) * b
    target_n = rng.randint(12, 16)
    ans = a + (target_n - 1) * b
    opts, corr = _make_options(str(ans), [str(ans - b), str(ans + b), str(ans + 2 * b), str(ans - 2 * b)], rng)
    return {
        "id": f"iso-mtk-barisan-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Barisan & Deret Aritmetika",
        "variation_tag": "Variasi Angka Baru • Pola Barisan Aritmetika",
        "stimulus": None,
        "stem": f"Suatu barisan aritmetika memiliki suku ke-{n1} bernilai {u_n1} dan suku ke-{n2} bernilai {u_n2}. Nilai suku ke-{target_n} barisan tersebut adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Beda barisan b = ({u_n2} − {u_n1}) / ({n2} − {n1}) = {b}. "
            f"Suku pertama a = {u_n1} − ({n1 - 1})×{b} = {a}. "
            f"Maka U{target_n} = {a} + ({target_n - 1})×{b} = {ans}."
        ),
    }


def _gen_statistics_mean(rng: random.Random) -> dict[str, Any]:
    n1 = rng.choice([8, 10, 12, 15])
    m1 = rng.choice([72, 74, 76, 78, 80])
    extra = rng.choice([2, 4, 5])
    # Choose new mean cleanly divisible
    delta = rng.choice([2, 3, 4])
    new_mean = m1 + delta
    needed_total = (n1 + extra) * new_mean - n1 * m1
    avg_extra = needed_total / extra
    if not avg_extra.is_integer() or avg_extra > 100:
        # Adjust cleanly so score stays within realistic 0..100 range
        extra = 2
        n1 = 8
        m1 = 75
        new_mean = 78
        needed_total = (n1 + extra) * new_mean - n1 * m1
        avg_extra = needed_total / extra
    ans = int(avg_extra)
    opts, corr = _make_options(str(ans), [str(ans - 3), str(ans + 2), str(ans - 5), str(ans + 4)], rng)
    return {
        "id": f"iso-mtk-stat-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Statistika & Peluang",
        "variation_tag": "Variasi Angka Baru • Pola Rata-Rata Gabungan",
        "stimulus": None,
        "stem": f"Nilai rata-rata try out Matematika dari {n1} siswa adalah {m1}. Setelah {extra} siswa susulan bergabung, rata-rata kelas naik menjadi {new_mean}. Rata-rata nilai {extra} siswa susulan tersebut adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Total nilai awal = {n1} × {m1} = {n1 * m1}. "
            f"Total nilai baru = {n1 + extra} × {new_mean} = {(n1 + extra) * new_mean}. "
            f"Selisihnya = {needed_total}, sehingga rata-rata {extra} siswa susulan = {needed_total} / {extra} = {ans}."
        ),
    }


def _gen_probability(rng: random.Random) -> dict[str, Any]:
    red = rng.randint(3, 6)
    blue = rng.randint(2, 5)
    green = rng.randint(1, 4)
    total = red + blue + green
    g = math.gcd(red, total)
    ans = f"{red // g}/{total // g}"
    d1_g = math.gcd(blue, total)
    d2_g = math.gcd(green, total)
    d3_g = math.gcd(red + green, total)
    opts, corr = _make_options(
        ans,
        [f"{blue // d1_g}/{total // d1_g}", f"{green // d2_g}/{total // d2_g}", f"{(red + green) // d3_g}/{total // d3_g}", f"1/{total}"],
        rng,
    )
    return {
        "id": f"iso-mtk-prob-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Statistika & Peluang",
        "variation_tag": "Variasi Angka Baru • Pola Peluang Kejadian",
        "stimulus": None,
        "stem": f"Dalam sebuah kotak terdapat {red} bola merah, {blue} bola biru, dan {green} bola hijau. Jika diambil 1 bola secara acak, berapakah peluang terambilnya bola merah?",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Jumlah seluruh bola = {red} + {blue} + {green} = {total}. "
            f"Peluang terambil bola merah = {red}/{total} = {ans}."
        ),
    }


def _gen_function_comp(rng: random.Random) -> dict[str, Any]:
    a = rng.randint(2, 4)
    b = rng.randint(1, 6)
    c = rng.randint(1, 5)
    x_val = rng.randint(2, 5)
    gx = x_val + c
    ans = a * gx - b
    opts, corr = _make_options(str(ans), [str(ans + 2), str(ans - 2), str(a * x_val - b + c), str(ans + 4)], rng)
    return {
        "id": f"iso-mtk-func-{uuid4().hex[:8]}",
        "subject_id": "matematika-wajib",
        "subject_name": "Matematika Wajib",
        "competency_name": "Fungsi & Komposisi",
        "variation_tag": "Variasi Angka Baru • Pola Komposisi Fungsi",
        "stimulus": None,
        "stem": f"Diketahui fungsi f(x) = {a}x − {b} dan g(x) = x + {c}. Nilai dari (f ∘ g)({x_val}) adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"Hitung terlebih dahulu g({x_val}) = {x_val} + {c} = {gx}. "
            f"Kemudian substitusikan ke f({gx}) = {a}({gx}) − {b} = {a * gx} − {b} = {ans}."
        ),
    }


MATH_GENERATORS = [
    _gen_spldv,
    _gen_quadratic_product,
    _gen_arithmetic_seq,
    _gen_statistics_mean,
    _gen_probability,
    _gen_function_comp,
]

# ---------------------------------------------------------------------------
# 2. Parametric Isomorphic Generators — Bahasa Indonesia, Bahasa Inggris & Mapel Pilihan
#    (Same competency & cognitive pattern, fresh randomized context/theme/data/wording!)
# ---------------------------------------------------------------------------


def _gen_bin_main_idea(rng: random.Random) -> dict[str, Any]:
    months = rng.choice(["empat bulan", "enam bulan", "satu semester", "satu tahun"])
    pct = rng.choice([32, 38, 42, 45, 50])
    scenarios = [
        {
            "stimulus": (
                f"Penerapan lubang biopori di halaman sekolah selama {months} terakhir tidak hanya mengurangi volume sampah organik kantin hingga {pct}%, "
                f"tetapi juga mempercepat daya resap air hujan sehingga genangan di lapangan berkurang drastis."
            ),
            "correct": "Penerapan lubang biopori di sekolah memberikan manfaat ganda bagi pengurangan sampah organik dan daya resap air hujan.",
            "distractors": [
                f"Volume sampah organik di kantin sekolah selalu meningkat sebesar {pct}% setiap musim hujan.",
                f"Semua lapangan sekolah di Indonesia memerlukan {months} untuk bebas dari genangan air.",
                "Kompos dari lubang biopori menjadi satu-satunya sumber pendanaan kebun sekolah.",
            ],
            "explain": "Kalimat inti memaparkan dua manfaat utama lubang biopori (mengurangi sampah organik dan meningkatkan resapan air), sehingga opsi tersebut paling utuh merangkum gagasan utama.",
        },
        {
            "stimulus": (
                f"Survei literasi di {rng.choice([25, 35, 40, 50])} perpustakaan daerah mencatat kunjungan pelajar naik {pct}% setelah pengelola "
                f"menghadirkan ruang diskusi kelompok dan katalog buku digital lokal. Menariknya, peminjaman buku cetak fiksi tetap stabil sepanjang {months} pengamatan."
            ),
            "correct": "Penataan ruang kolaboratif dan layanan digital meningkatkan kunjungan pelajar tanpa mematikan minat baca buku cetak.",
            "distractors": [
                "Koleksi buku digital lokal menggantikan sepenuhnya minat pelajar terhadap buku cetak fiksi.",
                f"Pelajar hanya berkunjung ke perpustakaan daerah selama {months} menjelang ujian nasional.",
                "Perpustakaan daerah sebaiknya menghentikan pengadaan seluruh buku cetak fiksi.",
            ],
            "explain": f"Bukti teks menunjukkan kenaikan kunjungan {pct}% berkat ruang diskusi & katalog digital, sementara peminjaman buku cetak tetap stabil.",
        },
        {
            "stimulus": (
                f"Program armada bus listrik di koridor pendidikan mampu menekan emisi partikel halus hingga {pct}% sekaligus menurunkan kebisingan jalan. "
                f"Namun, perluasan penggunaannya dalam {months} ke depan tetap membutuhkan penambahan titik pengisian daya dan integrasi tarif antarmoda."
            ),
            "correct": "Bus listrik memberi manfaat lingkungan yang nyata namun percepatan adopsinya memerlukan infrastruktur pengisian daya dan integrasi tarif.",
            "distractors": [
                "Kebisingan jalan di kawasan sekolah hanya dapat diatasi dengan melarang kendaraan pribadi.",
                f"Tarif antarmoda turun {pct}% sejak seluruh armada bus listrik beroperasi penuh.",
                "Infrastruktur pengisian daya tidak berpengaruh terhadap minat masyarakat memakai transportasi publik.",
            ],
            "explain": "Paragraf menggabungkan manfaat lingkungan bus listrik dengan syarat percepatan adopsi di kalimat kedua.",
        },
        {
            "stimulus": (
                f"Penerapan sistem irigasi tetes berbasis sensor kelembapan oleh kelompok tani muda menghemat pemakaian air hingga {pct}% selama {months} musim kemarau. "
                f"Efisiensi ini turut menjaga stabilitas panen hortikultura meski curah hujan berada di bawah rata-rata."
            ),
            "correct": "Sistem irigasi tetes berbasis sensor efektif menghemat air sekaligus menjaga kestabilan hasil panen pada musim kemarau.",
            "distractors": [
                f"Hasil panen hortikultura menurun {pct}% akibat penerapan sensor kelembapan tanah.",
                "Petani muda hanya menanam komoditas hortikultura saat curah hujan tinggi.",
                f"Musim kemarau berlangsung tepat selama {months} di seluruh wilayah sentra pangan.",
            ],
            "explain": "Gagasan pokok merangkum dua dampak utama irigasi tetes bersensor: penghematan air dan stabilitas panen saat kemarau.",
        },
    ]
    sc = rng.choice(scenarios)
    opts, corr = _make_options(sc["correct"], sc["distractors"], rng)
    return {
        "id": f"iso-bin-main-{uuid4().hex[:8]}",
        "subject_id": "bahasa-indonesia",
        "subject_name": "Bahasa Indonesia",
        "competency_name": "Menentukan Gagasan Utama",
        "variation_tag": "Variasi Bacaan & Data • Pola Gagasan Utama",
        "stimulus": sc["stimulus"],
        "stem": "Gagasan utama paragraf tersebut adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": sc["explain"],
    }


def _gen_bin_cohesion(rng: random.Random) -> dict[str, Any]:
    mins = rng.choice([25, 30, 35])
    scenarios = [
        {
            "stimulus": (
                f"Sesi belajar singkat namun rutin {mins} menit setiap sore terbukti memperkuat daya ingat jangka panjang. "
                f"Namun, sebagian besar siswa masih memilih sistem kebut semalam menjelang ujian karena merasa materi selesai lebih cepat."
            ),
            "stem": "Hubungan antarkalimat yang ditandai kata 'Namun' pada teks tersebut adalah...",
            "correct": "Hubungan pertentangan antara metode belajar efektif dan kebiasaan yang masih sering dilakukan siswa.",
            "distractors": [
                "Hubungan sebab akibat bahwa belajar rutin menyebabkan kelelahan menjelang ujian.",
                "Hubungan perincian langkah menyusun jadwal belajar semalam suntuk.",
                "Hubungan perbandingan waktu antara pelajaran matematika dan literasi.",
            ],
            "explain": "Konjungsi antarkalimat 'Namun' menyatakan pertentangan antara dua gagasan yang berlawanan.",
        },
        {
            "stimulus": (
                f"Sebagian siswa kerap langsung membaca pilihan jawaban tanpa mencermati kata kunci pada stimulus bacaan. "
                f"Oleh karena itu, mereka sering terjebak pada opsi pengecoh yang hanya memuat sebagian informasi teks."
            ),
            "stem": "Hubungan antara kalimat pertama dan kalimat kedua pada paragraf tersebut adalah...",
            "correct": "Hubungan sebab akibat atas kurang cermatnya membaca kata kunci terhadap kekeliruan memilih jawaban.",
            "distractors": [
                "Hubungan pertentangan antara membaca stimulus dan membaca pilihan jawaban.",
                "Hubungan penambahan contoh jenis soal pilihan ganda kompleks.",
                "Hubungan kronologis urutan pengerjaan soal dari nomor awal hingga akhir.",
            ],
            "explain": "Konjungsi 'Oleh karena itu' menandai hubungan sebab (kurang cermat membaca kata kunci) dan akibat (terjebak opsi pengecoh).",
        },
        {
            "stimulus": (
                f"Ringkasan visual berbentuk peta konsep memudahkan siswa memahami keterkaitan antartopik dalam waktu {mins} menit. "
                f"Sementara itu, latihan soal bertahap lebih berperan menguji ketelitian saat menerapkan rumus pada kasus nyata."
            ),
            "stem": "Fungsi konjungsi 'Sementara itu' pada paragraf tersebut adalah menyatakan...",
            "correct": "Perbandingan peran yang saling melengkapi antara peta konsep dan latihan soal bertahap.",
            "distractors": [
                "Syarat mutlak bahwa peta konsep harus dibuat sebelum mengikuti ujian sekolah.",
                "Pertentangan tajam bahwa latihan soal membuat peta konsep tidak lagi berguna.",
                "Akibat langsung dari kebiasaan mencatat materi terlalu singkat.",
            ],
            "explain": "'Sementara itu' digunakan untuk membandingkan dua metode belajar yang memiliki fokus peran berbeda.",
        },
    ]
    sc = rng.choice(scenarios)
    opts, corr = _make_options(sc["correct"], sc["distractors"], rng)
    return {
        "id": f"iso-bin-coh-{uuid4().hex[:8]}",
        "subject_id": "bahasa-indonesia",
        "subject_name": "Bahasa Indonesia",
        "competency_name": "Koherensi & Hubungan Antarkalimat",
        "variation_tag": "Variasi Konteks & Konjungsi • Pola Koherensi Teks",
        "stimulus": sc["stimulus"],
        "stem": sc["stem"],
        "options": opts,
        "correct_label": corr,
        "explanation": sc["explain"],
    }


def _gen_bin_effective_sentence(rng: random.Random) -> dict[str, Any]:
    cases = [
        {
            "wrong": "Para siswa-siswa kelas XII diimbau agar supaya mengumpulkan berkas pendaftaran tepat waktu.",
            "correct": "Siswa kelas XII diimbau agar mengumpulkan berkas pendaftaran tepat waktu.",
            "distractors": [
                "Para siswa-siswa kelas XII diimbau agar mengumpulkan berkas pendaftaran tepat waktu.",
                "Siswa kelas XII diimbau agar supaya mengumpulkan berkas pendaftaran tepat waktu.",
                "Para seluruh siswa kelas XII diimbau supaya untuk mengumpulkan berkas tepat waktu.",
            ],
            "explain": "Bentuk 'para siswa-siswa' dan 'agar supaya' merupakan pleonasme (pengulangan makna berlebih). Kalimat efektif cukup memakai 'Siswa kelas XII ... agar ...'.",
        },
        {
            "wrong": "Tim peneliti sekolah melakukan analisa terhadap resiko penggunaan gawai secara berlebihan di malam hari.",
            "correct": "Tim peneliti sekolah melakukan analisis terhadap risiko penggunaan gawai secara berlebihan pada malam hari.",
            "distractors": [
                "Tim peneliti sekolah melakukan analisa terhadap risiko penggunaan gawai secara berlebihan di malam hari.",
                "Tim peneliti sekolah melakukan analisis terhadap resiko penggunaan gawai secara berlebihan di malam hari.",
                "Tim peneliti sekolah menganalisa resiko penggunaan gawai secara berlebihan di malam hari.",
            ],
            "explain": "Menurut KBBI/EYD V, bentuk baku adalah 'analisis' (bukan analisa) dan 'risiko' (bukan resiko), serta preposisi waktu baku 'pada malam hari'.",
        },
        {
            "wrong": "Dalam rapat komite membahas tentang jadwal simulasi try out tingkat provinsi secara mendetail.",
            "correct": "Rapat komite membahas jadwal simulasi try out tingkat provinsi secara terperinci.",
            "distractors": [
                "Di dalam rapat komite membahas tentang jadwal simulasi try out tingkat provinsi.",
                "Dalam rapat komite membicarakan mengenai jadwal simulasi try out secara mendetail.",
                "Rapat komite membahas tentang mengenai jadwal simulasi try out tingkat provinsi.",
            ],
            "explain": "Penggunaan 'Dalam ... membahas ...' menghilangkan subjek kalimat, dan verba transitif 'membahas' langsung diikuti objek tanpa kata depan 'tentang'.",
        },
    ]
    c = rng.choice(cases)
    opts, corr = _make_options(c["correct"], c["distractors"], rng)
    return {
        "id": f"iso-bin-eff-{uuid4().hex[:8]}",
        "subject_id": "bahasa-indonesia",
        "subject_name": "Bahasa Indonesia",
        "competency_name": "Kalimat Efektif & Kebakuan EYD",
        "variation_tag": "Variasi Kalimat & Kata Baku • Pola Kalimat Efektif",
        "stimulus": f"Perhatikan kalimat tidak efektif berikut:\n\"{c['wrong']}\"",
        "stem": "Perbaikan kalimat tersebut agar menjadi kalimat efektif dan baku adalah...",
        "options": opts,
        "correct_label": corr,
        "explanation": c["explain"],
    }


def _gen_big_inference(rng: random.Random) -> dict[str, Any]:
    mins = rng.choice([15, 20, 25])
    schools = rng.choice(["eight", "twelve", "fifteen"])
    scenarios = [
        {
            "stimulus": (
                f"Several high schools have set up peer-tutoring corners in their libraries after class. "
                f"Students who struggle with specific topics discuss practice items with trained senior tutors in {mins}-minute sessions, "
                f"which simultaneously helps the tutors reinforce their own conceptual mastery."
            ),
            "stem": "What can be inferred from the passage about the peer-tutoring corner?",
            "correct": "Both the learners needing help and the senior tutors gain academic benefits from the sessions.",
            "distractors": [
                "The peer-tutoring corner completely replaces regular teacher-led classes.",
                f"Only students scoring above 90 may enter the library for {mins} minutes.",
                "Senior tutors are discouraged from reviewing foundational concepts.",
            ],
            "explain": "Teks menjelaskan siswa yang kesulitan mendapat pendampingan sekaligus tutor senior memperkuat pemahaman konsepnya sendiri, sehingga keduanya mendapat manfaat akademik.",
        },
        {
            "stimulus": (
                f"Community rainwater harvesting tanks installed across {schools} highland schools have cut monthly municipal water expenses by nearly half. "
                f"Students also join weekly filter inspections, turning the sustainability initiative into a hands-on environmental science lesson."
            ),
            "stem": "According to the passage, what additional educational value does the rainwater system provide?",
            "correct": "Students gain practical environmental science learning by taking part in weekly filter inspections.",
            "distractors": [
                "Schools no longer need to teach classroom biology or chemistry.",
                "Monthly electricity bills are completely eliminated by the water tanks.",
                f"Only {schools} students are allowed to use the school water supply.",
            ],
            "explain": "Kalimat kedua menyatakan secara langsung bahwa keterlibatan siswa memeriksa filter tiap pekan mengubah proyek tersebut menjadi praktik sains lingkungan.",
        },
        {
            "stimulus": (
                f"While short {mins}-second revision videos help learners recall formulas quickly before quizzes, educational researchers caution "
                f"that relying exclusively on bite-sized clips weakens the sustained focus needed for lengthy analytical passages."
            ),
            "stem": "What is the researchers' main point regarding short revision videos?",
            "correct": "Short clips are useful as a quick supplement, not as a complete replacement for sustained reading.",
            "distractors": [
                "Short revision videos have zero value for remembering scientific formulas.",
                "Analytical texts should be shortened to fit inside brief video clips.",
                "Quizzes no longer evaluate reading stamina or conceptual reasoning.",
            ],
            "explain": "Peneliti mengakui manfaat ulasan cepat namun memperingatkan risiko ketergantungan penuh (relying exclusively), artinya video singkat ideal sebagai pelengkap.",
        },
        {
            "stimulus": (
                f"After converting an unused rooftop into a student-managed herb garden, {schools} urban schools observed higher cafeteria vegetable consumption "
                f"and stronger teamwork across grades during {mins}-minute afternoon watering shifts."
            ),
            "stem": "Which conclusion is best supported by the passage?",
            "correct": "Student-run rooftop gardens encourage healthier eating habits while strengthening cross-grade collaboration.",
            "distractors": [
                "Urban schools plan to close their regular cafeterias permanently.",
                "Only biology majors are allowed to participate in rooftop gardening.",
                "Afternoon watering shifts replaced all physical education classes.",
            ],
            "explain": "Bukti teks menunjukkan dua dampak positif langsung: peningkatan konsumsi sayur di kantin dan kolaborasi antartingkat yang lebih erat.",
        },
    ]
    sc = rng.choice(scenarios)
    opts, corr = _make_options(sc["correct"], sc["distractors"], rng)
    return {
        "id": f"iso-big-inf-{uuid4().hex[:8]}",
        "subject_id": "bahasa-inggris",
        "subject_name": "Bahasa Inggris",
        "competency_name": "Reading Comprehension & Inference",
        "variation_tag": "Variasi Teks & Konteks • Reading Inference",
        "stimulus": sc["stimulus"],
        "stem": sc["stem"],
        "options": opts,
        "correct_label": corr,
        "explanation": sc["explain"],
    }


def _gen_big_vocab_context(rng: random.Random) -> dict[str, Any]:
    mins = rng.choice([20, 25, 30])
    items = [
        {
            "word": "mitigate",
            "stimulus": f"By dividing study sessions into focused {mins}-minute blocks with short breaks, students can mitigate mental fatigue during exam week.",
            "correct": "Reduce",
            "distractors": ["Worsen", "Ignore", "Delay"],
            "explain": "Dalam konteks jeda belajar terstruktur, 'mitigate mental fatigue' berarti mengurangi atau meredakan kelelahan mental (reduce).",
        },
        {
            "word": "foster",
            "stimulus": "Open classroom debates on real-world case studies help teachers foster critical thinking and respectful listening among teenagers.",
            "correct": "Encourage and develop",
            "distractors": ["Prohibit strictly", "Replace suddenly", "Measure inaccurately"],
            "explain": "'Foster critical thinking' bermakna menumbuhkan, mendorong, dan mengembangkan kemampuan berpikir kritis (encourage and develop).",
        },
        {
            "word": "feasible",
            "stimulus": "Before launching the solar-powered charging bench, the robotics club checked whether the budget and materials were feasible within one semester.",
            "correct": "Practical and achievable",
            "distractors": ["Impossible to finish", "Unnecessarily expensive", "Completely outdated"],
            "explain": "Kata 'feasible' berarti layak dilaksanakan dan realistis dicapai sesuai sumber daya yang tersedia (practical and achievable).",
        },
        {
            "word": "discrepancy",
            "stimulus": "During the chemistry lab audit, the students noticed a small discrepancy between their predicted yield and the measured mass on the digital scale.",
            "correct": "Difference or mismatch",
            "distractors": ["Exact agreement", "Permanent damage", "Rapid acceleration"],
            "explain": "'Discrepancy' antara hasil prediksi dan pengukuran berarti adanya perbedaan atau ketidaksesuaian (difference or mismatch).",
        },
        {
            "word": "resilient",
            "stimulus": "Coastal communities that restore mangrove belts become more resilient when facing seasonal high tides and strong winds.",
            "correct": "Able to recover and withstand pressure",
            "distractors": ["Easily damaged by minor change", "Unwilling to adapt", "Isolated from nearby towns"],
            "explain": "'Resilient' berarti tangguh serta mampu bertahan dan pulih cepat dari tekanan lingkungan (able to recover and withstand pressure).",
        },
    ]
    it = rng.choice(items)
    opts, corr = _make_options(it["correct"], it["distractors"], rng)
    return {
        "id": f"iso-big-voc-{uuid4().hex[:8]}",
        "subject_id": "bahasa-inggris",
        "subject_name": "Bahasa Inggris",
        "competency_name": "Vocabulary in Context",
        "variation_tag": "Variasi Kalimat & Kosakata • Contextual Meaning",
        "stimulus": it["stimulus"],
        "stem": f"The word '{it['word']}' in the sentence is closest in meaning to...",
        "options": opts,
        "correct_label": corr,
        "explanation": it["explain"],
    }


def _gen_big_grammar_cohesion(rng: random.Random) -> dict[str, Any]:
    cases = [
        {
            "stimulus": "_____ the heavy rain flooded the main road, the debate team arrived at the auditorium on time.",
            "stem": "Choose the most appropriate connector to complete the sentence:",
            "correct": "Although",
            "distractors": ["Because", "Therefore", "Despite"],
            "explain": "Kalimat menyatakan pertentangan yang diikuti klausa lengkap (subjek 'the heavy rain' + predikat 'flooded'), sehingga penghubung yang tepat adalah 'Although' (bukan 'Despite' yang diikuti frasa nomina).",
        },
        {
            "stimulus": "_____ the tight deadline, the student committee delivered an engaging science exhibition.",
            "stem": "Choose the most appropriate preposition to complete the sentence:",
            "correct": "Despite",
            "distractors": ["Although", "Whereas", "However"],
            "explain": "'The tight deadline' adalah frasa nomina (noun phrase), bukan klausa lengkap; maka penghubung pertentangan yang tepat adalah 'Despite'.",
        },
        {
            "stimulus": "The school laboratory failed to calibrate the sensors on Monday; _____, the physics measurements had to be repeated on Wednesday.",
            "stem": "Which transition word best connects the cause and result?",
            "correct": "consequently",
            "distractors": ["nevertheless", "meanwhile", "otherwise"],
            "explain": "Bagian kedua merupakan akibat langsung dari kegagalan kalibrasi sensor, sehingga transisi sebab-akibat yang tepat adalah 'consequently'.",
        },
        {
            "stimulus": "You will not receive automatic feedback on the practice set _____ you click the final submit button.",
            "stem": "Choose the most accurate conjunction to complete the conditional sentence:",
            "correct": "unless",
            "distractors": ["since", "during", "moreover"],
            "explain": "'Unless' bermakna 'kecuali jika' (if not), tepat untuk menyatakan syarat agar umpan balik otomatis muncul.",
        },
    ]
    c = rng.choice(cases)
    opts, corr = _make_options(c["correct"], c["distractors"], rng)
    return {
        "id": f"iso-big-grm-{uuid4().hex[:8]}",
        "subject_id": "bahasa-inggris",
        "subject_name": "Bahasa Inggris",
        "competency_name": "Grammar & Discourse Connectors",
        "variation_tag": "Variasi Struktur Kalimat • Cohesion & Grammar",
        "stimulus": c["stimulus"],
        "stem": c["stem"],
        "options": opts,
        "correct_label": corr,
        "explanation": c["explain"],
    }


def _gen_fisika_mechanics(rng: random.Random) -> dict[str, Any]:
    if rng.choice([True, False]):
        m = rng.randint(2, 8) * 2  # even mass kg
        v = rng.randint(3, 9)  # m/s
        ek = int(0.5 * m * v * v)
        opts, corr = _make_options(
            f"{ek} J",
            [f"{m * v} J", f"{m * v * v} J", f"{ek + m * 2} J", f"{max(4, ek - v * 2)} J"],
            rng,
        )
        return {
            "id": f"iso-fis-ek-{uuid4().hex[:8]}",
            "subject_id": "fisika",
            "subject_name": "Fisika (Pilihan)",
            "competency_name": "Usaha & Energi Kinetik",
            "variation_tag": "Variasi Data & Angka • Pola Energi Kinetik",
            "stimulus": f"Sebuah troli praktikum bermassa {m} kg bergerak lurus pada lintasan datar dengan kelajuan tetap {v} m/s.",
            "stem": "Berapakah besar energi kinetik troli tersebut?",
            "options": opts,
            "correct_label": corr,
            "explanation": f"Gunakan rumus Ek = 1/2 × m × v² = 1/2 × {m} × {v}² = {m // 2} × {v * v} = {ek} Joule.",
        }
    m = rng.randint(3, 12)
    a = rng.randint(2, 6)
    f_net = m * a
    opts, corr = _make_options(
        f"{f_net} N",
        [f"{m + a} N", f"{f_net + m} N", f"{max(2, f_net - a)} N", f"{f_net * 2} N"],
        rng,
    )
    return {
        "id": f"iso-fis-n2-{uuid4().hex[:8]}",
        "subject_id": "fisika",
        "subject_name": "Fisika (Pilihan)",
        "competency_name": "Dinamika & Hukum II Newton",
        "variation_tag": "Variasi Data & Angka • Pola Hukum II Newton",
        "stimulus": f"Sebuah balok bermassa {m} kg berada di atas lantai licin dan ditarik gaya mendatar sehingga mengalami percepatan {a} m/s².",
        "stem": "Berapakah besar resultan gaya yang bekerja pada balok tersebut?",
        "options": opts,
        "correct_label": corr,
        "explanation": f"Berdasarkan Hukum II Newton, ΣF = m × a = {m} kg × {a} m/s² = {f_net} N.",
    }


def _gen_ekonomi_profit(rng: random.Random) -> dict[str, Any]:
    price = rng.choice([15000, 20000, 25000, 30000])
    var_cost = price - rng.choice([5000, 6000, 8000, 10000])
    qty = rng.choice([40, 50, 60, 80])
    fixed_cost = rng.choice([100000, 120000, 150000])
    profit = (price - var_cost) * qty - fixed_cost
    if profit <= 0:
        fixed_cost = 80000
        profit = (price - var_cost) * qty - fixed_cost
    opts, corr = _make_options(
        f"Rp{profit:,}".replace(",", "."),
        [
            f"Rp{(price * qty):,}".replace(",", "."),
            f"Rp{(profit + fixed_cost):,}".replace(",", "."),
            f"Rp{max(10000, profit - 40000):,}".replace(",", "."),
            f"Rp{(profit + 50000):,}".replace(",", "."),
        ],
        rng,
    )
    return {
        "id": f"iso-eko-pr-{uuid4().hex[:8]}",
        "subject_id": "ekonomi",
        "subject_name": "Ekonomi (Pilihan)",
        "competency_name": "Biaya Produksi & Laba Usaha",
        "variation_tag": "Variasi Data & Skenario • Pola Laba Bersih",
        "stimulus": (
            f"Unit kewirausahaan siswa menjual {qty} paket minuman sehat dengan harga Rp{price:,}/paket. "
            f"Biaya bahan baku (biaya variabel) sebesar Rp{var_cost:,}/paket dan biaya sewa stan (biaya tetap) sebesar Rp{fixed_cost:,}."
        ).replace(",", "."),
        "stem": "Berapakah laba bersih yang diperoleh unit usaha siswa tersebut?",
        "options": opts,
        "correct_label": corr,
        "explanation": (
            f"TR = {qty} × Rp{price:,} = Rp{price * qty:,}. "
            f"TC = Rp{fixed_cost:,} + ({qty} × Rp{var_cost:,}) = Rp{fixed_cost + var_cost * qty:,}. "
            f"Laba = TR − TC = Rp{profit:,}."
        ).replace(",", "."),
    }


BIN_GENERATORS = [_gen_bin_main_idea, _gen_bin_cohesion, _gen_bin_effective_sentence]
BIG_GENERATORS = [_gen_big_inference, _gen_big_vocab_context, _gen_big_grammar_cohesion]
ELECTIVE_GENERATORS = [_gen_fisika_mechanics, _gen_ekonomi_profit]


def generate_remediation_questions(
    weak_targets: list[dict[str, Any]],
    *,
    count: int = 6,
    subject_focus: str | None = None,
    seed: int | None = None,
) -> list[dict[str, Any]]:
    """Generate fresh randomized isomorphic questions across Math, B.Indonesia, B.Inggris, and Electives."""
    rng = random.Random(seed)
    questions: list[dict[str, Any]] = []

    focus = (subject_focus or "ALL").strip().upper()
    if focus == "MTK":
        subjects_priority = ["matematika-wajib"]
    elif focus == "BIN":
        subjects_priority = ["bahasa-indonesia"]
    elif focus == "BIG":
        subjects_priority = ["bahasa-inggris"]
    elif focus == "PILIHAN":
        subjects_priority = ["fisika", "ekonomi"]
    else:
        subjects_priority = []
        for t in weak_targets:
            sid = str(t.get("subject_id") or "").lower()
            if sid and sid not in subjects_priority:
                subjects_priority.append(sid)
        for fallback_sid in ("matematika-wajib", "bahasa-indonesia", "bahasa-inggris"):
            if fallback_sid not in subjects_priority:
                subjects_priority.append(fallback_sid)

    math_gens = list(MATH_GENERATORS)
    bin_gens = list(BIN_GENERATORS)
    big_gens = list(BIG_GENERATORS)
    elec_gens = list(ELECTIVE_GENERATORS)
    rng.shuffle(math_gens)
    rng.shuffle(bin_gens)
    rng.shuffle(big_gens)
    rng.shuffle(elec_gens)

    seen_stems: set[str] = set()
    idx = 0
    guard = 0
    while len(questions) < count and guard < count * 8:
        guard += 1
        sid = subjects_priority[idx % len(subjects_priority)]
        idx += 1
        if "matematika" in sid or "mtk" in sid:
            cand = math_gens[(idx - 1) % len(math_gens)](rng)
        elif "indonesia" in sid or "bin" in sid:
            cand = bin_gens[(idx - 1) % len(bin_gens)](rng)
        elif "inggris" in sid or "big" in sid:
            cand = big_gens[(idx - 1) % len(big_gens)](rng)
        elif "fisika" in sid or "ekonomi" in sid or "pilihan" in sid:
            cand = elec_gens[(idx - 1) % len(elec_gens)](rng)
        else:
            cand = math_gens[(idx - 1) % len(math_gens)](rng)

        sig = f"{cand.get('stimulus') or ''}||{cand.get('stem') or ''}"
        if sig in seen_stems and guard < count * 4:
            continue
        seen_stems.add(sig)
        questions.append(cand)

    for pos, q in enumerate(questions, start=1):
        q["position"] = pos
    return questions


# ---------------------------------------------------------------------------
# 3. Explainable AI Career & Study Planner Logic (Section 7 Guardrails!)
# ---------------------------------------------------------------------------


def build_non_clinical_study_notes(
    behavior_summary: dict[str, Any] | None,
    counts: dict[str, int] | None,
) -> list[dict[str, str]]:
    """Translate CBT telemetry into non-clinical, actionable study strategy notes (never psychological diagnosis!)."""
    notes: list[dict[str, str]] = []
    if not behavior_summary:
        return [
            {
                "category": "Strategi Latihan",
                "title": "Latihan Bertahap Berbasis Variasi Soal",
                "observation": "Data pola pengerjaan rinci akan semakin lengkap setelah beberapa sesi CBT terselesaikan.",
                "action": "Fokuskan 20–25 menit per sesi pada topik dengan capaian terendah lalu uji ulang menggunakan soal variasi baru.",
            }
        ]

    avg_sec = float(behavior_summary.get("estimated_avg_seconds_per_question") or 0)
    revisions = int(behavior_summary.get("answer_revisions") or 0)
    flags = int(behavior_summary.get("flag_changes") or 0)
    unanswered = int((counts or {}).get("unanswered") or 0)

    if avg_sec > 150:
        notes.append(
            {
                "category": "Manajemen Waktu",
                "title": "Atur Ritme pada Soal Hitungan Panjang",
                "observation": f"Rata-rata waktu per soal tercatat {int(avg_sec)} detik pada sesi terakhir.",
                "action": "Latih strategi melewati soal yang menyita waktu terlebih dahulu dengan fitur Ragu-ragu agar seluruh butir sempat terbaca.",
            }
        )
    elif avg_sec > 0 and avg_sec < 45:
        notes.append(
            {
                "category": "Ketelitian",
                "title": "Ketelitian Membaca Stimulus",
                "observation": f"Kecepatan pengerjaan rata-rata {int(avg_sec)} detik/soal tergolong cepat.",
                "action": "Luangkan beberapa detik ekstra memeriksa detail angka dan kata kunci pertanyaan sebelum mengunci jawaban.",
            }
        )
    else:
        notes.append(
            {
                "category": "Manajemen Waktu",
                "title": "Ritme Pengerjaan Stabil",
                "observation": f"Rata-rata waktu {int(avg_sec) or 90} detik/soal sudah cukup proporsional.",
                "action": "Pertahankan alokasi waktu khusus 3–5 menit di akhir sesi untuk meninjau ulang soal bertanda ragu-ragu.",
            }
        )

    if unanswered > 0:
        notes.append(
            {
                "category": "Kelengkapan Jawaban",
                "title": "Kurangi Soal Kosong",
                "observation": f"Terdapat {unanswered} soal yang belum terjawab pada sesi try out ini.",
                "action": "Karena kebijakan skoring tidak mengurangi nilai untuk jawaban salah, upayakan menjawab seluruh soal setelah mengeliminasi opsi yang jelas keliru.",
            }
        )

    if revisions > 12 or flags >= 3:
        notes.append(
            {
                "category": "Konsistensi Konsep",
                "title": "Penguatan Keyakinan Langkah Penyelesaian",
                "observation": f"Tercatat {revisions} kali perubahan jawaban dan {flags} tanda ragu-ragu selama pengerjaan.",
                "action": "Kerjakan latihan variasi soal berpola sama dengan angka/konteks berbeda untuk membangun kelancaran konsep.",
            }
        )

    return notes


def rank_exploration_programs(
    programs: list[dict[str, Any]],
    *,
    interest_tags: list[str],
    subject_scores: dict[str, float],
    attempts_count: int,
    total_questions_seen: int,
) -> list[dict[str, Any]]:
    """Explainable exploration ranking (NOT admission probability, never excludes programs solely by score — E2E-12!)."""
    norm_interests = {t.strip().lower() for t in interest_tags if t.strip()}
    ranked: list[dict[str, Any]] = []

    for p in programs:
        p_tags = [str(t).lower() for t in (p.get("interest_tags") or [])]
        matched_tags = [t for t in (p.get("interest_tags") or []) if str(t).lower() in norm_interests]
        rel_subjs = p.get("related_subjects") or []
        subj_evidence: list[str] = []
        subj_vals: list[float] = []
        for s_id in rel_subjs:
            if s_id in subject_scores:
                subj_vals.append(subject_scores[s_id])
                subj_evidence.append(f"{s_id}: {round(subject_scores[s_id])}%")

        # Balanced transparent score: interests weigh heavily so low pilot score never closes off options (E2E-12)
        interest_pts = len(matched_tags) * 35
        academic_pts = (sum(subj_vals) / len(subj_vals)) * 0.35 if subj_vals else 15.0
        total_rank = interest_pts + academic_pts

        reasons: list[str] = []
        if matched_tags:
            reasons.append(f"Selaras dengan minat yang kamu pilih: {', '.join(matched_tags)}.")
        if subj_evidence:
            reasons.append("Terhubung dengan mata pelajaran yang sedang kamu latih di try out ini.")
        if not reasons:
            reasons.append(f"Opsi eksplorasi pada rumpun {p['field']} untuk memperluas wawasan program studi.")

        limitation = (
            f"Data masih terbatas ({attempts_count} sesi, {total_questions_seen} soal); "
            "ini adalah opsi eksplorasi awal, bukan prediksi kelulusan atau penentuan bakat."
            if attempts_count < 3 or total_questions_seen < 30
            else "Gunakan sebagai bahan eksplorasi bersama katalog resmi perguruan tinggi dan diskusi guru BK/orang tua."
        )

        next_step = (
            f"Perkuat latihan mingguan pada mata pelajaran pendukung lalu bandingkan kurikulum resmi {p['name']}."
        )

        ranked.append(
            {
                **p,
                "program_id": str(p.get("id") or p.get("code") or ""),
                "_rank": total_rank,
                "matched_interests": matched_tags,
                "match_reasons": reasons,
                "limitation_note": limitation,
                "reason": " ".join(reasons),
                "limitations": limitation,
                "next_step": next_step,
            }
        )

    ranked.sort(key=lambda x: x["_rank"], reverse=True)
    return [
        {k: v for k, v in item.items() if k != "_rank"}
        for item in ranked[:5]
    ]


_SUBJECT_LABELS = {
    "matematika-wajib": "Matematika Wajib",
    "bahasa-indonesia": "Bahasa Indonesia",
    "bahasa-inggris": "Bahasa Inggris",
    "fisika": "Fisika",
    "ekonomi": "Ekonomi",
    "biologi": "Biologi",
}


def build_target_evaluation_insight(
    *,
    goal_mode: str,
    target_program_id: str | None,
    target_program_label: str | None,
    target_institution_name: str | None,
    target_score: int | None,
    latest_score: float | None,
    subject_scores: dict[str, float],
    programs_catalog: list[dict[str, Any]],
) -> dict[str, Any]:
    """Build transparent strength-aware AI guidance comparing current try-out strengths vs chosen target.
    Never excludes the student's target; always presents Path 1 (strengthen toward target) AND Path 2 (strength-aligned alternatives).
    """
    sorted_subjs = sorted(subject_scores.items(), key=lambda kv: kv[1], reverse=True)
    strongest = (
        {
            "subject_id": sorted_subjs[0][0],
            "subject_name": _SUBJECT_LABELS.get(sorted_subjs[0][0], sorted_subjs[0][0]),
            "score": round(sorted_subjs[0][1], 1),
        }
        if sorted_subjs
        else None
    )
    weakest = (
        {
            "subject_id": sorted_subjs[-1][0],
            "subject_name": _SUBJECT_LABELS.get(sorted_subjs[-1][0], sorted_subjs[-1][0]),
            "score": round(sorted_subjs[-1][1], 1),
        }
        if len(sorted_subjs) >= 2
        else strongest
    )

    tgt_score = target_score or 80
    gap = round(tgt_score - latest_score, 1) if latest_score is not None else None
    target_display = (
        f"{target_program_label} — {target_institution_name}"
        if target_program_label and target_institution_name
        else (target_program_label or "Eksplorasi Jurusan")
    )

    if latest_score is None:
        headline = (
            f"Kamu menargetkan {target_display}. Selesaikan try out pertama agar sistem dapat memetakan kekuatan mapelmu dan memberi rekomendasi jalur terarah."
            if goal_mode == "TARGETED" and target_program_label
            else "Selesaikan try out pertama agar sistem dapat memetakan kekuatan mapelmu serta menampilkan opsi jurusan yang selaras."
        )
        target_path_summary = "Mulai dengan 1 paket Try Out TKA SMA untuk melihat skor awal per mata pelajaran."
    elif goal_mode == "TARGETED" and target_program_label and gap is not None and gap > 0:
        strong_txt = (
            f"Kekuatan terbesarmu saat ini ada di {strongest['subject_name']} ({round(strongest['score'])}%). "
            if strongest
            else ""
        )
        weak_txt = (
            f"Area yang paling perlu diperkuat untuk mengejar targetmu adalah {weakest['subject_name']} ({round(weakest['score'])}%)."
            if weakest and (not strongest or weakest["subject_id"] != strongest["subject_id"])
            else "Terus tingkatkan latihan variasi soal secara rutin untuk menutup selisih skor."
        )
        headline = (
            f"Skor try out terakhirmu ({round(latest_score, 1)}/100) masih terpaut +{gap} poin dari target pribadi ({tgt_score}/100) untuk {target_display}. {strong_txt}{weak_txt}"
        )
        target_path_summary = (
            f"Target {target_display} tetap sepenuhnya terbuka untuk diperjuangkan. Fokuskan 2–3 sesi latihan variasi soal pada {weakest['subject_name'] if weakest else 'topik prioritas'} setiap minggu, lalu uji ulang di try out berikutnya."
        )
    else:
        strong_txt = (
            f"Kekuatan utamamu saat ini menonjol di {strongest['subject_name']} ({round(strongest['score'])}%). "
            if strongest
            else ""
        )
        headline = f"{strong_txt}Capaian try out terakhirmu ({round(latest_score, 1)}/100) menunjukkan fondasi yang baik untuk eksplorasi maupun penguatan menuju target {target_display}."
        target_path_summary = "Pertahankan ritme latihan variasi dan perluas latihan ke paket 65 soal lengkap agar stamina dan konsistensi skor makin stabil."

    # Path 2: Strength-based alternative study programs matching strongest subject (excluding exact current target)
    alternatives: list[dict[str, Any]] = []
    if strongest:
        s_id = strongest["subject_id"]
        s_name = strongest["subject_name"]
        for p in programs_catalog:
            if target_program_id and str(p.get("id")) == str(target_program_id):
                continue
            rel = [str(x).lower() for x in (p.get("related_subjects") or [])]
            if s_id.lower() in rel or s_name.lower() in rel:
                alternatives.append(
                    {
                        "program_id": str(p.get("id") or p.get("code") or ""),
                        "name": p.get("name"),
                        "field": p.get("field"),
                        "strength_badge": f"Selaras kekuatan {s_name} ({round(strongest['score'])}%)",
                        "why_it_fits": f"Program studi {p.get('name')} banyak bertumpu pada {s_name}, yang saat ini menjadi capaian terkuatmu pada hasil try out.",
                        "source_url": p.get("source_url") or "https://pddikti.kemdiktisaintek.go.id/",
                    }
                )
            if len(alternatives) >= 3:
                break

    return {
        "strongest_subject": strongest,
        "weakest_subject": weakest,
        "below_target": bool(gap is not None and gap > 0),
        "score_gap": gap,
        "headline": headline,
        "target_path_summary": target_path_summary,
        "strength_based_alternatives": alternatives,
        "non_exclusion_note": "Rekomendasi alternatif ini membantu memperluas pilihan berdasarkan kekuatan terkuatmu saat ini — bukan berarti target utamamu tertutup. Keputusan akhir sepenuhnya milikmu.",
    }
