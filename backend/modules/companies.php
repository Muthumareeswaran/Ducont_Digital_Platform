<?php
$db = getDB();

if ($method === 'GET') {
    if (($action ?? '') === 'next_code') {
        $name   = trim($_GET['name']   ?? '');
        $lob    = trim($_GET['lob']    ?? '');
        $region = trim($_GET['region'] ?? '');
        $lob_map = ['Consulting'=>'CON','Products'=>'PRD','Service'=>'SVC','FSM'=>'FSM'];
        $words  = preg_split('/\s+/', $name);
        $abbrev = '';
        foreach ($words as $w) { $abbrev .= strtoupper(substr($w,0,1)); if (strlen($abbrev)>=3) break; }
        if (!$abbrev) $abbrev = 'CO';
        $lob_a  = $lob_map[$lob] ?? strtoupper(substr($lob,0,3));
        $reg_a  = strtoupper(substr($region,0,3));
        $base   = $abbrev . ($lob_a ? '-'.$lob_a : '') . ($reg_a ? '-'.$reg_a : '');
        $cnt    = (int)$db->query("SELECT COUNT(*) AS n FROM companies WHERE code LIKE '".
                    $db->real_escape_string($base)."%'")->fetch_assoc()['n'];
        $code   = $cnt > 0 ? $base.'-'.($cnt+1) : $base;
        success(['code' => $code]);
    }
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $uid    = (int)($_GET['user_id'] ?? 0);
    $sql = "SELECT * FROM companies WHERE ('all' = '$scope' OR region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (name LIKE '%$s%' OR code LIKE '%$s%' OR region LIKE '%$s%')";
    }
    if ($uid) $sql .= " AND id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)";
    $sql .= " ORDER BY region, code";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) {
        $row['active'] = (int)$row['active'];
        $rows[] = $row;
    }
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $required = ['code', 'name', 'lob', 'country', 'region', 'transaction_currency', 'reporting_currency'];
    $missing = [];
    foreach ($required as $field) {
        if (empty(trim((string)($b[$field] ?? '')))) $missing[] = $field;
    }
    if (!empty($missing)) error('Missing required fields: ' . implode(', ', $missing), 400);
    $validRegions = ['IND', 'UAE', 'SGP', 'USA'];
    if (!in_array(strtoupper($b['region']), $validRegions)) {
        error("Invalid region '{$b['region']}'. Must be one of: IND, UAE, SGP, USA", 400);
    }
    try {
        $stmt = $db->prepare("INSERT INTO companies (code,name,lob,country,region,transaction_currency,reporting_currency,active) VALUES (?,?,?,?,?,?,?,?)");
        $active = (int)($b['active'] ?? 1);
        $lob = $b['lob'] ?? '';
        $stmt->bind_param("sssssssi", $b['code'],$b['name'],$lob,$b['country'],$b['region'],$b['transaction_currency'],$b['reporting_currency'],$active);
        $stmt->execute();
        $new_id = $db->insert_id;
        $db->query("INSERT IGNORE INTO user_companies (user_id, company_id) SELECT id, $new_id FROM users WHERE active = 1");
        success(['id' => $new_id], 201);
    } catch (mysqli_sql_exception $e) {
        $msg = match((int)$e->getCode()) {
            1062 => "This record already exists (duplicate code/email) — skipped.",
            1048 => "A required field is empty — please check the template.",
            1452 => "Referenced record not found (check company code or customer code).",
            1406 => "A value is too long for its field — please check your data.",
            default => "This row could not be saved — please check the data and try again.",
        };
        error($msg, 409);
    } catch (Throwable $e) {
        error_log('Company insert error: ' . $e->getMessage());
        error("Unexpected error — please try again or contact support.", 500);
    }
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE companies SET code=?,name=?,lob=?,country=?,region=?,transaction_currency=?,reporting_currency=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $lob = $b['lob'] ?? '';
    $stmt->bind_param("sssssssii", $b['code'],$b['name'],$lob,$b['country'],$b['region'],$b['transaction_currency'],$b['reporting_currency'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM companies WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);