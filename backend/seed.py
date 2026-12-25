"""
DEMO SEED DATA SCRIPT for Urban CRM.

Creates realistic sample users, businesses, contacts, leads, and activities
strictly for local MVP demonstration purposes. Idempotent: safe to run multiple times.

Usage:
    python seed.py
"""
import os
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from database import Base, SessionLocal, engine
from models import Activity, Business, Contact, Lead, User
from services.auth_service import hash_password


def _now() -> datetime:
    return datetime.now(timezone.utc)


def seed_database(create_tables: bool = False) -> None:
    if create_tables:
        Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        existing_businesses = db.query(Business).count()
        if existing_businesses > 0:
            print(f"Database already contains {existing_businesses} businesses. Skipping demo seed.")
            return

        default_pw = os.getenv("SEED_ADMIN_PASSWORD", "DemoPass123!")

        # 1. Demo Users (passwords are always bcrypt-hashed)
        users_data = [
            ("Elena Markovic", "elena.markovic@urbancrm.com", "admin", "Managing Consultant"),
            ("Daniel Petrov", "daniel.petrov@urbancrm.com", "manager", "Senior Business Advisor"),
            ("Sara Jovanovic", "sara.jovanovic@urbancrm.com", "employee", "Client Relations Specialist"),
        ]
        users = []
        for full_name, email, role, job_title in users_data:
            user = db.query(User).filter(User.email == email).first()
            if not user:
                user = User(
                    full_name=full_name,
                    email=email,
                    hashed_password=hash_password(default_pw),
                    role=role,
                    job_title=job_title,
                    is_active=True,
                )
                db.add(user)
                db.flush()
            users.append(user)

        # 2. Demo Businesses
        businesses_spec = [
            {
                "name": "Nordic Grid Solutions",
                "registration_number": "DEMO-REG-1001",
                "sector": "Energy & Environment",
                "size": "Medium",
                "municipality": "Center",
                "address": "14 Liberty Blvd, Suite 400",
                "email": "info@nordicgrid.example.com",
                "phone": "+1 555-0101",
                "website": "https://nordicgrid.demo",
                "description": "[Demo] Commercial solar and smart-grid advisory client expanding into municipal buildings.",
                "status": "Active",
            },
            {
                "name": "Harborline Logistics",
                "registration_number": "DEMO-REG-1002",
                "sector": "Logistics & Transport",
                "size": "Large",
                "municipality": "Harborview",
                "address": "88 Pier Avenue",
                "email": "operations@harborline.example.com",
                "phone": "+1 555-0102",
                "website": "https://harborline.demo",
                "description": "[Demo] Regional freight and cold-chain warehousing operator seeking digital process upgrades.",
                "status": "Active",
            },
            {
                "name": "BrightLeaf Organics",
                "registration_number": "DEMO-REG-1003",
                "sector": "Agriculture & Food",
                "size": "Small",
                "municipality": "Metro Valley",
                "address": "22 Orchard Road",
                "email": "hello@brightleaf.example.com",
                "phone": "+1 555-0103",
                "website": "https://brightleaf.demo",
                "description": "[Demo] Organic food processor exploring export compliance and packaging modernization.",
                "status": "Prospect",
            },
            {
                "name": "Apex Urban Architects",
                "registration_number": "DEMO-REG-1004",
                "sector": "Construction",
                "size": "Medium",
                "municipality": "Old Town",
                "address": "5 Cathedral Square",
                "email": "studio@apexurban.example.com",
                "phone": "+1 555-0104",
                "website": "https://apexurban.demo",
                "description": "[Demo] Architecture and mixed-use development firm looking for public-private partnership advisory.",
                "status": "Active",
            },
            {
                "name": "Vertex Cloud Labs",
                "registration_number": "DEMO-REG-1005",
                "sector": "Technology",
                "size": "Small",
                "municipality": "Center",
                "address": "101 Innovation Park, Floor 3",
                "email": "team@vertexcloud.example.com",
                "phone": "+1 555-0105",
                "website": "https://vertexcloud.demo",
                "description": "[Demo] B2B SaaS engineering startup preparing ISO certification and enterprise sales readiness.",
                "status": "Active",
            },
            {
                "name": "Vanguard Retail Group",
                "registration_number": "DEMO-REG-1006",
                "sector": "Retail & Trade",
                "size": "Enterprise",
                "municipality": "East District",
                "address": "310 Commerce Parkway",
                "email": "corporate@vanguardretail.example.com",
                "phone": "+1 555-0106",
                "website": "https://vanguardretail.demo",
                "description": "[Demo] Multi-location retail chain evaluating customer analytics and supply chain resilience.",
                "status": "Prospect",
            },
            {
                "name": "ClearPath Medical Clinic",
                "registration_number": "DEMO-REG-1007",
                "sector": "Healthcare",
                "size": "Medium",
                "municipality": "North District",
                "address": "42 Wellness Drive",
                "email": "admin@clearpathclinic.example.com",
                "phone": "+1 555-0107",
                "website": "https://clearpathclinic.demo",
                "description": "[Demo] Private outpatient medical center optimizing patient scheduling and compliance workflows.",
                "status": "Active",
            },
            {
                "name": "Craftstone Manufacturing",
                "registration_number": "DEMO-REG-1008",
                "sector": "Manufacturing",
                "size": "Large",
                "municipality": "West District",
                "address": "7 Industrial Zone B",
                "email": "contact@craftstone.example.com",
                "phone": "+1 555-0108",
                "website": "https://craftstone.demo",
                "description": "[Demo] Precision metal and composite parts supplier evaluating lean manufacturing audits.",
                "status": "Inactive",
            },
        ]

        businesses = []
        now = _now()
        for idx, spec in enumerate(businesses_spec):
            b = Business(
                **spec,
                created_at=now - timedelta(days=45 - idx * 5),
                updated_at=now - timedelta(days=max(1, 20 - idx * 2)),
            )
            db.add(b)
            db.flush()
            businesses.append(b)

        # 3. Demo Contacts (multiple contacts per business)
        contacts_spec = [
            (0, "Martin", "Keller", "m.keller@nordicgrid.example.com", "+1 555-1011", "CEO", "Decision Maker", "Prefers morning briefings."),
            (0, "Lina", "Hanson", "l.hanson@nordicgrid.example.com", "+1 555-1012", "Operations Manager", "Primary", "Main contact for site assessments."),
            (1, "Victor", "Novak", "v.novak@harborline.example.com", "+1 555-1021", "VP Operations", "Decision Maker", "Focused on warehouse automation KPIs."),
            (1, "Claire", "Bennett", "c.bennett@harborline.example.com", "+1 555-1022", "Finance Controller", "Billing", "Handles quarterly retainers."),
            (2, "Maya", "Todorovic", "maya@brightleaf.example.com", "+1 555-1031", "Founder", "Decision Maker", "Interested in EU export certification."),
            (3, "Lukas", "Meyer", "l.meyer@apexurban.example.com", "+1 555-1041", "Senior Partner", "Decision Maker", "Key contact for zoning tenders."),
            (3, "Nora", "Dimitri", "n.dimitri@apexurban.example.com", "+1 555-1042", "Project Coordinator", "Primary", "Coordinates documentation packets."),
            (4, "David", "Kim", "d.kim@vertexcloud.example.com", "+1 555-1051", "CTO", "Technical", "Leading security & ISO readiness."),
            (4, "Hannah", "Brooks", "h.brooks@vertexcloud.example.com", "+1 555-1052", "COO", "Decision Maker", "Budget owner for advisory projects."),
            (5, "Oliver", "Grant", "o.grant@vanguardretail.example.com", "+1 555-1061", "Head of Strategy", "Decision Maker", "Met at Regional Retail Summit."),
            (6, "Dr. Ana", "Stojanovic", "a.stojanovic@clearpathclinic.example.com", "+1 555-1071", "Medical Director", "Decision Maker", "Looking to reduce patient wait times."),
            (7, "Robert", "Hayes", "r.hayes@craftstone.example.com", "+1 555-1081", "Plant Manager", "Primary", "Re-engage in Q1 after plant maintenance."),
        ]

        contacts = []
        for idx, (b_idx, fn, ln, email, phone, pos, ctype, notes) in enumerate(contacts_spec):
            c = Contact(
                business_id=businesses[b_idx].id,
                first_name=fn,
                last_name=ln,
                email=email,
                phone=phone,
                position=pos,
                contact_type=ctype,
                notes=f"[Demo] {notes}",
                created_at=now - timedelta(days=40 - idx * 3),
                updated_at=now - timedelta(days=max(1, 15 - idx)),
            )
            db.add(c)
            db.flush()
            contacts.append(c)

        # 4. Demo Leads (covering all 7 statuses)
        today = date.today()
        leads_spec = [
            ("Municipal Solar Feasibility Study", 0, 0, "Referral", "Proposal Sent", "High", Decimal("45000.00"), 0, today + timedelta(days=3), "Full technical & financial feasibility assessment for 6 public buildings."),
            ("Fleet Telemetry Modernization", 1, 2, "Website", "Negotiation", "Urgent", Decimal("68500.00"), 1, today + timedelta(days=1), "Consulting engagement for cold-chain routing and reporting."),
            ("Export Compliance Roadmap", 2, 4, "Event", "Qualified", "Medium", Decimal("18500.00"), 2, today + timedelta(days=5), "Gap analysis for organic certification and customs documentation."),
            ("Downtown Mixed-Use Advisory", 3, 5, "Partner", "Won", "High", Decimal("92000.00"), 0, None, "Signed 12-month strategic permitting and stakeholder advisory contract."),
            ("ISO 27001 Readiness Sprint", 4, 7, "Cold Outreach", "Contacted", "Medium", Decimal("24000.00"), 1, today + timedelta(days=4), "Security policy design and pre-audit readiness workshops."),
            ("Omnichannel Retail Transformation", 5, 9, "Event", "New", "High", Decimal("120000.00"), 0, today + timedelta(days=2), "Multi-store inventory and loyalty program strategy assessment."),
            ("Outpatient Workflow Optimization", 6, 10, "Referral", "Won", "Medium", Decimal("31000.00"), 2, None, "Completed discovery and moved into delivery phase."),
            ("Lean Plant Efficiency Audit", 7, 11, "Cold Outreach", "Lost", "Low", Decimal("27500.00"), 1, None, "Deferred indefinitely due to internal restructuring."),
            ("Green Energy Transition Plan", 0, 1, "Partner", "Qualified", "Medium", Decimal("38000.00"), 2, today + timedelta(days=7), "Phase 2 decarbonization roadmap following pilot review."),
        ]

        leads = []
        for idx, (title, b_idx, c_idx, source, status_val, priority, value, u_idx, follow_up, desc) in enumerate(leads_spec):
            l = Lead(
                title=title,
                business_id=businesses[b_idx].id,
                contact_id=contacts[c_idx].id,
                source=source,
                status=status_val,
                priority=priority,
                estimated_value=value,
                assigned_user_id=users[u_idx].id,
                next_follow_up_date=follow_up,
                description=f"[Demo] {desc}",
                created_at=now - timedelta(days=30 - idx * 3),
                updated_at=now - timedelta(days=max(0, 10 - idx)),
            )
            db.add(l)
            db.flush()
            leads.append(l)

        # 5. Demo Activities (pending upcoming + completed history)
        activities_spec = [
            ("Meeting", "Review solar proposal pricing", "Walk through milestone billing and timeline with Martin.", 0, 0, 0, 0, now, now + timedelta(days=2), "Pending"),
            ("Phone Call", "Final contract redline call", "Confirm SLA clauses for telemetry rollout.", 1, 2, 1, 1, now, now + timedelta(days=1), "Pending"),
            ("Email", "Send ISO 27001 readiness checklist", "Share pre-audit questionnaire and timeline template.", 4, 7, 4, 1, now - timedelta(hours=6), now + timedelta(days=3), "Pending"),
            ("Follow-up", "Schedule retail discovery workshop", "Follow up with Oliver after Summit introduction.", 5, 9, 5, 0, now, now + timedelta(days=2), "Pending"),
            ("Phone Call", "Confirm export certification documents", "Verify product SKU list before consultant review.", 2, 4, 2, 2, now, now + timedelta(days=4), "Pending"),
            ("Meeting", "Kickoff steering committee", "Initial alignment meeting with Apex Urban partners.", 3, 5, 3, 0, now - timedelta(days=7), now - timedelta(days=7), "Completed"),
            ("General Note", "Clinic workflow observation notes", "Captured peak check-in bottlenecks across reception desks.", 6, 10, 6, 2, now - timedelta(days=10), None, "Completed"),
            ("Email", "Sent follow-up summary deck", "Delivered executive summary and next-step options.", 0, 1, 8, 2, now - timedelta(days=3), now - timedelta(days=2), "Completed"),
        ]

        for act_type, title, desc, b_idx, c_idx, l_idx, u_idx, act_date, due_date, act_status in activities_spec:
            a = Activity(
                activity_type=act_type,
                title=title,
                description=f"[Demo] {desc}",
                business_id=businesses[b_idx].id,
                contact_id=contacts[c_idx].id,
                lead_id=leads[l_idx].id,
                assigned_user_id=users[u_idx].id,
                activity_date=act_date,
                due_date=due_date,
                status=act_status,
            )
            db.add(a)

        db.commit()
        print("Demo seed data inserted successfully:")
        print(f"  Users:      {len(users)} (demo login password from SEED_ADMIN_PASSWORD or default)")
        print(f"  Businesses: {len(businesses)}")
        print(f"  Contacts:   {len(contacts)}")
        print(f"  Leads:      {len(leads)}")
        print(f"  Activities: {len(activities_spec)}")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database(create_tables=False)
