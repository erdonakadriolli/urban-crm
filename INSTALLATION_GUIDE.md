# Urban CRM — Installation & Setup Guide

This guide explains how to install, configure, run, and verify **Urban CRM** on a local machine (Windows PowerShell, macOS, or Linux).

---

## 1. Prerequisites

| Software | Version Required | Notes |
| --- | --- | --- |
| **Python** | `3.11+` | Tested with `3.14.3` |
| **Node.js & npm** | `18+` | Tested with Node `24.14.1` |
| **PostgreSQL** | `14+` | Tested with local PostgreSQL on port `5432` |
| **Git** | Any recent version | Optional (for version control) |

> **Windows Tip:** If `python` triggers the Microsoft Store stub, use `py` or the full path to your installed Python interpreter (e.g., `pythoncore-3.14-64\python.exe`).

---

## 2. Database Setup (PostgreSQL)

Create an empty PostgreSQL database named `urban_crm` using `psql` or pgAdmin:

```sql
CREATE DATABASE urban_crm;
```

Make sure you know your PostgreSQL username, password, host (`localhost`), and port (`5432`).

---

## 3. Backend Setup

Open a terminal and navigate to `backend/`:

```bash
cd backend

# Create virtual environment
python -m venv .venv

# Activate virtual environment
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

# Install Python dependencies
pip install -r requirements.txt
```

### Key Backend Dependencies (`backend/requirements.txt`)
- `fastapi==0.135.3`, `uvicorn==0.42.0`
- `SQLAlchemy==2.0.48`, `alembic==1.20.1`, `psycopg2-binary==2.9.12`
- `pydantic==2.12.5`, `pydantic-settings==2.14.0`, `email-validator==2.3.0`
- `bcrypt==4.0.1`, `python-jose[cryptography]==3.5.0`, `python-multipart==0.0.22`
- `python-dotenv==1.2.2`, `pytest==9.2.0`, `httpx==0.28.1`

### Environment Variables (`backend/.env`)

Copy the example file:
```bash
# Windows PowerShell
Copy-Item .env.example .env

# macOS / Linux
cp .env.example .env
```

Edit `backend/.env` with your local values:

| Variable | Example / Default | Purpose |
| --- | --- | --- |
| `APP_NAME` | `Urban CRM API` | API title shown in OpenAPI docs |
| `APP_ENV` | `development` | Set to `production` when deploying (forces auth on & rejects placeholder `SECRET_KEY`) |
| `DEBUG` | `true` | Debug flag |
| `DATABASE_URL` | `postgresql+psycopg2://postgres:YOUR_PASSWORD@localhost:5432/urban_crm` | SQLAlchemy PostgreSQL connection string |
| `CORS_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated allowed frontend origins |
| `SECRET_KEY` | *(generate randomly)* | HS256 JWT signing key |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | JWT validity duration in minutes (default 8 hours) |
| `AUTH_REQUIRED` | `true` | Require Bearer JWT on CRM endpoints (always `true` when `APP_ENV=production`) |
| `ALLOW_PUBLIC_REGISTRATION` | `true` | Enable/disable `POST /api/auth/register` (`false` restricts account creation to admins) |
| `SEED_ADMIN_PASSWORD` | `ChangeMe123!` | Optional password used only when running `python seed.py` |

Generate a strong `SECRET_KEY`:
```bash
python -c "import secrets; print(secrets.token_urlsafe(32))"
```

### Run Database Migrations

```bash
alembic upgrade head
```

Verify the schema is up to date:
```bash
alembic current
# Expected: 0002_add_user_approval_fields (head)
```

### Optional: Load Demo Seed Data

For local testing/demos only (skips automatically if businesses already exist):
```bash
python seed.py
```

This creates 3 demo users (`admin`, `manager`, `employee`), 8 businesses, 12 contacts, 9 leads, and 8 activities. The login password for the seeded demo accounts comes from `SEED_ADMIN_PASSWORD` (or the fallback default inside `backend/seed.py`).

### Start the Backend Server

```bash
uvicorn main:app --reload --port 8000
```

Verify it is running:
- Health check: `http://127.0.0.1:8000/api/health`
- Swagger UI: `http://127.0.0.1:8000/docs`
- ReDoc: `http://127.0.0.1:8000/redoc`

---

## 4. Frontend Setup

Open a **second** terminal and navigate to `frontend/`:

```bash
cd frontend
npm install
```

### Key Frontend Dependencies (`frontend/package.json`)
- Runtime: `react`, `react-dom`, `react-router-dom`, `axios`, `lucide-react`, `recharts`
- Dev: `vite`, `@vitejs/plugin-react`, `eslint`, `@eslint/js`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`

### Environment Variables (`frontend/.env`)

Optional for local development (Vite proxies `/api` to `http://127.0.0.1:8000` automatically via `vite.config.js`). For production builds where the API runs on a different origin, copy `frontend/.env.example`:

| Variable | Default | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | *(empty)* | Optional base URL prepended to `/api` (e.g., `https://api.yourdomain.com`) |

### Start the Frontend Dev Server

```bash
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## 5. Running Tests & Verification

### Backend Tests
Uses an isolated in-memory SQLite database (does **not** touch PostgreSQL):
```bash
cd backend
pytest -v
```

### Frontend Lint & Production Build
```bash
cd frontend
npm run lint
npm run build
```

Production static assets are emitted to `frontend/dist/`.

---

## 6. Production Deployment Checklist

1. Set `APP_ENV=production` and `DEBUG=false` in `backend/.env`.
2. Generate and set a strong unique `SECRET_KEY` (startup fails if left as `dev-only` or `CHANGE_ME`).
3. Set `CORS_ORIGINS` to your exact HTTPS frontend domain(s).
4. Set `ALLOW_PUBLIC_REGISTRATION=false` if only administrators should create accounts.
5. Run `alembic upgrade head` against your production PostgreSQL database (do **not** run `seed.py` with demo credentials).
6. Run FastAPI behind a production ASGI server (`uvicorn main:app --host 0.0.0.0 --port 8000` or Gunicorn with Uvicorn workers) behind an HTTPS reverse proxy (e.g., Nginx).
7. Build the frontend (`npm run build`) and serve `frontend/dist/` over HTTPS, proxying `/api/*` to the backend.
8. Create the initial administrator account securely and rotate any temporary credentials.

---

## 7. Troubleshooting

| Issue | Resolution |
| --- | --- |
| `GET /api/health` returns `503` | Confirm PostgreSQL is running and `DATABASE_URL` in `backend/.env` has the correct username, password, host, port, and database name (`urban_crm`). |
| `Network Error` in browser | Ensure the FastAPI server is running on port `8000`. |
| `401 Unauthorized` on every page | Token expired or invalid; sign out/clear `localStorage` (`urban_crm_token`) and log in again. |
| `403` on `/api/auth/login` | Account is `pending`, `rejected`, or `suspended`; an `admin` must approve/activate it. |
| `python` opens Microsoft Store (Windows) | Use `py` or your virtual environment's `.venv\Scripts\python.exe`. |
| `alembic upgrade head` fails with duplicate table | Ensure you are pointing at a fresh database, or stamp existing schema carefully with `alembic stamp` after verifying tables match. |
