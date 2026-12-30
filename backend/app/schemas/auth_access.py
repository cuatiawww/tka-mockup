"""Pydantic schemas for GC-02: Authentication & Access Management."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.schemas.auth import UserPublic


class AuthLoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    remember_me: bool = False


class RoleSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str


class StudentContextItem(BaseModel):
    id: UUID
    full_name: str
    level_code: str
    level_name: str
    grade_name: str
    school_name: str | None = None
    status: str
    relationship: str | None = None
    is_sd_managed: bool = False


class AuthActorSummary(BaseModel):
    id: UUID
    name: str
    email: EmailStr
    phone: str | None = None
    status: str
    email_verified_at: datetime | None = None
    password_changed_at: datetime | None = None
    last_login_at: datetime | None = None


class AuthContextResponse(BaseModel):
    actor: AuthActorSummary
    roles: list[str]
    permissions: list[str]
    scope: str  # FULL | VERIFY_ONLY | CONSENT_ONLY | MFA_PENDING
    active_role: str | None = None
    active_student: StudentContextItem | None = None
    next_route: str
    remember_me: bool = False
    mfa_verified: bool = False
    guardian_email: str | None = None
    # Backward-compatible fields for existing clients
    access_token: str | None = None
    token_type: str = "bearer"
    user: UserPublic


class AuthContextsListResponse(BaseModel):
    roles: list[RoleSummary]
    students: list[StudentContextItem]
    active_role: str | None = None
    active_student_id: UUID | None = None


class SwitchContextRequest(BaseModel):
    role_code: str | None = None
    student_id: UUID | None = None
    clear_student: bool = False


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ForgotPasswordDevPreview(BaseModel):
    reset_token: str
    reset_url: str


class ForgotPasswordResponse(BaseModel):
    message: str
    dev_preview: ForgotPasswordDevPreview | None = None


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)
    password: str = Field(min_length=12, max_length=128)
    confirmation: str = Field(min_length=12, max_length=128)


class MfaVerifyRequest(BaseModel):
    code: str = Field(min_length=6, max_length=32)


class AdminUpdateUserRolesRequest(BaseModel):
    role_codes: list[str] = Field(min_length=1)


class AdminUpdateUserRolesResponse(BaseModel):
    user_id: UUID
    roles: list[str]
    revoked_sessions: int
    message: str
