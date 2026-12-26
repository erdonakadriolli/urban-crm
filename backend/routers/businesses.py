from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import (
    BusinessCreate,
    BusinessDetailResponse,
    BusinessResponse,
    BusinessUpdate,
    PaginatedResponse,
)
from services.activity_service import serialize_activity
from services.auth_service import get_current_user_required, is_admin, require_admin
from services.business_service import (
    create_business,
    delete_business,
    get_business_detail,
    list_businesses,
    update_business,
)
from services.contact_service import serialize_contact
from services.lead_service import serialize_lead

router = APIRouter(
    prefix="/api/businesses",
    tags=["Businesses"],
    dependencies=[Depends(get_current_user_required)],
)


@router.get("", response_model=PaginatedResponse[BusinessResponse])
def get_businesses(
    search: Optional[str] = Query(default=None, description="Search by business name, reg. number, email, or municipality"),
    municipality: Optional[str] = Query(default=None),
    sector: Optional[str] = Query(default=None),
    size: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_businesses(
        db=db,
        search=search,
        municipality=municipality,
        sector=sector,
        size=size,
        status_filter=status,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{business_id}", response_model=BusinessDetailResponse)
def get_business(
    business_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    business = get_business_detail(db, business_id)
    admin_view = is_admin(current_user)
    contacts_sorted = sorted(business.contacts, key=lambda c: c.created_at, reverse=True)
    leads_filtered = (
        business.leads
        if admin_view
        else [l for l in business.leads if l.assigned_user_id == current_user.id]
    )
    activities_filtered = (
        business.activities
        if admin_view
        else [a for a in business.activities if a.assigned_user_id == current_user.id]
    )
    leads_sorted = sorted(leads_filtered, key=lambda l: l.created_at, reverse=True)
    activities_sorted = sorted(
        activities_filtered,
        key=lambda a: (a.status != "Pending", a.due_date is None, a.due_date or a.created_at),
    )

    return BusinessDetailResponse(
        id=business.id,
        name=business.name,
        registration_number=business.registration_number,
        sector=business.sector,
        size=business.size,
        municipality=business.municipality,
        address=business.address,
        email=business.email,
        phone=business.phone,
        website=business.website,
        description=business.description,
        status=business.status,
        contacts_count=len(contacts_sorted),
        leads_count=len(leads_sorted),
        activities_count=len(activities_sorted),
        created_at=business.created_at,
        updated_at=business.updated_at,
        contacts=[serialize_contact(c, len(c.leads), len(c.activities)) for c in contacts_sorted],
        leads=[serialize_lead(l, len(l.activities)) for l in leads_sorted],
        activities=[serialize_activity(a) for a in activities_sorted],
    )


@router.post("", response_model=BusinessResponse, status_code=status.HTTP_201_CREATED)
def add_business(payload: BusinessCreate, db: Session = Depends(get_db)):
    return create_business(db, payload)


@router.put("/{business_id}", response_model=BusinessResponse)
def edit_business(business_id: int, payload: BusinessUpdate, db: Session = Depends(get_db)):
    return update_business(db, business_id, payload)


@router.delete("/{business_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_business(
    business_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    delete_business(db, business_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
