# Ducont Digital Platform — Requirement 4
## Bulk Excel Upload + Menu Master Screen
### Claude Code Processing Document

---

## STATUS CHECKPOINT

**Requirement 1:** ✅ COMPLETED — RBAC Login + Role-based Menu
**Requirement 2:** ✅ COMPLETED — Multi-designation, Multi-company/Region context selection
**Requirement 3:** ✅ WORKING (partially verified) — Region restriction active on Sales Contracts and P&L
**Requirement 4:** 🔄 IN PROGRESS — This document

**Touch Policy:** ADDITIVE ONLY — Do not modify any existing screen, component, or logic unless explicitly stated below.

---

## PART A — BULK EXCEL UPLOAD

---

## A.1 Scope — Which Screens Get Upload Feature

Apply the Mass Upload / Bulk Upload button to ALL screens that already have a list/table view:

| Screen | Upload Button Label | Target DB Table | Existing Upload? |
|--------|-------------------|-----------------|------------------|
| Sales Contracts | ✅ Already exists ("Mass Upload") | contracts | YES — enhance existing |
| Revenue & Expense (Transaction Master) | Mass Upload | transactions | Check |
| Invoice & Billing | Mass Upload | invoices | Check |
| Expense Entry | Mass Upload | expenses | Check |
| Employee Master | Mass Upload | employees | Check |
| Customer Master | Mass Upload | customers | Check |
| Project Master | Mass Upload | projects | Check |

**Rule:** If a "Mass Upload" or upload button already exists on a screen (like Sales Contracts) — enhance it with the new unified upload flow below. If it does not exist — add the button in the same position as Sales Contracts (top-right, next to "New [Item]" button).

---

## A.2 Upload Flow — Step by Step

```
User clicks "Mass Upload"
  → Modal opens (Step 1: Download Template)
  → User downloads pre-built Excel template for that screen
  → User fills template and re-uploads the file
  → (Step 2: Preview) System parses Excel, shows preview table
  → User reviews, sees validation errors highlighted in red
  → User clicks "Confirm Upload"
  → (Step 3: Insert) Data inserted into DB row by row
  → Success count + error count shown
  → Modal closes → screen data refreshes automatically
```

---

## A.3 Upload Modal — 3-Step UI

### Step 1 — Template Download

```
┌─────────────────────────────────────────────────┐
│  Mass Upload — Sales Contracts          [×]      │
│                                                  │
│  Step 1 of 3 · Download Template                 │
│                                                  │
│  ┌─────────────────────────────────────────┐     │
│  │  📄 Download Excel Template             │     │
│  │  Pre-filled with required columns       │     │
│  │  and example row                        │     │
│  └─────────────────────────────────────────┘     │
│                                                  │
│  Then fill your data and upload below:           │
│                                                  │
│  ┌──────────────────────────────────────────┐    │
│  │  Drag & drop your Excel file here        │    │
│  │  or click to browse   (.xlsx, .xls only) │    │
│  └──────────────────────────────────────────┘    │
│                                                  │
│                          [Cancel]  [Next →]      │
└─────────────────────────────────────────────────┘
```

### Step 2 — Preview & Validation

```
┌─────────────────────────────────────────────────┐
│  Mass Upload — Sales Contracts          [×]      │
│  Step 2 of 3 · Review Data                       │
│                                                  │
│  ✅ 8 rows ready   ⚠️ 2 rows have errors          │
│                                                  │
│  Contract No | Customer | Company | LOB | Value  │
│  CON-2025-010  TechCorp   FSM(US)  Prod  200,000 │
│  CON-2025-011  ──────── ← MISSING ──────── ⚠️   │
│  ...                                             │
│                                                  │
│  ⚠️ Error rows will be skipped.                  │
│  Download error report?  [Download Errors]       │
│                                                  │
│         [← Back]  [Confirm Upload (8 rows)]      │
└─────────────────────────────────────────────────┘
```

### Step 3 — Result

```
┌─────────────────────────────────────────────────┐
│  Upload Complete                        [×]      │
│                                                  │
│  ✅ 8 rows inserted successfully                 │
│  ❌ 2 rows skipped (download error report)       │
│                                                  │
│                              [Done]              │
└─────────────────────────────────────────────────┘
```

---

## A.4 Excel Template Structure Per Screen

### Template Rules (apply to all):
- Row 1: Column headers (bold, locked — user cannot change header names)
- Row 2: Example data row (greyed out — user deletes before uploading)
- All required fields marked with * in header
- Template filename: `[ScreenName]_Upload_Template.xlsx`

### Sales Contracts Template Columns:

```
Contract No* | Customer Name* | Company* | LOB* | Start Date* (YYYY-MM-DD)
| End Date* (YYYY-MM-DD) | Value* | Currency | Status* (active/draft/expired)
| Notes
```

### Transactions (Revenue & Expense) Template Columns:

```
Date* (YYYY-MM-DD) | Type* (income/expense) | Category* | Sub-Category
| Amount* | Currency* | Description | Project Code | Reference No
```

### Invoices Template Columns:

```
Invoice No* | Customer Name* | Company* | Project Code | Invoice Date* (YYYY-MM-DD)
| Due Date* (YYYY-MM-DD) | Amount* | Currency* | Tax % | Status* (draft/sent/paid/overdue)
```

### Expenses Template Columns:

```
Date* (YYYY-MM-DD) | Category* | Sub-Category | Vendor | Amount* | Currency*
| Approved By | Receipt Reference | Notes
```

### Employees Template Columns:

```
Employee ID | Full Name* | Email* | Department* | Designation* | Role*
| Company* | Region* | Join Date* (YYYY-MM-DD) | Status* (active/inactive)
```

### Customers Template Columns:

```
Customer Name* | Contact Person | Email | Phone | Type (B2B/B2C)
| Country* | Region* | Status* (active/inactive)
```

### Projects Template Columns:

```
Project Code* | Project Name* | Customer Name* | Company* | Start Date* (YYYY-MM-DD)
| End Date | Budget | Currency | Status* (active/on-hold/completed)
```

---

## A.5 Backend Upload Endpoint

### Single unified endpoint for all screens:

```
POST /api/upload/bulk
Headers:
  X-Company-Id: {activeCompanyId}
  X-Region-Id: {activeRegionId}
  Content-Type: multipart/form-data

Body:
  file: [Excel file]
  module: "contracts" | "transactions" | "invoices" | "expenses"
           | "employees" | "customers" | "projects"
```

### Backend Processing Logic (PHP):

```php
// backend/modules/upload.php (CREATE NEW)

// 1. Receive file + module param
// 2. Parse Excel using PhpSpreadsheet:
//    composer require phpoffice/phpspreadsheet
// 3. Map columns to DB fields using $column_map[$module]
// 4. Validate each row:
//    - Required fields present
//    - Date format valid (YYYY-MM-DD)
//    - Amount is numeric
//    - Status value is in allowed list
//    - Foreign keys exist (customer name → customers table, company → companies table)
// 5. Insert valid rows, collect errors
// 6. Return:
{
  "success": true,
  "inserted": 8,
  "skipped": 2,
  "errors": [
    { "row": 3, "field": "Customer Name", "error": "Customer not found in master" },
    { "row": 7, "field": "Amount", "error": "Must be a number" }
  ]
}
```

### Column Map (PHP array):

```php
$column_map = [
  'contracts' => [
    'Contract No'   => 'contract_no',
    'Customer Name' => 'customer_id',   // lookup by name → get ID
    'Company'       => 'company_id',    // lookup by name → get ID
    'LOB'           => 'lob',
    'Start Date'    => 'start_date',
    'End Date'      => 'end_date',
    'Value'         => 'value',
    'Currency'      => 'currency',
    'Status'        => 'status',
    'Notes'         => 'notes',
  ],
  'transactions' => [ /* ... */ ],
  'invoices'     => [ /* ... */ ],
  'expenses'     => [ /* ... */ ],
  'employees'    => [ /* ... */ ],
  'customers'    => [ /* ... */ ],
  'projects'     => [ /* ... */ ],
];
```

---

## A.6 Template Download Endpoint

```
GET /api/upload/template?module=contracts
Response: Excel file download (Content-Disposition: attachment)
```

Backend generates the template dynamically using PhpSpreadsheet with:
- Headers from column_map
- One example row
- Bold + locked header row styling

---

## A.7 Frontend — Reusable Upload Component

Create ONE shared component used by all screens:

```typescript
// components/BulkUploadModal.tsx (CREATE NEW)

interface BulkUploadModalProps {
  module: 'contracts' | 'transactions' | 'invoices' | 'expenses'
          | 'employees' | 'customers' | 'projects';
  onSuccess: () => void;  // triggers React Query refetch on parent screen
  isOpen: boolean;
  onClose: () => void;
}
```

Each screen that needs upload passes its `module` string and an `onSuccess` callback that calls `queryClient.invalidateQueries([module])` to refresh the table.

---

## A.8 Context Enforcement on Upload

Uploaded rows must be tagged with active company + region:

```php
// In upload.php — after parsing each row, before insert:
$row['company_id'] = $GLOBALS['scope_company_id'];
$row['region_id']  = $GLOBALS['scope_region_id'];
// User cannot override company/region via the Excel file — these are forced from session
```

---

---

## PART B — MENU MASTER SCREEN

---

## B.1 Check First — Does Menu Master Exist?

Before building anything:

```
1. Check the existing sidebar for Admin role — is "Menu Master" listed?
2. Check backend/modules/ — is there a menumaster.php or menu.php?
3. Check the DB — does the role_menu_access table (created in Req 1) have data?
4. Report findings before writing any code.
```

---

## B.2 What Menu Master Must Show

Menu Master is the **admin control panel for RBAC**. It shows every role + designation combination and which screens they can see, with CRUD toggles.

### Screen Layout:

```
┌─────────────────────────────────────────────────────────────────────┐
│  Menu Master                                                         │
│  Configure screen visibility and permissions per role                │
│                                                                      │
│  Role: [Admin ▼]   Designation: [Admin Manager ▼]    [+ Add Row]    │
│                                                                      │
│  Screen Name         Visible   Create   Read   Update   Delete       │
│  ─────────────────────────────────────────────────────────────────  │
│  Dashboard            [✅]      [ ]     [✅]    [ ]      [ ]         │
│  Customer Master      [✅]      [✅]    [✅]    [✅]     [✅]         │
│  Company Master       [✅]      [✅]    [✅]    [✅]     [✅]         │
│  Project Master       [✅]      [✅]    [✅]    [✅]     [✅]         │
│  Menu Master          [✅]      [✅]    [✅]    [✅]     [✅]         │
│  Employee Master      [✅]      [✅]    [✅]    [✅]     [✅]         │
│  Transaction Master   [ ]       [ ]    [ ]     [ ]      [ ]         │
│  Sales Contracts      [ ]       [ ]    [ ]     [ ]      [ ]         │
│  ...                                                                 │
│                                                                      │
│                                          [Save Changes]              │
└─────────────────────────────────────────────────────────────────────┘
```

### Behaviour:
- Dropdown filters by Role → Designation combination
- Toggling "Visible" OFF automatically unchecks all CRUD for that row
- Toggling "Visible" ON auto-checks "Read" (minimum)
- "Save Changes" writes to `role_menu_access` table (from Requirement 1 schema)
- Changes take effect on next login or role switch (no immediate live push needed)

---

## B.3 All Screens to List in Menu Master

Populate with ALL screens in the application:

**Admin Screens:** Dashboard, Customer Master, Company Master, Project Master, Menu Master, Employee Master

**Finance Screens:** Dashboard, Revenue & Expense, Sales Contracts, Invoice & Billing, Expense Entry, P&L Report

**HR Screens:** Dashboard, Employee Master

**Management Screens:** Dashboard

---

## B.4 Backend Endpoints for Menu Master

```
GET  /api/menumaster?roleId=&designationId=
     → Returns all screens with current CRUD flags for that role+designation

PUT  /api/menumaster
     Body: { roleId, designationId, permissions: [ { menuId, visible, can_create, can_read, can_update, can_delete } ] }
     → Upserts into role_menu_access table

GET  /api/menumaster/screens
     → Returns full list of all screens (menus table) for populating the grid rows
```

---

## B.5 Add Menu Master to Admin Sidebar

If Menu Master is not in the sidebar under Admin role:

```
Add to role_menu_access:
  role = 'admin', designation = 'Admin Manager'   → Menu Master → CRUD: all true
  role = 'admin', designation = 'Admin Executive'  → Menu Master → visible: false (not accessible)
```

Add to the `menus` table if not present:

```sql
INSERT INTO menus (menu_name, route_path, icon, display_order)
VALUES ('Menu Master', '/dashboard/masters/menu', 'layout-grid', 6)
ON CONFLICT DO NOTHING;
```

---

## C. Files to Create / Modify

| File | Type | Description |
|------|------|-------------|
| `components/BulkUploadModal.tsx` | CREATE | Shared 3-step upload modal |
| `backend/modules/upload.php` | CREATE | Excel parse + validate + insert |
| `backend/modules/menumaster.php` | CREATE (if missing) | Menu Master CRUD API |
| `pages/MenuMaster.tsx` | CREATE (if missing) | Menu Master screen |
| Each screen with upload | MODIFY (1 line) | Wire `<BulkUploadModal module="x" />` |
| `menus` DB table | MODIFY (insert) | Add Menu Master row if missing |
| `role_menu_access` DB table | MODIFY (insert) | Add Menu Master permissions for Admin |
| `composer.json` | MODIFY | Add phpoffice/phpspreadsheet |

---

## D. Acceptance Criteria

### Bulk Upload:
- [ ] "Mass Upload" button exists on: Sales Contracts, Transactions, Invoices, Expenses, Employees, Customers, Projects
- [ ] Clicking it opens the 3-step modal (Download Template → Preview → Result)
- [ ] Template downloads as a valid .xlsx with correct headers and one example row
- [ ] Uploading filled template shows preview table with row count
- [ ] Invalid rows highlighted in red with field-level error message
- [ ] Confirmed rows inserted into correct DB table
- [ ] After upload, screen table refreshes automatically showing new data
- [ ] Uploaded rows are tagged with active companyId + regionId from session (user cannot override)
- [ ] Error rows can be downloaded as a report

### Menu Master:
- [ ] "Menu Master" appears in Admin Manager's sidebar
- [ ] Screen shows all screens in a grid with role+designation dropdown filter
- [ ] Toggling visibility and CRUD checkboxes and saving updates role_menu_access table
- [ ] Changes reflect on next login or role switch
- [ ] Admin Executive cannot see Menu Master (not in their permitted screens)

---

## E. Database Change Safety Rules

### E.1 Permission to Alter Schema

Claude Code **MAY** alter the SQL schema when required by this requirement (e.g. adding columns to support upload tracking, adding the `menus` row for Menu Master, adding upload audit columns). The following rules are non-negotiable:

| Allowed | Not Allowed |
|---------|-------------|
| `ADD COLUMN IF NOT EXISTS` | `DROP COLUMN` |
| `CREATE TABLE IF NOT EXISTS` | `DROP TABLE` |
| `INSERT ... ON CONFLICT DO NOTHING` | `TRUNCATE` |
| `ALTER COLUMN` to widen a type (e.g. VARCHAR(50) → VARCHAR(200)) | `ALTER COLUMN` to narrow or change type destructively |
| Adding indexes | Removing or renaming existing indexes |
| Renaming a NEW column before any data exists in it | Renaming an existing column that other code already references |

### E.2 Before Every Schema Change — Run Impact Check

Before executing any `ALTER TABLE` or `CREATE TABLE`, Claude Code must:

1. **Search the entire codebase** for every reference to that table name and column name:
   ```bash
   grep -r "table_name\|column_name" backend/ src/ --include="*.php" --include="*.ts" --include="*.tsx"
   ```

2. **List every file that references the affected table/column**

3. **Confirm the ALTER will not break any existing reference** — if it will, fix the reference in the same step (do not leave broken code and move on)

4. **Show the before/after schema** for approval before running

### E.3 Schema Change Rollback Plan

For every destructive or risky ALTER, Claude Code must write and show the rollback SQL alongside the forward migration:

```sql
-- FORWARD
ALTER TABLE contracts ADD COLUMN IF NOT EXISTS upload_batch_id UUID;

-- ROLLBACK (if needed)
ALTER TABLE contracts DROP COLUMN IF EXISTS upload_batch_id;
```

### E.4 New Columns Added by This Requirement

The following columns may be added to support bulk upload tracking. All use `IF NOT EXISTS` and are nullable so existing rows are unaffected:

```sql
-- Track which rows came from bulk upload (all tables that support upload)
ALTER TABLE contracts   ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE invoices    ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE expenses    ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE employees   ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE customers   ADD COLUMN IF NOT EXISTS upload_batch_id UUID;
ALTER TABLE projects    ADD COLUMN IF NOT EXISTS upload_batch_id UUID;

-- Upload audit log table (NEW — no existing dependencies)
CREATE TABLE IF NOT EXISTS upload_batches (
  batch_id      UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  module        VARCHAR(50) NOT NULL,  -- 'contracts', 'transactions', etc.
  uploaded_by   UUID REFERENCES users(id),
  company_id    INT,
  region_id     VARCHAR(20),
  total_rows    INT DEFAULT 0,
  inserted_rows INT DEFAULT 0,
  skipped_rows  INT DEFAULT 0,
  error_log     JSONB,
  uploaded_at   TIMESTAMP DEFAULT NOW()
);
```

### E.5 Foreign Key Lookups — Never Insert Orphan Rows

When Excel contains names (e.g. "Tech Corp USA") that must resolve to IDs (e.g. `customer_id = 7`), the backend must:

1. Look up the name in the master table first
2. If not found → mark that row as an error, skip insertion, do NOT create a dangling record
3. Never insert a row with a NULL foreign key where the column is NOT NULL in the schema

```php
// Pattern for all FK lookups in upload.php:
$customer = $db->query("SELECT id FROM customers WHERE name = ? LIMIT 1", [$row['Customer Name']]);
if (!$customer) {
    $errors[] = ['row' => $i, 'field' => 'Customer Name', 'error' => "'{$row['Customer Name']}' not found in Customer Master"];
    continue; // skip this row
}
$row['customer_id'] = $customer['id'];
```

---

## F. Zero-Error Delivery Standard

### F.1 Definition of "Done"

A step is only marked complete when ALL of the following are true:

- [ ] The feature works correctly in the browser (no console errors)
- [ ] The backend returns correct data (no PHP warnings, no 500 errors)
- [ ] All existing screens still load and function (no regression)
- [ ] The DB schema is consistent (no orphan rows, no broken FK constraints)
- [ ] TypeScript compiles with zero errors (`tsc --noEmit` passes)
- [ ] No `console.log` debug statements left in committed code

### F.2 Error Discovery Protocol

If Claude Code encounters ANY error during implementation:

```
STOP → Do not move to the next step
     → Identify the root cause (not just the symptom)
     → Show the exact error message in full
     → Propose minimum fix (least code change that resolves it)
     → Apply fix
     → Verify the fix resolved the error
     → THEN continue
```

**Do NOT:**
- Comment out broken code and move forward
- Add `try/catch` that silently swallows errors
- Use `// @ts-ignore` or `// eslint-disable` to hide type/lint errors
- Return hardcoded dummy data to fake a passing state

### F.3 Pre-Commit Checklist (Run Before Declaring Any Step Complete)

```bash
# 1. TypeScript check
npx tsc --noEmit

# 2. PHP syntax check on every modified PHP file
php -l backend/modules/upload.php
php -l backend/modules/menumaster.php
php -l backend/config.php

# 3. DB constraint check
SELECT conname, contype FROM pg_constraint WHERE conrelid = 'upload_batches'::regclass;

# 4. Verify no existing API routes broken
curl -s http://localhost:8080/api/auth/me -H "X-User-Id: test" | jq .
curl -s http://localhost:8080/api/contracts -H "X-Company-Id: 1" -H "X-Region-Id: USA" | jq .

# 5. Confirm no regressions on key screens
# Manually verify: Login → Context Selection → P&L Report → Sales Contracts → Menu Master
```

### F.4 Dependency Installation Errors

If `composer require phpoffice/phpspreadsheet` fails:

1. Show the exact error output
2. Check if the package is already present under a different name: `composer show | grep -i spread`
3. Try: `composer require phpoffice/phpspreadsheet --ignore-platform-reqs`
4. If still failing, report the exact error and wait for instruction — do NOT substitute with a CSV-only solution or a different library without approval

### F.5 Handling Conflicts With Existing Code

If any new code conflicts with existing working code from Requirements 1–3:

1. **Do NOT overwrite the existing working code**
2. Show both versions side by side
3. Explain the conflict clearly
4. Propose a merge strategy
5. Wait for approval before merging

---

## G. Updated Acceptance Criteria (Full List)

### Bulk Upload:
- [ ] "Mass Upload" button exists on all 7 screens listed in Section A.1
- [ ] Clicking it opens the 3-step modal (Download Template → Preview → Result)
- [ ] Template downloads as a valid .xlsx with correct headers and one example row
- [ ] Uploading filled template shows preview table with correct row count
- [ ] Invalid rows highlighted in red with field-level error message
- [ ] Valid rows inserted into correct DB table with correct FK resolution
- [ ] After upload, screen table refreshes automatically showing new rows
- [ ] Uploaded rows tagged with active companyId + regionId from session
- [ ] Error rows downloadable as a report
- [ ] Upload audit row written to `upload_batches` table for every upload attempt
- [ ] Zero PHP warnings or errors in server log during upload
- [ ] Zero TypeScript errors after wiring BulkUploadModal into all screens

### Menu Master:
- [ ] "Menu Master" appears in Admin Manager's sidebar
- [ ] Screen shows all screens in a grid with role+designation dropdown filter
- [ ] Toggling visibility OFF unchecks all CRUD automatically
- [ ] Toggling visibility ON auto-checks Read minimum
- [ ] Save updates role_menu_access table correctly
- [ ] Changes reflect on next login or role switch
- [ ] Admin Executive cannot access Menu Master

### Database Safety:
- [ ] All schema changes used `IF NOT EXISTS` — no data loss possible
- [ ] All existing FK relationships intact after schema changes
- [ ] No existing API queries broken by schema changes
- [ ] Rollback SQL written and shown for every ALTER run
- [ ] `upload_batches` table created and receives a row on every upload

### Zero-Error Standard:
- [ ] `npx tsc --noEmit` passes with 0 errors
- [ ] `php -l` passes on all modified PHP files
- [ ] Browser console shows 0 errors on all screens after implementation
- [ ] All screens from Requirements 1–3 still work correctly (no regression)

---

*Document Version: 4.1 | Requirement 4 (Updated with Safety & Zero-Error Rules) | Ducont Digital Platform*
