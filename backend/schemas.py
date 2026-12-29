from datetime import date, datetime
from decimal import Decimal
from typing import Generic, List, Optional, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

T = TypeVar("T")

# --- Shared Domain Enums / Allowed Values ---
BUSINESS_SIZES = ("Micro", "Small", "Medium", "Large", "Enterprise")
BUSINESS_STATUSES = ("Active", "Prospect", "Inactive", "Archived")
CONTACT_TYPES = ("Primary", "Decision Maker", "Billing", "Technical", "General")
LEAD_SOURCES = (
    "Website",
    "Referral",
    "Cold Outreach",
    "Event",
    "Partner",
    "Social Media",
    "Other",
)
LEAD_STATUSES = (
    "New",
    "Contacted",
    "Qualified",
    "Proposal Sent",
    "Negotiation",
    "Won",
    "Lost",
)
LEAD_PRIORITIES = ("Low", "Medium", "High", "Urgent")
ACTIVITY_TYPES = ("Phone Call", "Email", "Meeting", "Follow-up", "General Note")
ACTIVITY_STATUSES = ("Pending", "Completed")
USER_ROLES = ("admin", "manager", "employee")
USER_STATUSES = ("pending", "active", "rejected", "suspended")


def _strip_optional(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


def _strip_optional_email(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    stripped = value.strip()
    return stripped if stripped else None


# --- Pagination Wrapper ---
class PaginatedResponse(BaseModel, Generic[T]):
    items: List[T]
    total: int
    page: int
    page_size: int
    total_pages: int


# --- User & Auth Schemas ---
class UserBase(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    role: str = Field(default="employee")
    job_title: Optional[str] = Field(default=None, max_length=120)
    is_active: bool = True

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_name(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("Full name is required.")
        return v

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: str) -> str:
        if v not in USER_ROLES:
            raise ValueError(f"Role must be one of: {', '.join(USER_ROLES)}")
        return v


class UserCreate(UserBase):
    password: str = Field(..., min_length=8, max_length=128)
    must_change_password: bool = True


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    role: Optional[str] = None
    job_title: Optional[str] = Field(default=None, max_length=120)
    is_active: Optional[bool] = None
    status: Optional[str] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=128)

    @field_validator("role")
    @classmethod
    def validate_role(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in USER_ROLES:
            raise ValueError(f"Role must be one of: {', '.join(USER_ROLES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in USER_STATUSES:
            raise ValueError(f"Status must be one of: {', '.join(USER_STATUSES)}")
        return v


class UserResponse(UserBase):
    id: int
    status: str = "active"
    approved_at: Optional[datetime] = None
    approved_by_id: Optional[int] = None
    must_change_password: bool = False
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class RegisterResponse(BaseModel):
    message: str
    user: UserResponse


class UserSummary(BaseModel):
    id: int
    full_name: str
    email: str
    role: str
    job_title: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    job_title: Optional[str] = Field(default=None, max_length=120)

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_name(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("Full name is required.")
        return v

    @field_validator("job_title", mode="before")
    @classmethod
    def clean_job_title(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    job_title: Optional[str] = Field(default=None, max_length=120)

    @field_validator("full_name", mode="before")
    @classmethod
    def clean_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("Full name cannot be empty.")
        return stripped

    @field_validator("job_title", mode="before")
    @classmethod
    def clean_job_title(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


# --- Business Schemas ---
class BusinessBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    registration_number: Optional[str] = Field(default=None, max_length=100)
    sector: str = Field(..., min_length=1, max_length=120)
    size: Optional[str] = Field(default="Small", max_length=50)
    municipality: Optional[str] = Field(default=None, max_length=120)
    address: Optional[str] = Field(default=None, max_length=300)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    website: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = None
    status: str = Field(default="Active")

    @field_validator("name", "sector", mode="before")
    @classmethod
    def clean_required(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("This field cannot be empty.")
        return v

    @field_validator(
        "registration_number", "municipality", "address", "phone", "website", "description",
        mode="before",
    )
    @classmethod
    def clean_optionals(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional_email(v)

    @field_validator("size")
    @classmethod
    def validate_size(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in BUSINESS_SIZES:
            raise ValueError(f"Business size must be one of: {', '.join(BUSINESS_SIZES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in BUSINESS_STATUSES:
            raise ValueError(f"Business status must be one of: {', '.join(BUSINESS_STATUSES)}")
        return v


class BusinessCreate(BusinessBase):
    pass


class BusinessUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=200)
    registration_number: Optional[str] = Field(default=None, max_length=100)
    sector: Optional[str] = Field(default=None, min_length=1, max_length=120)
    size: Optional[str] = None
    municipality: Optional[str] = Field(default=None, max_length=120)
    address: Optional[str] = Field(default=None, max_length=300)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    website: Optional[str] = Field(default=None, max_length=255)
    description: Optional[str] = None
    status: Optional[str] = None

    @field_validator("name", "sector", mode="before")
    @classmethod
    def clean_required(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("This field cannot be empty.")
        return stripped

    @field_validator(
        "registration_number", "municipality", "address", "phone", "website", "description",
        mode="before",
    )
    @classmethod
    def clean_optionals(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional_email(v)

    @field_validator("size")
    @classmethod
    def validate_size(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in BUSINESS_SIZES:
            raise ValueError(f"Business size must be one of: {', '.join(BUSINESS_SIZES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in BUSINESS_STATUSES:
            raise ValueError(f"Business status must be one of: {', '.join(BUSINESS_STATUSES)}")
        return v


class BusinessSummary(BaseModel):
    id: int
    name: str
    sector: str
    municipality: Optional[str] = None
    status: str

    model_config = ConfigDict(from_attributes=True)


class BusinessResponse(BusinessBase):
    id: int
    contacts_count: int = 0
    leads_count: int = 0
    activities_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Contact Schemas ---
class ContactBase(BaseModel):
    first_name: str = Field(..., min_length=1, max_length=100)
    last_name: str = Field(..., min_length=1, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    position: Optional[str] = Field(default=None, max_length=150)
    business_id: int = Field(..., gt=0)
    contact_type: str = Field(default="Primary")
    notes: Optional[str] = None

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def clean_required(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("This field cannot be empty.")
        return v

    @field_validator("phone", "position", "notes", mode="before")
    @classmethod
    def clean_optionals(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional_email(v)

    @field_validator("contact_type")
    @classmethod
    def validate_contact_type(cls, v: str) -> str:
        if v not in CONTACT_TYPES:
            raise ValueError(f"Contact type must be one of: {', '.join(CONTACT_TYPES)}")
        return v


class ContactCreate(ContactBase):
    pass


class ContactUpdate(BaseModel):
    first_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    last_name: Optional[str] = Field(default=None, min_length=1, max_length=100)
    email: Optional[EmailStr] = None
    phone: Optional[str] = Field(default=None, max_length=50)
    position: Optional[str] = Field(default=None, max_length=150)
    business_id: Optional[int] = Field(default=None, gt=0)
    contact_type: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("first_name", "last_name", mode="before")
    @classmethod
    def clean_required(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("This field cannot be empty.")
        return stripped

    @field_validator("phone", "position", "notes", mode="before")
    @classmethod
    def clean_optionals(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("email", mode="before")
    @classmethod
    def empty_email_to_none(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional_email(v)

    @field_validator("contact_type")
    @classmethod
    def validate_contact_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in CONTACT_TYPES:
            raise ValueError(f"Contact type must be one of: {', '.join(CONTACT_TYPES)}")
        return v


class ContactSummary(BaseModel):
    id: int
    first_name: str
    last_name: str
    email: Optional[str] = None
    position: Optional[str] = None
    business_id: int

    model_config = ConfigDict(from_attributes=True)


class ContactResponse(ContactBase):
    id: int
    full_name: str
    business: Optional[BusinessSummary] = None
    activities_count: int = 0
    leads_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Lead Schemas ---
class LeadBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    business_id: int = Field(..., gt=0)
    contact_id: Optional[int] = Field(default=None, gt=0)
    source: str = Field(default="Website")
    status: str = Field(default="New")
    priority: str = Field(default="Medium")
    estimated_value: Optional[Decimal] = Field(default=Decimal("0.00"), ge=0)
    assigned_user_id: Optional[int] = Field(default=None, gt=0)
    description: Optional[str] = None
    next_follow_up_date: Optional[date] = None

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("Lead title is required.")
        return v

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("source")
    @classmethod
    def validate_source(cls, v: str) -> str:
        if v not in LEAD_SOURCES:
            raise ValueError(f"Lead source must be one of: {', '.join(LEAD_SOURCES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in LEAD_STATUSES:
            raise ValueError(f"Lead status must be one of: {', '.join(LEAD_STATUSES)}")
        return v

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: str) -> str:
        if v not in LEAD_PRIORITIES:
            raise ValueError(f"Lead priority must be one of: {', '.join(LEAD_PRIORITIES)}")
        return v

    @field_validator("estimated_value", mode="before")
    @classmethod
    def clean_value(cls, v):
        if v == "" or v is None:
            return Decimal("0.00")
        return v


class LeadCreate(LeadBase):
    pass


class LeadUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    business_id: Optional[int] = Field(default=None, gt=0)
    contact_id: Optional[int] = None
    source: Optional[str] = None
    status: Optional[str] = None
    priority: Optional[str] = None
    estimated_value: Optional[Decimal] = Field(default=None, ge=0)
    assigned_user_id: Optional[int] = None
    description: Optional[str] = None
    next_follow_up_date: Optional[date] = None

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("Lead title cannot be empty.")
        return stripped

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("source")
    @classmethod
    def validate_source(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in LEAD_SOURCES:
            raise ValueError(f"Lead source must be one of: {', '.join(LEAD_SOURCES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in LEAD_STATUSES:
            raise ValueError(f"Lead status must be one of: {', '.join(LEAD_STATUSES)}")
        return v

    @field_validator("priority")
    @classmethod
    def validate_priority(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in LEAD_PRIORITIES:
            raise ValueError(f"Lead priority must be one of: {', '.join(LEAD_PRIORITIES)}")
        return v

    @field_validator("next_follow_up_date", mode="before")
    @classmethod
    def clean_date(cls, v):
        if v == "":
            return None
        return v


class LeadSummary(BaseModel):
    id: int
    title: str
    status: str
    priority: str
    business_id: int

    model_config = ConfigDict(from_attributes=True)


class LeadResponse(LeadBase):
    id: int
    business: Optional[BusinessSummary] = None
    contact: Optional[ContactSummary] = None
    assigned_user: Optional[UserSummary] = None
    activities_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Activity Schemas ---
class ActivityBase(BaseModel):
    activity_type: str = Field(...)
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    business_id: Optional[int] = Field(default=None, gt=0)
    contact_id: Optional[int] = Field(default=None, gt=0)
    lead_id: Optional[int] = Field(default=None, gt=0)
    assigned_user_id: Optional[int] = Field(default=None, gt=0)
    activity_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    status: str = Field(default="Pending")

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, v: str) -> str:
        if isinstance(v, str):
            v = v.strip()
        if not v:
            raise ValueError("Activity title is required.")
        return v

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("activity_type")
    @classmethod
    def validate_type(cls, v: str) -> str:
        if v not in ACTIVITY_TYPES:
            raise ValueError(f"Activity type must be one of: {', '.join(ACTIVITY_TYPES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: str) -> str:
        if v not in ACTIVITY_STATUSES:
            raise ValueError(f"Activity status must be one of: {', '.join(ACTIVITY_STATUSES)}")
        return v

    @field_validator("activity_date", "due_date", mode="before")
    @classmethod
    def empty_datetime_to_none(cls, v):
        if v == "":
            return None
        return v


class ActivityCreate(ActivityBase):
    pass


class ActivityUpdate(BaseModel):
    activity_type: Optional[str] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=200)
    description: Optional[str] = None
    business_id: Optional[int] = None
    contact_id: Optional[int] = None
    lead_id: Optional[int] = None
    assigned_user_id: Optional[int] = None
    activity_date: Optional[datetime] = None
    due_date: Optional[datetime] = None
    status: Optional[str] = None

    @field_validator("title", mode="before")
    @classmethod
    def clean_title(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        stripped = v.strip()
        if not stripped:
            raise ValueError("Activity title cannot be empty.")
        return stripped

    @field_validator("description", mode="before")
    @classmethod
    def clean_description(cls, v: Optional[str]) -> Optional[str]:
        return _strip_optional(v)

    @field_validator("activity_type")
    @classmethod
    def validate_type(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in ACTIVITY_TYPES:
            raise ValueError(f"Activity type must be one of: {', '.join(ACTIVITY_TYPES)}")
        return v

    @field_validator("status")
    @classmethod
    def validate_status(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in ACTIVITY_STATUSES:
            raise ValueError(f"Activity status must be one of: {', '.join(ACTIVITY_STATUSES)}")
        return v

    @field_validator("activity_date", "due_date", mode="before")
    @classmethod
    def empty_datetime_to_none(cls, v):
        if v == "":
            return None
        return v


class ActivityResponse(ActivityBase):
    id: int
    business: Optional[BusinessSummary] = None
    contact: Optional[ContactSummary] = None
    lead: Optional[LeadSummary] = None
    assigned_user: Optional[UserSummary] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Detailed Profile Schemas ---
class BusinessDetailResponse(BusinessResponse):
    contacts: List[ContactResponse] = []
    leads: List[LeadResponse] = []
    activities: List[ActivityResponse] = []


class ContactDetailResponse(ContactResponse):
    leads: List[LeadResponse] = []
    activities: List[ActivityResponse] = []


class LeadDetailResponse(LeadResponse):
    activities: List[ActivityResponse] = []


# --- Dashboard Schemas ---
class DistributionItem(BaseModel):
    label: str
    count: int
    value: float = 0.0


class DashboardStats(BaseModel):
    total_businesses: int
    total_contacts: int
    total_leads: int
    active_leads: int
    converted_leads: int
    pending_activities: int
    total_pipeline_value: float
    won_value: float
    pending_registrations: int = 0


class DashboardResponse(BaseModel):
    stats: DashboardStats
    lead_status_distribution: List[DistributionItem]
    business_sector_distribution: List[DistributionItem]
    recent_businesses: List[BusinessResponse]
    recent_leads: List[LeadResponse]
    upcoming_activities: List[ActivityResponse]


# --- Metadata / Options Schema ---
class MetadataOptionsResponse(BaseModel):
    business_sizes: List[str]
    business_statuses: List[str]
    contact_types: List[str]
    lead_sources: List[str]
    lead_statuses: List[str]
    lead_priorities: List[str]
    activity_types: List[str]
    activity_statuses: List[str]
    user_roles: List[str]
    municipalities: List[str]
    sectors: List[str]
