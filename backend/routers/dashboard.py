from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from database import get_db
from models import Business, User
from schemas import (
    ACTIVITY_STATUSES,
    ACTIVITY_TYPES,
    BUSINESS_SIZES,
    BUSINESS_STATUSES,
    CONTACT_TYPES,
    DashboardResponse,
    LEAD_PRIORITIES,
    LEAD_SOURCES,
    LEAD_STATUSES,
    MetadataOptionsResponse,
    USER_ROLES,
)
from services.auth_service import get_current_user_required
from services.dashboard_service import get_dashboard_data

router = APIRouter(
    prefix="/api",
    tags=["Dashboard & Metadata"],
    dependencies=[Depends(get_current_user_required)],
)

DEFAULT_SECTORS = [
    "Technology",
    "Consulting",
    "Manufacturing",
    "Construction",
    "Retail & Trade",
    "Hospitality & Tourism",
    "Healthcare",
    "Education",
    "Finance & Insurance",
    "Logistics & Transport",
    "Agriculture & Food",
    "Energy & Environment",
    "Real Estate",
    "Creative & Media",
]

DEFAULT_MUNICIPALITIES = [
    "Center",
    "North District",
    "East District",
    "South District",
    "West District",
    "Metro Valley",
    "Harborview",
    "Old Town",
]


@router.get("/dashboard", response_model=DashboardResponse)
def dashboard_overview(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    return get_dashboard_data(db, current_user)


@router.get("/meta/options", response_model=MetadataOptionsResponse)
def metadata_options(db: Session = Depends(get_db)):
    db_sectors = [
        row[0] for row in db.query(Business.sector).distinct().all() if row[0]
    ]
    db_municipalities = [
        row[0] for row in db.query(Business.municipality).distinct().all() if row[0]
    ]
    sectors = sorted(set(DEFAULT_SECTORS) | set(db_sectors))
    municipalities = sorted(set(DEFAULT_MUNICIPALITIES) | set(db_municipalities))

    return MetadataOptionsResponse(
        business_sizes=list(BUSINESS_SIZES),
        business_statuses=list(BUSINESS_STATUSES),
        contact_types=list(CONTACT_TYPES),
        lead_sources=list(LEAD_SOURCES),
        lead_statuses=list(LEAD_STATUSES),
        lead_priorities=list(LEAD_PRIORITIES),
        activity_types=list(ACTIVITY_TYPES),
        activity_statuses=list(ACTIVITY_STATUSES),
        user_roles=list(USER_ROLES),
        municipalities=municipalities,
        sectors=sectors,
    )
