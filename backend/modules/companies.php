<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT * FROM companies WHERE ('all' = '$scope' OR region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (name LIKE '%$s%' OR code LIKE '%$s%' OR region LIKE '%$s%')";
    }
    $sql .= " ORDER BY region, code";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO companies (code,name,country,region,transaction_currency,reporting_currency,active) VALUES (?,?,?,?,?,?,?)");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("ssssssi", $b['code'],$b['name'],$b['country'],$b['region'],$b['transaction_currency'],$b['reporting_currency'],$active);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE companies SET code=?,name=?,country=?,region=?,transaction_currency=?,reporting_currency=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("ssssssii", $b['code'],$b['name'],$b['country'],$b['region'],$b['transaction_currency'],$b['reporting_currency'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM companies WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
