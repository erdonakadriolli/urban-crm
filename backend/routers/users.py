from typing import List

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from database import get_db
from models import User
from schemas import UserCreate, UserResponse, UserSummary, UserUpdate
from services.auth_service import (
    get_current_user_required,
    hash_password,
    require_admin,
)

router = APIRouter(
    prefix="/api/users",
    tags=["Users"],
)


@router.get("", response_model=List[UserSummary])
def list_users(
    active_only: bool = False,
    db: Session = Depends(get_db),
    _current_user: User = Depends(get_current_user_required),
):
    """Return team directory for lead/activity assignment (authenticated users)."""
    query = db.query(User)
    if active_only:
        query = query.filter(User.is_active.is_(True))
    return query.order_by(User.full_name.asc()).all()


@router.get("/admin/list", response_model=List[UserResponse])
def list_users_admin(
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    """Admin-only full user listing including status and timestamps."""
    return db.query(User).order_by(User.full_name.asc()).all()


@router.get("/{user_id}", response_model=UserResponse)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )
    return user


@router.post("", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def create_user(
    payload: UserCreate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    existing = db.query(User).filter(User.email.ilike(payload.email.strip())).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A user with this email already exists.",
        )
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower().strip(),
        hashed_password=hash_password(payload.password),
        role=payload.role,
        job_title=payload.job_title,
        is_active=payload.is_active,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


@router.put("/{user_id}", response_model=UserResponse)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: Session = Depends(get_db),
    _admin: User = Depends(require_admin),
):
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )
    update_data = payload.model_dump(exclude_unset=True)

    # Prevent demoting or deactivating the last active admin
    losing_admin = (
        user.role == "admin"
        and user.is_active
        and (
            ("role" in update_data and update_data["role"] != "admin")
            or ("is_active" in update_data and update_data["is_active"] is False)
        )
    )
    if losing_admin:
        active_admins = (
            db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        )
        if active_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot demote or deactivate the last active administrator.",
            )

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
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )
    if user.role == "admin" and user.is_active:
        active_admins = (
            db.query(User).filter(User.role == "admin", User.is_active.is_(True)).count()
        )
        if active_admins <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last active administrator.",
            )
    db.delete(user)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
