<?php
$db = getDB();

if ($method === 'GET') {
    $fy_year    = $_GET['fy_year'] ?? '';
    $lob        = $_GET['lob'] ?? '';
    $region     = $_GET['region'] ?? '';
    $uid        = (int)($_GET['user_id'] ?? 0);
    $uFilter    = $uid ? " AND f.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)" : '';

    // P&L Summary view
    if (isset($_GET['view']) && $_GET['view'] === 'pnl') {
        $sql = "SELECT f.*, c.name AS company_name, c.region, c.code AS company_code
                FROM financial_data f
                LEFT JOIN companies c ON f.company_id = c.id
                WHERE 1=1";
        if ($fy_year)    { $y = (int)$fy_year;       $sql .= " AND f.fy_year = $y"; }
        if ($lob)        { $l = $db->real_escape_string($lob); $sql .= " AND f.lob = '$l'"; }
        if ($region)     { $r = $db->real_escape_string($region); $sql .= " AND c.region = '$r'"; }
        $sql .= $uFilter . " ORDER BY f.fy_year, f.month, c.region";
        $result = $db->query($sql);
        $rows = [];
        while ($row = $result->fetch_assoc()) $rows[] = $row;
        success($rows);
    }

    // Live P&L: revenue from invoices + expenses distributed by LOB share
    if (isset($_GET['view']) && $_GET['view'] === 'pnl_live') {
        $fy_year = (int)($_GET['fy_year'] ?? 2025);
        $uid2    = (int)($_GET['user_id'] ?? 0);
        $fy_next = $fy_year + 1;

        $rFilt = ($region && strtoupper($region) !== 'ALL')
                 ? " AND co.region = '" . $db->real_escape_string($region) . "'"
                 : '';
        $uFilt = $uid2
                 ? " AND co.id IN (SELECT company_id FROM user_companies WHERE user_id = $uid2)"
                 : '';
        $fyI = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4)"
             . " OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
        $fyE = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4)"
             . " OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

        // Revenue: LOB + region + calendar year + month
        $revRes = $db->query(
            "SELECT i.lob, co.region,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
                    SUM(i.amount) AS rev
             FROM invoices i
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt
               AND i.lob IS NOT NULL AND i.lob != ''
             GROUP BY i.lob, co.region, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        $revMap    = [];  // [region][lob][yr-mo] = revenue
        $regRevMap = [];  // [region][yr-mo] = total region revenue
        while ($row = $revRes->fetch_assoc()) {
            $mk = $row['yr'] . '-' . $row['mo'];
            $revMap[$row['region']][$row['lob']][$mk] = (float)$row['rev'];
            $regRevMap[$row['region']][$mk] = ($regRevMap[$row['region']][$mk] ?? 0) + (float)$row['rev'];
        }

        // Expenses: region + year + month + cost_type (Direct = COS, else SGA)
        $expRes = $db->query(
            "SELECT co.region,
                    YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mo,
                    COALESCE(rc.cost_type, 'Allocated') AS cost_type,
                    SUM(e.amount) AS amt
             FROM expenses e
             JOIN companies co ON e.company_id = co.id
             LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
             WHERE $fyE$rFilt$uFilt
             GROUP BY co.region, YEAR(e.exp_date), MONTH(e.exp_date), rc.cost_type"
        );
        $cosMap = [];  // [region][yr-mo] = direct (COS)
        $sgaMap = [];  // [region][yr-mo] = allocated (SGA)
        while ($row = $expRes->fetch_assoc()) {
            $mk = $row['yr'] . '-' . $row['mo'];
            if (strtolower($row['cost_type']) === 'direct') {
                $cosMap[$row['region']][$mk] = ($cosMap[$row['region']][$mk] ?? 0) + (float)$row['amt'];
            } else {
                $sgaMap[$row['region']][$mk] = ($sgaMap[$row['region']][$mk] ?? 0) + (float)$row['amt'];
            }
        }

        // Build FinancialRow-compatible output; expenses distributed by LOB revenue share
        $live_rows = [];
        foreach ($revMap as $reg => $lobData) {
            foreach ($lobData as $lob => $monthData) {
                foreach ($monthData as $mk => $rev) {
                    [$yr, $mo] = explode('-', $mk);
                    $totalRev = $regRevMap[$reg][$mk] ?? 0;
                    $share    = $totalRev > 0 ? $rev / $totalRev : 0;
                    $cos = round(($cosMap[$reg][$mk] ?? 0) * $share, 2);
                    $sga = round(($sgaMap[$reg][$mk] ?? 0) * $share, 2);
                    $gp  = round($rev - $cos, 2);
                    $nm  = round($gp - $sga, 2);
                    $live_rows[] = [
                        'id'            => 0,
                        'company_id'    => 0,
                        'lob'           => $lob,
                        'region'        => $reg,
                        'fy_year'       => (int)$yr,
                        'month'         => (int)$mo,
                        'revenue'       => $rev,
                        'cost_of_sales' => $cos,
                        'gross_profit'  => $gp,
                        'sg_and_a'      => $sga,
                        'net_margin'    => $nm,
                        'headcount'     => 0,
                        'currency'      => 'USD',
                    ];
                }
            }
        }
        success($live_rows);
    }

    // Named line items from invoices + expenses (for P&L Detail rows)
    if (isset($_GET['view']) && $_GET['view'] === 'pnl_lines') {
        $fy_year = (int)($_GET['fy_year'] ?? 2025);
        $uid2    = (int)($_GET['user_id'] ?? 0);
        $fy_next = $fy_year + 1;

        $rFilt = ($region && strtoupper($region) !== 'ALL')
                 ? " AND co.region = '" . $db->real_escape_string($region) . "'"
                 : '';
        $uFilt = $uid2
                 ? " AND co.id IN (SELECT company_id FROM user_companies WHERE user_id = $uid2)"
                 : '';
        $fyI = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4)"
             . " OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
        $fyE = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4)"
             . " OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

        $rows = [];

        // Revenue: invoices that have line items — use invoice line description as primary product name
        $r1 = $db->query(
            "SELECT COALESCE(il.description, rc.description, CONCAT(i.lob, ' Revenue')) AS code,
                    'income' AS type, i.lob AS lob,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mon,
                    SUM(il.amount) AS amount
             FROM invoice_lines il
             JOIN invoices i ON il.invoice_id = i.id
             LEFT JOIN revenue_expense_codes rc ON il.rev_code_id = rc.id
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt
             GROUP BY COALESCE(il.description, rc.description, CONCAT(i.lob, ' Revenue')),
                      i.lob, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        while ($row = $r1->fetch_assoc()) $rows[] = $row;

        // Revenue: invoices without any line items (use invoice amount directly)
        $r2 = $db->query(
            "SELECT CONCAT(i.lob, ' Revenue') AS code,
                    'income' AS type, i.lob AS lob,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mon,
                    SUM(i.amount) AS amount
             FROM invoices i
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt
               AND NOT EXISTS (SELECT 1 FROM invoice_lines il2 WHERE il2.invoice_id = i.id)
             GROUP BY CONCAT(i.lob, ' Revenue'), i.lob, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        while ($row = $r2->fetch_assoc()) $rows[] = $row;

        // Expenses: product name from revenue_expense_codes via expenses.rev_code_id
        $r3 = $db->query(
            "SELECT COALESCE(rc.description, 'Other Expense') AS code,
                    'expense' AS type, NULL AS lob,
                    YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mon,
                    SUM(e.amount) AS amount
             FROM expenses e
             LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
             JOIN companies co ON e.company_id = co.id
             WHERE $fyE$rFilt$uFilt
             GROUP BY COALESCE(rc.description, 'Other Expense'),
                      YEAR(e.exp_date), MONTH(e.exp_date)"
        );
        while ($row = $r3->fetch_assoc()) $rows[] = $row;

        success($rows);
    }

    // Business summary (aggregated by lob + region)
    if (isset($_GET['view']) && $_GET['view'] === 'summary') {
        $sql = "SELECT f.lob, c.region, SUM(f.revenue) AS revenue, SUM(f.gross_profit) AS gross_profit, SUM(f.net_margin) AS net_margin
                FROM financial_data f
                LEFT JOIN companies c ON f.company_id = c.id
                WHERE 1=1";
        if ($fy_year) { $y = (int)$fy_year; $sql .= " AND f.fy_year = $y"; }
        if ($region)  { $r = $db->real_escape_string($region); $sql .= " AND c.region = '$r'"; }
        $sql .= $uFilter . " GROUP BY f.lob, c.region ORDER BY f.lob, c.region";
        $result = $db->query($sql);
        $rows = [];
        while ($row = $result->fetch_assoc()) $rows[] = $row;
        success($rows);
    }

    // Default: list all financial_data records
    $scope = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT f.*, c.name AS company_name, c.region, c.code AS company_code
            FROM financial_data f
            LEFT JOIN companies c ON f.company_id = c.id
            WHERE ('all' = '$scope' OR c.region = '$scope')";
    if ($fy_year)    { $y = (int)$fy_year;       $sql .= " AND f.fy_year = $y"; }
    if ($lob)        { $l = $db->real_escape_string($lob); $sql .= " AND f.lob = '$l'"; }
    $sql .= $uFilter . " ORDER BY f.fy_year, f.month";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO financial_data (company_id,lob,fy_year,month,revenue,cost_of_sales,gross_profit,sg_and_a,net_margin,headcount,currency) VALUES (?,?,?,?,?,?,?,?,?,?,?)");
    $company_id = (int)($b['company_id'] ?? 0);
    $fy_year    = (int)($b['fy_year'] ?? 2025);
    $month      = (int)($b['month'] ?? 1);
    $headcount  = (int)($b['headcount'] ?? 0);
    $revenue    = (float)($b['revenue'] ?? 0);
    $cos        = (float)($b['cost_of_sales'] ?? 0);
    $gp         = (float)($b['gross_profit'] ?? 0);
    $sga        = (float)($b['sg_and_a'] ?? 0);
    $nm         = (float)($b['net_margin'] ?? 0);
    $stmt->bind_param("isiidddddis", $company_id,$b['lob'],$fy_year,$month,$revenue,$cos,$gp,$sga,$nm,$headcount,$b['currency']);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE financial_data SET revenue=?,cost_of_sales=?,gross_profit=?,sg_and_a=?,net_margin=?,headcount=? WHERE id=?");
    $headcount = (int)($b['headcount'] ?? 0);
    $revenue   = (float)($b['revenue'] ?? 0);
    $cos       = (float)($b['cost_of_sales'] ?? 0);
    $gp        = (float)($b['gross_profit'] ?? 0);
    $sga       = (float)($b['sg_and_a'] ?? 0);
    $nm        = (float)($b['net_margin'] ?? 0);
    $stmt->bind_param("dddddii", $revenue,$cos,$gp,$sga,$nm,$headcount,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM financial_data WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
