"""Idempotent initial database seeder for Garuda Cerdas master data, accounts & vouchers."""

from datetime import date, datetime, timezone
from uuid import UUID

from sqlalchemy import select

from app.core.config import settings
from app.core.security import hash_password
from app.db.session import SessionLocal
from app.models import (
    AccountConsent,
    ConsentRecord,
    Grade,
    GuardianLink,
    GuardianProfile,
    Level,
    Role,
    School,
    StudentProfile,
    User,
    UserRole,
    Voucher,
)

ROLES_SEED = [
    ("STUDENT", "Siswa"),
    ("GUARDIAN", "Orang Tua / Wali"),
    ("GURU", "Guru / Kontributor"),
    ("SUPER_ADMIN", "Admin Pusat"),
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

        # 4. Demo Users, Roles, Guardian & Student Profiles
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

                # Attach normalized role & TERMS consent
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

        # Ensure demo guardian profile & demo student profile + guardian link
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

        # 5. Starter Vouchers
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
            f"[seed] Complete (roles={len(role_map)}, levels={len(level_map)}, "
            f"grades={len(grade_map)}, new_schools={created_schools}, new_users={created_users})"
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_initial_data()
