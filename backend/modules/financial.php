<?php
$db = getDB();

if ($method === 'GET') {
    $company_id = $_GET['company_id'] ?? '';
    $fy_year    = $_GET['fy_year'] ?? '';
    $lob        = $_GET['lob'] ?? '';
    $region     = $_GET['region'] ?? '';

    // P&L Summary view
    if (isset($_GET['view']) && $_GET['view'] === 'pnl') {
        $sql = "SELECT f.*, c.name AS company_name, c.region, c.code AS company_code
                FROM financial_data f
                LEFT JOIN companies c ON f.company_id = c.id
                WHERE 1=1";
        if ($company_id) { $cid = (int)$company_id; $sql .= " AND f.company_id = $cid"; }
        if ($fy_year)    { $y = (int)$fy_year;       $sql .= " AND f.fy_year = $y"; }
        if ($lob)        { $l = $db->real_escape_string($lob); $sql .= " AND f.lob = '$l'"; }
        if ($region)     { $r = $db->real_escape_string($region); $sql .= " AND c.region = '$r'"; }
        $sql .= " ORDER BY f.fy_year, f.month, c.region";
        $result = $db->query($sql);
        $rows = [];
        while ($row = $result->fetch_assoc()) $rows[] = $row;
        success($rows);
    }

    // Business summary (aggregated by lob + region)
    if (isset($_GET['view']) && $_GET['view'] === 'summary') {
        $sql = "SELECT lob, region, SUM(revenue) AS revenue, SUM(gross_profit) AS gross_profit, SUM(net_margin) AS net_margin
                FROM v_business_summary WHERE 1=1";
        if ($fy_year) { $y = (int)$fy_year; $sql .= " AND fy_year = $y"; }
        if ($region)  { $r = $db->real_escape_string($region); $sql .= " AND region = '$r'"; }
        $sql .= " GROUP BY lob, region ORDER BY lob, region";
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
    if ($company_id) { $cid = (int)$company_id; $sql .= " AND f.company_id = $cid"; }
    if ($fy_year)    { $y = (int)$fy_year;       $sql .= " AND f.fy_year = $y"; }
    if ($lob)        { $l = $db->real_escape_string($lob); $sql .= " AND f.lob = '$l'"; }
    $sql .= " ORDER BY f.fy_year, f.month";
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
