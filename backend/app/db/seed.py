"""Idempotent initial database seeder for Garuda Cerdas master data, RBAC, accounts & vouchers."""

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal
import hashlib
import json
from uuid import UUID, uuid4

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    AcademicYear,
    AccountConsent,
    AttemptResult,
    CbtAttempt,
    CbtAttemptAnswer,
    CbtAttemptAnswerRevision,
    CbtAttemptEvent,
    CbtAttemptQuestion,
    CbtAttemptSubmission,
    Competency,
    ConsentRecord,
    Grade,
    GradeSubject,
    GuardianLink,
    GuardianProfile,
    Level,
    MasterDataSource,
    PackagePublicationLog,
    PackageQuestionItem,
    PackageSection,
    PaymentVoucher,
    Permission,
    QuestionBankItem,
    QuestionKey,
    QuestionOption,
    QuestionReview,
    QuestionVersion,
    Role,
    RolePermission,
    School,
    StudentPackageGrant,
    StudentProfile,
    StudyProgram,
    Subject,
    SubjectCodeAlias,
    Topic,
    TryoutPackage,
    TryoutPackageVersion,
    User,
    UserRole,
    Voucher,
)

ROLES_SEED = [
    ("STUDENT", "Siswa"),
    ("GUARDIAN", "Orang Tua / Wali"),
    ("GURU", "Guru / Kontributor"),
    ("TEACHER", "Guru"),
    ("ADMIN", "Admin Operasional"),
    ("SUPER_ADMIN", "Admin Pusat"),
]

PERMISSIONS_SEED = [
    ("student:dashboard", "Akses Dashboard Siswa"),
    ("guardian:dashboard", "Akses Dashboard Orang Tua/Wali"),
    ("exam:take", "Mengerjakan Try Out TKA"),
    ("question:read", "Membaca Bank Soal"),
    ("question:write", "Mengelola Bank Soal"),
    ("exam:manage", "Mengelola Paket Ujian"),
    ("student:analytics", "Melihat Analitik Siswa"),
    ("user:manage", "Mengelola Akun Pengguna"),
    ("role:manage", "Mengelola Hak Akses & Role"),
    ("school_request:review", "Meninjau Pengajuan Sekolah"),
    ("audit:read", "Melihat Log Audit Keamanan"),
    ("master:read", "Melihat Master Data"),
    ("master:write", "Mengelola Master Data"),
    ("master:import_apply", "Menyetujui & Menerapkan Impor Master Data"),
]

ROLE_PERMISSIONS_MAP: dict[str, list[str]] = {
    "STUDENT": ["student:dashboard", "exam:take"],
    "GUARDIAN": ["guardian:dashboard", "student:dashboard", "exam:take"],
    "GURU": ["question:read", "question:write", "exam:manage", "student:analytics", "master:read"],
    "TEACHER": ["question:read", "question:write", "exam:manage", "student:analytics", "master:read"],
    "ADMIN": [
        "question:read",
        "question:write",
        "exam:manage",
        "student:analytics",
        "user:manage",
        "school_request:review",
        "master:read",
        "master:write",
    ],
    "SUPER_ADMIN": [code for code, _ in PERMISSIONS_SEED],
}

MASTER_DATA_SOURCES_SEED = [
    (
        "API_SEKOLAH_WANRABBAE",
        "API Sekolah Indonesia (Mirror Dapodik Publik)",
        "https://api-sekolah-indonesia.vercel.app",
        "Endpoint REST publik komunitas (SD/SMP/SMA/SMK) untuk uji & sinkronisasi referensi NPSN ke database lokal.",
        True,
    ),
    (
        "KEMENDIKDASMEN_IMPORT",
        "Data Induk Satuan Pendidikan Kemendikdasmen (Impor File)",
        "https://data.kemendikdasmen.go.id/data-induk/satpen/daftar",
        "Sumber resmi utama melalui impor CSV/JSON terverifikasi dengan staging & persetujuan Super Admin.",
        True,
    ),
    (
        "REFERENSI_NPSN",
        "Referensi NPSN Kemendikdasmen",
        "https://referensi.data.kemendikdasmen.go.id/satpen/cari",
        "Rujukan pengecekan manual NPSN saat meninjau permintaan sekolah siswa atau konflik data.",
        True,
    ),
]

SUBJECTS_SEED = [
    ("matematika-sd", "MTK-SD", "Matematika SD", ["SD"], "wajib", "Numerasi dan pemecahan masalah tingkat Sekolah Dasar.", [("SD", 4), ("SD", 5), ("SD", 6)]),
    ("bahasa-indonesia-sd", "BIN-SD", "Bahasa Indonesia SD", ["SD"], "wajib", "Literasi membaca dan pemahaman teks tingkat Sekolah Dasar.", [("SD", 4), ("SD", 5), ("SD", 6)]),
    ("matematika-smp", "MTK-SMP", "Matematika SMP", ["SMP"], "wajib", "Aljabar, geometri, statistika, dan numerasi tingkat SMP.", [("SMP", 7), ("SMP", 8), ("SMP", 9)]),
    ("bahasa-indonesia-smp", "BIN-SMP", "Bahasa Indonesia SMP", ["SMP"], "wajib", "Literasi teks informasi, sastra, dan penalaran kebahasaan SMP.", [("SMP", 7), ("SMP", 8), ("SMP", 9)]),
    ("matematika-wajib", "MTK-SMA", "Matematika Wajib", ["SMA_SMK"], "wajib", "Matematika wajib TKA SMA/MA/SMK.", [("SMA", 10), ("SMA", 11), ("SMA", 12)]),
    ("bahasa-indonesia", "BIN-SMA", "Bahasa Indonesia", ["SMA_SMK"], "wajib", "Literasi membaca dan penalaran bahasa Indonesia SMA/SMK.", [("SMA", 10), ("SMA", 11), ("SMA", 12)]),
    ("bahasa-inggris", "BIG-SMA", "Bahasa Inggris", ["SMA_SMK"], "wajib", "Pemahaman teks akademik dan komunikasi bahasa Inggris SMA/SMK.", [("SMA", 10), ("SMA", 11), ("SMA", 12)]),
    ("fisika", "FIS-SMA", "Fisika", ["SMA_SMK"], "pilihan", "Mata pelajaran pilihan rumpun Sains & Teknik.", [("SMA", 11), ("SMA", 12)]),
    ("ekonomi", "EKO-SMA", "Ekonomi", ["SMA_SMK"], "pilihan", "Mata pelajaran pilihan rumpun Sosial & Bisnis.", [("SMA", 11), ("SMA", 12)]),
    ("biologi", "BIO-SMA", "Biologi", ["SMA_SMK"], "pilihan", "Mata pelajaran pilihan rumpun Kesehatan & Hayati.", [("SMA", 11), ("SMA", 12)]),
]

ACADEMIC_YEARS_SEED = [
    ("2025/2026", date(2025, 7, 1), date(2026, 6, 30), False),
    ("2026/2027", date(2026, 7, 1), date(2027, 6, 30), True),
]

LEVELS_SEED = [
    ("SD", "SD / MI", range(1, 7)),
    ("SMP", "SMP / MTs", range(7, 10)),
    ("SMA", "SMA / MA / SMK", range(10, 13)),
]

SCHOOLS_SEED = [
    # SD
    ("20100101", "SDN Menteng 01 Jakarta", "SD", "Jakarta Pusat", "DKI Jakarta"),
    ("20100102", "SDN Gondangdia 05 Pagi", "SD", "Jakarta Pusat", "DKI Jakarta"),
    ("20201101", "SDN 032 Tilil Bandung", "SD", "Kota Bandung", "Jawa Barat"),
    ("20532101", "SDN Ketabang 1 Surabaya", "SD", "Kota Surabaya", "Jawa Timur"),
    ("20403101", "SDN Ungaran 1 Yogyakarta", "SD", "Kota Yogyakarta", "DI Yogyakarta"),
    ("20328101", "SDN Pendrikan Kidul Semarang", "SD", "Kota Semarang", "Jawa Tengah"),
    ("10210101", "SD Garuda Nusantara", "SD", "Kota Medan", "Sumatera Utara"),
    ("50103101", "SDN 4 Sanur Denpasar", "SD", "Kota Denpasar", "Bali"),
    # SMP
    ("20100201", "SMPN 1 Jakarta", "SMP", "Jakarta Pusat", "DKI Jakarta"),
    ("20100202", "SMPN 115 Jakarta", "SMP", "Jakarta Selatan", "DKI Jakarta"),
    ("20219201", "SMPN 2 Bandung", "SMP", "Kota Bandung", "Jawa Barat"),
    ("20532201", "SMPN 1 Surabaya", "SMP", "Kota Surabaya", "Jawa Timur"),
    ("20403201", "SMPN 5 Yogyakarta", "SMP", "Kota Yogyakarta", "DI Yogyakarta"),
    ("20328201", "SMPN 2 Semarang", "SMP", "Kota Semarang", "Jawa Tengah"),
    ("10210201", "SMP Garuda Nusantara", "SMP", "Kota Tangerang Selatan", "Banten"),
    ("40312201", "SMPN 6 Makassar", "SMP", "Kota Makassar", "Sulawesi Selatan"),
    # SMA / SMK
    ("20100301", "SMAN 8 Jakarta", "SMA", "Jakarta Selatan", "DKI Jakarta"),
    ("20100302", "SMAN 70 Jakarta", "SMA", "Jakarta Selatan", "DKI Jakarta"),
    ("20219301", "SMAN 3 Bandung", "SMA", "Kota Bandung", "Jawa Barat"),
    ("20532301", "SMAN 5 Surabaya", "SMA", "Kota Surabaya", "Jawa Timur"),
    ("20403301", "SMAN 3 Yogyakarta", "SMA", "Kota Yogyakarta", "DI Yogyakarta"),
    ("20328301", "SMAN 1 Semarang", "SMA", "Kota Semarang", "Jawa Tengah"),
    ("20613301", "SMA Garuda Nusantara", "SMA", "Kota Tangerang Selatan", "Banten"),
    ("20219302", "SMKN 4 Bandung", "SMA", "Kota Bandung", "Jawa Barat"),
]

DEMO_USERS = [
    {
        "id": UUID("00000000-0000-4000-8000-000000000001"),
        "name": "Nadia Kusuma",
        "email": "superadmin@garudacerdas.id",
        "password": "AdminGaruda#2026!",
        "role": "super_admin",
        "role_code": "SUPER_ADMIN",
        "phone": "+628110000001",
    },
    {
        "id": UUID("00000000-0000-4000-8000-000000000002"),
        "name": "Hendra Wijaya",
        "email": "guru@garudacerdas.id",
        "password": "GuruGaruda#2026!",
        "role": "guru",
        "role_code": "GURU",
        "phone": "+628110000002",
    },
    {
        "id": UUID("00000000-0000-4000-8000-000000000003"),
        "name": "Budi Pratama",
        "email": "wali@garudacerdas.id",
        "password": "WaliGaruda#2026!",
        "role": "orang_tua",
        "role_code": "GUARDIAN",
        "phone": "+628110000003",
    },
    {
        "id": UUID("00000000-0000-4000-8000-000000000004"),
        "name": "Alya Pratama",
        "email": "siswa@garudacerdas.id",
        "password": "SiswaGaruda#2026!",
        "role": "murid",
        "role_code": "STUDENT",
        "phone": "+628110000004",
        "nisn": "0084512901",
        "jenjang": "SMA_SMK",
        "kelas": "XII IPA 1",
        "school_npsn": "20613301",
        "school_name": "SMA Garuda Nusantara",
        "birth_date": date(2009, 5, 14),
        "grade_no": 12,
        "level_code": "SMA",
        "chosen_subject_ids": ["fisika", "ekonomi"],
        "parent_name": "Budi Pratama",
        "parent_consent": True,
    },
]

SD_CHILDREN_SEED = [
    {
        "id": UUID("00000000-0000-4000-8100-000000000001"),
        "full_name": "Nara Pratama",
        "birth_date": date(2016, 4, 18),
        "level_code": "SD",
        "grade_no": 5,
        "school_npsn": "20100101",
    },
    {
        "id": UUID("00000000-0000-4000-8100-000000000002"),
        "full_name": "Raka Pratama",
        "birth_date": date(2018, 9, 7),
        "level_code": "SD",
        "grade_no": 3,
        "school_npsn": "20100101",
    },
]

# GC-05 Competencies & Topics Seed: (level_code, subject_id, code, name, topics[(code, name)])
COMPETENCIES_SEED = [
    ("SD", "matematika-sd", "MTK-SD-BIL", "Bilangan & Operasi Hitung", [
        ("MTK-SD-BIL-01", "Pecahan & Desimal"),
        ("MTK-SD-BIL-02", "KPK dan FPB"),
    ]),
    ("SD", "matematika-sd", "MTK-SD-GEO", "Geometri & Pengukuran", [
        ("MTK-SD-GEO-01", "Luas & Keliling Bangun Datar"),
        ("MTK-SD-GEO-02", "Volume Bangun Ruang"),
    ]),
    ("SD", "bahasa-indonesia-sd", "BIN-SD-LIT", "Pemahaman Teks Informasi", [
        ("BIN-SD-LIT-01", "Gagasan Pokok & Kalimat Utama"),
        ("BIN-SD-LIT-02", "Simpulan Bacaan"),
    ]),
    ("SMP", "matematika-smp", "MTK-SMP-ALJ", "Aljabar", [
        ("MTK-SMP-ALJ-01", "Persamaan Linear Satu & Dua Variabel"),
        ("MTK-SMP-ALJ-02", "Fungsi & Gradien Garis"),
    ]),
    ("SMP", "matematika-smp", "MTK-SMP-GEO", "Geometri & Teorema Pythagoras", [
        ("MTK-SMP-GEO-01", "Teorema Pythagoras"),
        ("MTK-SMP-GEO-02", "Kesebangunan & Kekongruenan"),
    ]),
    ("SMP", "matematika-smp", "MTK-SMP-STA", "Statistika & Peluang", [
        ("MTK-SMP-STA-01", "Ukuran Pemusatan Data"),
        ("MTK-SMP-STA-02", "Peluang Kejadian Sederhana"),
    ]),
    ("SMP", "bahasa-indonesia-smp", "BIN-SMP-LIT", "Literasi Teks & Penalaran", [
        ("BIN-SMP-LIT-01", "Struktur Teks Eksposisi"),
        ("BIN-SMP-LIT-02", "Evaluasi Argumen & Bukti"),
    ]),
    ("SMA", "matematika-wajib", "MTK-SMA-ALJ", "Aljabar & Fungsi", [
        ("MTK-SMA-ALJ-01", "Sistem Persamaan & Pertidaksamaan"),
        ("MTK-SMA-ALJ-02", "Fungsi Kuadrat & Eksponen"),
    ]),
    ("SMA", "matematika-wajib", "MTK-SMA-STA", "Statistika & Probabilitas", [
        ("MTK-SMA-STA-01", "Distribusi Data & Kuartil"),
        ("MTK-SMA-STA-02", "Kaidah Pencacahan & Peluang"),
    ]),
    ("SMA", "bahasa-indonesia", "BIN-SMA-LIT", "Literasi Membaca Akademik", [
        ("BIN-SMA-LIT-01", "Analisis Informasi Tersirat"),
        ("BIN-SMA-LIT-02", "Kepaduan Paragraf & PUEBI"),
    ]),
    ("SMA", "bahasa-inggris", "BIG-SMA-RDG", "Reading Comprehension", [
        ("BIG-SMA-RDG-01", "Main Idea & Inference"),
        ("BIG-SMA-RDG-02", "Vocabulary in Context"),
    ]),
    ("SMA", "fisika", "FIS-SMA-MEK", "Mekanika & Kinematika", [
        ("FIS-SMA-MEK-01", "Gerak Lurus & Parabola"),
        ("FIS-SMA-MEK-02", "Hukum Newton & Energi"),
    ]),
    ("SMA", "ekonomi", "EKO-SMA-MIK", "Ekonomi Mikro & Pasar", [
        ("EKO-SMA-MIK-01", "Permintaan, Penawaran & Elastisitas"),
        ("EKO-SMA-MIK-02", "Struktur Pasar"),
    ]),
    ("SMA", "biologi", "BIO-SMA-SEL", "Biologi Sel & Genetika", [
        ("BIO-SMA-SEL-01", "Metabolisme & Enzim"),
        ("BIO-SMA-SEL-02", "Pewarisan Sifat Mendel"),
    ]),
]

GC05_STARTER_QUESTIONS = [
    {
        "code": "Q-MTK-001",
        "level_code": "SMP",
        "grade_no": 8,
        "subject_id": "matematika-smp",
        "comp_code": "MTK-SMP-ALJ",
        "topic_code": "MTK-SMP-ALJ-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 90,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika Garuda Cerdas",
        "tags": ["aljabar", "persamaan-linear"],
        "stimulus_html": None,
        "stem_html": "<p>Jika <strong>3x + 5 = 20</strong>, maka nilai <strong>x</strong> adalah ...</p>",
        "explanation_html": "<p>Kurangkan kedua ruas dengan 5 sehingga diperoleh 3x = 15, lalu bagi kedua ruas dengan 3 sehingga <strong>x = 5</strong>.</p>",
        "options": [
            ("A", "<p>3</p>", False),
            ("B", "<p>4</p>", False),
            ("C", "<p>5</p>", True),
            ("D", "<p>6</p>", False),
        ],
    },
    {
        "code": "Q-MTK-002",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "matematika-wajib",
        "comp_code": "MTK-SMA-ALJ",
        "topic_code": "MTK-SMA-ALJ-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "IN_REVIEW",
        "estimated_seconds": 120,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika SMA Garuda Cerdas",
        "tags": ["spldv", "numerasi"],
        "stimulus_html": "<p>Sebuah koperasi sekolah menjual 2 buku tulis dan 3 pensil seharga Rp19.000, sedangkan 4 buku tulis dan 1 pensil dijual seharga Rp23.000.</p>",
        "stem_html": "<p>Berapakah harga <strong>1 buku tulis dan 1 pensil</strong> di koperasi tersebut?</p>",
        "explanation_html": "<p>Misalkan buku = b dan pensil = p. Dari 2b + 3p = 19.000 dan 4b + p = 23.000 diperoleh b = 5.000 dan p = 3.000. Maka b + p = <strong>Rp8.000</strong>.</p>",
        "options": [
            ("A", "<p>Rp7.000</p>", False),
            ("B", "<p>Rp8.000</p>", True),
            ("C", "<p>Rp8.500</p>", False),
            ("D", "<p>Rp9.000</p>", False),
            ("E", "<p>Rp10.000</p>", False),
        ],
    },
    {
        "code": "Q-BIN-003",
        "level_code": "SD",
        "grade_no": 6,
        "subject_id": "bahasa-indonesia-sd",
        "comp_code": "BIN-SD-LIT",
        "topic_code": "BIN-SD-LIT-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "EASY",
        "status": "DRAFT",
        "estimated_seconds": 75,
        "source_type": "ORIGINAL",
        "source_note": "Tim Literasi SD Garuda Cerdas",
        "tags": ["literasi", "gagasan-pokok"],
        "stimulus_html": "<p>Hutan bakau di pesisir pantai memiliki akar yang kuat untuk menahan abrasi gelombang laut. Selain itu, hutan bakau menjadi tempat hidup berbagai jenis ikan kecil dan kepiting.</p>",
        "stem_html": "<p>Gagasan pokok paragraf tersebut adalah ...</p>",
        "explanation_html": "<p>Kalimat pertama dan kedua sama-sama menjelaskan manfaat ekologis hutan bakau di wilayah pesisir pantai.</p>",
        "options": [
            ("A", "<p>Cara menanam pohon bakau di pesisir</p>", False),
            ("B", "<p>Manfaat hutan bakau bagi lingkungan pesisir</p>", True),
            ("C", "<p>Jenis ikan yang hidup di laut dalam</p>", False),
            ("D", "<p>Penyebab gelombang laut menjadi tinggi</p>", False),
        ],
    },
    {
        "code": "Q-FIS-004",
        "level_code": "SMA",
        "grade_no": 11,
        "subject_id": "fisika",
        "comp_code": "FIS-SMA-MEK",
        "topic_code": "FIS-SMA-MEK-01",
        "question_type": "MCQ_MULTI",
        "difficulty": "HARD",
        "status": "APPROVED",
        "estimated_seconds": 150,
        "source_type": "ADAPTED",
        "source_note": "Adaptasi Kisi-Kisi TKA Fisika 2026",
        "tags": ["glbb", "kinematika", "pgk"],
        "stimulus_html": "<p>Sebuah mobil bergerak dari keadaan diam dengan percepatan tetap 2 m/s<sup>2</sup> selama 5 detik pada lintasan lurus.</p>",
        "stem_html": "<p>Manakah pernyataan berikut yang <strong>benar</strong> terkait gerak mobil tersebut? <em>(Pilih lebih dari satu jawaban)</em></p>",
        "explanation_html": "<p>Kecepatan akhir v = v<sub>0</sub> + a·t = 0 + 2×5 = 10 m/s. Jarak tempuh s = ½·a·t<sup>2</sup> = ½×2×25 = 25 m.</p>",
        "options": [
            ("A", "<p>Kecepatan mobil pada detik ke-5 adalah 10 m/s</p>", True),
            ("B", "<p>Jarak yang ditempuh selama 5 detik adalah 25 m</p>", True),
            ("C", "<p>Mobil bergerak dengan kecepatan konstan</p>", False),
            ("D", "<p>Jarak yang ditempuh selama 5 detik adalah 50 m</p>", False),
        ],
    },
    {
        "code": "Q-MTK-005",
        "level_code": "SD",
        "grade_no": 5,
        "subject_id": "matematika-sd",
        "comp_code": "MTK-SD-BIL",
        "topic_code": "MTK-SD-BIL-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "EASY",
        "status": "PUBLISHED",
        "estimated_seconds": 60,
        "source_type": "ORIGINAL",
        "source_note": "Tim Numerasi SD Garuda Cerdas",
        "tags": ["pecahan", "sd"],
        "stimulus_html": None,
        "stem_html": "<p>Hasil dari <strong>¾ + ½</strong> dalam bentuk pecahan campuran adalah ...</p>",
        "explanation_html": "<p>Samakan penyebut menjadi 4: ¾ + 2/4 = 5/4 = <strong>1¼</strong>.</p>",
        "options": [
            ("A", "<p>1¼</p>", True),
            ("B", "<p>1½</p>", False),
            ("C", "<p>1¾</p>", False),
            ("D", "<p>2¼</p>", False),
        ],
    },
    {
        "code": "Q-EKO-006",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "ekonomi",
        "comp_code": "EKO-SMA-MIK",
        "topic_code": "EKO-SMA-MIK-01",
        "question_type": "TRUE_FALSE_GROUP",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 110,
        "source_type": "ORIGINAL",
        "source_note": "Tim Ekonomi Garuda Cerdas",
        "tags": ["permintaan", "elastisitas", "benar-salah"],
        "stimulus_html": "<p>Ketika harga kopi bubuk naik 10%, jumlah kopi yang diminta turun 20%, sementara permintaan terhadap teh celup meningkat.</p>",
        "stem_html": "<p>Tentukan apakah setiap pernyataan berikut <strong>Benar</strong> atau <strong>Salah</strong> berdasarkan data di atas.</p>",
        "explanation_html": "<p>Koefisien elastisitas permintaan kopi = 20%/10% = 2 (&gt; 1, elastis). Kenaikan permintaan teh saat harga kopi naik menunjukkan kopi dan teh merupakan barang substitusi.</p>",
        "options": [
            ("1", "<p>Permintaan kopi bersifat elastis karena nilai koefisien elastisitas lebih dari 1.</p>", True),
            ("2", "<p>Kopi dan teh merupakan barang substitusi bagi konsumen tersebut.</p>", True),
            ("3", "<p>Kenaikan harga kopi selalu meningkatkan total penerimaan penjual secara proporsional.</p>", False),
        ],
    },
    {
        "code": "Q-BIG-007",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-inggris",
        "comp_code": "BIG-SMA-RDG",
        "topic_code": "BIG-SMA-RDG-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "IN_REVIEW",
        "estimated_seconds": 100,
        "source_type": "ORIGINAL",
        "source_note": "Tim Bahasa Inggris Garuda Cerdas",
        "tags": ["reading", "main-idea"],
        "stimulus_html": "<p>Urban vertical gardens help reduce ambient city temperatures while providing fresh produce closer to residents, lowering food transportation emissions.</p>",
        "stem_html": "<p>What is the main benefit highlighted by the passage?</p>",
        "explanation_html": "<p>The sentence highlights dual environmental and food-supply benefits: cooling urban areas and cutting transportation emissions for fresh produce.</p>",
        "options": [
            ("A", "<p>Vertical gardens replace all rural farms.</p>", False),
            ("B", "<p>Vertical gardens cool cities and shorten food supply chains.</p>", True),
            ("C", "<p>Vertical gardens increase urban housing costs.</p>", False),
            ("D", "<p>Vertical gardens eliminate the need for water.</p>", False),
        ],
    },
    {
        "code": "Q-MTK-008",
        "level_code": "SMP",
        "grade_no": 9,
        "subject_id": "matematika-smp",
        "comp_code": "MTK-SMP-GEO",
        "topic_code": "MTK-SMP-GEO-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "REVISION_REQUIRED",
        "estimated_seconds": 90,
        "source_type": "ORIGINAL",
        "source_note": "Tim Geometri SMP Garuda Cerdas",
        "tags": ["pythagoras", "segitiga"],
        "stimulus_html": None,
        "stem_html": "<p>Sebuah segitiga siku-siku memiliki panjang sisi penyiku 6 cm dan 8 cm. Panjang sisi miring segitiga tersebut adalah ...</p>",
        "explanation_html": "<p>Dengan teorema Pythagoras: c = √(6<sup>2</sup> + 8<sup>2</sup>) = √(36 + 64) = √100 = <strong>10 cm</strong>.</p>",
        "options": [
            ("A", "<p>9 cm</p>", False),
            ("B", "<p>10 cm</p>", True),
            ("C", "<p>12 cm</p>", False),
            ("D", "<p>14 cm</p>", False),
        ],
    },
    # 10 PUBLISHED SMA XII questions for GC-06 Pilot SMA Diagnostik (4 MTK Wajib, 3 B. Indonesia, 3 B. Inggris)
    {
        "code": "MAT-SMA-001",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "matematika-wajib",
        "comp_code": "MTK-SMA-ALJ",
        "topic_code": "MTK-SMA-ALJ-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 150,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika SMA Garuda Cerdas",
        "tags": ["spldv", "pilot-sma"],
        "stimulus_html": "<p>Di sebuah toko alat tulis, harga 3 buku dan 2 pulpen adalah Rp31.000, sedangkan harga 2 buku dan 5 pulpen adalah Rp39.000.</p>",
        "stem_html": "<p>Berapakah harga <strong>1 buku dan 1 pulpen</strong> di toko tersebut?</p>",
        "explanation_html": "<p>Dari 3b + 2p = 31.000 dan 2b + 5p = 39.000 diperoleh b = 7.000 dan p = 5.000, sehingga b + p = <strong>Rp12.000</strong>.</p>",
        "options": [
            ("A", "<p>Rp10.000</p>", False),
            ("B", "<p>Rp11.000</p>", False),
            ("C", "<p>Rp12.000</p>", True),
            ("D", "<p>Rp13.000</p>", False),
            ("E", "<p>Rp14.000</p>", False),
        ],
    },
    {
        "code": "MAT-SMA-002",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "matematika-wajib",
        "comp_code": "MTK-SMA-ALJ",
        "topic_code": "MTK-SMA-ALJ-02",
        "question_type": "MCQ_SINGLE",
        "difficulty": "EASY",
        "status": "PUBLISHED",
        "estimated_seconds": 120,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika SMA Garuda Cerdas",
        "tags": ["fungsi-kuadrat", "pilot-sma"],
        "stimulus_html": None,
        "stem_html": "<p>Nilai minimum dari fungsi kuadrat <strong>f(x) = x<sup>2</sup> − 6x + 14</strong> adalah ...</p>",
        "explanation_html": "<p>Sumbu simetri x = 6/2 = 3. Substitusikan ke f(3) = 9 − 18 + 14 = <strong>5</strong>.</p>",
        "options": [
            ("A", "<p>3</p>", False),
            ("B", "<p>5</p>", True),
            ("C", "<p>8</p>", False),
            ("D", "<p>11</p>", False),
            ("E", "<p>14</p>", False),
        ],
    },
    {
        "code": "MAT-SMA-003",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "matematika-wajib",
        "comp_code": "MTK-SMA-STA",
        "topic_code": "MTK-SMA-STA-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "HARD",
        "status": "PUBLISHED",
        "estimated_seconds": 180,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika SMA Garuda Cerdas",
        "tags": ["statistika", "rata-rata", "pilot-sma"],
        "stimulus_html": "<p>Rata-rata nilai try out 15 siswa kelas XII adalah 78. Ketika nilai 1 siswa baru digabungkan, rata-rata kelas menjadi 79.</p>",
        "stem_html": "<p>Berapakah nilai try out siswa baru tersebut?</p>",
        "explanation_html": "<p>Total awal = 15 × 78 = 1.170. Total baru = 16 × 79 = 1.264. Nilai siswa baru = 1.264 − 1.170 = <strong>94</strong>.</p>",
        "options": [
            ("A", "<p>88</p>", False),
            ("B", "<p>90</p>", False),
            ("C", "<p>92</p>", False),
            ("D", "<p>94</p>", True),
            ("E", "<p>96</p>", False),
        ],
    },
    {
        "code": "MAT-SMA-004",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "matematika-wajib",
        "comp_code": "MTK-SMA-STA",
        "topic_code": "MTK-SMA-STA-02",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 150,
        "source_type": "ORIGINAL",
        "source_note": "Tim Penyusun Matematika SMA Garuda Cerdas",
        "tags": ["peluang", "pilot-sma"],
        "stimulus_html": "<p>Dalam sebuah kotak terdapat 4 bola merah dan 6 bola biru yang berukuran sama.</p>",
        "stem_html": "<p>Jika diambil 1 bola secara acak, peluang terambilnya bola berwarna merah adalah ...</p>",
        "explanation_html": "<p>Peluang = jumlah bola merah / total bola = 4 / 10 = <strong>2/5</strong>.</p>",
        "options": [
            ("A", "<p>1/5</p>", False),
            ("B", "<p>2/5</p>", True),
            ("C", "<p>1/2</p>", False),
            ("D", "<p>3/5</p>", False),
            ("E", "<p>2/3</p>", False),
        ],
    },
    {
        "code": "BIN-SMA-001",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-indonesia",
        "comp_code": "BIN-SMA-LIT",
        "topic_code": "BIN-SMA-LIT-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "EASY",
        "status": "PUBLISHED",
        "estimated_seconds": 120,
        "source_type": "ORIGINAL",
        "source_note": "Tim Literasi Bahasa Indonesia Garuda Cerdas",
        "tags": ["literasi", "pilot-sma"],
        "stimulus_html": "<p>Transportasi publik berbasis listrik tidak hanya menekan emisi karbon di kawasan perkotaan, tetapi juga mengurangi polusi suara secara signifikan sehingga meningkatkan kenyamanan warga.</p>",
        "stem_html": "<p>Simpulan yang paling tepat berdasarkan paragraf tersebut adalah ...</p>",
        "explanation_html": "<p>Paragraf menegaskan dua manfaat utama transportasi listrik: menekan emisi karbon dan mengurangi kebisingan demi kenyamanan warga.</p>",
        "options": [
            ("A", "<p>Transportasi listrik sepenuhnya bebas biaya perawatan</p>", False),
            ("B", "<p>Transportasi listrik membawa manfaat lingkungan dan kenyamanan kota</p>", True),
            ("C", "<p>Polusi suara hanya disebabkan kendaraan pribadi</p>", False),
            ("D", "<p>Emisi karbon perkotaan sudah mencapai titik nol</p>", False),
            ("E", "<p>Warga kota menolak penggunaan transportasi umum</p>", False),
        ],
    },
    {
        "code": "BIN-SMA-002",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-indonesia",
        "comp_code": "BIN-SMA-LIT",
        "topic_code": "BIN-SMA-LIT-02",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 140,
        "source_type": "ORIGINAL",
        "source_note": "Tim Literasi Bahasa Indonesia Garuda Cerdas",
        "tags": ["kalimat-efektif", "pilot-sma"],
        "stimulus_html": None,
        "stem_html": "<p>Manakah kalimat berikut yang <strong>paling efektif</strong> sesuai kaidah Bahasa Indonesia baku?</p>",
        "explanation_html": "<p>Pilihan B ringkas, logis, serta tidak mengandung pleonasme (seperti 'para hadirin sekalian' atau 'agar supaya').</p>",
        "options": [
            ("A", "<p>Para hadirin sekalian dimohon untuk dapat segera memasuki aula.</p>", False),
            ("B", "<p>Hadirin dimohon segera memasuki aula.</p>", True),
            ("C", "<p>Kepada seluruh hadirin dimohon agar supaya masuk ke dalam aula.</p>", False),
            ("D", "<p>Bagi para hadirin semuanya diharapkan untuk memasuki aula.</p>", False),
            ("E", "<p>Semua para hadirin dimohon masuk ke aula sekarang juga.</p>", False),
        ],
    },
    {
        "code": "BIN-SMA-003",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-indonesia",
        "comp_code": "BIN-SMA-LIT",
        "topic_code": "BIN-SMA-LIT-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "HARD",
        "status": "PUBLISHED",
        "estimated_seconds": 160,
        "source_type": "ORIGINAL",
        "source_note": "Tim Literasi Bahasa Indonesia Garuda Cerdas",
        "tags": ["makna-tersirat", "pilot-sma"],
        "stimulus_html": "<p>Meski akses informasi digital kini terbuka luas, rendahnya kebiasaan memverifikasi sumber membuat sebagian pembaca masih mudah terpengaruh kabar yang belum teruji.</p>",
        "stem_html": "<p>Pesan tersirat yang disampaikan penulis pada kutipan tersebut adalah ...</p>",
        "explanation_html": "<p>Penulis menekankan bahwa keterbukaan informasi harus diimbangi kemampuan literasi digital dan verifikasi sumber.</p>",
        "options": [
            ("A", "<p>Akses informasi digital sebaiknya dibatasi seluruhnya</p>", False),
            ("B", "<p>Pembaca perlu membiasakan verifikasi sumber di era digital</p>", True),
            ("C", "<p>Media cetak selalu lebih cepat dibanding media digital</p>", False),
            ("D", "<p>Semua kabar di internet pasti tidak akurat</p>", False),
            ("E", "<p>Ketersediaan internet menurunkan minat baca siswa</p>", False),
        ],
    },
    {
        "code": "ING-SMA-001",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-inggris",
        "comp_code": "BIG-SMA-RDG",
        "topic_code": "BIG-SMA-RDG-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "EASY",
        "status": "PUBLISHED",
        "estimated_seconds": 120,
        "source_type": "ORIGINAL",
        "source_note": "Tim Bahasa Inggris Garuda Cerdas",
        "tags": ["reading", "pilot-sma"],
        "stimulus_html": "<p>Regular short breaks during study sessions allow the brain to consolidate new concepts and maintain steady concentration over longer periods.</p>",
        "stem_html": "<p>According to the sentence, why are short study breaks beneficial?</p>",
        "explanation_html": "<p>The text explicitly states that short breaks help the brain consolidate concepts and sustain concentration.</p>",
        "options": [
            ("A", "<p>They eliminate the need to review notes</p>", False),
            ("B", "<p>They help consolidate concepts and sustain focus</p>", True),
            ("C", "<p>They shorten the school calendar</p>", False),
            ("D", "<p>They replace classroom discussions</p>", False),
            ("E", "<p>They prevent students from reading textbooks</p>", False),
        ],
    },
    {
        "code": "ING-SMA-002",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-inggris",
        "comp_code": "BIG-SMA-RDG",
        "topic_code": "BIG-SMA-RDG-02",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 140,
        "source_type": "ORIGINAL",
        "source_note": "Tim Bahasa Inggris Garuda Cerdas",
        "tags": ["vocabulary", "pilot-sma"],
        "stimulus_html": "<p>Community libraries remain vital hubs because they provide <em>equitable</em> access to books and digital learning tools for every resident.</p>",
        "stem_html": "<p>The word <em>equitable</em> in the sentence is closest in meaning to ...</p>",
        "explanation_html": "<p>'Equitable' means fair and impartial access for all people.</p>",
        "options": [
            ("A", "<p>Expensive</p>", False),
            ("B", "<p>Temporary</p>", False),
            ("C", "<p>Fair and inclusive</p>", True),
            ("D", "<p>Restricted</p>", False),
            ("E", "<p>Complicated</p>", False),
        ],
    },
    {
        "code": "ING-SMA-003",
        "level_code": "SMA",
        "grade_no": 12,
        "subject_id": "bahasa-inggris",
        "comp_code": "BIG-SMA-RDG",
        "topic_code": "BIG-SMA-RDG-01",
        "question_type": "MCQ_SINGLE",
        "difficulty": "MEDIUM",
        "status": "PUBLISHED",
        "estimated_seconds": 150,
        "source_type": "ORIGINAL",
        "source_note": "Tim Bahasa Inggris Garuda Cerdas",
        "tags": ["inference", "pilot-sma"],
        "stimulus_html": "<p>When coastal villages restored mangrove belts along the shoreline, seasonal tidal flooding declined by nearly half within five years.</p>",
        "stem_html": "<p>What can be inferred from the passage?</p>",
        "explanation_html": "<p>Restoring mangroves significantly reduced tidal flooding, showing their value as natural coastal protection.</p>",
        "options": [
            ("A", "<p>Mangroves act as an effective natural barrier against tidal floods</p>", True),
            ("B", "<p>Tidal flooding increased after mangrove restoration</p>", False),
            ("C", "<p>Coastal villages relocated inland permanently</p>", False),
            ("D", "<p>Mangroves only grow in mountain regions</p>", False),
            ("E", "<p>Five years was too short for any noticeable change</p>", False),
        ],
    },
]


def seed_initial_data() -> None:
    db = SessionLocal()
    now = datetime.now(timezone.utc)
    try:
        # 1. Roles
        role_map: dict[str, Role] = {}
        for code, name in ROLES_SEED:
            role = db.scalar(select(Role).where(Role.code == code))
            if not role:
                role = Role(code=code, name=name)
                db.add(role)
                db.flush()
            role_map[code] = role

        # 1b. Granular Permissions & RolePermission mappings (GC-02 Section 8)
        perm_map: dict[str, Permission] = {}
        for pcode, pname in PERMISSIONS_SEED:
            perm = db.scalar(select(Permission).where(Permission.code == pcode))
            if not perm:
                perm = Permission(code=pcode, name=pname)
                db.add(perm)
                db.flush()
            perm_map[pcode] = perm

        for role_code, perm_codes in ROLE_PERMISSIONS_MAP.items():
            role_obj = role_map[role_code]
            for pcode in perm_codes:
                perm_obj = perm_map[pcode]
                exists_rp = db.scalar(
                    select(RolePermission).where(
                        RolePermission.role_id == role_obj.id,
                        RolePermission.permission_id == perm_obj.id,
                    )
                )
                if not exists_rp:
                    db.add(RolePermission(role_id=role_obj.id, permission_id=perm_obj.id))

        # 2. Levels & Grades
        level_map: dict[str, Level] = {}
        grade_map: dict[tuple[str, int], Grade] = {}
        for code, name, grade_range in LEVELS_SEED:
            level = db.scalar(select(Level).where(Level.code == code))
            if not level:
                level = Level(code=code, name=name, is_active=True)
                db.add(level)
                db.flush()
            level_map[code] = level

            for grade_no in grade_range:
                grade = db.scalar(
                    select(Grade).where(Grade.level_id == level.id, Grade.grade_no == grade_no)
                )
                if not grade:
                    grade = Grade(
                        level_id=level.id,
                        grade_no=grade_no,
                        name=f"Kelas {grade_no}",
                        is_active=True,
                    )
                    db.add(grade)
                    db.flush()
                grade_map[(code, grade_no)] = grade

        # 3. Master Schools
        school_map: dict[str, School] = {}
        created_schools = 0
        for npsn, name, level_code, city, province in SCHOOLS_SEED:
            school = db.scalar(select(School).where(School.npsn == npsn))
            if not school:
                school = School(
                    npsn=npsn,
                    name=name,
                    level_id=level_map[level_code].id,
                    city=city,
                    province=province,
                    status="ACTIVE",
                )
                db.add(school)
                db.flush()
                created_schools += 1
            school_map[npsn] = school

        # 4. Seeded Users, Roles, Guardian & Student Profiles
        created_users = 0
        seeded_users: dict[str, User] = {}
        for item in DEMO_USERS:
            user = db.scalar(select(User).where(User.email == item["email"]))
            if not user:
                user = User(
                    id=item["id"],
                    name=item["name"],
                    email=item["email"],
                    phone=item.get("phone"),
                    password_hash=hash_password(item["password"]),
                    status="ACTIVE",
                    email_verified_at=now,
                    role=item["role"],
                    active=True,
                    nisn=item.get("nisn"),
                    jenjang=item.get("jenjang"),
                    kelas=item.get("kelas"),
                    school_name=item.get("school_name"),
                    chosen_subject_ids=item.get("chosen_subject_ids", []),
                    parent_name=item.get("parent_name"),
                    parent_consent=item.get("parent_consent", False),
                    is_demo_seed=True,
                )
                db.add(user)
                db.flush()
                created_users += 1

                db.add(UserRole(user_id=user.id, role_id=role_map[item["role_code"]].id))
                db.add(
                    AccountConsent(
                        user_id=user.id,
                        purpose="TERMS",
                        policy_version=settings.CURRENT_TERMS_VERSION,
                        granted=True,
                    )
                )
            seeded_users[item["email"]] = user

        # Ensure guardian profile & linked children (SMA Alya + SD Nara & Raka)
        guardian_user = seeded_users["wali@garudacerdas.id"]
        guardian_profile = db.scalar(
            select(GuardianProfile).where(GuardianProfile.user_id == guardian_user.id)
        )
        if not guardian_profile:
            guardian_profile = GuardianProfile(user_id=guardian_user.id, full_name=guardian_user.name)
            db.add(guardian_profile)
            db.flush()

        student_user = seeded_users["siswa@garudacerdas.id"]
        student_profile = db.scalar(
            select(StudentProfile).where(StudentProfile.user_id == student_user.id)
        )
        if not student_profile:
            student_profile = StudentProfile(
                user_id=student_user.id,
                full_name=student_user.name,
                birth_date=date(2009, 5, 14),
                level_id=level_map["SMA"].id,
                grade_id=grade_map[("SMA", 12)].id,
                school_id=school_map["20613301"].id,
                status="ACTIVE",
            )
            db.add(student_profile)
            db.flush()

            db.add(
                GuardianLink(
                    guardian_id=guardian_profile.id,
                    student_id=student_profile.id,
                    relationship="FATHER",
                    status="ACTIVE",
                    verified_at=now,
                )
            )
            db.add(
                ConsentRecord(
                    student_id=student_profile.id,
                    guardian_id=guardian_profile.id,
                    actor_user_id=guardian_user.id,
                    purpose="CORE",
                    policy_version=settings.CURRENT_CORE_CONSENT_VERSION,
                    granted=True,
                )
            )

        # Seed SD child profiles (user_id NULL) linked to Budi Pratama so Guardian Context Switch works out of the box
        for child_cfg in SD_CHILDREN_SEED:
            existing_child = db.get(StudentProfile, child_cfg["id"])
            if not existing_child:
                child = StudentProfile(
                    id=child_cfg["id"],
                    user_id=None,
                    full_name=child_cfg["full_name"],
                    birth_date=child_cfg["birth_date"],
                    level_id=level_map[child_cfg["level_code"]].id,
                    grade_id=grade_map[(child_cfg["level_code"], child_cfg["grade_no"])].id,
                    school_id=school_map[child_cfg["school_npsn"]].id,
                    status="ACTIVE",
                )
                db.add(child)
                db.flush()

                db.add(
                    GuardianLink(
                        guardian_id=guardian_profile.id,
                        student_id=child.id,
                        relationship="FATHER",
                        status="ACTIVE",
                        verified_at=now,
                    )
                )
                db.add(
                    ConsentRecord(
                        student_id=child.id,
                        guardian_id=guardian_profile.id,
                        actor_user_id=guardian_user.id,
                        purpose="CORE",
                        policy_version=settings.CURRENT_CORE_CONSENT_VERSION,
                        granted=True,
                    )
                )

        # 5. GC-04 Master Data Sources, Subjects, GradeSubjects & Academic Years
        for src_code, src_name, src_url, src_note, src_enabled in MASTER_DATA_SOURCES_SEED:
            if not db.scalar(select(MasterDataSource).where(MasterDataSource.code == src_code)):
                db.add(
                    MasterDataSource(
                        code=src_code,
                        name=src_name,
                        base_url=src_url,
                        license_note=src_note,
                        enabled=src_enabled,
                    )
                )

        for subj_id, subj_code, subj_name, subj_jenjang, subj_cat, subj_desc, grade_pairs in SUBJECTS_SEED:
            subj = db.get(Subject, subj_id)
            if not subj:
                subj = Subject(
                    id=subj_id,
                    code=subj_code,
                    name=subj_name,
                    jenjang=subj_jenjang,
                    category=subj_cat,
                    description=subj_desc,
                    topics=[],
                    is_active=True,
                )
                db.add(subj)
                db.flush()
            for lv_code, gr_no in grade_pairs:
                gr_obj = grade_map.get((lv_code, gr_no))
                if gr_obj:
                    exists_gs = db.scalar(
                        select(GradeSubject).where(
                            GradeSubject.grade_id == gr_obj.id,
                            GradeSubject.subject_id == subj.id,
                        )
                    )
                    if not exists_gs:
                        db.add(
                            GradeSubject(
                                grade_id=gr_obj.id,
                                subject_id=subj.id,
                                is_active=True,
                            )
                        )

        has_default_ay = db.scalar(
            select(AcademicYear).where(AcademicYear.is_default.is_(True))
        )
        for ay_label, ay_start, ay_end, ay_default in ACADEMIC_YEARS_SEED:
            if not db.scalar(select(AcademicYear).where(AcademicYear.label == ay_label)):
                db.add(
                    AcademicYear(
                        label=ay_label,
                        starts_on=ay_start,
                        ends_on=ay_end,
                        is_default=ay_default and not has_default_ay,
                        is_active=True,
                    )
                )

        # 6. Starter Vouchers
        for code, vtype, disc, max_uses in [
            ("PILOTGARUDA", "gratis", 100, 500),
            ("SEKOLAH12K", "sekolah", 50, 1000),
            ("BEASISWA2027", "beasiswa", 100, 250),
        ]:
            if not db.scalar(select(Voucher).where(Voucher.code == code)):
                db.add(
                    Voucher(
                        code=code,
                        voucher_type=vtype,
                        discount_pct=disc,
                        max_uses=max_uses,
                        used_count=0,
                        is_active=True,
                    )
                )

        # 7. GC-05 Competencies, Topics & Starter Versioned Questions
        comp_map: dict[str, Competency] = {}
        topic_map: dict[str, Topic] = {}
        for lv_code, subj_id, comp_code, comp_name, topics_list in COMPETENCIES_SEED:
            lv_obj = level_map.get(lv_code)
            if not lv_obj:
                continue
            comp = db.scalar(select(Competency).where(Competency.code == comp_code))
            if not comp:
                comp = Competency(
                    subject_id=subj_id,
                    level_id=lv_obj.id,
                    code=comp_code,
                    name=comp_name,
                    is_active=True,
                )
                db.add(comp)
                db.flush()
            comp_map[comp_code] = comp

            for t_code, t_name in topics_list:
                top = db.scalar(select(Topic).where(Topic.code == t_code))
                if not top:
                    top = Topic(
                        competency_id=comp.id,
                        code=t_code,
                        name=t_name,
                        is_active=True,
                    )
                    db.add(top)
                    db.flush()
                topic_map[t_code] = top

        guru_user = seeded_users.get("guru@garudacerdas.id")
        admin_user = seeded_users.get("superadmin@garudacerdas.id")
        created_qb = 0
        if guru_user and admin_user:
            import re as _re

            def _plain(val: str | None) -> str:
                return _re.sub(r"\s+", " ", _re.sub(r"<[^>]+>", " ", val or "")).strip()

            type_map = {
                "MCQ_SINGLE": "SINGLE_CHOICE",
                "MCQ_MULTI": "MULTIPLE_CHOICE",
                "TRUE_FALSE_GROUP": "TRUE_FALSE_GROUP",
            }
            src_map = {
                "ORIGINAL": "ORIGINAL",
                "ADAPTED": "LICENSED",
                "LICENSED": "LICENSED",
                "PUBLIC_DOMAIN": "PUBLIC_DOMAIN",
            }

            for item in GC05_STARTER_QUESTIONS:
                existing_q = db.scalar(
                    select(QuestionBankItem).where(QuestionBankItem.code == item["code"])
                )
                if existing_q:
                    continue
                lv_obj = level_map.get(item["level_code"])
                gr_obj = grade_map.get((item["level_code"], item["grade_no"]))
                comp_obj = comp_map.get(item["comp_code"])
                top_obj = topic_map.get(item["topic_code"])
                if not (lv_obj and gr_obj and comp_obj):
                    continue

                qb = QuestionBankItem(
                    code=item["code"],
                    created_by=guru_user.id,
                )
                db.add(qb)
                db.flush()

                status = item["status"]
                qtype = type_map.get(item["question_type"], "SINGLE_CHOICE")
                ver = QuestionVersion(
                    question_id=qb.id,
                    version_no=1,
                    revision_no=1,
                    status=status,
                    level_id=lv_obj.id,
                    grade_id=gr_obj.id,
                    subject_id=item["subject_id"],
                    competency_id=comp_obj.id,
                    topic_id=top_obj.id if top_obj else None,
                    question_type=qtype,
                    difficulty=item["difficulty"],
                    stimulus_html=item["stimulus_html"],
                    stem_html=item["stem_html"],
                    stem_text=_plain(item["stem_html"]),
                    explanation_html=item["explanation_html"],
                    source_type=src_map.get(item["source_type"], "ORIGINAL"),
                    source_ref=item["source_note"],
                    tags=item["tags"],
                    author_id=guru_user.id,
                    submitted_at=now if status in {"IN_REVIEW", "REVISION_REQUIRED", "APPROVED", "PUBLISHED"} else None,
                    published_at=now if status == "PUBLISHED" else None,
                )
                db.add(ver)
                db.flush()

                correct_ids: list[str] = []
                tf_map: dict[str, bool] = {}
                for pos, (lbl, html_opt, is_corr) in enumerate(item["options"], start=1):
                    opt = QuestionOption(
                        question_version_id=ver.id,
                        position=pos,
                        label=lbl,
                        content_html=html_opt,
                        content_text=_plain(html_opt),
                    )
                    db.add(opt)
                    db.flush()
                    if qtype == "TRUE_FALSE_GROUP":
                        tf_map[str(opt.id)] = bool(is_corr)
                    elif is_corr:
                        correct_ids.append(str(opt.id))

                db.add(
                    QuestionKey(
                        question_version_id=ver.id,
                        scoring_mode="EXACT_MATCH",
                        answer_spec=(
                            {"statement_truth": tf_map}
                            if qtype == "TRUE_FALSE_GROUP"
                            else {"correct_option_ids": correct_ids}
                        ),
                    )
                )

                if status == "PUBLISHED":
                    db.add(
                        QuestionReview(
                            question_version_id=ver.id,
                            reviewer_id=admin_user.id,
                            decision="APPROVE",
                            note="Soal memenuhi standar numerasi dan kejelasan bahasa.",
                        )
                    )
                elif status == "APPROVED":
                    db.add(
                        QuestionReview(
                            question_version_id=ver.id,
                            reviewer_id=admin_user.id,
                            decision="APPROVE",
                            note="Pembahasan sudah akurat, siap dipublikasikan.",
                        )
                    )
                elif status == "REVISION_REQUIRED":
                    db.add(
                        QuestionReview(
                            question_version_id=ver.id,
                            reviewer_id=admin_user.id,
                            decision="REQUEST_CHANGES",
                            note="Mohon tambahkan ilustrasi gambar segitiga siku-siku beserta keterangan panjang sisi agar lebih ramah siswa.",
                        )
                    )
                created_qb += 1

        # 8. GC-06 Starter Try Out Packages (Pilot SMA Diagnostik 4/3/3 PUBLISHED + Full SMA DRAFT) & Pilot Grant
        created_pkgs = 0
        default_ay = db.scalar(select(AcademicYear).where(AcademicYear.is_default.is_(True))) or db.scalar(
            select(AcademicYear).limit(1)
        )
        sma_level = level_map.get("SMA")
        sma_grade12 = grade_map.get(("SMA", 12))
        if admin_user and default_ay and sma_level and sma_grade12:
            pilot_pkg = db.scalar(
                select(TryoutPackage).where(TryoutPackage.code == "PKG-SMA-PILOT-01")
            )
            if not pilot_pkg:
                pilot_pkg = TryoutPackage(
                    code="PKG-SMA-PILOT-01",
                    slug="pilot-sma-diagnostik",
                    created_by=admin_user.id,
                )
                db.add(pilot_pkg)
                db.flush()

                pilot_ver = TryoutPackageVersion(
                    package_id=pilot_pkg.id,
                    version_no=1,
                    revision_no=1,
                    status="PUBLISHED",
                    title="Pilot SMA Diagnostik",
                    description="Paket evaluasi instrumen dan alur pelaksanaan try out SMA Kelas 12 mencakup 3 mata pelajaran wajib (Matematika Wajib, Bahasa Indonesia, Bahasa Inggris).",
                    level_id=sma_level.id,
                    grade_id=sma_grade12.id,
                    academic_year_id=default_ay.id,
                    access_type="PILOT_FREE",
                    price_idr=0,
                    duration_seconds=1500,
                    max_attempts=1,
                    opens_at=now - timedelta(days=1),
                    closes_at=now + timedelta(days=90),
                    access_days=30,
                    selection_mode="FIXED",
                    scoring_policy="EXACT_MATCH_V1",
                    release_policy={
                        "show_score_immediately": True,
                        "show_explanation_after_submit": True,
                        "hide_key_during_exam": True,
                    },
                    published_at=now,
                )
                db.add(pilot_ver)
                db.flush()

                pilot_sections_cfg = [
                    ("matematika-wajib", 4, ["MAT-SMA-001", "MAT-SMA-002", "MAT-SMA-003", "MAT-SMA-004"]),
                    ("bahasa-indonesia", 3, ["BIN-SMA-001", "BIN-SMA-002", "BIN-SMA-003"]),
                    ("bahasa-inggris", 3, ["ING-SMA-001", "ING-SMA-002", "ING-SMA-003"]),
                ]
                for sec_pos, (subj_id, target_cnt, q_codes) in enumerate(pilot_sections_cfg, start=1):
                    sec = PackageSection(
                        package_version_id=pilot_ver.id,
                        subject_id=subj_id,
                        section_type="REQUIRED",
                        position=sec_pos,
                        target_count=target_cnt,
                    )
                    db.add(sec)
                    db.flush()

                    for q_pos, q_code in enumerate(q_codes, start=1):
                        q_item = db.scalar(
                            select(QuestionBankItem).where(QuestionBankItem.code == q_code)
                        )
                        if not q_item:
                            continue
                        q_ver = db.scalar(
                            select(QuestionVersion).where(
                                QuestionVersion.question_id == q_item.id,
                                QuestionVersion.status == "PUBLISHED",
                            )
                        )
                        if q_ver:
                            db.add(
                                PackageQuestionItem(
                                    section_id=sec.id,
                                    question_version_id=q_ver.id,
                                    position=q_pos,
                                    points=Decimal("10.00"),
                                )
                            )

                db.add(
                    PackagePublicationLog(
                        version_id=pilot_ver.id,
                        actor_id=admin_user.id,
                        action="PUBLISHED",
                        note="Publikasi awal paket Pilot SMA Diagnostik (10 soal, 25 menit).",
                    )
                )

                # Seed idempotent PILOT_ADMIN grant for Alya Pratama (SMA XII)
                if student_profile:
                    exists_grant = db.scalar(
                        select(StudentPackageGrant).where(
                            StudentPackageGrant.source_type == "PILOT_ADMIN",
                            StudentPackageGrant.source_ref == "PILOT-SMA-2026",
                            StudentPackageGrant.student_id == student_profile.id,
                            StudentPackageGrant.package_version_id == pilot_ver.id,
                        )
                    )
                    if not exists_grant:
                        db.add(
                            StudentPackageGrant(
                                student_id=student_profile.id,
                                package_version_id=pilot_ver.id,
                                source_type="PILOT_ADMIN",
                                source_ref="PILOT-SMA-2026",
                                status="ACTIVE",
                                granted_at=now,
                                expires_at=now + timedelta(days=30),
                                max_attempts=3,
                                used_attempts=0,
                                price_snapshot_idr=0,
                                note="Akses gratis peserta pilot SMA Kelas 12.",
                                created_by=admin_user.id,
                            )
                        )
                created_pkgs += 1

            # Seed a second DRAFT commercial/full package for admin testing
            full_pkg = db.scalar(
                select(TryoutPackage).where(TryoutPackage.code == "PKG-SMA-FULL-01")
            )
            if not full_pkg:
                full_pkg = TryoutPackage(
                    code="PKG-SMA-FULL-01",
                    slug="tryout-tka-sma-lengkap",
                    created_by=admin_user.id,
                )
                db.add(full_pkg)
                db.flush()

                full_ver = TryoutPackageVersion(
                    package_id=full_pkg.id,
                    version_no=1,
                    revision_no=1,
                    status="DRAFT",
                    title="Try Out TKA SMA Lengkap (3 Wajib + 2 Pilihan)",
                    description="Rancangan paket lengkap mencakup 3 mata pelajaran wajib dan 2 mata pelajaran pilihan untuk persiapan TKA SMA Kelas 12.",
                    level_id=sma_level.id,
                    grade_id=sma_grade12.id,
                    academic_year_id=default_ay.id,
                    access_type="PAID",
                    price_idr=25000,
                    duration_seconds=3600,
                    max_attempts=2,
                    access_days=30,
                    selection_mode="FIXED",
                    scoring_policy="EXACT_MATCH_V1",
                    release_policy={
                        "show_score_immediately": True,
                        "show_explanation_after_submit": True,
                        "hide_key_during_exam": True,
                    },
                )
                db.add(full_ver)
                db.flush()

                for sec_pos, (subj_id, stype, target_cnt) in enumerate(
                    [
                        ("matematika-wajib", "REQUIRED", 4),
                        ("bahasa-indonesia", "REQUIRED", 3),
                        ("bahasa-inggris", "REQUIRED", 3),
                        ("fisika", "ELECTIVE", 2),
                        ("ekonomi", "ELECTIVE", 2),
                    ],
                    start=1,
                ):
                    db.add(
                        PackageSection(
                            package_version_id=full_ver.id,
                            subject_id=subj_id,
                            section_type=stype,
                            position=sec_pos,
                            target_count=target_cnt,
                        )
                    )
                created_pkgs += 1

        # 9. GC-05-06 Canonical Subject Code Aliases (INT-002)
        alias_seed = [
            ("IMPORT_CSV", "MTK-W", "matematika-wajib"),
            ("IMPORT_CSV", "MAT-SMA", "matematika-wajib"),
            ("IMPORT_CSV", "MTK-SMA", "matematika-wajib"),
            ("IMPORT_CSV", "BIN-W", "bahasa-indonesia"),
            ("IMPORT_CSV", "BIN-SMA", "bahasa-indonesia"),
            ("IMPORT_CSV", "BIG-W", "bahasa-inggris"),
            ("IMPORT_CSV", "ING-SMA", "bahasa-inggris"),
            ("IMPORT_CSV", "BIG-SMA", "bahasa-inggris"),
            ("IMPORT_CSV", "MAT-SMP", "matematika-smp"),
            ("IMPORT_CSV", "MTK-SMP", "matematika-smp"),
            ("IMPORT_CSV", "MAT-SD", "matematika-sd"),
            ("IMPORT_CSV", "MTK-SD", "matematika-sd"),
            ("IMPORT_CSV", "FIS", "fisika"),
            ("IMPORT_CSV", "EKO", "ekonomi"),
            ("IMPORT_CSV", "BIO", "biologi"),
            ("LEGACY_STORE", "MTK-W", "matematika-wajib"),
            ("LEGACY_STORE", "BIN-W", "bahasa-indonesia"),
            ("LEGACY_STORE", "BIG-W", "bahasa-inggris"),
        ]
        for ns, lcode, sid in alias_seed:
            exists_alias = db.scalar(
                select(SubjectCodeAlias).where(
                    SubjectCodeAlias.source_namespace == ns,
                    SubjectCodeAlias.legacy_code == lcode,
                )
            )
            if not exists_alias and db.get(Subject, sid):
                db.add(
                    SubjectCodeAlias(
                        source_namespace=ns,
                        legacy_code=lcode,
                        subject_id=sid,
                    )
                )

        # 10. GC-09 Deterministic Pilot Attempt & Scored Result (Alya Pratama: 6/10 = 60.00)
        if student_profile:
            pilot_pkg_row = db.scalar(
                select(TryoutPackage).where(TryoutPackage.code == "PKG-SMA-PILOT-01")
            )
            pilot_ver_row = (
                db.scalar(
                    select(TryoutPackageVersion)
                    .where(
                        TryoutPackageVersion.package_id == pilot_pkg_row.id,
                        TryoutPackageVersion.status == "PUBLISHED",
                    )
                    .order_by(TryoutPackageVersion.version_no.desc())
                    .limit(1)
                )
                if pilot_pkg_row
                else None
            )
            pilot_grant = (
                db.scalar(
                    select(StudentPackageGrant).where(
                        StudentPackageGrant.student_id == student_profile.id,
                        StudentPackageGrant.package_version_id == pilot_ver_row.id,
                    )
                )
                if pilot_ver_row
                else None
            )
            if pilot_ver_row and pilot_grant:
                if pilot_grant.max_attempts < 3:
                    pilot_grant.max_attempts = 3
                existing_seed_att = db.scalar(
                    select(CbtAttempt).where(
                        CbtAttempt.student_id == student_profile.id,
                        CbtAttempt.idempotency_key == "SEED-PILOT-SMA-ALYA-01",
                    )
                )
                if not existing_seed_att:
                    from app.services.scoring_engine import score_cbt_attempt

                    started_ts = now - timedelta(hours=2)
                    submitted_ts = started_ts + timedelta(seconds=1120)  # 18:40
                    deadline_ts = started_ts + timedelta(seconds=pilot_ver_row.duration_seconds)

                    att = CbtAttempt(
                        student_id=student_profile.id,
                        grant_id=pilot_grant.id,
                        package_version_id=pilot_ver_row.id,
                        state="SUBMITTED",
                        attempt_no=max(1, pilot_grant.used_attempts + 1),
                        started_at=started_ts,
                        deadline_at=deadline_ts,
                        submitted_at=submitted_ts,
                        scoring_status="PENDING",
                        idempotency_key="SEED-PILOT-SMA-ALYA-01",
                    )
                    db.add(att)
                    db.flush()
                    pilot_grant.used_attempts = max(pilot_grant.used_attempts, att.attempt_no)

                    # Pattern matching RES-001/002: 2/4 Matematika, 2/3 B.Indo, 2/3 B.Inggris -> 6/10 = 60.00
                    correct_positions = {1, 2, 5, 6, 8, 9}
                    secs = list(
                        db.scalars(
                            select(PackageSection)
                            .where(PackageSection.package_version_id == pilot_ver_row.id)
                            .order_by(PackageSection.position.asc())
                        ).all()
                    )
                    pos = 0
                    digest_rows: list[dict[str, object]] = []
                    for sec in secs:
                        subj = db.get(Subject, sec.subject_id)
                        items = list(
                            db.scalars(
                                select(PackageQuestionItem)
                                .where(PackageQuestionItem.section_id == sec.id)
                                .order_by(PackageQuestionItem.position.asc())
                            ).all()
                        )
                        for pitem in items:
                            pos += 1
                            opts = list(
                                db.scalars(
                                    select(QuestionOption)
                                    .where(QuestionOption.question_version_id == pitem.question_version_id)
                                    .order_by(QuestionOption.position.asc())
                                ).all()
                            )
                            qkey = db.get(QuestionKey, pitem.question_version_id)
                            qv = db.get(QuestionVersion, pitem.question_version_id)
                            opt_ids = [str(o.id) for o in opts]
                            aq = CbtAttemptQuestion(
                                attempt_id=att.id,
                                question_version_id=pitem.question_version_id,
                                package_item_id=pitem.id,
                                subject_id=sec.subject_id,
                                subject_name=subj.name if subj else sec.subject_id,
                                position=pos,
                                points=pitem.points,
                                option_order=opt_ids,
                            )
                            db.add(aq)
                            db.flush()

                            want_correct = pos in correct_positions
                            ans_spec: dict[str, object] | None = None
                            if qv and qkey and isinstance(qkey.answer_spec, dict) and opts:
                                if qv.question_type == "TRUE_FALSE_GROUP":
                                    tf = dict(qkey.answer_spec.get("statement_truth") or {})
                                    if not want_correct and tf:
                                        first_k = next(iter(tf.keys()))
                                        tf[first_k] = not bool(tf[first_k])
                                    ans_spec = {"statement_truth": tf}
                                else:
                                    corr = [str(x) for x in (qkey.answer_spec.get("correct_option_ids") or [])]
                                    if want_correct and corr:
                                        ans_spec = {"selected_option_ids": corr}
                                    else:
                                        wrong_opt = next((oid for oid in opt_ids if oid not in set(corr)), opt_ids[0])
                                        ans_spec = {"selected_option_ids": [wrong_opt]}

                            saved_ts = started_ts + timedelta(seconds=pos * 100)
                            db.add(
                                CbtAttemptAnswer(
                                    attempt_question_id=aq.id,
                                    answer_spec=ans_spec,
                                    revision_no=1,
                                    flagged=(pos in {3, 4}),
                                    saved_at=saved_ts,
                                )
                            )
                            ev_id = uuid4()
                            db.add(
                                CbtAttemptAnswerRevision(
                                    attempt_question_id=aq.id,
                                    revision_no=1,
                                    answer_spec=ans_spec,
                                    flagged=(pos in {3, 4}),
                                    event_id=ev_id,
                                    server_saved_at=saved_ts,
                                )
                            )
                            db.add(
                                CbtAttemptEvent(
                                    attempt_id=att.id,
                                    event_id=uuid4(),
                                    attempt_question_id=aq.id,
                                    event_type="QUESTION_VIEWED",
                                    seq=pos * 2 - 1,
                                    server_received_at=saved_ts - timedelta(seconds=40),
                                    payload={"position": pos},
                                    late=False,
                                )
                            )
                            db.add(
                                CbtAttemptEvent(
                                    attempt_id=att.id,
                                    event_id=ev_id,
                                    attempt_question_id=aq.id,
                                    event_type="ANSWER_SAVED",
                                    seq=pos * 2,
                                    server_received_at=saved_ts,
                                    payload={"revision_no": 1, "has_answer": True},
                                    late=False,
                                )
                            )
                            digest_rows.append({"aq_id": str(aq.id), "rev": 1, "spec": ans_spec})

                    digest = hashlib.sha256(
                        json.dumps(digest_rows, sort_keys=True, ensure_ascii=False).encode("utf-8")
                    ).hexdigest()
                    db.add(
                        CbtAttemptSubmission(
                            attempt_id=att.id,
                            final_answers_digest=digest,
                            answered_count=pos,
                            total_questions=pos,
                            submitted_at=submitted_ts,
                            reason="MANUAL_SUBMIT",
                        )
                    )
                    db.add(
                        CbtAttemptEvent(
                            attempt_id=att.id,
                            event_id=uuid4(),
                            event_type="ATTEMPT_SUBMITTED",
                            seq=99,
                            server_received_at=submitted_ts,
                            payload={"answered_count": pos, "total_questions": pos},
                            late=False,
                        )
                    )
                    db.flush()
                    if pos > 0:
                        score_cbt_attempt(db, att.id)

        # 11. GC-07 Published Paid SMA Package (Rp25.000) & Canonical Vouchers (SMA20, GRATIS100, HEMAT5000)
        if admin_user and default_ay and sma_level and sma_grade12:
            prem_pkg = db.scalar(
                select(TryoutPackage).where(TryoutPackage.code == "PKG-SMA-PREM-01")
            )
            if not prem_pkg:
                prem_pkg = TryoutPackage(
                    code="PKG-SMA-PREM-01",
                    slug="paket-tryout-diagnostik-sma-berbayar",
                    created_by=admin_user.id,
                )
                db.add(prem_pkg)
                db.flush()

                prem_ver = TryoutPackageVersion(
                    package_id=prem_pkg.id,
                    version_no=1,
                    revision_no=1,
                    status="PUBLISHED",
                    title="Paket Try Out Diagnostik SMA",
                    description="Simulasi lengkap TKA Wajib SMA Kelas 12 (Matematika Wajib, Bahasa Indonesia, Bahasa Inggris) dengan skor deterministik dan pembahasan lengkap.",
                    level_id=sma_level.id,
                    grade_id=sma_grade12.id,
                    academic_year_id=default_ay.id,
                    access_type="PAID",
                    price_idr=25000,
                    duration_seconds=1500,
                    max_attempts=1,
                    opens_at=now - timedelta(days=1),
                    closes_at=now + timedelta(days=180),
                    access_days=30,
                    selection_mode="FIXED",
                    scoring_policy="EXACT_MATCH_V1",
                    release_policy={
                        "show_score_immediately": True,
                        "show_explanation_after_submit": True,
                        "hide_key_during_exam": True,
                    },
                    published_at=now,
                )
                db.add(prem_ver)
                db.flush()

                for sec_pos, (subj_id, target_cnt, q_codes) in enumerate(
                    [
                        ("matematika-wajib", 4, ["MAT-SMA-001", "MAT-SMA-002", "MAT-SMA-003", "MAT-SMA-004"]),
                        ("bahasa-indonesia", 3, ["BIN-SMA-001", "BIN-SMA-002", "BIN-SMA-003"]),
                        ("bahasa-inggris", 3, ["ING-SMA-001", "ING-SMA-002", "ING-SMA-003"]),
                    ],
                    start=1,
                ):
                    sec = PackageSection(
                        package_version_id=prem_ver.id,
                        subject_id=subj_id,
                        section_type="REQUIRED",
                        position=sec_pos,
                        target_count=target_cnt,
                    )
                    db.add(sec)
                    db.flush()
                    for q_pos, q_code in enumerate(q_codes, start=1):
                        q_item = db.scalar(
                            select(QuestionBankItem).where(QuestionBankItem.code == q_code)
                        )
                        if not q_item:
                            continue
                        q_ver = db.scalar(
                            select(QuestionVersion).where(
                                QuestionVersion.question_id == q_item.id,
                                QuestionVersion.status == "PUBLISHED",
                            )
                        )
                        if q_ver:
                            db.add(
                                PackageQuestionItem(
                                    section_id=sec.id,
                                    question_version_id=q_ver.id,
                                    position=q_pos,
                                    points=Decimal("10.00"),
                                )
                            )

                db.add(
                    PackagePublicationLog(
                        version_id=prem_ver.id,
                        actor_id=admin_user.id,
                        action="PUBLISHED",
                        note="Publikasi paket Try Out Diagnostik SMA berbayar (Rp25.000, 10 soal).",
                    )
                )
                created_pkgs += 1

            gc07_vouchers = [
                ("SMA20", "Diskon 20% Try Out SMA", "PERCENT", 20, 10000, 0, 200, 3),
                ("GRATIS100", "Voucher Gratis 100% Try Out SMA", "PERCENT", 100, None, 0, 50, 1),
                ("HEMAT5000", "Potongan Langsung Rp5.000", "FIXED", 5000, None, 15000, 150, 2),
            ]
            for v_code, v_title, v_type, v_val, v_max, v_min, v_quota, v_per_stu in gc07_vouchers:
                if not db.scalar(
                    select(PaymentVoucher.id).where(PaymentVoucher.code_normalized == v_code)
                ):
                    db.add(
                        PaymentVoucher(
                            code_normalized=v_code,
                            title=v_title,
                            discount_type=v_type,
                            value=v_val,
                            max_discount_idr=v_max,
                            min_order_idr=v_min,
                            starts_at=now - timedelta(days=1),
                            ends_at=now + timedelta(days=180),
                            quota=v_quota,
                            per_student_limit=v_per_stu,
                            active=True,
                            created_by=admin_user.id,
                        )
                    )

        # 12. GC-10 Curated Study Program Reference Catalog (Section 7 — source attributed, no fake cutoffs)
        study_programs_seed = [
            (
                "IF-01",
                "Teknik Informatika / Ilmu Komputer",
                "Teknologi & Komputasi",
                "Mempelajari algoritma, rekayasa perangkat lunak, kecerdasan buatan, dan sistem komputasi modern.",
                ["Merancang algoritma & pemrograman", "Membangun aplikasi web & mobile", "Eksperimen sistem cerdas"],
                ["matematika-wajib", "bahasa-inggris"],
                ["Pemrograman & Teknologi", "Analisis Data & Matematika"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "SI-01",
                "Sistem Informasi",
                "Teknologi & Manajemen",
                "Memadukan pemahaman teknologi informasi dengan analisis proses bisnis dan manajemen organisasi.",
                ["Analisis kebutuhan sistem bisnis", "Perancangan basis data", "Manajemen proyek digital"],
                ["matematika-wajib", "bahasa-indonesia", "bahasa-inggris"],
                ["Pemrograman & Teknologi", "Ekonomi & Bisnis"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "STAT-01",
                "Statistika & Sains Data",
                "Matematika & Data",
                "Berfokus pada pemodelan statistik, analisis data skala besar, dan pengambilan keputusan berbasis bukti.",
                ["Pengolahan data kuantitatif", "Pemodelan peluang & prediksi", "Visualisasi data"],
                ["matematika-wajib", "bahasa-inggris"],
                ["Analisis Data & Matematika", "Pemrograman & Teknologi"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "TI-01",
                "Teknik Industri",
                "Teknik & Sistem",
                "Mengoptimalkan sistem manusia, material, teknologi, dan manajemen operasional di berbagai industri.",
                ["Optimasi proses produksi", "Analisis rantai pasok", "Ergonomi & manajemen mutu"],
                ["matematika-wajib", "fisika", "ekonomi"],
                ["Teknik & Rekayasa", "Ekonomi & Bisnis"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "KED-01",
                "Pendidikan Dokter",
                "Kesehatan",
                "Mempelajari ilmu biomedis, klinis, serta pelayanan kesehatan promotif, preventif, dan kuratif.",
                ["Praktikum anatomi & biologi", "Studi kasus klinis", "Komunikasi layanan kesehatan"],
                ["biologi", "bahasa-inggris", "bahasa-indonesia"],
                ["Kesehatan & Kedokteran"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "MAN-01",
                "Manajemen & Bisnis",
                "Ekonomi & Bisnis",
                "Mempelajari strategi bisnis, keuangan, pemasaran, operasional, dan kepemimpinan organisasi.",
                ["Studi kasus strategi usaha", "Analisis keuangan dasar", "Presentasi & kolaborasi tim"],
                ["matematika-wajib", "bahasa-indonesia", "ekonomi"],
                ["Ekonomi & Bisnis", "Komunikasi & Bahasa"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "IKOM-01",
                "Ilmu Komunikasi",
                "Sosial & Humaniora",
                "Mengkaji komunikasi massa, jurnalisme digital, hubungan masyarakat, dan strategi narasi publik.",
                ["Penulisan & analisis wacana", "Produksi konten media", "Riset audiens & kampanye"],
                ["bahasa-indonesia", "bahasa-inggris"],
                ["Komunikasi & Bahasa"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
            (
                "ARS-01",
                "Arsitektur",
                "Desain & Rekayasa",
                "Menggabungkan seni perancangan ruang, struktur bangunan, dan keberlanjutan lingkungan binaan.",
                ["Perancangan studio & sketsa", "Pemodelan struktur ruang", "Analisis tata lingkungan"],
                ["matematika-wajib", "fisika"],
                ["Desain & Arsitektur", "Teknik & Rekayasa"],
                "https://pddikti.kemdiktisaintek.go.id/",
            ),
        ]
        for p_code, p_name, p_field, p_desc, p_acts, p_subjs, p_tags, p_url in study_programs_seed:
            if not db.scalar(select(StudyProgram.id).where(StudyProgram.code == p_code)):
                db.add(
                    StudyProgram(
                        code=p_code,
                        name=p_name,
                        field=p_field,
                        description=p_desc,
                        typical_activities=p_acts,
                        related_subjects=p_subjs,
                        interest_tags=p_tags,
                        source_url=p_url,
                        source_updated_at=now,
                        verified=True,
                        status="ACTIVE",
                    )
                )

        # 12. Public SMA Bank Soal (IndoMMLU MIT + RACE High School + 25 TKA Math) & 4 Kemendikdasmen Packages
        if admin_user:
            from app.services.sync_public_questions import sync_public_sma_questions

            pub_summary = sync_public_sma_questions(db, admin_user.id, fetch_live=False)
            created_qb += pub_summary.get("created_questions", 0)
            created_pkgs += pub_summary.get("created_packages", 0)

        db.commit()
        print(
            f"[seed] Complete (roles={len(role_map)}, permissions={len(perm_map)}, "
            f"levels={len(level_map)}, grades={len(grade_map)}, "
            f"new_schools={created_schools}, new_users={created_users}, "
            f"competencies={len(comp_map)}, new_qb_questions={created_qb}, "
            f"new_tryout_packages={created_pkgs})"
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_initial_data()
