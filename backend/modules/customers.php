<?php
$db = getDB();

if ($method === 'GET' && ($action ?? '') === 'next_code') {
    $row  = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM customers")->fetch_assoc();
    $code = 'CUST-' . str_pad((int)$row['next'], 3, '0', STR_PAD_LEFT);
    success(['code' => $code]);
}

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $region = strtoupper(trim($_GET['region'] ?? 'ALL'));
    $sql = "SELECT * FROM customers WHERE 1=1";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (name LIKE '%$s%' OR code LIKE '%$s%' OR industry LIKE '%$s%')";
    }
    if ($region !== 'ALL') {
        $r = $db->real_escape_string($region);
        $sql .= " AND region = '$r'";
    }
    $sql .= " ORDER BY name";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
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
    $validRegions = ['IND', 'UAE', 'SGP', 'USA'];
    if (!in_array(strtoupper($b['region']), $validRegions)) {
        error("Invalid region '{$b['region']}'. Must be one of: IND, UAE, SGP, USA", 400);
    }
    try {
        $stmt = $db->prepare("INSERT INTO customers (code,name,industry,country,region,active) VALUES (?,?,?,?,?,?)");
        $active = (int)($b['active'] ?? 1);
        $stmt->bind_param("sssssi", $b['code'],$b['name'],$b['industry'],$b['country'],$b['region'],$active);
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
    $stmt = $db->prepare("UPDATE customers SET code=?,name=?,industry=?,country=?,region=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("sssssii", $b['code'],$b['name'],$b['industry'],$b['country'],$b['region'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM customers WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
