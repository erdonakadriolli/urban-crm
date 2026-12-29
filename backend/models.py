from datetime import date, datetime, timezone
from decimal import Decimal
from typing import List, Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Numeric,
    String,
    Text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        server_default=func.now(),
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utcnow,
        onupdate=utcnow,
        server_default=func.now(),
        nullable=False,
    )


class User(TimestampMixin, Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    full_name: Mapped[str] = mapped_column(String(150), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(String(50), default="employee", nullable=False)
    job_title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    status: Mapped[str] = mapped_column(
        String(30), default="active", index=True, nullable=False
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    approved_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    approved_by_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    must_change_password: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )

    # Relationships
    approved_by: Mapped[Optional["User"]] = relationship(
        remote_side="User.id",
        foreign_keys=[approved_by_id],
    )
    assigned_leads: Mapped[List["Lead"]] = relationship(
        back_populates="assigned_user",
        foreign_keys="Lead.assigned_user_id",
    )
    assigned_activities: Mapped[List["Activity"]] = relationship(
        back_populates="assigned_user",
        foreign_keys="Activity.assigned_user_id",
    )


class Business(TimestampMixin, Base):
    __tablename__ = "businesses"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    registration_number: Mapped[Optional[str]] = mapped_column(
        String(100), unique=True, index=True, nullable=True
    )
    sector: Mapped[str] = mapped_column(String(120), index=True, nullable=False)
    size: Mapped[Optional[str]] = mapped_column(String(50), index=True, nullable=True)
    municipality: Mapped[Optional[str]] = mapped_column(String(120), index=True, nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    website: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        String(50), default="Active", index=True, nullable=False
    )

    # Relationships
    contacts: Mapped[List["Contact"]] = relationship(
        back_populates="business",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    leads: Mapped[List["Lead"]] = relationship(
        back_populates="business",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )
    activities: Mapped[List["Activity"]] = relationship(
        back_populates="business",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("ix_businesses_sector_status", "sector", "status"),
        Index("ix_businesses_municipality_status", "municipality", "status"),
    )


class Contact(TimestampMixin, Base):
    __tablename__ = "contacts"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    first_name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    last_name: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), index=True, nullable=True)
    phone: Mapped[Optional[str]] = mapped_column(String(50), index=True, nullable=True)
    position: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    business_id: Mapped[int] = mapped_column(
        ForeignKey("businesses.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    contact_type: Mapped[str] = mapped_column(String(60), default="Primary", nullable=False)
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Relationships
    business: Mapped["Business"] = relationship(back_populates="contacts")
    leads: Mapped[List["Lead"]] = relationship(
        back_populates="contact",
        passive_deletes=True,
    )
    activities: Mapped[List["Activity"]] = relationship(
        back_populates="contact",
        passive_deletes=True,
    )

    @property
    def full_name(self) -> str:
        return f"{self.first_name} {self.last_name}".strip()


class Lead(TimestampMixin, Base):
    __tablename__ = "leads"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    business_id: Mapped[int] = mapped_column(
        ForeignKey("businesses.id", ondelete="CASCADE"),
        index=True,
        nullable=False,
    )
    contact_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("contacts.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    source: Mapped[str] = mapped_column(
        String(80), default="Website", index=True, nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(50), default="New", index=True, nullable=False
    )
    priority: Mapped[str] = mapped_column(
        String(30), default="Medium", index=True, nullable=False
    )
    estimated_value: Mapped[Optional[Decimal]] = mapped_column(
        Numeric(12, 2), default=Decimal("0.00"), nullable=True
    )
    assigned_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    next_follow_up_date: Mapped[Optional[date]] = mapped_column(
        Date, index=True, nullable=True
    )

    # Relationships
    business: Mapped["Business"] = relationship(back_populates="leads")
    contact: Mapped[Optional["Contact"]] = relationship(back_populates="leads")
    assigned_user: Mapped[Optional["User"]] = relationship(
        back_populates="assigned_leads",
        foreign_keys=[assigned_user_id],
    )
    activities: Mapped[List["Activity"]] = relationship(
        back_populates="lead",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("ix_leads_status_priority", "status", "priority"),
    )


class Activity(TimestampMixin, Base):
    __tablename__ = "activities"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    activity_type: Mapped[str] = mapped_column(String(60), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(200), index=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    business_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("businesses.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    contact_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("contacts.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    lead_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("leads.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    assigned_user_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"),
        index=True,
        nullable=True,
    )
    activity_date: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    due_date: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), index=True, nullable=True
    )
    status: Mapped[str] = mapped_column(
        String(30), default="Pending", index=True, nullable=False
    )

    # Relationships
    business: Mapped[Optional["Business"]] = relationship(back_populates="activities")
    contact: Mapped[Optional["Contact"]] = relationship(back_populates="activities")
    lead: Mapped[Optional["Lead"]] = relationship(back_populates="activities")
    assigned_user: Mapped[Optional["User"]] = relationship(
        back_populates="assigned_activities",
        foreign_keys=[assigned_user_id],
    )

    __table_args__ = (
        Index("ix_activities_status_due_date", "status", "due_date"),
    )
