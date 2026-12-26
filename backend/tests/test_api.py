import os
import sys
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Ensure tests run strictly against isolated in-memory DB with auth ENFORCED
os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["AUTH_REQUIRED"] = "true"
os.environ["ALLOW_PUBLIC_REGISTRATION"] = "true"

from config import settings  # noqa: E402
from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from models import User  # noqa: E402
from services.auth_service import create_access_token, hash_password  # noqa: E402

# Force auth settings regardless of .env contents
settings.AUTH_REQUIRED = True
settings.ALLOW_PUBLIC_REGISTRATION = True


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


@pytest.fixture()
def admin_user(test_db):
    user = User(
        full_name="Test Admin",
        email="admin@example.com",
        hashed_password=hash_password("AdminStrongPass123!"),
        role="admin",
        job_title="Administrator",
        is_active=True,
    )
    test_db.add(user)
    test_db.commit()
    test_db.refresh(user)
    return user


@pytest.fixture()
def admin_headers(admin_user):
    token = create_access_token(user_id=admin_user.id, role=admin_user.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def employee_user(test_db):
    user = User(
        full_name="Test Employee",
        email="employee@example.com",
        hashed_password=hash_password("EmployeePass123!"),
        role="employee",
        job_title="Consultant",
        is_active=True,
    )
    test_db.add(user)
    test_db.commit()
    test_db.refresh(user)
    return user


@pytest.fixture()
def employee_headers(employee_user):
    token = create_access_token(user_id=employee_user.id, role=employee_user.role)
    return {"Authorization": f"Bearer {token}"}


def test_public_root_and_auth_config(client):
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["name"] == "Urban CRM API"

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["auth_required"] is True
    assert cfg.json()["registration_enabled"] is True


@pytest.mark.parametrize(
    "method,url,payload",
    [
        ("GET", "/api/dashboard", None),
        ("GET", "/api/meta/options", None),
        ("GET", "/api/businesses", None),
        ("POST", "/api/businesses", {"name": "Hack Co", "sector": "Tech"}),
        ("PUT", "/api/businesses/1", {"name": "Hack"}),
        ("DELETE", "/api/businesses/1", None),
        ("GET", "/api/contacts", None),
        ("POST", "/api/contacts", {"first_name": "A", "last_name": "B", "business_id": 1}),
        ("GET", "/api/leads", None),
        ("POST", "/api/leads", {"title": "Hack Lead", "business_id": 1}),
        ("GET", "/api/activities", None),
        ("POST", "/api/activities", {"activity_type": "Email", "title": "Hack Act"}),
        ("GET", "/api/users", None),
        ("GET", "/api/users/admin/list", None),
        ("POST", "/api/users", {"full_name": "Evil", "email": "evil@example.com", "password": "Password123!"}),
        ("GET", "/api/auth/me", None),
    ],
)
def test_unauthenticated_requests_rejected(client, method, url, payload):
    kwargs = {"json": payload} if payload is not None else {}
    res = client.request(method, url, **kwargs)
    assert res.status_code == 401, f"{method} {url} returned {res.status_code} instead of 401"


def test_invalid_malformed_and_expired_tokens_rejected(client, admin_user):
    for bad_header in [
        {"Authorization": "Bearer not-a-valid-jwt"},
        {"Authorization": "Bearer aaa.bbb.ccc"},
        {"Authorization": "Basic dXNlcjpwYXNz"},
        {"Authorization": ""},
    ]:
        res = client.get("/api/dashboard", headers=bad_header)
        assert res.status_code == 401

    expired_token = create_access_token(
        user_id=admin_user.id,
        role=admin_user.role,
        expires_delta=timedelta(seconds=-10),
    )
    res = client.get("/api/dashboard", headers={"Authorization": f"Bearer {expired_token}"})
    assert res.status_code == 401


def test_auth_registration_prevents_role_escalation_and_duplicates(client, test_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "Test Advisor",
            "email": "advisor@example.com",
            "password": "StrongPassword123!",
            "job_title": "Analyst",
            "role": "admin",  # Attempted privilege escalation must be ignored
        },
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["role"] == "employee"
    assert "hashed_password" not in data

    # Password is bcrypt-hashed in database
    db_user = test_db.query(User).filter(User.id == data["id"]).first()
    assert db_user.hashed_password != "StrongPassword123!"
    assert db_user.hashed_password.startswith("$2")

    # Duplicate email rejected (case-insensitive)
    dup = client.post(
        "/api/auth/register",
        json={
            "full_name": "Duplicate User",
            "email": "ADVISOR@example.com",
            "password": "StrongPassword123!",
        },
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/api/auth/login",
        json={"email": "advisor@example.com", "password": "wrong"},
    )
    assert bad_login.status_code == 401

    # Valid login issues JWT and /me returns user
    ok_login = client.post(
        "/api/auth/login",
        json={"email": "advisor@example.com", "password": "StrongPassword123!"},
    )
    assert ok_login.status_code == 200
    token = ok_login.json()["access_token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "advisor@example.com"
    assert me.json()["role"] == "employee"


def test_rbac_blocks_standard_user_from_admin_endpoints(client, admin_user, employee_headers, admin_headers):
    # Employee cannot list full admin users or create/edit/delete users
    assert client.get("/api/users/admin/list", headers=employee_headers).status_code == 403
    assert client.get(f"/api/users/{admin_user.id}", headers=employee_headers).status_code == 403
    assert client.post(
        "/api/users",
        json={"full_name": "X", "email": "x@example.com", "password": "Password123!", "role": "admin"},
        headers=employee_headers,
    ).status_code == 403
    assert client.put(
        f"/api/users/{admin_user.id}",
        json={"role": "employee"},
        headers=employee_headers,
    ).status_code == 403
    assert client.delete(f"/api/users/{admin_user.id}", headers=employee_headers).status_code == 403

    # Admin CAN access admin user list
    res = client.get("/api/users/admin/list", headers=admin_headers)
    assert res.status_code == 200
    assert len(res.json()) >= 1

    # Admin cannot delete themselves or demote the last active admin
    assert client.delete(f"/api/users/{admin_user.id}", headers=admin_headers).status_code == 400
    assert client.put(
        f"/api/users/{admin_user.id}",
        json={"role": "employee"},
        headers=admin_headers,
    ).status_code == 400


def test_production_mode_always_enforces_auth():
    orig_env = settings.APP_ENV
    orig_req = settings.AUTH_REQUIRED
    try:
        settings.APP_ENV = "production"
        settings.AUTH_REQUIRED = False
        assert settings.is_auth_enforced is True
    finally:
        settings.APP_ENV = orig_env
        settings.AUTH_REQUIRED = orig_req


def test_full_crm_crud_relationships_search_and_dashboard(client, employee_headers):
    # Meta options accessible when authenticated
    meta = client.get("/api/meta/options", headers=employee_headers)
    assert meta.status_code == 200
    assert "New" in meta.json()["lead_statuses"]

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
        headers=employee_headers,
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
        headers=employee_headers,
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
        headers=employee_headers,
    )
    assert b2.status_code == 201
    b2_id = b2.json()["id"]

    # Filter businesses
    filtered = client.get(
        "/api/businesses",
        params={"sector": "Consulting", "municipality": "Center"},
        headers=employee_headers,
    )
    assert filtered.status_code == 200
    assert filtered.json()["total"] == 1
    assert filtered.json()["items"][0]["name"] == "Alpha Consulting"

    # Update business
    upd = client.put(f"/api/businesses/{b1_id}", json={"size": "Large"}, headers=employee_headers)
    assert upd.status_code == 200
    assert upd.json()["size"] == "Large"

    # Invalid ID returns 404
    assert client.get("/api/businesses/999999", headers=employee_headers).status_code == 404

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
        headers=employee_headers,
    )
    assert c1.status_code == 201
    c1_id = c1.json()["id"]

    # Full name search works
    c_search = client.get("/api/contacts", params={"search": "Elena Rossi"}, headers=employee_headers)
    assert c_search.status_code == 200
    assert c_search.json()["total"] == 1

    # Invalid email rejected
    bad_contact = client.post(
        "/api/contacts",
        json={"first_name": "Bad", "last_name": "Email", "email": "not-an-email", "business_id": b1_id},
        headers=employee_headers,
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
        headers=employee_headers,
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
        headers=employee_headers,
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
        headers=employee_headers,
    )
    assert l2.status_code == 201

    # Lead search by business name
    l_search = client.get("/api/leads", params={"search": "Alpha"}, headers=employee_headers)
    assert l_search.status_code == 200
    assert l_search.json()["total"] == 1

    # Negative estimated value rejected
    neg_lead = client.post(
        "/api/leads",
        json={"title": "Neg", "business_id": b1_id, "estimated_value": -50},
        headers=employee_headers,
    )
    assert neg_lead.status_code == 422

    # 4. Activities (reject mismatched business/contact/lead)
    bad_act = client.post(
        "/api/activities",
        json={
            "activity_type": "Meeting",
            "title": "Mismatched",
            "business_id": b2_id,
            "lead_id": l1_id,  # belongs to b1!
            "status": "Pending",
        },
        headers=employee_headers,
    )
    assert bad_act.status_code == 400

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
        headers=employee_headers,
    )
    assert a1.status_code == 201
    a1_id = a1.json()["id"]
    assert a1.json()["business_id"] == b1_id

    a_done = client.put(f"/api/activities/{a1_id}", json={"status": "Completed"}, headers=employee_headers)
    assert a_done.status_code == 200
    assert a_done.json()["status"] == "Completed"

    # 5. Dashboard reflects real DB stats
    dash = client.get("/api/dashboard", headers=employee_headers)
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
    detail = client.get(f"/api/businesses/{b1_id}", headers=employee_headers)
    assert detail.status_code == 200
    assert len(detail.json()["contacts"]) == 1
    assert len(detail.json()["leads"]) == 1
    assert len(detail.json()["activities"]) == 1

    # 7. Deleting business cascades contacts & leads, sets activity business_id to null
    del_res = client.delete(f"/api/businesses/{b1_id}", headers=employee_headers)
    assert del_res.status_code == 204
    assert client.get(f"/api/businesses/{b1_id}", headers=employee_headers).status_code == 404
    assert client.get(f"/api/contacts/{c1_id}", headers=employee_headers).status_code == 404
    assert client.get(f"/api/leads/{l1_id}", headers=employee_headers).status_code == 404
    act_after = client.get(f"/api/activities/{a1_id}", headers=employee_headers)
    assert act_after.status_code == 200
    assert act_after.json()["business_id"] is None
