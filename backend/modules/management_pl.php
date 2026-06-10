<?php
// Management P&L API — READ-ONLY
// Region comes from GET param (management has no session-locked region)
// Currency param accepted for response labelling (client-side scaling only)
$db = getDB();

if ($method === 'GET') {
    $fy_year  = (int)($_GET['fy_year'] ?? 0);
    $currency = $_GET['currency'] ?? 'USD';

    // Region: validate against allowed values; empty = all regions
    $region_raw     = strtoupper(trim($_GET['region'] ?? ''));
    $allowed_rgns   = ['ME', 'IND', 'USA', 'APAC'];
    $region         = in_array($region_raw, $allowed_rgns) ? $region_raw : '';

    // Fallback: auto-detect FY from latest invoice if not supplied
    if (!$fy_year) {
        $row = $db->query(
            "SELECT MAX(invoice_date) AS latest FROM invoices
             WHERE invoice_date IS NOT NULL AND invoice_date > '0000-00-00'"
        )->fetch_assoc();
        if (!empty($row['latest'])) {
            $lm = (int)date('n', strtotime($row['latest']));
            $ly = (int)date('Y', strtotime($row['latest']));
            $fy_year = $lm >= 4 ? $ly : $ly - 1;
        } else {
            $fy_year = (int)date('n') >= 4 ? (int)date('Y') : (int)date('Y') - 1;
        }
    }
    $fy_next = $fy_year + 1;

    // Region filter — empty string means no filter (all regions)
    $rFilt = $region
        ? " AND co.region = '" . $db->real_escape_string($region) . "'"
        : '';

    $fyI = "((YEAR(i.invoice_date) = $fy_year AND MONTH(i.invoice_date) >= 4)"
         . " OR (YEAR(i.invoice_date) = $fy_next AND MONTH(i.invoice_date) <= 3))";
    $fyE = "((YEAR(e.exp_date) = $fy_year AND MONTH(e.exp_date) >= 4)"
         . " OR (YEAR(e.exp_date) = $fy_next AND MONTH(e.exp_date) <= 3))";

    // ── pnl_live: live P&L rows per LOB × region × month ─────────────────────
    if (isset($_GET['view']) && $_GET['view'] === 'pnl_live') {
        $revRes = $db->query(
            "SELECT i.lob, co.region,
                    YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
                    SUM(i.amount) AS rev
             FROM invoices i
             JOIN companies co ON i.company_id = co.id
             WHERE $fyI$rFilt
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

        $expRes = $db->query(
            "SELECT co.region,
                    YEAR(e.exp_date) AS yr, MONTH(e.exp_date) AS mo,
                    COALESCE(rc.cost_type, 'Allocated') AS cost_type,
                    SUM(e.amount) AS amt
             FROM expenses e
             JOIN companies co ON e.company_id = co.id
             LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
             WHERE $fyE$rFilt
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
                        'currency'      => $currency,
                    ];
                }
            }
        }
        success($live_rows);
    }

    // ── pnl_lines: named line items from invoices + expenses ──────────────────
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
             WHERE $fyI$rFilt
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
             WHERE $fyI$rFilt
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
             WHERE $fyE$rFilt
             GROUP BY COALESCE(rc.description, 'Other Expense'),
                      YEAR(e.exp_date), MONTH(e.exp_date)"
        );
        while ($row = $r3->fetch_assoc()) $rows[] = $row;

        success($rows);
    }

    // ── default: monthly P&L list (pnl_live flattened) ───────────────────────
    $revRes = $db->query(
        "SELECT i.lob, co.region, co.name AS company_name, co.code AS company_code,
                YEAR(i.invoice_date) AS yr, MONTH(i.invoice_date) AS mo,
                SUM(i.amount) AS rev
         FROM invoices i
         JOIN companies co ON i.company_id = co.id
         WHERE $fyI$rFilt
           AND i.lob IS NOT NULL AND i.lob != ''
         GROUP BY i.lob, co.region, co.id, YEAR(i.invoice_date), MONTH(i.invoice_date)
         ORDER BY yr, mo, co.region, i.lob"
    );
    $revRows   = $revRes->fetch_all(MYSQLI_ASSOC);
    $regRevMap = [];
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
         WHERE $fyE$rFilt
         GROUP BY co.region, YEAR(e.exp_date), MONTH(e.exp_date), rc.cost_type"
    );
    $cosMap = [];
    $sgaMap = [];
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
        $rev      = (float)$row['rev'];
        $mk       = $row['region'] . '-' . $row['yr'] . '-' . $row['mo'];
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
            'currency'      => $currency,
        ];
    }
    success($rows);
}

error("Method not allowed", 405);
?>
