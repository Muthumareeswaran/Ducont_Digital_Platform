<?php
$db = getDB();

if ($method === 'GET' && ($action ?? '') === 'next_code') {
    $row  = $db->query("SELECT IFNULL(MAX(id),0)+1 AS next FROM employees")->fetch_assoc();
    $code = 'EMP-' . str_pad((int)$row['next'], 3, '0', STR_PAD_LEFT);
    success(['code' => $code]);
}

if ($method === 'GET') {
    $search  = $_GET['search'] ?? '';
    $region  = strtoupper(trim($_GET['region'] ?? ($_GET['scope_region'] ?? 'ALL')));
    $uid     = (int)($_GET['user_id'] ?? 0);
    $sql = "SELECT e.*, c.name AS company_name, c.region AS company_region
            FROM employees e
            LEFT JOIN companies c ON e.company_id = c.id
            WHERE 1=1";
    if ($search) {
        $s    = $db->real_escape_string($search);
        $sql .= " AND (e.name LIKE '%$s%' OR e.emp_code LIKE '%$s%' OR e.designation LIKE '%$s%' OR e.department LIKE '%$s%')";
    }
    if ($region !== 'ALL') {
        $r = $db->real_escape_string($region);
        $sql .= " AND c.region = '$r'";
    }
    if ($uid) $sql .= " AND e.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)";
    $sql .= " ORDER BY e.name";
    $result = $db->query($sql);
    $rows   = [];
    while ($row = $result->fetch_assoc()) {
        $row['active'] = (int)$row['active'];
        $rows[] = $row;
    }
    success($rows);
}

if ($method === 'POST') {
    $b          = getBody();
    $required = ['emp_code', 'name', 'department', 'designation'];
    $missing = [];
    foreach ($required as $field) {
        if (empty(trim((string)($b[$field] ?? '')))) $missing[] = $field;
    }
    if (!empty($missing)) error('Missing required fields: ' . implode(', ', $missing), 400);
    try {
        $active           = (int)($b['active']           ?? 1);
        $company_id       = (int)($b['company_id']       ?? 0);
        $cost             = (float)($b['cost_per_month'] ?? 0);
        $email            = $b['email']                  ?? null;
        $role             = $b['role']                   ?? '';
        $attrition_date   = !empty($b['attrition_date']) ? $b['attrition_date'] : null;
        $attrition_desc   = !empty($b['attrition_description']) ? $b['attrition_description'] : null;
        $stmt = $db->prepare(
            "INSERT INTO employees (emp_code,name,email,company_id,department,designation,role,cost_per_month,currency,join_date,active,attrition_date,attrition_description)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)"
        );
        $stmt->bind_param("sssisssdssiss",
            $b['emp_code'], $b['name'], $email,
            $company_id, $b['department'], $b['designation'], $role,
            $cost, $b['currency'], $b['join_date'], $active,
            $attrition_date, $attrition_desc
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
        error_log('Employee insert error: ' . $e->getMessage());
        error("Unexpected error — please try again or contact support.", 500);
    }
}

if ($method === 'PUT' && $id) {
    $b                = getBody();
    $active           = (int)($b['active']           ?? 1);
    $company_id       = (int)($b['company_id']       ?? 0);
    $cost             = (float)($b['cost_per_month'] ?? 0);
    $email            = $b['email'] ?? null;
    $role             = $b['role']  ?? '';
    $attrition_date   = !empty($b['attrition_date']) ? $b['attrition_date'] : null;
    $attrition_desc   = !empty($b['attrition_description']) ? $b['attrition_description'] : null;
    $stmt = $db->prepare(
        "UPDATE employees SET emp_code=?,name=?,email=?,company_id=?,department=?,designation=?,role=?,cost_per_month=?,currency=?,join_date=?,active=?,attrition_date=?,attrition_description=? WHERE id=?"
    );
    $stmt->bind_param("sssisssdssissi",
        $b['emp_code'], $b['name'], $email,
        $company_id, $b['department'], $b['designation'], $role,
        $cost, $b['currency'], $b['join_date'], $active,
        $attrition_date, $attrition_desc, $id
    );
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM employees WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
