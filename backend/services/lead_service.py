import math
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead, User
from schemas import (
    BusinessSummary,
    ContactSummary,
    LeadCreate,
    LeadResponse,
    LeadUpdate,
    UserSummary,
)


def serialize_lead(lead: Lead, activities_count: int = 0) -> LeadResponse:
    return LeadResponse(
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
        activities_count=activities_count,
        created_at=lead.created_at,
        updated_at=lead.updated_at,
    )


def _get_lead_activity_counts(db: Session, lead_ids: list[int]) -> dict[int, int]:
    if not lead_ids:
        return {}
    return dict(
        db.query(Activity.lead_id, func.count(Activity.id))
        .filter(Activity.lead_id.in_(lead_ids))
        .group_by(Activity.lead_id)
        .all()
    )


def _validate_references(
    db: Session,
    business_id: int,
    contact_id: Optional[int],
    assigned_user_id: Optional[int],
) -> None:
    business = db.query(Business.id).filter(Business.id == business_id).first()
    if not business:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Associated business with ID {business_id} does not exist.",
        )

    if contact_id is not None:
        contact = db.query(Contact).filter(Contact.id == contact_id).first()
        if not contact:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Associated contact with ID {contact_id} does not exist.",
            )
        if contact.business_id != business_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The selected contact does not belong to the selected business.",
            )

    if assigned_user_id is not None:
        user = db.query(User.id).filter(User.id == assigned_user_id).first()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Assigned user with ID {assigned_user_id} does not exist.",
            )


SORT_COLUMNS = {
    "title": Lead.title,
    "status": Lead.status,
    "priority": Lead.priority,
    "source": Lead.source,
    "estimated_value": Lead.estimated_value,
    "next_follow_up_date": Lead.next_follow_up_date,
    "created_at": Lead.created_at,
    "updated_at": Lead.updated_at,
}


def list_leads(
    db: Session,
    search: Optional[str] = None,
    status_filter: Optional[str] = None,
    source: Optional[str] = None,
    priority: Optional[str] = None,
    business_id: Optional[int] = None,
    assigned_user_id: Optional[int] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> dict:
    query = (
        db.query(Lead)
        .join(Business, Lead.business_id == Business.id)
        .options(
            selectinload(Lead.business),
            selectinload(Lead.contact),
            selectinload(Lead.assigned_user),
        )
    )

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Lead.title.ilike(pattern),
                Lead.description.ilike(pattern),
                Business.name.ilike(pattern),
            )
        )
    if status_filter and status_filter.strip():
        query = query.filter(Lead.status == status_filter.strip())
    if source and source.strip():
        query = query.filter(Lead.source == source.strip())
    if priority and priority.strip():
        query = query.filter(Lead.priority == priority.strip())
    if business_id is not None:
        query = query.filter(Lead.business_id == business_id)
    if assigned_user_id is not None:
        query = query.filter(Lead.assigned_user_id == assigned_user_id)

    total = query.count()

    sort_col = SORT_COLUMNS.get(sort_by, Lead.created_at)
    order_fn = asc if sort_order.lower() == "asc" else desc
    query = query.order_by(order_fn(sort_col), desc(Lead.id))

    items = query.offset((page - 1) * page_size).limit(page_size).all()
    counts_map = _get_lead_activity_counts(db, [l.id for l in items])

    serialized = [serialize_lead(l, counts_map.get(l.id, 0)) for l in items]
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return {
        "items": serialized,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_lead_or_404(db: Session, lead_id: int) -> Lead:
    lead = (
        db.query(Lead)
        .options(
            selectinload(Lead.business),
            selectinload(Lead.contact),
            selectinload(Lead.assigned_user),
        )
        .filter(Lead.id == lead_id)
        .first()
    )
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} was not found.",
        )
    return lead


def get_lead_detail(db: Session, lead_id: int) -> Lead:
    lead = (
        db.query(Lead)
        .options(
            selectinload(Lead.business),
            selectinload(Lead.contact),
            selectinload(Lead.assigned_user),
            selectinload(Lead.activities).selectinload(Activity.business),
            selectinload(Lead.activities).selectinload(Activity.contact),
            selectinload(Lead.activities).selectinload(Activity.assigned_user),
        )
        .filter(Lead.id == lead_id)
        .first()
    )
    if not lead:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Lead with ID {lead_id} was not found.",
        )
    return lead


def create_lead(db: Session, payload: LeadCreate) -> LeadResponse:
    _validate_references(db, payload.business_id, payload.contact_id, payload.assigned_user_id)
    lead = Lead(**payload.model_dump())
    db.add(lead)
    db.commit()
    lead = get_lead_or_404(db, lead.id)
    return serialize_lead(lead, 0)


def update_lead(db: Session, lead_id: int, payload: LeadUpdate) -> LeadResponse:
    lead = get_lead_or_404(db, lead_id)
    update_data = payload.model_dump(exclude_unset=True)

    target_business_id = update_data.get("business_id", lead.business_id)
    target_contact_id = update_data["contact_id"] if "contact_id" in update_data else lead.contact_id
    target_user_id = (
        update_data["assigned_user_id"]
        if "assigned_user_id" in update_data
        else lead.assigned_user_id
    )

    _validate_references(db, target_business_id, target_contact_id, target_user_id)

    for key, value in update_data.items():
        setattr(lead, key, value)

    db.commit()
    lead = get_lead_or_404(db, lead_id)
    count = _get_lead_activity_counts(db, [lead.id]).get(lead.id, 0)
    return serialize_lead(lead, count)


def delete_lead(db: Session, lead_id: int) -> None:
    lead = get_lead_or_404(db, lead_id)
    db.delete(lead)
    db.commit()
