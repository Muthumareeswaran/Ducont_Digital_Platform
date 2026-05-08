-- ============================================================
-- RBAC Enhancement Migration
-- Tables: menus, role_menu_access, user_roles
-- ============================================================

-- ─── 1. Menus ────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS menus (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  menu_name     VARCHAR(100)  NOT NULL,
  route_path    VARCHAR(200)  NOT NULL UNIQUE,
  icon_name     VARCHAR(60)   NOT NULL DEFAULT 'Circle',
  group_label   VARCHAR(60)   NOT NULL DEFAULT 'Other',
  display_order INT           NOT NULL DEFAULT 0,
  active        TINYINT(1)    NOT NULL DEFAULT 1
);

-- ─── 2. Role-Menu Access ─────────────────────────────────────
-- role:        'admin' | 'finance' | 'hr' | 'management'
-- designation: 'Admin Manager' | 'Admin Executive' | 'Finance Manager' |
--              'Finance Executive' | 'HR Manager' | 'HR Executive' | ''
-- Empty designation string = role applies to all designations (used by Management)
CREATE TABLE IF NOT EXISTS role_menu_access (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  role          VARCHAR(30)   NOT NULL,
  designation   VARCHAR(60)   NOT NULL DEFAULT '',
  menu_id       INT           NOT NULL,
  can_create    TINYINT(1)    NOT NULL DEFAULT 0,
  can_read      TINYINT(1)    NOT NULL DEFAULT 1,
  can_update    TINYINT(1)    NOT NULL DEFAULT 0,
  can_delete    TINYINT(1)    NOT NULL DEFAULT 0,
  UNIQUE KEY uq_rdm (role, designation, menu_id),
  KEY idx_rma_role (role, designation)
);

-- ─── 3. User Roles ───────────────────────────────────────────
-- Supports users holding multiple roles (multi-role switcher)
CREATE TABLE IF NOT EXISTS user_roles (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT         NOT NULL,
  role        VARCHAR(30) NOT NULL,
  designation VARCHAR(60) NOT NULL DEFAULT '',
  is_primary  TINYINT(1)  NOT NULL DEFAULT 0,
  UNIQUE KEY uq_ur (user_id, role, designation),
  KEY idx_ur_user (user_id)
);

-- ─── 4. Seed: Menus ──────────────────────────────────────────
INSERT IGNORE INTO menus (id, menu_name, route_path, icon_name, group_label, display_order) VALUES
  (1,  'Dashboard',          '/dashboard',                        'LayoutDashboard', 'Overview', 10),
  (2,  'Company Master',     '/dashboard/masters/company',        'Building2',       'Masters',  20),
  (3,  'Customer Master',    '/dashboard/masters/customer',       'UserCircle',      'Masters',  21),
  (4,  'Employee Master',    '/dashboard/masters/employee',       'Users',           'Masters',  22),
  (5,  'Revenue & Expense',  '/dashboard/masters/revenue-expense','BookOpen',        'Masters',  23),
  (6,  'Sales Contracts',    '/dashboard/finance/contracts',      'FileSignature',   'Finance',  30),
  (7,  'Invoice & Billing',  '/dashboard/finance/invoices',       'Receipt',         'Finance',  31),
  (8,  'P&L Report',         '/dashboard/finance/pnl',            'TrendingUp',      'Finance',  32),
  (9,  'Project Master',     '/dashboard/projects/master',        'FolderKanban',    'Projects', 40),
  (10, 'Resource Allocation','/dashboard/projects/allocation',    'PieChart',        'Projects', 41),
  (11, 'Project Costing',    '/dashboard/projects/costing',       'BarChart3',       'Projects', 42),
  (12, 'Users & RBAC',       '/dashboard/settings/users',         'UserCog',         'Settings', 50),
  (13, 'Data Upload',        '/dashboard/settings/upload',        'Upload',          'Settings', 51),
  (14, 'Menu Master',        '/dashboard/settings/menus',         'Menu',            'Settings', 52),
  -- RBAC.md §1: Finance module — Expense is a distinct screen from Revenue & Expense Master
  (15, 'Expense',            '/dashboard/finance/expense',        'Wallet',          'Finance',  33);

-- ─── 5. Seed: Role-Menu Access (per RBAC_Requirements.md) ───
-- Columns: role, designation, menu_id, can_create, can_read, can_update, can_delete

INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES

-- ── Admin Manager — 6 screens, full CRUD ────────────────────
-- Screens: Dashboard, Company Master, Customer Master, Employee Master, Project Master, Menu Master
('admin','Admin Manager',  1,  0,1,0,0),  -- Dashboard        R only
('admin','Admin Manager',  2,  1,1,1,1),  -- Company Master   CRUD
('admin','Admin Manager',  3,  1,1,1,1),  -- Customer Master  CRUD
('admin','Admin Manager',  4,  1,1,1,1),  -- Employee Master  CRUD
('admin','Admin Manager',  9,  1,1,1,1),  -- Project Master   CRUD
('admin','Admin Manager', 14,  1,1,1,1),  -- Menu Master      CRUD

-- ── Admin Executive — 6 screens, CR only, no Dashboard ──────
-- Screens: Company Master, Customer Master, Employee Master, Project Master, Data Upload, Menu Master
('admin','Admin Executive',  2,  1,1,0,0),  -- Company Master   CR
('admin','Admin Executive',  3,  1,1,0,0),  -- Customer Master  CR
('admin','Admin Executive',  4,  1,1,0,0),  -- Employee Master  CR
('admin','Admin Executive',  9,  1,1,0,0),  -- Project Master   CR
('admin','Admin Executive', 13,  1,1,0,0),  -- Data Upload      CR
('admin','Admin Executive', 14,  1,1,0,0),  -- Menu Master      CR

-- ── Finance Manager — 5 screens, full CRUD ──────────────────
-- Screens: Dashboard, Revenue & Expense, Sales Contracts, Invoice & Billing, P&L Report
('finance','Finance Manager',  1,  0,1,0,0),  -- Dashboard              R only
('finance','Finance Manager',  5,  1,1,1,1),  -- Revenue & Expense      CRUD
('finance','Finance Manager',  6,  1,1,1,1),  -- Sales Contracts        CRUD
('finance','Finance Manager',  7,  1,1,1,1),  -- Invoice & Billing      CRUD
('finance','Finance Manager',  8,  0,1,0,0),  -- P&L Report             R only (derived)

-- ── Finance Executive — 4 screens, CR only, no Dashboard ────
-- Screens: Revenue & Expense, Sales Contracts, Invoice & Billing, P&L Report
('finance','Finance Executive',  5,  1,1,0,0),  -- Revenue & Expense    CR
('finance','Finance Executive',  6,  1,1,0,0),  -- Sales Contracts      CR
('finance','Finance Executive',  7,  1,1,0,0),  -- Invoice & Billing    CR
('finance','Finance Executive',  8,  0,1,0,0),  -- P&L Report           R only

-- ── HR Manager — 3 screens, full CRUD ───────────────────────
-- Screens: Dashboard, Employee Master, Data Upload
('hr','HR Manager',  1,  0,1,0,0),  -- Dashboard       R only
('hr','HR Manager',  4,  1,1,1,1),  -- Employee Master CRUD
('hr','HR Manager', 13,  1,1,1,1),  -- Data Upload     CRUD

-- ── HR Executive — 2 screens, CR only, no Dashboard ─────────
-- Screens: Employee Master, Data Upload
('hr','HR Executive',  4,  1,1,0,0),  -- Employee Master CR
('hr','HR Executive', 13,  1,1,0,0),  -- Data Upload     CR

-- ── Finance Manager — Expense screen (RBAC.md §2.3) ─────────
('finance','Finance Manager',   15, 1,1,1,1),  -- Expense  CRUD

-- ── Finance Executive — Expense screen (RBAC.md §2.3) ───────
('finance','Finance Executive', 15, 1,1,0,0),  -- Expense  CR

-- ── Management — 2 screens, R only ──────────────────────────
-- Screens: Dashboard, Data Upload
('management','',  1,  0,1,0,0),   -- Dashboard   R only
('management','', 13,  0,1,0,0);   -- Data Upload R only
