-- ============================================================
-- RBAC Permissions Reset (v2 — includes Users & RBAC + Data Upload for all roles)
-- Run once in phpMyAdmin to apply.
-- ============================================================

TRUNCATE TABLE role_menu_access;

-- Menu IDs reference:
--  1  Dashboard          9  Project Master
--  2  Company Master    10  Resource Allocation (unassigned)
--  3  Customer Master   11  Project Costing     (unassigned)
--  4  Employee Master   12  Users & RBAC
--  5  Revenue & Expense 13  Data Upload
--  6  Sales Contracts   14  Menu Master
--  7  Invoice & Billing
--  8  P&L Report

INSERT INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES

-- ── Admin Manager — 8 screens, full CRUD ────────────────────
('admin','Admin Manager',  1,  0,1,0,0),   -- Dashboard        R only
('admin','Admin Manager',  2,  1,1,1,1),   -- Company Master   CRUD
('admin','Admin Manager',  3,  1,1,1,1),   -- Customer Master  CRUD
('admin','Admin Manager',  4,  1,1,1,1),   -- Employee Master  CRUD
('admin','Admin Manager',  9,  1,1,1,1),   -- Project Master   CRUD
('admin','Admin Manager', 12,  1,1,1,1),   -- Users & RBAC     CRUD
('admin','Admin Manager', 13,  1,1,1,1),   -- Data Upload      CRUD
('admin','Admin Manager', 14,  1,1,1,1),   -- Menu Master      CRUD

-- ── Admin Executive — 7 screens, CR only, no Dashboard ──────
('admin','Admin Executive',  2,  1,1,0,0), -- Company Master   CR
('admin','Admin Executive',  3,  1,1,0,0), -- Customer Master  CR
('admin','Admin Executive',  4,  1,1,0,0), -- Employee Master  CR
('admin','Admin Executive',  9,  1,1,0,0), -- Project Master   CR
('admin','Admin Executive', 12,  1,1,0,0), -- Users & RBAC     CR
('admin','Admin Executive', 13,  1,1,0,0), -- Data Upload      CR
('admin','Admin Executive', 14,  1,1,0,0), -- Menu Master      CR

-- ── Finance Manager — 7 screens, full CRUD ──────────────────
('finance','Finance Manager',  1,  0,1,0,0), -- Dashboard       R only
('finance','Finance Manager',  5,  1,1,1,1), -- Revenue&Expense CRUD
('finance','Finance Manager',  6,  1,1,1,1), -- Sales Contracts CRUD
('finance','Finance Manager',  7,  1,1,1,1), -- Invoice&Billing CRUD
('finance','Finance Manager',  8,  0,1,0,0), -- P&L Report      R only
('finance','Finance Manager', 12,  1,1,1,1), -- Users & RBAC    CRUD
('finance','Finance Manager', 13,  1,1,1,1), -- Data Upload     CRUD

-- ── Finance Executive — 6 screens, CR only, no Dashboard ────
('finance','Finance Executive',  5,  1,1,0,0), -- Revenue&Expense CR
('finance','Finance Executive',  6,  1,1,0,0), -- Sales Contracts CR
('finance','Finance Executive',  7,  1,1,0,0), -- Invoice&Billing CR
('finance','Finance Executive',  8,  0,1,0,0), -- P&L Report      R only
('finance','Finance Executive', 12,  1,1,0,0), -- Users & RBAC    CR
('finance','Finance Executive', 13,  1,1,0,0), -- Data Upload     CR

-- ── HR Manager — 4 screens, full CRUD ───────────────────────
('hr','HR Manager',  1,  0,1,0,0), -- Dashboard        R only
('hr','HR Manager',  4,  1,1,1,1), -- Employee Master  CRUD
('hr','HR Manager', 12,  1,1,1,1), -- Users & RBAC     CRUD
('hr','HR Manager', 13,  1,1,1,1), -- Data Upload      CRUD

-- ── HR Executive — 3 screens, CR only, no Dashboard ─────────
('hr','HR Executive',  4,  1,1,0,0), -- Employee Master CR
('hr','HR Executive', 12,  1,1,0,0), -- Users & RBAC    CR
('hr','HR Executive', 13,  1,1,0,0), -- Data Upload     CR

-- ── Management — 3 screens, R only ──────────────────────────
('management','',  1,  0,1,0,0),    -- Dashboard        R only
('management','', 12,  0,1,0,0),    -- Users & RBAC     R only
('management','', 13,  0,1,0,0);    -- Data Upload      R only
