-- ============================================================
-- Migration: Add company_id to role_menu_access
-- Makes RBAC permissions company-scoped instead of global
-- ============================================================

-- 1. Drop old unique key
ALTER TABLE role_menu_access
  DROP INDEX uq_rdm;

-- 2. Add company_id column (0 = global/all companies fallback)
ALTER TABLE role_menu_access
  ADD COLUMN company_id INT NOT NULL DEFAULT 0 AFTER designation;

-- 3. New unique key includes company
ALTER TABLE role_menu_access
  ADD UNIQUE KEY uq_rdmc (role, designation, company_id, menu_id),
  ADD KEY idx_rma_company (company_id);
