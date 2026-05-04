-- Migration: Add financial_entries table for granular line-item financial data
-- This stores the row-level detail from horizontal monthly Excel uploads
-- (Revenue registers, Cost reports, Manpower costs, Cloud costing, etc.)
-- Run if you already have the DDP database.

USE DDP;

CREATE TABLE IF NOT EXISTS financial_entries (
  id           INT AUTO_INCREMENT PRIMARY KEY,
  company_id   INT,
  lob          VARCHAR(50),
  entry_type   VARCHAR(20) DEFAULT 'revenue',   -- revenue | expense
  category     VARCHAR(100) DEFAULT '',          -- Revenue | Cost of Sales | SG&A
  sub_category VARCHAR(100) DEFAULT '',          -- Onsite/Offshore | specific expense type
  description  VARCHAR(250) DEFAULT '',          -- Client name | employee | account
  fy_year      SMALLINT NOT NULL,
  month        TINYINT NOT NULL,                 -- 1-12
  amount       DECIMAL(15,2) DEFAULT 0,
  currency     VARCHAR(5) DEFAULT 'USD',
  upload_log_id INT,
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)    REFERENCES companies(id)    ON DELETE SET NULL,
  FOREIGN KEY (upload_log_id) REFERENCES upload_logs(id) ON DELETE SET NULL
);

-- Index for fast aggregation queries
CREATE INDEX IF NOT EXISTS idx_fe_company_period ON financial_entries (company_id, lob, fy_year, month);
CREATE INDEX IF NOT EXISTS idx_fe_type ON financial_entries (entry_type, category);
