import math
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead
from schemas import BusinessSummary, ContactCreate, ContactResponse, ContactUpdate


def serialize_contact(
    contact: Contact,
    leads_count: int = 0,
    activities_count: int = 0,
) -> ContactResponse:
    business_summary = (
        BusinessSummary.model_validate(contact.business) if contact.business else None
    )
    return ContactResponse(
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
        business=business_summary,
        leads_count=leads_count,
        activities_count=activities_count,
        created_at=contact.created_at,
        updated_at=contact.updated_at,
    )


def _get_contact_counts(db: Session, contact_ids: list[int]) -> dict[int, tuple[int, int]]:
    if not contact_ids:
        return {}
    leads_map = dict(
        db.query(Lead.contact_id, func.count(Lead.id))
        .filter(Lead.contact_id.in_(contact_ids))
        .group_by(Lead.contact_id)
        .all()
    )
    activities_map = dict(
        db.query(Activity.contact_id, func.count(Activity.id))
        .filter(Activity.contact_id.in_(contact_ids))
        .group_by(Activity.contact_id)
        .all()
    )
    return {cid: (leads_map.get(cid, 0), activities_map.get(cid, 0)) for cid in contact_ids}


SORT_COLUMNS = {
    "first_name": Contact.first_name,
    "last_name": Contact.last_name,
    "email": Contact.email,
    "contact_type": Contact.contact_type,
    "created_at": Contact.created_at,
    "updated_at": Contact.updated_at,
}


def list_contacts(
    db: Session,
    search: Optional[str] = None,
    business_id: Optional[int] = None,
    contact_type: Optional[str] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> dict:
    query = db.query(Contact).options(selectinload(Contact.business))

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        full_name_expr = func.concat(Contact.first_name, " ", Contact.last_name)
        query = query.filter(
            or_(
                Contact.first_name.ilike(pattern),
                Contact.last_name.ilike(pattern),
                full_name_expr.ilike(pattern),
                Contact.email.ilike(pattern),
                Contact.phone.ilike(pattern),
                Contact.position.ilike(pattern),
            )
        )
    if business_id is not None:
        query = query.filter(Contact.business_id == business_id)
    if contact_type and contact_type.strip():
        query = query.filter(Contact.contact_type == contact_type.strip())

    total = query.count()

    sort_col = SORT_COLUMNS.get(sort_by, Contact.created_at)
    order_fn = asc if sort_order.lower() == "asc" else desc
    query = query.order_by(order_fn(sort_col), desc(Contact.id))

    items = query.offset((page - 1) * page_size).limit(page_size).all()
    counts_map = _get_contact_counts(db, [c.id for c in items])

    serialized = [
        serialize_contact(c, *counts_map.get(c.id, (0, 0)))
        for c in items
    ]
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return {
        "items": serialized,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_contact_or_404(db: Session, contact_id: int) -> Contact:
    contact = (
        db.query(Contact)
        .options(selectinload(Contact.business))
        .filter(Contact.id == contact_id)
        .first()
    )
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Contact with ID {contact_id} was not found.",
        )
    return contact


def get_contact_detail(db: Session, contact_id: int) -> Contact:
    contact = (
        db.query(Contact)
        .options(
            selectinload(Contact.business),
            selectinload(Contact.leads).selectinload(Lead.business),
            selectinload(Contact.leads).selectinload(Lead.assigned_user),
            selectinload(Contact.leads).selectinload(Lead.activities),
            selectinload(Contact.activities).selectinload(Activity.business),
            selectinload(Contact.activities).selectinload(Activity.lead),
            selectinload(Contact.activities).selectinload(Activity.assigned_user),
        )
        .filter(Contact.id == contact_id)
        .first()
    )
    if not contact:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Contact with ID {contact_id} was not found.",
        )
    return contact


def _ensure_business_exists(db: Session, business_id: int) -> None:
    exists = db.query(Business.id).filter(Business.id == business_id).first()
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Associated business with ID {business_id} does not exist.",
        )


def create_contact(db: Session, payload: ContactCreate) -> ContactResponse:
    _ensure_business_exists(db, payload.business_id)
    contact = Contact(**payload.model_dump())
    db.add(contact)
    db.commit()
    contact = get_contact_or_404(db, contact.id)
    return serialize_contact(contact, 0, 0)


def update_contact(db: Session, contact_id: int, payload: ContactUpdate) -> ContactResponse:
    contact = get_contact_or_404(db, contact_id)
    update_data = payload.model_dump(exclude_unset=True)

    if "business_id" in update_data and update_data["business_id"] is not None:
        _ensure_business_exists(db, update_data["business_id"])

    for key, value in update_data.items():
        setattr(contact, key, value)

    db.commit()
    contact = get_contact_or_404(db, contact_id)
    counts = _get_contact_counts(db, [contact.id]).get(contact.id, (0, 0))
    return serialize_contact(contact, *counts)


def delete_contact(db: Session, contact_id: int) -> None:
    contact = get_contact_or_404(db, contact_id)
    db.delete(contact)
    db.commit()
