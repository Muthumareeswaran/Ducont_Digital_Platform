<?php
// HR Dashboard API — READ ONLY
// Queries: employees, companies, customers, invoices, expenses tables
$db = getDB();

$r = strtoupper(trim($_GET['region'] ?? ''));
$r = ($r === '' || $r === 'ALL') ? 'all' : $r;

switch ($action) {

  // ── KPIs ─────────────────────────────────────────────────────────────────
  case 'kpis':
    $stmt = $db->prepare("
      SELECT
        COUNT(e.id)                                                           AS total_employees,
        SUM(CASE WHEN MONTH(e.join_date) = MONTH(CURDATE())
             AND YEAR(e.join_date) = YEAR(CURDATE()) THEN 1 ELSE 0 END)      AS new_joiners_mtd,
        COUNT(DISTINCT NULLIF(TRIM(e.department), ''))                        AS departments,
        ROUND(AVG(TIMESTAMPDIFF(MONTH, e.join_date, CURDATE())), 1)          AS avg_tenure_months,
        COALESCE(SUM(e.cost_per_month), 0)                                   AS total_manpower_cost,
        COUNT(DISTINCT e.company_id)                                          AS total_companies
      FROM employees e
      LEFT JOIN companies c ON c.id = e.company_id
      WHERE e.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r);
    $stmt->execute();
    $kpis = $stmt->get_result()->fetch_assoc();

    $cs = $db->prepare("SELECT COUNT(*) AS cnt FROM customers WHERE active = 1 AND (? = 'all' OR region = ?)");
    $cs->bind_param('ss', $r, $r);
    $cs->execute();
    $kpis['total_customers'] = (int)$cs->get_result()->fetch_assoc()['cnt'];

    $kpis['total_employees']     = (int)($kpis['total_employees']     ?? 0);
    $kpis['new_joiners_mtd']     = (int)($kpis['new_joiners_mtd']     ?? 0);
    $kpis['departments']         = (int)($kpis['departments']         ?? 0);
    $kpis['avg_tenure_months']   = round((float)($kpis['avg_tenure_months'] ?? 0), 1);
    $kpis['total_manpower_cost'] = (float)($kpis['total_manpower_cost'] ?? 0);
    $kpis['total_companies']     = (int)($kpis['total_companies']     ?? 0);

    $mc = $db->prepare("
      SELECT c.transaction_currency AS currency, COALESCE(SUM(ex.amount), 0) AS total
      FROM expenses ex
      JOIN revenue_expense_codes rc ON rc.id = ex.rev_code_id
      JOIN companies c ON c.id = ex.company_id
      WHERE (? = 'all' OR c.region = ?)
        AND (rc.category REGEXP 'manpower|employee|salary'
             OR rc.description REGEXP 'manpower|employee|salary'
             OR rc.cost_type REGEXP 'manpower|employee|salary')
      GROUP BY c.transaction_currency
      ORDER BY total DESC
    ");
    $mc->bind_param('ss', $r, $r);
    $mc->execute();
    $mp_by_currency = [];
    $total_mp = 0;
    foreach ($mc->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      $mp_by_currency[] = ['currency' => $row['currency'], 'total' => (float)$row['total']];
      $total_mp += (float)$row['total'];
    }
    $kpis['total_manpower_cost'] = $total_mp;
    $kpis['manpower_by_currency'] = $mp_by_currency;
    $at = $db->prepare("
      SELECT COUNT(*) AS cnt
      FROM employees e
      JOIN companies c ON c.id = e.company_id
      WHERE e.active = 0 AND (? = 'all' OR c.region = ?)
    ");
    $at->bind_param('ss', $r, $r);
    $at->execute();
    $inactive = (int)$at->get_result()->fetch_assoc()['cnt'];
    $kpis['attrition_mtd']  = $inactive;
    $total_hc = $kpis['total_employees'] + $inactive;
    $kpis['attrition_rate'] = $total_hc > 0 ? round(($inactive / $total_hc) * 100, 1) : 0;

    $months = $kpis['avg_tenure_months'];
    $kpis['avg_tenure_label'] = $months >= 12
      ? floor($months / 12) . 'y ' . ($months % 12) . 'm'
      : $months . 'm';

    success($kpis);
    break;

  // ── Monthly Joining vs Attrition (last 12 months) ────────────────────────
  case 'joining_attrition':
    $months_map = [];
    for ($i = 11; $i >= 0; $i--) {
      $key = date('Y-m', strtotime("-$i months"));
      $months_map[$key] = ['month' => date('M Y', strtotime("-$i months")), 'joiners' => 0, 'attrition' => 0];
    }

    $sql = "
      SELECT DATE_FORMAT(e.join_date, '%Y-%m') AS month_key, COUNT(*) AS cnt
      FROM employees e
      JOIN companies c ON c.id = e.company_id
      WHERE e.join_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        AND (? = 'all' OR c.region = ?)
      GROUP BY DATE_FORMAT(e.join_date, '%Y-%m')
    ";
    $s = $db->prepare($sql);
    $s->bind_param('ss', $r, $r);
    $s->execute();
    foreach ($s->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      if (isset($months_map[$row['month_key']])) {
        $months_map[$row['month_key']]['joiners'] = (int)$row['cnt'];
      }
    }

    $at_sql = "
      SELECT DATE_FORMAT(e.attrition_date, '%Y-%m') AS month_key, COUNT(*) AS cnt
      FROM employees e
      JOIN companies c ON c.id = e.company_id
      WHERE e.active = 0 AND e.attrition_date IS NOT NULL
        AND e.attrition_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
        AND (? = 'all' OR c.region = ?)
      GROUP BY DATE_FORMAT(e.attrition_date, '%Y-%m')
    ";
    $at = $db->prepare($at_sql);
    $at->bind_param('ss', $r, $r);
    $at->execute();
    foreach ($at->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      if (isset($months_map[$row['month_key']])) {
        $months_map[$row['month_key']]['attrition'] = (int)$row['cnt'];
      }
    }

    // Inactive employees with no attrition_date: show in current month
    $na = $db->prepare("
      SELECT COUNT(*) AS cnt
      FROM employees e
      JOIN companies c ON c.id = e.company_id
      WHERE e.active = 0 AND e.attrition_date IS NULL AND (? = 'all' OR c.region = ?)
    ");
    $na->bind_param('ss', $r, $r);
    $na->execute();
    $no_date = (int)$na->get_result()->fetch_assoc()['cnt'];
    $cur = date('Y-m');
    if ($no_date > 0 && isset($months_map[$cur])) {
      $months_map[$cur]['attrition'] += $no_date;
    }

    success(array_values($months_map));
    break;

  // ── Manpower Cost Trend (last 12 months) ─────────────────────────────────
  case 'manpower_trend':
    $months_map = [];
    for ($i = 11; $i >= 0; $i--) {
      $key = date('Y-m', strtotime("-$i months"));
      $months_map[$key] = ['month' => date('M Y', strtotime("-$i months")), 'manpower_cost' => 0];
    }

    $rt = $db->prepare("
      SELECT DATE_FORMAT(ex.exp_date, '%Y-%m') AS month_key, COALESCE(SUM(ex.amount), 0) AS cost
      FROM expenses ex
      JOIN revenue_expense_codes rc ON rc.id = ex.rev_code_id
      JOIN companies c ON c.id = ex.company_id
      WHERE (? = 'all' OR c.region = ?)
        AND (rc.category REGEXP 'manpower|employee|salary'
             OR rc.description REGEXP 'manpower|employee|salary'
             OR rc.cost_type REGEXP 'manpower|employee|salary')
        AND ex.exp_date >= DATE_SUB(CURDATE(), INTERVAL 12 MONTH)
      GROUP BY DATE_FORMAT(ex.exp_date, '%Y-%m')
    ");
    $rt->bind_param('ss', $r, $r);
    $rt->execute();
    foreach ($rt->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      if (isset($months_map[$row['month_key']])) {
        $months_map[$row['month_key']]['manpower_cost'] = (float)$row['cost'];
      }
    }

    success(array_values($months_map));
    break;

  // ── P&L Summary (last 6 months from invoices + expenses) ─────────────────
  case 'pl_summary':
    $months_map = [];
    for ($i = 5; $i >= 0; $i--) {
      $key = date('Y-m', strtotime("-$i months"));
      $months_map[$key] = [
        'month' => date('M Y', strtotime("-$i months")),
        'revenue' => 0, 'expenses' => 0, 'net_margin' => 0, 'margin_percent' => 0,
      ];
    }

    // Revenue: invoices for last 6 calendar months
    $stmt = $db->prepare("
      SELECT DATE_FORMAT(i.invoice_date, '%Y-%m') AS month_key,
        SUM(i.amount) AS revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE i.invoice_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
        AND (? = 'all' OR c.region = ?)
      GROUP BY DATE_FORMAT(i.invoice_date, '%Y-%m')
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      if (isset($months_map[$row['month_key']])) {
        $months_map[$row['month_key']]['revenue'] = (float)$row['revenue'];
      }
    }

    // Expenses: expenses table for last 6 calendar months
    $stmt2 = $db->prepare("
      SELECT DATE_FORMAT(e.exp_date, '%Y-%m') AS month_key,
        SUM(e.amount) AS expenses
      FROM expenses e JOIN companies c ON c.id = e.company_id
      WHERE e.exp_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
        AND (? = 'all' OR c.region = ?)
      GROUP BY DATE_FORMAT(e.exp_date, '%Y-%m')
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    foreach ($stmt2->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      if (isset($months_map[$row['month_key']])) {
        $months_map[$row['month_key']]['expenses'] = (float)$row['expenses'];
      }
    }

    foreach ($months_map as &$m) {
      $net = $m['revenue'] - $m['expenses'];
      $m['net_margin']     = $net;
      $m['margin_percent'] = $m['revenue'] > 0 ? round(($net / $m['revenue']) * 100, 1) : 0;
    }

    success(array_values($months_map));
    break;

  // ── Department-wise Manpower Cost ────────────────────────────────────────
  case 'department_cost':
    $stmt = $db->prepare("
      SELECT
        COALESCE(NULLIF(TRIM(em.department), ''), 'Unassigned') AS department,
        COUNT(DISTINCT ex.employee_id)                           AS employee_count,
        COALESCE(SUM(ex.amount), 0)                             AS total_cost
      FROM expenses ex
      JOIN revenue_expense_codes rc ON rc.id = ex.rev_code_id
      JOIN companies c ON c.id = ex.company_id
      LEFT JOIN employees em ON em.id = ex.employee_id
      WHERE (? = 'all' OR c.region = ?)
        AND (rc.category REGEXP 'manpower|employee|salary'
             OR rc.description REGEXP 'manpower|employee|salary'
             OR rc.cost_type REGEXP 'manpower|employee|salary')
      GROUP BY COALESCE(NULLIF(TRIM(em.department), ''), 'Unassigned')
      ORDER BY total_cost DESC
    ");
    $stmt->bind_param('ss', $r, $r);
    $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);
    foreach ($rows as &$row) {
      $row['employee_count'] = (int)$row['employee_count'];
      $row['total_cost']     = (float)$row['total_cost'];
    }
    success($rows);
    break;

  default:
    error("Unknown action: $action", 400);
}
