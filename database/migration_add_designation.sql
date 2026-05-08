-- Migration: add designation column to users & set values per Agent-Login.md RBAC spec
-- Run once on the existing DDP database in phpMyAdmin or via CLI

USE ddp;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS designation VARCHAR(60) DEFAULT '' AFTER role;

UPDATE users SET designation = 'Admin Manager'   WHERE role = 'admin';
UPDATE users SET designation = 'Finance Manager' WHERE role = 'finance';
UPDATE users SET designation = 'HR Manager'      WHERE role = 'hr';
UPDATE users SET designation = 'Management'      WHERE role = 'management';

SELECT id, username, role, designation FROM users;
