<?php
$db = getDB();

// Auto-generate next EXP-NNN id
function nextExpId($db) {
    $r = $db->query("SELECT exp_id FROM expenses ORDER BY id DESC LIMIT 1");
    if ($r && $r->num_rows) {
        $last = $r->fetch_assoc()['exp_id'];
        $n = (int)substr($last, 4) + 1;
    } else {
        $n = 1;
    }
    return 'EXP-' . str_pad($n, 3, '0', STR_PAD_LEFT);
}

if ($method === 'GET') {
    $search = $_GET['search'] ?? '';
    $status = $_GET['status'] ?? '';
    $region = $_GET['region'] ?? '';
    $uid    = (int)($_GET['user_id'] ?? 0);

    $sql = "SELECT e.*,
                   co.name  AS company_name,
                   cu.name  AS customer_name,
                   em.name  AS employee_name,
                   rc.code  AS expense_code,
                   rc.description AS code_description,
                   rc.category
            FROM expenses e
            LEFT JOIN companies             co ON e.company_id  = co.id
            LEFT JOIN customers             cu ON e.customer_id = cu.id
            LEFT JOIN employees             em ON e.employee_id = em.id
            LEFT JOIN revenue_expense_codes rc ON e.rev_code_id = rc.id
            WHERE 1=1";

    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (e.exp_id LIKE '%$s%' OR co.name LIKE '%$s%' OR rc.code LIKE '%$s%' OR rc.description LIKE '%$s%')";
    }
    if ($status) {
        $st = $db->real_escape_string($status);
        $sql .= " AND e.status = '$st'";
    }
    if ($region) {
        $r = $db->real_escape_string($region);
        $sql .= " AND co.region = '$r'";
    }
    if ($uid) $sql .= " AND e.company_id IN (SELECT company_id FROM user_companies WHERE user_id = $uid)";
    $cid = (int)($_GET['company_id'] ?? 0);
    if ($cid) $sql .= " AND e.company_id = $cid";
    $sql .= " ORDER BY e.exp_date DESC";

    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b = getBody();
    $exp_id      = nextExpId($db);
    $company_id  = (int)($b['company_id']  ?? 0);
    $rev_code_id = (int)($b['rev_code_id'] ?? 0);
    $customer_id = $b['customer_id'] ? (int)$b['customer_id'] : null;
    $employee_id = $b['employee_id'] ? (int)$b['employee_id'] : null;
    $amount      = (float)($b['amount']    ?? 0);
    $exp_date    = $b['exp_date']   ?? date('Y-m-d');
    $region      = $b['region']     ?? null;
    $status      = $b['status']     ?? 'Pending';

    $stmt = $db->prepare(
        "INSERT INTO expenses (exp_id, company_id, rev_code_id, customer_id, employee_id, amount, exp_date, region, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    );
    $stmt->bind_param("siiidssss", $exp_id, $company_id, $rev_code_id, $customer_id, $employee_id, $amount, $exp_date, $region, $status);
    $stmt->execute();
    success(['id' => $db->insert_id, 'exp_id' => $exp_id], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $company_id  = (int)($b['company_id']  ?? 0);
    $rev_code_id = (int)($b['rev_code_id'] ?? 0);
    $customer_id = $b['customer_id'] ? (int)$b['customer_id'] : null;
    $employee_id = $b['employee_id'] ? (int)$b['employee_id'] : null;
    $amount      = (float)($b['amount']    ?? 0);

    $stmt = $db->prepare(
        "UPDATE expenses SET company_id=?, rev_code_id=?, customer_id=?, employee_id=?, amount=?, exp_date=?, region=?, status=? WHERE id=?"
    );
    $stmt->bind_param("iiiidsssi", $company_id, $rev_code_id, $customer_id, $employee_id, $amount, $b['exp_date'], $b['region'], $b['status'], $id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM expenses WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
