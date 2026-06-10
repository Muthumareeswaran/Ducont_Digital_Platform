<?php
// Financial module — all data from invoices + expenses (live transactional tables)
$db = getDB();

if ($method === 'GET') {
    $fy_year = (int)($_GET['fy_year'] ?? 0);
    $lob     = $_GET['lob']    ?? '';
    $region  = $_GET['region'] ?? '';
    $uid     = (int)($_GET['user_id'] ?? 0);

    // Fallback: auto-detect FY from latest invoice if not supplied
    if (!$fy_year) {
        $row = $db->query("SELECT MAX(invoice_date) AS latest FROM invoices WHERE invoice_date IS NOT NULL AND invoice_date > '0000-00-00'")->fetch_assoc();
        if (!empty($row['latest'])) {
            $lm = (int)date('n', strtotime($row['latest']));
            $ly = (int)date('Y', strtotime($row['latest']));
            $fy_year = $lm >= 4 ? $ly : $ly - 1;
        } else {
            $fy_year = (int)date('n') >= 4 ? (int)date('Y') : (int)date('Y') - 1;
        }
    }
    $fy_next = $fy_year + 1;

    $rFilt = ($region && strtoupper($region) !== 'ALL')
             ? " AND co.region = '" . $db->real_escape_string($region) . "'"
             : '';
    $uFilt = $uid
             ? " AND co.id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)"
             : '';
    $lFilt = $lob ? " AND i.lob = '" . $db->real_escape_string($lob) . "'" : '';
    $cFilt = (isset($_GET['company_id']) && (int)$_GET['company_id'] > 0)
             ? " AND co.id = " . (int)$_GET['company_id']
             : '';

    // Auto-scope Finance Executive: when user_id is provided but company_id is not,
    // and the user has exactly one assigned company, apply it automatically.
    if (!$cFilt && $uid) {
        $ucRes = $db->query("SELECT company_id FROM user_companies WHERE user_id = $uid");
        $ucIds = [];
        while ($ucRow = $ucRes->fetch_assoc()) { $ucIds[] = (int)$ucRow['company_id']; }
        if (count($ucIds) === 1) {
            $cFilt = " AND co.id = " . $ucIds[0];
            $uFilt = ''; // $uFilt is now redundant
        }
    }

    $fyI = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4)"
         . " OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
    $fyE = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4)"
         . " OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

    // ── pnl / pnl_live: live P&L rows per LOB × region × month ──────────────
    if (isset($_GET['view']) && in_array($_GET['view'], ['pnl', 'pnl_live'])) {
        // Revenue by LOB + region + month from invoices
        $revRes = $db->query(
            "SELECT i.lob, co.region,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
                    SUM(i.amount) AS rev
             FROM invoices i
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt$cFilt$lFilt
               AND i.lob IS NOT NULL AND i.lob != ''
             GROUP BY i.lob, co.region, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        $revMap    = [];
        $regRevMap = [];
        while ($row = $revRes->fetch_assoc()) {
            $mk = $row['yr'] . '-' . $row['mo'];
            $revMap[$row['region']][$row['lob']][$mk] = (float)$row['rev'];
            $regRevMap[$row['region']][$mk] = ($regRevMap[$row['region']][$mk] ?? 0) + (float)$row['rev'];
        }

        // Expenses by region + month, split by cost_type
        $expRes = $db->query(
            "SELECT co.region,
                    YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mo,
                    COALESCE(rc.cost_type, 'Allocated') AS cost_type,
                    SUM(e.amount) AS amt
             FROM expenses e
             JOIN companies co ON e.company_id = co.id
             LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
             WHERE $fyE$rFilt$uFilt$cFilt
             GROUP BY co.region, YEAR(e.exp_date), MONTH(e.exp_date), rc.cost_type"
        );
        $cosMap = [];
        $sgaMap = [];
        while ($row = $expRes->fetch_assoc()) {
            $mk = $row['yr'] . '-' . $row['mo'];
            if (strtolower($row['cost_type']) === 'direct') {
                $cosMap[$row['region']][$mk] = ($cosMap[$row['region']][$mk] ?? 0) + (float)$row['amt'];
            } else {
                $sgaMap[$row['region']][$mk] = ($sgaMap[$row['region']][$mk] ?? 0) + (float)$row['amt'];
            }
        }

        $live_rows = [];
        foreach ($revMap as $reg => $lobData) {
            foreach ($lobData as $lobKey => $monthData) {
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
                        'lob'           => $lobKey,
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

    // ── pnl_lines: named line items from invoices + expenses ─────────────────
    if (isset($_GET['view']) && $_GET['view'] === 'pnl_lines') {
        $rows = [];

        // Revenue: invoices with line items
        $r1 = $db->query(
            "SELECT COALESCE(il.description, rc.description, CONCAT(i.lob, ' Revenue')) AS code,
                    'income' AS type, i.lob AS lob,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mon,
                    SUM(il.amount) AS amount
             FROM invoice_lines il
             JOIN invoices i ON il.invoice_id = i.id
             LEFT JOIN revenue_expense_codes rc ON il.rev_code_id = rc.id
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt$cFilt
             GROUP BY COALESCE(il.description, rc.description, CONCAT(i.lob, ' Revenue')),
                      i.lob, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        while ($row = $r1->fetch_assoc()) $rows[] = $row;

        // Revenue: invoices without line items
        $r2 = $db->query(
            "SELECT CONCAT(i.lob, ' Revenue') AS code,
                    'income' AS type, i.lob AS lob,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mon,
                    SUM(i.amount) AS amount
             FROM invoices i
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt$cFilt
               AND NOT EXISTS (SELECT 1 FROM invoice_lines il2 WHERE il2.invoice_id = i.id)
             GROUP BY CONCAT(i.lob, ' Revenue'), i.lob, YEAR(i.invoice_date), MONTH(i.invoice_date)"
        );
        while ($row = $r2->fetch_assoc()) $rows[] = $row;

        // Expenses
        $r3 = $db->query(
            "SELECT COALESCE(rc.description, 'Other Expense') AS code,
                    'expense' AS type, NULL AS lob,
                    YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mon,
                    SUM(e.amount) AS amount
             FROM expenses e
             LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
             JOIN companies co ON e.company_id = co.id
             WHERE $fyE$rFilt$uFilt$cFilt
             GROUP BY COALESCE(rc.description, 'Other Expense'),
                      YEAR(e.exp_date), MONTH(e.exp_date)"
        );
        while ($row = $r3->fetch_assoc()) $rows[] = $row;

        success($rows);
    }

    // ── summary: aggregated by lob + region ───────────────────────────────────
    if (isset($_GET['view']) && $_GET['view'] === 'summary') {
        $revRes = $db->query(
            "SELECT i.lob, co.region,
                    SUM(i.amount) AS revenue
             FROM invoices i JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt$uFilt$cFilt
               AND i.lob IS NOT NULL AND i.lob != ''
             GROUP BY i.lob, co.region"
        );
        $revMap = [];
        $regRevMap = [];
        while ($row = $revRes->fetch_assoc()) {
            $revMap[$row['region']][$row['lob']] = (float)$row['revenue'];
            $regRevMap[$row['region']] = ($regRevMap[$row['region']] ?? 0) + (float)$row['revenue'];
        }

        $expRes = $db->query(
            "SELECT co.region, SUM(e.amount) AS expenses
             FROM expenses e JOIN companies co ON e.company_id = co.id
             WHERE $fyE$rFilt$uFilt$cFilt
             GROUP BY co.region"
        );
        $expByRegion = [];
        while ($row = $expRes->fetch_assoc()) {
            $expByRegion[$row['region']] = (float)$row['expenses'];
        }

        $rows = [];
        foreach ($revMap as $reg => $lobData) {
            $totalRev = $regRevMap[$reg] ?? 0;
            foreach ($lobData as $lobKey => $rev) {
                $share = $totalRev > 0 ? $rev / $totalRev : 0;
                $exp   = round(($expByRegion[$reg] ?? 0) * $share, 2);
                $gp    = round($rev - $exp * 0.6, 2);
                $nm    = round($rev - $exp, 2);
                $rows[] = [
                    'lob'          => $lobKey,
                    'region'       => $reg,
                    'revenue'      => $rev,
                    'gross_profit' => $gp,
                    'net_margin'   => $nm,
                ];
            }
        }
        success($rows);
    }

    // ── default: monthly P&L list (same as pnl_live, flattened) ─────────────
    $revRes = $db->query(
        "SELECT i.lob, co.region, co.name AS company_name, co.code AS company_code,
                YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
                SUM(i.amount) AS rev
         FROM invoices i
         JOIN companies co ON i.company_id = co.id
         WHERE $fyI$rFilt$uFilt$cFilt$lFilt
           AND i.lob IS NOT NULL AND i.lob != ''
         GROUP BY i.lob, co.region, co.id, YEAR(i.invoice_date), MONTH(i.invoice_date)
         ORDER BY yr, mo, co.region, i.lob"
    );
    $revRows    = $revRes->fetch_all(MYSQLI_ASSOC);
    $regRevMap  = [];
    foreach ($revRows as $row) {
        $mk = $row['region'] . '-' . $row['yr'] . '-' . $row['mo'];
        $regRevMap[$mk] = ($regRevMap[$mk] ?? 0) + (float)$row['rev'];
    }

    $expRes = $db->query(
        "SELECT co.region,
                YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mo,
                COALESCE(rc.cost_type, 'Allocated') AS cost_type,
                SUM(e.amount) AS amt
         FROM expenses e
         JOIN companies co ON e.company_id = co.id
         LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
         WHERE $fyE$rFilt$uFilt$cFilt
         GROUP BY co.region, YEAR(e.exp_date), MONTH(e.exp_date), rc.cost_type"
    );
    $cosMap = []; $sgaMap = [];
    while ($row = $expRes->fetch_assoc()) {
        $mk = $row['region'] . '-' . $row['yr'] . '-' . $row['mo'];
        if (strtolower($row['cost_type']) === 'direct') {
            $cosMap[$mk] = ($cosMap[$mk] ?? 0) + (float)$row['amt'];
        } else {
            $sgaMap[$mk] = ($sgaMap[$mk] ?? 0) + (float)$row['amt'];
        }
    }

    $rows = [];
    foreach ($revRows as $row) {
        $rev = (float)$row['rev'];
        $mk  = $row['region'] . '-' . $row['yr'] . '-' . $row['mo'];
        $totalRev = $regRevMap[$mk] ?? 0;
        $share    = $totalRev > 0 ? $rev / $totalRev : 0;
        $cos = round(($cosMap[$mk] ?? 0) * $share, 2);
        $sga = round(($sgaMap[$mk] ?? 0) * $share, 2);
        $gp  = round($rev - $cos, 2);
        $nm  = round($gp - $sga, 2);
        $rows[] = [
            'id'            => 0,
            'company_id'    => 0,
            'company_name'  => $row['company_name'],
            'company_code'  => $row['company_code'],
            'region'        => $row['region'],
            'lob'           => $row['lob'],
            'fy_year'       => (int)$row['yr'],
            'month'         => (int)$row['mo'],
            'revenue'       => $rev,
            'cost_of_sales' => $cos,
            'gross_profit'  => $gp,
            'sg_and_a'      => $sga,
            'net_margin'    => $nm,
            'headcount'     => 0,
            'currency'      => 'USD',
        ];
    }
    success($rows);
}

error("Method not allowed", 405);
?>
