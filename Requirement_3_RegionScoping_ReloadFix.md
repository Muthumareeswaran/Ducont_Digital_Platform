# Ducont Digital Platform — Requirement 3
## Region-Based Data Scoping + Page Reload Bug Fix
### Claude Code Processing Document

---

## STATUS CHECKPOINT

**Requirement 1:** ✅ COMPLETED — RBAC Login + Role-based Menu
**Requirement 2:** ✅ COMPLETED — Multi-designation, Multi-company/Region context selection
**Requirement 3:** 🔄 IN PROGRESS — This document

**Touch Policy:**
- This requirement is a **LOGIC REDEFINITION**, not a UI rebuild
- Do NOT change any screen layout, component structure, or styling
- Only change: data-fetch functions, API query layers, session rehydration, and global context propagation
- The P&L region filter tabs (already working in Image 2) are the reference — apply the same pattern globally

---

## 1. Problem Analysis

### 1.1 Current Behaviour (Broken)
- After login + context selection, `activeRegionId` and `activeCompanyId` exist in session
- BUT individual screens (Dashboard, Employee Master, Transactions, etc.) fetch data WITHOUT applying the active region/company as a filter
- Result: screens show ALL regions' data merged together (Management Dashboard shows combined totals)
- Company-level breakdowns show **$NaN** because region-split aggregation query receives undefined region values

### 1.2 Current Behaviour — Reload Bug
- On page reload, the frontend re-mounts before the session/auth API call completes
- Components render with `null` or `undefined` data immediately
- Numbers display as `$NaN`, counts show `0`, tables show empty
- Root cause: no "session loading" guard — components do not wait for session rehydration

### 1.3 What Already Works (DO NOT CHANGE)
- P&L screen region tabs (ME / USA / IND / Overall) — this is the reference implementation
- Role dropdown showing `role · designation` format
- Navbar context indicator (`FSM-IND · IND Switch`)
- Context selection screen post-login

---

## 2. Requirement: Region-Based Data Scoping

### 2.1 Core Rule

```
Every data query in the application must be filtered by:
  activeCompanyId  (from session context)
  activeRegionId   (from session context)

EXCEPTION: Management role with company_ids = "all" and region_ids = "all"
  → Show aggregated data across all companies and regions
  → Region tabs become navigation filters (not access restrictions)
```

### 2.2 Scope of Affected Screens

| Screen | Current State | Required Change |
|--------|--------------|-----------------|
| Management Dashboard | Shows all regions merged, $NaN on company cards | Filter by activeRegion OR show per-region breakdown |
| Finance Dashboard | Likely unfiltered | Apply activeCompanyId + activeRegionId filter |
| P&L Report | ✅ Already has region tabs (working) | No change needed — just ensure activeRegionId pre-selects the tab |
| Transaction Master | Unknown if filtered | Apply activeCompanyId + activeRegionId filter |
| Expense Entry | Unknown if filtered | Apply activeCompanyId + activeRegionId filter |
| Invoice & Billing | Unknown if filtered | Apply activeCompanyId + activeRegionId filter |
| Sales Contract | Unknown if filtered | Apply activeCompanyId + activeRegionId filter |
| Employee Master | Shows 39 "across all companies" | Filter by activeCompanyId + activeRegionId |
| HR Dashboard | Unknown if filtered | Apply activeCompanyId + activeRegionId filter |
| Admin Dashboard | Project/Customer counts unfiltered | Apply activeCompanyId + activeRegionId filter |

### 2.3 Implementation Pattern

**DO NOT** add individual region filter logic to each screen component.
**DO** create one central context/hook that all screens consume.

```javascript
// Pattern: Global context hook (add this, do not rewrite existing hooks)
// File: hooks/useRegionContext.js (CREATE NEW)

export function useRegionContext() {
  const { activeCompanyId, activeRegionId } = useSession();
  return {
    companyId: activeCompanyId,
    regionId: activeRegionId,
    queryParams: `?companyId=${activeCompanyId}&regionId=${activeRegionId}`,
    isAllRegions: activeRegionId === 'all',
    isAllCompanies: activeCompanyId === 'all'
  };
}
```

All existing data-fetch calls append `queryParams` from this hook — no per-screen logic rewrite needed.

### 2.4 Backend API Filter Layer

Add a **single middleware** that extracts and validates region/company from every request:

```javascript
// middleware/regionScope.js (CREATE NEW)

function regionScopeMiddleware(req, res, next) {
  const { companyId, regionId } = req.query;
  const session = req.session.user;

  // Skip scope check for management 'all' users
  if (session.activeCompanyId === 'all' && session.activeRegionId === 'all') {
    req.scopeAll = true;
    return next();
  }

  // Validate requested scope is within user's allowed scope
  const allowedCompanies = session.companyIds;
  const allowedRegions   = session.regionIds;

  if (companyId && !allowedCompanies.includes(Number(companyId))) {
    return res.status(403).json({ error: 'Company not in user scope' });
  }
  if (regionId && !allowedRegions.includes(regionId)) {
    return res.status(403).json({ error: 'Region not in user scope' });
  }

  req.activeCompanyId = companyId || session.activeCompanyId;
  req.activeRegionId  = regionId  || session.activeRegionId;
  next();
}
```

Apply this middleware to ALL data routes (not auth routes).

### 2.5 SQL Query Pattern Change

Every data-fetch query must add a WHERE clause using `req.activeCompanyId` and `req.activeRegionId`:

```sql
-- BEFORE (unscoped — this is the current broken pattern)
SELECT * FROM transactions;

-- AFTER (scoped)
SELECT * FROM transactions
WHERE
  (company_id = $1 OR $1 = 'all')
  AND (region_id = $2 OR $2 = 'all');
```

The `OR $1 = 'all'` pattern handles Management role gracefully without special-casing every query.

### 2.6 P&L Screen — Pre-select Active Region Tab

The P&L screen already has region tabs. Only change needed:

```javascript
// In P&L component — find the initial tab state setter and change default from 'ME' to:
const { regionId } = useRegionContext();
const [activeTab, setActiveTab] = useState(regionId || 'ME');
```

This ensures the active region from login context pre-selects the correct tab automatically.

### 2.7 Management Dashboard — Fix $NaN

The $NaN issue on company cards is caused by the revenue aggregation receiving `undefined` region.

```javascript
// Current broken fetch (approximate):
fetch(`/api/dashboard/company-summary`)  // no region param → SQL returns NaN on division

// Fixed fetch:
fetch(`/api/dashboard/company-summary?companyId=${companyId}&regionId=${regionId}`)
```

The Management role has `region_ids = "all"` so regionId will be `"all"` → the `OR $2 = 'all'` SQL pattern returns all-region data correctly, resolving NaN.

---

## 3. Bug Fix: Page Reload Shows 0 / NaN

### 3.1 Root Cause

```
Timeline (broken):
T=0ms  Page loads → React mounts components
T=1ms  Components call data APIs immediately
T=5ms  Session API call starts
T=50ms Session returns { activeCompanyId, activeRegionId }
T=51ms Data APIs already fired with undefined context → return empty/NaN
```

### 3.2 Fix: Session Loading Guard

Add a loading state to the root app that blocks data renders until session is confirmed:

```javascript
// In root App component or AuthProvider (MODIFY existing auth provider only)

const [sessionReady, setSessionReady] = useState(false);

useEffect(() => {
  // Re-hydrate session from server on mount
  fetch('/api/auth/me')
    .then(res => res.json())
    .then(data => {
      if (data.user) {
        setSessionUser(data.user);   // restore full session object
      }
    })
    .finally(() => {
      setSessionReady(true);         // unblock render regardless of result
    });
}, []);

// In render:
if (!sessionReady) return <FullPageLoader />;  // block ALL screen renders
```

### 3.3 New Endpoint Required

```
GET /api/auth/me
Headers: session cookie / bearer token
Response (authenticated):
{
  "user": { ...full session object with activeCompanyId, activeRegionId, roleDesignations... }
}
Response (unauthenticated):
{ "user": null }
```

This endpoint reads the current session and returns it — no DB query needed if session is still valid.

### 3.4 FullPageLoader Component (CREATE NEW — minimal)

```javascript
// components/FullPageLoader.jsx
export function FullPageLoader() {
  return (
    <div style={{ display:'flex', alignItems:'center', justifyContent:'center', height:'100vh' }}>
      <span>Loading...</span>
    </div>
  );
}
```

Style to match existing app loader if one exists. If an existing spinner/loader component exists, USE THAT instead of creating new.

---

## 4. Database Changes (If Required)

### 4.1 Check Existing Tables for Region Column

Before writing any query change, verify:

```sql
-- Check if transactions table has region_id column
SELECT column_name FROM information_schema.columns
WHERE table_name = 'transactions' AND column_name = 'region_id';

-- Same for: expenses, invoices, contracts, employees, projects, customers
```

### 4.2 If region_id Column Missing — Add It

```sql
-- Only run if column does not exist (check first)
ALTER TABLE transactions  ADD COLUMN IF NOT EXISTS region_id  VARCHAR(20) REFERENCES regions(region_id);
ALTER TABLE transactions  ADD COLUMN IF NOT EXISTS company_id INT REFERENCES companies(company_id);

ALTER TABLE expenses      ADD COLUMN IF NOT EXISTS region_id  VARCHAR(20) REFERENCES regions(region_id);
ALTER TABLE expenses      ADD COLUMN IF NOT EXISTS company_id INT REFERENCES companies(company_id);

ALTER TABLE invoices      ADD COLUMN IF NOT EXISTS region_id  VARCHAR(20) REFERENCES regions(region_id);
ALTER TABLE invoices      ADD COLUMN IF NOT EXISTS company_id INT REFERENCES companies(company_id);

ALTER TABLE contracts     ADD COLUMN IF NOT EXISTS region_id  VARCHAR(20) REFERENCES regions(region_id);
ALTER TABLE contracts     ADD COLUMN IF NOT EXISTS company_id INT REFERENCES companies(company_id);

-- employees may already have region from Req 2 — check first
ALTER TABLE employees     ADD COLUMN IF NOT EXISTS region_id  VARCHAR(20) REFERENCES regions(region_id);
```

### 4.3 No Data Seeding Required

Existing records without `region_id` will default to NULL. The `OR $2 = 'all'` query pattern handles NULL safely — no backfill migration needed for existing data.

---

## 5. Files Expected to Change

| File/Area | Change Type | Description |
|-----------|-------------|-------------|
| `hooks/useRegionContext.js` | CREATE | Central region context hook |
| `middleware/regionScope.js` | CREATE | Backend region/company validation middleware |
| `AuthProvider` or root `App` component | MODIFY (minimal) | Add `sessionReady` guard + `useEffect` for `/api/auth/me` |
| `components/FullPageLoader.jsx` | CREATE (if no existing loader) | Blank loading screen shown during session rehydration |
| `routes/auth.js` (or equivalent) | MODIFY (append) | Add `GET /api/auth/me` endpoint |
| All data-fetch API routes | MODIFY (query layer only) | Append `regionScopeMiddleware` + add WHERE clause |
| `pages/PLReport` component | MODIFY (1 line) | Pre-select region tab from `useRegionContext()` |
| `api/dashboard/company-summary` | MODIFY (query only) | Pass regionId/companyId params — fixes $NaN |

---

## 6. Do NOT Touch

- Any screen component layout or JSX structure
- Any CSS / Tailwind classes
- Sidebar menu rendering (Requirement 1)
- Role dropdown (Requirement 2)
- Context selection screen (Requirement 2)
- Navbar context indicator (Requirement 2)
- P&L region tab UI (already working — only pre-select logic change)
- Login screen

---

## 7. Acceptance Criteria

- [ ] On reload, no screen shows $NaN, $0, or empty tables while data exists
- [ ] On reload, the correct user session (including activeCompanyId + activeRegionId) is restored without re-login
- [ ] Finance Manager logged in as FSM-IND sees only IND-region transactions, expenses, and invoices
- [ ] Finance Manager logged in as FSM-ME sees only ME-region data
- [ ] Employee Master shows headcount for active company + region only (not "39 across all companies")
- [ ] Management role (region_ids = "all") continues to see all-region aggregated data
- [ ] Management Dashboard company cards show correct Revenue and Net Margin (no $NaN)
- [ ] P&L Report auto-selects the region tab matching the user's active region on load
- [ ] Switching context (company/region) via navbar "Switch" updates all screen data immediately
- [ ] Backend returns 403 if a user requests data for a company/region outside their allowed scope
- [ ] All Requirement 1 and Requirement 2 functionality continues to work unchanged

---

*Document Version: 3.0 | Requirement 3 | Ducont Digital Platform*
