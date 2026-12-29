# Urban CRM — Business & Client Relationship Management System

Urban CRM is a modular, full-stack CRM MVP designed for consulting and business services companies to manage registered businesses, contacts, leads, and daily follow-up activities from a single workspace.

> **Client Handover Documentation:**
> - [PROJECT_HANDOVER.md](./PROJECT_HANDOVER.md) — Architecture, modules, security model, verification results, and handover checklist
> - [API_DOCUMENTATION.md](./API_DOCUMENTATION.md) — Complete documentation for all 41 REST endpoints and frontend API communication
> - [DATABASE_DOCUMENTATION.md](./DATABASE_DOCUMENTATION.md) — Schema, relationships, constraints, record counts, anonymized samples, and migrations
> - [INSTALLATION_GUIDE.md](./INSTALLATION_GUIDE.md) — Step-by-step installation, environment setup, migrations, startup, and deployment guide

---

## 1. Project Overview

Urban CRM delivers the core operational workflows of a business relationship platform:

- **Dashboard**: Live KPI metrics, lead pipeline distribution chart, business sector chart, recent businesses, recently created leads, and upcoming activities — all fetched from the backend database.
- **Businesses**: Full CRUD registry with search, multi-filter (municipality, sector, size, status), sortable columns, pagination, and detailed business profiles showing linked contacts, leads, and activities.
- **Contacts**: Full CRUD directory linked to businesses, search by name/email/phone, business and contact-type filters, and contact profile views.
- **Leads**: Full opportunity tracking across 7 stages (`New`, `Contacted`, `Qualified`, `Proposal Sent`, `Negotiation`, `Won`, `Lost`), priority badges, inline stage transitions, source/priority/status/business filters, and lead detail pages.
- **Activities**: Communication and follow-up tracker (`Phone Call`, `Email`, `Meeting`, `Follow-up`, `General Note`), linkable to businesses, contacts, and leads, with upcoming filter and one-click completion.
- **Settings, Authentication & Approval Workflow**: Live backend/database health indicator, mandatory-by-default JWT authentication, salted `bcrypt` password hashing, public self-registration with **pending administrator approval**, Role-Based Access Control (`admin` vs `employee`), self-service profile & password updates, and a clearly separated roadmap for future modules.

### Modular Architecture (Prepared for Future Phases)

The backend and frontend are cleanly separated by domain module so future capabilities—AI automation, business categorization, grant matching & management, client/partner portals, messaging integrations (WhatsApp/Viber/SMS), marketing campaigns, subscriptions, and financial reporting—can be added as new routers/services/pages without refactoring the core MVP.

---

## 2. Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, JavaScript, HTML5, CSS3, React Router, Axios, Lucide React, Recharts |
| **Backend** | Python 3.14 (3.11+ supported), FastAPI, SQLAlchemy 2.0 ORM, Pydantic v2, Alembic |
| **Database** | PostgreSQL 18 (14+ supported) |
| **Auth / Security** | `bcrypt` password hashing, JWT (`python-jose`), `.env` configuration |
| **API Docs** | Swagger UI (`/docs`) & ReDoc (`/redoc`) |

---

## 3. Repository Structure

```text
urban-crm/
├── backend/
│   ├── alembic/                  # Database migrations
│   │   ├── env.py
│   │   ├── script.py.mako
│   │   └── versions/
│   │       ├── 0001_initial_schema.py
│   │       └── 0002_add_user_approval_fields.py
│   ├── routers/                  # REST API route modules
│   │   ├── auth.py
│   │   ├── users.py
│   │   ├── dashboard.py
│   │   ├── businesses.py
│   │   ├── contacts.py
│   │   ├── leads.py
│   │   └── activities.py
│   ├── services/                 # Business logic & query services
│   │   ├── auth_service.py
│   │   ├── dashboard_service.py
│   │   ├── business_service.py
│   │   ├── contact_service.py
│   │   ├── lead_service.py
│   │   └── activity_service.py
│   ├── tests/
│   │   └── test_api.py           # Automated API, CRUD & relationship tests
│   ├── .env.example
│   ├── alembic.ini
│   ├── config.py
│   ├── database.py
│   ├── main.py
│   ├── models.py
│   ├── requirements.txt
│   ├── schemas.py
│   └── seed.py                   # Idempotent DEMO seed data script
├── frontend/
│   ├── src/
│   │   ├── components/           # Reusable UI & modal components
│   │   │   └── forms/
│   │   ├── context/              # Auth & Toast contexts
│   │   ├── hooks/                # useDebounce, useMetaOptions
│   │   ├── layouts/              # MainLayout (Sidebar + Navbar)
│   │   ├── pages/                # Dashboard, Businesses, Contacts, Leads, Activities, Settings, Login
│   │   ├── services/api.js       # Centralized Axios API client
│   │   ├── utils/formatters.js
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js            # Proxies /api to http://127.0.0.1:8000 in dev
├── .gitignore
└── README.md
```

---

## 4. Prerequisites

- **Python** 3.11+ (tested with Python 3.14.3)
- **Node.js** 18+ and **npm** (tested with Node 24.14.1)
- **PostgreSQL** 14+ running locally or remotely (PostgreSQL 18.3 detected on `localhost:5432`)
- **Git**

---

## 5. PostgreSQL Configuration

Create the `urban_crm` database using `psql` or pgAdmin:

```sql
CREATE DATABASE urban_crm;
```

Make sure you have your PostgreSQL username and password ready for `backend/.env`. Never commit real credentials or `.env` files to Git.

---

## 6. Backend Setup

```bash
cd backend

# Optional: create and activate a virtual environment
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Copy environment template and edit with your PostgreSQL credentials
copy .env.example .env      # Windows
# cp .env.example .env      # macOS / Linux
```

Edit `backend/.env` and set:

```env
DATABASE_URL=postgresql+psycopg2://postgres:YOUR_PASSWORD@localhost:5432/urban_crm
SECRET_KEY=replace-with-a-random-secret
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
AUTH_REQUIRED=true
ALLOW_PUBLIC_REGISTRATION=true
```

> Generate a secure secret key with:
> `python -c "import secrets; print(secrets.token_urlsafe(32))"`

### Run Migrations & Optional Demo Seed Data

```bash
# Apply Alembic schema migration to PostgreSQL
alembic upgrade head

# (Optional) Insert clearly labeled DEMO sample data
python seed.py
```

The demo seed script inserts 3 demo users (password defaults to `SEED_ADMIN_PASSWORD` env var or `DemoPass123!`), 8 businesses, 12 contacts, 9 leads, and 8 activities. It is idempotent and skips insertion if businesses already exist.

Demo user emails:
- `elena.markovic@urbancrm.com` (`admin`)
- `daniel.petrov@urbancrm.com` (`manager`)
- `sara.jovanovic@urbancrm.com` (`employee`)

### Start the Backend Server

```bash
uvicorn main:app --reload --port 8000
```

---

## 7. Frontend Setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The React application runs at **http://localhost:5173** and proxies `/api/*` requests directly to **http://127.0.0.1:8000**.

---

## 8. API Documentation & Key Endpoints

Interactive OpenAPI documentation is automatically served by FastAPI:

- **Swagger UI**: http://127.0.0.1:8000/docs
- **ReDoc**: http://127.0.0.1:8000/redoc
- **Health Check**: `GET /api/health`

### Main REST Endpoints

| Resource | Endpoints |
| --- | --- |
| **Dashboard** | `GET /api/dashboard`, `GET /api/meta/options` |
| **Businesses** | `GET /api/businesses`, `GET /api/businesses/{id}`, `POST /api/businesses`, `PUT /api/businesses/{id}`, `DELETE /api/businesses/{id}` |
| **Contacts** | `GET /api/contacts`, `GET /api/contacts/{id}`, `POST /api/contacts`, `PUT /api/contacts/{id}`, `DELETE /api/contacts/{id}` |
| **Leads** | `GET /api/leads`, `GET /api/leads/{id}`, `POST /api/leads`, `PUT /api/leads/{id}`, `DELETE /api/leads/{id}` |
| **Activities** | `GET /api/activities`, `GET /api/activities/{id}`, `POST /api/activities`, `PUT /api/activities/{id}`, `DELETE /api/activities/{id}` |
| **Users (Admin)** | `GET /api/users`, `GET /api/users/admin/list`, `GET /api/users/pending`, `GET /api/users/{id}`, `POST /api/users`, `PUT /api/users/{id}`, `DELETE /api/users/{id}`, `POST /api/users/{id}/approve`, `POST /api/users/{id}/reject`, `POST /api/users/{id}/suspend`, `POST /api/users/{id}/activate` |
| **Auth** | `GET /api/auth/config`, `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me`, `PUT /api/auth/me`, `POST /api/auth/change-password` |

List endpoints support `search`, entity-specific filters, `sort_by`, `sort_order`, `page`, and `page_size`.

---

## 9. Running Tests

```bash
cd backend
pytest -v
```

Frontend checks:

```bash
cd frontend
npm run lint
npm run build
```

---

## 10. Authentication, Registration Approval & Roles

Authentication is **enabled by default** (`AUTH_REQUIRED=true`) and **always enforced when `APP_ENV=production`** (even if `AUTH_REQUIRED=false` is set accidentally).

- **Protected frontend routes**: `/`, `/dashboard`, `/businesses`, `/contacts`, `/leads`, `/activities`, and `/settings` redirect unauthenticated visitors to `/login` (preserving the requested URL for redirect back after sign-in).
- **Protected backend endpoints**: All CRM, dashboard, metadata, and user endpoints reject missing, malformed, invalid, or expired JWT Bearer tokens with `401 Unauthorized`.
- **Public endpoints**: `/`, `/api/health`, `/api/auth/config`, `/api/auth/login`, and (when `ALLOW_PUBLIC_REGISTRATION=true`) `/api/auth/register`.
- **Registration & Admin Approval (`/register` / `/signup`)**:
  - Uses a dedicated `RegisterRequest` schema that ignores `role`, `status`, `is_active`, and approval fields.
  - Self-registered accounts are created with `role="employee"`, `status="pending"`, `is_active=False`, salted `bcrypt` password hashing, and duplicate email protection (`409 Conflict`).
  - No JWT token or session is issued until an administrator approves the account (`POST /api/users/{id}/approve`).
  - Account statuses: `pending`, `active`, `rejected`, `suspended`. Only `active` accounts with `is_active=True` can log in or use existing JWT tokens (suspending an account invalidates active tokens immediately).
  - Admin-created accounts start as `active` and default to `must_change_password=True` so users are prompted to update their initial password on first login.
- **Roles & permissions (enforced on the backend)**:
  - `admin`: Full CRM CRUD, assign leads/activities to any user, view full dashboard stats & pending registration banner, and manage users/approvals (safeguards prevent self-deletion/suspension or removing/demoting the last active administrator).
  - `employee` (and any non-admin role): Scoped dashboard stats for their own assigned work; view/create/update businesses and contacts (no delete: `403`); view/create/update only their own assigned leads (no reassign: `403`, no delete: `403`, other users' leads return `404`); view/create/update/complete/delete only their own activities (`404` for others); no access to `/api/users` management or approval endpoints (`403`); Settings limited to **My Profile** and **Change Password**.
