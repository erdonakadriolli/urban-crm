from sqlalchemy import desc, func
from sqlalchemy.orm import Session, selectinload

from models import Activity, Business, Contact, Lead, User
from schemas import (
    DashboardResponse,
    DashboardStats,
    DistributionItem,
    LEAD_STATUSES,
)
from services.activity_service import serialize_activity
from services.auth_service import is_admin
from services.business_service import _get_business_counts, _serialize_business
from services.lead_service import _get_lead_activity_counts, serialize_lead


def get_dashboard_data(db: Session, current_user: User) -> DashboardResponse:
    admin_view = is_admin(current_user)

    lead_base = db.query(Lead)
    activity_base = db.query(Activity)

    if not admin_view:
        lead_base = lead_base.filter(Lead.assigned_user_id == current_user.id)
        activity_base = activity_base.filter(Activity.assigned_user_id == current_user.id)

        # Scope businesses and contacts to those linked to the employee's assigned leads or activities
        lead_biz_ids = [r[0] for r in lead_base.with_entities(Lead.business_id).distinct().all() if r[0]]
        act_biz_ids = [r[0] for r in activity_base.with_entities(Activity.business_id).distinct().all() if r[0]]
        scoped_biz_ids = list(set(lead_biz_ids) | set(act_biz_ids))

        lead_contact_ids = [r[0] for r in lead_base.with_entities(Lead.contact_id).distinct().all() if r[0]]
        act_contact_ids = [r[0] for r in activity_base.with_entities(Activity.contact_id).distinct().all() if r[0]]
        scoped_contact_ids = list(set(lead_contact_ids) | set(act_contact_ids))

        business_base = db.query(Business).filter(Business.id.in_(scoped_biz_ids)) if scoped_biz_ids else db.query(Business).filter(False)
        contact_base = db.query(Contact).filter(Contact.id.in_(scoped_contact_ids)) if scoped_contact_ids else db.query(Contact).filter(False)
    else:
        business_base = db.query(Business)
        contact_base = db.query(Contact)

    total_businesses = business_base.with_entities(func.count(Business.id)).scalar() or 0
    total_contacts = contact_base.with_entities(func.count(Contact.id)).scalar() or 0
    total_leads = lead_base.with_entities(func.count(Lead.id)).scalar() or 0

    active_leads = (
        lead_base.filter(Lead.status.notin_(["Won", "Lost"]))
        .with_entities(func.count(Lead.id))
        .scalar()
        or 0
    )
    converted_leads = (
        lead_base.filter(Lead.status == "Won")
        .with_entities(func.count(Lead.id))
        .scalar()
        or 0
    )
    pending_activities = (
        activity_base.filter(Activity.status == "Pending")
        .with_entities(func.count(Activity.id))
        .scalar()
        or 0
    )
    total_pipeline_value = float(
        lead_base.filter(Lead.status.notin_(["Lost"]))
        .with_entities(func.coalesce(func.sum(Lead.estimated_value), 0))
        .scalar()
        or 0
    )
    won_value = float(
        lead_base.filter(Lead.status == "Won")
        .with_entities(func.coalesce(func.sum(Lead.estimated_value), 0))
        .scalar()
        or 0
    )

    # Lead status distribution (preserve pipeline order)
    lead_status_rows = (
        lead_base.with_entities(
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
        business_base.with_entities(Business.sector, func.count(Business.id))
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
        business_base.order_by(desc(Business.created_at), desc(Business.id))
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
        lead_base.options(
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
        activity_base.options(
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

    pending_registrations = (
        db.query(func.count(User.id)).filter(User.status == "pending").scalar() or 0
        if admin_view
        else 0
    )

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
            pending_registrations=pending_registrations,
        ),
        lead_status_distribution=lead_status_distribution,
        business_sector_distribution=business_sector_distribution,
        recent_businesses=recent_businesses,
        recent_leads=recent_leads,
        upcoming_activities=upcoming_activities,
    )
