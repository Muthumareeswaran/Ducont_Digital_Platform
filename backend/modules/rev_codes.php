<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $type   = $_GET['type'] ?? '';
    $sql = "SELECT * FROM revenue_expense_codes WHERE 1=1";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (code LIKE '%$s%' OR description LIKE '%$s%' OR category LIKE '%$s%')";
    }
    if ($type) {
        $t = $db->real_escape_string($type);
        $sql .= " AND type = '$t'";
    }
    $sql .= " ORDER BY type, category, code";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO revenue_expense_codes (code,description,type,category,cost_type,active) VALUES (?,?,?,?,?,?)");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("sssssi", $b['code'],$b['description'],$b['type'],$b['category'],$b['cost_type'],$active);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE revenue_expense_codes SET code=?,description=?,type=?,category=?,cost_type=?,active=? WHERE id=?");
    $active = (int)($b['active'] ?? 1);
    $stmt->bind_param("sssssii", $b['code'],$b['description'],$b['type'],$b['category'],$b['cost_type'],$active,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM revenue_expense_codes WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
