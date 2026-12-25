import os
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Ensure test env doesn't depend on local Postgres credentials
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["AUTH_REQUIRED"] = "false"

from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from models import User  # noqa: E402
from services.auth_service import hash_password  # noqa: E402


@pytest.fixture()
def test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    @event.listens_for(engine, "connect")
    def _set_sqlite_pragma(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture()
def client(test_db):
    def override_get_db():
        try:
            yield test_db
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def test_root_and_meta_options(client):
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["name"] == "Urban CRM API"

    meta = client.get("/api/meta/options")
    assert meta.status_code == 200
    data = meta.json()
    assert "New" in data["lead_statuses"]
    assert "Won" in data["lead_statuses"]
    assert "Phone Call" in data["activity_types"]


def test_auth_flow_and_password_hashing(client, test_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Advisor",
            "email": "advisor@example.com",
            "password": "StrongPassword123!",
            "job_title": "Analyst",
        },
    )
    assert reg.status_code == 201
    user_id = reg.json()["id"]
    assert "hashed_password" not in reg.json()

    db_user = test_db.query(User).filter(User.id == user_id).first()
    assert db_user.hashed_password != "StrongPassword123!"
    assert db_user.hashed_password.startswith("$2")

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "advisor@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Correct login issues JWT
    ok_login = client.post(
        "/api/auth/login",
        json={"email": "advisor@example.com", "password": "StrongPassword123!"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["access_token"]

    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "advisor@example.com"


def test_full_crm_crud_relationships_search_and_dashboard(client):
    # 1. Create businesses
    b1 = client.post(
        "/api/businesses",
        json={
            "name": "Alpha Consulting",
            "registration_number": "REG-001",
            "sector": "Consulting",
            "size": "Medium",
            "municipality": "Center",
            "email": "hello@alpha.example.com",
            "status": "Active",
        },
    )
    assert b1.status_code == 201
    b1_id = b1.json()["id"]

    # Duplicate reg number rejected with 409
    dup = client.post(
        "/api/businesses",
        json={
            "name": "Alpha Duplicate",
            "registration_number": "REG-001",
            "sector": "Consulting",
        },
    )
    assert dup.status_code == 409

    b2 = client.post(
        "/api/businesses",
        json={
            "name": "Beta Logistics",
            "sector": "Logistics & Transport",
            "size": "Large",
            "municipality": "Harborview",
            "status": "Prospect",
        },
    )
    assert b2.status_code == 201
    b2_id = b2.json()["id"]

    # Filter businesses
    filtered = client.get("/api/businesses", params={"sector": "Consulting", "municipality": "Center"})
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["name"] == "Alpha Consulting"

    # Update business
    upd = client.put(f"/api/businesses/{b1_id}", json={"size": "Large"})
    assert upd.status_code == 200
    assert upd.json()["size"] == "Large"

    # 2. Create contacts
    c1 = client.post(
        "/api/contacts",
        json={
            "first_name": "Elena",
            "last_name": "Rossi",
            "email": "elena@alpha.example.com",
            "phone": "+1 555-9000",
            "position": "Director",
            "business_id": b1_id,
            "contact_type": "Decision Maker",
        },
    )
    assert c1.status_code == 201
    c1_id = c1.json()["id"]

    # Full name search works
    c_search = client.get("/api/contacts", params={"search": "Elena Rossi"})
    assert c_search.status_code == 200
    assert c_search.json()["total"] == 1

    # Invalid email rejected
    bad_contact = client.post(
        "/api/contacts",
        json={"first_name": "Bad", "last_name": "Email", "email": "not-an-email", "business_id": b1_id},
    )
    assert bad_contact.status_code == 422

    # 3. Create leads (and reject mismatched contact/business)
    bad_lead = client.post(
        "/api/leads",
        json={
            "title": "Mismatched Lead",
            "business_id": b2_id,
            "contact_id": c1_id,  # belongs to b1!
            "source": "Referral",
            "status": "New",
            "priority": "High",
            "estimated_value": 10000,
        },
    )
    assert bad_lead.status_code == 400

    l1 = client.post(
        "/api/leads",
        json={
            "title": "Growth Strategy Engagement",
            "business_id": b1_id,
            "contact_id": c1_id,
            "source": "Referral",
            "status": "Proposal Sent",
            "priority": "High",
            "estimated_value": 50000,
        },
    )
    assert l1.status_code == 201
    l1_id = l1.json()["id"]

    l2 = client.post(
        "/api/leads",
        json={
            "title": "Warehouse Optimization",
            "business_id": b2_id,
            "source": "Website",
            "status": "Won",
            "priority": "Medium",
            "estimated_value": 30000,
        },
    )
    assert l2.status_code == 201

    # Lead search by business name
    l_search = client.get("/api/leads", params={"search": "Alpha"})
    assert l_search.status_code == 200
    assert l_search.json()["total"] == 1

    # Negative estimated value rejected
    neg_lead = client.post(
        "/api/leads",
        json={"title": "Neg", "business_id": b1_id, "estimated_value": -50},
    )
    assert neg_lead.status_code == 422

    # 4. Create activities
    a1 = client.post(
        "/api/activities",
        json={
            "activity_type": "Meeting",
            "title": "Proposal walkthrough",
            "lead_id": l1_id,
            "contact_id": c1_id,
            "due_date": "2026-12-30T10:00:00Z",
            "status": "Pending",
        },
    )
    assert a1.status_code == 201
    a1_id = a1.json()["id"]
    # Auto-resolved business_id from lead
    assert a1.json()["business_id"] == b1_id

    # Mark activity completed
    a_done = client.put(f"/api/activities/{a1_id}", json={"status": "Completed"})
    assert a_done.status_code == 200
    assert a_done.json()["status"] == "Completed"

    # 5. Dashboard reflects real DB stats
    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    stats = dash.json()["stats"]
    assert stats["total_businesses"] == 2
    assert stats["total_contacts"] == 1
    assert stats["total_leads"] == 2
    assert stats["active_leads"] == 1
    assert stats["converted_leads"] == 1
    assert stats["pending_activities"] == 0
    assert stats["total_pipeline_value"] == 80000.0
    assert stats["won_value"] == 30000.0

    # 6. Business detail returns nested related records
    detail = client.get(f"/api/businesses/{b1_id}")
    assert detail.status_code == 200
    assert len(detail.json()["contacts"]) == 1
    assert len(detail.json()["leads"]) == 1
    assert len(detail.json()["activities"]) == 1

    # 7. Deleting business cascades contacts & leads, sets activity business_id to null
    del_res = client.delete(f"/api/businesses/{b1_id}")
    assert del_res.status_code == 204
    assert client.get(f"/api/businesses/{b1_id}").status_code == 404
    assert client.get(f"/api/contacts/{c1_id}").status_code == 404
    assert client.get(f"/api/leads/{l1_id}").status_code == 404
    act_after = client.get(f"/api/activities/{a1_id}")
    assert act_after.status_code == 200
    assert act_after.json()["business_id"] is None
