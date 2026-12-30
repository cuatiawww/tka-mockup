from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

UserRole = Literal["super_admin", "guru", "psikolog", "sekolah", "orang_tua", "murid"]
Jenjang = Literal["SD", "SMP", "SMA_SMK"]


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    name: str
    email: EmailStr
    phone: str | None = None
    status: str = "ACTIVE"
    email_verified_at: datetime | None = None
    role: str
    active: bool
    nisn: str | None = None
    jenjang: str | None = None
    kelas: str | None = None
    school_name: str | None = None
    chosen_subject_ids: list[str] = Field(default_factory=list)
    parent_name: str | None = None
    parent_consent: bool = False
    is_demo_seed: bool = False
    created_at: datetime


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


class AdminCreateUserRequest(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    phone: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=8, max_length=128)
    role: UserRole = "murid"
    nisn: str | None = None
    jenjang: Jenjang | None = None
    kelas: str | None = None
    school_name: str | None = None
    chosen_subject_ids: list[str] = Field(default_factory=list)
    parent_name: str | None = None
    parent_consent: bool = False


class AdminUpdateUserRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=150)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=32)
    role: UserRole | None = None
    active: bool | None = None
    status: Literal["ACTIVE", "SUSPENDED", "PENDING_VERIFICATION"] | None = None
    nisn: str | None = None
    jenjang: Jenjang | None = None
    kelas: str | None = None
    school_name: str | None = None
    chosen_subject_ids: list[str] | None = None
    parent_name: str | None = None
    parent_consent: bool | None = None
    new_password: str | None = Field(default=None, min_length=8, max_length=128)
