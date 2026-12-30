"""Import all SQLAlchemy models here so Alembic autogenerate detects every table."""

from app.db.base import Base
from app.models.academic import Attempt, ExamPackage, Question, Subject, Voucher
from app.models.auth_access import (
    AuthSession,
    MfaCredential,
    MfaRecoveryCode,
    Permission,
    RolePermission,
)
from app.models.master_data import (
    AcademicYear,
    GradeSubject,
    MasterDataSource,
    Region,
    SchoolImportBatch,
    SchoolImportRow,
)
from app.models.registration import (
    AccountConsent,
    AuditLog,
    AuthToken,
    ConsentRecord,
    Grade,
    GuardianInvite,
    GuardianLink,
    GuardianProfile,
    Level,
    Role,
    School,
    SchoolRequest,
    StudentProfile,
    UserRole,
)
from app.models.user import User

__all__ = [
    "Base",
    "User",
    "Role",
    "UserRole",
    "Level",
    "Grade",
    "School",
    "StudentProfile",
    "GuardianProfile",
    "GuardianLink",
    "AuthToken",
    "GuardianInvite",
    "ConsentRecord",
    "SchoolRequest",
    "AccountConsent",
    "AuditLog",
    "AuthSession",
    "Permission",
    "RolePermission",
    "MfaCredential",
    "MfaRecoveryCode",
    "Region",
    "MasterDataSource",
    "GradeSubject",
    "AcademicYear",
    "SchoolImportBatch",
    "SchoolImportRow",
    "Subject",
    "Question",
    "ExamPackage",
    "Attempt",
    "Voucher",
]
