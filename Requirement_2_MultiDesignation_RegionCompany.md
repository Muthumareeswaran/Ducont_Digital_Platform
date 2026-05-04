# Ducont Digital Platform — Requirement 2
## Multi-Designation, Multi-Company & Multi-Region Context Selection
### Claude Code Processing Document

---

## STATUS CHECKPOINT

**Requirement 1:** ✅ COMPLETED — RBAC Login + Role-based Menu rendering working
**Requirement 2:** 🔄 IN PROGRESS — This document
**Touch Policy:** ADDITIVE ONLY — Do not modify anything built in Requirement 1 unless explicitly stated below

---

## 1. Current Database State (from existing users table)

```
Columns confirmed present:
email | full_name | password_hash | plain_password | role | designation
| company_ids | region_ids | active | created_at
```

**Problems with current structure:**
- `role` column is a single VARCHAR — cannot store multiple roles per user
- `designation` column is a single VARCHAR — cannot store multiple designations per user
- `company_ids` stores comma-separated values as a string (e.g. `"1,2,3,4"`) — not relational
- `region_ids` stores comma-separated values as a string (e.g. `"ME,IND,USA,APAC"`) — not relational

---

## 2. Database Schema Changes Required

### 2.1 What to Change in the Existing `users` Table

```sql
-- STEP 1: Remove single-value role and designation columns
-- Replace with junction tables (do NOT drop company_ids/region_ids yet — migrate data first)

ALTER TABLE users
  DROP COLUMN role,
  DROP COLUMN designation;
```

### 2.2 New Tables to Create

```sql
-- Roles lookup (if not already created in Requirement 1)
CREATE TABLE IF NOT EXISTS roles (
  role_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_name VARCHAR(50) UNIQUE NOT NULL  -- 'admin', 'finance', 'hr', 'management'
);

-- Designations lookup (if not already created in Requirement 1)
CREATE TABLE IF NOT EXISTS designations (
  designation_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  designation_name VARCHAR(100) UNIQUE NOT NULL
  -- 'Admin Manager', 'Admin Executive', 'Finance Manager',
  -- 'Finance Executive', 'HR Manager', 'HR Executive', 'Management'
);

-- Companies master table
CREATE TABLE IF NOT EXISTS companies (
  company_id   SERIAL PRIMARY KEY,
  company_name VARCHAR(150) NOT NULL,
  active       BOOLEAN DEFAULT TRUE
);

-- Regions master table
CREATE TABLE IF NOT EXISTS regions (
  region_id   VARCHAR(20) PRIMARY KEY,  -- 'ME', 'IND', 'USA', 'APAC'
  region_name VARCHAR(100) NOT NULL,
  active      BOOLEAN DEFAULT TRUE
);

-- USER ↔ ROLE ↔ DESIGNATION junction (one row per role+designation combo per user)
CREATE TABLE user_role_designations (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id        UUID NOT NULL REFERENCES roles(role_id),
  designation_id UUID NOT NULL REFERENCES designations(designation_id),
  UNIQUE (user_id, role_id, designation_id)
);

-- USER ↔ COMPANY junction
CREATE TABLE user_companies (
  user_id    UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  company_id INT  NOT NULL REFERENCES companies(company_id),
  PRIMARY KEY (user_id, company_id)
);

-- USER ↔ REGION junction
CREATE TABLE user_regions (
  user_id   UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  region_id VARCHAR(20) NOT NULL REFERENCES regions(region_id),
  PRIMARY KEY (user_id, region_id)
);
```

### 2.3 Seed Data Migration (from existing comma-separated values)

```sql
-- Insert roles
INSERT INTO roles (role_name) VALUES ('admin'),('finance'),('hr'),('management')
ON CONFLICT DO NOTHING;

-- Insert designations
INSERT INTO designations (designation_name) VALUES
  ('Admin Manager'),('Admin Executive'),('Finance Manager'),
  ('Finance Executive'),('HR Manager'),('HR Executive'),('Management')
ON CONFLICT DO NOTHING;

-- Insert companies (based on IDs seen in existing data: 1,2,3,4,5,8)
INSERT INTO companies (company_id, company_name) VALUES
  (1,'Company 1'),(2,'Company 2'),(3,'Company 3'),
  (4,'Company 4'),(5,'Company 5'),(8,'Company 8')
ON CONFLICT DO NOTHING;

-- Insert regions
INSERT INTO regions (region_id, region_name) VALUES
  ('ME','Middle East'),('IND','India'),
  ('USA','United States'),('APAC','Asia Pacific')
ON CONFLICT DO NOTHING;
```

### 2.4 Sample Data — Rows with Multiple Designations (Test Cases)

Update these users to have multiple designations to test the feature:

```sql
-- Example: Finance Manager who also acts as HR Executive
-- (shows multi-designation scenario)
INSERT INTO user_role_designations (user_id, role_id, designation_id)
SELECT
  u.id,
  r.role_id,
  d.designation_id
FROM users u
CROSS JOIN roles r
CROSS JOIN designations d
WHERE u.email = 'finance@ducont.com'
  AND r.role_name = 'finance'
  AND d.designation_name = 'Finance Manager';

INSERT INTO user_role_designations (user_id, role_id, designation_id)
SELECT u.id, r.role_id, d.designation_id
FROM users u
CROSS JOIN roles r
CROSS JOIN designations d
WHERE u.email = 'finance@ducont.com'
  AND r.role_name = 'hr'
  AND d.designation_name = 'HR Executive';

-- finance@ducont.com now has: Finance Manager + HR Executive
-- This user will see BOTH role options in the dropdown after login
```

---

## 3. Login Flow Enhancement (Post Requirement 1)

### 3.1 Updated Auth Query

Replace the existing login query with this expanded version:

```sql
SELECT
  u.id,
  u.email,
  u.full_name,
  -- All role+designation combos for this user
  json_agg(DISTINCT jsonb_build_object(
    'role_id',        r.role_id,
    'role_name',      r.role_name,
    'designation_id', d.designation_id,
    'designation_name', d.designation_name
  )) AS role_designations,
  -- All companies
  array_agg(DISTINCT uc.company_id) AS company_ids,
  -- All regions
  array_agg(DISTINCT ur.region_id)  AS region_ids
FROM users u
JOIN user_role_designations urd ON urd.user_id = u.id
JOIN roles r        ON r.role_id = urd.role_id
JOIN designations d ON d.designation_id = urd.designation_id
LEFT JOIN user_companies uc ON uc.user_id = u.id
LEFT JOIN user_regions   ur ON ur.user_id = u.id
WHERE u.email = $1
  AND u.active = TRUE
GROUP BY u.id, u.email, u.full_name;
```

### 3.2 Updated Session Object

```json
{
  "userId": "uuid",
  "name": "Finance Manager",
  "email": "finance@ducont.com",
  "roleDesignations": [
    { "roleId": "uuid", "roleName": "finance", "designationId": "uuid", "designationName": "Finance Manager" },
    { "roleId": "uuid", "roleName": "hr",      "designationId": "uuid", "designationName": "HR Executive" }
  ],
  "companyIds": [1, 2, 3, 4],
  "regionIds": ["ME", "IND", "USA", "APAC"],
  "activeRole": null,
  "activeDesignation": null,
  "activeCompanyId": null,
  "activeRegionId": null
}
```

---

## 4. Post-Login Context Selection Screen (NEW SCREEN)

### 4.1 Trigger Conditions

Show the Context Selection Screen **immediately after successful login** when:

| Condition | Show Screen? |
|-----------|-------------|
| 1 company AND 1 region | ❌ Skip — auto-select and go to dashboard |
| 1 company AND multiple regions | ✅ Show region selector only |
| Multiple companies AND 1 region | ✅ Show company selector only |
| Multiple companies AND multiple regions | ✅ Show both selectors |
| `company_ids = "all"` AND `region_ids = "all"` | ✅ Show all companies + all regions as options |

### 4.2 Screen Layout

```
┌─────────────────────────────────────────────────┐
│           Ducont Digital Platform                │
│          Welcome, [Full Name]                    │
│                                                  │
│  Select Your Work Context                        │
│                                                  │
│  Company                    Region               │
│  ┌──────────────────┐       ┌─────────────────┐  │
│  │ ○ Company 1      │       │ ○ Middle East   │  │
│  │ ○ Company 2      │       │ ○ India         │  │
│  │ ○ Company 3      │       │ ○ USA           │  │
│  │ ○ Company 4      │       │ ○ APAC          │  │
│  └──────────────────┘       └─────────────────┘  │
│                                                  │
│  [  Continue to Dashboard  ]  (disabled until    │
│                                both selected)    │
└─────────────────────────────────────────────────┘
```

### 4.3 Behaviour Rules

- **Both Company and Region must be selected** before "Continue" button becomes active
- If only one selector is shown (single company or single region), auto-select that value silently
- Selection is stored in session as `activeCompanyId` and `activeRegionId`
- **All subsequent API calls must include** `companyId` and `regionId` as filters
- User can change context later from a **"Switch Context"** option in the top navbar (same screen re-shown)

### 4.4 "Switch Context" in Navbar

Add a context indicator to the top navbar (do not change existing navbar structure — append only):

```
[Role Dropdown]  |  📍 Company 2 · IND  [Switch]
```

Clicking **Switch** reopens the Context Selection Screen with current selections pre-highlighted.

---

## 5. Updated API Endpoints

### 5.1 Auth — Login Response Change

`POST /api/auth/login`

**Response now includes:**
```json
{
  "token": "...",
  "user": { ...session object... },
  "requiresContextSelection": true,
  "availableCompanies": [
    { "company_id": 1, "company_name": "Company 1" },
    { "company_id": 2, "company_name": "Company 2" }
  ],
  "availableRegions": [
    { "region_id": "ME",  "region_name": "Middle East" },
    { "region_id": "IND", "region_name": "India" }
  ]
}
```

### 5.2 New Context Selection Endpoint

```
POST /api/auth/select-context
Body: { "companyId": 2, "regionId": "IND" }
Response: { "success": true, "redirectTo": "/dashboard" }
```

### 5.3 Switch Context Endpoint

```
POST /api/auth/switch-context
Body: { "companyId": 3, "regionId": "USA" }
Response: { "success": true }
```

### 5.4 All Existing Endpoints — Add Context Filtering

Every data-fetch endpoint must now accept and apply context filters:

```
GET /api/transactions?companyId=2&regionId=IND
GET /api/employees?companyId=2&regionId=IND
GET /api/invoices?companyId=2&regionId=IND
```

Backend middleware must validate that the requested `companyId` and `regionId` are in the user's allowed list. Reject with `403` if not.

---

## 6. Role Dropdown Enhancement (from Requirement 1)

The existing role dropdown must now show **Role + Designation** together:

```
Before (Req 1):    Finance
After  (Req 2):    Finance · Finance Manager
                   HR · HR Executive
```

Each dropdown item shows: `{roleName} · {designationName}`

On selection → update `activeRole`, `activeDesignation` in session → re-render sidebar.

---

## 7. Files Expected to Change

| File/Area | Change Type | Description |
|-----------|-------------|-------------|
| `migrations/` or `schema.sql` | ADD | New tables from Section 2.2 |
| `seed.sql` or `seeds/` | ADD | Seed data from Section 2.3 + 2.4 |
| `auth.controller.js` (or equivalent) | MODIFY | Updated login query from Section 3.1 |
| `session.js` (or equivalent) | MODIFY | Updated session shape from Section 3.2 |
| `ContextSelection` (new component) | ADD | New screen from Section 4.2 |
| `Navbar` component | MODIFY (append only) | Add context indicator from Section 4.4 |
| `RoleDropdown` component | MODIFY | Show Role · Designation format |
| API middleware | MODIFY | Add companyId + regionId validation |

---

## 8. Do NOT Touch

- Login screen UI (Requirement 1) — already working
- Sidebar menu rendering logic (Requirement 1) — already working
- CRUD permission enforcement (Requirement 1) — already working
- Any screen components (Employee Master, Transaction Master, etc.)
- Existing CSS / styling
- Any file not listed in Section 7 above

---

## 9. Acceptance Criteria

- [ ] `users` table no longer has single `role` and `designation` columns
- [ ] `user_role_designations`, `user_companies`, `user_regions` tables exist and are seeded
- [ ] At least one user (e.g. `finance@ducont.com`) has 2 role+designation rows in `user_role_designations`
- [ ] Login API returns `requiresContextSelection`, `availableCompanies`, `availableRegions`
- [ ] Context Selection Screen appears after login for users with multiple companies or regions
- [ ] Context Selection Screen is skipped (auto-navigate) for users with exactly 1 company + 1 region
- [ ] "Continue" button on Context Selection Screen is disabled until both Company and Region are chosen
- [ ] Selected context is stored in session as `activeCompanyId` + `activeRegionId`
- [ ] "Switch Context" option appears in navbar with current company · region label
- [ ] Clicking "Switch Context" reopens the selection screen with current values pre-selected
- [ ] Role dropdown shows `{roleName} · {designationName}` format
- [ ] All data API calls filter by `activeCompanyId` + `activeRegionId`
- [ ] Backend rejects API calls where requested companyId/regionId is not in user's allowed list
- [ ] All Requirement 1 functionality continues to work unchanged

---

*Document Version: 2.0 | Requirement 2 | Ducont Digital Platform*
