-- ============================================================
-- Requirement 2 Migration — Multi-Company & Multi-Region
-- Run AFTER migration_rbac.sql (Requirement 1)
-- ============================================================

-- ─── 1. Regions lookup table ─────────────────────────────────
CREATE TABLE IF NOT EXISTS regions (
  id          VARCHAR(20)  PRIMARY KEY,   -- 'ME', 'IND', 'USA', 'APAC'
  name        VARCHAR(100) NOT NULL,
  active      TINYINT(1)   NOT NULL DEFAULT 1
);

INSERT IGNORE INTO regions (id, name) VALUES
  ('ME',   'Middle East'),
  ('IND',  'India'),
  ('USA',  'United States'),
  ('APAC', 'Asia Pacific');

-- ─── 2. User ↔ Company junction ──────────────────────────────
-- Replaces the comma-separated users.company_ids column (non-destructively)
CREATE TABLE IF NOT EXISTS user_companies (
  user_id    INT         NOT NULL,
  company_id INT         NOT NULL,
  PRIMARY KEY (user_id, company_id),
  KEY idx_uc_user (user_id),
  KEY idx_uc_company (company_id)
);

-- ─── 3. User ↔ Region junction ───────────────────────────────
-- Replaces the comma-separated users.region_ids column (non-destructively)
CREATE TABLE IF NOT EXISTS user_regions (
  user_id   INT         NOT NULL,
  region_id VARCHAR(20) NOT NULL,
  PRIMARY KEY (user_id, region_id),
  KEY idx_ur_user (user_id)
);

-- ─── 4. Seed user_companies from existing comma-separated data ───
-- NOTE: The PHP auto-provision in auth.php handles this at login time
-- for users with "all" or specific IDs. The SQL below handles the
-- specific-IDs cases (users who have explicit comma lists).
-- "all" users are handled in PHP (cannot enumerate in SQL easily).

-- finance@ducont.com (id varies) → companies 1,2,3,4
-- hr@ducont.com / hr_exec@ducont.com → companies 1,5,8
-- These are seeded at login time by auth.php auto-provision logic.
