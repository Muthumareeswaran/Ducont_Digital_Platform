# Ducont Digital Platform — Requirement 8
## HR Role — Dashboard
### Claude Code Processing Document

---

## SELECTED REQUIREMENTS (Confirmed by User)

### KPIs Selected:
| # | Card |
|---|------|
| 1 | Total Employees (Active headcount) |
| 2 | New Joiners MTD |
| 3 | Attrition MTD |
| 5 | Departments count |
| 6 | Average Tenure |
| 7 | Total Manpower Cost |
| 9 | Total Companies |
| 10 | Total Customers |

### Charts Selected:
| # | Chart |
|---|-------|
| 3 | Monthly Joining vs Attrition — Grouped Bar (last 12 months) |
| 5 | Manpower Cost Trend — Area Chart (last 12 months) |
| 6 | P&L Summary — Simple table (last 6 months) |

---

## ABSOLUTE RULES

```
1. HR DASHBOARD ONLY — zero changes to Admin, Finance, Management screens
2. DO NOT modify or alter ANY existing table
3. DO NOT drop, rename, or truncate any existing table or column
4. New analysis table → CREATE TABLE IF NOT EXISTS (new file only)
5. New backend → backend/modules/hr_dashboard.php (NEW file only)
6. New frontend → src/pages/Dashboard/HRDashboard.tsx (NEW file only)
7. All data is REAL-TIME from existing tables + new analysis table
8. No chart library installation — use what is already installed
9. npx tsc --noEmit → 0 errors after every step
10. php -l on every new/modified PHP file
11. All other role screens must load correctly after every step
12. HR role = READ ONLY — no Add/Edit/Delete buttons anywhere on this dashboard
```

---

## PART 1 — DATABASE

### 1.1 Pre-Diagnostics — Run ALL First

```bash
# Show all existing tables
mysql -u root ddp -e "SHOW TABLES;"

# Check existing employee table structure
mysql -u root ddp -e "DESCRIBE employees;"

# Check companies and customers
mysql -u root ddp -e "DESCRIBE companies;"
mysql -u root ddp -e "DESCRIBE customers;"

# Check transactions/expenses for P&L summary
mysql -u root ddp -e "DESCRIBE transactions;"
mysql -u root ddp -e "DESCRIBE expenses;"

# Check what data exists
mysql -u root ddp -e "SELECT COUNT(*) as emp_count FROM employees WHERE status='active';"
mysql -u root ddp -e "SELECT department, COUNT(*) FROM employees GROUP BY department;"
mysql -u root ddp -e "SELECT COUNT(*) FROM companies WHERE status='active';"
mysql -u root ddp -e "SELECT COUNT(*) FROM customers WHERE status='active';"
```

Show ALL output. Wait for approval before creating any table.

---

### 1.2 New Analysis Table — `hr_monthly_snapshot`

This table stores a monthly snapshot used for:
- Joining vs Attrition trend (Chart 3)
- Manpower Cost trend (Chart 5)

It is populated by a scheduled process OR recalculated on dashboard load.

```sql
CREATE TABLE IF NOT EXISTS hr_monthly_snapshot (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  snapshot_month   DATE         NOT NULL
                   COMMENT 'First day of the month e.g. 2025-04-01',
  region           VARCHAR(20)  NOT NULL DEFAULT 'all'
                   COMMENT 'IND | UAE | SGP | USA | all',
  company_id       INT          NULL
                   REFERENCES companies(id) ON DELETE SET NULL,

  -- Headcount
  total_active     INT          NOT NULL DEFAULT 0
                   COMMENT 'Active employees at end of month',
  new_joiners      INT          NOT NULL DEFAULT 0
                   COMMENT 'Employees who joined in this month',
  attrition        INT          NOT NULL DEFAULT 0
                   COMMENT 'Employees who left in this month',

  -- Manpower cost
  total_manpower_cost  DECIMAL(15,2) NOT NULL DEFAULT 0.00
                       COMMENT 'Sum of monthly_salary for all active employees',
  currency             VARCHAR(10)   NOT NULL DEFAULT 'USD',

  -- Metadata
  calculated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                   ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_snapshot (snapshot_month, region, company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
COMMENT='Monthly HR metrics snapshot — auto-populated, read from hr dashboard';
```

### 1.3 New Analysis Table — `hr_pl_monthly`

This table stores monthly P&L summary for the HR dashboard Chart 6.
It reads from `transactions` and `expenses` tables — never modifies them.

```sql
CREATE TABLE IF NOT EXISTS hr_pl_monthly (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  pl_month       DATE         NOT NULL
                 COMMENT 'First day of month e.g. 2025-04-01',
  region         VARCHAR(20)  NOT NULL DEFAULT 'all',
  company_id     INT          NULL
                 REFERENCES companies(id) ON DELETE SET NULL,

  total_revenue  DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  total_expenses DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  net_margin     DECIMAL(15,2) GENERATED ALWAYS AS
                 (total_revenue - total_expenses) STORED,
  margin_percent DECIMAL(6,2)  NOT NULL DEFAULT 0.00,

  calculated_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP
                 ON UPDATE CURRENT_TIMESTAMP,

  UNIQUE KEY uq_pl (pl_month, region, company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
COMMENT='Monthly P&L summary for HR dashboard — sourced from transactions and expenses';
```

### 1.4 Populate Analysis Tables — Stored Procedure

Instead of a cron job, the backend recalculates snapshots on dashboard load if the current month's record is missing or stale (older than 1 hour).

```sql
DELIMITER $$

CREATE PROCEDURE IF NOT EXISTS sp_refresh_hr_snapshot(IN p_region VARCHAR(20))
BEGIN
  DECLARE v_month DATE;
  SET v_month = DATE_FORMAT(CURDATE(), '%Y-%m-01');

  -- ── hr_monthly_snapshot ──────────────────────────────────────────────────

  -- Total active this month
  INSERT INTO hr_monthly_snapshot
    (snapshot_month, region, total_active, new_joiners, attrition, total_manpower_cost)
  SELECT
    v_month,
    COALESCE(c.region, 'all')                             AS region,
    SUM(CASE WHEN e.status = 'active' THEN 1 ELSE 0 END) AS total_active,
    SUM(CASE WHEN e.status = 'active'
         AND DATE_FORMAT(e.join_date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')
         THEN 1 ELSE 0 END)                               AS new_joiners,
    SUM(CASE WHEN e.status = 'inactive'
         AND DATE_FORMAT(e.updated_at, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')
         THEN 1 ELSE 0 END)                               AS attrition,
    SUM(CASE WHEN e.status = 'active'
         THEN COALESCE(e.monthly_salary, 0) ELSE 0 END)   AS total_manpower_cost
  FROM employees e
  JOIN companies c ON c.id = e.company_id
  WHERE (p_region = 'all' OR c.region = p_region)
  GROUP BY c.region
  ON DUPLICATE KEY UPDATE
    total_active        = VALUES(total_active),
    new_joiners         = VALUES(new_joiners),
    attrition           = VALUES(attrition),
    total_manpower_cost = VALUES(total_manpower_cost),
    calculated_at       = NOW();

  -- ── hr_pl_monthly ─────────────────────────────────────────────────────────
  INSERT INTO hr_pl_monthly (pl_month, region, total_revenue, total_expenses, margin_percent)
  SELECT
    v_month,
    COALESCE(c.region, 'all')                                   AS region,
    COALESCE(SUM(CASE WHEN t.type='income'  THEN t.amount ELSE 0 END), 0) AS total_revenue,
    COALESCE(SUM(CASE WHEN t.type='expense' THEN t.amount ELSE 0 END), 0) AS total_expenses,
    CASE
      WHEN SUM(CASE WHEN t.type='income' THEN t.amount ELSE 0 END) > 0
      THEN ROUND(
        (SUM(CASE WHEN t.type='income' THEN t.amount ELSE 0 END) -
         SUM(CASE WHEN t.type='expense' THEN t.amount ELSE 0 END)) /
        SUM(CASE WHEN t.type='income' THEN t.amount ELSE 0 END) * 100, 2)
      ELSE 0
    END AS margin_percent
  FROM transactions t
  JOIN companies c ON c.id = t.company_id
  WHERE DATE_FORMAT(t.date, '%Y-%m') = DATE_FORMAT(CURDATE(), '%Y-%m')
    AND (p_region = 'all' OR c.region = p_region)
  GROUP BY c.region
  ON DUPLICATE KEY UPDATE
    total_revenue  = VALUES(total_revenue),
    total_expenses = VALUES(total_expenses),
    margin_percent = VALUES(margin_percent),
    calculated_at  = NOW();

END$$

DELIMITER ;
```

---

### 1.5 Read-Only Views for Real-Time KPIs

These views read directly from existing tables — no caching, always real-time.

```sql
-- View: HR KPIs real-time
CREATE OR REPLACE VIEW vw_hr_kpis AS
SELECT
  c.region,
  COUNT(DISTINCT CASE WHEN e.status = 'active' THEN e.id END)
    AS total_active_employees,
  COUNT(DISTINCT CASE WHEN e.status = 'active'
    AND DATE_FORMAT(e.join_date,'%Y-%m') = DATE_FORMAT(CURDATE(),'%Y-%m')
    THEN e.id END)                                                AS new_joiners_mtd,
  COUNT(DISTINCT CASE WHEN e.status = 'inactive'
    AND DATE_FORMAT(e.updated_at,'%Y-%m') = DATE_FORMAT(CURDATE(),'%Y-%m')
    THEN e.id END)                                                AS attrition_mtd,
  COUNT(DISTINCT e.department)                                    AS department_count,
  ROUND(AVG(CASE WHEN e.status = 'active'
    THEN TIMESTAMPDIFF(MONTH, e.join_date, CURDATE()) END), 1)   AS avg_tenure_months,
  COALESCE(SUM(CASE WHEN e.status='active'
    THEN e.monthly_salary ELSE 0 END), 0)                        AS total_manpower_cost,
  COUNT(DISTINCT c.id)                                            AS total_companies
FROM employees e
JOIN companies c ON c.id = e.company_id
GROUP BY c.region;

-- View: Department breakdown real-time
CREATE OR REPLACE VIEW vw_hr_department_breakdown AS
SELECT
  c.region,
  e.department,
  e.designation,
  COUNT(CASE WHEN e.status='active' THEN 1 END)   AS active_count,
  SUM(CASE WHEN e.status='active'
    THEN COALESCE(e.monthly_salary,0) ELSE 0 END) AS dept_manpower_cost
FROM employees e
JOIN companies c ON c.id = e.company_id
GROUP BY c.region, e.department, e.designation;

-- View: Joining vs Attrition last 12 months real-time
CREATE OR REPLACE VIEW vw_hr_joining_attrition AS
SELECT
  c.region,
  DATE_FORMAT(e.join_date,'%Y-%m')  AS month_key,
  DATE_FORMAT(e.join_date,'%b %Y')  AS month_label,
  COUNT(*)                           AS new_joiners
FROM employees e
JOIN companies c ON c.id = e.company_id
WHERE e.join_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY c.region, DATE_FORMAT(e.join_date,'%Y-%m'), DATE_FORMAT(e.join_date,'%b %Y')

UNION ALL

SELECT
  c.region,
  DATE_FORMAT(e.updated_at,'%Y-%m') AS month_key,
  DATE_FORMAT(e.updated_at,'%b %Y') AS month_label,
  COUNT(*) * -1                      AS new_joiners  -- negative = attrition
FROM employees e
JOIN companies c ON c.id = e.company_id
WHERE e.status = 'inactive'
  AND e.updated_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
GROUP BY c.region, DATE_FORMAT(e.updated_at,'%Y-%m'), DATE_FORMAT(e.updated_at,'%b %Y');
```

---

### 1.6 Verify After Creation

```bash
mysql -u root ddp -e "SHOW TABLES LIKE 'hr_%';"
mysql -u root ddp -e "SHOW TABLES LIKE 'vw_hr_%';"
mysql -u root ddp -e "SELECT * FROM vw_hr_kpis LIMIT 5;"
mysql -u root ddp -e "DESCRIBE hr_monthly_snapshot;"
mysql -u root ddp -e "DESCRIBE hr_pl_monthly;"
```

Show all output. Confirm no existing table was modified.

---

## PART 2 — BACKEND API (New File Only)

### 2.1 Create: `backend/modules/hr_dashboard.php`

```php
<?php
/**
 * HR Dashboard API — READ ONLY
 * Sources: employees, companies, customers, transactions, expenses tables
 * Analysis: hr_monthly_snapshot, hr_pl_monthly (new tables)
 * Views:    vw_hr_kpis, vw_hr_department_breakdown, vw_hr_joining_attrition
 */

// Security: HR role only
if (!isset($_SESSION['user']) ||
    !in_array($_SESSION['user']['role'], ['hr', 'management'])) {
  http_response_code(403);
  echo json_encode(['error' => 'HR access required']);
  exit;
}

$scope_region  = $GLOBALS['scope_region_id']  ?? 'all';
$scope_company = $GLOBALS['scope_company_id'] ?? 'all';
$action = $_GET['action'] ?? '';

// ── Helper: refresh snapshot if stale ────────────────────────────────────────
function refreshSnapshotIfNeeded($db, $region) {
  $check = $db->prepare(
    "SELECT calculated_at FROM hr_monthly_snapshot
     WHERE snapshot_month = DATE_FORMAT(CURDATE(),'%Y-%m-01')
       AND region = ?
     LIMIT 1"
  );
  $check->bind_param('s', $region);
  $check->execute();
  $row = $check->get_result()->fetch_assoc();

  $is_stale = !$row ||
    strtotime($row['calculated_at']) < (time() - 3600); // stale if >1 hour old

  if ($is_stale) {
    $db->query("CALL sp_refresh_hr_snapshot('" . $db->real_escape_string($region) . "')");
  }
}

switch ($action) {

  // ── KPIs 1,2,3,5,6,7 — from real-time view ──────────────────────────────
  case 'kpis':
    $sql = "SELECT
      SUM(total_active_employees)  AS total_employees,
      SUM(new_joiners_mtd)         AS new_joiners_mtd,
      SUM(attrition_mtd)           AS attrition_mtd,
      SUM(department_count)        AS departments,
      AVG(avg_tenure_months)       AS avg_tenure_months,
      SUM(total_manpower_cost)     AS total_manpower_cost,
      SUM(total_companies)         AS total_companies
    FROM vw_hr_kpis
    WHERE (? = 'all' OR region = ?)";
    $stmt = $db->prepare($sql);
    $stmt->bind_param('ss', $scope_region, $scope_region);
    $stmt->execute();
    $kpis = $stmt->get_result()->fetch_assoc();

    // Coerce types
    $kpis['total_employees']      = (int)($kpis['total_employees']    ?? 0);
    $kpis['new_joiners_mtd']      = (int)($kpis['new_joiners_mtd']    ?? 0);
    $kpis['attrition_mtd']        = (int)($kpis['attrition_mtd']      ?? 0);
    $kpis['departments']          = (int)($kpis['departments']         ?? 0);
    $kpis['avg_tenure_months']    = round((float)($kpis['avg_tenure_months'] ?? 0), 1);
    $kpis['total_manpower_cost']  = (float)($kpis['total_manpower_cost'] ?? 0);
    $kpis['total_companies']      = (int)($kpis['total_companies']     ?? 0);

    // KPI 10 — Total Customers (from customers table directly)
    $cs = $db->prepare(
      "SELECT COUNT(*) AS cnt FROM customers
       WHERE status='active' AND (? = 'all' OR customer_region = ?)"
    );
    $cs->bind_param('ss', $scope_region, $scope_region);
    $cs->execute();
    $kpis['total_customers'] = (int)$cs->get_result()->fetch_assoc()['cnt'];

    // Attrition rate %
    $kpis['attrition_rate'] = $kpis['total_employees'] > 0
      ? round(($kpis['attrition_mtd'] / $kpis['total_employees']) * 100, 1)
      : 0;

    // Cost per employee
    $kpis['cost_per_employee'] = $kpis['total_employees'] > 0
      ? round($kpis['total_manpower_cost'] / $kpis['total_employees'], 2)
      : 0;

    // Avg tenure label
    $months = $kpis['avg_tenure_months'];
    $kpis['avg_tenure_label'] = $months >= 12
      ? floor($months/12) . 'y ' . ($months % 12) . 'm'
      : $months . ' months';

    echo json_encode($kpis);
    break;

  // ── CHART 3 — Monthly Joining vs Attrition (last 12 months) ─────────────
  case 'joining_attrition':
    // Generate all 12 months
    $months = [];
    for ($i = 11; $i >= 0; $i--) {
      $key   = date('Y-m', strtotime("-$i months"));
      $label = date('M Y', strtotime("-$i months"));
      $months[$key] = ['month' => $label, 'joiners' => 0, 'attrition' => 0];
    }

    // New joiners per month
    $sql1 = "SELECT
      DATE_FORMAT(e.join_date,'%Y-%m') AS month_key,
      COUNT(*)                          AS count
    FROM employees e
    JOIN companies c ON c.id = e.company_id
    WHERE e.join_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      AND (? = 'all' OR c.region = ?)
    GROUP BY DATE_FORMAT(e.join_date,'%Y-%m')";
    $s1 = $db->prepare($sql1);
    $s1->bind_param('ss', $scope_region, $scope_region);
    $s1->execute();
    foreach ($s1->get_result()->fetch_all(MYSQLI_ASSOC) as $r) {
      if (isset($months[$r['month_key']])) {
        $months[$r['month_key']]['joiners'] = (int)$r['count'];
      }
    }

    // Attrition per month (inactive employees, updated_at = month they left)
    $sql2 = "SELECT
      DATE_FORMAT(e.updated_at,'%Y-%m') AS month_key,
      COUNT(*)                           AS count
    FROM employees e
    JOIN companies c ON c.id = e.company_id
    WHERE e.status = 'inactive'
      AND e.updated_at >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      AND (? = 'all' OR c.region = ?)
    GROUP BY DATE_FORMAT(e.updated_at,'%Y-%m')";
    $s2 = $db->prepare($sql2);
    $s2->bind_param('ss', $scope_region, $scope_region);
    $s2->execute();
    foreach ($s2->get_result()->fetch_all(MYSQLI_ASSOC) as $r) {
      if (isset($months[$r['month_key']])) {
        $months[$r['month_key']]['attrition'] = (int)$r['count'];
      }
    }

    echo json_encode(array_values($months));
    break;

  // ── CHART 5 — Manpower Cost Trend (last 12 months) ──────────────────────
  case 'manpower_trend':
    // Try analysis table first (has history)
    $months = [];
    for ($i = 11; $i >= 0; $i--) {
      $key   = date('Y-m', strtotime("-$i months"));
      $label = date('M Y', strtotime("-$i months"));
      $months[$key] = ['month' => $label, 'manpower_cost' => 0];
    }

    // From analysis table
    $sql = "SELECT
      DATE_FORMAT(snapshot_month,'%Y-%m') AS month_key,
      SUM(total_manpower_cost)             AS cost
    FROM hr_monthly_snapshot
    WHERE snapshot_month >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      AND (? = 'all' OR region = ?)
    GROUP BY DATE_FORMAT(snapshot_month,'%Y-%m')
    ORDER BY month_key";
    $stmt = $db->prepare($sql);
    $stmt->bind_param('ss', $scope_region, $scope_region);
    $stmt->execute();
    foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $r) {
      if (isset($months[$r['month_key']])) {
        $months[$r['month_key']]['manpower_cost'] = (float)$r['cost'];
      }
    }

    // For current month — always calculate real-time from employees table
    $current_key = date('Y-m');
    $rt = $db->prepare(
      "SELECT COALESCE(SUM(e.monthly_salary),0) AS cost
       FROM employees e JOIN companies c ON c.id = e.company_id
       WHERE e.status='active' AND (? = 'all' OR c.region = ?)"
    );
    $rt->bind_param('ss', $scope_region, $scope_region);
    $rt->execute();
    $rt_cost = (float)$rt->get_result()->fetch_assoc()['cost'];
    if (isset($months[$current_key])) {
      $months[$current_key]['manpower_cost'] = $rt_cost;
    }

    echo json_encode(array_values($months));
    break;

  // ── CHART 6 — P&L Summary (last 6 months) ───────────────────────────────
  case 'pl_summary':
    $months = [];
    for ($i = 5; $i >= 0; $i--) {
      $key   = date('Y-m', strtotime("-$i months"));
      $label = date('M Y', strtotime("-$i months"));
      $months[$key] = [
        'month'         => $label,
        'revenue'       => 0,
        'expenses'      => 0,
        'net_margin'    => 0,
        'margin_percent'=> 0
      ];
    }

    // Real-time from transactions table
    $sql = "SELECT
      DATE_FORMAT(t.date,'%Y-%m')                                AS month_key,
      COALESCE(SUM(CASE WHEN t.type='income'  THEN t.amount ELSE 0 END),0) AS revenue,
      COALESCE(SUM(CASE WHEN t.type='expense' THEN t.amount ELSE 0 END),0) AS expenses
    FROM transactions t
    JOIN companies c ON c.id = t.company_id
    WHERE t.date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
      AND (? = 'all' OR c.region = ?)
    GROUP BY DATE_FORMAT(t.date,'%Y-%m')
    ORDER BY month_key";
    $stmt = $db->prepare($sql);
    $stmt->bind_param('ss', $scope_region, $scope_region);
    $stmt->execute();
    foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $r) {
      if (isset($months[$r['month_key']])) {
        $rev  = (float)$r['revenue'];
        $exp  = (float)$r['expenses'];
        $net  = $rev - $exp;
        $pct  = $rev > 0 ? round(($net / $rev) * 100, 1) : 0;
        $months[$r['month_key']] = array_merge(
          $months[$r['month_key']],
          ['revenue'=>$rev,'expenses'=>$exp,'net_margin'=>$net,'margin_percent'=>$pct]
        );
      }
    }

    echo json_encode(array_values($months));
    break;

  // ── Refresh analysis tables manually ────────────────────────────────────
  case 'refresh_snapshot':
    refreshSnapshotIfNeeded($db, $scope_region);
    echo json_encode(['status' => 'refreshed', 'region' => $scope_region]);
    break;

  default:
    http_response_code(400);
    echo json_encode(['error' => 'Unknown action: ' . $action]);
}
?>
```

### 2.2 Register in api.php (One Line Only)

```bash
grep -n "case.*admin_dashboard\|case.*management_dashboard\|module.*switch" backend/api.php | head -10
```

Add ONE line in the existing module routing:
```php
case 'hr_dashboard': require 'modules/hr_dashboard.php'; break;
```

---

## PART 3 — FRONTEND (New File Only)

### 3.1 Pre-Checks

```bash
# Find existing dashboard for reference
find src/pages/Dashboard -name "*.tsx"

# Find chart library
grep -E "recharts|apexcharts|chart\.js" package.json

# Find existing KPI card component to reuse
grep -rn "KPICard\|kpi.*card\|COMPANIES\|CUSTOMERS" \
  src/pages/Dashboard/AdminDashboard.tsx 2>/dev/null | head -10

# Find router
grep -rn "ManagementDashboard\|AdminDashboard\|Route.*dashboard" \
  src/App.tsx src/router* src/routes* 2>/dev/null | head -10

# Find PDF export pattern
grep -rn "html2canvas\|handleDownloadPDF\|jsPDF" \
  src/pages/Dashboard --include="*.tsx" | head -5
```

Show all output. Wait for approval before creating any file.

---

### 3.2 Component: `src/pages/Dashboard/HRDashboard.tsx`

#### Layout Structure
```
HRDashboard
  ├── Banner (dark navy, region locked badge, manpower cost visible)
  ├── KPI Row — 8 cards (2 rows of 4)
  │     Row A: Total Employees · New Joiners MTD · Attrition MTD · Departments
  │     Row B: Avg Tenure · Manpower Cost · Total Companies · Total Customers
  ├── Chart 3 — Joining vs Attrition Grouped Bar (last 12 months) [full width]
  ├── Chart 5 + Chart 6 side by side
  │     Left:  Manpower Cost Trend Area Chart (last 12 months)
  │     Right: P&L Summary Table (last 6 months)
  └── Download PDF button (top right, hidden in PDF capture)
```

---

#### 3.2.1 State & Data Fetching

```tsx
// Only these states needed:
const [kpis, setKpis]                     = useState<any>(null);
const [joiningAttrition, setJoiningAttrition] = useState<any[]>([]);
const [manpowerTrend, setManpowerTrend]   = useState<any[]>([]);
const [plSummary, setPLSummary]           = useState<any[]>([]);
const [loading, setLoading]               = useState(true);
const [isDownloading, setIsDownloading]   = useState(false);

// Region comes from session context (locked — HR user cannot change it)
const { activeRegionId, activeCompanyName } = useRegionContext();

useEffect(() => {
  fetchHRDashboard();
}, [activeRegionId]);

const fetchHRDashboard = async () => {
  setLoading(true);
  const base = `/api/hr_dashboard`;
  const scope = `&region=${activeRegionId}`;

  try {
    const [k, ja, mt, pl] = await Promise.all([
      fetch(`${base}?action=kpis${scope}`).then(r => r.json()),
      fetch(`${base}?action=joining_attrition${scope}`).then(r => r.json()),
      fetch(`${base}?action=manpower_trend${scope}`).then(r => r.json()),
      fetch(`${base}?action=pl_summary${scope}`).then(r => r.json()),
    ]);
    setKpis(k);
    setJoiningAttrition(ja);
    setManpowerTrend(mt);
    setPLSummary(pl);
  } catch (err) {
    console.error('HR Dashboard error:', err);
  } finally {
    setLoading(false);
  }
};
```

---

#### 3.2.2 Banner

```tsx
<div className="rounded-xl p-5 mb-5"
     style={{ background: 'var(--color-primary, #0f1b2d)' }}>
  <div className="flex items-center justify-between flex-wrap gap-3">
    <div>
      <h1 className="text-white font-medium text-xl">HR Overview</h1>
      <p className="text-slate-400 text-sm mt-0.5">
        {activeCompanyName} · FY 2025-26
      </p>
    </div>
    <div className="flex items-center gap-4 flex-wrap">

      {/* Locked region badge */}
      <span className="flex items-center gap-1.5 px-3 py-1 rounded-full
                       bg-white/10 text-white/80 text-xs font-medium
                       border border-white/20">
        🌍 {activeRegionId}
      </span>

      {/* Always-visible key numbers */}
      <div className="hidden md:flex items-center gap-4">
        <div className="w-px h-8 bg-white/15" />
        <div className="text-right">
          <p className="text-slate-400 text-xs uppercase tracking-wide">Headcount</p>
          <p className="text-white font-medium text-xl">{kpis?.total_employees ?? '—'}</p>
        </div>
        <div className="text-right">
          <p className="text-slate-400 text-xs uppercase tracking-wide">Manpower Cost</p>
          <p className="text-amber-400 font-medium text-xl">
            {formatCurrency(kpis?.total_manpower_cost ?? 0)}
          </p>
        </div>
      </div>

      {/* Download PDF — hidden in PDF */}
      <button
        data-html2canvas-ignore="true"
        onClick={handleDownloadPDF}
        disabled={isDownloading}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg
                   bg-white/10 text-white text-sm border border-white/20
                   hover:bg-white/20 transition-all disabled:opacity-50"
      >
        {isDownloading
          ? <><span className="animate-spin inline-block">⟳</span> Generating...</>
          : <>↓ Download PDF</>
        }
      </button>
    </div>
  </div>
</div>
```

---

#### 3.2.3 KPI Cards — 8 Cards

```
Row A (4 cards):
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│ TOTAL EMPLOYEES │ │ NEW JOINERS MTD │ │  ATTRITION MTD  │ │   DEPARTMENTS   │
│       39        │ │       +3        │ │    2  ⚠ 5.1%    │ │       6         │
│ active staff    │ │ this month      │ │ left this month │ │ across company  │
│ border: teal    │ │ border: green   │ │ border: red     │ │ border: blue    │
└─────────────────┘ └─────────────────┘ └─────────────────┘ └─────────────────┘

Row B (4 cards):
┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
│   AVG TENURE    │ │  MANPOWER COST  │ │ TOTAL COMPANIES │ │ TOTAL CUSTOMERS │
│   2y 4m         │ │    $148K/mo     │ │       4         │ │       9         │
│ avg service len │ │ total salary    │ │ active in region│ │ active customers│
│ border: purple  │ │ border: amber   │ │ border: indigo  │ │ border: cyan    │
└─────────────────┘ └─────────────────┘ └─────────────────┘ └─────────────────┘
```

**Attrition card special rule:**
```tsx
// Attrition card accent and badge changes based on rate:
const attritionRate = kpis?.attrition_rate ?? 0;
const attritionAccent = attritionRate > 5
  ? 'border-b-red-500'
  : attritionRate > 2
  ? 'border-b-amber-400'
  : 'border-b-emerald-400';
const attritionBadge = attritionRate > 5
  ? { text: `${attritionRate}% ⚠ High`, type: 'down' as const }
  : { text: `${attritionRate}% Normal`, type: 'up' as const };
```

**All 8 cards use existing KPI card component pattern — do NOT create a new component.**
Reuse exactly the same card JSX pattern from Admin Dashboard.

---

#### 3.2.4 Chart 3 — Joining vs Attrition Grouped Bar

```tsx
// Full width card
<div className="bg-white dark:bg-slate-800 rounded-xl border
                border-slate-200 dark:border-slate-700 p-5 mb-4">
  <div className="mb-4">
    <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
      Monthly Joining vs Attrition
    </h3>
    <p className="text-xs text-slate-500 mt-0.5">
      Last 12 months · {activeRegionId} region
    </p>
  </div>

  <ResponsiveContainer width="100%" height={240}>
    <BarChart data={joiningAttrition}
              margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
      <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border-tertiary)"
                     vertical={false} />
      <XAxis dataKey="month" tick={{ fontSize: 10 }}
             tickFormatter={(m) => m.slice(0, 3)}
             axisLine={false} tickLine={false} />
      <YAxis allowDecimals={false} tick={{ fontSize: 10 }}
             axisLine={false} tickLine={false} />
      <Tooltip
        formatter={(v: number, name: string) => [v, name]}
        labelStyle={{ fontWeight: 600, fontSize: 12 }}
      />
      <Legend
        iconType="circle" iconSize={8}
        formatter={(v) => <span style={{ fontSize: 12 }}>{v}</span>}
      />
      <Bar dataKey="joiners"   name="New Joiners" fill="#10b981"
           radius={[3,3,0,0]} maxBarSize={24} />
      <Bar dataKey="attrition" name="Attrition"   fill="#ef4444"
           radius={[3,3,0,0]} maxBarSize={24} />
    </BarChart>
  </ResponsiveContainer>
</div>
```

---

#### 3.2.5 Chart 5 — Manpower Cost Trend Area Chart

```tsx
// Left panel (60% width in 2-column grid)
<div className="bg-white dark:bg-slate-800 rounded-xl border
                border-slate-200 dark:border-slate-700 p-5">
  <div className="mb-4">
    <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
      Manpower Cost Trend
    </h3>
    <p className="text-xs text-slate-500 mt-0.5">
      Monthly salary cost · Last 12 months · USD
    </p>
  </div>

  <ResponsiveContainer width="100%" height={220}>
    <AreaChart data={manpowerTrend}
               margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
      <defs>
        <linearGradient id="hrMpGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.25} />
          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0}  />
        </linearGradient>
      </defs>
      <CartesianGrid strokeDasharray="3 3"
                     stroke="var(--color-border-tertiary)" vertical={false} />
      <XAxis dataKey="month" tick={{ fontSize: 10 }}
             tickFormatter={(m) => m.slice(0, 3)}
             axisLine={false} tickLine={false} />
      <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false}
             tickFormatter={(v) => `$${(v/1000).toFixed(0)}K`} />
      <Tooltip
        formatter={(v: number) => [formatCurrency(v), 'Manpower Cost']}
        labelStyle={{ fontWeight: 600, fontSize: 12 }}
      />
      <Area type="monotone" dataKey="manpower_cost"
            stroke="#f59e0b" strokeWidth={2.5}
            fill="url(#hrMpGrad)"
            dot={{ r: 3, fill: '#f59e0b', strokeWidth: 0 }}
            activeDot={{ r: 5 }} />
    </AreaChart>
  </ResponsiveContainer>
</div>
```

---

#### 3.2.6 Chart 6 — P&L Summary Table

```tsx
// Right panel (40% width in 2-column grid)
<div className="bg-white dark:bg-slate-800 rounded-xl border
                border-slate-200 dark:border-slate-700 p-5">
  <div className="mb-4">
    <h3 className="text-sm font-semibold text-slate-800 dark:text-white">
      Financial Summary
    </h3>
    <p className="text-xs text-slate-500 mt-0.5">
      P&amp;L overview · Last 6 months
    </p>
  </div>

  <table className="w-full text-xs border-collapse">
    <thead>
      <tr className="bg-slate-50 dark:bg-slate-900">
        <th className="text-left px-2 py-2 text-slate-500 font-medium">Month</th>
        <th className="text-right px-2 py-2 text-slate-500 font-medium">Revenue</th>
        <th className="text-right px-2 py-2 text-slate-500 font-medium">Expenses</th>
        <th className="text-right px-2 py-2 text-slate-500 font-medium">Net</th>
        <th className="text-right px-2 py-2 text-slate-500 font-medium">Margin</th>
      </tr>
    </thead>
    <tbody>
      {plSummary.map((row, i) => (
        <tr key={i}
            className={`border-t border-slate-100 dark:border-slate-700
              ${i % 2 === 0
                ? 'bg-white dark:bg-slate-800'
                : 'bg-slate-50/50 dark:bg-slate-800/50'}`}>
          <td className="px-2 py-2 font-medium text-slate-700 dark:text-slate-300">
            {row.month.slice(0, 6)}
          </td>
          <td className="px-2 py-2 text-right text-emerald-600 dark:text-emerald-400">
            {formatCurrency(row.revenue)}
          </td>
          <td className="px-2 py-2 text-right text-red-500">
            {formatCurrency(row.expenses)}
          </td>
          <td className={`px-2 py-2 text-right font-semibold
                          ${row.net_margin >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-red-500'}`}>
            {formatCurrency(row.net_margin)}
          </td>
          <td className="px-2 py-2 text-right">
            <span className={`px-1.5 py-0.5 rounded text-xs font-medium
              ${row.margin_percent >= 20
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-400'
                : row.margin_percent > 0
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-400'
                : 'bg-red-100 text-red-700 dark:bg-red-900/20 dark:text-red-400'}`}>
              {row.margin_percent}%
            </span>
          </td>
        </tr>
      ))}
    </tbody>
  </table>

  {/* Summary totals row */}
  {plSummary.length > 0 && (() => {
    const totRev = plSummary.reduce((s, r) => s + r.revenue, 0);
    const totExp = plSummary.reduce((s, r) => s + r.expenses, 0);
    const totNet = totRev - totExp;
    return (
      <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-600
                      flex justify-between text-xs font-semibold">
        <span className="text-slate-600 dark:text-slate-400">6-month total</span>
        <span className="text-emerald-600">{formatCurrency(totRev)}</span>
        <span className="text-red-500">{formatCurrency(totExp)}</span>
        <span className={totNet >= 0 ? 'text-emerald-600' : 'text-red-500'}>
          {formatCurrency(totNet)}
        </span>
      </div>
    );
  })()}
</div>
```

---

#### 3.2.7 Currency Formatter (copy from existing dashboard)

```tsx
const formatCurrency = (value: number): string => {
  if (value === null || value === undefined) return '—';
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${(abs/1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)     return `${sign}$${(abs/1_000).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
};
```

---

#### 3.2.8 PDF Download (Copy Exact Pattern from Admin/Management Dashboard)

```tsx
const handleDownloadPDF = async () => {
  setIsDownloading(true);
  const el = document.getElementById('hr-dashboard-content');
  if (!el) { setIsDownloading(false); return; }

  try {
    const canvas = await html2canvas(el, {
      scale: 1.5, useCORS: true, backgroundColor: '#ffffff',
      logging: false, windowWidth: 1440,
      onclone: (doc) => {
        const clone = doc.getElementById('hr-dashboard-content');
        if (clone) { clone.style.padding = '24px'; clone.style.background = '#fff'; }
      }
    });

    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const pw = pdf.internal.pageSize.getWidth();
    const ph = pdf.internal.pageSize.getHeight();
    const mg = 10;
    const cw = pw - mg * 2;

    // Header
    pdf.setFillColor(15, 27, 45);
    pdf.rect(0, 0, pw, 14, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFontSize(10);
    pdf.text('Ducont Digital Platform — HR Dashboard', mg, 9);
    pdf.setFontSize(8);
    pdf.text(
      `Region: ${activeRegionId} · ${new Date().toLocaleDateString('en-GB',
        {day:'2-digit',month:'short',year:'numeric'})}`,
      pw - mg, 9, { align: 'right' }
    );

    const imgH = (canvas.height * cw) / canvas.width;
    const startY = 17;
    const pageH  = ph - startY - 8;

    if (imgH <= pageH) {
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', mg, startY, cw, imgH);
    } else {
      let yOff = 0;
      while (yOff < imgH) {
        if (yOff > 0) {
          pdf.addPage();
          pdf.setFillColor(15, 27, 45);
          pdf.rect(0, 0, pw, 14, 'F');
          pdf.setTextColor(255,255,255);
          pdf.setFontSize(8);
          pdf.text('Ducont Digital Platform — HR Dashboard (cont.)', mg, 9);
        }
        const slicePx = (pageH / imgH) * canvas.height;
        const offPx   = (yOff / imgH) * canvas.height;
        const sc = document.createElement('canvas');
        sc.width = canvas.width;
        sc.height = Math.min(slicePx, canvas.height - offPx);
        const ctx = sc.getContext('2d');
        if (ctx) ctx.drawImage(canvas, 0, offPx, canvas.width, sc.height,
                                        0, 0,    canvas.width, sc.height);
        const sh = (sc.height / canvas.height) * imgH;
        pdf.addImage(sc.toDataURL('image/png'), 'PNG', mg, startY, cw, sh);
        yOff += pageH;
      }
    }

    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setFontSize(7);
      pdf.setTextColor(150);
      pdf.text(
        `Page ${i} of ${pages} · Ducont Digital Platform · Confidential`,
        pw / 2, ph - 4, { align: 'center' }
      );
    }

    const d = new Date().toISOString().slice(0,10).replace(/-/g,'');
    pdf.save(`HR_Dashboard_${activeRegionId}_${d}.pdf`);
  } catch (e) {
    console.error('HR PDF error:', e);
  } finally {
    setIsDownloading(false);
  }
};
```

---

### 3.3 Wrap Dashboard Content for PDF

```tsx
// The outer div of all dashboard content must have:
<div id="hr-dashboard-content" className="p-6 space-y-4">
  {/* Banner */}
  {/* KPI Row A */}
  {/* KPI Row B */}
  {/* Chart 3 — Joining vs Attrition */}
  {/* Chart 5 + Chart 6 row */}
</div>
```

---

### 3.4 Add Route + Sidebar Link

```bash
# Find router
grep -rn "Route.*dashboard\|HRDashboard\|ManagementDashboard" \
  src/App.tsx src/router* src/routes* 2>/dev/null | head -10

# Find HR sidebar menu definition
grep -rn "hr.*menu\|sidebar.*hr\|HR.*Dashboard\|HR.*sidebar" \
  src/ --include="*.tsx" | head -10
```

Add only:
```tsx
// 1. Import (top of router file):
import HRDashboard from './pages/Dashboard/HRDashboard';

// 2. Route (in existing routes array):
<Route path="/dashboard/hr" element={<HRDashboard />} />

// 3. Sidebar item for HR role (if not already present):
{ label: 'Dashboard', icon: 'layout-dashboard', path: '/dashboard/hr' }
```

---

## PART 4 — IMPLEMENTATION ORDER

### Phase 1 — Database
```
Step 1 → Run diagnostics from Part 1.1 — show full output, wait for approval
Step 2 → Create hr_monthly_snapshot table — show SQL, wait for approval, run
Step 3 → Create hr_pl_monthly table — show SQL, wait for approval, run
Step 4 → Create stored procedure sp_refresh_hr_snapshot
Step 5 → Create all 3 views (vw_hr_kpis, vw_hr_department_breakdown,
          vw_hr_joining_attrition)
Step 6 → Verify:
          mysql -u root ddp -e "SHOW TABLES LIKE 'hr_%';"
          mysql -u root ddp -e "SELECT * FROM vw_hr_kpis LIMIT 3;"
          Show results. Wait for approval.
```

### Phase 2 — Backend
```
Step 7  → Create backend/modules/hr_dashboard.php
           php -l on it. Show output. Wait.
Step 8  → Add one routing line to api.php
           php -l on api.php. Wait.
Step 9  → Test all 4 endpoints manually:
           curl "localhost:8080/api/hr_dashboard?action=kpis"
           curl "localhost:8080/api/hr_dashboard?action=joining_attrition"
           curl "localhost:8080/api/hr_dashboard?action=manpower_trend"
           curl "localhost:8080/api/hr_dashboard?action=pl_summary"
           Show all 4 responses. Wait for approval.
```

### Phase 3 — Frontend
```
Step 10 → Create HRDashboard.tsx — Banner + 8 KPI cards + loading skeleton
           npx tsc --noEmit. Wait.
Step 11 → Add Chart 3 (Joining vs Attrition grouped bar)
           npx tsc --noEmit. Wait.
Step 12 → Add Chart 5 + Chart 6 side by side
           npx tsc --noEmit. Wait.
Step 13 → Add PDF handler + wrap in id="hr-dashboard-content"
           npx tsc --noEmit. Wait.
Step 14 → Add route + sidebar link for HR role
           npx tsc --noEmit. Wait.
Step 15 → Open Finance Dashboard → confirm still loads
           Open Admin Dashboard → confirm still loads
           Open Management Dashboard → confirm still loads
```

---

## PART 5 — ACCEPTANCE CRITERIA

### Database:
- [ ] `hr_monthly_snapshot` table created with correct columns
- [ ] `hr_pl_monthly` table created with correct columns
- [ ] `sp_refresh_hr_snapshot` procedure created
- [ ] All 3 views created: vw_hr_kpis, vw_hr_department_breakdown, vw_hr_joining_attrition
- [ ] `SHOW TABLES;` confirms no existing table was modified
- [ ] `SELECT * FROM vw_hr_kpis;` returns rows

### KPIs (all 8 correct from real-time data):
- [ ] KPI 1 — Total Employees: matches `SELECT COUNT(*) FROM employees WHERE status='active'`
- [ ] KPI 2 — New Joiners MTD: matches employees with join_date in current month
- [ ] KPI 3 — Attrition MTD: shows count + % badge (red if >5%, amber if >2%)
- [ ] KPI 5 — Departments: distinct department count
- [ ] KPI 6 — Avg Tenure: shows in "Xy Ym" format
- [ ] KPI 7 — Manpower Cost: sum of monthly_salary for active employees
- [ ] KPI 9 — Total Companies: active companies in login region
- [ ] KPI 10 — Total Customers: active customers in login region

### Charts:
- [ ] Chart 3: grouped bars for joiners (green) + attrition (red), 12 months, all months shown
- [ ] Chart 5: area chart 12 months, current month always real-time, gradient fill
- [ ] Chart 6: P&L table 6 months, net margin colour-coded, 6-month total row at bottom

### UI & Behaviour:
- [ ] Region locked — shows only login region data (no region tabs/switcher for HR)
- [ ] Banner shows headcount + manpower cost always
- [ ] Attrition card changes colour based on rate (green/amber/red)
- [ ] Download PDF: downloads correctly, no PDF button in PDF
- [ ] Loading skeleton while data fetches
- [ ] Empty state if no data for region

### No Regression:
- [ ] `npx tsc --noEmit` → 0 errors
- [ ] `php -l backend/modules/hr_dashboard.php` → 0 errors
- [ ] Finance Dashboard loads and works correctly
- [ ] Admin Dashboard loads and works correctly
- [ ] Management Dashboard loads and works correctly
- [ ] Login + context selection unchanged
- [ ] No existing table altered: verify with `DESCRIBE employees;`

---

*Document Version: 8.0 | Requirement 8 — HR Dashboard | Ducont Digital Platform*
