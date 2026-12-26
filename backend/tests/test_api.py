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

os.environ["DATABASE_URL"] = "sqlite:///:memory:"
os.environ["AUTH_REQUIRED"] = "true"
os.environ["ALLOW_PUBLIC_REGISTRATION"] = "true"

from config import settings  # noqa: E402
from database import Base, get_db  # noqa: E402
from main import app  # noqa: E402
from models import User  # noqa: E402
from services.auth_service import create_access_token, hash_password  # noqa: E402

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


def _make_user(db, full_name, email, role, password="StrongPassword123!"):
    user = User(
        full_name=full_name,
        email=email,
        hashed_password=hash_password(password),
        role=role,
        job_title="Staff",
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def _headers(user):
    token = create_access_token(user_id=user.id, role=user.role)
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def admin_user(test_db):
    return _make_user(test_db, "Admin One", "admin@example.com", "admin")


@pytest.fixture()
def employee_a(test_db):
    return _make_user(test_db, "Employee A", "empa@example.com", "employee")


@pytest.fixture()
def employee_b(test_db):
    return _make_user(test_db, "Employee B", "empb@example.com", "employee")


def test_public_endpoints(client):
    res = client.get("/")
    assert res.status_code == 200
    assert res.json()["name"] == "Urban CRM API"

    cfg = client.get("/api/auth/config")
    assert cfg.status_code == 200
    assert cfg.json()["auth_required"] is True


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
        ("DELETE", "/api/contacts/1", None),
        ("GET", "/api/leads", None),
        ("POST", "/api/leads", {"title": "Hack Lead", "business_id": 1}),
        ("DELETE", "/api/leads/1", None),
        ("GET", "/api/activities", None),
        ("POST", "/api/activities", {"activity_type": "Email", "title": "Hack Act"}),
        ("DELETE", "/api/activities/1", None),
        ("GET", "/api/users", None),
        ("GET", "/api/users/admin/list", None),
        ("POST", "/api/users", {"full_name": "Evil", "email": "evil@example.com", "password": "Password123!"}),
        ("GET", "/api/auth/me", None),
        ("PUT", "/api/auth/me", {"full_name": "Evil"}),
        ("POST", "/api/auth/change-password", {"current_password": "a", "new_password": "StrongPassword123!"}),
    ],
)
def test_unauthenticated_requests_return_401(client, method, url, payload):
    kwargs = {"json": payload} if payload is not None else {}
    res = client.request(method, url, **kwargs)
    assert res.status_code == 401, f"{method} {url} returned {res.status_code}"


def test_invalid_and_expired_tokens_return_401(client, admin_user):
    assert client.get("/api/dashboard", headers={"Authorization": "Bearer bad.token"}).status_code == 401
    expired = create_access_token(
        user_id=admin_user.id,
        role=admin_user.role,
        expires_delta=timedelta(seconds=-5),
    )
    assert client.get("/api/dashboard", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_public_registration_ignores_role_and_is_active(client, test_db):
    reg = client.post(
        "/api/auth/register",
        json={
            "full_name": "New Hire",
            "email": "newhire@example.com",
            "password": "StrongPassword123!",
            "role": "admin",
            "is_active": False,
        },
    )
    assert reg.status_code == 201
    body = reg.json()
    assert body["role"] == "employee"
    assert body["is_active"] is True
    assert "hashed_password" not in body

    db_user = test_db.query(User).filter(User.id == body["id"]).first()
    assert db_user.hashed_password.startswith("$2")

    dup = client.post(
        "/api/auth/register",
        json={"full_name": "Dup", "email": "NEWHIRE@example.com", "password": "StrongPassword123!"},
    )
    assert dup.status_code == 409


def test_profile_update_and_password_change(client, employee_a):
    h = _headers(employee_a)

    # Attempt to escalate role via /api/auth/me must be ignored
    res = client.put(
        "/api/auth/me",
        json={"full_name": "Employee Alpha", "job_title": "Advisor", "role": "admin", "is_active": False},
        headers=h,
    )
    assert res.status_code == 200
    assert res.json()["full_name"] == "Employee Alpha"
    assert res.json()["job_title"] == "Advisor"
    assert res.json()["role"] == "employee"
    assert res.json()["is_active"] is True

    # Wrong current password rejected
    bad_pw = client.post(
        "/api/auth/change-password",
        json={"current_password": "WrongPassword!", "new_password": "NewStrongPassword123!"},
        headers=h,
    )
    assert bad_pw.status_code == 400

    # Valid password change succeeds
    ok_pw = client.post(
        "/api/auth/change-password",
        json={"current_password": "StrongPassword123!", "new_password": "NewStrongPassword123!"},
        headers=h,
    )
    assert ok_pw.status_code == 200

    # Old password fails, new password works
    assert client.post("/api/auth/login", json={"email": employee_a.email, "password": "StrongPassword123!"}).status_code == 401
    assert client.post("/api/auth/login", json={"email": employee_a.email, "password": "NewStrongPassword123!"}).status_code == 200


def test_employee_cannot_access_user_management(client, admin_user, employee_a):
    h = _headers(employee_a)
    assert client.get("/api/users", headers=h).status_code == 403
    assert client.get("/api/users/admin/list", headers=h).status_code == 403
    assert client.get(f"/api/users/{admin_user.id}", headers=h).status_code == 403
    assert client.post("/api/users", json={"full_name": "X", "email": "x@example.com", "password": "Password123!", "role": "admin"}, headers=h).status_code == 403
    assert client.put(f"/api/users/{employee_a.id}", json={"role": "admin"}, headers=h).status_code == 403
    assert client.delete(f"/api/users/{admin_user.id}", headers=h).status_code == 403


def test_admin_user_management_and_last_admin_protection(client, admin_user):
    h = _headers(admin_user)

    # Admin can create, deactivate (blocking login), reactivate, and change role
    created = client.post(
        "/api/users",
        json={
            "full_name": "Managed User",
            "email": "managed@example.com",
            "password": "ManagedPassword123!",
            "role": "employee",
        },
        headers=h,
    )
    assert created.status_code == 201
    uid = created.json()["id"]

    # Deactivate -> login rejected
    deact = client.put(f"/api/users/{uid}", json={"is_active": False}, headers=h)
    assert deact.status_code == 200
    assert deact.json()["is_active"] is False
    assert client.post("/api/auth/login", json={"email": "managed@example.com", "password": "ManagedPassword123!"}).status_code == 401

    # Reactivate and promote -> works
    react = client.put(f"/api/users/{uid}", json={"is_active": True, "role": "employee"}, headers=h)
    assert react.status_code == 200
    assert client.post("/api/auth/login", json={"email": "managed@example.com", "password": "ManagedPassword123!"}).status_code == 200

    # Last active admin cannot be deleted, demoted, or deactivated
    assert client.delete(f"/api/users/{admin_user.id}", headers=h).status_code == 400
    assert client.put(f"/api/users/{admin_user.id}", json={"role": "employee"}, headers=h).status_code == 400
    assert client.put(f"/api/users/{admin_user.id}", json={"is_active": False}, headers=h).status_code == 400

    # Admin can delete non-admin user
    assert client.delete(f"/api/users/{uid}", headers=h).status_code == 204


def test_rbac_ownership_dashboard_and_delete_restrictions(client, admin_user, employee_a, employee_b):
    ha = _headers(employee_a)
    hb = _headers(employee_b)
    h_admin = _headers(admin_user)

    # Employee A creates Business 1 and Contact 1 (permitted)
    b1 = client.post("/api/businesses", json={"name": "Biz A", "sector": "Technology"}, headers=ha)
    assert b1.status_code == 201
    b1_id = b1.json()["id"]

    b2 = client.post("/api/businesses", json={"name": "Biz B", "sector": "Consulting"}, headers=hb)
    assert b2.status_code == 201
    b2_id = b2.json()["id"]

    c1 = client.post("/api/contacts", json={"first_name": "Alice", "last_name": "One", "business_id": b1_id}, headers=ha)
    assert c1.status_code == 201
    c1_id = c1.json()["id"]

    # Employees CANNOT delete businesses or contacts (403)
    assert client.delete(f"/api/businesses/{b1_id}", headers=ha).status_code == 403
    assert client.delete(f"/api/contacts/{c1_id}", headers=ha).status_code == 403

    # Employee A creates lead -> auto-assigned to A
    lead_a = client.post(
        "/api/leads",
        json={"title": "Lead A", "business_id": b1_id, "contact_id": c1_id, "estimated_value": 10000},
        headers=ha,
    )
    assert lead_a.status_code == 201
    assert lead_a.json()["assigned_user_id"] == employee_a.id
    lead_a_id = lead_a.json()["id"]

    # Employee A CANNOT assign lead to Employee B on create or update (403)
    assert client.post(
        "/api/leads",
        json={"title": "Sneaky Lead", "business_id": b1_id, "assigned_user_id": employee_b.id},
        headers=ha,
    ).status_code == 403
    assert client.put(
        f"/api/leads/{lead_a_id}",
        json={"assigned_user_id": employee_b.id},
        headers=ha,
    ).status_code == 403

    # Employee A CANNOT delete even their own lead (403)
    assert client.delete(f"/api/leads/{lead_a_id}", headers=ha).status_code == 403

    # Admin creates and assigns Lead B to Employee B
    lead_b = client.post(
        "/api/leads",
        json={"title": "Lead B", "business_id": b2_id, "assigned_user_id": employee_b.id, "estimated_value": 25000, "status": "Won"},
        headers=h_admin,
    )
    assert lead_b.status_code == 201
    lead_b_id = lead_b.json()["id"]

    # Employee A CANNOT see, update, or view Lead B (404)
    assert client.get(f"/api/leads/{lead_b_id}", headers=ha).status_code == 404
    assert client.put(f"/api/leads/{lead_b_id}", json={"status": "Lost"}, headers=ha).status_code == 404
    leads_for_a = client.get("/api/leads", headers=ha).json()
    assert leads_for_a["total"] == 1
    assert leads_for_a["items"][0]["id"] == lead_a_id

    # Admin sees ALL leads
    leads_for_admin = client.get("/api/leads", headers=h_admin).json()
    assert leads_for_admin["total"] == 2

    # Employee A creates Activity A -> auto-assigned to A
    act_a = client.post(
        "/api/activities",
        json={"activity_type": "Phone Call", "title": "Call A", "lead_id": lead_a_id, "status": "Pending"},
        headers=ha,
    )
    assert act_a.status_code == 201
    assert act_a.json()["assigned_user_id"] == employee_a.id
    act_a_id = act_a.json()["id"]

    # Employee A cannot link activity to Employee B's lead (404) or assign to B (403)
    assert client.post(
        "/api/activities",
        json={"activity_type": "Email", "title": "Bad Link", "lead_id": lead_b_id},
        headers=ha,
    ).status_code == 404
    assert client.post(
        "/api/activities",
        json={"activity_type": "Email", "title": "Bad Owner", "assigned_user_id": employee_b.id},
        headers=ha,
    ).status_code == 403

    # Employee B creates Activity B
    act_b = client.post(
        "/api/activities",
        json={"activity_type": "Meeting", "title": "Meeting B", "lead_id": lead_b_id, "status": "Pending"},
        headers=hb,
    )
    assert act_b.status_code == 201
    act_b_id = act_b.json()["id"]

    # Employee A CANNOT view, update, or delete Activity B (404)
    assert client.get(f"/api/activities/{act_b_id}", headers=ha).status_code == 404
    assert client.put(f"/api/activities/{act_b_id}", json={"status": "Completed"}, headers=ha).status_code == 404
    assert client.delete(f"/api/activities/{act_b_id}", headers=ha).status_code == 404
    assert client.get("/api/activities", headers=ha).json()["total"] == 1

    # Business detail scopes nested leads/activities for employees
    biz2_detail_a = client.get(f"/api/businesses/{b2_id}", headers=ha).json()
    assert len(biz2_detail_a["leads"]) == 0
    assert len(biz2_detail_a["activities"]) == 0

    biz2_detail_admin = client.get(f"/api/businesses/{b2_id}", headers=h_admin).json()
    assert len(biz2_detail_admin["leads"]) == 1
    assert len(biz2_detail_admin["activities"]) == 1

    # Dashboard filtering by role
    dash_a = client.get("/api/dashboard", headers=ha).json()["stats"]
    assert dash_a["total_leads"] == 1
    assert dash_a["converted_leads"] == 0
    assert dash_a["pending_activities"] == 1
    assert dash_a["total_pipeline_value"] == 10000.0
    assert dash_a["total_businesses"] == 1

    dash_b = client.get("/api/dashboard", headers=hb).json()["stats"]
    assert dash_b["total_leads"] == 1
    assert dash_b["converted_leads"] == 1
    assert dash_b["won_value"] == 25000.0

    dash_admin = client.get("/api/dashboard", headers=h_admin).json()["stats"]
    assert dash_admin["total_leads"] == 2
    assert dash_admin["total_businesses"] == 2
    assert dash_admin["pending_activities"] == 2
    assert dash_admin["total_pipeline_value"] == 35000.0

    # Employee A CAN delete their OWN activity
    assert client.delete(f"/api/activities/{act_a_id}", headers=ha).status_code == 204

    # Admin CAN delete business (cascades contact & lead)
    assert client.delete(f"/api/leads/{lead_b_id}", headers=h_admin).status_code == 204
    assert client.delete(f"/api/businesses/{b1_id}", headers=h_admin).status_code == 204
    assert client.delete(f"/api/businesses/{b2_id}", headers=h_admin).status_code == 204
