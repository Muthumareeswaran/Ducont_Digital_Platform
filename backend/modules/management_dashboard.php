<?php
// Management Dashboard API — READ-ONLY
// All data sourced from live transactional tables: invoices, expenses, employees, projects, customers
$db = getDB();

$r = strtoupper(trim($_GET['region'] ?? ''));
$r = ($r === '' || $r === 'ALL') ? 'all' : $r;

// Auto-detect current FY from latest invoice date (FY runs Apr–Mar)
$fy_row = $db->query("SELECT MAX(invoice_date) AS latest FROM invoices WHERE invoice_date IS NOT NULL AND invoice_date > '0000-00-00'")->fetch_assoc();
if (!empty($fy_row['latest'])) {
    $latestYear  = (int)date('Y', strtotime($fy_row['latest']));
    $latestMonth = (int)date('n', strtotime($fy_row['latest']));
    $fy_year = $latestMonth >= 4 ? $latestYear : $latestYear - 1;
} else {
    $fy_year = (int)date('n') >= 4 ? (int)date('Y') : (int)date('Y') - 1;
}
$fy_next = $fy_year + 1;

$fyI = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4) OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
$fyE = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4) OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

switch ($action) {

  // ── financial_kpis ────────────────────────────────────────────────────────
  case 'financial_kpis':
    // YTD Revenue from invoices
    $stmt = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS ytd_revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE $fyI AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $ytd_revenue = (float)$stmt->get_result()->fetch_assoc()['ytd_revenue'];

    // YTD Expenses from expenses table
    $stmt2 = $db->prepare("
      SELECT COALESCE(SUM(e.amount), 0) AS ytd_expenses
      FROM expenses e JOIN companies c ON c.id = e.company_id
      WHERE $fyE AND (? = 'all' OR c.region = ?)
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $ytd_expenses = (float)$stmt2->get_result()->fetch_assoc()['ytd_expenses'];

    $net_profit     = $ytd_revenue - $ytd_expenses;
    $margin_percent = $ytd_revenue > 0 ? round(($net_profit / $ytd_revenue) * 100, 1) : 0;

    // Cash collected (paid invoices, all-time)
    $stmt3 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS cash_collected
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE i.status = 'paid' AND (? = 'all' OR c.region = ?)
    ");
    $stmt3->bind_param('ss', $r, $r); $stmt3->execute();
    $cash_collected = (float)$stmt3->get_result()->fetch_assoc()['cash_collected'];

    // Outstanding invoices (sent + overdue, all-time)
    $stmt4 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS outstanding
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE i.status IN ('sent','overdue') AND (? = 'all' OR c.region = ?)
    ");
    $stmt4->bind_param('ss', $r, $r); $stmt4->execute();
    $outstanding_invoices = (float)$stmt4->get_result()->fetch_assoc()['outstanding'];

    // Month-over-month revenue change (calendar months)
    $cur_m  = (int)date('n');
    $cur_y  = (int)date('Y');
    $prev_m = $cur_m > 1 ? $cur_m - 1 : 12;
    $prev_y = $cur_m > 1 ? $cur_y : $cur_y - 1;

    $stmt5 = $db->prepare("
      SELECT
        COALESCE(SUM(CASE WHEN MONTH(i.invoice_date)=? AND YEAR(i.invoice_date)=? THEN i.amount ELSE 0 END), 0) AS cur_rev,
        COALESCE(SUM(CASE WHEN MONTH(i.invoice_date)=? AND YEAR(i.invoice_date)=? THEN i.amount ELSE 0 END), 0) AS prev_rev
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE (? = 'all' OR c.region = ?)
    ");
    $stmt5->bind_param('iiiiss', $cur_m, $cur_y, $prev_m, $prev_y, $r, $r);
    $stmt5->execute();
    $mom = $stmt5->get_result()->fetch_assoc();
    $revenue_mom_change = $mom['prev_rev'] > 0
      ? round((($mom['cur_rev'] - $mom['prev_rev']) / $mom['prev_rev']) * 100, 1) : 0;

    success([
      'ytd_revenue'          => $ytd_revenue,
      'ytd_expenses'         => $ytd_expenses,
      'net_profit'           => $net_profit,
      'margin_percent'       => $margin_percent,
      'cash_collected'       => $cash_collected,
      'outstanding_invoices' => $outstanding_invoices,
      'revenue_mom_change'   => $revenue_mom_change,
    ]);
    break;

  // ── operations_kpis ──────────────────────────────────────────────────────
  case 'operations_kpis':
    $stmt = $db->prepare("
      SELECT COUNT(e.id) AS total_employees,
        SUM(CASE WHEN MONTH(e.join_date)=MONTH(CURDATE()) AND YEAR(e.join_date)=YEAR(CURDATE()) THEN 1 ELSE 0 END) AS new_this_month
      FROM employees e LEFT JOIN companies c ON c.id = e.company_id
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

    // Revenue per employee from invoices (FY)
    $stmt4 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS ytd_revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE $fyI AND (? = 'all' OR c.region = ?)
    ");
    $stmt4->bind_param('ss', $r, $r); $stmt4->execute();
    $rev = $stmt4->get_result()->fetch_assoc();
    $ops['revenue_per_employee'] = ($ops['total_employees'] > 0)
      ? round((float)$rev['ytd_revenue'] / (int)$ops['total_employees']) : 0;

    success($ops);
    break;

  // ── expense_kpis ─────────────────────────────────────────────────────────
  case 'expense_kpis':
    // Split by cost_type: Direct = COS, everything else = SGA
    $stmt = $db->prepare("
      SELECT
        COALESCE(SUM(CASE WHEN LOWER(COALESCE(rc.cost_type,'')) = 'direct' THEN e.amount ELSE 0 END), 0) AS total_cos,
        COALESCE(SUM(CASE WHEN LOWER(COALESCE(rc.cost_type,'')) != 'direct' THEN e.amount ELSE 0 END), 0) AS total_sga
      FROM expenses e
      JOIN companies c ON c.id = e.company_id
      LEFT JOIN revenue_expense_codes rc ON rc.id = e.rev_code_id
      WHERE $fyE AND (? = 'all' OR c.region = ?)
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $fd = $stmt->get_result()->fetch_assoc();

    $stmt2 = $db->prepare("
      SELECT COALESCE(SUM(i.amount), 0) AS ytd_revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE $fyI AND (? = 'all' OR c.region = ?)
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $ytd = (float)$stmt2->get_result()->fetch_assoc()['ytd_revenue'];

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
      SELECT YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
        SUM(i.amount) AS revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE $fyI AND (? = 'all' OR c.region = ?)
      GROUP BY YEAR(i.invoice_date), MONTH(i.invoice_date)
      ORDER BY yr, mo
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rev_map = [];
    foreach ($stmt->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      $rev_map[$row['yr'] . '-' . $row['mo']] = (float)$row['revenue'];
    }

    $stmt2 = $db->prepare("
      SELECT YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mo,
        SUM(e.amount) AS expenses
      FROM expenses e JOIN companies c ON c.id = e.company_id
      WHERE $fyE AND (? = 'all' OR c.region = ?)
      GROUP BY YEAR(e.exp_date), MONTH(e.exp_date)
      ORDER BY yr, mo
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $exp_map = [];
    foreach ($stmt2->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      $exp_map[$row['yr'] . '-' . $row['mo']] = (float)$row['expenses'];
    }

    $all_keys = array_unique(array_merge(array_keys($rev_map), array_keys($exp_map)));
    sort($all_keys);

    $mon_names = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    $result = [];
    foreach ($all_keys as $key) {
      [$yr, $mo] = explode('-', $key);
      $rev = $rev_map[$key] ?? 0;
      $exp = $exp_map[$key] ?? 0;
      $result[] = [
        'month'    => $mon_names[(int)$mo - 1] . " '" . substr((string)$yr, 2),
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
      SELECT c.id AS company_id, c.name AS company_name, c.region,
        COALESCE(SUM(i.amount), 0) AS revenue
      FROM companies c
      LEFT JOIN invoices i ON i.company_id = c.id AND $fyI
      WHERE c.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY c.id, c.name, c.region
      ORDER BY revenue DESC
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rev_rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    $stmt2 = $db->prepare("
      SELECT e.company_id, COALESCE(SUM(e.amount), 0) AS expenses
      FROM expenses e JOIN companies c ON c.id = e.company_id
      WHERE $fyE AND c.active = 1 AND (? = 'all' OR c.region = ?)
      GROUP BY e.company_id
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $exp_map = [];
    foreach ($stmt2->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      $exp_map[(int)$row['company_id']] = (float)$row['expenses'];
    }

    $rows = [];
    foreach ($rev_rows as $row) {
      $rev = (float)$row['revenue'];
      $exp = $exp_map[(int)$row['company_id']] ?? 0;
      $nm  = $rev - $exp;
      $rows[] = [
        'company_name'   => $row['company_name'],
        'region'         => $row['region'],
        'revenue'        => $rev,
        'net_margin'     => $nm,
        'margin_percent' => $rev > 0 ? round(($nm / $rev) * 100, 1) : 0,
      ];
    }
    usort($rows, fn($a, $b) => $b['revenue'] <=> $a['revenue']);
    success($rows);
    break;

  // ── region_lob_summary ───────────────────────────────────────────────────
  case 'region_lob_summary':
    // Revenue by LOB + region from invoices
    $stmt = $db->prepare("
      SELECT i.lob, c.region,
        COALESCE(SUM(i.amount), 0) AS revenue
      FROM invoices i JOIN companies c ON c.id = i.company_id
      WHERE $fyI AND (? = 'all' OR c.region = ?)
        AND i.lob IS NOT NULL AND i.lob != ''
      GROUP BY i.lob, c.region
      ORDER BY i.lob, c.region
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rev_rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

    // Total revenue per region (to distribute expenses proportionally by LOB share)
    $rev_by_region = [];
    foreach ($rev_rows as $row) {
      $rev_by_region[$row['region']] = ($rev_by_region[$row['region']] ?? 0) + (float)$row['revenue'];
    }

    // Expenses per region
    $stmt2 = $db->prepare("
      SELECT c.region, COALESCE(SUM(e.amount), 0) AS expenses
      FROM expenses e JOIN companies c ON c.id = e.company_id
      WHERE $fyE AND (? = 'all' OR c.region = ?)
      GROUP BY c.region
    ");
    $stmt2->bind_param('ss', $r, $r); $stmt2->execute();
    $exp_by_region = [];
    foreach ($stmt2->get_result()->fetch_all(MYSQLI_ASSOC) as $row) {
      $exp_by_region[$row['region']] = (float)$row['expenses'];
    }

    $pivot = []; $regions_seen = [];
    foreach ($rev_rows as $row) {
      $lob = $row['lob']; $rgn = $row['region'];
      $rev = (float)$row['revenue'];
      $total_rgn_rev = $rev_by_region[$rgn] ?? 0;
      $share = $total_rgn_rev > 0 ? $rev / $total_rgn_rev : 0;
      $nm = $rev - round(($exp_by_region[$rgn] ?? 0) * $share, 2);

      if (!isset($pivot[$lob])) $pivot[$lob] = [];
      $pivot[$lob][$rgn] = ['revenue' => $rev, 'net_margin' => round($nm, 2)];
      $regions_seen[$rgn] = true;
    }
    success(['data' => $pivot, 'regions' => array_keys($regions_seen)]);
    break;

  // ── expense_breakdown ────────────────────────────────────────────────────
  case 'expense_breakdown':
    $stmt = $db->prepare("
      SELECT COALESCE(rc.category, 'Other') AS category, SUM(e.amount) AS total
      FROM expenses e
      JOIN companies c ON c.id = e.company_id
      LEFT JOIN revenue_expense_codes rc ON rc.id = e.rev_code_id
      WHERE $fyE AND (? = 'all' OR c.region = ?)
      GROUP BY rc.category ORDER BY total DESC
    ");
    $stmt->bind_param('ss', $r, $r); $stmt->execute();
    $rows = $stmt->get_result()->fetch_all(MYSQLI_ASSOC);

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
    $health['total_invoiced'] = $total_invoiced;
    success($health);
    break;

  // ── employee_distribution ─────────────────────────────────────────────────
  case 'employee_distribution':
    $stmt = $db->prepare("
      SELECT COALESCE(c.region, 'Unassigned') AS region, COUNT(e.id) AS employee_count,
        SUM(CASE WHEN MONTH(e.join_date)=MONTH(CURDATE()) AND YEAR(e.join_date)=YEAR(CURDATE()) THEN 1 ELSE 0 END) AS new_this_month
      FROM employees e LEFT JOIN companies c ON c.id = e.company_id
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
