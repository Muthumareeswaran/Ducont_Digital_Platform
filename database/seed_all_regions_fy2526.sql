-- ============================================================
-- Full Region & Company Seed Data — FY 2025-26
-- Covers all 11 companies across ME, IND, USA, APAC
-- Months: April 2025 – September 2025 (H1 of FY 2025-26)
--
-- Companies:
--   id=1  FSM-ME      FSM Global (Middle East)       ME
--   id=2  FSM-IND     FSM Global (India)             IND
--   id=3  FSM-US      FSM Global (USA)               USA
--   id=4  FSM-APAC    FSM Global (APAC)              APAC
--   id=5  DCT-CON-ME  Ducont Consulting (ME)         ME
--   id=6  DCT-CON-US  Ducont Consulting (USA)        USA
--   id=7  DCT-CON-IND Ducont Consulting (India)      IND
--   id=8  DCT-SVC-ME  Ducont Services (ME)           ME
--   id=9  DCT-SVC-US  Ducont Services (USA)          USA
--   id=10 DCT-PRD-ME  Ducont Products (ME)           ME
--   id=11 DCT-PRD-IND Ducont Products (India)        IND
--
-- Revenue codes used:
--   id=1 REV-LIC  License Revenue
--   id=2 REV-SVC  Service Revenue
--   id=3 REV-AMC  AMC Revenue
--   id=5 REV-INC  Consulting Income
--
-- Expense codes used:
--   id=6  EXP-MAN  Total Manpower Cost  (Direct/COS)
--   id=10 EXP-FIN  Finance Charges      (Allocated/SGA)
--   id=12 EXP-ADM  Admin Charges        (Allocated/SGA)
--   id=14 EXP-RNT  Rental Expenses      (Allocated/SGA)
--   id=15 EXP-TRV  Travel Expenses      (Direct/SGA)
--
-- Run this AFTER ddp.sql (which seeds INV-2025-001..007 and EXP-001..003)
-- Safe to re-run: all invoice_no and exp_id values are unique
-- ============================================================

USE ddp;

-- ─────────────────────────────────────────────────────────────
-- 0. Standardise existing invoice line descriptions so that
--    all months group consistently in the P&L report
-- ─────────────────────────────────────────────────────────────
UPDATE invoice_lines SET description = 'Annual Maintenance Contract'
  WHERE invoice_id IN (1, 5, 6) AND rev_code_id = 3;

UPDATE invoice_lines SET description = 'Support Services'
  WHERE invoice_id IN (1, 6) AND rev_code_id = 2;

UPDATE invoice_lines SET description = 'ERP Consulting License'
  WHERE invoice_id = 2 AND rev_code_id = 5;

UPDATE invoice_lines SET description = 'Software License'
  WHERE invoice_id = 3 AND rev_code_id = 1;

UPDATE invoice_lines SET description = 'Software Maintenance'
  WHERE invoice_id = 3 AND rev_code_id = 3;

UPDATE invoice_lines SET description = 'Managed Services'
  WHERE invoice_id = 4 AND rev_code_id = 2;

UPDATE invoice_lines SET description = 'Staff Augmentation'
  WHERE invoice_id IN (5, 7) AND rev_code_id IN (2, 3);

-- ─────────────────────────────────────────────────────────────
-- 1. INVOICES
-- ─────────────────────────────────────────────────────────────

INSERT INTO invoices
  (invoice_no, company_id, customer_id, contract_id, lob, invoice_date, due_date, currency, amount, tax_amount, status)
VALUES

-- ══════════════════════════════════════════════════════════════
-- APRIL 2025  (INV-001..005 already exist for companies 1,3,4,5,8)
-- Adding missing companies: 2, 6, 7, 9, 10, 11
-- ══════════════════════════════════════════════════════════════
('INV-2025-008',  2,  4, 4,    'Services',   '2025-04-30', '2025-05-30', 'USD',  3750, 0, 'paid'),
('INV-2025-009',  6,  7, NULL, 'Consulting', '2025-04-30', '2025-05-30', 'USD',  8500, 0, 'paid'),
('INV-2025-010',  7,  5, 8,    'Consulting', '2025-04-30', '2025-05-30', 'USD',  4583, 0, 'paid'),
('INV-2025-011',  9,  7, NULL, 'Services',   '2025-04-30', '2025-05-30', 'USD',  5000, 0, 'paid'),
('INV-2025-012', 10,  3, NULL, 'Products',   '2025-04-30', '2025-05-30', 'USD',  8000, 0, 'paid'),
('INV-2025-013', 11,  5, NULL, 'Products',   '2025-04-30', '2025-05-30', 'USD',  3500, 0, 'paid'),

-- ══════════════════════════════════════════════════════════════
-- MAY 2025  (INV-006..007 exist for companies 1, 2)
-- Adding missing companies: 3, 4, 5, 6, 7, 8, 9, 10, 11
-- ══════════════════════════════════════════════════════════════
('INV-2025-014',  3,  6, 5,    'Products',   '2025-05-31', '2025-06-30', 'USD',  1500, 0, 'paid'),
('INV-2025-015',  4,  8, 6,    'FSM',        '2025-05-31', '2025-06-30', 'USD',  5000, 0, 'paid'),
('INV-2025-016',  5,  2, 2,    'Consulting', '2025-05-31', '2025-06-30', 'USD', 10000, 0, 'paid'),
('INV-2025-017',  6,  7, NULL, 'Consulting', '2025-05-31', '2025-06-30', 'USD',  8500, 0, 'paid'),
('INV-2025-018',  7,  5, 8,    'Consulting', '2025-05-31', '2025-06-30', 'USD',  4583, 0, 'paid'),
('INV-2025-019',  8, 10, 7,    'Services',   '2025-05-31', '2025-06-30', 'USD',  6250, 0, 'paid'),
('INV-2025-020',  9,  7, NULL, 'Services',   '2025-05-31', '2025-06-30', 'USD',  5000, 0, 'paid'),
('INV-2025-021', 10,  3, NULL, 'Products',   '2025-05-31', '2025-06-30', 'USD',  8000, 0, 'paid'),
('INV-2025-022', 11,  5, NULL, 'Products',   '2025-05-31', '2025-06-30', 'USD',  3500, 0, 'paid'),

-- ══════════════════════════════════════════════════════════════
-- JUNE 2025  (all 11 companies)
-- ══════════════════════════════════════════════════════════════
('INV-2025-023',  1,  1, 1,    'FSM',        '2025-06-30', '2025-07-30', 'USD',  9083, 0, 'paid'),
('INV-2025-024',  2,  4, 4,    'Services',   '2025-06-30', '2025-07-30', 'USD',  3750, 0, 'paid'),
('INV-2025-025',  3,  6, 5,    'Products',   '2025-06-30', '2025-07-30', 'USD',  1500, 0, 'paid'),
('INV-2025-026',  4,  8, 6,    'FSM',        '2025-06-30', '2025-07-30', 'USD',  5000, 0, 'paid'),
('INV-2025-027',  5,  2, 2,    'Consulting', '2025-06-30', '2025-07-30', 'USD', 10000, 0, 'paid'),
('INV-2025-028',  6,  7, NULL, 'Consulting', '2025-06-30', '2025-07-30', 'USD',  8500, 0, 'paid'),
('INV-2025-029',  7,  5, 8,    'Consulting', '2025-06-30', '2025-07-30', 'USD',  4583, 0, 'paid'),
('INV-2025-030',  8, 10, 7,    'Services',   '2025-06-30', '2025-07-30', 'USD',  6250, 0, 'paid'),
('INV-2025-031',  9,  7, NULL, 'Services',   '2025-06-30', '2025-07-30', 'USD',  5000, 0, 'paid'),
('INV-2025-032', 10,  3, NULL, 'Products',   '2025-06-30', '2025-07-30', 'USD',  8000, 0, 'paid'),
('INV-2025-033', 11,  5, NULL, 'Products',   '2025-06-30', '2025-07-30', 'USD',  3500, 0, 'paid'),

-- ══════════════════════════════════════════════════════════════
-- JULY 2025  (all 11 companies)
-- ══════════════════════════════════════════════════════════════
('INV-2025-034',  1,  1, 1,    'FSM',        '2025-07-31', '2025-08-31', 'USD',  9083, 0, 'paid'),
('INV-2025-035',  2,  4, 4,    'Services',   '2025-07-31', '2025-08-31', 'USD',  3750, 0, 'paid'),
('INV-2025-036',  3,  6, 5,    'Products',   '2025-07-31', '2025-08-31', 'USD',  1500, 0, 'paid'),
('INV-2025-037',  4,  8, 6,    'FSM',        '2025-07-31', '2025-08-31', 'USD',  5000, 0, 'paid'),
('INV-2025-038',  5,  2, 2,    'Consulting', '2025-07-31', '2025-08-31', 'USD', 10000, 0, 'paid'),
('INV-2025-039',  6,  7, NULL, 'Consulting', '2025-07-31', '2025-08-31', 'USD',  8500, 0, 'paid'),
('INV-2025-040',  7,  5, 8,    'Consulting', '2025-07-31', '2025-08-31', 'USD',  4583, 0, 'paid'),
('INV-2025-041',  8, 10, 7,    'Services',   '2025-07-31', '2025-08-31', 'USD',  6250, 0, 'paid'),
('INV-2025-042',  9,  7, NULL, 'Services',   '2025-07-31', '2025-08-31', 'USD',  5000, 0, 'paid'),
('INV-2025-043', 10,  3, NULL, 'Products',   '2025-07-31', '2025-08-31', 'USD',  8000, 0, 'paid'),
('INV-2025-044', 11,  5, NULL, 'Products',   '2025-07-31', '2025-08-31', 'USD',  3500, 0, 'paid'),

-- ══════════════════════════════════════════════════════════════
-- AUGUST 2025  (all 11 companies)
-- ══════════════════════════════════════════════════════════════
('INV-2025-045',  1,  1, 1,    'FSM',        '2025-08-31', '2025-09-30', 'USD',  9083, 0, 'sent'),
('INV-2025-046',  2,  4, 4,    'Services',   '2025-08-31', '2025-09-30', 'USD',  3750, 0, 'sent'),
('INV-2025-047',  3,  6, 5,    'Products',   '2025-08-31', '2025-09-30', 'USD',  1500, 0, 'sent'),
('INV-2025-048',  4,  8, 6,    'FSM',        '2025-08-31', '2025-09-30', 'USD',  5000, 0, 'sent'),
('INV-2025-049',  5,  2, 2,    'Consulting', '2025-08-31', '2025-09-30', 'USD', 10000, 0, 'sent'),
('INV-2025-050',  6,  7, NULL, 'Consulting', '2025-08-31', '2025-09-30', 'USD',  8500, 0, 'sent'),
('INV-2025-051',  7,  5, 8,    'Consulting', '2025-08-31', '2025-09-30', 'USD',  4583, 0, 'sent'),
('INV-2025-052',  8, 10, 7,    'Services',   '2025-08-31', '2025-09-30', 'USD',  6250, 0, 'sent'),
('INV-2025-053',  9,  7, NULL, 'Services',   '2025-08-31', '2025-09-30', 'USD',  5000, 0, 'sent'),
('INV-2025-054', 10,  3, NULL, 'Products',   '2025-08-31', '2025-09-30', 'USD',  8000, 0, 'sent'),
('INV-2025-055', 11,  5, NULL, 'Products',   '2025-08-31', '2025-09-30', 'USD',  3500, 0, 'sent'),

-- ══════════════════════════════════════════════════════════════
-- SEPTEMBER 2025  (all 11 companies)
-- ══════════════════════════════════════════════════════════════
('INV-2025-056',  1,  1, 1,    'FSM',        '2025-09-30', '2025-10-30', 'USD',  9083, 0, 'draft'),
('INV-2025-057',  2,  4, 4,    'Services',   '2025-09-30', '2025-10-30', 'USD',  3750, 0, 'draft'),
('INV-2025-058',  3,  6, 5,    'Products',   '2025-09-30', '2025-10-30', 'USD',  1500, 0, 'draft'),
('INV-2025-059',  4,  8, 6,    'FSM',        '2025-09-30', '2025-10-30', 'USD',  5000, 0, 'draft'),
('INV-2025-060',  5,  2, 2,    'Consulting', '2025-09-30', '2025-10-30', 'USD', 10000, 0, 'draft'),
('INV-2025-061',  6,  7, NULL, 'Consulting', '2025-09-30', '2025-10-30', 'USD',  8500, 0, 'draft'),
('INV-2025-062',  7,  5, 8,    'Consulting', '2025-09-30', '2025-10-30', 'USD',  4583, 0, 'draft'),
('INV-2025-063',  8, 10, 7,    'Services',   '2025-09-30', '2025-10-30', 'USD',  6250, 0, 'draft'),
('INV-2025-064',  9,  7, NULL, 'Services',   '2025-09-30', '2025-10-30', 'USD',  5000, 0, 'draft'),
('INV-2025-065', 10,  3, NULL, 'Products',   '2025-09-30', '2025-10-30', 'USD',  8000, 0, 'draft'),
('INV-2025-066', 11,  5, NULL, 'Products',   '2025-09-30', '2025-10-30', 'USD',  3500, 0, 'draft');


-- ─────────────────────────────────────────────────────────────
-- 2. INVOICE LINES
--    invoice_id maps directly to invoice INSERT order above:
--      id=8  → INV-2025-008, id=9 → INV-2025-009, …, id=66 → INV-2025-066
--    Description is consistent across months so the P&L groups correctly.
--    rev_code_id: 1=License, 2=Service, 3=AMC, 5=Consulting Income
-- ─────────────────────────────────────────────────────────────

INSERT INTO invoice_lines (invoice_id, rev_code_id, description, quantity, unit_price, amount) VALUES

-- ── APRIL 2025 ───────────────────────────────────────────────
-- inv 8: FSM-IND / Services / $3,750
( 8, 2, 'Staff Augmentation',             1,  3750,  3750),
-- inv 9: DCT-CON-US / Consulting / $8,500
( 9, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
-- inv 10: DCT-CON-IND / Consulting / $4,583
(10, 5, 'IT Consulting Services',         1,  4583,  4583),
-- inv 11: DCT-SVC-US / Services / $5,000
(11, 2, 'IT Support Services',            1,  5000,  5000),
-- inv 12: DCT-PRD-ME / Products / $8,000
(12, 1, 'Platform License',               1,  8000,  8000),
-- inv 13: DCT-PRD-IND / Products / $3,500
(13, 1, 'Software License',               1,  3500,  3500),

-- ── MAY 2025 ─────────────────────────────────────────────────
-- inv 14: FSM-US / Products / $1,500
(14, 3, 'Software Maintenance',           1,  1500,  1500),
-- inv 15: FSM-APAC / FSM / $5,000
(15, 3, 'Annual Maintenance Contract',    1,  5000,  5000),
-- inv 16: DCT-CON-ME / Consulting / $10,000
(16, 5, 'ERP Consulting Services',        1, 10000, 10000),
-- inv 17: DCT-CON-US / Consulting / $8,500
(17, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
-- inv 18: DCT-CON-IND / Consulting / $4,583
(18, 5, 'IT Consulting Services',         1,  4583,  4583),
-- inv 19: DCT-SVC-ME / Services / $6,250
(19, 2, 'Managed Services',               1,  6250,  6250),
-- inv 20: DCT-SVC-US / Services / $5,000
(20, 2, 'IT Support Services',            1,  5000,  5000),
-- inv 21: DCT-PRD-ME / Products / $8,000
(21, 1, 'Platform License',               1,  8000,  8000),
-- inv 22: DCT-PRD-IND / Products / $3,500
(22, 1, 'Software License',               1,  3500,  3500),

-- ── JUNE 2025 ────────────────────────────────────────────────
-- inv 23: FSM-ME / FSM / $9,083  (two lines)
(23, 3, 'Annual Maintenance Contract',    1,  7083,  7083),
(23, 2, 'Support Services',              1,  2000,  2000),
-- inv 24: FSM-IND / Services / $3,750
(24, 2, 'Staff Augmentation',             1,  3750,  3750),
-- inv 25: FSM-US / Products / $1,500
(25, 3, 'Software Maintenance',           1,  1500,  1500),
-- inv 26: FSM-APAC / FSM / $5,000
(26, 3, 'Annual Maintenance Contract',    1,  5000,  5000),
-- inv 27: DCT-CON-ME / Consulting / $10,000
(27, 5, 'ERP Consulting Services',        1, 10000, 10000),
-- inv 28: DCT-CON-US / Consulting / $8,500
(28, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
-- inv 29: DCT-CON-IND / Consulting / $4,583
(29, 5, 'IT Consulting Services',         1,  4583,  4583),
-- inv 30: DCT-SVC-ME / Services / $6,250
(30, 2, 'Managed Services',               1,  6250,  6250),
-- inv 31: DCT-SVC-US / Services / $5,000
(31, 2, 'IT Support Services',            1,  5000,  5000),
-- inv 32: DCT-PRD-ME / Products / $8,000
(32, 1, 'Platform License',               1,  8000,  8000),
-- inv 33: DCT-PRD-IND / Products / $3,500
(33, 1, 'Software License',               1,  3500,  3500),

-- ── JULY 2025 ────────────────────────────────────────────────
(34, 3, 'Annual Maintenance Contract',    1,  7083,  7083),
(34, 2, 'Support Services',              1,  2000,  2000),
(35, 2, 'Staff Augmentation',             1,  3750,  3750),
(36, 3, 'Software Maintenance',           1,  1500,  1500),
(37, 3, 'Annual Maintenance Contract',    1,  5000,  5000),
(38, 5, 'ERP Consulting Services',        1, 10000, 10000),
(39, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
(40, 5, 'IT Consulting Services',         1,  4583,  4583),
(41, 2, 'Managed Services',               1,  6250,  6250),
(42, 2, 'IT Support Services',            1,  5000,  5000),
(43, 1, 'Platform License',               1,  8000,  8000),
(44, 1, 'Software License',               1,  3500,  3500),

-- ── AUGUST 2025 ──────────────────────────────────────────────
(45, 3, 'Annual Maintenance Contract',    1,  7083,  7083),
(45, 2, 'Support Services',              1,  2000,  2000),
(46, 2, 'Staff Augmentation',             1,  3750,  3750),
(47, 3, 'Software Maintenance',           1,  1500,  1500),
(48, 3, 'Annual Maintenance Contract',    1,  5000,  5000),
(49, 5, 'ERP Consulting Services',        1, 10000, 10000),
(50, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
(51, 5, 'IT Consulting Services',         1,  4583,  4583),
(52, 2, 'Managed Services',               1,  6250,  6250),
(53, 2, 'IT Support Services',            1,  5000,  5000),
(54, 1, 'Platform License',               1,  8000,  8000),
(55, 1, 'Software License',               1,  3500,  3500),

-- ── SEPTEMBER 2025 ───────────────────────────────────────────
(56, 3, 'Annual Maintenance Contract',    1,  7083,  7083),
(56, 2, 'Support Services',              1,  2000,  2000),
(57, 2, 'Staff Augmentation',             1,  3750,  3750),
(58, 3, 'Software Maintenance',           1,  1500,  1500),
(59, 3, 'Annual Maintenance Contract',    1,  5000,  5000),
(60, 5, 'ERP Consulting Services',        1, 10000, 10000),
(61, 5, 'Digital Transformation Consulting', 1, 8500, 8500),
(62, 5, 'IT Consulting Services',         1,  4583,  4583),
(63, 2, 'Managed Services',               1,  6250,  6250),
(64, 2, 'IT Support Services',            1,  5000,  5000),
(65, 1, 'Platform License',               1,  8000,  8000),
(66, 1, 'Software License',               1,  3500,  3500);


-- ─────────────────────────────────────────────────────────────
-- 3. EXPENSES
--    One record per expense type per region per month.
--    Company used as the expense owner for each region:
--      ME   → company_id=1  (FSM-ME)
--      IND  → company_id=2  (FSM-IND)
--      USA  → company_id=3  (FSM-US)
--      APAC → company_id=4  (FSM-APAC)
--
--    rev_code_id expense codes:
--      6  EXP-MAN  Total Manpower Cost   (Direct / COS)
--      10 EXP-FIN  Finance Charges       (Allocated / SGA)
--      12 EXP-ADM  Admin Charges         (Allocated / SGA)
--      14 EXP-RNT  Rental Expenses       (Allocated / SGA)
--      15 EXP-TRV  Travel Expenses       (Direct / SGA)
--
--    Monthly expense budgets (USD):
--      ME   : Manpower $8,000 | Rental $3,000 | Finance $1,500
--      IND  : Manpower $3,000 | Admin   $800  | Travel   $500
--      USA  : Manpower $7,000 | Rental $3,000 | Finance $1,200
--      APAC : Manpower $2,500 | Admin   $800  | Travel   $600
--
--    Status: Apr-Jun=Paid | Jul-Aug=Approved | Sep=Pending
-- ─────────────────────────────────────────────────────────────

INSERT INTO expenses
  (exp_id, company_id, rev_code_id, customer_id, amount, exp_date, region, status)
VALUES

-- ══════════════════════════════════════════════════════════════
-- ME REGION  (company_id=1)
-- ══════════════════════════════════════════════════════════════
-- April
('EXP-004', 1,  6, NULL,  8000, '2025-04-30', 'ME', 'Paid'),
('EXP-005', 1, 14, NULL,  3000, '2025-04-30', 'ME', 'Paid'),
('EXP-006', 1, 10, NULL,  1500, '2025-04-30', 'ME', 'Paid'),
-- May
('EXP-007', 1,  6, NULL,  8000, '2025-05-31', 'ME', 'Paid'),
('EXP-008', 1, 14, NULL,  3000, '2025-05-31', 'ME', 'Paid'),
('EXP-009', 1, 10, NULL,  1500, '2025-05-31', 'ME', 'Paid'),
-- June
('EXP-010', 1,  6, NULL,  8000, '2025-06-30', 'ME', 'Paid'),
('EXP-011', 1, 14, NULL,  3000, '2025-06-30', 'ME', 'Paid'),
('EXP-012', 1, 10, NULL,  1500, '2025-06-30', 'ME', 'Paid'),
-- July
('EXP-013', 1,  6, NULL,  8000, '2025-07-31', 'ME', 'Approved'),
('EXP-014', 1, 14, NULL,  3000, '2025-07-31', 'ME', 'Approved'),
('EXP-015', 1, 10, NULL,  1500, '2025-07-31', 'ME', 'Approved'),
-- August
('EXP-016', 1,  6, NULL,  8000, '2025-08-31', 'ME', 'Approved'),
('EXP-017', 1, 14, NULL,  3000, '2025-08-31', 'ME', 'Approved'),
('EXP-018', 1, 10, NULL,  1500, '2025-08-31', 'ME', 'Approved'),
-- September
('EXP-019', 1,  6, NULL,  8000, '2025-09-30', 'ME', 'Pending'),
('EXP-020', 1, 14, NULL,  3000, '2025-09-30', 'ME', 'Pending'),
('EXP-021', 1, 10, NULL,  1500, '2025-09-30', 'ME', 'Pending'),

-- ══════════════════════════════════════════════════════════════
-- IND REGION  (company_id=2)
-- ══════════════════════════════════════════════════════════════
-- April
('EXP-022', 2,  6, NULL,  3000, '2025-04-30', 'IND', 'Paid'),
('EXP-023', 2, 12, NULL,   800, '2025-04-30', 'IND', 'Paid'),
('EXP-024', 2, 15, NULL,   500, '2025-04-30', 'IND', 'Paid'),
-- May
('EXP-025', 2,  6, NULL,  3000, '2025-05-31', 'IND', 'Paid'),
('EXP-026', 2, 12, NULL,   800, '2025-05-31', 'IND', 'Paid'),
('EXP-027', 2, 15, NULL,   500, '2025-05-31', 'IND', 'Paid'),
-- June
('EXP-028', 2,  6, NULL,  3000, '2025-06-30', 'IND', 'Paid'),
('EXP-029', 2, 12, NULL,   800, '2025-06-30', 'IND', 'Paid'),
('EXP-030', 2, 15, NULL,   500, '2025-06-30', 'IND', 'Paid'),
-- July
('EXP-031', 2,  6, NULL,  3000, '2025-07-31', 'IND', 'Approved'),
('EXP-032', 2, 12, NULL,   800, '2025-07-31', 'IND', 'Approved'),
('EXP-033', 2, 15, NULL,   500, '2025-07-31', 'IND', 'Approved'),
-- August
('EXP-034', 2,  6, NULL,  3000, '2025-08-31', 'IND', 'Approved'),
('EXP-035', 2, 12, NULL,   800, '2025-08-31', 'IND', 'Approved'),
('EXP-036', 2, 15, NULL,   500, '2025-08-31', 'IND', 'Approved'),
-- September
('EXP-037', 2,  6, NULL,  3000, '2025-09-30', 'IND', 'Pending'),
('EXP-038', 2, 12, NULL,   800, '2025-09-30', 'IND', 'Pending'),
('EXP-039', 2, 15, NULL,   500, '2025-09-30', 'IND', 'Pending'),

-- ══════════════════════════════════════════════════════════════
-- USA REGION  (company_id=3)
-- ══════════════════════════════════════════════════════════════
-- April
('EXP-040', 3,  6, NULL,  7000, '2025-04-30', 'USA', 'Paid'),
('EXP-041', 3, 14, NULL,  3000, '2025-04-30', 'USA', 'Paid'),
('EXP-042', 3, 10, NULL,  1200, '2025-04-30', 'USA', 'Paid'),
-- May
('EXP-043', 3,  6, NULL,  7000, '2025-05-31', 'USA', 'Paid'),
('EXP-044', 3, 14, NULL,  3000, '2025-05-31', 'USA', 'Paid'),
('EXP-045', 3, 10, NULL,  1200, '2025-05-31', 'USA', 'Paid'),
-- June
('EXP-046', 3,  6, NULL,  7000, '2025-06-30', 'USA', 'Paid'),
('EXP-047', 3, 14, NULL,  3000, '2025-06-30', 'USA', 'Paid'),
('EXP-048', 3, 10, NULL,  1200, '2025-06-30', 'USA', 'Paid'),
-- July
('EXP-049', 3,  6, NULL,  7000, '2025-07-31', 'USA', 'Approved'),
('EXP-050', 3, 14, NULL,  3000, '2025-07-31', 'USA', 'Approved'),
('EXP-051', 3, 10, NULL,  1200, '2025-07-31', 'USA', 'Approved'),
-- August
('EXP-052', 3,  6, NULL,  7000, '2025-08-31', 'USA', 'Approved'),
('EXP-053', 3, 14, NULL,  3000, '2025-08-31', 'USA', 'Approved'),
('EXP-054', 3, 10, NULL,  1200, '2025-08-31', 'USA', 'Approved'),
-- September
('EXP-055', 3,  6, NULL,  7000, '2025-09-30', 'USA', 'Pending'),
('EXP-056', 3, 14, NULL,  3000, '2025-09-30', 'USA', 'Pending'),
('EXP-057', 3, 10, NULL,  1200, '2025-09-30', 'USA', 'Pending'),

-- ══════════════════════════════════════════════════════════════
-- APAC REGION  (company_id=4)
-- ══════════════════════════════════════════════════════════════
-- April
('EXP-058', 4,  6, NULL,  2500, '2025-04-30', 'APAC', 'Paid'),
('EXP-059', 4, 12, NULL,   800, '2025-04-30', 'APAC', 'Paid'),
('EXP-060', 4, 15, NULL,   600, '2025-04-30', 'APAC', 'Paid'),
-- May
('EXP-061', 4,  6, NULL,  2500, '2025-05-31', 'APAC', 'Paid'),
('EXP-062', 4, 12, NULL,   800, '2025-05-31', 'APAC', 'Paid'),
('EXP-063', 4, 15, NULL,   600, '2025-05-31', 'APAC', 'Paid'),
-- June
('EXP-064', 4,  6, NULL,  2500, '2025-06-30', 'APAC', 'Paid'),
('EXP-065', 4, 12, NULL,   800, '2025-06-30', 'APAC', 'Paid'),
('EXP-066', 4, 15, NULL,   600, '2025-06-30', 'APAC', 'Paid'),
-- July
('EXP-067', 4,  6, NULL,  2500, '2025-07-31', 'APAC', 'Approved'),
('EXP-068', 4, 12, NULL,   800, '2025-07-31', 'APAC', 'Approved'),
('EXP-069', 4, 15, NULL,   600, '2025-07-31', 'APAC', 'Approved'),
-- August
('EXP-070', 4,  6, NULL,  2500, '2025-08-31', 'APAC', 'Approved'),
('EXP-071', 4, 12, NULL,   800, '2025-08-31', 'APAC', 'Approved'),
('EXP-072', 4, 15, NULL,   600, '2025-08-31', 'APAC', 'Approved'),
-- September
('EXP-073', 4,  6, NULL,  2500, '2025-09-30', 'APAC', 'Pending'),
('EXP-074', 4, 12, NULL,   800, '2025-09-30', 'APAC', 'Pending'),
('EXP-075', 4, 15, NULL,   600, '2025-09-30', 'APAC', 'Pending');


-- ─────────────────────────────────────────────────────────────
-- Summary of data added
-- ─────────────────────────────────────────────────────────────
SELECT 'Invoices inserted' AS item, COUNT(*) AS total FROM invoices WHERE invoice_no BETWEEN 'INV-2025-008' AND 'INV-2025-066'
UNION ALL
SELECT 'Invoice lines inserted', COUNT(*) FROM invoice_lines WHERE invoice_id BETWEEN 8 AND 66
UNION ALL
SELECT 'Expenses inserted', COUNT(*) FROM expenses WHERE exp_id BETWEEN 'EXP-004' AND 'EXP-075';
