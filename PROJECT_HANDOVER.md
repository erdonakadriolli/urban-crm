# Urban CRM — Project Handover Document

**Prepared for:** UA 
**Project:** Urban CRM — Business & Client Relationship Management System  
**Version:** `1.0.0` (MVP)  
**Date:** December 29, 2026  

---

## 1. Executive Summary

Urban CRM is a full-stack Business & Client Relationship Management (CRM) web application built for consulting and business-services teams. It centralizes the management of registered businesses, contacts, sales opportunities (leads), and daily follow-up activities, backed by a PostgreSQL database and protected by JWT authentication with role-based access control (RBAC) and an administrator-approved registration workflow.

### Companion Handover Documents

| Document | Purpose |
| --- | --- |
| [README.md](./README.md) | Quick-start repository overview |
| [PROJECT_HANDOVER.md](./PROJECT_HANDOVER.md) | Architecture, modules, security model, verification, and handover checklist (this document) |
| [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) | Complete reference for all 41 REST API endpoints, auth/RBAC rules, and frontend communication |
| [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md) | PostgreSQL schema, foreign keys, constraints, live record counts, anonymized samples, and migrations |
| [INSTALLATION_GUIDE.md](./INSTALLATION_GUIDE.md) | Step-by-step setup, environment configuration, migrations, startup, testing, and production notes |

---

## 2. Project Architecture

Urban CRM uses a clean three-tier architecture separating presentation, REST API/business logic, and relational persistence.

```mermaid
flowchart LR
    Browser["Browser (React 19 + Vite SPA)"] -->|"HTTP /api/* (JSON + Bearer JWT)"| API["FastAPI Backend (Port 8000)"]
    API -->|"SQLAlchemy 2.0 ORM (psycopg2)"| DB[("PostgreSQL Database")]
    ViteProxy["Vite Dev Proxy (Port 5173)"] -.->|"Dev only: /api -> 127.0.0.1:8000"| API
    Browser -.->|"Dev only"| ViteProxy
```

### Technology Stack

| Layer | Technologies & Versions (`requirements.txt` / `package.json`) |
| --- | --- |
| **Frontend** | React `19.3.1`, React DOM `19.3.1`, Vite `8.4.5`, React Router DOM `7.18.8`, Axios `1.23.0`, Recharts `3.11.3`, Lucide React `1.96.0`, ESLint `10.17.0` |
| **Backend** | Python `3.14.3` (3.11+ supported), FastAPI `0.135.3`, Uvicorn `0.42.0`, Pydantic `2.12.5`, Pydantic Settings `2.14.0`, `email-validator` `2.3.0`, `python-multipart` `0.0.22` |
| **Database & ORM** | PostgreSQL (`14+` supported; tested on local PostgreSQL `18`), SQLAlchemy `2.0.48`, Alembic `1.20.1`, `psycopg2-binary` `2.9.12` |
| **Auth & Security** | `bcrypt` `4.0.1` (salted password hashing), `python-jose[cryptography]` `3.5.0` (HS256 JWT), `python-dotenv` `1.2.2` |
| **Testing** | `pytest` `9.2.0`, `httpx` `0.28.1` (with FastAPI `TestClient` and isolated in-memory SQLite) |
| **API Docs** | Built-in OpenAPI / Swagger UI (`/docs`) and ReDoc (`/redoc`) |

---

## 3. Repository & Module Structure

### Backend (`backend/`)

The backend follows a **router → service → ORM model** separation of concerns:

| Path | Responsibility |
| --- | --- |
| `main.py` | FastAPI app initialization, CORS middleware, global exception handlers (`RequestValidationError`, `SQLAlchemyError`), production `SECRET_KEY` guard, health routes, and router mounting |
| `config.py` | Pydantic Settings loader reading `backend/.env` (`is_auth_enforced`, `cors_origins_list`) |
| `database.py` | SQLAlchemy engine builder (`pool_pre_ping=True` for PostgreSQL; `PRAGMA foreign_keys=ON` for SQLite tests), `SessionLocal`, `Base`, and `get_db()` dependency |
| `models.py` | ORM models: `User`, `Business`, `Contact`, `Lead`, `Activity`, plus `TimestampMixin` (`created_at`, `updated_at`) |
| `schemas.py` | Pydantic v2 request/response DTOs, domain value tuples/enums, field validators, and `PaginatedResponse[T]` |
| `seed.py` | Idempotent DEMO seed script (3 demo users, 8 demo businesses, 12 demo contacts, 9 demo leads, 8 demo activities) |
| `alembic.ini`, `alembic/` | Alembic migration configuration and versioned migrations (`0001_initial_schema`, `0002_add_user_approval_fields`) |
| `routers/` | Thin HTTP route modules: `auth.py`, `users.py`, `dashboard.py`, `businesses.py`, `contacts.py`, `leads.py`, `activities.py` |
| `services/` | Business logic, filtering/sorting/pagination, cross-entity validation, and RBAC scoping: `auth_service.py`, `dashboard_service.py`, `business_service.py`, `contact_service.py`, `lead_service.py`, `activity_service.py` |
| `tests/test_api.py` | 29 automated tests covering auth, registration approval, profile/password updates, RBAC ownership, and last-admin safeguards |

### Frontend (`frontend/`)

| Path | Responsibility |
| --- | --- |
| `src/main.jsx` | React application entry point |
| `src/App.jsx` | `BrowserRouter`, `ToastProvider`, `AuthProvider`, `ProtectedRoute`, and route definitions |
| `src/services/api.js` | Centralized Axios client (`/api`), `localStorage` token/user storage, Bearer auth interceptor, 401 auto-logout interceptor, `cleanParams`, and domain API wrappers |
| `src/context/AuthContext.jsx` | Bootstraps auth config (`/api/auth/config`), validates stored JWT via `/api/auth/me`, exposes `login`, `logout`, `updateCurrentUser`, `isAdmin`, `authRequired`, `registrationEnabled` |
| `src/context/ToastContext.jsx` | Global toast notification system |
| `src/hooks/useMetaOptions.js` | Fetches dynamic dropdown metadata from `GET /api/meta/options` |
| `src/hooks/useDebounce.js` | Debounces search input queries |
| `src/layouts/MainLayout.jsx` | App shell combining collapsible `Sidebar`, `Navbar`, and `<Outlet />` |
| `src/pages/` | `LoginPage`, `DashboardPage`, `BusinessesPage`, `BusinessDetailPage`, `ContactsPage`, `ContactDetailPage`, `LeadsPage`, `LeadDetailPage`, `ActivitiesPage`, `SettingsPage` |
| `src/components/` | `DataTable`, `Modal`, `ConfirmationDialog`, `DashboardCard`, `FilterDropdown`, `FormInput`, `Navbar`, `SearchBar`, `Sidebar`, `StatusBadge` |
| `src/components/forms/` | `BusinessFormModal`, `ContactFormModal`, `LeadFormModal`, `ActivityFormModal` |
| `src/utils/formatters.js` | Shared display formatting helpers |

### Frontend Routes

| Route | Access | Component |
| --- | --- | --- |
| `/login` | Public | `LoginPage` (`initialMode="login"`) |
| `/register`, `/signup` | Public | `LoginPage` (`initialMode="register"`) |
| `/`, `/dashboard` | Protected | `DashboardPage` |
| `/businesses` | Protected | `BusinessesPage` |
| `/businesses/:id` | Protected | `BusinessDetailPage` |
| `/contacts` | Protected | `ContactsPage` |
| `/contacts/:id` | Protected | `ContactDetailPage` |
| `/leads` | Protected | `LeadsPage` |
| `/leads/:id` | Protected | `LeadDetailPage` |
| `/activities` | Protected | `ActivitiesPage` |
| `/settings` | Protected | `SettingsPage` |
| `*` | Redirect | Navigates to `/` |

---

## 4. Main CRM Functionalities

1. **Dashboard Overview**
   - Live KPIs: total businesses, total contacts, total leads, active leads, converted (`Won`) leads, pending activities, total pipeline value (excluding `Lost`), won value, and pending user registrations (admin only).
   - Interactive Recharts visualizations for **Lead Status Distribution** and **Business Sector Distribution**.
   - Recent businesses, recent leads, and upcoming pending activities.
   - Automatically scoped to the logged-in user's assigned records for non-admin accounts.

2. **Businesses Registry**
   - Full CRUD (delete restricted to `admin`).
   - Search by name, registration number, email, or municipality.
   - Multi-filter by municipality, sector, size (`Micro`, `Small`, `Medium`, `Large`, `Enterprise`), and status (`Active`, `Prospect`, `Inactive`, `Archived`).
   - Sortable columns, pagination, unique registration number validation (`409 Conflict`).
   - Detail profile displaying linked contacts, leads, and activities (leads/activities filtered to owned records for non-admins).

3. **Contacts Directory**
   - Full CRUD (delete restricted to `admin`), always linked to a parent business (`business_id`).
   - Search across first name, last name, combined full name, email, phone, and position.
   - Filter by business and contact type (`Primary`, `Decision Maker`, `Billing`, `Technical`, `General`).
   - Detail profile with linked leads and activities.

4. **Leads & Opportunity Pipeline**
   - Full CRUD (delete and reassignment restricted to `admin`).
   - Tracks 7 pipeline stages: `New`, `Contacted`, `Qualified`, `Proposal Sent`, `Negotiation`, `Won`, `Lost`.
   - Tracks source (`Website`, `Referral`, `Cold Outreach`, `Event`, `Partner`, `Social Media`, `Other`), priority (`Low`, `Medium`, `High`, `Urgent`), `estimated_value`, `assigned_user_id`, and `next_follow_up_date`.
   - Enforces referential consistency: when `contact_id` is supplied, it must belong to `business_id`.
   - Non-admin users can only view, create for themselves, and update their own assigned leads (other users' leads return `404`).

5. **Activities & Follow-up Tracker**
   - Full CRUD (scoped to owned records for non-admins).
   - Types: `Phone Call`, `Email`, `Meeting`, `Follow-up`, `General Note`.
   - Statuses: `Pending`, `Completed`.
   - Optional linking to `business_id`, `contact_id`, and/or `lead_id` with automatic `business_id` inference and mismatch protection.
   - Supports `upcoming_only=true` filtering and null-last sorting on `due_date`.

6. **Authentication, Registration Approval & User Administration**
   - JWT Bearer authentication (`HS256`, configurable expiry via `ACCESS_TOKEN_EXPIRE_MINUTES`, default 480 minutes / 8 hours).
   - Passwords hashed with salted `bcrypt`.
   - Public self-registration creates `role="employee"`, `status="pending"`, `is_active=False` accounts with no token issued until an admin approves.
   - Account statuses: `pending`, `active`, `rejected`, `suspended`. Token decoding verifies both `is_active == True` and `status == "active"`, so suspending an account immediately invalidates existing tokens.
   - Admin-created accounts start `active` with `must_change_password=True` by default.
   - Safeguards prevent admins from deleting/suspending themselves or demoting/deactivating/deleting the last active administrator.
   - Self-service profile update (`full_name`, `job_title`) and password change endpoints.

---

## 5. Security & Role-Based Access Control Summary

- **Authentication enforcement:** `AUTH_REQUIRED=true` by default; `Settings.is_auth_enforced` forces authentication on whenever `APP_ENV=production`.
- **Production secret guard:** `main.py` refuses to start in `production` if `SECRET_KEY` starts with `dev-only` or `CHANGE_ME`.
- **Privilege escalation protection:** `RegisterRequest` does not accept `role`, `status`, `is_active`, or approval fields; `PUT /api/auth/me` only allows updating `full_name` and `job_title`.
- **Role behavior:** Note that the schema allows roles `admin`, `manager`, and `employee`, while backend authorization checks (`is_admin` / `require_admin`) grant full administrative privileges strictly to `admin`. Both `manager` and `employee` receive non-admin scoped access.
- **No secrets in repo:** `backend/.env`, `frontend/.env`, and `*.local` are gitignored. Never include `.env` files in the client handover archive.

---

## 6. Verification Status (December 29, 2026)

| Check | Result | Notes |
| --- | --- | --- |
| Backend `pytest -v` | **29 passed, 0 failed** | 1 upstream deprecation warning (`anyio` pytest plugin using `_pytest.python.CallSpec2` on `pytest 9.2.0`). Runs against isolated in-memory SQLite. |
| Alembic Migration Status | **At head** | `0002_add_user_approval_fields (head)` on PostgreSQL. |
| Database Schema & Counts | **Verified** | 6 tables present: `users` (4), `businesses` (9), `contacts` (13), `leads` (9), `activities` (8), `alembic_version` (1). |
| Frontend `npm run lint` | **Passed** | `eslint .` completed with 0 errors and 0 warnings. |
| Frontend `npm run build` | **Passed** | Built in `2.85s` (`dist/index.html` `0.71 kB`, CSS `18.70 kB`, JS `862.15 kB` / gzip `249.66 kB`). Note: Vite emits a chunk-size warning (> 500 kB). |

---

## 7. Known Limitations & Recommendations Before Production

1. **Automated test coverage:** `backend/tests/test_api.py` thoroughly tests authentication, approval workflow, profile/password updates, RBAC, and last-admin safeguards, but does not include dedicated automated tests covering every CRUD filter/sort/pagination permutation across businesses, contacts, leads, and activities on PostgreSQL.
2. **Environment variable completeness:** `backend/.env` is missing an explicit `ALLOW_PUBLIC_REGISTRATION` entry (it falls back safely to the default `true` in `config.py`). Add it explicitly in production environments to make the policy clear.
3. **`manager` role permissions:** `USER_ROLES` includes `"manager"`, but backend permission helpers currently distinguish only `admin` vs non-admin (`is_admin()`). If managers need elevated read/assignment access, add explicit role checks in `services/`.
4. **Refresh tokens / revocation list:** Access tokens are stateless JWTs (8h default). Suspending/deactivating a user immediately blocks API access because `_decode_user_from_token` queries the database on every request. Consider adding refresh tokens or shorter expiry for higher-security production deployments.
5. **Production deployment artifacts:** The repository does not include a `Dockerfile`, `docker-compose.yml`, CI/CD pipeline, or reverse-proxy config (e.g., Nginx). In production, serve `frontend/dist/` behind Nginx or a static host and proxy `/api/*` to Uvicorn/Gunicorn with HTTPS.
6. **Demo data cleanup:** The current local PostgreSQL database contains 8 demo businesses (`DEMO-REG-1001` through `DEMO-REG-1008`) alongside 1 additional business record and 4 active user accounts. Before going live with client production data, start from a fresh database (`alembic upgrade head` without `seed.py`) or sanitize demo records.
7. **Frontend `README.md`:** `frontend/README.md` is still the default Vite template readme; all project instructions live in the root `README.md` and the handover markdown files.
8. **`must_change_password` flag:** Stored in the database and returned by `/api/auth/me` and `/api/auth/login`, and cleared on password change. Ensure the client team reviews whether they want a strict server-side gate or UI prompt for first-login password resets.

---

## 8. Handover Checklist (What to Deliver)

### Include in the handover package
- `backend/` source code (excluding `.env`, `.venv/`, `__pycache__/`, `.pytest_cache/`)
- `frontend/` source code (excluding `node_modules/`, `dist/`, `.env`)
- `.gitignore`
- `README.md`
- `PROJECT_HANDOVER.md`
- `API_DOCUMENTATION.md`
- `DATABASE_DOCUMENTATION.md`
- `INSTALLATION_GUIDE.md`

### Exclude from the handover package
- `backend/.env` and any `.env` files containing real credentials or `SECRET_KEY`
- `node_modules/`, `frontend/dist/`, `.venv/`, `venv/`, `__pycache__/`, `.pytest_cache/`, `.git/`
- Raw PostgreSQL dumps containing personal emails, phone numbers, or hashed passwords (unless transferred separately through a secure encrypted channel)
