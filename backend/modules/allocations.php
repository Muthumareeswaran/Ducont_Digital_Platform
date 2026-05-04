<?php
$db = getDB();

if ($method === 'GET') {
    $project_id  = $_GET['project_id'] ?? '';
    $employee_id = $_GET['employee_id'] ?? '';
    $sql = "SELECT ra.*, e.name AS employee_name, e.designation, p.name AS project_name, p.project_code
            FROM resource_allocations ra
            LEFT JOIN employees e ON ra.employee_id = e.id
            LEFT JOIN projects p ON ra.project_id = p.id
            WHERE 1=1";
    if ($project_id) {
        $pid = (int)$project_id;
        $sql .= " AND ra.project_id = $pid";
    }
    if ($employee_id) {
        $eid = (int)$employee_id;
        $sql .= " AND ra.employee_id = $eid";
    }
    $sql .= " ORDER BY ra.start_date DESC";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $stmt = $db->prepare("INSERT INTO resource_allocations (project_id,employee_id,role,allocation_pct,start_date,end_date,billable) VALUES (?,?,?,?,?,?,?)");
    $project_id  = (int)($b['project_id'] ?? 0);
    $employee_id = (int)($b['employee_id'] ?? 0);
    $pct         = (float)($b['allocation_pct'] ?? 100);
    $billable    = (int)($b['billable'] ?? 1);
    $stmt->bind_param("iisdssi", $project_id,$employee_id,$b['role'],$pct,$b['start_date'],$b['end_date'],$billable);
    $stmt->execute();
    success(['id' => $db->insert_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE resource_allocations SET project_id=?,employee_id=?,role=?,allocation_pct=?,start_date=?,end_date=?,billable=? WHERE id=?");
    $project_id  = (int)($b['project_id'] ?? 0);
    $employee_id = (int)($b['employee_id'] ?? 0);
    $pct         = (float)($b['allocation_pct'] ?? 100);
    $billable    = (int)($b['billable'] ?? 1);
    $stmt->bind_param("iiidssii", $project_id,$employee_id,$b['role'],$pct,$b['start_date'],$b['end_date'],$billable,$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM resource_allocations WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
