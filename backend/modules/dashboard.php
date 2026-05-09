<?php
$db = getDB();

// ─── Admin Dashboard endpoint ────────────────────────────────────────────────
if ($method === 'GET' && ($action ?? '') === 'admin') {

    // Normalise: 'all' means no filter; otherwise keep the region code as-is (e.g. 'ME','IND')
    $rawRegion = strtoupper(trim($_GET['region'] ?? ''));
    $r = ($rawRegion === '' || $rawRegion === 'ALL') ? 'all' : $rawRegion;

    $userId  = (int)($_GET['user_id'] ?? 0);
    $uComp   = $userId ? " AND id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';
    $uEmp    = $userId ? " AND e.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';
    $uProj   = $userId ? " AND p.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';
    $uC      = $userId ? " AND c.id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';

    // ── KPI counts — region-scoped via prepared statements ───────────────────
    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM companies WHERE active=1 AND (? = 'all' OR region = ?)$uComp");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $companies_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM customers WHERE active=1 AND (? = 'all' OR region = ?)");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $customers_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM employees e LEFT JOIN companies c ON c.id=e.company_id WHERE e.active=1 AND (? = 'all' OR c.region = ?)$uEmp");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $employees_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM projects p LEFT JOIN companies co ON co.id=p.company_id WHERE p.status='active' AND (? = 'all' OR co.region = ?)$uProj");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $projects_kpi = (int)$stmt->get_result()->fetch_assoc()['n'];

    // ── KPI subtitles ─────────────────────────────────────────────────────────
    $stmt = $db->prepare("SELECT COUNT(DISTINCT region) AS n FROM companies WHERE active=1 AND (? = 'all' OR region = ?)$uComp");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $regions_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM customers WHERE active=1 AND (? = 'all' OR region = ?) AND MONTH(created_at)=MONTH(CURDATE()) AND YEAR(created_at)=YEAR(CURDATE())");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $new_this_month = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(DISTINCT e.department) AS n FROM employees e LEFT JOIN companies c ON c.id=e.company_id WHERE e.active=1 AND (? = 'all' OR c.region = ?)$uEmp");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $departments_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    $stmt = $db->prepare("SELECT COUNT(*) AS n FROM projects p LEFT JOIN companies co ON co.id=p.company_id WHERE p.status='on-hold' AND (? = 'all' OR co.region = ?)$uProj");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $on_hold_count = (int)$stmt->get_result()->fetch_assoc()['n'];

    // ── Chart 1: Employee count per company ───────────────────────────────────
    $emp_by_company = [];
    $stmt = $db->prepare(
        "SELECT c.name AS company_name, COUNT(e.id) AS employee_count
         FROM companies c
         LEFT JOIN employees e ON e.company_id = c.id AND e.active = 1
         WHERE (? = 'all' OR c.region = ?)$uC
         GROUP BY c.id, c.name
         ORDER BY employee_count DESC"
    );
    $stmt->bind_param('ss', $r, $r);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) $emp_by_company[] = $row;

    // ── Chart 2: Project status breakdown ─────────────────────────────────────
    $project_status = [];
    $stmt = $db->prepare(
        "SELECT p.status AS name, COUNT(*) AS value
         FROM projects p LEFT JOIN companies co ON co.id=p.company_id
         WHERE (? = 'all' OR co.region = ?)$uProj
         GROUP BY p.status ORDER BY value DESC"
    );
    $stmt->bind_param('ss', $r, $r);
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
           AND (? = 'all' OR c.region = ?)$uEmp
         GROUP BY month_key ORDER BY month_key"
    );
    $stmt->bind_param('ss', $r, $r);
    $stmt->execute();
    $res = $stmt->get_result();
    while ($row = $res->fetch_assoc()) $onboarding_raw[$row['month_key']] = (int)$row['cnt'];
    $onboarding = [];
    for ($i = 11; $i >= 0; $i--) {
        $key = date('Y-m', strtotime("-$i months"));
        $onboarding[] = ['month' => date('M Y', strtotime("-$i months")), 'joiners' => $onboarding_raw[$key] ?? 0];
    }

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
    ]);
}

// ─── Finance Dashboard endpoint ───────────────────────────────────────────────
if ($method === 'GET') {
    $fy_year    = isset($_GET['fy_year']) ? (int)$_GET['fy_year'] : 2025;
    $region     = $_GET['region'] ?? '';
    $userId     = (int)($_GET['user_id'] ?? 0);

    $rClause  = $region ? " AND co.region = '"  . $db->real_escape_string($region) . "'" : '';
    $rSummary = $region ? " AND co.region = '"  . $db->real_escape_string($region) . "'" : '';
    $uClause  = $userId ? " AND co.id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';

    // FY date range: Apr $fy_year → Mar ($fy_year+1)
    $fy_next   = $fy_year + 1;
    $fyInvoice = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4) OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
    $fyExpense = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4) OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

    // KPI: Revenue from invoices
    $rev_row = $db->query("SELECT COALESCE(SUM(i.amount), 0) AS total_revenue
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rClause$uClause")->fetch_assoc();
    $total_revenue = (float)($rev_row['total_revenue'] ?? 0);

    // KPI: Expenses from expenses table
    $exp_row = $db->query("SELECT COALESCE(SUM(e.amount), 0) AS total_expenses
        FROM expenses e
        JOIN companies co ON e.company_id = co.id
        WHERE $fyExpense$rClause$uClause")->fetch_assoc();
    $total_expenses = (float)($exp_row['total_expenses'] ?? 0);

    $total_nm = $total_revenue - $total_expenses;

    // KPI: Active headcount (employees)
    $hc_row = $db->query("SELECT COUNT(*) AS headcount
        FROM employees emp
        JOIN companies co ON emp.company_id = co.id
        WHERE emp.active = 1$rClause$uClause")->fetch_assoc();
    $avg_headcount = (int)($hc_row['headcount'] ?? 0);

    // Active companies count
    $companies_count = $db->query("SELECT COUNT(*) AS cnt FROM companies co WHERE co.active=1$rClause$uClause")->fetch_assoc()['cnt'];

    // Active projects count
    $projects_count = $db->query("SELECT COUNT(*) AS cnt FROM projects p JOIN companies co ON p.company_id = co.id WHERE p.status IN ('active','in_progress')$rClause$uClause")->fetch_assoc()['cnt'];

    // Business summary: revenue by lob + region from invoices
    $summary_result = $db->query("SELECT i.lob, co.region,
        SUM(i.amount) AS revenue,
        SUM(i.amount) AS gross_profit,
        SUM(i.amount) AS net_margin
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rSummary$uClause AND i.lob IS NOT NULL AND i.lob != ''
        GROUP BY i.lob, co.region
        ORDER BY i.lob, co.region");
    $summary = [];
    while ($row = $summary_result->fetch_assoc()) $summary[] = $row;

    // Revenue trend: monthly from invoices by lob
    $trend_result = $db->query("SELECT MONTH(i.invoice_date) AS month, i.lob,
        SUM(i.amount) AS revenue,
        SUM(i.amount) AS gross_profit
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rClause$uClause AND i.lob IS NOT NULL AND i.lob != ''
        GROUP BY MONTH(i.invoice_date), i.lob
        ORDER BY MONTH(i.invoice_date), i.lob");
    $trend = [];
    while ($row = $trend_result->fetch_assoc()) $trend[] = $row;

    // Recent invoices
    $invoices_result = $db->query("SELECT i.invoice_no, i.amount, i.currency, i.status, i.invoice_date, c.name AS customer_name
        FROM invoices i
        LEFT JOIN customers c ON i.customer_id = c.id
        JOIN companies co ON i.company_id = co.id
        WHERE 1=1$rClause$uClause
        ORDER BY i.invoice_date DESC LIMIT 5");
    $recent_invoices = [];
    while ($row = $invoices_result->fetch_assoc()) $recent_invoices[] = $row;

    success([
        'kpi' => [
            'total_revenue'   => round($total_revenue, 2),
            'total_gp'        => round($total_nm, 2),
            'total_nm'        => round($total_nm, 2),
            'avg_headcount'   => $avg_headcount,
            'companies'       => (int)$companies_count,
            'active_projects' => (int)$projects_count,
        ],
        'business_summary' => $summary,
        'revenue_trend'    => $trend,
        'recent_invoices'  => $recent_invoices,
    ]);
}

error("Method not allowed", 405);
