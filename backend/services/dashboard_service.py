from sqlalchemy import desc, func
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead
from schemas import (
    DashboardResponse,
    DashboardStats,
    DistributionItem,
    LEAD_STATUSES,
)
from services.activity_service import serialize_activity
from services.business_service import _get_business_counts, _serialize_business
from services.lead_service import _get_lead_activity_counts, serialize_lead


def get_dashboard_data(db: Session) -> DashboardResponse:
    total_businesses = db.query(func.count(Business.id)).scalar() or 0
    total_contacts = db.query(func.count(Contact.id)).scalar() or 0
    total_leads = db.query(func.count(Lead.id)).scalar() or 0

    active_leads = (
        db.query(func.count(Lead.id))
        .filter(Lead.status.notin_(["Won", "Lost"]))
        .scalar()
        or 0
    )
    converted_leads = (
        db.query(func.count(Lead.id))
        .filter(Lead.status == "Won")
        .scalar()
        or 0
    )
    pending_activities = (
        db.query(func.count(Activity.id))
        .filter(Activity.status == "Pending")
        .scalar()
        or 0
    )
    total_pipeline_value = float(
        db.query(func.coalesce(func.sum(Lead.estimated_value), 0))
        .filter(Lead.status.notin_(["Lost"]))
        .scalar()
        or 0
    )
    won_value = float(
        db.query(func.coalesce(func.sum(Lead.estimated_value), 0))
        .filter(Lead.status == "Won")
        .scalar()
        or 0
    )

    # Lead status distribution (preserve pipeline order)
    lead_status_rows = (
        db.query(
            Lead.status,
            func.count(Lead.id),
            func.coalesce(func.sum(Lead.estimated_value), 0),
        )
        .group_by(Lead.status)
        .all()
    )
    status_map = {row[0]: (int(row[1]), float(row[2])) for row in lead_status_rows}
    lead_status_distribution = [
        DistributionItem(
            label=st,
            count=status_map.get(st, (0, 0.0))[0],
            value=status_map.get(st, (0, 0.0))[1],
        )
        for st in LEAD_STATUSES
    ]

    # Business sector distribution
    sector_rows = (
        db.query(Business.sector, func.count(Business.id))
        .group_by(Business.sector)
        .order_by(desc(func.count(Business.id)))
        .all()
    )
    business_sector_distribution = [
        DistributionItem(label=row[0], count=int(row[1]))
        for row in sector_rows
    ]

    # Recent businesses
    recent_biz_rows = (
        db.query(Business)
        .order_by(desc(Business.created_at), desc(Business.id))
        .limit(5)
        .all()
    )
    biz_counts = _get_business_counts(db, [b.id for b in recent_biz_rows])
    recent_businesses = [
        _serialize_business(b, *biz_counts.get(b.id, (0, 0, 0)))
        for b in recent_biz_rows
    ]

    # Recent leads
    recent_lead_rows = (
        db.query(Lead)
        .options(
            selectinload(Lead.business),
            selectinload(Lead.contact),
            selectinload(Lead.assigned_user),
        )
        .order_by(desc(Lead.created_at), desc(Lead.id))
        .limit(5)
        .all()
    )
    lead_counts = _get_lead_activity_counts(db, [l.id for l in recent_lead_rows])
    recent_leads = [
        serialize_lead(l, lead_counts.get(l.id, 0))
        for l in recent_lead_rows
    ]

    # Upcoming pending activities
    upcoming_rows = (
        db.query(Activity)
        .options(
            selectinload(Activity.business),
            selectinload(Activity.contact),
            selectinload(Activity.lead),
            selectinload(Activity.assigned_user),
        )
        .filter(Activity.status == "Pending")
        .order_by(Activity.due_date.is_(None), Activity.due_date.asc(), desc(Activity.id))
        .limit(6)
        .all()
    )
    upcoming_activities = [serialize_activity(a) for a in upcoming_rows]

    return DashboardResponse(
        stats=DashboardStats(
            total_businesses=total_businesses,
            total_contacts=total_contacts,
            total_leads=total_leads,
            active_leads=active_leads,
            converted_leads=converted_leads,
            pending_activities=pending_activities,
            total_pipeline_value=total_pipeline_value,
            won_value=won_value,
        ),
        lead_status_distribution=lead_status_distribution,
        business_sector_distribution=business_sector_distribution,
        recent_businesses=recent_businesses,
        recent_leads=recent_leads,
        upcoming_activities=upcoming_activities,
    )
