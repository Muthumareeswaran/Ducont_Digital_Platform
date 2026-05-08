<?php
$db = getDB();

function nextInvoiceNo($db) {
    $year = date('Y');
    $r = $db->query("SELECT invoice_no FROM invoices WHERE invoice_no LIKE 'INV-$year-%' ORDER BY id DESC LIMIT 1");
    if ($r && $r->num_rows) {
        $last = $r->fetch_assoc()['invoice_no'];
        $n = (int)substr($last, -3) + 1;
    } else {
        $n = 1;
    }
    return 'INV-' . $year . '-' . str_pad($n, 3, '0', STR_PAD_LEFT);
}

if ($method === 'GET') {
    if ($id) {
        // Single invoice with lines
        $result = $db->query("SELECT i.*, c.name AS customer_name, co.name AS company_name
                              FROM invoices i
                              LEFT JOIN customers c ON i.customer_id = c.id
                              LEFT JOIN companies co ON i.company_id = co.id
                              WHERE i.id = $id");
        $invoice = $result->fetch_assoc();
        if (!$invoice) error("Invoice not found", 404);

        $lines_result = $db->query("SELECT il.*, rc.description AS code_description
                                    FROM invoice_lines il
                                    LEFT JOIN revenue_expense_codes rc ON il.rev_code_id = rc.id
                                    WHERE il.invoice_id = $id");
        $lines = [];
        while ($line = $lines_result->fetch_assoc()) $lines[] = $line;
        $invoice['lines'] = $lines;
        success($invoice);
    }

    $search = $_GET['search'] ?? '';
    $region = $_GET['region'] ?? '';
    $sql = "SELECT i.*, c.name AS customer_name, co.name AS company_name
            FROM invoices i
            LEFT JOIN customers c ON i.customer_id = c.id
            LEFT JOIN companies co ON i.company_id = co.id
            WHERE 1=1";
    if ($search) {
        $s = $db->real_escape_string($search);
        $sql .= " AND (i.invoice_no LIKE '%$s%' OR c.name LIKE '%$s%' OR i.status LIKE '%$s%')";
    }
    if ($region) {
        $r = $db->real_escape_string($region);
        $sql .= " AND co.region = '$r'";
    }
    $cid = (int)($_GET['company_id'] ?? 0);
    if ($cid) { $sql .= " AND i.company_id = $cid"; }
    $sql .= " ORDER BY i.invoice_date DESC";
    $result = $db->query($sql);
    $rows = [];
    while ($row = $result->fetch_assoc()) $rows[] = $row;
    success($rows);
}

if ($method === 'POST') {
    $b           = getBody();
    $invoice_no  = nextInvoiceNo($db);
    $company_id  = (int)($b['company_id']  ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $contract_id = ($b['contract_id'] ?? null) ? (int)$b['contract_id'] : 'NULL';
    $lob         = $db->real_escape_string($b['lob']          ?? '');
    $inv_date    = $db->real_escape_string($b['invoice_date'] ?? date('Y-m-d'));
    $due_date    = $db->real_escape_string($b['due_date']     ?? date('Y-m-d'));
    $currency    = $db->real_escape_string($b['currency']     ?? 'USD');
    $amount      = (float)($b['amount']     ?? 0);
    $tax         = (float)($b['tax_amount'] ?? 0);
    $status      = $db->real_escape_string($b['status']       ?? 'draft');

    $cp = isset($b['contract_period']) && $b['contract_period'] !== ''
            ? "'" . $db->real_escape_string($b['contract_period']) . "'" : 'NULL';

    $db->query(
        "INSERT INTO invoices (invoice_no,company_id,customer_id,contract_id,contract_period,lob,invoice_date,due_date,currency,amount,tax_amount,status)
         VALUES ('$invoice_no',$company_id,$customer_id,$contract_id,$cp,'$lob','$inv_date','$due_date','$currency',$amount,$tax,'$status')"
    );
    if ($db->error) error($db->error);
    $invoice_id = $db->insert_id;

    // Insert lines if provided
    if (!empty($b['lines'])) {
        $lstmt = $db->prepare("INSERT INTO invoice_lines (invoice_id,rev_code_id,description,quantity,unit_price,amount) VALUES (?,?,?,?,?,?)");
        foreach ($b['lines'] as $line) {
            $rev_code_id = (int)($line['rev_code_id'] ?? 0);
            $qty         = (float)($line['quantity'] ?? 1);
            $price       = (float)($line['unit_price'] ?? 0);
            $line_amount = (float)($line['amount'] ?? 0);
            $lstmt->bind_param("iisddd", $invoice_id,$rev_code_id,$line['description'],$qty,$price,$line_amount);
            $lstmt->execute();
        }
    }
    success(['id' => $invoice_id, 'invoice_no' => $invoice_no], 201);
}

if ($method === 'PUT' && $id) {
    $b = getBody();
    $stmt = $db->prepare("UPDATE invoices SET invoice_no=?,company_id=?,customer_id=?,contract_id=?,lob=?,invoice_date=?,due_date=?,currency=?,amount=?,tax_amount=?,status=? WHERE id=?");
    $company_id  = (int)($b['company_id'] ?? 0);
    $customer_id = (int)($b['customer_id'] ?? 0);
    $contract_id = $b['contract_id'] ? (int)$b['contract_id'] : null;
    $amount      = (float)($b['amount'] ?? 0);
    $tax         = (float)($b['tax_amount'] ?? 0);
    $stmt->bind_param("siiissssddsi", $b['invoice_no'],$company_id,$customer_id,$contract_id,$b['lob'],$b['invoice_date'],$b['due_date'],$b['currency'],$amount,$tax,$b['status'],$id);
    $stmt->execute();
    success(['updated' => $stmt->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("DELETE FROM invoice_lines WHERE invoice_id=$id");
    $db->query("DELETE FROM invoices WHERE id=$id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
