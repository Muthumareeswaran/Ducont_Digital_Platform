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
    $region     = $_GET['region'] ?? '';
    $userId     = (int)($_GET['user_id'] ?? 0);

    $rClause  = $region ? " AND co.region = '"  . $db->real_escape_string($region) . "'" : '';
    $rSummary = $region ? " AND co.region = '"  . $db->real_escape_string($region) . "'" : '';
    $uClause  = $userId ? " AND co.id IN (SELECT company_id FROM user_companies WHERE user_id = $userId)" : '';
    $cClause  = (isset($_GET['company_id']) && (int)$_GET['company_id'] > 0)
                ? " AND co.id = " . (int)$_GET['company_id']
                : '';

    $fyParam = (int)($_GET['fy_year'] ?? 0);
    if ($fyParam > 0) {
        $fy_year = $fyParam;
    } else {
        // Auto-detect from the most recent transaction (invoice OR expense)
        $inv_row = $db->query("SELECT MAX(i.invoice_date) AS latest
            FROM invoices i JOIN companies co ON i.company_id = co.id
            WHERE i.invoice_date IS NOT NULL AND i.invoice_date > '0000-00-00'$rClause$uClause$cClause")->fetch_assoc();
        $exp_row_date = $db->query("SELECT MAX(e.exp_date) AS latest
            FROM expenses e JOIN companies co ON e.company_id = co.id
            WHERE e.exp_date IS NOT NULL AND e.exp_date > '0000-00-00'$rClause$uClause$cClause")->fetch_assoc();

        $latest_inv = $inv_row['latest'] ?? null;
        $latest_exp = $exp_row_date['latest'] ?? null;

        // Take the more recent of the two dates
        if ($latest_inv && $latest_exp) {
            $latest = $latest_inv > $latest_exp ? $latest_inv : $latest_exp;
        } else {
            $latest = $latest_inv ?: ($latest_exp ?: null);
        }

        if ($latest) {
            $latestYear  = (int)date('Y', strtotime($latest));
            $latestMonth = (int)date('n', strtotime($latest));
            $fy_year = $latestMonth >= 4 ? $latestYear : $latestYear - 1;
        } else {
            $fy_year = (int)date('n') >= 4 ? (int)date('Y') : (int)date('Y') - 1;
        }
    }

    // FY date range: Apr $fy_year → Mar ($fy_year+1)
    $fy_next   = $fy_year + 1;
    $fyInvoice = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4) OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
    $fyExpense = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4) OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

    // KPI: Revenue from invoices
    $rev_row = $db->query("SELECT COALESCE(SUM(i.amount), 0) AS total_revenue
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rClause$uClause$cClause")->fetch_assoc();
    $total_revenue = (float)($rev_row['total_revenue'] ?? 0);

    // KPI: Expenses from expenses table
    $exp_row = $db->query("SELECT COALESCE(SUM(e.amount), 0) AS total_expenses
        FROM expenses e
        JOIN companies co ON e.company_id = co.id
        WHERE $fyExpense$rClause$uClause$cClause")->fetch_assoc();
    $total_expenses = (float)($exp_row['total_expenses'] ?? 0);

    $total_nm = $total_revenue - $total_expenses;

    // KPI: Active headcount (employees)
    $hc_row = $db->query("SELECT COUNT(*) AS headcount
        FROM employees emp
        JOIN companies co ON emp.company_id = co.id
        WHERE emp.active = 1$rClause$uClause$cClause")->fetch_assoc();
    $avg_headcount = (int)($hc_row['headcount'] ?? 0);

    // Active companies count
    $companies_count = $db->query("SELECT COUNT(*) AS cnt FROM companies co WHERE co.active=1$rClause$uClause$cClause")->fetch_assoc()['cnt'];

    // Active projects count
    $projects_count = $db->query("SELECT COUNT(*) AS cnt FROM projects p JOIN companies co ON p.company_id = co.id WHERE p.status IN ('active','in_progress')$rClause$uClause$cClause")->fetch_assoc()['cnt'];

    // Business summary: revenue by lob + region from invoices
    $summary_result = $db->query("SELECT i.lob, co.region,
        SUM(i.amount) AS revenue,
        SUM(i.amount) AS gross_profit,
        SUM(i.amount) AS net_margin
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rSummary$uClause$cClause AND i.lob IS NOT NULL AND i.lob != ''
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
        WHERE $fyInvoice$rClause$uClause$cClause AND i.lob IS NOT NULL AND i.lob != ''
        GROUP BY MONTH(i.invoice_date), i.lob
        ORDER BY MONTH(i.invoice_date), i.lob");
    $trend = [];
    while ($row = $trend_result->fetch_assoc()) $trend[] = $row;

    // Recent invoices — filtered by selected FY
    $invoices_result = $db->query("SELECT i.invoice_no, i.amount, i.currency, i.status, i.invoice_date, c.name AS customer_name
        FROM invoices i
        LEFT JOIN customers c ON i.customer_id = c.id
        JOIN companies co ON i.company_id = co.id
        WHERE $fyInvoice$rClause$uClause$cClause
        ORDER BY i.invoice_date DESC LIMIT 8");
    $recent_invoices = [];
    while ($row = $invoices_result->fetch_assoc()) $recent_invoices[] = $row;

    // Expenses by category — filtered by selected FY
    // GROUP BY 1 (positional) avoids MySQL strict-mode issues with expression grouping
    $expcat_result = $db->query("
        SELECT
            CASE
                WHEN rc.category    IS NOT NULL AND TRIM(rc.category)    != '' THEN TRIM(rc.category)
                WHEN rc.description IS NOT NULL AND TRIM(rc.description) != '' THEN TRIM(rc.description)
                ELSE 'Other'
            END AS category,
            SUM(e.amount) AS total_amount
        FROM expenses e
        JOIN companies co ON e.company_id = co.id
        LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
        WHERE $fyExpense$rClause$uClause$cClause
        GROUP BY 1
        ORDER BY 2 DESC
        LIMIT 6
    ");
    $expenses_by_category = [];
    if ($expcat_result) {
        $expcat_total = 0;
        $expcat_rows  = [];
        while ($row = $expcat_result->fetch_assoc()) {
            $expcat_rows[]  = $row;
            $expcat_total  += (float)$row['total_amount'];
        }
        foreach ($expcat_rows as $row) {
            $expenses_by_category[] = [
                'category' => $row['category'],
                'amount'   => (float)$row['total_amount'],
                'pct'      => $expcat_total > 0 ? round((float)$row['total_amount'] / $expcat_total * 100) : 0,
            ];
        }
    }

    // Top 5 customers by revenue — filtered by selected FY
    $topcust_result = $db->query("
        SELECT cu.name AS customer_name,
               SUM(i.amount) AS ytd_revenue,
               COUNT(i.id)   AS invoice_count
        FROM invoices i
        JOIN companies co ON i.company_id = co.id
        LEFT JOIN customers cu ON i.customer_id = cu.id
        WHERE $fyInvoice$rClause$uClause$cClause
          AND cu.name IS NOT NULL AND cu.name != ''
        GROUP BY cu.name
        ORDER BY ytd_revenue DESC
        LIMIT 5
    ");
    $top_customers = [];
    if ($topcust_result) {
        while ($row = $topcust_result->fetch_assoc()) {
            $top_customers[] = [
                'customer_name' => $row['customer_name'],
                'ytd_revenue'   => (float)$row['ytd_revenue'],
                'invoice_count' => (int)$row['invoice_count'],
            ];
        }
    }

    // Company-level summary: revenue minus expenses per company
    $fyInvSub = "((YEAR(invoice_date) = $fy_year AND MONTH(invoice_date) >= 4) OR (YEAR(invoice_date) = $fy_next AND MONTH(invoice_date) <= 3))";
    $fyExpSub = "((YEAR(exp_date)     = $fy_year AND MONTH(exp_date)     >= 4) OR (YEAR(exp_date)     = $fy_next AND MONTH(exp_date)     <= 3))";
    $company_result = $db->query("
        SELECT co.id AS company_id, co.name AS company_name,
               COALESCE(co.code, '') AS company_code,
               COALESCE(inv.total_revenue,  0)                                    AS revenue,
               COALESCE(inv.total_revenue,  0) - COALESCE(exp.total_expenses, 0) AS net_margin
        FROM companies co
        LEFT JOIN (
            SELECT company_id, SUM(amount) AS total_revenue
            FROM invoices
            WHERE $fyInvSub AND invoice_date IS NOT NULL AND invoice_date > '0000-00-00'
            GROUP BY company_id
        ) inv ON inv.company_id = co.id
        LEFT JOIN (
            SELECT company_id, SUM(amount) AS total_expenses
            FROM expenses
            WHERE $fyExpSub
            GROUP BY company_id
        ) exp ON exp.company_id = co.id
        WHERE co.active = 1$rClause$uClause$cClause
        ORDER BY net_margin DESC
    ");
    $company_summary = [];
    while ($row = $company_result->fetch_assoc()) {
        $company_summary[] = [
            'company_id'   => (int)$row['company_id'],
            'company_name' => $row['company_name'],
            'company_code' => $row['company_code'],
            'revenue'      => (float)$row['revenue'],
            'net_margin'   => (float)$row['net_margin'],
        ];
    }

    success([
        'fy_year' => $fy_year,
        'kpi' => [
            'total_revenue'   => round($total_revenue, 2),
            'total_expenses'  => round($total_expenses, 2),
            'total_gp'        => round($total_nm, 2),
            'total_nm'        => round($total_nm, 2),
            'avg_headcount'   => $avg_headcount,
            'companies'       => (int)$companies_count,
            'active_projects' => (int)$projects_count,
        ],
        'business_summary'      => $summary,
        'revenue_trend'         => $trend,
        'recent_invoices'       => $recent_invoices,
        'expenses_by_category'  => $expenses_by_category,
        'top_customers'         => $top_customers,
        'company_summary'       => $company_summary,
    ]);
}

error("Method not allowed", 405);
