-- ============================================================
-- Expense Module Migration  (RBAC.md §2.3)
-- Run AFTER migration_rbac.sql + migration_req2.sql
-- Safe to re-run: uses IF NOT EXISTS / INSERT IGNORE
-- ============================================================

USE ddp;

-- ─── 1. revenue_expense_codes — add contract_period ──────────
-- RBAC.md §2.2: optional contract duration for the product

ALTER TABLE revenue_expense_codes
  ADD COLUMN IF NOT EXISTS contract_period VARCHAR(100) DEFAULT NULL
  AFTER category;

-- ─── 2. users — add plain_password (demo/dev only) ───────────
-- Needed to satisfy existing seed INSERT in ddp.sql

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS plain_password VARCHAR(255) DEFAULT NULL
  AFTER password_hash;

-- ─── 3. Expense menu item ────────────────────────────────────
-- RBAC.md §1: Finance roles see "Expense" as a distinct screen

INSERT IGNORE INTO menus (id, menu_name, route_path, icon_name, group_label, display_order)
VALUES (15, 'Expense', '/dashboard/finance/expense', 'Wallet', 'Finance', 33);

-- ─── 4. Finance role access to Expense screen ────────────────
-- Finance Manager  → full CRUD
-- Finance Executive → Create + Read only

INSERT IGNORE INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
('finance', 'Finance Manager',   15, 1, 1, 1, 1),
('finance', 'Finance Executive', 15, 1, 1, 0, 0);

-- ─── 5. Drop legacy cost tables replaced by unified expenses ─
-- These were created before RBAC.md §2.3 defined the schema.

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS functional_costs;
DROP TABLE IF EXISTS employee_costs;
DROP TABLE IF EXISTS manpower_costs;
DROP TABLE IF EXISTS project_costs;
SET FOREIGN_KEY_CHECKS = 1;

-- ─── 6. Expenses table (RBAC.md §2.3) ───────────────────────
-- Single table capturing company, customer, expense code,
-- amount, date, region, and approval status.

CREATE TABLE IF NOT EXISTS expenses (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  exp_id      VARCHAR(20)   UNIQUE NOT NULL            COMMENT 'EXP-001 format',
  company_id  INT           NOT NULL,
  rev_code_id INT           NOT NULL                   COMMENT 'FK to revenue_expense_codes',
  customer_id INT           DEFAULT NULL,
  amount      DECIMAL(15,2) NOT NULL DEFAULT 0,
  exp_date    DATE          NOT NULL,
  region      VARCHAR(100)  DEFAULT NULL,
  status      VARCHAR(30)   DEFAULT 'Pending'          COMMENT 'Approved | Paid | Pending',
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)              ON DELETE RESTRICT,
  FOREIGN KEY (rev_code_id) REFERENCES revenue_expense_codes(id)  ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers(id)              ON DELETE SET NULL,
  KEY idx_exp_company  (company_id),
  KEY idx_exp_code     (rev_code_id),
  KEY idx_exp_date     (exp_date)
);

SELECT 'Expense module migration applied successfully.' AS status;
