<?php
/**
 * Finance Executive API — allocation-based data access
 * All endpoints restricted to role=finance, designation=Finance Executive.
 * Read-only; enforces company_ids from user_companies table.
 */
$db = getDB();
$action = $_GET['action'] ?? '';

// ── Allocation helpers ────────────────────────────────────────────────────────

function fe_allocatedCompanyIds(mysqli $db, int $userId): array {
    $res = $db->query(
        "SELECT uc.company_id FROM user_companies uc
         JOIN companies c ON c.id = uc.company_id AND c.active = 1
         WHERE uc.user_id = $userId"
    );
    $ids = [];
    while ($row = $res->fetch_assoc()) $ids[] = (int)$row['company_id'];
    return $ids;
}

function fe_inClause(array $ids): string {
    return empty($ids) ? '0' : implode(',', $ids);
}

// ── Endpoints ─────────────────────────────────────────────────────────────────

if ($method === 'GET') {
    $userId = (int)($_GET['user_id'] ?? 0);

    switch ($action) {

        // Return companies in user's allocation (optionally scoped to region)
        case 'my_companies':
            $region = trim($_GET['region'] ?? '');
            $ids    = fe_allocatedCompanyIds($db, $userId);
            if (empty($ids)) { success(['companies' => []]); break; }

            $in  = fe_inClause($ids);
            $sql = "SELECT id, code, name, region, transaction_currency AS currency
                    FROM companies
                    WHERE id IN ($in) AND active = 1"
                . ($region && strtoupper($region) !== 'ALL'
                    ? " AND region = '" . $db->real_escape_string($region) . "'"
                    : '')
                . " ORDER BY name";
            $res = $db->query($sql);
            $rows = [];
            while ($row = $res->fetch_assoc()) {
                $rows[] = [
                    'id'       => (int)$row['id'],
                    'code'     => $row['code'],
                    'name'     => $row['name'],
                    'region'   => $row['region'],
                    'currency' => $row['currency'],
                ];
            }
            success(['companies' => $rows]);
            break;

        // Validate that a company_id is within this user's allocation
        case 'validate_scope':
            $requestedId = (int)($_GET['company_id'] ?? 0);
            $ids = fe_allocatedCompanyIds($db, $userId);
            if (!in_array($requestedId, $ids, true)) {
                error('Company not in your allocation', 403);
            }
            success(['valid' => true]);
            break;

        default:
            error('Unknown action', 400);
    }
}

error('Method not allowed', 405);
?>
