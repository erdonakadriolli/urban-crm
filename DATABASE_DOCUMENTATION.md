# Urban CRM — Database Documentation

**Database Engine:** PostgreSQL (`14+` supported; inspected against local PostgreSQL)  
**ORM:** SQLAlchemy `2.0.48` (`backend/models.py`)  
**Migration Tool:** Alembic `1.20.1` (`backend/alembic/`)  
**Current Revision:** `0002_add_user_approval_fields` (head)  

> **Privacy Notice:** All example rows in this document are anonymized or generic placeholders. No real personal emails, phone numbers, names, or password hashes from non-demo records are included.

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    users ||--o{ users : "approved_by (SET NULL)"
    users ||--o{ leads : "assigned_user (SET NULL)"
    users ||--o{ activities : "assigned_user (SET NULL)"
    businesses ||--o{ contacts : "has (CASCADE)"
    businesses ||--o{ leads : "has (CASCADE)"
    businesses ||--o{ activities : "linked (SET NULL)"
    contacts ||--o{ leads : "primary contact (SET NULL)"
    contacts ||--o{ activities : "linked (SET NULL)"
    leads ||--o{ activities : "linked (SET NULL)"
```

---

## 2. Live Table Inventory & Record Counts

Inspected read-only from the local PostgreSQL database on **December 29, 2026**:

| Table | Purpose | Row Count | Notes |
| --- | --- | --- | --- |
| `users` | Application user accounts, roles, approval status | **4** | 1 `admin`, 1 `manager`, 2 `employee`; all `status='active'`, `must_change_password=false` |
| `businesses` | Client & prospect company registry | **9** | 8 demo records (`DEMO-%` registration numbers) + 1 additional business record |
| `contacts` | People linked to businesses | **13** | 8 `Decision Maker`, 3 `Primary`, 1 `Billing`, 1 `Technical` |
| `leads` | Sales/consulting opportunities pipeline | **9** | All 7 pipeline stages represented; total value `464,500.00`, won value `123,000.00` |
| `activities` | Calls, emails, meetings, follow-ups, notes | **8** | 5 `Pending`, 3 `Completed` |
| `alembic_version` | Alembic migration version tracking | **1** | Current version: `0002_add_user_approval_fields` |

---

## 3. Detailed Table Specifications

### 3.1 `users` (4 rows)
Stores authenticated platform users, bcrypt password hashes, roles, and administrator approval workflow state.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | NO | sequence | **PK**, `ix_users_id` |
| `full_name` | `VARCHAR(150)` | NO | — | — |
| `email` | `VARCHAR(255)` | NO | — | **UNIQUE** (`ix_users_email`) |
| `hashed_password` | `VARCHAR(255)` | NO | — | Salted `bcrypt` hash (never returned by API) |
| `role` | `VARCHAR(50)` | NO | `'employee'` | App-validated: `admin`, `manager`, `employee` |
| `job_title` | `VARCHAR(120)` | YES | `NULL` | — |
| `status` | `VARCHAR(30)` | NO | `'active'` | `ix_users_status`; app-validated: `pending`, `active`, `rejected`, `suspended` |
| `is_active` | `BOOLEAN` | NO | `true` | Kept in sync with `status == 'active'` |
| `approved_at` | `TIMESTAMPTZ` | YES | `NULL` | Timestamp of admin approval/rejection |
| `approved_by_id` | `INTEGER` | YES | `NULL` | **FK** → `users.id` (`ON DELETE SET NULL`), `ix_users_approved_by_id` |
| `must_change_password` | `BOOLEAN` | NO | `false` | Defaults `true` on admin-created accounts via API |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |

**Anonymized example row:**
```json
{
  "id": 1,
  "full_name": "Admin User (Anonymized)",
  "email": "admin@example.com",
  "hashed_password": "<bcrypt-hash-redacted>",
  "role": "admin",
  "job_title": "Managing Consultant",
  "status": "active",
  "is_active": true,
  "approved_at": null,
  "approved_by_id": null,
  "must_change_password": false
}
```

---

### 3.2 `businesses` (9 rows)
Core registry of client and prospect organizations.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | NO | sequence | **PK**, `ix_businesses_id` |
| `name` | `VARCHAR(200)` | NO | — | `ix_businesses_name` |
| `registration_number` | `VARCHAR(100)` | YES | `NULL` | **UNIQUE** (`ix_businesses_registration_number`) |
| `sector` | `VARCHAR(120)` | NO | — | `ix_businesses_sector` |
| `size` | `VARCHAR(50)` | YES | `NULL` | `ix_businesses_size`; app-validated enum |
| `municipality` | `VARCHAR(120)` | YES | `NULL` | `ix_businesses_municipality` |
| `address` | `VARCHAR(300)` | YES | `NULL` | — |
| `email` | `VARCHAR(255)` | YES | `NULL` | — |
| `phone` | `VARCHAR(50)` | YES | `NULL` | — |
| `website` | `VARCHAR(255)` | YES | `NULL` | — |
| `description` | `TEXT` | YES | `NULL` | — |
| `status` | `VARCHAR(50)` | NO | `'Active'` | `ix_businesses_status` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |

**Composite Indexes:**
- `ix_businesses_sector_status` (`sector`, `status`)
- `ix_businesses_municipality_status` (`municipality`, `status`)

**Live categorical breakdown:**
- Status: `Active` (6), `Prospect` (2), `Inactive` (1)
- Size: `Enterprise` (1), `Large` (3), `Medium` (3), `Small` (2)
- Sector: `Technology` (2), `Energy & Environment` (1), `Logistics & Transport` (1), `Agriculture & Food` (1), `Construction` (1), `Retail & Trade` (1), `Healthcare` (1), `Manufacturing` (1)
- Municipality: `Center` (3), `Harborview` (1), `Metro Valley` (1), `Old Town` (1), `East District` (1), `North District` (1), `West District` (1)

**Anonymized example row:**
```json
{
  "id": 1,
  "name": "Example Energy Solutions",
  "registration_number": "DEMO-REG-1001",
  "sector": "Energy & Environment",
  "size": "Medium",
  "municipality": "Center",
  "address": "10 Example Blvd",
  "email": "info@example.com",
  "phone": "+1 555-0100",
  "website": "https://example.com",
  "description": "[Demo] Commercial advisory client.",
  "status": "Active"
}
```

---

### 3.3 `contacts` (13 rows)
Individual contacts belonging to a business. Deleting a business **cascades** and deletes its contacts.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | NO | sequence | **PK**, `ix_contacts_id` |
| `first_name` | `VARCHAR(100)` | NO | — | `ix_contacts_first_name` |
| `last_name` | `VARCHAR(100)` | NO | — | `ix_contacts_last_name` |
| `email` | `VARCHAR(255)` | YES | `NULL` | `ix_contacts_email` |
| `phone` | `VARCHAR(50)` | YES | `NULL` | `ix_contacts_phone` |
| `position` | `VARCHAR(150)` | YES | `NULL` | — |
| `business_id` | `INTEGER` | NO | — | **FK** → `businesses.id` (`ON DELETE CASCADE`), `ix_contacts_business_id` |
| `contact_type` | `VARCHAR(60)` | NO | `'Primary'` | App-validated enum |
| `notes` | `TEXT` | YES | `NULL` | — |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |

**Live breakdown:** `Decision Maker` (8), `Primary` (3), `Billing` (1), `Technical` (1).

**Anonymized example row:**
```json
{
  "id": 1,
  "first_name": "Alex",
  "last_name": "Morgan",
  "email": "alex.morgan@example.com",
  "phone": "+1 555-0111",
  "position": "Operations Manager",
  "business_id": 1,
  "contact_type": "Decision Maker",
  "notes": "[Demo] Primary contact for reviews."
}
```

---

### 3.4 `leads` (9 rows)
Sales/consulting opportunities linked to a business (required), optionally to a contact and assigned user. Deleting a business **cascades** and deletes its leads.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | NO | sequence | **PK**, `ix_leads_id` |
| `title` | `VARCHAR(200)` | NO | — | `ix_leads_title` |
| `business_id` | `INTEGER` | NO | — | **FK** → `businesses.id` (`ON DELETE CASCADE`), `ix_leads_business_id` |
| `contact_id` | `INTEGER` | YES | `NULL` | **FK** → `contacts.id` (`ON DELETE SET NULL`), `ix_leads_contact_id` |
| `source` | `VARCHAR(80)` | NO | `'Website'` | `ix_leads_source` |
| `status` | `VARCHAR(50)` | NO | `'New'` | `ix_leads_status` |
| `priority` | `VARCHAR(30)` | NO | `'Medium'` | `ix_leads_priority` |
| `estimated_value` | `NUMERIC(12, 2)` | YES | `0.00` | Validated `>= 0` in API schemas |
| `assigned_user_id` | `INTEGER` | YES | `NULL` | **FK** → `users.id` (`ON DELETE SET NULL`), `ix_leads_assigned_user_id` |
| `description` | `TEXT` | YES | `NULL` | — |
| `next_follow_up_date` | `DATE` | YES | `NULL` | `ix_leads_next_follow_up_date` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |

**Composite Index:** `ix_leads_status_priority` (`status`, `priority`)

**Live breakdown:**
- Status: `New` (1), `Contacted` (1), `Qualified` (2), `Proposal Sent` (1), `Negotiation` (1), `Won` (2), `Lost` (1)
- Priority: `Low` (1), `Medium` (4), `High` (3), `Urgent` (1)
- Source: `Event` (2), `Partner` (2), `Cold Outreach` (2), `Referral` (2), `Website` (1)
- Total estimated value (all leads): `464,500.00` · Won value: `123,000.00`

**Anonymized example row:**
```json
{
  "id": 1,
  "title": "Feasibility Study Opportunity",
  "business_id": 1,
  "contact_id": 1,
  "source": "Referral",
  "status": "Proposal Sent",
  "priority": "High",
  "estimated_value": "45000.00",
  "assigned_user_id": 1,
  "description": "[Demo] Technical and financial feasibility assessment.",
  "next_follow_up_date": "2027-01-05"
}
```

---

### 3.5 `activities` (8 rows)
Follow-up tasks, meetings, calls, emails, and notes optionally linked to a business, contact, lead, and assigned user. All foreign keys use `ON DELETE SET NULL` so historical activity logs are preserved.

| Column | Type | Nullable | Default | Constraints / Indexes |
| --- | --- | --- | --- | --- |
| `id` | `INTEGER` | NO | sequence | **PK**, `ix_activities_id` |
| `activity_type` | `VARCHAR(60)` | NO | — | `ix_activities_activity_type` |
| `title` | `VARCHAR(200)` | NO | — | `ix_activities_title` |
| `description` | `TEXT` | YES | `NULL` | — |
| `business_id` | `INTEGER` | YES | `NULL` | **FK** → `businesses.id` (`ON DELETE SET NULL`), `ix_activities_business_id` |
| `contact_id` | `INTEGER` | YES | `NULL` | **FK** → `contacts.id` (`ON DELETE SET NULL`), `ix_activities_contact_id` |
| `lead_id` | `INTEGER` | YES | `NULL` | **FK** → `leads.id` (`ON DELETE SET NULL`), `ix_activities_lead_id` |
| `assigned_user_id` | `INTEGER` | YES | `NULL` | **FK** → `users.id` (`ON DELETE SET NULL`), `ix_activities_assigned_user_id` |
| `activity_date` | `TIMESTAMPTZ` | YES | `NULL` | — |
| `due_date` | `TIMESTAMPTZ` | YES | `NULL` | `ix_activities_due_date` |
| `status` | `VARCHAR(30)` | NO | `'Pending'` | `ix_activities_status` |
| `created_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |
| `updated_at` | `TIMESTAMPTZ` | NO | `now()` | From `TimestampMixin` |

**Composite Index:** `ix_activities_status_due_date` (`status`, `due_date`)

**Live breakdown:**
- Type: `Phone Call` (2), `Email` (2), `Meeting` (2), `Follow-up` (1), `General Note` (1)
- Status: `Pending` (5), `Completed` (3)

**Anonymized example row:**
```json
{
  "id": 1,
  "activity_type": "Meeting",
  "title": "Review proposal pricing",
  "description": "[Demo] Walk through milestones and timeline.",
  "business_id": 1,
  "contact_id": 1,
  "lead_id": 1,
  "assigned_user_id": 1,
  "activity_date": "2026-12-29T10:00:00Z",
  "due_date": "2026-12-31T10:00:00Z",
  "status": "Pending"
}
```

---

### 3.6 `alembic_version` (1 row)
Managed automatically by Alembic.
- `version_num` (`VARCHAR(32)`, PK, NOT NULL): currently `'0002_add_user_approval_fields'`.

---

## 4. Database Migrations (Alembic)

Alembic reads `DATABASE_URL` dynamically from `backend/config.py` (via `backend/alembic/env.py`) and targets `Base.metadata` with all ORM models imported.

### Existing Revisions

| Revision | Down Revision | Summary |
| --- | --- | --- |
| `0001_initial_schema` | `None` | Creates `users`, `businesses`, `contacts`, `leads`, `activities` with all primary keys, foreign keys, and indexes |
| `0002_add_user_approval_fields` | `0001_initial_schema` | Adds `status`, `approved_at`, `approved_by_id` (self-FK `SET NULL`), `must_change_password` to `users` and backfills `status` from `is_active` |

### Common Migration Commands (run from `backend/`)
```bash
# Check current revision
alembic current

# View migration history
alembic history --verbose

# Apply all pending migrations
alembic upgrade head

# Roll back one migration
alembic downgrade -1

# Generate a new migration after modifying models.py
alembic revision --autogenerate -m "describe_change"
```

---

## 5. Seed Script (`backend/seed.py`)

`backend/seed.py` inserts sample **DEMO** data idempotently (it skips execution if `businesses` already contains at least 1 row):
- 3 demo users (password read from `SEED_ADMIN_PASSWORD` env var or default demo password in `seed.py`)
- 8 demo businesses (`DEMO-REG-1001` to `DEMO-REG-1008`)
- 12 demo contacts
- 9 demo leads covering all 7 statuses
- 8 demo activities (5 pending, 3 completed)

Run with:
```bash
cd backend
python seed.py
```
> Do **not** run `seed.py` in production unless you explicitly want demo records.
