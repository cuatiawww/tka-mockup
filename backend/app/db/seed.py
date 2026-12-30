"""Idempotent initial database seeder for Garuda Cerdas master data, RBAC, accounts & vouchers."""

from datetime import date, datetime, timezone
from uuid import UUID

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    AcademicYear,
    AccountConsent,
    ConsentRecord,
    Grade,
    GradeSubject,
    GuardianLink,
    GuardianProfile,
    Level,
    MasterDataSource,
    Permission,
    Role,
    RolePermission,
    School,
    StudentProfile,
    Subject,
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

        db.commit()
        print(
            f"[seed] Complete (roles={len(role_map)}, permissions={len(perm_map)}, "
            f"levels={len(level_map)}, grades={len(grade_map)}, "
            f"new_schools={created_schools}, new_users={created_users})"
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_initial_data()
