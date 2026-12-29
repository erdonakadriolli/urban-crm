# Urban CRM — API Documentation

**Base URL (Development):** `http://127.0.0.1:8000` (proxied from frontend via `/api` on `http://localhost:5173`)  
**API Version:** `1.0.0`  
**Interactive Docs:** Swagger UI at `/docs` · ReDoc at `/redoc` · OpenAPI JSON at `/openapi.json`  
**Total Endpoints:** **41** across 8 router groups  

---

## 1. Authentication, Authorization & Error Handling

### Authentication Mechanism
- **Type:** HTTP Bearer JWT (`HS256`), signed with `SECRET_KEY` from `backend/.env`.
- **Header:** `Authorization: Bearer <access_token>`
- **Token Claims:** `{"sub": "<user_id>", "role": "<role>", "exp": <unix_timestamp>}`
- **Default Expiry:** `ACCESS_TOKEN_EXPIRE_MINUTES=480` (8 hours).
- **Live Status Verification:** Every authenticated request decodes the JWT and queries `users` requiring `is_active = true` AND `status = 'active'`. Suspending or deactivating a user immediately revokes their active tokens (`401 Unauthorized`).
- **Enforcement:** `AUTH_REQUIRED=true` by default; always enforced when `APP_ENV=production`.

### Role-Based Access Control (RBAC)
Backend helpers in `backend/services/auth_service.py` define `is_admin(user)` as `user.role == "admin"`.

| Access Level | Roles | Permissions |
| --- | --- | --- |
| **Public** | Unauthenticated | `/`, `/api/health`, `/api/auth/config`, `/api/auth/login`, `/api/auth/register` (when enabled) |
| **Authenticated (Non-Admin)** | `employee`, `manager` | Dashboard & detail views scoped to own assigned leads/activities; list/view/create/update businesses & contacts (no delete); view/create/update own leads (no delete, no reassign); CRUD own activities; update own profile & password |
| **Admin** | `admin` | Full CRM CRUD including deletes and reassignment, unscoped dashboard & pending registration count, full user management & registration approvals |

> **Important Security Behavior:** When a non-admin requests a lead or activity assigned to someone else, the API returns **`404 Not Found`** (not `403`) to avoid leaking record existence. Attempting to assign/reassign a lead or activity to another user, delete a business/contact/lead, or access `/api/users/*` returns **`403 Forbidden`**.

### Standard Error Responses

| Status | Meaning | Example Body |
| --- | --- | --- |
| `400 Bad Request` | Business rule or invalid foreign-key reference | `{"detail": "Associated business with ID 99 does not exist."}` |
| `401 Unauthorized` | Missing, invalid, or expired Bearer token / wrong login credentials | `{"detail": "Invalid or expired authentication token."}` |
| `403 Forbidden` | Insufficient role privileges, unapproved/suspended account, or disabled registration | `{"detail": "Administrator privileges are required to perform this action."}` |
| `404 Not Found` | Resource missing or outside employee ownership scope | `{"detail": "Lead with ID 42 was not found."}` |
| `409 Conflict` | Duplicate unique email or business registration number | `{"detail": "A user account with this email already exists."}` |
| `422 Unprocessable Content` | Pydantic validation failure (custom handler) | `{"detail": "email: value is not a valid email address", "errors": [{"field": "email", "message": "..."}]}` |
| `500 Internal Server Error` | Unhandled SQLAlchemy database error | `{"detail": "A database error occurred while processing your request."}` |
| `503 Service Unavailable` | Database unreachable on health check | `{"status": "degraded", "database": "disconnected", "detail": "..."}` |

### Pagination Wrapper (`PaginatedResponse<T>`)
All list endpoints for Businesses, Contacts, Leads, and Activities return:
```json
{
  "items": [],
  "total": 9,
  "page": 1,
  "page_size": 20,
  "total_pages": 1
}
```
Common query parameters: `page` (default `1`, min `1`), `page_size` (default `20`, range `1..200`), `sort_by`, `sort_order` (`asc` | `desc`).

### Allowed Domain Values (Enum Constants)
- **Business Sizes:** `Micro`, `Small`, `Medium`, `Large`, `Enterprise`
- **Business Statuses:** `Active`, `Prospect`, `Inactive`, `Archived`
- **Contact Types:** `Primary`, `Decision Maker`, `Billing`, `Technical`, `General`
- **Lead Sources:** `Website`, `Referral`, `Cold Outreach`, `Event`, `Partner`, `Social Media`, `Other`
- **Lead Statuses:** `New`, `Contacted`, `Qualified`, `Proposal Sent`, `Negotiation`, `Won`, `Lost`
- **Lead Priorities:** `Low`, `Medium`, `High`, `Urgent`
- **Activity Types:** `Phone Call`, `Email`, `Meeting`, `Follow-up`, `General Note`
- **Activity Statuses:** `Pending`, `Completed`
- **User Roles:** `admin`, `manager`, `employee`
- **User Statuses:** `pending`, `active`, `rejected`, `suspended`

---

## 2. How the Frontend Communicates with the Backend

All frontend API calls go through [frontend/src/services/api.js](./frontend/src/services/api.js):

1. **Base URL:** Uses `import.meta.env.VITE_API_URL || ''` with `/api` prefix. In development, `frontend/vite.config.js` proxies `/api/*` from `http://localhost:5173` to `http://127.0.0.1:8000` (with `changeOrigin: true`).
2. **Token Storage:** Stores JWT under `localStorage["urban_crm_token"]` and cached user JSON under `localStorage["urban_crm_user"]`.
3. **Request Interceptor:** Automatically attaches `Authorization: Bearer <token>` if present.
4. **Response Interceptor:** On any `401 Unauthorized` response (except `/auth/login` and `/auth/register`), clears `localStorage` and invokes `unauthorizedHandler()` registered by `AuthContext`, resetting `user` to `null` and redirecting to `/login`.
5. **Query Cleanup:** `cleanParams()` strips `''`, `null`, and `undefined` query parameters before sending GET requests.
6. **Domain Wrappers:** Exports `authApi`, `healthApi`, `dashboardApi`, `usersApi`, `businessesApi`, `contactsApi`, `leadsApi`, and `activitiesApi`.
7. **Timeout & Errors:** 15-second Axios timeout; `extractApiError()` formats FastAPI `detail` strings/arrays or network errors into user-facing toast/form messages.

---

## 3. Health Module (2 Endpoints)

### `GET /`
- **Auth:** Public
- **Response `200`:**
```json
{
  "name": "Urban CRM API",
  "version": "1.0.0",
  "status": "running",
  "docs": "/docs"
}
```

### `GET /api/health`
- **Auth:** Public
- **Behavior:** Executes `SELECT 1` against the database engine.
- **Response `200`:** `{"status": "healthy", "database": "connected"}`
- **Response `503`:** `{"status": "degraded", "database": "disconnected", "detail": "Unable to connect to the database. Verify DATABASE_URL in backend/.env."}`

---

## 4. Authentication Module (`/api/auth` — 6 Endpoints)

### `GET /api/auth/config`
- **Auth:** Public
- **Response `200`:**
```json
{
  "auth_required": true,
  "registration_enabled": true
}
```

### `POST /api/auth/login`
- **Auth:** Public
- **Request Body (`LoginRequest`):**
```json
{
  "email": "user@example.com",
  "password": "YourPassword123!"
}
```
- **Response `200` (`TokenResponse`):**
```json
{
  "access_token": "<jwt-token>",
  "token_type": "bearer",
  "user": {
    "id": 1,
    "full_name": "Example Admin",
    "email": "admin@example.com",
    "role": "admin",
    "job_title": "Managing Consultant",
    "is_active": true,
    "status": "active",
    "approved_at": null,
    "approved_by_id": null,
    "must_change_password": false,
    "created_at": "2026-12-25T10:00:00Z",
    "updated_at": "2026-12-25T10:00:00Z"
  }
}
```
- **Errors:** `401` invalid credentials; `403` if account is `pending`, `rejected`, or `suspended`.

### `POST /api/auth/register`
- **Auth:** Public (returns `403` if `ALLOW_PUBLIC_REGISTRATION=false`)
- **Request Body (`RegisterRequest`):** `full_name` (2–150 chars), `email`, `password` (8–128 chars), optional `job_title` (max 120 chars). Any extra fields like `role`, `status`, or `is_active` are ignored.
- **Behavior:** Always creates `role="employee"`, `status="pending"`, `is_active=false`, `approved_at=null`, `approved_by_id=null`. Does **not** issue a JWT token.
- **Response `201` (`RegisterResponse`):**
```json
{
  "message": "Your registration has been submitted. Please wait for administrator approval.",
  "user": {
    "id": 5,
    "full_name": "New Applicant",
    "email": "applicant@example.com",
    "role": "employee",
    "job_title": "Advisor",
    "is_active": false,
    "status": "pending",
    "approved_at": null,
    "approved_by_id": null,
    "must_change_password": false,
    "created_at": "2026-12-29T12:00:00Z",
    "updated_at": "2026-12-29T12:00:00Z"
  }
}
```
- **Errors:** `403` registration disabled; `409` duplicate email (case-insensitive).

### `GET /api/auth/me`
- **Auth:** Required (any active user)
- **Response `200`:** `UserResponse` object of the authenticated user.

### `PUT /api/auth/me`
- **Auth:** Required (any active user)
- **Request Body (`ProfileUpdateRequest`):** optional `full_name` (2–150 chars), optional `job_title` (max 120 chars).
- **Response `200`:** Updated `UserResponse`.

### `POST /api/auth/change-password`
- **Auth:** Required (any active user)
- **Request Body (`ChangePasswordRequest`):**
```json
{
  "current_password": "OldPassword123!",
  "new_password": "NewStrongPassword123!"
}
```
- **Behavior:** Verifies `current_password`, rejects identical new password, updates hash, and sets `must_change_password=false`.
- **Response `200`:** `{"detail": "Password updated successfully."}`
- **Errors:** `400` incorrect current password or unchanged password.

---

## 5. Users Module (`/api/users` — 11 Endpoints, Admin Only)

All endpoints in this router enforce `Depends(require_admin)`. Non-admin users receive `403 Forbidden`.

| Method | URL | Params / Body | Response | Notes |
| --- | --- | --- | --- | --- |
| `GET` | `/api/users` | Query: `active_only` (`bool`, default `false`) | `200` `List[UserSummary]` | Ordered by `full_name ASC`. Used for assignment dropdowns. |
| `GET` | `/api/users/admin/list` | — | `200` `List[UserResponse]` | Full listing ordered by `created_at DESC, id DESC`. |
| `GET` | `/api/users/pending` | — | `200` `List[UserResponse]` | Users with `status='pending'`, ordered oldest first. |
| `GET` | `/api/users/{user_id}` | Path: `user_id` (`int`) | `200` `UserResponse` | `404` if not found. |
| `POST` | `/api/users` | Body: `UserCreate` (`full_name`, `email`, `password`, optional `role`, `job_title`, `is_active`, `must_change_password=true`) | `201` `UserResponse` | Sets `status="active"` if `is_active` else `"suspended"`. `409` on duplicate email. |
| `POST` | `/api/users/{user_id}/approve` | Path: `user_id` | `200` `UserResponse` | Only for `pending` users (`400` otherwise). Sets `status="active"`, `is_active=true`, `role="employee"`, `approved_at`, `approved_by_id`. |
| `POST` | `/api/users/{user_id}/reject` | Path: `user_id` | `200` `UserResponse` | Only for `pending` users (`400` otherwise). Sets `status="rejected"`, `is_active=false`, `approved_at`, `approved_by_id`. |
| `POST` | `/api/users/{user_id}/suspend` | Path: `user_id` | `200` `UserResponse` | Sets `status="suspended"`, `is_active=false`. Cannot suspend self or last active admin (`400`). |
| `POST` | `/api/users/{user_id}/activate` | Path: `user_id` | `200` `UserResponse` | Sets `status="active"`, `is_active=true`; sets `approved_at`/`approved_by_id` if unset. |
| `PUT` | `/api/users/{user_id}` | Path: `user_id`; Body: `UserUpdate` (optional `full_name`, `role`, `job_title`, `is_active`, `status`, `password`) | `200` `UserResponse` | Keeps `status` and `is_active` synchronized. Cannot demote/deactivate last active admin (`400`). |
| `DELETE` | `/api/users/{user_id}` | Path: `user_id` | `204 No Content` | Cannot delete self or last active admin (`400`). Related leads/activities/approvals set FK to `NULL`. |

---

## 6. Dashboard & Metadata Module (`/api` — 2 Endpoints)

### `GET /api/dashboard`
- **Auth:** Required (scoped for non-admins; full view for `admin`)
- **Response `200` (`DashboardResponse`):**
```json
{
  "stats": {
    "total_businesses": 9,
    "total_contacts": 13,
    "total_leads": 9,
    "active_leads": 6,
    "converted_leads": 2,
    "pending_activities": 5,
    "total_pipeline_value": 437000.0,
    "won_value": 123000.0,
    "pending_registrations": 0
  },
  "lead_status_distribution": [
    { "label": "New", "count": 1, "value": 120000.0 }
  ],
  "business_sector_distribution": [
    { "label": "Technology", "count": 2, "value": 0.0 }
  ],
  "recent_businesses": [],
  "recent_leads": [],
  "upcoming_activities": []
}
```
> Note: `total_pipeline_value` sums `estimated_value` across all leads where `status != 'Lost'`. For non-admins, `pending_registrations` is always `0` and businesses/contacts are scoped to those linked to the user's assigned leads or activities.

### `GET /api/meta/options`
- **Auth:** Required
- **Response `200` (`MetadataOptionsResponse`):** Returns all dropdown lists (`business_sizes`, `business_statuses`, `contact_types`, `lead_sources`, `lead_statuses`, `lead_priorities`, `activity_types`, `activity_statuses`, `user_roles`, plus sorted unions of default + database-distinct `municipalities` and `sectors`).

---

## 7. Businesses Module (`/api/businesses` — 5 Endpoints)

| Method | URL | Auth | Params / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/businesses` | Authenticated | Query: `search`, `municipality`, `sector`, `size`, `status`, `sort_by` (`name`, `sector`, `size`, `municipality`, `status`, `created_at`, `updated_at`), `sort_order` (`asc`/`desc`, default `desc`), `page`, `page_size` | `200` `PaginatedResponse[BusinessResponse]` |
| `GET` | `/api/businesses/{business_id}` | Authenticated | Path: `business_id` (`int`) | `200` `BusinessDetailResponse` (includes `contacts[]`, `leads[]`, `activities[]`; non-admins see only their assigned leads/activities) |
| `POST` | `/api/businesses` | Authenticated | Body: `BusinessCreate` | `201` `BusinessResponse` (`409` duplicate `registration_number`) |
| `PUT` | `/api/businesses/{business_id}` | Authenticated | Path: `business_id`; Body: `BusinessUpdate` (partial) | `200` `BusinessResponse` (`404`/`409`) |
| `DELETE` | `/api/businesses/{business_id}` | **Admin only** | Path: `business_id` | `204 No Content` (cascades delete to linked contacts and leads; sets `activities.business_id = NULL`) |

**Example `POST /api/businesses` request body:**
```json
{
  "name": "Example Advisory Group",
  "registration_number": "EX-REG-2001",
  "sector": "Consulting",
  "size": "Medium",
  "municipality": "Center",
  "address": "100 Main Street",
  "email": "info@example.com",
  "phone": "+1 555-0199",
  "website": "https://example.com",
  "description": "Strategic consulting client.",
  "status": "Active"
}
```
Required fields: `name`, `sector`. Optional defaults: `size="Small"`, `status="Active"`.

---

## 8. Contacts Module (`/api/contacts` — 5 Endpoints)

| Method | URL | Auth | Params / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/contacts` | Authenticated | Query: `search`, `business_id`, `contact_type`, `sort_by` (`first_name`, `last_name`, `email`, `contact_type`, `created_at`, `updated_at`), `sort_order` (default `desc`), `page`, `page_size` | `200` `PaginatedResponse[ContactResponse]` |
| `GET` | `/api/contacts/{contact_id}` | Authenticated | Path: `contact_id` (`int`) | `200` `ContactDetailResponse` (includes `business`, `leads[]`, `activities[]`; non-admins see only assigned leads/activities) |
| `POST` | `/api/contacts` | Authenticated | Body: `ContactCreate` | `201` `ContactResponse` (`400` if `business_id` missing) |
| `PUT` | `/api/contacts/{contact_id}` | Authenticated | Path: `contact_id`; Body: `ContactUpdate` (partial) | `200` `ContactResponse` (`404`/`400`) |
| `DELETE` | `/api/contacts/{contact_id}` | **Admin only** | Path: `contact_id` | `204 No Content` (sets `leads.contact_id` and `activities.contact_id` to `NULL`) |

**Example `POST /api/contacts` request body:**
```json
{
  "first_name": "Alex",
  "last_name": "Example",
  "email": "alex@example.com",
  "phone": "+1 555-0144",
  "position": "Operations Director",
  "business_id": 1,
  "contact_type": "Decision Maker",
  "notes": "Primary point of contact."
}
```
Required fields: `first_name`, `last_name`, `business_id`. Default: `contact_type="Primary"`.

---

## 9. Leads Module (`/api/leads` — 5 Endpoints)

| Method | URL | Auth | Params / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/leads` | Authenticated (scoped) | Query: `search`, `status`, `source`, `priority`, `business_id`, `assigned_user_id` (admin filter only), `sort_by` (`title`, `status`, `priority`, `source`, `estimated_value`, `next_follow_up_date`, `created_at`, `updated_at`), `sort_order` (default `desc`), `page`, `page_size` | `200` `PaginatedResponse[LeadResponse]` |
| `GET` | `/api/leads/{lead_id}` | Authenticated (owner/admin) | Path: `lead_id` (`int`) | `200` `LeadDetailResponse` (includes `business`, `contact`, `assigned_user`, `activities[]`) |
| `POST` | `/api/leads` | Authenticated | Body: `LeadCreate` | `201` `LeadResponse` (non-admin auto-assigned to self; `403` if trying to assign to another user) |
| `PUT` | `/api/leads/{lead_id}` | Authenticated (owner/admin) | Path: `lead_id`; Body: `LeadUpdate` (partial) | `200` `LeadResponse` (`403` if non-admin attempts reassignment; `404` if not owner) |
| `DELETE` | `/api/leads/{lead_id}` | **Admin only** | Path: `lead_id` | `204 No Content` (sets `activities.lead_id = NULL`) |

**Example `POST /api/leads` request body:**
```json
{
  "title": "Annual Advisory Engagement",
  "business_id": 1,
  "contact_id": 1,
  "source": "Referral",
  "status": "Qualified",
  "priority": "High",
  "estimated_value": 25000.00,
  "assigned_user_id": 1,
  "description": "Scope includes quarterly process reviews.",
  "next_follow_up_date": "2027-01-15"
}
```
Required fields: `title`, `business_id`. Defaults: `source="Website"`, `status="New"`, `priority="Medium"`, `estimated_value=0.00`.

---

## 10. Activities Module (`/api/activities` — 5 Endpoints)

| Method | URL | Auth | Params / Body | Response |
| --- | --- | --- | --- | --- |
| `GET` | `/api/activities` | Authenticated (scoped) | Query: `search`, `activity_type`, `status`, `business_id`, `contact_id`, `lead_id`, `upcoming_only` (`bool`), `sort_by` (`title`, `activity_type`, `status`, `activity_date`, `due_date`, `created_at`), `sort_order` (default `asc`), `page`, `page_size` | `200` `PaginatedResponse[ActivityResponse]` |
| `GET` | `/api/activities/{activity_id}` | Authenticated (owner/admin) | Path: `activity_id` (`int`) | `200` `ActivityResponse` |
| `POST` | `/api/activities` | Authenticated | Body: `ActivityCreate` | `201` `ActivityResponse` (non-admin auto-assigned to self; auto-resolves `business_id` from `lead_id`/`contact_id` if omitted) |
| `PUT` | `/api/activities/{activity_id}` | Authenticated (owner/admin) | Path: `activity_id`; Body: `ActivityUpdate` (partial) | `200` `ActivityResponse` (`403` if non-admin attempts reassignment; `404` if not owner) |
| `DELETE` | `/api/activities/{activity_id}` | Authenticated (owner/admin) | Path: `activity_id` | `204 No Content` |

**Example `POST /api/activities` request body:**
```json
{
  "activity_type": "Meeting",
  "title": "Proposal review call",
  "description": "Walk through project milestones and pricing.",
  "business_id": 1,
  "contact_id": 1,
  "lead_id": 1,
  "assigned_user_id": 1,
  "activity_date": "2027-01-10T10:00:00Z",
  "due_date": "2027-01-12T15:00:00Z",
  "status": "Pending"
}
```
Required fields: `activity_type`, `title`. Default: `status="Pending"`.
