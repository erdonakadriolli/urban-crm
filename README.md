# Urban CRM — Business & Client Relationship Management System

Urban CRM is a modular, full-stack CRM MVP designed for consulting and business services companies to manage registered businesses, contacts, leads, and daily follow-up activities from a single workspace.

---

## 1. Project Overview

Urban CRM delivers the core operational workflows of a business relationship platform:

- **Dashboard**: Live KPI metrics, lead pipeline distribution chart, business sector chart, recent businesses, recently created leads, and upcoming activities — all fetched from the backend database.
- **Businesses**: Full CRUD registry with search, multi-filter (municipality, sector, size, status), sortable columns, pagination, and detailed business profiles showing linked contacts, leads, and activities.
- **Contacts**: Full CRUD directory linked to businesses, search by name/email/phone, business and contact-type filters, and contact profile views.
- **Leads**: Full opportunity tracking across 7 stages (`New`, `Contacted`, `Qualified`, `Proposal Sent`, `Negotiation`, `Won`, `Lost`), priority badges, inline stage transitions, source/priority/status/business filters, and lead detail pages.
- **Activities**: Communication and follow-up tracker (`Phone Call`, `Email`, `Meeting`, `Follow-up`, `General Note`), linkable to businesses, contacts, and leads, with upcoming filter and one-click completion.
- **Settings & Authentication**: Live backend/database health indicator, team user management with salted `bcrypt` password hashing, optional JWT enforcement (`AUTH_REQUIRED`), and a clearly separated roadmap for future modules.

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
│   │       └── 0001_initial_schema.py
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
| **Users** | `GET /api/users`, `GET /api/users/{id}`, `POST /api/users`, `PUT /api/users/{id}`, `DELETE /api/users/{id}` |
| **Auth** | `GET /api/auth/config`, `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/me` |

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

## 10. Authentication, Registration & Roles

Authentication is **enabled by default** (`AUTH_REQUIRED=true`) and **always enforced when `APP_ENV=production`** (even if `AUTH_REQUIRED=false` is set accidentally).

- **Protected frontend routes**: `/`, `/dashboard`, `/businesses`, `/contacts`, `/leads`, `/activities`, and `/settings` redirect unauthenticated visitors to `/login` (preserving the requested URL for redirect back after sign-in).
- **Protected backend endpoints**: All CRM, dashboard, metadata, and user endpoints reject missing, malformed, invalid, or expired JWT Bearer tokens with `401 Unauthorized`.
- **Public endpoints**: `/`, `/api/health`, `/api/auth/config`, `/api/auth/login`, and (when `ALLOW_PUBLIC_REGISTRATION=true`) `/api/auth/register`.
- **Registration (`/register` / `/signup`)**: Uses a dedicated `RegisterRequest` schema that does not accept role or status fields; self-registered users always receive the least-privileged `employee` role, passwords are hashed with salted `bcrypt`, and duplicate emails are rejected (`409 Conflict`).
- **Roles & permissions**:
  - `admin`: Full CRM access plus administrative user management (`/api/users/admin/list`, `POST/PUT/DELETE /api/users`, and `/settings` Team Users management). Safeguards prevent deleting or demoting the last active administrator.
  - `manager` / `employee`: Access to permitted CRM modules and team assignment dropdowns (`GET /api/users`). Cannot access admin-only user management endpoints (`403 Forbidden`).
