<?php
$db = getDB();

// Auto-generate next REV-001 / EXP-001 code
function nextRevCode($db, $type) {
    $prefix = $type === 'revenue' ? 'REV' : 'EXP';
    $t      = $db->real_escape_string($type);
    $r      = $db->query("SELECT COUNT(*) AS cnt FROM revenue_expense_codes WHERE type='$t'");
    $n      = (int)$r->fetch_assoc()['cnt'] + 1;
    // Ensure no collision with existing codes
    do {
        $code  = $prefix . '-' . str_pad($n, 3, '0', STR_PAD_LEFT);
        $check = $db->query("SELECT id FROM revenue_expense_codes WHERE code='$code'");
        if ($check->num_rows > 0) $n++; else break;
    } while (true);
    return $code;
}

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $type   = $_GET['type']   ?? '';

    $sql = "SELECT rc.*,
                   e.name  AS employee_name,
                   co.name AS company_name
            FROM revenue_expense_codes rc
            LEFT JOIN employees e  ON rc.emp_id = e.id
            LEFT JOIN companies co ON rc.com_id = co.id
            WHERE 1=1";

    if ($search) {
        $s    = $db->real_escape_string($search);
        $sql .= " AND (rc.code LIKE '%$s%' OR rc.description LIKE '%$s%' OR rc.category LIKE '%$s%')";
    }
    if ($type) {
        $t    = $db->real_escape_string($type);
        $sql .= " AND rc.type = '$t'";
    }
    $sql .= " ORDER BY rc.type, rc.category, rc.code";

    $result = $db->query($sql);
    $rows   = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b      = getBody();
    $type   = $b['type'] ?? 'expense';
    $code   = nextRevCode($db, $type);

    $desc   = $db->real_escape_string($b['description']    ?? '');
    $cat    = $db->real_escape_string($b['category']       ?? '');
    $ct     = $db->real_escape_string($b['cost_type']      ?? 'N/A');
    $cp     = isset($b['contract_period']) && $b['contract_period'] !== ''
                  ? "'" . $db->real_escape_string($b['contract_period']) . "'"
                  : 'NULL';
    $typeE  = $db->real_escape_string($type);
    $active = (int)($b['active'] ?? 1);
    $empV   = ($b['emp_id'] ?? null) ? (int)$b['emp_id'] : 'NULL';
    $comV   = ($b['com_id'] ?? null) ? (int)$b['com_id'] : 'NULL';

    $db->query(
        "INSERT INTO revenue_expense_codes
            (code, emp_id, com_id, description, type, category, contract_period, cost_type, active)
         VALUES ('$code', $empV, $comV, '$desc', '$typeE', '$cat', $cp, '$ct', $active)"
    );
    if ($db->error) error($db->error);
    success(['id' => $db->insert_id, 'code' => $code], 201);
}

if ($method === 'PUT' && $id) {
    $b      = getBody();
    $desc   = $db->real_escape_string($b['description']    ?? '');
    $cat    = $db->real_escape_string($b['category']       ?? '');
    $ct     = $db->real_escape_string($b['cost_type']      ?? 'N/A');
    $cp     = isset($b['contract_period']) && $b['contract_period'] !== ''
                  ? "'" . $db->real_escape_string($b['contract_period']) . "'"
                  : 'NULL';
    $active = (int)($b['active'] ?? 1);
    $empV   = ($b['emp_id'] ?? null) ? (int)$b['emp_id'] : 'NULL';
    $comV   = ($b['com_id'] ?? null) ? (int)$b['com_id'] : 'NULL';

    $db->query(
        "UPDATE revenue_expense_codes
         SET emp_id=$empV, com_id=$comV, description='$desc',
             category='$cat', contract_period=$cp, cost_type='$ct', active=$active
         WHERE id=$id"
    );
    if ($db->error) error($db->error);
    success(['updated' => $db->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM revenue_expense_codes WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
