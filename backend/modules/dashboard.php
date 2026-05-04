<?php
$db = getDB();

if ($method === 'GET') {
    $fy_year = isset($_GET['fy_year']) ? (int)$_GET['fy_year'] : 2025;

    // KPI totals
    $kpi = $db->query("SELECT
        SUM(revenue)     AS total_revenue,
        SUM(gross_profit) AS total_gp,
        SUM(net_margin)  AS total_nm,
        SUM(headcount)   / COUNT(DISTINCT month) AS avg_headcount
        FROM financial_data WHERE fy_year = $fy_year")->fetch_assoc();

    // Active companies count
    $companies_count = $db->query("SELECT COUNT(*) AS cnt FROM companies WHERE active=1")->fetch_assoc()['cnt'];

    // Active projects count
    $projects_count = $db->query("SELECT COUNT(*) AS cnt FROM projects WHERE status IN ('active','in_progress')")->fetch_assoc()['cnt'];

    // Business summary matrix: region x lob
    $summary_result = $db->query("SELECT lob, region,
        SUM(revenue) AS revenue,
        SUM(gross_profit) AS gross_profit,
        SUM(net_margin) AS net_margin
        FROM v_business_summary
        WHERE fy_year = $fy_year
        GROUP BY lob, region
        ORDER BY lob, region");
    $summary = [];
    while ($row = $summary_result->fetch_assoc()) $summary[] = $row;

    // Revenue trend by month + lob
    $trend_result = $db->query("SELECT f.month, f.lob,
        SUM(f.revenue) AS revenue,
        SUM(f.gross_profit) AS gross_profit
        FROM financial_data f
        WHERE f.fy_year = $fy_year
        GROUP BY f.month, f.lob
        ORDER BY f.month, f.lob");
    $trend = [];
    while ($row = $trend_result->fetch_assoc()) $trend[] = $row;

    // Recent invoices
    $invoices_result = $db->query("SELECT i.invoice_no, i.amount, i.currency, i.status, i.invoice_date, c.name AS customer_name
        FROM invoices i LEFT JOIN customers c ON i.customer_id = c.id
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
