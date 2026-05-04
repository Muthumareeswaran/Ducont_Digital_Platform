# Ducont Digital Platform — Role-Based Access Control (RBAC) Enhancement
## Claude Code Processing Document

---

## 1. Project Context

**Application:** Ducont Digital Platform — Centralized Financial Management Web Application
**Base URL (Existing System):** `http://localhost:8080`
**Enhancement Type:** Role-Based Access Control (RBAC) layered onto existing application
**Existing Data Source:** Connected SQL database with Users, Roles, and Designations already populated

---

## 2. Problem Statement

The existing Ducont Digital Platform application (`http://localhost:8080/dashboard/masters/employee`) lacks role-based access control. All authenticated users currently see the same menu and screens regardless of their designation or role. The enhancement must:

- Restrict menu visibility and screen access based on the logged-in user's **role** and **designation**
- Support users with **multiple roles** via a role-switcher dropdown
- Dynamically re-render the **entire sidebar and main content area** when a role is switched
- Enforce **CRUD vs CR (Create/Read only)** permissions per designation level

---

## 3. Existing System Integration Points

### 3.1 Current Infrastructure
- **Frontend:** Existing web app at `http://localhost:8080`
- **Database:** SQL (already connected) — contains `users`, `roles`, `designations`, `user_roles` tables
- **Existing Dropdown:** A role-switcher dropdown already exists in the UI — needs to be enhanced to conditionally show only when the user has multiple roles

### 3.2 Key Existing Screens (Do Not Break)
- `GET /dashboard/masters/employee` — Employee Master screen (currently accessible to all)

---

## 4. Authentication & Session Requirements

### 4.1 Login Flow

```
User submits credentials
  → Validate against SQL users table
  → Fetch all roles assigned to this user (user_roles JOIN roles)
  → Fetch designation per role (user_roles JOIN designations)
  → Store in session: { userId, name, activeRole, activeDesignation, allRoles[] }
  → Redirect to role-appropriate dashboard
```

### 4.2 Session Object Shape

```json
{
  "userId": "string",
  "name": "string",
  "email": "string",
  "activeRole": "Admin | Finance | HR | Management",
  "activeDesignation": "Admin Manager | Admin Executive | Finance Manager | Finance Executive | HR Manager | HR Executive",
  "allRoles": [
    { "roleId": "string", "roleName": "string", "designationName": "string" }
  ]
}
```

### 4.3 Role Switcher Behaviour
- **Single role user:** Hide the role dropdown entirely
- **Multiple role user:** Show the dropdown listing all assigned roles
- On role switch:
  1. Update `activeRole` and `activeDesignation` in session
  2. Re-fetch permitted menu items for the new role
  3. Full sidebar re-render
  4. Redirect to the default landing screen of the newly selected role

---

## 5. Role & Designation Matrix

### 5.1 Overview Table

| Role | Designation | Access Level | CRUD Rights |
|------|------------|--------------|-------------|
| Admin | Admin Manager | Full | CRUD |
| Admin | Admin Executive | Partial | CR only (no Update/Delete) |
| Finance | Finance Manager | Full | CRUD |
| Finance | Finance Executive | Partial | CR only |
| HR | HR Manager | Full | CRUD |
| HR | HR Executive | Partial | CR only |
| Management | — | Read-only (Dashboard only) | R only |

---

## 6. Role Definitions & Screen Access

### 6.1 Admin Role

#### Admin Manager (Full Access — CRUD)
**Screens:**
- Dashboard
- Customer Master
- Company Master
- Project Master
- Menu Master *(Special: defines screen-to-role/designation mappings)*
- Employee Master *(Special: creates employees and assigns roles/screens)*

**Permissions:** Create, Read, Update, Delete on all above screens

#### Admin Executive (Partial Access — CR)
**Screens:**
- Customer Master
- Company Master
- Project Master
- Menu Master
- Employee Master
- Data Upload

**Excluded Screens:** Dashboard (no access)
**Permissions:** Create and Read only — no Update or Delete buttons/actions rendered

---

### 6.2 Finance Role

#### Finance Manager (Full Access — CRUD)
**Screens:**
- Dashboard
- Transaction Master (Revenue & Expenses)
- Sales Contract *(Service-based contracts)*
- Expense Entry
- Invoice & Billing *(Project-linked)*
- P&L Report *(Derived from: Transaction Master + Sales Contract + Invoice & Billing + Expense Entry)*
- Data Upload

**Permissions:** Create, Read, Update, Delete on all above screens

#### Finance Executive (Partial Access — CR)
**Screens:**
- Transaction Master
- Sales Contract
- Expense Entry
- Invoice & Billing
- P&L Report
- Data Upload

**Excluded Screens:** Dashboard (no access)
**Permissions:** Create and Read only — no Update or Delete buttons/actions rendered

---

### 6.3 HR Role

#### HR Manager (Full Access — CRUD)
**Screens:**
- Dashboard
- Employee Master
- Data Upload


**Permissions:** Create, Read, Update, Delete

#### HR Executive (Partial Access — CR)
**Screens:**
- Employee Master
- Data Upload


**Excluded Screens:** Dashboard (no access)
**Permissions:** Create and Read only

---

### 6.4 Management Role

#### (No Designation Levels)
**Screens:**
- Dashboard *(Consolidated — reads from ALL data sources: Finance, Admin, HR)*

**Permissions:** Read only — no create, edit, or delete actions
**Data Sources for Dashboard:**
- Finance data: Transactions, P&L, Invoices, Expenses
- Admin data: Projects, Customers, Companies
- HR data: Employee headcount, Manpower costs
- Data Upload


---

## 7. Menu Master Screen (Admin Only)

The Menu Master screen is the **configuration engine** for RBAC. It must allow Admin Managers to:

1. Define which screens are visible per Role
2. Define which screens are visible per Designation
3. Enable/disable CRUD operations per Role+Designation combination
4. Changes must reflect immediately on next login or role switch (no hardcoding)

### 7.1 Menu Master Data Model

```sql
-- Suggested schema additions
CREATE TABLE menus (
  menu_id       UUID PRIMARY KEY,
  menu_name     VARCHAR(100) NOT NULL,
  route_path    VARCHAR(200) NOT NULL,
  icon          VARCHAR(50),
  display_order INT
);

CREATE TABLE role_menu_access (
  access_id       UUID PRIMARY KEY,
  role_id         UUID REFERENCES roles(role_id),
  designation_id  UUID REFERENCES designations(designation_id),
  menu_id         UUID REFERENCES menus(menu_id),
  can_create      BOOLEAN DEFAULT FALSE,
  can_read        BOOLEAN DEFAULT TRUE,
  can_update      BOOLEAN DEFAULT FALSE,
  can_delete      BOOLEAN DEFAULT FALSE
);
```

---

## 8. Sidebar / Navigation Behaviour

### 8.1 Dynamic Menu Rendering Rules

```
On login / role switch:
  → Query role_menu_access WHERE role_id = activeRole AND designation_id = activeDesignation
  → Return only menus where can_read = TRUE
  → Render sidebar items in display_order
  → Pass permissions object to each screen component
```

### 8.2 Screen-Level Permission Enforcement

Each screen component receives a `permissions` prop:

```json
{
  "can_create": true,
  "can_read": true,
  "can_update": false,
  "can_delete": false
}
```

- **`can_create = false`:** Hide "Add New" / "Create" buttons
- **`can_update = false`:** Hide "Edit" buttons and disable inline editing
- **`can_delete = false`:** Hide "Delete" buttons and disable row deletion
- **`can_read = false`:** Screen is inaccessible — redirect to 403 / role default screen

---

## 9. Screen Specifications

### 9.1 Login Screen

**Fields:**
- Email / Username
- Password
- "Remember Me" checkbox (optional)
- Submit button

**Behaviour:**
- On success: redirect to the default screen for `activeRole` + `activeDesignation`
- On failure: show inline error (do not reveal whether email or password was wrong)
- If user has multiple roles: redirect to role-selection intermediate screen OR auto-select first role and show dropdown

---

### 9.2 Dashboard Screens

#### Admin Dashboard
- Summary widgets: Total Employees, Active Projects, Registered Customers, Companies

#### Finance Dashboard
- Summary widgets: Total Revenue (MTD/YTD), Total Expenses (MTD/YTD), P&L Snapshot, Pending Invoices, Top Cost Categories

#### HR Dashboard
- Summary widgets: Total Headcount, New Joiners (MTD), Attrition (MTD), Department-wise count

#### Management Dashboard (Consolidated)
- **All the above widgets combined**
- Cross-domain KPIs: Revenue per Employee, Cloud Cost % of Revenue, Manpower Cost % of Revenue
- Charts: Monthly P&L trend, Expense breakdown pie chart, Headcount trend

---

### 9.3 Employee Master

**Used by:** Admin Manager, Admin Executive, HR Manager, HR Executive

**Fields:**
- Employee ID (auto-generated)
- Full Name
- Email
- Department
- Designation (dropdown from `designations` table)
- Assigned Roles (multi-select from `roles` table)
- Reporting Manager
- Join Date
- Status (Active / Inactive)

**Admin-specific fields (visible to Admin role only):**
- Assign screen permissions (links to Menu Master)
- Set initial password / send invite

---

### 9.4 Transaction Master

**Used by:** Finance Manager, Finance Executive

**Tabs:**
1. Revenue Transactions
2. Expense Transactions

**Fields:**
- Transaction ID (auto)
- Date
- Type (Income / Expense)
- Category (dropdown)
- Amount
- Currency
- Project (optional link)
- Description
- Attached Document (file upload)
- Created By, Created At

---

### 9.5 Sales Contract

**Used by:** Finance Manager, Finance Executive

**Fields:**
- Contract ID (auto)
- Customer Name (from Customer Master)
- Contract Type (Fixed Price / Time & Material / Retainer)
- Start Date, End Date
- Contract Value
- Billing Frequency
- Linked Project
- Status (Draft / Active / Closed)
- Uploaded Contract PDF

---

### 9.6 Expense Entry

**Used by:** Finance Manager, Finance Executive

**Fields:**
- Expense ID (auto)
- Date
- Category (Cloud, Marketing, Manpower, Office, Other)
- Sub-category
- Vendor / Payee
- Amount
- Currency
- Approved By
- Receipt Upload
- Notes

---

### 9.7 Invoice & Billing

**Used by:** Finance Manager, Finance Executive

**Fields:**
- Invoice ID (auto)
- Invoice Date
- Due Date
- Customer (from Customer Master)
- Linked Project
- Line Items (description, quantity, unit price)
- Tax
- Total Amount
- Status (Draft / Sent / Paid / Overdue)
- Payment Received Date

---

### 9.8 P&L Report

**Used by:** Finance Manager, Finance Executive (read-only for Executive)

**Data Sources (auto-aggregated):**
- Revenue: Transaction Master (Income) + Sales Contracts + Invoices (Paid)
- Expenses: Transaction Master (Expense) + Expense Entry

**View Options:**
- Period filter: Monthly / Quarterly / Yearly / Custom Range
- Export to Excel / PDF

---

### 9.9 Master Screens (Admin Only)

| Screen | Key Fields |
|--------|-----------|
| Customer Master | Customer ID, Name, Contact, Type, Country, Status |
| Company Master | Company ID, Name, Registration No., Address, Logo |
| Project Master | Project ID, Name, Customer, Start/End Date, Budget, Status |
| Menu Master | Menu Item, Route, Role, Designation, CRUD toggles |

---

## 10. API Endpoint Requirements

### 10.1 Auth Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/login` | Authenticate user, return session + roles |
| POST | `/api/auth/logout` | Destroy session |
| POST | `/api/auth/switch-role` | Switch active role, return updated menu |

### 10.2 Menu/Permission Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/menu?roleId=&designationId=` | Return permitted menus for role+designation |
| GET | `/api/permissions?roleId=&designationId=&menuId=` | Return CRUD flags for a specific screen |

### 10.3 CRUD Endpoints (Per Module)

All modules follow REST convention:

```
GET    /api/{module}          → List (paginated)
POST   /api/{module}          → Create
GET    /api/{module}/:id      → Get by ID
PUT    /api/{module}/:id      → Update
DELETE /api/{module}/:id      → Delete
```

**Modules:** `employees`, `customers`, `companies`, `projects`, `menus`, `transactions`, `contracts`, `expenses`, `invoices`, `pl-report`

---

## 11. Security Requirements

- All API routes must validate session token
- Backend must re-validate permissions on every request (not just frontend hiding)
- Role switch must invalidate old permission context immediately
- Sensitive operations (Delete) must require confirmation prompt + re-check backend permission
- Passwords must be hashed (bcrypt or equivalent)
- SQL injection prevention on all query inputs

---

## 12. Technical Constraints & Notes

### 12.1 Do Not Break
- Existing route: `http://localhost:8080/dashboard/masters/employee` must remain accessible post-enhancement (with RBAC layer applied on top)
- Existing SQL database schema — add new tables only; do not drop or rename existing columns

### 12.2 Frontend Behaviour
- Role switch must NOT require full page reload — use client-side state management
- Sidebar must animate on role switch (slide out old menu, slide in new)
- Active menu item must be highlighted
- Breadcrumb must reflect current role + screen

### 12.3 Permission Enforcement — Dual Layer
```
Layer 1 (Frontend):   Hide/show UI elements based on permissions prop
Layer 2 (Backend):    Reject API calls that don't match user's actual permissions
```
Both layers are mandatory — frontend alone is not sufficient.

---

## 13. Out of Scope (This Sprint)

- Excel file upload and parsing (separate module)
- Manual transaction import (separate module)
- Notification system
- Audit log / activity trail
- Mobile responsive design

---

## 14. Acceptance Criteria

- [ ] Login screen authenticates against existing SQL users table
- [ ] Users with a single role see no role dropdown
- [ ] Users with multiple roles see a populated role dropdown
- [ ] Selecting a different role fully replaces the sidebar and screen context
- [ ] Admin Manager has full CRUD on all 6 Admin screens including Dashboard
- [ ] Admin Executive has CR-only on 5 screens (no Dashboard)
- [ ] Finance Manager has full CRUD on all 6 Finance screens including Dashboard
- [ ] Finance Executive has CR-only on 5 screens (no Dashboard)
- [ ] HR Manager has full CRUD on Dashboard + Employee Master
- [ ] HR Executive has CR-only on Employee Master (no Dashboard)
- [ ] Management role sees consolidated Dashboard with data from Finance + Admin + HR
- [ ] Menu Master screen allows Admin to define screen access per role/designation dynamically
- [ ] Backend rejects API calls that exceed the user's permission level
- [ ] Existing `/dashboard/masters/employee` route continues to function with RBAC applied

---

*Document Version: 1.0 | Prepared for Claude Code Processing*
