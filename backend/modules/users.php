<?php
$db = getDB();

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $sql = "SELECT id, username, email, full_name, role, designation, company_ids, region_ids, active, created_at
            FROM users WHERE 1=1";
    $scope  = $db->real_escape_string($_GET['scope_region'] ?? 'all');
    if (!$scope) $scope = 'all';
    $sql = "SELECT id, username, email, full_name, role, company_ids, region_ids, active, plain_password, created_at FROM users WHERE ('all' = '$scope' OR FIND_IN_SET('$scope', region_ids))";
    if ($search) {
        $s    = $db->real_escape_string($search);
        $sql .= " AND (username LIKE '%$s%' OR email LIKE '%$s%' OR full_name LIKE '%$s%')";
    }
    $sql .= " ORDER BY full_name";
    $result = $db->query($sql);
    $rows   = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b           = getBody();
    $plain       = $b['password'] ?? ($b['plain_password'] ?? 'changeme123');
    $hashed      = password_hash($plain, PASSWORD_BCRYPT);
    $active      = (int)($b['active'] ?? 1);
    $designation = $b['designation'] ?? '';
    $stmt = $db->prepare(
        "INSERT INTO users (username,email,full_name,password_hash,role,designation,company_ids,region_ids,active)
         VALUES (?,?,?,?,?,?,?,?,?)"
    );
    $stmt->bind_param("ssssssssi",
        $b['username'], $b['email'], $b['full_name'], $hashed,
        $b['role'], $designation, $b['company_ids'], $b['region_ids'], $active
    );
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b           = getBody();
    $active      = (int)($b['active'] ?? 1);
    $designation = $b['designation'] ?? '';
    if (!empty($b['password'])) {
        $hashed = password_hash($b['password'], PASSWORD_BCRYPT);
        $stmt   = $db->prepare(
            "UPDATE users SET username=?,email=?,full_name=?,password_hash=?,role=?,designation=?,company_ids=?,region_ids=?,active=? WHERE id=?"
        );
        $stmt->bind_param("ssssssssii",
            $b['username'], $b['email'], $b['full_name'], $hashed,
            $b['role'], $designation, $b['company_ids'], $b['region_ids'], $active, $id
        );
    } else {
        $stmt = $db->prepare(
            "UPDATE users SET username=?,email=?,full_name=?,role=?,designation=?,company_ids=?,region_ids=?,active=? WHERE id=?"
        );
        $stmt->bind_param("sssssssii",
            $b['username'], $b['email'], $b['full_name'],
            $b['role'], $designation, $b['company_ids'], $b['region_ids'], $active, $id
        );
    }
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    // Soft delete — deactivate only, never hard delete users
    $db->query("UPDATE users SET active=0 WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
