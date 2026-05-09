<?php
$db = getDB();

if ($method === 'GET' && ($action ?? '') === 'next_code') {
    $row  = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM projects")->fetch_assoc();
    $code = 'PROJ-' . str_pad((int)$row['next'], 3, '0', STR_PAD_LEFT);
    success(['code' => $code]);
}

if ($method === 'GET') {
    $search     = $_GET['search'] ?? '';
    $filterLob  = $_GET['lob'] ?? '';
    $filterStat = $_GET['status'] ?? '';
    $region     = strtoupper(trim($_GET['region'] ?? ($_GET['scope_region'] ?? 'ALL')));
    $uid        = (int)($_GET['user_id'] ?? 0);
    $sql = "SELECT p.*, c.name AS customer_name, co.name AS company_name, co.region AS company_region
            FROM projects p
            LEFT JOIN customers c ON p.customer_id = c.id
            LEFT JOIN companies co ON p.company_id = co.id
            WHERE 1=1";
    if ($search) {
        $s    = $db->real_escape_string($search);
        $sql .= " AND (p.project_code LIKE '%$s%' OR p.name LIKE '%$s%' OR c.name LIKE '%$s%' OR p.lob LIKE '%$s%')";
    }
    if ($filterLob)  { $l = $db->real_escape_string($filterLob);  $sql .= " AND p.lob='$l'"; }
    if ($filterStat) { $t = $db->real_escape_string($filterStat); $sql .= " AND p.status='$t'"; }
    if ($region !== 'ALL') {
        $r = $db->real_escape_string($region);
        $sql .= " AND co.region = '$r'";
    }
    if ($uid) $sql .= " AND p.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)";
    $sql .= " ORDER BY p.start_date DESC";
    $result = $db->query($sql);
    $rows   = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b           = getBody();
    $required = ['project_code', 'name', 'lob', 'status'];
    $missing = [];
    foreach ($required as $field) {
        if (empty(trim((string)($b[$field] ?? '')))) $missing[] = $field;
    }
    if (!empty($missing)) error('Missing required fields: ' . implode(', ', $missing), 400);
    try {
        $company_id  = (int)($b['company_id']  ?? 0);
        $customer_id = (int)($b['customer_id'] ?? 0);
        $contract_id = !empty($b['contract_id']) ? (int)$b['contract_id'] : null;
        $budget      = (float)($b['budget']    ?? 0);
        $duration    = $b['duration'] ?? null;
        $stmt = $db->prepare(
            "INSERT INTO projects (project_code,name,company_id,customer_id,lob,contract_id,budget,currency,start_date,end_date,duration,status,project_manager)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
        );
        $stmt->bind_param("ssiisidssssss",
            $b['project_code'], $b['name'], $company_id, $customer_id,
            $b['lob'], $contract_id, $budget, $b['currency'],
            $b['start_date'], $b['end_date'], $duration, $b['status'], $b['project_manager']
        );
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
        error_log('Project insert error: ' . $e->getMessage());
        error("Unexpected error — please try again or contact support.", 500);
    }
}

if ($method === 'PUT' && $id) {
    $b           = getBody();
    $company_id  = (int)($b['company_id']  ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $contract_id = !empty($b['contract_id']) ? (int)$b['contract_id'] : null;
    $budget      = (float)($b['budget']    ?? 0);
    $duration    = $b['duration'] ?? null;
    $stmt = $db->prepare(
        "UPDATE projects SET project_code=?,name=?,company_id=?,customer_id=?,lob=?,contract_id=?,budget=?,currency=?,start_date=?,end_date=?,duration=?,status=?,project_manager=? WHERE id=?"
    );
    $stmt->bind_param("ssiisidsssssssi",
        $b['project_code'], $b['name'], $company_id, $customer_id,
        $b['lob'], $contract_id, $budget, $b['currency'],
        $b['start_date'], $b['end_date'], $duration, $b['status'], $b['project_manager'], $id
    );
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM projects WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
