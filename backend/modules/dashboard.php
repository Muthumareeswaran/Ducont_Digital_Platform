<?php
$db = getDB();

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
