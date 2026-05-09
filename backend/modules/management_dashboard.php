<?php
// Management Dashboard API — READ-ONLY
$db = getDB();

$r = strtoupper(trim($_GET['region'] ?? ''));
$r = ($r === '' || $r === 'ALL') ? 'all' : $r;

switch ($action) {

  // ── financial_kpis ────────────────────────────────────────────────────────
  case 'financial_kpis':
    $stmt = $db->prepare("
      SELECT
        COALESCE(SUM(fd.revenue), 0)                       AS ytd_revenue,
        COALESCE(SUM(fd.cost_of_sales + fd.sg_and_a), 0)  AS ytd_expenses,
        COALESCE(SUM(fd.net_margin), 0)                    AS net_profit
      FROM financial_data fd
      JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $kpis = $stmt->get_result()->fetch_assoc();

    $kpis['margin_percent'] = $kpis['ytd_revenue'] > 0
      ? round(($kpis['net_profit'] / $kpis['ytd_revenue']) * 100, 1) : 0;
    $kpis['ytd_revenue']  = (float)$kpis['ytd_revenue'];
    $kpis['ytd_expenses'] = (float)$kpis['ytd_expenses'];
    $kpis['net_profit']   = (float)$kpis['net_profit'];

    // Cash collected (paid invoices)
    $stmt2 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS cash_collected
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE i.status = 'paid' AND (? = 'all' OR c.region = ?)
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $kpis['cash_collected'] = (float)$stmt2->get_result()->fetch_assoc()['cash_collected'];

    // Outstanding invoices (sent + overdue)
    $stmt3 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS outstanding
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE i.status IN ('sent','overdue') AND (? = 'all' OR c.region = ?)
    ");
    $stmt3->bind_param('ss', $r, $r); $stmt3->execute();
    $kpis['outstanding_invoices'] = (float)$stmt3->get_result()->fetch_assoc()['outstanding'];

    // Month-over-month revenue change via financial_data
    $cur_m  = (int)date('n');
    $prev_m = $cur_m > 1 ? $cur_m - 1 : 12;
    $cur_fy = ($cur_m >= 4) ? (int)date('Y') : (int)date('Y') - 1;
    $prev_fy = ($prev_m >= 4) ? $cur_fy : $cur_fy - 1;
    $stmt4 = $db->prepare("
      SELECT
        COALESCE(SUM(CASE WHEN fd.month=? AND fd.fy_year=? THEN fd.revenue ELSE 0 END),0) AS cur_rev,
        COALESCE(SUM(CASE WHEN fd.month=? AND fd.fy_year=? THEN fd.revenue ELSE 0 END),0) AS prev_rev
      FROM financial_data fd JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt4->bind_param('iiiiis', $cur_m, $cur_fy, $prev_m, $prev_fy, $r, $r);
    $stmt4->execute();
    $mom = $stmt4->get_result()->fetch_assoc();
    $kpis['revenue_mom_change'] = $mom['prev_rev'] > 0
      ? round((($mom['cur_rev'] - $mom['prev_rev']) / $mom['prev_rev']) * 100, 1) : 0;

    success($kpis);
    break;

  // ── operations_kpis ──────────────────────────────────────────────────────
  case 'operations_kpis':
    $stmt = $db->prepare("
      SELECT COUNT(e.id) AS total_employees,
        SUM(CASE WHEN MONTH(e.join_date)=MONTH(CURDATE()) AND YEAR(e.join_date)=YEAR(CURDATE()) THEN 1 ELSE 0 END) AS new_this_month
      FROM employees e JOIN companies c ON c.id = e.company_id
      WHERE e.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $ops = $stmt->get_result()->fetch_assoc();

    $stmt2 = $db->prepare("
      SELECT
        SUM(CASE WHEN p.status='active'   THEN 1 ELSE 0 END) AS active_projects,
        SUM(CASE WHEN p.status='planning' THEN 1 ELSE 0 END) AS planning_projects
      FROM projects p JOIN companies c ON c.id = p.company_id
      WHERE (? = 'all' OR c.region = ?)
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $ops = array_merge($ops, $stmt2->get_result()->fetch_assoc());

    $stmt3 = $db->prepare("
      SELECT COUNT(*) AS active_customers FROM customers
      WHERE active = 1 AND (? = 'all' OR region = ?)
    ");
    $stmt3->bind_param('ss', $r, $r); $stmt3->execute();
    $ops = array_merge($ops, $stmt3->get_result()->fetch_assoc());

    $stmt4 = $db->prepare("
      SELECT COALESCE(SUM(fd.revenue),0) AS ytd_revenue
      FROM financial_data fd JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt4->bind_param('ss', $r, $r); $stmt4->execute();
    $rev = $stmt4->get_result()->fetch_assoc();
    $ops['revenue_per_employee'] = ($ops['total_employees'] > 0)
      ? round((float)$rev['ytd_revenue'] / (int)$ops['total_employees']) : 0;

    success($ops);
    break;

  // ── expense_kpis ─────────────────────────────────────────────────────────
  case 'expense_kpis':
    $stmt = $db->prepare("
      SELECT
        COALESCE(SUM(fd.cost_of_sales), 0) AS total_cos,
        COALESCE(SUM(fd.sg_and_a), 0)      AS total_sga,
        COALESCE(SUM(fd.revenue), 0)        AS ytd_revenue
      FROM financial_data fd JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $fd = $stmt->get_result()->fetch_assoc();

    $ytd = (float)$fd['ytd_revenue'];
    $cos = (float)$fd['total_cos'];
    $sga = (float)$fd['total_sga'];
    success([
      'manpower_cost'        => $cos,
      'cloud_cost'           => $sga,
      'total_expenses'       => $cos + $sga,
      'manpower_pct_revenue' => $ytd > 0 ? round(($cos / $ytd) * 100, 1) : 0,
      'cloud_pct_revenue'    => $ytd > 0 ? round(($sga / $ytd) * 100, 1) : 0,
    ]);
    break;

  // ── revenue_expense_trend ─────────────────────────────────────────────────
  case 'revenue_expense_trend':
    $stmt = $db->prepare("
      SELECT fd.fy_year, fd.month,
        SUM(fd.revenue)                       AS revenue,
        SUM(fd.cost_of_sales + fd.sg_and_a)  AS expenses
      FROM financial_data fd JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY fd.fy_year, fd.month
      ORDER BY fd.fy_year, fd.month
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $mon_names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    $result = [];
    foreach ($rows as $row) {
      $rev = (float)$row['revenue'];
      $exp = (float)$row['expenses'];
      $result[] = [
        'month'    => $mon_names[(int)$row['month'] - 1] . " '" . substr((string)$row['fy_year'], 2),
        'revenue'  => $rev,
        'expenses' => $exp,
        'net'      => $rev - $exp,
      ];
    }
    success($result);
    break;

  // ── company_pl ────────────────────────────────────────────────────────────
  case 'company_pl':
    $stmt = $db->prepare("
      SELECT c.name AS company_name, c.region,
        COALESCE(SUM(fd.revenue),    0) AS revenue,
        COALESCE(SUM(fd.net_margin), 0) AS net_margin
      FROM companies c
      LEFT JOIN financial_data fd ON fd.company_id = c.id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY c.id, c.name, c.region
      ORDER BY revenue DESC
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    foreach ($rows as &$row) {
      $row['revenue']        = (float)$row['revenue'];
      $row['net_margin']     = (float)$row['net_margin'];
      $row['margin_percent'] = $row['revenue'] > 0
        ? round(($row['net_margin'] / $row['revenue']) * 100, 1) : 0;
    }
    success($rows);
    break;

  // ── region_lob_summary ───────────────────────────────────────────────────
  case 'region_lob_summary':
    $stmt = $db->prepare("
      SELECT fd.lob, c.region,
        COALESCE(SUM(fd.revenue),    0) AS revenue,
        COALESCE(SUM(fd.net_margin), 0) AS net_margin
      FROM financial_data fd JOIN companies c ON c.id = fd.company_id
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY fd.lob, c.region
      ORDER BY fd.lob, c.region
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $pivot = []; $regions_seen = [];
    foreach ($rows as $row) {
      $lob = $row['lob']; $rgn = $row['region'];
      if (!isset($pivot[$lob])) $pivot[$lob] = [];
      $pivot[$lob][$rgn] = [
        'revenue'    => (float)$row['revenue'],
        'net_margin' => (float)$row['net_margin'],
      ];
      $regions_seen[$rgn] = true;
    }
    success(['data' => $pivot, 'regions' => array_keys($regions_seen)]);
    break;

  // ── expense_breakdown ────────────────────────────────────────────────────
  case 'expense_breakdown':
    // Primary: actual expenses table
    $stmt = $db->prepare("
      SELECT COALESCE(rec.category, 'Other') AS category, SUM(e.amount) AS total
      FROM expenses e
      JOIN companies c ON c.id = e.company_id
      LEFT JOIN revenue_expense_codes rec ON rec.id = e.rev_code_id
      WHERE (? = 'all' OR c.region = ?)
      GROUP BY rec.category ORDER BY total DESC
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    // Fallback: financial_data cost buckets when expenses table is sparse
    if (empty($rows) || array_sum(array_column($rows, 'total')) < 1) {
      $stmt2 = $db->prepare("
        SELECT SUM(fd.cost_of_sales) AS cos, SUM(fd.sg_and_a) AS sga
        FROM financial_data fd JOIN companies c ON c.id = fd.company_id
        WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
      ");
      $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
      $fd = $stmt2->get_result()->fetch_assoc();
      $rows = [];
      if ($fd['cos'] > 0) $rows[] = ['category' => 'Cost of Sales', 'total' => (float)$fd['cos']];
      if ($fd['sga'] > 0) $rows[] = ['category' => 'SG&A',          'total' => (float)$fd['sga']];
    }

    $total = array_sum(array_column($rows, 'total'));
    $result = [];
    foreach ($rows as $row) {
      $result[] = [
        'name'    => (string)$row['category'],
        'value'   => (float)$row['total'],
        'percent' => $total > 0 ? round(($row['total'] / $total) * 100, 1) : 0,
      ];
    }
    success($result);
    break;

  // ── invoice_health ────────────────────────────────────────────────────────
  case 'invoice_health':
    $stmt = $db->prepare("
      SELECT i.status, COUNT(i.id) AS invoice_count, SUM(COALESCE(i.amount,0)) AS total_amount
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE (? = 'all' OR c.region = ?)
      GROUP BY i.status
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $health = [
      'paid'    => ['count' => 0, 'amount' => 0],
      'sent'    => ['count' => 0, 'amount' => 0],
      'overdue' => ['count' => 0, 'amount' => 0],
    ];
    $total_invoiced = 0; $total_collected = 0;
    foreach ($rows as $row) {
      $s = strtolower($row['status']);
      if (isset($health[$s])) {
        $health[$s]['count']  = (int)$row['invoice_count'];
        $health[$s]['amount'] = (float)$row['total_amount'];
      }
      $total_invoiced += (float)$row['total_amount'];
      if ($s === 'paid') $total_collected = (float)$row['total_amount'];
    }
    $health['collection_rate'] = $total_invoiced > 0
      ? round(($total_collected / $total_invoiced) * 100, 1) : 0;
    $health['total_invoiced']  = $total_invoiced;
    success($health);
    break;

  // ── employee_distribution ─────────────────────────────────────────────────
  case 'employee_distribution':
    $stmt = $db->prepare("
      SELECT c.region, COUNT(e.id) AS employee_count,
        SUM(CASE WHEN MONTH(e.join_date)=MONTH(CURDATE()) AND YEAR(e.join_date)=YEAR(CURDATE()) THEN 1 ELSE 0 END) AS new_this_month
      FROM employees e JOIN companies c ON c.id = e.company_id
      WHERE e.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY c.region ORDER BY employee_count DESC
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    success($stmt->get_result()->fetch_all(MYSQLI_ASSOC));
    break;

  // ── top_customers ─────────────────────────────────────────────────────────
  case 'top_customers':
    $stmt = $db->prepare("
      SELECT cu.name AS customer_name, cu.region,
        COALESCE(SUM(i.amount), 0) AS ytd_revenue,
        COUNT(i.id) AS invoice_count
      FROM customers cu
      LEFT JOIN invoices i ON i.customer_id = cu.id
      WHERE cu.active = 1 AND (? = 'all' OR cu.region = ?)
      GROUP BY cu.id, cu.name, cu.region
      ORDER BY ytd_revenue DESC LIMIT 5
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $stmt2 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS total
      FROM invoices i JOIN customers cu ON cu.id = i.customer_id
      WHERE (? = 'all' OR cu.region = ?)
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $total = (float)$stmt2->get_result()->fetch_assoc()['total'];
    $top5  = array_sum(array_column($rows, 'ytd_revenue'));
    foreach ($rows as &$row) $row['ytd_revenue'] = (float)$row['ytd_revenue'];

    success([
      'customers'          => $rows,
      'top5_concentration' => $total > 0 ? round(($top5 / $total) * 100, 1) : 0,
    ]);
    break;

  default:
    error('Unknown action: ' . $action);
}
?>
