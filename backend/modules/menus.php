<?php
$db = getDB();

// GET ?module=menus                         → list all menus (admin only)
// GET ?module=menus&action=user_menus       → menus for a role+designation+company
// GET ?module=menus&action=access_matrix    → full access matrix (admin only)
// POST ?module=menus&action=set_access      → upsert permission row
// POST ?module=menus&action=create          → add a new menu item
// PUT  ?module=menus&id=N                   → update a menu item
// DELETE ?module=menus&id=N                 → soft-delete a menu item

if ($method === 'GET') {

    if ($action === 'user_menus') {
        // Returns permissions keyed by route_path for a given role+designation+company
        $role        = $db->real_escape_string($_GET['role']        ?? '');
        $designation = $db->real_escape_string($_GET['designation'] ?? '');
        $companyId   = (int)($_GET['company_id'] ?? 0);

        if (!$role) error("role parameter required", 400);

        $dClause = ($designation === '')
            ? "rma.designation = ''"
            : "(rma.designation = '$designation' OR rma.designation = '')";

        // Company-specific rows take precedence over company_id=0 (global) rows
        $sql = "SELECT m.route_path, m.menu_name, m.icon_name, m.group_label,
                       m.display_order, m.id AS menu_id,
                       rma.can_create, rma.can_read, rma.can_update, rma.can_delete
                FROM role_menu_access rma
                JOIN menus m ON m.id = rma.menu_id
                WHERE rma.role = '$role' AND $dClause
                  AND (rma.company_id = $companyId OR rma.company_id = 0)
                  AND rma.can_read = 1 AND m.active = 1
                ORDER BY m.display_order ASC,
                         (rma.company_id = $companyId) DESC";

        $res  = $db->query($sql);
        $perms = [];
        while ($row = $res->fetch_assoc()) {
            // company-specific row wins — don't overwrite if already set
            if (!isset($perms[$row['route_path']])) {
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
        }
        success($perms);
    }

    if ($action === 'access_matrix') {
        // Returns the full access matrix: menus × roles/designations/companies
        $menus = [];
        $mRes  = $db->query("SELECT * FROM menus WHERE active = 1 ORDER BY display_order ASC");
        while ($row = $mRes->fetch_assoc()) {
            $menus[] = $row;
        }

        $access = [];
        $aRes   = $db->query(
            "SELECT rma.*, m.route_path FROM role_menu_access rma JOIN menus m ON m.id = rma.menu_id"
        );
        while ($row = $aRes->fetch_assoc()) {
            $key            = $row['role'] . '|' . $row['designation'] . '|' . $row['company_id'];
            $access[$key][] = $row;
        }

        success(['menus' => $menus, 'access' => $access]);
    }

    // Default: list all menus
    $res   = $db->query("SELECT * FROM menus ORDER BY display_order ASC");
    $menus = [];
    while ($row = $res->fetch_assoc()) {
        $menus[] = $row;
    }
    success($menus);
}

if ($method === 'POST') {

    if ($action === 'set_access') {
        // Upsert a single permission row scoped to company
        $b           = getBody();
        $role        = strtolower(trim($b['role']        ?? ''));
        $designation = trim($b['designation'] ?? '');
        $companyId   = (int)($b['company_id'] ?? 0);
        $menuId      = (int)($b['menu_id']    ?? 0);
        $canCreate   = (int)(bool)($b['can_create'] ?? false);
        $canRead     = (int)(bool)($b['can_read']   ?? true);
        $canUpdate   = (int)(bool)($b['can_update'] ?? false);
        $canDelete   = (int)(bool)($b['can_delete'] ?? false);

        if (!$role || !$menuId) error("role and menu_id are required", 400);

        $r = $db->real_escape_string($role);
        $d = $db->real_escape_string($designation);

        if ($canRead === 0 && $canCreate === 0 && $canUpdate === 0 && $canDelete === 0) {
            $db->query(
                "DELETE FROM role_menu_access
                 WHERE role='$r' AND designation='$d' AND company_id=$companyId AND menu_id=$menuId"
            );
        } else {
            $db->query("INSERT INTO role_menu_access
                (role, designation, company_id, menu_id, can_create, can_read, can_update, can_delete)
                VALUES ('$r','$d',$companyId,$menuId,$canCreate,$canRead,$canUpdate,$canDelete)
                ON DUPLICATE KEY UPDATE
                  can_create=$canCreate, can_read=$canRead,
                  can_update=$canUpdate, can_delete=$canDelete");
        }

        success(['updated' => 1]);
    }

    if ($action === 'create' || $action === 'list') {
        $b            = getBody();
        $menuName     = $db->real_escape_string(trim($b['menu_name']     ?? ''));
        $routePath    = $db->real_escape_string(trim($b['route_path']    ?? ''));
        $iconName     = $db->real_escape_string(trim($b['icon_name']     ?? 'Circle'));
        $groupLabel   = $db->real_escape_string(trim($b['group_label']   ?? 'Other'));
        $displayOrder = (int)($b['display_order'] ?? 0);

        if (!$menuName || !$routePath) error("menu_name and route_path are required", 400);

        $db->query("INSERT INTO menus (menu_name, route_path, icon_name, group_label, display_order)
            VALUES ('$menuName','$routePath','$iconName','$groupLabel',$displayOrder)");

        success(['id' => $db->insert_id]);
    }

    error("Unknown action", 400);
}

if ($method === 'PUT' && $id) {
    $b            = getBody();
    $menuName     = $db->real_escape_string(trim($b['menu_name']     ?? ''));
    $iconName     = $db->real_escape_string(trim($b['icon_name']     ?? 'Circle'));
    $groupLabel   = $db->real_escape_string(trim($b['group_label']   ?? 'Other'));
    $displayOrder = (int)($b['display_order'] ?? 0);

    $db->query("UPDATE menus SET menu_name='$menuName', icon_name='$iconName',
        group_label='$groupLabel', display_order=$displayOrder WHERE id=$id");

    success(['updated' => $db->affected_rows]);
}

if ($method === 'DELETE' && $id) {
    $db->query("UPDATE menus SET active = 0 WHERE id = $id");
    success(['deleted' => $db->affected_rows]);
}

error("Method not allowed", 405);
