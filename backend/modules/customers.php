<?php
$db = getDB();

if ($method === 'GET' && ($action ?? '') === 'next_code') {
    $row  = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM customers")->fetch_assoc();
    $code = 'CUST-' . str_pad((int)$row['next'], 3, '0', STR_PAD_LEFT);
    success(['code' => $code]);
}

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT cu.*, co.name AS company_name
            FROM customers cu
            LEFT JOIN companies co ON cu.company_id = co.id
            WHERE ('all' = '$scope' OR cu.region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (cu.name LIKE '%$s%' OR cu.code LIKE '%$s%' OR cu.industry LIKE '%$s%')";
    }
    $sql .= " ORDER BY cu.name";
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
    $required = ['code', 'name', 'industry', 'country', 'region'];
    $missing = [];
    foreach ($required as $field) {
        if (empty(trim((string)($b[$field] ?? '')))) $missing[] = $field;
    }
    if (!empty($missing)) error('Missing required fields: ' . implode(', ', $missing), 400);
    $validRegions = ['IND', 'UAE', 'SGP', 'USA', 'ME', 'APAC'];
    if (!in_array(strtoupper($b['region']), $validRegions)) {
        error("Invalid region '{$b['region']}'. Must be one of: " . implode(', ', $validRegions), 400);
    }
    try {
        $company_id = !empty($b['company_id']) ? (int)$b['company_id'] : null;
        $stmt = $db->prepare("INSERT INTO customers (code,name,company_id,industry,country,region,active) VALUES (?,?,?,?,?,?,?)");
        $active = (int)($b['active'] ?? 1);
        $stmt->bind_param("ssisssi", $b['code'],$b['name'],$company_id,$b['industry'],$b['country'],$b['region'],$active);
        $stmt->execute();
        success(['id' => $db->insert_id], 201);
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
        error_log('Customer insert error: ' . $e->getMessage());
        error("Unexpected error — please try again or contact support.", 500);
    }
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $company_id = !empty($b['company_id']) ? (int)$b['company_id'] : null;
    $stmt = $db->prepare("UPDATE customers SET code=?,name=?,company_id=?,industry=?,country=?,region=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("ssisssii", $b['code'],$b['name'],$company_id,$b['industry'],$b['country'],$b['region'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM customers WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
