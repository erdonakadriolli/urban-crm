from datetime import datetime, timezone
from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import UserCreate, UserResponse, UserSummary, UserUpdate
from services.auth_service import hash_password, require_admin

router = APIRouter(
    prefix="/api/users",
    tags=["Users"],
    dependencies=[Depends(require_admin)],
)


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _count_active_admins(db: Session) -> int:
    return (
        db.query(User)
        .filter(User.role == "admin", User.is_active.is_(True), User.status == "active")
        .count()
    )


def _get_user_or_404(db: Session, user_id: int) -> User:
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )
    return user


@router.get("", response_model=List[UserSummary])
def list_users(
    active_only: bool = False,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin-only user summary list for lead/activity assignment."""
    query = db.query(User)
    if active_only:
        query = query.filter(User.is_active.is_(True), User.status == "active")
    return query.order_by(User.full_name.asc()).all()


@router.get("/admin/list", response_model=List[UserResponse])
def list_users_admin(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin-only full user listing including status and approval timestamps."""
    return db.query(User).order_by(User.created_at.desc(), User.id.desc()).all()


@router.get("/pending", response_model=List[UserResponse])
def list_pending_users(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin-only list of pending self-registration requests."""
    return (
        db.query(User)
        .filter(User.status == "pending")
        .order_by(User.created_at.asc(), User.id.asc())
        .all()
    )


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    return _get_user_or_404(db, user_id)


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    existing = db.query(User).filter(User.email.ilike(payload.email.strip())).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )
    account_status = "active" if payload.is_active else "suspended"
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower().strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        job_title=payload.job_title,
        status=account_status,
        is_active=payload.is_active,
        approved_at=_utcnow() if payload.is_active else None,
        approved_by_id=current_admin.id if payload.is_active else None,
        must_change_password=payload.must_change_password,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/approve", response_model=UserResponse)
def approve_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    if user.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending accounts can be approved (current status: {user.status}).",
        )
    user.status = "active"
    user.is_active = True
    user.role = "employee"
    user.approved_at = _utcnow()
    user.approved_by_id = current_admin.id
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/reject", response_model=UserResponse)
def reject_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    if user.status != "pending":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Only pending accounts can be rejected (current status: {user.status}).",
        )
    user.status = "rejected"
    user.is_active = False
    user.approved_at = _utcnow()
    user.approved_by_id = current_admin.id
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/suspend", response_model=UserResponse)
def suspend_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    if current_admin.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot suspend your own active account.",
        )
    if user.role == "admin" and user.status == "active" and _count_active_admins(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot suspend the last active administrator.",
        )
    user.status = "suspended"
    user.is_active = False
    db.commit()
    db.refresh(user)
    return user


@router.post("/{user_id}/activate", response_model=UserResponse)
def activate_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    user.status = "active"
    user.is_active = True
    if not user.approved_at:
        user.approved_at = _utcnow()
        user.approved_by_id = current_admin.id
    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    user = _get_user_or_404(db, user_id)
    update_data = payload.model_dump(exclude_unset=True)

    # Synchronize status and is_active
    if "status" in update_data and update_data["status"] is not None:
        update_data["is_active"] = update_data["status"] == "active"
    elif "is_active" in update_data and update_data["is_active"] is not None:
        update_data["status"] = "active" if update_data["is_active"] else "suspended"

    # Prevent demoting or deactivating/suspending the last active admin
    losing_admin = (
        user.role == "admin"
        and user.is_active
        and user.status == "active"
        and (
            ("role" in update_data and update_data["role"] != "admin")
            or ("is_active" in update_data and update_data["is_active"] is False)
            or ("status" in update_data and update_data["status"] != "active")
        )
    )
    if losing_admin and _count_active_admins(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot demote or deactivate the last active administrator.",
        )

    if update_data.get("status") == "active" and not user.approved_at:
        user.approved_at = _utcnow()
        user.approved_by_id = current_admin.id

    if "password" in update_data and update_data["password"]:
        user.hashed_password = hash_password(update_data.pop("password"))
    for key, value in update_data.items():
        if key != "password":
            setattr(user, key, value)
    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    current_admin: User = Depends(require_admin),
):
    if current_admin.id == user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own active account.",
        )
    user = _get_user_or_404(db, user_id)
    if user.role == "admin" and user.is_active and _count_active_admins(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete the last active administrator.",
        )
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
