from datetime import date, datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field

RegistrationFlow = Literal["STUDENT_SELF", "GUARDIAN_FIRST"]
GuardianRelationship = Literal["FATHER", "MOTHER", "LEGAL_GUARDIAN", "OTHER"]
ConsentPurpose = Literal["CORE", "PROFILING"]
SchoolReviewDecision = Literal["APPROVED", "REJECTED"]


class LevelOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    code: str
    name: str
    is_active: bool


class GradeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    level_id: UUID
    grade_no: int
    name: str
    is_active: bool


class SchoolOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    npsn: str | None = None
    name: str
    level_id: UUID
    city: str
    province: str
    status: str


class SchoolListResponse(BaseModel):
    items: list[SchoolOut]
    total: int
    page: int
    per_page: int


class SchoolRequestInput(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    city: str | None = Field(default=None, max_length=80)


class StudentProfileRegistrationInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    birth_date: date
    level_id: UUID
    grade_id: UUID
    school_id: UUID | None = None
    school_request: SchoolRequestInput | None = None
    guardian_email: EmailStr | None = None
    core_consent_accepted: bool = False


class RegistrationRequest(BaseModel):
    flow: RegistrationFlow = "STUDENT_SELF"
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    phone: str | None = Field(default=None, max_length=25)
    terms_accepted: bool = False
    policy_version: str | None = Field(default=None, max_length=20)
    # Required for GUARDIAN_FIRST
    guardian_full_name: str | None = Field(default=None, min_length=2, max_length=120)
    # Required for STUDENT_SELF
    student_profile: StudentProfileRegistrationInput | None = None


class DevPreviewLinks(BaseModel):
    verify_token: str | None = None
    verify_url: str | None = None
    guardian_invite_token: str | None = None
    guardian_invite_url: str | None = None
    student_profile_id: UUID | None = None


class RegistrationAcceptedResponse(BaseModel):
    message: str
    flow: RegistrationFlow
    requires_email_verification: bool = True
    requires_guardian_consent: bool = False
    dev_preview: DevPreviewLinks | None = None


class VerifyEmailRequest(BaseModel):
    token: str = Field(min_length=10, max_length=256)


class VerifyEmailResponse(BaseModel):
    message: str
    user_status: str
    roles: list[str]
    student_profile_id: UUID | None = None
    student_profile_status: str | None = None
    requires_guardian_consent: bool = False
    guardian_email: str | None = None
    access_token: str
    token_type: str = "bearer"


class ResendVerificationRequest(BaseModel):
    email: EmailStr


class GenericAcceptedResponse(BaseModel):
    message: str
    dev_preview: DevPreviewLinks | None = None


class CreateChildStudentRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    birth_date: date
    level_id: UUID
    grade_id: UUID
    school_id: UUID | None = None
    school_request: SchoolRequestInput | None = None
    relationship: GuardianRelationship
    core_consent_accepted: bool = False
    policy_version: str | None = Field(default=None, max_length=20)


class CreateChildStudentResponse(BaseModel):
    student_profile_id: UUID
    student_status: str
    link_id: UUID
    link_status: str
    school_request_status: str | None = None
    message: str


class SendGuardianInviteRequest(BaseModel):
    guardian_email: EmailStr


class GuardianLinkConfirmRequest(BaseModel):
    invitation_token: str = Field(min_length=10, max_length=256)
    relationship: GuardianRelationship
    core_consent_accepted: bool = False
    policy_version: str | None = Field(default=None, max_length=20)


class GuardianLinkConfirmResponse(BaseModel):
    link_id: UUID
    link_status: str
    student_profile_id: UUID
    student_status: str
    message: str


class RecordConsentRequest(BaseModel):
    purpose: ConsentPurpose = "CORE"
    policy_version: str | None = Field(default=None, max_length=20)
    granted: bool


class RecordConsentResponse(BaseModel):
    consent_id: UUID
    student_profile_id: UUID
    purpose: str
    granted: bool
    student_status: str
    recorded_at: datetime


class StudentStatusSummary(BaseModel):
    id: UUID
    full_name: str
    birth_date: date
    level_code: str
    level_name: str
    grade_name: str
    school_name: str | None = None
    school_request_name: str | None = None
    school_request_status: str | None = None
    status: str
    relationship: str | None = None
    link_status: str | None = None
    guardian_invite_email: str | None = None
    guardian_invite_status: str | None = None


class RegistrationStatusResponse(BaseModel):
    user_id: UUID
    email: EmailStr
    phone: str | None = None
    user_status: str
    email_verified_at: datetime | None = None
    roles: list[str]
    guardian_full_name: str | None = None
    own_student_profile: StudentStatusSummary | None = None
    children: list[StudentStatusSummary] = Field(default_factory=list)


class AdminSchoolRequestReviewRequest(BaseModel):
    decision: SchoolReviewDecision
    school_id: UUID | None = None
    new_school_npsn: str | None = Field(default=None, max_length=8)
    new_school_province: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=300)


class AdminSchoolRequestReviewResponse(BaseModel):
    request_id: UUID
    status: str
    school_id: UUID | None = None
    student_profile_id: UUID
    message: str
