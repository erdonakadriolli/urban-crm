from typing import Optional

from fastapi import APIRouter, Depends, Query, Response, status
from sqlalchemy.orm import Session

from database import get_db
from schemas import (
    ActivityCreate,
    ActivityResponse,
    ActivityUpdate,
    PaginatedResponse,
)
from services.activity_service import (
    create_activity,
    delete_activity,
    get_activity_or_404,
    list_activities,
    serialize_activity,
    update_activity,
)
from services.auth_service import get_current_user_optional

router = APIRouter(
    prefix="/api/activities",
    tags=["Activities"],
    dependencies=[Depends(get_current_user_optional)],
)


@router.get("", response_model=PaginatedResponse[ActivityResponse])
def get_activities(
    search: Optional[str] = Query(default=None, description="Search by activity title or description"),
    activity_type: Optional[str] = Query(default=None),
    status: Optional[str] = Query(default=None),
    business_id: Optional[int] = Query(default=None),
    contact_id: Optional[int] = Query(default=None),
    lead_id: Optional[int] = Query(default=None),
    upcoming_only: bool = Query(default=False),
    sort_by: str = Query(default="due_date"),
    sort_order: str = Query(default="asc", pattern="^(asc|desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=200),
    db: Session = Depends(get_db),
):
    return list_activities(
        db=db,
        search=search,
        activity_type=activity_type,
        status_filter=status,
        business_id=business_id,
        contact_id=contact_id,
        lead_id=lead_id,
        upcoming_only=upcoming_only,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        page_size=page_size,
    )


@router.get("/{activity_id}", response_model=ActivityResponse)
def get_activity(activity_id: int, db: Session = Depends(get_db)):
    activity = get_activity_or_404(db, activity_id)
    return serialize_activity(activity)


@router.post("", response_model=ActivityResponse, status_code=status.HTTP_201_CREATED)
def add_activity(payload: ActivityCreate, db: Session = Depends(get_db)):
    return create_activity(db, payload)


@router.put("/{activity_id}", response_model=ActivityResponse)
def edit_activity(activity_id: int, payload: ActivityUpdate, db: Session = Depends(get_db)):
    return update_activity(db, activity_id, payload)


@router.delete("/{activity_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_activity(activity_id: int, db: Session = Depends(get_db)):
    delete_activity(db, activity_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
