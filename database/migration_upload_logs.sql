-- Migration: Add upload_logs table for tracking data import history
-- Run this if you already have the DDP database and want to add upload tracking.
-- (This table is also included in the full ddp.sql schema.)

USE DDP;

CREATE TABLE IF NOT EXISTS upload_logs (
  id               INT AUTO_INCREMENT PRIMARY KEY,
  module           VARCHAR(50) NOT NULL,
  file_name        VARCHAR(200),
  company          VARCHAR(50),
  period           VARCHAR(50),
  uploaded_by      VARCHAR(100),
  uploaded_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  records_total    INT DEFAULT 0,
  records_inserted INT DEFAULT 0,
  errors_count     INT DEFAULT 0,
  status           VARCHAR(20) DEFAULT 'Success'
);
