<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT id, username, email, full_name, role, company_ids, region_ids, active, plain_password, created_at FROM users WHERE ('all' = '$scope' OR FIND_IN_SET('$scope', region_ids))";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (username LIKE '%$s%' OR email LIKE '%$s%' OR full_name LIKE '%$s%')";
    }
    $sql .= " ORDER BY full_name";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $plain = $b['plain_password'] ?? ($b['password'] ?? 'changeme123');
    $hashed = password_hash($plain, PASSWORD_DEFAULT);
    $active = (int)($b['active'] ?? 1);
    $stmt = $db->prepare("INSERT INTO users (username,email,full_name,password_hash,plain_password,role,company_ids,region_ids,active) VALUES (?,?,?,?,?,?,?,?,?)");
    $stmt->bind_param("ssssssssi", $b['username'],$b['email'],$b['full_name'],$hashed,$plain,$b['role'],$b['company_ids'],$b['region_ids'],$active);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $active = (int)($b['active'] ?? 1);
    if (!empty($b['plain_password'])) {
        $hashed = password_hash($b['plain_password'], PASSWORD_DEFAULT);
        $stmt = $db->prepare("UPDATE users SET username=?,email=?,full_name=?,password_hash=?,plain_password=?,role=?,company_ids=?,region_ids=?,active=? WHERE id=?");
        $stmt->bind_param("ssssssssii", $b['username'],$b['email'],$b['full_name'],$hashed,$b['plain_password'],$b['role'],$b['company_ids'],$b['region_ids'],$active,$id);
    } else {
        $stmt = $db->prepare("UPDATE users SET username=?,email=?,full_name=?,role=?,company_ids=?,region_ids=?,active=? WHERE id=?");
        $stmt->bind_param("ssssssii", $b['username'],$b['email'],$b['full_name'],$b['role'],$b['company_ids'],$b['region_ids'],$active,$id);
    }
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM users WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
