<?php
// Data Upload module — handles batch JSON inserts for all DDP modules
// POST ?module=upload  → { module, rows, company, period, fileName, user }
// GET  ?module=upload  → list of upload_logs

$db = getDB();

// ─── Auto-create tables if they don't exist yet ──────────────
$db->query("CREATE TABLE IF NOT EXISTS upload_logs (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  module           VARCHAR(50) NOT NULL,
  file_name        VARCHAR(200),
  company          VARCHAR(50),
  period           VARCHAR(50),
  uploaded_by      VARCHAR(100),
  uploaded_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  records_total    INT DEFAULT 0,
  records_inserted INT DEFAULT 0,
  errors_count     INT DEFAULT 0,
  status           VARCHAR(20) DEFAULT 'Success'
)");

$db->query("CREATE TABLE IF NOT EXISTS financial_entries (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  company_id    INT,
  lob           VARCHAR(50),
  entry_type    VARCHAR(20) DEFAULT 'revenue',
  category      VARCHAR(100) DEFAULT '',
  sub_category  VARCHAR(100) DEFAULT '',
  description   VARCHAR(250) DEFAULT '',
  fy_year       SMALLINT NOT NULL,
  month         TINYINT NOT NULL,
  amount        DECIMAL(15,2) DEFAULT 0,
  currency      VARCHAR(5) DEFAULT 'USD',
  upload_log_id INT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_fe_company_period (company_id, lob, fy_year, month),
  INDEX idx_fe_type (entry_type, category)
)");

// ─── GET: list upload logs ────────────────────────────────────
if ($method === 'GET') {
    $result = $db->query("SELECT * FROM upload_logs ORDER BY uploaded_at DESC LIMIT 100");
    $rows = [];
    if ($result) {
        while ($row = $result->fetch_assoc()) $rows[] = $row;
    }
    success($rows);
}

if ($method !== 'POST') {
    error("Method not allowed", 405);
}

$b        = getBody();
$module   = $b['module']   ?? '';
$rows     = $b['rows']     ?? [];
$company  = $b['company']  ?? '';
$period   = $b['period']   ?? '';
$user     = $b['user']     ?? 'System';
$fileName = $b['fileName'] ?? 'upload.csv';

if (empty($module) || !is_array($rows) || count($rows) === 0) {
    error("Module and rows are required");
}

$inserted = 0;
$errors   = [];

// ─── Helper functions ─────────────────────────────────────────

function findCompanyId($db, $code) {
    $code = $db->real_escape_string(trim($code));
    $res = $db->query("SELECT id FROM companies WHERE code = '$code' LIMIT 1");
    if ($res && $row = $res->fetch_assoc()) return (int)$row['id'];
    return null;
}

function findCustomerId($db, $val) {
    $v = $db->real_escape_string(trim($val));
    $res = $db->query("SELECT id FROM customers WHERE code = '$v' OR name = '$v' LIMIT 1");
    if ($res && $row = $res->fetch_assoc()) return (int)$row['id'];
    return null;
}

function findEmployeeId($db, $code) {
    $code = $db->real_escape_string(trim($code));
    $res = $db->query("SELECT id FROM employees WHERE emp_code = '$code' LIMIT 1");
    if ($res && $row = $res->fetch_assoc()) return (int)$row['id'];
    return null;
}

function findProjectId($db, $code) {
    $code = $db->real_escape_string(trim($code));
    $res = $db->query("SELECT id FROM projects WHERE project_code = '$code' LIMIT 1");
    if ($res && $row = $res->fetch_assoc()) return (int)$row['id'];
    return null;
}

// Case-insensitive column lookup
function v($row, ...$keys) {
    foreach ($keys as $k) {
        if (array_key_exists($k, $row) && $row[$k] !== '') return $row[$k];
        foreach ($row as $rk => $rv) {
            if (strcasecmp($rk, $k) === 0 && $rv !== '') return $rv;
        }
    }
    return '';
}

// Parse simple period strings: "Apr 2025" or "2025-04"
function parsePeriod($period) {
    $months = ['jan'=>1,'feb'=>2,'mar'=>3,'apr'=>4,'may'=>5,'jun'=>6,
               'jul'=>7,'aug'=>8,'sep'=>9,'oct'=>10,'nov'=>11,'dec'=>12];
    $period = trim($period);
    if (preg_match('/^([A-Za-z]+)\s+(\d{4})$/', $period, $m)) {
        $mon  = $months[strtolower($m[1])] ?? null;
        $year = (int)$m[2];
        $fy   = ($mon >= 4) ? $year : $year - 1;
        return $mon ? ['fy_year' => $fy, 'month' => $mon] : null;
    }
    if (preg_match('/^(\d{4})-(\d{2})$/', $period, $m)) {
        $year = (int)$m[1];
        $mon  = (int)$m[2];
        $fy   = ($mon >= 4) ? $year : $year - 1;
        return ['fy_year' => $fy, 'month' => $mon];
    }
    return null;
}

// Parse a column header as a month column.
// Handles: "Apr-25", "April-25", "25-Apr", "25-April", "Apr 25", "Apr 2025"
// Returns ['month'=>int, 'year'=>int, 'fy_year'=>int] or null
function parseMonthColumn($col) {
    $monthMap = [
        'jan'=>1,'january'=>1,'feb'=>2,'february'=>2,'mar'=>3,'march'=>3,
        'apr'=>4,'april'=>4,'may'=>5,'jun'=>6,'june'=>6,
        'jul'=>7,'july'=>7,'aug'=>8,'august'=>8,'sep'=>9,'sept'=>9,'september'=>9,
        'oct'=>10,'october'=>10,'nov'=>11,'november'=>11,'dec'=>12,'december'=>12
    ];
    $col = trim($col);

    // "Apr-25" / "April-25" / "Apr 25"
    if (preg_match('/^([A-Za-z]+)[-\s](\d{2})$/', $col, $m)) {
        $mon = $monthMap[strtolower($m[1])] ?? null;
        if (!$mon) return null;
        $year = 2000 + (int)$m[2];
        $fy   = ($mon >= 4) ? $year : $year - 1;
        return ['month' => $mon, 'year' => $year, 'fy_year' => $fy];
    }
    // "25-Apr" / "25 Apr" (Cloud Costing format)
    if (preg_match('/^(\d{2})[-\s]([A-Za-z]+)$/', $col, $m)) {
        $mon = $monthMap[strtolower($m[2])] ?? null;
        if (!$mon) return null;
        $year = 2000 + (int)$m[1];
        $fy   = ($mon >= 4) ? $year : $year - 1;
        return ['month' => $mon, 'year' => $year, 'fy_year' => $fy];
    }
    // "Apr 2025" / "April 2025"
    if (preg_match('/^([A-Za-z]+)\s+(\d{4})$/', $col, $m)) {
        $mon = $monthMap[strtolower($m[1])] ?? null;
        if (!$mon) return null;
        $year = (int)$m[2];
        $fy   = ($mon >= 4) ? $year : $year - 1;
        return ['month' => $mon, 'year' => $year, 'fy_year' => $fy];
    }
    return null;
}

// Classify all columns in a row into month columns vs metadata columns
function classifyColumns(array $firstRow): array {
    $monthCols = [];
    $metaCols  = [];
    foreach (array_keys($firstRow) as $col) {
        $p = parseMonthColumn($col);
        if ($p) $monthCols[$col] = $p;
        else     $metaCols[]     = $col;
    }
    return ['month' => $monthCols, 'meta' => $metaCols];
}

// Aggregate financial_entries into financial_data for a given company/lob/period
function aggregateToFinancialData($db, $cid, $lob, $fy, $mon, $currency, $logId) {
    $el = $db->real_escape_string($lob);

    // Sum revenue entries
    $rev = 0;
    $r = $db->query("SELECT COALESCE(SUM(amount),0) AS s FROM financial_entries
                     WHERE company_id=$cid AND lob='$el' AND fy_year=$fy AND month=$mon AND entry_type='revenue'");
    if ($r && $row = $r->fetch_assoc()) $rev = (float)$row['s'];

    // Sum cost of sales
    $cos = 0;
    $r = $db->query("SELECT COALESCE(SUM(amount),0) AS s FROM financial_entries
                     WHERE company_id=$cid AND lob='$el' AND fy_year=$fy AND month=$mon
                       AND entry_type='expense' AND category='Cost of Sales'");
    if ($r && $row = $r->fetch_assoc()) $cos = (float)$row['s'];

    // Sum SG&A
    $sga = 0;
    $r = $db->query("SELECT COALESCE(SUM(amount),0) AS s FROM financial_entries
                     WHERE company_id=$cid AND lob='$el' AND fy_year=$fy AND month=$mon
                       AND entry_type='expense' AND category='SG&A'");
    if ($r && $row = $r->fetch_assoc()) $sga = (float)$row['s'];

    $gp = $rev - $cos;
    $nm = $gp - $sga;
    $ec = $db->real_escape_string($currency);

    $db->query("DELETE FROM financial_data
                WHERE company_id=$cid AND lob='$el' AND fy_year=$fy AND month=$mon");

    if ($rev > 0 || $cos > 0 || $sga > 0) {
        $db->query("INSERT INTO financial_data
                    (company_id,lob,fy_year,month,revenue,cost_of_sales,gross_profit,sg_and_a,net_margin,currency)
                    VALUES ($cid,'$el',$fy,$mon,$rev,$cos,$gp,$sga,$nm,'$ec')");
    }
}

// ─── Module: Horizontal monthly format (Revenue Register, Cost Report) ───
// Parses rows where months are columns; stores into financial_entries + aggregates to financial_data
function processHorizontalEntries($db, &$inserted, &$errors, $rows, $entryType, $defaultCategory, $company, $currency, $logId) {
    if (empty($rows)) return;

    $cols = classifyColumns($rows[0]);
    $monthCols = $cols['month'];

    if (empty($monthCols)) {
        $errors[] = "No month columns found. Expected columns like Apr-25, May-25, etc.";
        return;
    }

    // Track which company/lob/period combos need aggregation
    $toAggregate = [];

    $stmt = $db->prepare(
        "INSERT INTO financial_entries (company_id,lob,entry_type,category,sub_category,description,fy_year,month,amount,currency,upload_log_id)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)"
    );
    if (!$stmt) {
        $errors[] = "DB prepare failed for financial_entries: " . $db->error;
        return;
    }

    foreach ($rows as $i => $row) {
        // Skip rows that look like headers/subtotals (no data columns or first col is 'Total')
        $firstVal = array_values($row)[0] ?? '';
        if (strcasecmp(trim($firstVal), 'total') === 0) continue;
        if (strcasecmp(trim($firstVal), 'grand total') === 0) continue;

        // Resolve company
        $companyCode = v($row, 'Company', 'company') ?: $company;
        $cid = findCompanyId($db, $companyCode);
        if (!$cid) { $errors[] = "Row ".($i+1).": Company '$companyCode' not found — skipped"; continue; }

        $lob      = v($row, 'LOB', 'lob', 'Business Unit', 'BU') ?: 'FSM';
        $cat      = v($row, 'Category', 'category', 'Type', 'type', 'ExpenseType') ?: $defaultCategory;
        $subCat   = v($row, 'SubCategory', 'sub_category', 'SubType') ?: '';
        $desc     = v($row, 'Description', 'description', 'ClientName', 'Client Name', 'CLIENT NAME',
                          'ConsultantName', 'Consultant Name', 'EmployeeName', 'Employee Name',
                          'Name', 'Account', 'AWS Direct Client Accounts') ?: '';
        $curr     = v($row, 'Currency', 'currency') ?: $currency ?: 'USD';

        $rowHasData = false;

        foreach ($monthCols as $col => $p) {
            $rawVal = $row[$col] ?? '';
            // Strip currency symbols, commas, spaces
            $amount = (float)preg_replace('/[^0-9.\-]/', '', str_replace(',', '', $rawVal));
            if ($amount == 0) continue;

            $rowHasData = true;
            $fy  = $p['fy_year'];
            $mon = $p['month'];
            $el  = $db->real_escape_string($lob);
            $ec  = $db->real_escape_string($cat);
            $esc = $db->real_escape_string($subCat);
            $ed  = $db->real_escape_string($desc);
            $ecurr = $db->real_escape_string($curr);
            $et  = $db->real_escape_string($entryType);

            $stmt->bind_param("isssssiidsi", $cid, $lob, $entryType, $cat, $subCat, $desc, $fy, $mon, $amount, $curr, $logId);
            if ($stmt->execute()) {
                $inserted++;
                $toAggregate[$cid . '|' . $lob . '|' . $fy . '|' . $mon . '|' . $curr] = [$cid, $lob, $fy, $mon, $curr];
            } else {
                $errors[] = "Row ".($i+1)." ($col): ".$stmt->error;
            }
        }
    }

    // Re-aggregate financial_data for affected periods
    foreach ($toAggregate as $key => $args) {
        aggregateToFinancialData($db, $args[0], $args[1], $args[2], $args[3], $args[4], $logId);
    }
}

// ─── Module handlers ──────────────────────────────────────────

switch ($module) {

    // ── Financial Data (P&L) — vertical format ────────────────
    // Simple row-per-period format: Company,LOB,Period,Revenue,CostOfSales,...
    case 'financial-data':
        // Detect if file is actually a horizontal-format template (month columns instead of Period)
        $hasMonthlyCols = false;
        if (!empty($rows)) {
            $monthPattern = '/^(Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|Jan|Feb|Mar)[-\s]\d{2}$/i';
            foreach (array_keys($rows[0]) as $col) {
                if (preg_match($monthPattern, trim($col))) { $hasMonthlyCols = true; break; }
            }
        }
        if ($hasMonthlyCols) {
            $errors[] = "Wrong module selected. This file has monthly columns (Apr-25, May-25…) — please use 'Revenue Register', 'Cost Report', or 'Manpower Costs' module instead of 'Financial Data (P&L Aggregated)'.";
            break;
        }

        $stmt = $db->prepare(
            "INSERT INTO financial_data
             (company_id,lob,fy_year,month,revenue,cost_of_sales,gross_profit,sg_and_a,net_margin,headcount,currency)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for financial_data: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $companyCode = v($row, 'Company', 'company') ?: $company;
            $cid = findCompanyId($db, $companyCode);
            if (!$cid) { $errors[] = "Row ".($i+1).": Company '$companyCode' not found"; continue; }

            $periodStr = v($row, 'Period', 'period') ?: $period;
            $p = parsePeriod($periodStr);
            if (!$p) { $errors[] = "Row ".($i+1).": Invalid period '$periodStr' — expected format: 'Apr 2025' or '2025-04'"; continue; }

            $lob      = v($row, 'LOB', 'lob');
            $revenue  = (float)(v($row, 'Revenue', 'revenue') ?: 0);
            $cos      = (float)(v($row, 'CostOfSales', 'cost_of_sales', 'COS') ?: 0);
            $gp       = (float)(v($row, 'GrossProfit', 'gross_profit', 'GP') ?: $revenue - $cos);
            $sga      = (float)(v($row, 'SGA', 'sg_and_a') ?: 0);
            $nm       = (float)(v($row, 'NetMargin', 'net_margin', 'NM') ?: $gp - $sga);
            $hc       = (int)(v($row, 'Headcount', 'headcount') ?: 0);
            $currency = v($row, 'Currency', 'currency') ?: 'USD';
            $fy  = $p['fy_year'];
            $mon = $p['month'];

            $el = $db->real_escape_string($lob);
            $db->query("DELETE FROM financial_data WHERE company_id=$cid AND lob='$el' AND fy_year=$fy AND month=$mon");

            $stmt->bind_param("isiidddddis", $cid, $lob, $fy, $mon, $revenue, $cos, $gp, $sga, $nm, $hc, $currency);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Revenue Register — horizontal monthly format ──────────
    // Columns: Company*, LOB*, Category*, SubCategory*, Description*, [Apr-25...Mar-26], Currency*
    // * = optional, falls back to form selector or defaults
    // Each row = one entity (client/account); each month column = revenue amount
    case 'revenue-register':
        processHorizontalEntries($db, $inserted, $errors, $rows, 'revenue', 'Revenue', $company, 'USD', 0);
        break;

    // ── Cost Register — horizontal monthly format ─────────────
    // Same format as revenue-register but for expenses
    // Category should be "Cost of Sales" or "SG&A"
    case 'cost-register':
        processHorizontalEntries($db, $inserted, $errors, $rows, 'expense', 'Cost of Sales', $company, 'USD', 0);
        break;

    // ── Manpower Costs — horizontal monthly format ────────────
    // Columns: EmployeeID*, Name*, Dept*, [Apr-25...Mar-26], Currency*
    // Stored as expense entries (Cost of Sales → Manpower)
    case 'manpower-costs':
        if (empty($rows)) break;
        $cols = classifyColumns($rows[0]);
        if (empty($cols['month'])) { $errors[] = "No month columns (e.g. Apr-25) found."; break; }
        $toAgg = [];
        $stmt = $db->prepare(
            "INSERT INTO financial_entries (company_id,lob,entry_type,category,sub_category,description,fy_year,month,amount,currency,upload_log_id)
             VALUES (?,?,?,?,?,?,?,?,?,?,?)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $skip = v($row, 'Employee ID', 'EmployeeID', 'EmpID', 'Name', 'Employee ID');
            $firstVal = trim(array_values($row)[0] ?? '');
            if (in_array(strtolower($firstVal), ['total', 'grand total', ''])) continue;

            $compCode = v($row, 'Company', 'company') ?: $company;
            $cid = findCompanyId($db, $compCode);
            if (!$cid) { $errors[] = "Row ".($i+1).": Company '$compCode' not found"; continue; }

            $lob  = v($row, 'LOB', 'lob', 'Business Unit') ?: 'FSM';
            $dept = v($row, 'DEPT', 'Dept', 'Department') ?: '';
            $name = v($row, 'NEW EMPLOYEE NAME', 'Consultant Name', 'Name', 'Employee Name') ?: '';
            $curr = v($row, 'Currency', 'currency') ?: 'AED';
            $expType = v($row, 'EXPENSE TYPE', 'expense_type', 'ExpenseType') ?: 'Manpower';

            foreach ($cols['month'] as $col => $p) {
                $rawVal = $row[$col] ?? '';
                $amount = (float)preg_replace('/[^0-9.\-]/', '', str_replace(',', '', $rawVal));
                if ($amount == 0) continue;

                $fy  = $p['fy_year'];
                $mon = $p['month'];
                $entryType = 'expense';
                $cat = 'Cost of Sales';
                $subCat = $expType ?: 'Manpower';

                $zeroLog = 0;
                $stmt->bind_param("isssssiidsi", $cid, $lob, $entryType, $cat, $subCat, $name, $fy, $mon, $amount, $curr, $zeroLog);
                $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1)." ($col): ".$stmt->error);
                $toAgg[$cid.'|'.$lob.'|'.$fy.'|'.$mon.'|'.$curr] = [$cid,$lob,$fy,$mon,$curr];
            }
        }
        foreach ($toAgg as $args) aggregateToFinancialData($db, $args[0],$args[1],$args[2],$args[3],$args[4],0);
        break;

    // ── Invoice Data — tabular format ─────────────────────────
    // Handles Qatar Invoice / Elixir Billing formats
    // Columns: InvoiceNo, Customer, InvoiceDate, Currency, InvoiceValue, TaxAmount, Description, Company, LOB, Status
    case 'invoice-data':
        $stmt = $db->prepare(
            "INSERT INTO invoices (invoice_no,company_id,customer_id,lob,invoice_date,due_date,currency,amount,tax_amount,status)
             VALUES (?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               amount=VALUES(amount), tax_amount=VALUES(tax_amount), status=VALUES(status)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for invoices: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $invNo = v($row, 'InvoiceNo', 'Invoice No', 'Invoice #', 'Invoice Number', 'InvoiceNumber') ?: '';
            if (!$invNo) { $errors[] = "Row ".($i+1).": InvoiceNo is required"; continue; }

            $compCode = v($row, 'Company', 'company') ?: $company;
            $cid = findCompanyId($db, $compCode);
            if (!$cid) { $errors[] = "Row ".($i+1).": Company '$compCode' not found"; continue; }

            $custVal  = v($row, 'Customer', 'Customer Name', 'CLIENT NAME', 'Client Name') ?: '';
            $custId   = $custVal ? findCustomerId($db, $custVal) : null;
            if (!$custId) {
                // Auto-create customer if not found
                $ec = $db->real_escape_string($custVal);
                $db->query("INSERT IGNORE INTO customers (code,name,region) VALUES ('AUTO-".substr(md5($custVal),0,6)."','$ec','')");
                $custId = $db->insert_id ?: null;
            }

            $lob       = v($row, 'LOB', 'lob') ?: 'FSM';
            $invDate   = v($row, 'InvoiceDate', 'Invoice Date', 'Invoice Month') ?: date('Y-m-d');
            $dueDate   = v($row, 'DueDate', 'Due Date') ?: date('Y-m-d', strtotime($invDate . ' +30 days'));
            $curr      = v($row, 'Currency', 'FCY', 'currency') ?: 'USD';
            $amount    = (float)preg_replace('/[^0-9.\-]/', '', str_replace(',', '', v($row, 'InvoiceValue', 'Invoice Value', 'Amount', 'Invoice Amt') ?: '0'));
            $tax       = (float)preg_replace('/[^0-9.\-]/', '', str_replace(',', '', v($row, 'TaxAmount', 'IGST @ 18%', 'Tax', 'tax_amount') ?: '0'));
            $status    = v($row, 'Status', 'status') ?: 'sent';
            $custIdVal = $custId ?? 0;   // bind_param requires a variable, not an expression

            $stmt->bind_param("siissssdds", $invNo, $cid, $custIdVal, $lob, $invDate, $dueDate, $curr, $amount, $tax, $status);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Employee Master ───────────────────────────────────────
    case 'employee':
        $stmt = $db->prepare(
            "INSERT INTO employees (emp_code,name,company_id,department,designation,cost_per_month,currency,join_date)
             VALUES (?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               name=VALUES(name), company_id=VALUES(company_id), department=VALUES(department),
               designation=VALUES(designation), cost_per_month=VALUES(cost_per_month),
               currency=VALUES(currency), join_date=VALUES(join_date)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for employees: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $empCode = v($row, 'EmpCode', 'emp_code', 'EmpID', 'Employee ID', 'EmployeeID');
            $name    = v($row, 'Name', 'name', 'NEW EMPLOYEE NAME', 'Consultant Name', 'Employee Name');
            if (!$name) { $errors[] = "Row ".($i+1).": Name is required"; continue; }
            if (!$empCode) {
                $res = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM employees");
                $empCode = 'EMP-' . str_pad((int)$res->fetch_assoc()['next'], 3, '0', STR_PAD_LEFT);
            }

            $compCode = v($row, 'Company', 'company') ?: $company;
            $cid  = $compCode ? (findCompanyId($db, $compCode) ?? 0) : 0;
            $dept  = v($row, 'Department', 'department', 'DEPT', 'Dept') ?: '';
            $desig = v($row, 'Designation', 'designation', 'Role') ?: '';
            $cost  = (float)(v($row, 'CostPerMonth', 'cost_per_month', 'CTC', 'Monthly CTC') ?: 0);
            $curr  = v($row, 'Currency', 'currency') ?: 'USD';
            $jd    = v($row, 'JoinDate', 'join_date', 'Date of Joining') ?: date('Y-m-d');

            $stmt->bind_param("ssissdss", $empCode, $name, $cid, $dept, $desig, $cost, $curr, $jd);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Customer Master ───────────────────────────────────────
    case 'customer':
        $stmt = $db->prepare(
            "INSERT INTO customers (code,name,industry,country,region)
             VALUES (?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               name=VALUES(name), industry=VALUES(industry),
               country=VALUES(country), region=VALUES(region)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for customers: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $code = v($row, 'Code', 'code', 'CustomerCode');
            $name = v($row, 'Name', 'name', 'CustomerName', 'Customer Name', 'CLIENT NAME');
            if (!$name) { $errors[] = "Row ".($i+1).": Name is required"; continue; }
            if (!$code) {
                $res = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM customers");
                $code = 'CUST-' . str_pad((int)$res->fetch_assoc()['next'], 3, '0', STR_PAD_LEFT);
            }

            $industry = v($row, 'Industry', 'industry') ?: '';
            $country  = v($row, 'Country', 'country') ?: '';
            $region   = v($row, 'Region', 'region') ?: '';

            $stmt->bind_param("sssss", $code, $name, $industry, $country, $region);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Revenue & Expense Codes ───────────────────────────────
    case 'revenue-expense':
        $stmt = $db->prepare(
            "INSERT INTO revenue_expense_codes (code,description,type,category,cost_type)
             VALUES (?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               description=VALUES(description), type=VALUES(type),
               category=VALUES(category), cost_type=VALUES(cost_type)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for revenue_expense_codes: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $code = v($row, 'Code', 'code');
            $desc = v($row, 'Description', 'description');
            if (!$code || !$desc) { $errors[] = "Row ".($i+1).": Code and Description are required"; continue; }

            $type     = strtolower(v($row, 'Type', 'type') ?: 'expense');
            if (!in_array($type, ['revenue', 'expense'])) $type = 'expense';
            $category = v($row, 'Category', 'category') ?: '';
            $costType = v($row, 'CostType', 'cost_type') ?: 'N/A';

            $stmt->bind_param("sssss", $code, $desc, $type, $category, $costType);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Sales Contracts ───────────────────────────────────────
    case 'sales-contracts':
        $stmt = $db->prepare(
            "INSERT INTO sales_contracts
             (contract_no,company_id,customer_id,description,lob,contract_value,currency,start_date,end_date,status)
             VALUES (?,?,?,?,?,?,?,?,?,?)
             ON DUPLICATE KEY UPDATE
               description=VALUES(description), lob=VALUES(lob),
               contract_value=VALUES(contract_value), currency=VALUES(currency),
               start_date=VALUES(start_date), end_date=VALUES(end_date), status=VALUES(status)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for sales_contracts: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $contractNo  = v($row, 'ContractNo', 'contract_no');
            if (!$contractNo) { $errors[] = "Row ".($i+1).": ContractNo is required"; continue; }

            $compCode = v($row, 'Company', 'company') ?: $company;
            $cid = findCompanyId($db, $compCode);
            if (!$cid) { $errors[] = "Row ".($i+1).": Company '$compCode' not found"; continue; }

            $custVal = v($row, 'Customer', 'customer');
            $custId  = $custVal ? findCustomerId($db, $custVal) : null;
            if (!$custId) { $errors[] = "Row ".($i+1).": Customer '$custVal' not found"; continue; }

            $desc      = v($row, 'Description', 'description') ?: '';
            $lob       = v($row, 'LOB', 'lob') ?: '';
            $value     = (float)(v($row, 'ContractValue', 'contract_value', 'Value') ?: 0);
            $curr      = v($row, 'Currency', 'currency') ?: 'USD';
            $startDate = v($row, 'StartDate', 'start_date') ?: '';
            $endDate   = v($row, 'EndDate', 'end_date') ?: '';
            $status    = v($row, 'Status', 'status') ?: 'active';

            $stmt->bind_param("siissdssss", $contractNo, $cid, $custId, $desc, $lob, $value, $curr, $startDate, $endDate, $status);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    // ── Resource Allocation ───────────────────────────────────
    case 'resource-allocation':
        $stmt = $db->prepare(
            "INSERT INTO resource_allocations (project_id,employee_id,role,allocation_pct,start_date,end_date,billable)
             VALUES (?,?,?,?,?,?,?)"
        );
        if (!$stmt) { $errors[] = "DB prepare failed for resource_allocations: " . $db->error; break; }
        foreach ($rows as $i => $row) {
            $empCode     = v($row, 'EmployeeCode', 'EmpCode', 'EmpID', 'emp_code');
            $projectCode = v($row, 'ProjectCode', 'project_code');
            if (!$empCode || !$projectCode) { $errors[] = "Row ".($i+1).": EmployeeCode and ProjectCode are required"; continue; }

            $empId  = findEmployeeId($db, $empCode);
            $projId = findProjectId($db, $projectCode);
            if (!$empId)  { $errors[] = "Row ".($i+1).": Employee '$empCode' not found"; continue; }
            if (!$projId) { $errors[] = "Row ".($i+1).": Project '$projectCode' not found"; continue; }

            $role      = v($row, 'Role', 'role') ?: '';
            $allocPct  = (float)(v($row, 'AllocationPct', 'allocation_pct') ?: 0);
            $startDate = v($row, 'StartDate', 'start_date') ?: '';
            $endDate   = v($row, 'EndDate', 'end_date') ?: '';
            $billable  = (int)(v($row, 'Billable', 'billable') ?: 0);

            $stmt->bind_param("iisdssi", $projId, $empId, $role, $allocPct, $startDate, $endDate, $billable);
            $stmt->execute() ? $inserted++ : ($errors[] = "Row ".($i+1).": ".$stmt->error);
        }
        break;

    default:
        error("Unknown upload module: $module");
}

// ─── Log the upload ───────────────────────────────────────────
$total  = count($rows);
$status = count($errors) === 0 ? 'Success' : ($inserted > 0 ? 'Partial' : 'Failed');

$em = $db->real_escape_string($module);
$ef = $db->real_escape_string($fileName);
$ec = $db->real_escape_string($company);
$ep = $db->real_escape_string($period);
$eu = $db->real_escape_string($user);
$ec2 = count($errors);
$db->query("INSERT INTO upload_logs
  (module,file_name,company,period,uploaded_by,records_total,records_inserted,errors_count,status)
  VALUES ('$em','$ef','$ec','$ep','$eu',$total,$inserted,$ec2,'$status')");
$logId = $db->insert_id;

success(['inserted' => $inserted, 'total' => $total, 'errors' => $errors, 'log_id' => $logId, 'status' => $status]);
