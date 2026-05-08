<?php
$db = getDB();

// ─── Admin Dashboard endpoint ────────────────────────────────────────────────
if ($method === 'GET' && ($action ?? '') === 'admin') {

    // Normalise: 'all' means no filter; otherwise keep the region code as-is (e.g. 'ME','IND')
    $rawRegion = strtoupper(trim($_GET['region'] ?? ''));
    $r = ($rawRegion === '' || $rawRegion === 'ALL') ? 'all' : $rawRegion;
    $cid = (int)($_GET['company_id'] ?? 0);

    // ── KPI counts — always region-scoped via prepared statements ────────────
    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM companies WHERE active=1 AND (? = 'all' OR region = ?) AND (? = 0 OR id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $companies_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM customers WHERE active=1 AND (? = 'all' OR region = ?)");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $customers_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM employees e LEFT JOIN companies c ON c.id=e.company_id WHERE e.active=1 AND (? = 'all' OR c.region = ?) AND (? = 0 OR e.company_id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $employees_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM projects p LEFT JOIN companies co ON co.id=p.company_id WHERE p.status='active' AND (? = 'all' OR co.region = ?) AND (? = 0 OR p.company_id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $projects_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    // ── KPI subtitles ─────────────────────────────────────────────────────────
    $stmt = $db->prepare("SELECT COUNT(DISTINCT region) AS n FROM companies WHERE active=1 AND (? = 'all' OR region = ?) AND (? = 0 OR id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $regions_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM customers WHERE active=1 AND (? = 'all' OR region = ?) AND MONTH(created_at)=MONTH(CURDATE()) AND YEAR(created_at)=YEAR(CURDATE())");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $new_this_month = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(DISTINCT e.department) AS n FROM employees e LEFT JOIN companies c ON c.id=e.company_id WHERE e.active=1 AND (? = 'all' OR c.region = ?) AND (? = 0 OR e.company_id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $departments_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM projects p LEFT JOIN companies co ON co.id=p.company_id WHERE p.status='on-hold' AND (? = 'all' OR co.region = ?) AND (? = 0 OR p.company_id = ?)");
    $stmt->bind_param('ssii', $r, $r, $cid, $cid); $stmt->execute();
    $on_hold_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    // ── Chart 1: Employee count per company ───────────────────────────────────
    $emp_by_company = [];
    $stmt = $db->prepare(
        "SELECT c.name AS company_name, COUNT(e.id) AS employee_count
         FROM companies c
         LEFT JOIN employees e ON e.company_id = c.id AND e.active = 1
         WHERE (? = 'all' OR c.region = ?) AND (? = 0 OR c.id = ?)
         GROUP BY c.id, c.name
         ORDER BY employee_count DESC"
    );
    $stmt->bind_param('ssii', $r, $r, $cid, $cid);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) $emp_by_company[] = $row;

    // ── Chart 2: Project status breakdown ─────────────────────────────────────
    $project_status = [];
    $stmt = $db->prepare(
        "SELECT p.status AS name, COUNT(*) AS value
         FROM projects p LEFT JOIN companies co ON co.id=p.company_id
         WHERE (? = 'all' OR co.region = ?) AND (? = 0 OR p.company_id = ?)
         GROUP BY p.status ORDER BY value DESC"
    );
    $stmt->bind_param('ssii', $r, $r, $cid, $cid);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) {
        $project_status[] = ['name' => $row['name'], 'value' => (int)$row['value']];
    }

    // ── Chart 3: Monthly onboarding (last 12 months) ──────────────────────────
    $onboarding_raw = [];
    $stmt = $db->prepare(
        "SELECT DATE_FORMAT(e.join_date,'%Y-%m') AS month_key, COUNT(*) AS cnt
         FROM employees e LEFT JOIN companies c ON c.id=e.company_id
         WHERE e.join_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
           AND (? = 'all' OR c.region = ?) AND (? = 0 OR e.company_id = ?)
         GROUP BY month_key ORDER BY month_key"
    );
    $stmt->bind_param('ssii', $r, $r, $cid, $cid);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) $onboarding_raw[$row['month_key']] = (int)$row['cnt'];
    $onboarding = [];
    for ($i = 11; $i >= 0; $i--) {
        $key = date('Y-m', strtotime("-$i months"));
        $onboarding[] = ['month' => date('M Y', strtotime("-$i months")), 'joiners' => $onboarding_raw[$key] ?? 0];
    }

    // ── Menu access summary (global — no region scope) ────────────────────────
    $menu_summary = [];
    $r4 = $db->query(
        "SELECT role AS role_name, designation AS designation_name,
                COUNT(*) AS total_screens,
                SUM(can_create) AS screens_create,
                SUM(can_read)   AS screens_read,
                SUM(can_update) AS screens_update,
                SUM(can_delete) AS screens_delete
         FROM role_menu_access
         GROUP BY role, designation
         ORDER BY role, designation"
    );
    while ($row = $r4->fetch_assoc()) $menu_summary[] = $row;

    success([
        'kpi' => [
            'companies'      => $companies_kpi,
            'customers'      => $customers_kpi,
            'employees'      => $employees_kpi,
            'projects'       => $projects_kpi,
            'regions_count'  => $regions_count,
            'new_this_month' => $new_this_month,
            'departments'    => $departments_count,
            'on_hold'        => $on_hold_count,
        ],
        'emp_by_company' => $emp_by_company,
        'project_status' => $project_status,
        'onboarding'     => $onboarding,
        'menu_summary'   => $menu_summary,
    ]);
}

// ─── Finance Dashboard endpoint ───────────────────────────────────────────────
if ($method === 'GET') {
    $fy_year    = isset($_GET['fy_year']) ? (int)$_GET['fy_year'] : 2025;
    $region     = $_GET['region'] ?? '';
    $company_id = isset($_GET['company_id']) ? (int)$_GET['company_id'] : 0;

    $rClause   = $region     ? " AND co.region = '"    . $db->real_escape_string($region) . "'" : '';
    $rSummary  = $region     ? " AND region = '"       . $db->real_escape_string($region) . "'" : '';
    $cClause   = $company_id ? " AND f.company_id = $company_id"  : '';
    $coCClause = $company_id ? " AND co.id = $company_id"         : '';
    $pCClause  = $company_id ? " AND p.company_id = $company_id"  : '';
    $iCClause  = $company_id ? " AND i.company_id = $company_id"  : '';

    // KPI totals
    $kpi = $db->query("SELECT
        SUM(f.revenue)      AS total_revenue,
        SUM(f.gross_profit) AS total_gp,
        SUM(f.net_margin)   AS total_nm,
        SUM(f.headcount) / NULLIF(COUNT(DISTINCT f.month), 0) AS avg_headcount
        FROM financial_data f
        JOIN companies co ON f.company_id = co.id
        WHERE f.fy_year = $fy_year$rClause$cClause")->fetch_assoc();

    // Active companies count
    $companies_count = $db->query("SELECT COUNT(*) AS cnt FROM companies co WHERE co.active=1$rClause$coCClause")->fetch_assoc()['cnt'];

    // Active projects count
    $projects_count = $db->query("SELECT COUNT(*) AS cnt FROM projects p JOIN companies co ON p.company_id = co.id WHERE p.status IN ('active','in_progress')$rClause$pCClause")->fetch_assoc()['cnt'];

    // Business summary matrix: region × lob (company-scoped via financial_data join when needed)
    $summary_result = $db->query("SELECT lob, region,
        SUM(revenue) AS revenue,
        SUM(gross_profit) AS gross_profit,
        SUM(net_margin) AS net_margin
        FROM v_business_summary
        WHERE fy_year = $fy_year$rSummary
        GROUP BY lob, region
        ORDER BY lob, region");
    $summary = [];
    while ($row = $summary_result->fetch_assoc()) $summary[] = $row;

    // Revenue trend by month + lob
    $trend_result = $db->query("SELECT f.month, f.lob,
        SUM(f.revenue) AS revenue,
        SUM(f.gross_profit) AS gross_profit
        FROM financial_data f
        JOIN companies co ON f.company_id = co.id
        WHERE f.fy_year = $fy_year$rClause$cClause
        GROUP BY f.month, f.lob
        ORDER BY f.month, f.lob");
    $trend = [];
    while ($row = $trend_result->fetch_assoc()) $trend[] = $row;

    // Recent invoices
    $invoices_result = $db->query("SELECT i.invoice_no, i.amount, i.currency, i.status, i.invoice_date, c.name AS customer_name
        FROM invoices i
        LEFT JOIN customers c ON i.customer_id = c.id
        JOIN companies co ON i.company_id = co.id
        WHERE 1=1$rClause$iCClause
        ORDER BY i.invoice_date DESC LIMIT 5");
    $recent_invoices = [];
    while ($row = $invoices_result->fetch_assoc()) $recent_invoices[] = $row;

    success([
        'kpi' => [
            'total_revenue'   => round((float)($kpi['total_revenue'] ?? 0), 2),
            'total_gp'        => round((float)($kpi['total_gp'] ?? 0), 2),
            'total_nm'        => round((float)($kpi['total_nm'] ?? 0), 2),
            'avg_headcount'   => round((float)($kpi['avg_headcount'] ?? 0)),
            'companies'       => (int)$companies_count,
            'active_projects' => (int)$projects_count,
        ],
        'business_summary' => $summary,
        'revenue_trend'    => $trend,
        'recent_invoices'  => $recent_invoices,
    ]);
}

error("Method not allowed", 405);
