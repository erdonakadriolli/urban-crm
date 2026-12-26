import math
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, or_
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead, User
from services.auth_service import is_admin
from schemas import (
    ActivityCreate,
    ActivityResponse,
    ActivityUpdate,
    BusinessSummary,
    ContactSummary,
    LeadSummary,
    UserSummary,
)


def serialize_activity(activity: Activity) -> ActivityResponse:
    return ActivityResponse(
        id=activity.id,
        activity_type=activity.activity_type,
        title=activity.title,
        description=activity.description,
        business_id=activity.business_id,
        contact_id=activity.contact_id,
        lead_id=activity.lead_id,
        assigned_user_id=activity.assigned_user_id,
        activity_date=activity.activity_date,
        due_date=activity.due_date,
        status=activity.status,
        business=BusinessSummary.model_validate(activity.business) if activity.business else None,
        contact=ContactSummary.model_validate(activity.contact) if activity.contact else None,
        lead=LeadSummary.model_validate(activity.lead) if activity.lead else None,
        assigned_user=UserSummary.model_validate(activity.assigned_user) if activity.assigned_user else None,
        created_at=activity.created_at,
        updated_at=activity.updated_at,
    )


def _validate_references(
    db: Session,
    business_id: Optional[int],
    contact_id: Optional[int],
    lead_id: Optional[int],
    assigned_user_id: Optional[int],
    current_user: Optional[User] = None,
) -> Optional[int]:
    resolved_business_id = business_id

    if lead_id is not None:
        lead = db.query(Lead).filter(Lead.id == lead_id).first()
        if not lead:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Related lead with ID {lead_id} does not exist.",
            )
        if current_user and not is_admin(current_user) and lead.assigned_user_id != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Related lead with ID {lead_id} was not found.",
            )
        if resolved_business_id is None:
            resolved_business_id = lead.business_id
        elif lead.business_id != resolved_business_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The selected lead does not belong to the selected business.",
            )

    if contact_id is not None:
        contact = db.query(Contact).filter(Contact.id == contact_id).first()
        if not contact:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Related contact with ID {contact_id} does not exist.",
            )
        if resolved_business_id is None:
            resolved_business_id = contact.business_id
        elif contact.business_id != resolved_business_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="The selected contact does not belong to the selected business.",
            )

    if resolved_business_id is not None:
        exists = db.query(Business.id).filter(Business.id == resolved_business_id).first()
        if not exists:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Related business with ID {resolved_business_id} does not exist.",
            )

    if assigned_user_id is not None:
        exists = db.query(User.id).filter(User.id == assigned_user_id).first()
        if not exists:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Assigned user with ID {assigned_user_id} does not exist.",
            )

    return resolved_business_id


SORT_COLUMNS = {
    "title": Activity.title,
    "activity_type": Activity.activity_type,
    "status": Activity.status,
    "activity_date": Activity.activity_date,
    "due_date": Activity.due_date,
    "created_at": Activity.created_at,
}


def list_activities(
    db: Session,
    current_user: User,
    search: Optional[str] = None,
    activity_type: Optional[str] = None,
    status_filter: Optional[str] = None,
    business_id: Optional[int] = None,
    contact_id: Optional[int] = None,
    lead_id: Optional[int] = None,
    upcoming_only: bool = False,
    sort_by: str = "due_date",
    sort_order: str = "asc",
    page: int = 1,
    page_size: int = 20,
) -> dict:
    query = db.query(Activity).options(
        selectinload(Activity.business),
        selectinload(Activity.contact),
        selectinload(Activity.lead),
        selectinload(Activity.assigned_user),
    )

    if not is_admin(current_user):
        query = query.filter(Activity.assigned_user_id == current_user.id)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Activity.title.ilike(pattern),
                Activity.description.ilike(pattern),
            )
        )
    if activity_type and activity_type.strip():
        query = query.filter(Activity.activity_type == activity_type.strip())
    if status_filter and status_filter.strip():
        query = query.filter(Activity.status == status_filter.strip())
    if business_id is not None:
        query = query.filter(Activity.business_id == business_id)
    if contact_id is not None:
        query = query.filter(Activity.contact_id == contact_id)
    if lead_id is not None:
        query = query.filter(Activity.lead_id == lead_id)
    if upcoming_only:
        query = query.filter(Activity.status == "Pending")

    total = query.count()

    sort_col = SORT_COLUMNS.get(sort_by, Activity.created_at)
    order_fn = asc if sort_order.lower() == "asc" else desc
    # Keep rows with NULL due_date at the end when sorting by due_date
    if sort_by == "due_date":
        query = query.order_by(Activity.due_date.is_(None), order_fn(sort_col), desc(Activity.id))
    else:
        query = query.order_by(order_fn(sort_col), desc(Activity.id))

    items = query.offset((page - 1) * page_size).limit(page_size).all()
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return {
        "items": [serialize_activity(a) for a in items],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_activity_or_404(db: Session, activity_id: int, current_user: Optional[User] = None) -> Activity:
    activity = (
        db.query(Activity)
        .options(
            selectinload(Activity.business),
            selectinload(Activity.contact),
            selectinload(Activity.lead),
            selectinload(Activity.assigned_user),
        )
        .filter(Activity.id == activity_id)
        .first()
    )
    if not activity or (current_user and not is_admin(current_user) and activity.assigned_user_id != current_user.id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Activity with ID {activity_id} was not found.",
        )
    return activity


def create_activity(db: Session, payload: ActivityCreate, current_user: User) -> ActivityResponse:
    data = payload.model_dump()
    if not is_admin(current_user):
        requested_owner = data.get("assigned_user_id")
        if requested_owner is not None and requested_owner != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Employees cannot assign activities to other users.",
            )
        data["assigned_user_id"] = current_user.id

    resolved_business_id = _validate_references(
        db,
        data.get("business_id"),
        data.get("contact_id"),
        data.get("lead_id"),
        data.get("assigned_user_id"),
        current_user=current_user,
    )
    data["business_id"] = resolved_business_id

    activity = Activity(**data)
    db.add(activity)
    db.commit()
    activity = get_activity_or_404(db, activity.id, current_user)
    return serialize_activity(activity)


def update_activity(db: Session, activity_id: int, payload: ActivityUpdate, current_user: User) -> ActivityResponse:
    activity = get_activity_or_404(db, activity_id, current_user)
    update_data = payload.model_dump(exclude_unset=True)

    if not is_admin(current_user) and "assigned_user_id" in update_data:
        requested_owner = update_data["assigned_user_id"]
        if requested_owner != current_user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Employees cannot reassign activities to other users.",
            )

    target_business_id = update_data["business_id"] if "business_id" in update_data else activity.business_id
    target_contact_id = update_data["contact_id"] if "contact_id" in update_data else activity.contact_id
    target_lead_id = update_data["lead_id"] if "lead_id" in update_data else activity.lead_id
    target_user_id = (
        update_data["assigned_user_id"]
        if "assigned_user_id" in update_data
        else activity.assigned_user_id
    )

    resolved_business_id = _validate_references(
        db, target_business_id, target_contact_id, target_lead_id, target_user_id, current_user=current_user
    )
    if "business_id" in update_data or "lead_id" in update_data or "contact_id" in update_data:
        update_data["business_id"] = resolved_business_id

    for key, value in update_data.items():
        setattr(activity, key, value)

    db.commit()
    activity = get_activity_or_404(db, activity_id, current_user)
    return serialize_activity(activity)


def delete_activity(db: Session, activity_id: int, current_user: User) -> None:
    activity = get_activity_or_404(db, activity_id, current_user)
    db.delete(activity)
    db.commit()
