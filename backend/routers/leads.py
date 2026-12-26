from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import (
    BusinessSummary,
    ContactSummary,
    LeadCreate,
    LeadDetailResponse,
    LeadResponse,
    LeadUpdate,
    PaginatedResponse,
    UserSummary,
)
from services.activity_service import serialize_activity
from services.auth_service import get_current_user_required, is_admin, require_admin
from services.lead_service import (
    create_lead,
    delete_lead,
    get_lead_detail,
    list_leads,
    update_lead,
)

router = APIRouter(
    prefix="/api/leads",
    tags=["Leads"],
    dependencies=[Depends(get_current_user_required)],
)


@router.get("", response_model=PaginatedResponse[LeadResponse])
def get_leads(
    search: Optional[str] = Query(default=None, description="Search by lead title or business name"),
    status: Optional[str] = Query(default=None),
    source: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    business_id: Optional[int] = Query(default=None),
    assigned_user_id: Optional[int] = Query(default=None),
    sort_by: str = Query(default="created_at"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    return list_leads(
        db=db,
        current_user=current_user,
        search=search,
        status_filter=status,
        source=source,
        priority=priority,
        business_id=business_id,
        assigned_user_id=assigned_user_id,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{lead_id}", response_model=LeadDetailResponse)
def get_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    lead = get_lead_detail(db, lead_id, current_user)
    admin_view = is_admin(current_user)
    activities_filtered = (
        lead.activities
        if admin_view
        else [a for a in lead.activities if a.assigned_user_id == current_user.id]
    )
    activities_sorted = sorted(activities_filtered, key=lambda a: a.created_at, reverse=True)

    return LeadDetailResponse(
        id=lead.id,
        title=lead.title,
        business_id=lead.business_id,
        contact_id=lead.contact_id,
        source=lead.source,
        status=lead.status,
        priority=lead.priority,
        estimated_value=lead.estimated_value,
        assigned_user_id=lead.assigned_user_id,
        description=lead.description,
        next_follow_up_date=lead.next_follow_up_date,
        business=BusinessSummary.model_validate(lead.business) if lead.business else None,
        contact=ContactSummary.model_validate(lead.contact) if lead.contact else None,
        assigned_user=UserSummary.model_validate(lead.assigned_user) if lead.assigned_user else None,
        activities_count=len(activities_sorted),
        created_at=lead.created_at,
        updated_at=lead.updated_at,
        activities=[serialize_activity(a) for a in activities_sorted],
    )


@router.post("", response_model=LeadResponse, status_code=status.HTTP_201_CREATED)
def add_lead(
    payload: LeadCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    return create_lead(db, payload, current_user)


@router.put("/{lead_id}", response_model=LeadResponse)
def edit_lead(
    lead_id: int,
    payload: LeadUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user_required),
):
    return update_lead(db, lead_id, payload, current_user)


@router.delete("/{lead_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    delete_lead(db, lead_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
