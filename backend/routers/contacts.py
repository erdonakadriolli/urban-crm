from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import (
    BusinessSummary,
    ContactCreate,
    ContactDetailResponse,
    ContactResponse,
    ContactUpdate,
    PaginatedResponse,
)
from services.activity_service import serialize_activity
from services.auth_service import get_current_user_required, is_admin, require_admin
from services.contact_service import (
    create_contact,
    delete_contact,
    get_contact_detail,
    list_contacts,
    update_contact,
)
from services.lead_service import serialize_lead

router = APIRouter(
    prefix="/api/contacts",
    tags=["Contacts"],
    dependencies=[Depends(get_current_user_required)],
)


@router.get("", response_model=PaginatedResponse[ContactResponse])
def get_contacts(
    search: Optional[str] = Query(default=None, description="Search by name, email, phone, or position"),
    business_id: Optional[int] = Query(default=None),
    contact_type: Optional[str] = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_contacts(
        db=db,
        search=search,
        business_id=business_id,
        contact_type=contact_type,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{contact_id}", response_model=ContactDetailResponse)
def get_contact(
    contact_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    contact = get_contact_detail(db, contact_id)
    admin_view = is_admin(current_user)
    leads_filtered = (
        contact.leads
        if admin_view
        else [l for l in contact.leads if l.assigned_user_id == current_user.id]
    )
    activities_filtered = (
        contact.activities
        if admin_view
        else [a for a in contact.activities if a.assigned_user_id == current_user.id]
    )
    leads_sorted = sorted(leads_filtered, key=lambda l: l.created_at, reverse=True)
    activities_sorted = sorted(activities_filtered, key=lambda a: a.created_at, reverse=True)

    return ContactDetailResponse(
        id=contact.id,
        first_name=contact.first_name,
        last_name=contact.last_name,
        full_name=contact.full_name,
        email=contact.email,
        phone=contact.phone,
        position=contact.position,
        business_id=contact.business_id,
        contact_type=contact.contact_type,
        notes=contact.notes,
        business=BusinessSummary.model_validate(contact.business) if contact.business else None,
        leads_count=len(leads_sorted),
        activities_count=len(activities_sorted),
        created_at=contact.created_at,
        updated_at=contact.updated_at,
        leads=[serialize_lead(l, len(l.activities)) for l in leads_sorted],
        activities=[serialize_activity(a) for a in activities_sorted],
    )


@router.post("", response_model=ContactResponse, status_code=status.HTTP_201_CREATED)
def add_contact(payload: ContactCreate, db: Session = Depends(get_db)):
    return create_contact(db, payload)


@router.put("/{contact_id}", response_model=ContactResponse)
def edit_contact(contact_id: int, payload: ContactUpdate, db: Session = Depends(get_db)):
    return update_contact(db, contact_id, payload)


@router.delete("/{contact_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_contact(
    contact_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    delete_contact(db, contact_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
