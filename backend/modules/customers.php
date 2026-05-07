<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT * FROM customers WHERE ('all' = '$scope' OR region = '$scope')";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (name LIKE '%$s%' OR code LIKE '%$s%' OR industry LIKE '%$s%')";
    }
    $sql .= " ORDER BY name";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO customers (code,name,industry,country,region,active) VALUES (?,?,?,?,?,?)");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("sssssi", $b['code'],$b['name'],$b['industry'],$b['country'],$b['region'],$active);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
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
