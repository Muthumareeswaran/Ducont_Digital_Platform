<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT p.*, c.name AS customer_name, co.name AS company_name
            FROM projects p
            LEFT JOIN customers c ON p.customer_id = c.id
            LEFT JOIN companies co ON p.company_id = co.id
            WHERE ('all' = '$scope' OR co.region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (p.project_code LIKE '%$s%' OR p.name LIKE '%$s%' OR c.name LIKE '%$s%' OR p.lob LIKE '%$s%')";
    }
    $sql .= " ORDER BY p.start_date DESC";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO projects (project_code,name,company_id,customer_id,lob,contract_id,budget,currency,start_date,end_date,status,project_manager) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)");
    $company_id  = (int)($b['company_id'] ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $contract_id = $b['contract_id'] ? (int)$b['contract_id'] : null;
    $budget      = (float)($b['budget'] ?? 0);
    $stmt->bind_param("ssiisidsssss", $b['project_code'],$b['name'],$company_id,$customer_id,$b['lob'],$contract_id,$budget,$b['currency'],$b['start_date'],$b['end_date'],$b['status'],$b['project_manager']);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE projects SET project_code=?,name=?,company_id=?,customer_id=?,lob=?,contract_id=?,budget=?,currency=?,start_date=?,end_date=?,status=?,project_manager=? WHERE id=?");
    $company_id  = (int)($b['company_id'] ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $contract_id = $b['contract_id'] ? (int)$b['contract_id'] : null;
    $budget      = (float)($b['budget'] ?? 0);
    $stmt->bind_param("ssiisidsssssi", $b['project_code'],$b['name'],$company_id,$customer_id,$b['lob'],$contract_id,$budget,$b['currency'],$b['start_date'],$b['end_date'],$b['status'],$b['project_manager'],$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM projects WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
