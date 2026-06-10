-- Req 10: Management P&L menu entry
-- Safe to run multiple times (INSERT IGNORE)

INSERT IGNORE INTO menus (menu_name, route_path, icon_name, group_label, display_order)
VALUES ('P&L Report', '/dashboard/management/pnl', 'TrendingUp', 'Finance', 35);

INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete)
SELECT 'management', '', id, 0, 1, 0, 0
FROM menus
WHERE route_path = '/dashboard/management/pnl';
