<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $region = strtoupper(trim($_GET['region'] ?? ($_GET['scope_region'] ?? 'ALL')));
    $uid    = (int)($_GET['user_id'] ?? 0);
    $sql = "SELECT sc.*, c.name AS customer_name, co.name AS company_name
            FROM sales_contracts sc
            LEFT JOIN customers c ON sc.customer_id = c.id
            LEFT JOIN companies co ON sc.company_id = co.id
            WHERE 1=1";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (sc.contract_no LIKE '%$s%' OR sc.description LIKE '%$s%' OR c.name LIKE '%$s%')";
    }
    if ($region !== 'ALL') {
        $r = $db->real_escape_string($region);
        $sql .= " AND co.region = '$r'";
    }
    if ($uid) $sql .= " AND sc.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)";
    $cid = (int)($_GET['company_id'] ?? 0);
    if ($cid) $sql .= " AND sc.company_id = $cid";
    $sql .= " ORDER BY sc.start_date DESC";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO sales_contracts (contract_no,company_id,customer_id,description,lob,contract_value,currency,start_date,end_date,status) VALUES (?,?,?,?,?,?,?,?,?,?)");
    $company_id  = (int)($b['company_id'] ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $value       = (float)($b['contract_value'] ?? 0);
    $stmt->bind_param("siissdssss", $b['contract_no'],$company_id,$customer_id,$b['description'],$b['lob'],$value,$b['currency'],$b['start_date'],$b['end_date'],$b['status']);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE sales_contracts SET contract_no=?,company_id=?,customer_id=?,description=?,lob=?,contract_value=?,currency=?,start_date=?,end_date=?,status=? WHERE id=?");
    $company_id  = (int)($b['company_id'] ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $value       = (float)($b['contract_value'] ?? 0);
    $stmt->bind_param("siissdssssi", $b['contract_no'],$company_id,$customer_id,$b['description'],$b['lob'],$value,$b['currency'],$b['start_date'],$b['end_date'],$b['status'],$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM sales_contracts WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
