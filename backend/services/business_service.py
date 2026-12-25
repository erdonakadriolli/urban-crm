import math
from typing import Optional

from fastapi import HTTPException, status
from sqlalchemy import asc, desc, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead
from schemas import BusinessCreate, BusinessResponse, BusinessUpdate


def _serialize_business(business: Business, contacts_count: int = 0, leads_count: int = 0, activities_count: int = 0) -> BusinessResponse:
    return BusinessResponse(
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
        contacts_count=contacts_count,
        leads_count=leads_count,
        activities_count=activities_count,
        created_at=business.created_at,
        updated_at=business.updated_at,
    )


def _get_business_counts(db: Session, business_ids: list[int]) -> dict[int, tuple[int, int, int]]:
    if not business_ids:
        return {}
    contacts_map = dict(
        db.query(Contact.business_id, func.count(Contact.id))
        .filter(Contact.business_id.in_(business_ids))
        .group_by(Contact.business_id)
        .all()
    )
    leads_map = dict(
        db.query(Lead.business_id, func.count(Lead.id))
        .filter(Lead.business_id.in_(business_ids))
        .group_by(Lead.business_id)
        .all()
    )
    activities_map = dict(
        db.query(Activity.business_id, func.count(Activity.id))
        .filter(Activity.business_id.in_(business_ids))
        .group_by(Activity.business_id)
        .all()
    )
    return {
        bid: (contacts_map.get(bid, 0), leads_map.get(bid, 0), activities_map.get(bid, 0))
        for bid in business_ids
    }


SORT_COLUMNS = {
    "name": Business.name,
    "sector": Business.sector,
    "size": Business.size,
    "municipality": Business.municipality,
    "status": Business.status,
    "created_at": Business.created_at,
    "updated_at": Business.updated_at,
}


def list_businesses(
    db: Session,
    search: Optional[str] = None,
    municipality: Optional[str] = None,
    sector: Optional[str] = None,
    size: Optional[str] = None,
    status_filter: Optional[str] = None,
    sort_by: str = "created_at",
    sort_order: str = "desc",
    page: int = 1,
    page_size: int = 20,
) -> dict:
    query = db.query(Business)

    if search and search.strip():
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Business.name.ilike(pattern),
                Business.registration_number.ilike(pattern),
                Business.email.ilike(pattern),
                Business.municipality.ilike(pattern),
            )
        )
    if municipality and municipality.strip():
        query = query.filter(Business.municipality == municipality.strip())
    if sector and sector.strip():
        query = query.filter(Business.sector == sector.strip())
    if size and size.strip():
        query = query.filter(Business.size == size.strip())
    if status_filter and status_filter.strip():
        query = query.filter(Business.status == status_filter.strip())

    total = query.count()

    sort_col = SORT_COLUMNS.get(sort_by, Business.created_at)
    order_fn = asc if sort_order.lower() == "asc" else desc
    query = query.order_by(order_fn(sort_col), desc(Business.id))

    items = query.offset((page - 1) * page_size).limit(page_size).all()
    counts_map = _get_business_counts(db, [b.id for b in items])

    serialized = [
        _serialize_business(b, *counts_map.get(b.id, (0, 0, 0)))
        for b in items
    ]
    total_pages = max(1, math.ceil(total / page_size)) if total > 0 else 1

    return {
        "items": serialized,
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": total_pages,
    }


def get_business_or_404(db: Session, business_id: int) -> Business:
    business = db.query(Business).filter(Business.id == business_id).first()
    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Business with ID {business_id} was not found.",
        )
    return business


def get_business_detail(db: Session, business_id: int) -> Business:
    business = (
        db.query(Business)
        .options(
            selectinload(Business.contacts).selectinload(Contact.leads),
            selectinload(Business.contacts).selectinload(Contact.activities),
            selectinload(Business.leads).selectinload(Lead.contact),
            selectinload(Business.leads).selectinload(Lead.assigned_user),
            selectinload(Business.leads).selectinload(Lead.activities),
            selectinload(Business.activities).selectinload(Activity.contact),
            selectinload(Business.activities).selectinload(Activity.lead),
            selectinload(Business.activities).selectinload(Activity.assigned_user),
        )
        .filter(Business.id == business_id)
        .first()
    )
    if not business:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Business with ID {business_id} was not found.",
        )
    return business


def create_business(db: Session, payload: BusinessCreate) -> BusinessResponse:
    if payload.registration_number:
        existing = (
            db.query(Business)
            .filter(Business.registration_number == payload.registration_number)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A business with registration number '{payload.registration_number}' already exists.",
            )

    business = Business(**payload.model_dump())
    db.add(business)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A business with this registration number already exists.",
        )
    db.refresh(business)
    return _serialize_business(business, 0, 0, 0)


def update_business(db: Session, business_id: int, payload: BusinessUpdate) -> BusinessResponse:
    business = get_business_or_404(db, business_id)
    update_data = payload.model_dump(exclude_unset=True)

    new_reg = update_data.get("registration_number")
    if new_reg and new_reg != business.registration_number:
        existing = (
            db.query(Business)
            .filter(Business.registration_number == new_reg, Business.id != business_id)
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Another business already uses registration number '{new_reg}'.",
            )

    for key, value in update_data.items():
        setattr(business, key, value)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Update failed due to a duplicate unique field.",
        )
    db.refresh(business)
    counts = _get_business_counts(db, [business.id]).get(business.id, (0, 0, 0))
    return _serialize_business(business, *counts)


def delete_business(db: Session, business_id: int) -> None:
    business = get_business_or_404(db, business_id)
    db.delete(business)
    db.commit()
