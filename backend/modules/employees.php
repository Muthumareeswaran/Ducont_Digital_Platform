<?php
$db = getDB();

if ($method === 'GET') {
    $search  = $_GET['search'] ?? '';
    $company = $_GET['company_id'] ?? '';
    $scope   = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT e.*, c.name AS company_name FROM employees e LEFT JOIN companies c ON e.company_id = c.id WHERE ('all' = '$scope' OR c.region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (e.name LIKE '%$s%' OR e.emp_code LIKE '%$s%' OR e.designation LIKE '%$s%' OR e.department LIKE '%$s%')";
    }
    if ($company) {
        $cid = (int)$company;
        $sql .= " AND e.company_id = $cid";
    }
    $sql .= " ORDER BY e.name";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO employees (emp_code,name,company_id,department,designation,cost_per_month,currency,join_date,active) VALUES (?,?,?,?,?,?,?,?,?)");
    $active = (int)($b['active'] ?? 1);
    $company_id = (int)($b['company_id'] ?? 0);
    $cost = (float)($b['cost_per_month'] ?? 0);
    $stmt->bind_param("ssissdssi", $b['emp_code'],$b['name'],$company_id,$b['department'],$b['designation'],$cost,$b['currency'],$b['join_date'],$active);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE employees SET emp_code=?,name=?,company_id=?,department=?,designation=?,cost_per_month=?,currency=?,join_date=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $company_id = (int)($b['company_id'] ?? 0);
    $cost = (float)($b['cost_per_month'] ?? 0);
    $stmt->bind_param("ssissdssii", $b['emp_code'],$b['name'],$company_id,$b['department'],$b['designation'],$cost,$b['currency'],$b['join_date'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM employees WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
