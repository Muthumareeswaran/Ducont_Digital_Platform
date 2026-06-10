<?php
$db = getDB();

// ─── Auto-provision RBAC tables (Req 1) ──────────────────────────────────────
function ensureRbacTables(mysqli $db): void {
    $db->query("CREATE TABLE IF NOT EXISTS menus (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        menu_name     VARCHAR(100)  NOT NULL,
        route_path    VARCHAR(200)  NOT NULL UNIQUE,
        icon_name     VARCHAR(60)   NOT NULL DEFAULT 'Circle',
        group_label   VARCHAR(60)   NOT NULL DEFAULT 'Other',
        display_order INT           NOT NULL DEFAULT 0,
        active        TINYINT(1)    NOT NULL DEFAULT 1
    )");

    $db->query("CREATE TABLE IF NOT EXISTS role_menu_access (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        role        VARCHAR(30)  NOT NULL,
        designation VARCHAR(60)  NOT NULL DEFAULT '',
        menu_id     INT          NOT NULL,
        can_create  TINYINT(1)   NOT NULL DEFAULT 0,
        can_read    TINYINT(1)   NOT NULL DEFAULT 1,
        can_update  TINYINT(1)   NOT NULL DEFAULT 0,
        can_delete  TINYINT(1)   NOT NULL DEFAULT 0,
        UNIQUE KEY uq_rdm (role, designation, menu_id),
        KEY idx_rma_role (role, designation)
    )");

    $db->query("CREATE TABLE IF NOT EXISTS user_roles (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        user_id     INT          NOT NULL,
        role        VARCHAR(30)  NOT NULL,
        designation VARCHAR(60)  NOT NULL DEFAULT '',
        is_primary  TINYINT(1)   NOT NULL DEFAULT 0,
        UNIQUE KEY uq_ur (user_id, role, designation),
        KEY idx_ur_user (user_id)
    )");

    // Seed menus if empty
    $count = $db->query("SELECT COUNT(*) AS n FROM menus")->fetch_assoc()['n'];
    if ((int)$count === 0) {
        $db->query("INSERT IGNORE INTO menus (id, menu_name, route_path, icon_name, group_label, display_order) VALUES
            (1,  'Dashboard',          '/dashboard',                         'LayoutDashboard', 'Overview', 10),
            (2,  'Company Master',     '/dashboard/masters/company',         'Building2',       'Masters',  20),
            (3,  'Customer Master',    '/dashboard/masters/customer',        'UserCircle',      'Masters',  21),
            (4,  'Employee Master',    '/dashboard/masters/employee',        'Users',           'Masters',  22),
            (5,  'Revenue & Expense',  '/dashboard/masters/revenue-expense', 'BookOpen',        'Masters',  23),
            (6,  'Sales Contracts',    '/dashboard/finance/contracts',       'FileSignature',   'Finance',  30),
            (7,  'Invoice & Billing',  '/dashboard/finance/invoices',        'Receipt',         'Finance',  31),
            (8,  'P&L Report',         '/dashboard/finance/pnl',             'TrendingUp',      'Finance',  32),
            (9,  'Project Master',     '/dashboard/projects/master',         'FolderKanban',    'Projects', 40),
            (10, 'Resource Allocation','/dashboard/projects/allocation',     'PieChart',        'Projects', 41),
            (11, 'Project Costing',    '/dashboard/projects/costing',        'BarChart3',       'Projects', 42),
            (12, 'Users & RBAC',       '/dashboard/settings/users',          'UserCog',         'Settings', 50),
            (13, 'Data Upload',        '/dashboard/settings/upload',         'Upload',          'Settings', 51),
            (14, 'Menu Master',        '/dashboard/settings/menus',          'Menu',            'Settings', 52),
            (15, 'Expense',            '/dashboard/finance/expense',         'Wallet',          'Finance',  33)
        ");
    }

    // Ensure Expense menu (ID 15) exists for incremental deployments
    $db->query("INSERT IGNORE INTO menus (id, menu_name, route_path, icon_name, group_label, display_order)
        VALUES (15, 'Expense', '/dashboard/finance/expense', 'Wallet', 'Finance', 33)");

    // ── Admin self-heal (role-scoped: only touches admin rows) ──────────────────
    $wrongRows  = $db->query(
        "SELECT id FROM role_menu_access WHERE role='admin' AND designation='Admin Manager' AND menu_id IN (5,10,11) LIMIT 1"
    )->fetch_assoc();
    $missingNew = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='admin' AND designation='Admin Manager' AND menu_id=12"
    )->fetch_assoc()['n'];
    $adminCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='admin'"
    )->fetch_assoc()['n'];

    if ($adminCount === 0 || $wrongRows || $missingNew === 0) {
        $db->query("DELETE FROM role_menu_access WHERE role = 'admin'");
        $db->query("INSERT INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
            ('admin','Admin Manager',  1,  0,1,0,0),
            ('admin','Admin Manager',  2,  1,1,1,1),
            ('admin','Admin Manager',  3,  1,1,1,1),
            ('admin','Admin Manager',  4,  1,1,1,1),
            ('admin','Admin Manager',  9,  1,1,1,1),
            ('admin','Admin Manager', 12,  1,1,1,1),
            ('admin','Admin Manager', 14,  1,1,1,1),
            ('admin','Admin Executive',  2,  1,1,0,0),
            ('admin','Admin Executive',  3,  1,1,0,0),
            ('admin','Admin Executive',  4,  1,1,0,0),
            ('admin','Admin Executive',  9,  1,1,0,0),
            ('admin','Admin Executive', 12,  1,1,0,0),
            ('admin','Admin Executive', 14,  1,1,0,0)
        ");
    }

    // ── Finance self-heal (role-scoped) ─────────────────────────────────────────
    $financeCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='finance'"
    )->fetch_assoc()['n'];

    // Fire if no finance rows exist, or if Finance Manager still has wrong create/delete flags,
    // or if the Expense menu (15) permission row is missing.
    $wrongFinance  = $db->query(
        "SELECT id FROM role_menu_access
         WHERE role='finance' AND designation='Finance Manager'
           AND (can_create=1 OR can_delete=1) LIMIT 1"
    )->fetch_assoc();
    $missingExpense = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access
         WHERE role='finance' AND designation='Finance Manager' AND menu_id=15"
    )->fetch_assoc()['n'];
    // Detect stale rows: empty-designation finance rows or Finance Executive with wrong menus (e.g. old IDs 2,3,4)
    $emptyFinanceRows = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='finance' AND designation=''"
    )->fetch_assoc()['n'];
    $feRowCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='finance' AND designation='Finance Executive'"
    )->fetch_assoc()['n'];

    if ($financeCount === 0 || $wrongFinance || $missingExpense === 0 || $emptyFinanceRows > 0 || $feRowCount !== 5) {
        $db->query("DELETE FROM role_menu_access WHERE role='finance'");
        $db->query("INSERT INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
            ('finance','Finance Manager',  1,  0,1,0,0),
            ('finance','Finance Manager',  5,  0,1,1,0),
            ('finance','Finance Manager',  7,  0,1,1,0),
            ('finance','Finance Manager',  8,  0,1,0,0),
            ('finance','Finance Manager', 15,  0,1,1,0),
            ('finance','Finance Executive',  1,  0,1,0,0),
            ('finance','Finance Executive',  5,  1,1,0,0),
            ('finance','Finance Executive',  7,  1,1,0,0),
            ('finance','Finance Executive',  8,  0,1,0,0),
            ('finance','Finance Executive', 15,  1,1,0,0)
        ");
    }

    // ── HR self-heal (role-scoped) ───────────────────────────────────────────────
    $hrCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='hr'"
    )->fetch_assoc()['n'];

    if ($hrCount === 0) {
        $db->query("INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
            ('hr','HR Manager',  1,  0,1,0,0),
            ('hr','HR Manager',  4,  1,1,1,1),
            ('hr','HR Manager', 12,  1,1,1,1),
            ('hr','HR Manager', 13,  1,1,1,1),
            ('hr','HR Executive',  4,  1,1,0,0),
            ('hr','HR Executive', 12,  1,1,0,0),
            ('hr','HR Executive', 13,  1,1,0,0)
        ");
    }

    // ── Management self-heal (role-scoped) ──────────────────────────────────────
    $mgmtCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access WHERE role='management'"
    )->fetch_assoc()['n'];

    if ($mgmtCount === 0) {
        $db->query("INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
            ('management','',  1,  0,1,0,0),
            ('management','', 12,  0,1,0,0),
            ('management','', 13,  0,1,0,0)
        ");
    }

    // Req 10: Management P&L menu — self-heal on every login
    // Fix any legacy row that used the old /pl path
    $db->query("UPDATE menus SET route_path='/dashboard/management/pnl', group_label='Finance', display_order=35
        WHERE route_path='/dashboard/management/pl'");
    $db->query("INSERT IGNORE INTO menus (menu_name, route_path, icon_name, group_label, display_order)
        VALUES ('P&L Report', '/dashboard/management/pnl', 'TrendingUp', 'Finance', 35)");
    $mgmtPnlCount = (int)$db->query(
        "SELECT COUNT(*) AS n FROM role_menu_access
         WHERE role='management' AND menu_id=(SELECT id FROM menus WHERE route_path='/dashboard/management/pnl' LIMIT 1)"
    )->fetch_assoc()['n'];
    if ($mgmtPnlCount === 0) {
        $db->query("INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete)
            SELECT 'management', '', id, 0, 1, 0, 0 FROM menus WHERE route_path='/dashboard/management/pnl' LIMIT 1");
    }
}

// ─── Auto-provision Req 2 tables ─────────────────────────────────────────────
function ensureContextTables(mysqli $db): void {
    $db->query("CREATE TABLE IF NOT EXISTS regions (
        id     VARCHAR(20)  PRIMARY KEY,
        name   VARCHAR(100) NOT NULL,
        active TINYINT(1)   NOT NULL DEFAULT 1
    )");

    $db->query("INSERT IGNORE INTO regions (id, name) VALUES
        ('ME',   'Middle East'),
        ('IND',  'India'),
        ('USA',  'United States'),
        ('APAC', 'Asia Pacific')
    ");

    $db->query("CREATE TABLE IF NOT EXISTS user_companies (
        user_id    INT NOT NULL,
        company_id INT NOT NULL,
        PRIMARY KEY (user_id, company_id),
        KEY idx_uc_user (user_id)
    )");

    $db->query("CREATE TABLE IF NOT EXISTS user_regions (
        user_id   INT         NOT NULL,
        region_id VARCHAR(20) NOT NULL,
        PRIMARY KEY (user_id, region_id),
        KEY idx_ur2_user (user_id)
    )");
}

// ─── Populate user_companies + user_regions from comma-separated strings ─────
function ensureUserContext(mysqli $db, int $userId, string $companyIds, string $regionIds): void {
    // Always resync — delete stale rows then re-insert from current users table values
    $db->query("DELETE FROM user_companies WHERE user_id = $userId");
    if (strtolower(trim($companyIds)) === 'all') {
        $db->query(
            "INSERT IGNORE INTO user_companies (user_id, company_id)
             SELECT $userId, id FROM companies WHERE active = 1"
        );
    } else {
        $ids = array_filter(array_map('trim', explode(',', $companyIds)), 'is_numeric');
        foreach ($ids as $cid) {
            $cid = (int)$cid;
            $db->query("INSERT INTO user_companies (user_id, company_id) VALUES ($userId, $cid)");
        }
    }

    $db->query("DELETE FROM user_regions WHERE user_id = $userId");
    if (strtolower(trim($regionIds)) === 'all') {
        $db->query(
            "INSERT IGNORE INTO user_regions (user_id, region_id)
             SELECT $userId, id FROM regions WHERE active = 1"
        );
    } else {
        $rids = array_filter(array_map('trim', explode(',', $regionIds)));
        foreach ($rids as $rid) {
            $rid = $db->real_escape_string($rid);
            $db->query("INSERT INTO user_regions (user_id, region_id) VALUES ($userId, '$rid')");
        }
    }
}

// ─── Fetch available companies for a user ────────────────────────────────────
function fetchAvailableCompanies(mysqli $db, int $userId): array {
    $res  = $db->query(
        "SELECT c.id, c.code, c.name, c.region, c.transaction_currency
         FROM user_companies uc
         JOIN companies c ON c.id = uc.company_id
         WHERE uc.user_id = $userId AND c.active = 1
         ORDER BY c.region, c.code"
    );
    $rows = [];
    while ($row = $res->fetch_assoc()) {
        $rows[] = ['id' => (int)$row['id'], 'code' => $row['code'], 'name' => $row['name'],
                   'region' => $row['region'], 'currency' => $row['transaction_currency']];
    }
    return $rows;
}

// ─── Fetch available regions for a user ──────────────────────────────────────
function fetchAvailableRegions(mysqli $db, int $userId): array {
    $res  = $db->query(
        "SELECT r.id AS region_id, r.name AS region_name
         FROM user_regions ur
         JOIN regions r ON r.id = ur.region_id
         WHERE ur.user_id = $userId AND r.active = 1
         ORDER BY r.id"
    );
    $rows = [];
    while ($row = $res->fetch_assoc()) {
        $rows[] = ['id' => $row['region_id'], 'name' => $row['region_name']];
    }
    return $rows;
}

// ─── Fetch regions for Finance Executive — derived from their company allocations ─
function fetchAvailableRegionsForFE(mysqli $db, int $userId): array {
    $res = $db->query(
        "SELECT DISTINCT c.region AS id, r.name
         FROM user_companies uc
         JOIN companies c ON c.id = uc.company_id AND c.active = 1
         JOIN regions r ON r.id = c.region AND r.active = 1
         WHERE uc.user_id = $userId
         ORDER BY r.name"
    );
    $rows = [];
    while ($row = $res->fetch_assoc()) {
        $rows[] = ['id' => $row['id'], 'name' => $row['name']];
    }
    return $rows;
}

// ─── Fetch permissions keyed by route ────────────────────────────────────────
function fetchPermissions(mysqli $db, string $role, string $designation): array {
    $r  = $db->real_escape_string($role);
    $d  = $db->real_escape_string($designation);
    $dClause = ($designation === '')
        ? "rma.designation = ''"
        : "(rma.designation = '$d' OR rma.designation = '')";

    $sql = "SELECT m.route_path, m.menu_name, m.icon_name, m.group_label, m.display_order, m.id AS menu_id,
                   rma.can_create, rma.can_read, rma.can_update, rma.can_delete
            FROM role_menu_access rma
            JOIN menus m ON m.id = rma.menu_id
            WHERE rma.role = '$r' AND $dClause AND rma.can_read = 1 AND m.active = 1
            ORDER BY m.display_order ASC";

    $res  = $db->query($sql);
    $perms = [];
    while ($row = $res->fetch_assoc()) {
        $perms[$row['route_path']] = [
            'menu_id'       => (int)$row['menu_id'],
            'menu_name'     => $row['menu_name'],
            'icon_name'     => $row['icon_name'],
            'group_label'   => $row['group_label'],
            'display_order' => (int)$row['display_order'],
            'can_create'    => (bool)$row['can_create'],
            'can_read'      => (bool)$row['can_read'],
            'can_update'    => (bool)$row['can_update'],
            'can_delete'    => (bool)$row['can_delete'],
        ];
    }
    return $perms;
}

// ─── Fetch all roles assigned to a user ──────────────────────────────────────
function fetchUserRoles(mysqli $db, int $userId): array {
    $res  = $db->query(
        "SELECT role, designation, is_primary FROM user_roles WHERE user_id = $userId ORDER BY is_primary DESC, id ASC"
    );
    $roles = [];
    while ($row = $res->fetch_assoc()) {
        $roles[] = ['role' => $row['role'], 'designation' => $row['designation'], 'is_primary' => (bool)$row['is_primary']];
    }
    return $roles;
}

// ─── Ensure user has at least one user_roles row ─────────────────────────────
function ensureUserRoles(mysqli $db, int $userId, string $role, string $designation): void {
    $count = $db->query(
        "SELECT COUNT(*) AS n FROM user_roles WHERE user_id = $userId"
    )->fetch_assoc()['n'];

    if ((int)$count === 0) {
        $r = $db->real_escape_string($role);
        $d = $db->real_escape_string($designation);
        $db->query(
            "INSERT IGNORE INTO user_roles (user_id, role, designation, is_primary)
             VALUES ($userId, '$r', '$d', 1)"
        );
    }
}

// ─── Route handlers ──────────────────────────────────────────────────────────

if ($method === 'POST' && $action === 'list') {
    $b        = getBody();
    $username = trim($b['username'] ?? '');
    $password = trim($b['password'] ?? '');

    if (!$username || !$password) error("Username and password are required", 400);

    ensureRbacTables($db);
    ensureContextTables($db);

    $s      = $db->real_escape_string($username);
    $result = $db->query(
        "SELECT id, username, email, full_name, role, designation, company_ids, region_ids, active
         FROM users WHERE (username = '$s' OR email = '$s') AND active = 1 LIMIT 1"
    );
    $user = $result ? $result->fetch_assoc() : null;

    if (!$user) error("Invalid username or password", 401);

    $r2       = $db->query("SELECT password_hash, plain_password FROM users WHERE id = {$user['id']} LIMIT 1");
    $hash_row = $r2->fetch_assoc();

    $storedHash = $hash_row['password_hash'] ?? '';
    $plainDemoPassword = $hash_row['plain_password'] ?? '';

    if (!password_verify($password, $storedHash)) {
        $hashInfo = password_get_info($storedHash);
        $hasInvalidSeedHash = ((int)($hashInfo['algo'] ?? 0) === 0);

        if ($hasInvalidSeedHash && $plainDemoPassword !== '' && hash_equals($plainDemoPassword, $password)) {
            $newHash = password_hash($password, PASSWORD_BCRYPT);
            $userIdForHashUpdate = (int)$user['id'];
            $stmt = $db->prepare("UPDATE users SET password_hash = ? WHERE id = ?");
            $stmt->bind_param("si", $newHash, $userIdForHashUpdate);
            $stmt->execute();
        } else {
            error("Invalid username or password", 401);
        }
    }

    if (!password_verify($password, $storedHash) && isset($newHash) && !password_verify($password, $newHash)) {
        error("Invalid username or password", 401);
    }

    $userId      = (int)$user['id'];
    $role        = strtolower(trim($user['role'] ?? 'management'));
    $designation = trim($user['designation'] ?? '');
    $companyIds  = trim($user['company_ids'] ?? '');
    $regionIds   = trim($user['region_ids']  ?? '');

    ensureUserRoles($db, $userId, $role, $designation);
    ensureUserContext($db, $userId, $companyIds, $regionIds);

    $allRoles           = fetchUserRoles($db, $userId);
    $permissions        = fetchPermissions($db, $role, $designation);
    $availableCompanies = fetchAvailableCompanies($db, $userId);
    $availableRegions   = ($role === 'finance' && $designation === 'Finance Executive')
        ? fetchAvailableRegionsForFE($db, $userId)
        : fetchAvailableRegions($db, $userId);

    if ($role === 'management') {
        // Management bypasses context selection — always sees all regions
        $requiresContextSelection = false;
        $autoRegionId = 'all';
    } elseif ($role === 'finance' && $designation === 'Finance Manager') {
        // Finance Manager bypasses context selection — sees all regions/companies
        $requiresContextSelection = false;
        $autoRegionId = null;
    } elseif ($role === 'finance' && $designation === 'Finance Executive') {
        // Finance Executive must always pick region + company
        $requiresContextSelection = true;
        $autoRegionId = (count($availableRegions) === 1) ? $availableRegions[0]['id'] : null;
    } else {
        // Require context selection only when user has more than one region
        $requiresContextSelection = (count($availableRegions) > 1);
        // Auto-select region when user has exactly one
        $autoRegionId = (count($availableRegions) === 1) ? $availableRegions[0]['id'] : null;
    }

    $defaultRoute = '/dashboard';
    if (!empty($permissions)) {
        reset($permissions);
        $defaultRoute = key($permissions);
    }

    success(array_merge($user, [
        'activeRole'               => $role,
        'activeDesignation'        => $designation,
        'allRoles'                 => $allRoles,
        'permissions'              => $permissions,
        'defaultRoute'             => $defaultRoute,
        'requiresContextSelection' => $requiresContextSelection,
        'availableCompanies'       => $availableCompanies,
        'availableRegions'         => $availableRegions,
        'activeRegionId'           => $autoRegionId,
    ]));
}

if ($method === 'POST' && $action === 'switch_role') {
    $b           = getBody();
    $userId      = (int)($b['userId']      ?? 0);
    $role        = strtolower(trim($b['role']        ?? ''));
    $designation = trim($b['designation'] ?? '');

    if (!$userId || !$role) error("userId and role are required", 400);

    ensureRbacTables($db);

    $r   = $db->real_escape_string($role);
    $d   = $db->real_escape_string($designation);
    $chk = $db->query(
        "SELECT id FROM user_roles WHERE user_id = $userId AND role = '$r' AND designation = '$d' LIMIT 1"
    );
    if (!$chk || $chk->num_rows === 0) error("Role not assigned to this user", 403);

    $permissions  = fetchPermissions($db, $role, $designation);
    $defaultRoute = '/dashboard';
    if (!empty($permissions)) { reset($permissions); $defaultRoute = key($permissions); }

    success(['activeRole' => $role, 'activeDesignation' => $designation,
             'permissions' => $permissions, 'defaultRoute' => $defaultRoute]);
}

if ($method === 'POST' && ($action === 'select_context' || $action === 'switch_context')) {
    $b        = getBody();
    $userId   = (int)($b['userId']   ?? 0);
    $regionId = trim($b['regionId']  ?? '');

    if (!$userId || !$regionId) error("userId and regionId required", 400);

    $chkR = $db->query(
        "SELECT 1 FROM user_regions WHERE user_id = $userId AND region_id = '" . $db->real_escape_string($regionId) . "' LIMIT 1"
    );
    if (!$chkR || $chkR->num_rows === 0) error("Region not in user's allowed list", 403);

    success(['activeRegionId' => $regionId]);
}

error("Method not allowed", 405);
