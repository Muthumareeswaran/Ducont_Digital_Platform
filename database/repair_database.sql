-- ============================================================
-- DDP Database Full Repair & Rebuild
-- Fixes: #1932 Table doesn't exist in engine (InnoDB orphan)
-- Usage: phpMyAdmin → select 'ddp' database → Import this file
-- ============================================================

USE ddp;

-- Disable FK checks so orphaned InnoDB tables can be dropped
SET foreign_key_checks = 0;

-- ─── Drop ALL tables (clears orphaned InnoDB references) ─────
DROP TABLE IF EXISTS expenses;
DROP TABLE IF EXISTS resource_allocations;
DROP TABLE IF EXISTS project_costs;
DROP TABLE IF EXISTS manpower_costs;
DROP TABLE IF EXISTS employee_costs;
DROP TABLE IF EXISTS functional_costs;
DROP TABLE IF EXISTS financial_entries;
DROP TABLE IF EXISTS invoice_lines;
DROP TABLE IF EXISTS invoices;
DROP TABLE IF EXISTS sales_contracts;
DROP TABLE IF EXISTS financial_data;
DROP TABLE IF EXISTS projects;
DROP TABLE IF EXISTS employees;
DROP TABLE IF EXISTS customers;
DROP TABLE IF EXISTS revenue_expense_codes;
DROP TABLE IF EXISTS upload_logs;
DROP TABLE IF EXISTS user_companies;
DROP TABLE IF EXISTS user_regions;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS role_menu_access;
DROP TABLE IF EXISTS menus;
DROP TABLE IF EXISTS regions;
DROP TABLE IF EXISTS users;
DROP TABLE IF EXISTS companies;

-- ─── 1. Companies ─────────────────────────────────────────────
CREATE TABLE companies (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  lob VARCHAR(50) DEFAULT NULL,
  country VARCHAR(50),
  region VARCHAR(10),
  transaction_currency VARCHAR(5) DEFAULT 'USD',
  reporting_currency   VARCHAR(5) DEFAULT 'USD',
  active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO companies (code, name, country, region, transaction_currency, reporting_currency) VALUES
('FSM-ME',      'FSM Global (Middle East)',        'UAE',       'ME',   'AED', 'USD'),
('FSM-IND',     'FSM Global (India)',              'India',     'IND',  'INR', 'USD'),
('FSM-US',      'FSM Global (USA)',                'USA',       'USA',  'USD', 'USD'),
('FSM-APAC',    'FSM Global (APAC)',               'Singapore', 'APAC', 'SGD', 'USD'),
('DCT-CON-ME',  'Ducont Consulting (Middle East)', 'UAE',       'ME',   'AED', 'USD'),
('DCT-CON-US',  'Ducont Consulting (USA)',         'USA',       'USA',  'USD', 'USD'),
('DCT-CON-IND', 'Ducont Consulting (India)',       'India',     'IND',  'INR', 'USD'),
('DCT-SVC-ME',  'Ducont Services (Middle East)',   'UAE',       'ME',   'AED', 'USD'),
('DCT-SVC-US',  'Ducont Services (USA)',           'USA',       'USA',  'USD', 'USD'),
('DCT-PRD-ME',  'Ducont Products (Middle East)',   'UAE',       'ME',   'AED', 'USD'),
('DCT-PRD-IND', 'Ducont Products (India)',         'India',     'IND',  'INR', 'USD');

-- ─── 2. Customers ────────────────────────────────────────────
CREATE TABLE customers (
  id       INT AUTO_INCREMENT PRIMARY KEY,
  code     VARCHAR(20) UNIQUE NOT NULL,
  name     VARCHAR(150) NOT NULL,
  industry VARCHAR(80),
  country  VARCHAR(60),
  region   VARCHAR(10),
  active   TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO customers (code, name, industry, country, region) VALUES
('CUST-001', 'Emirates Airlines',       'Aviation',    'UAE',       'ME'),
('CUST-002', 'Accenture Middle East',   'Consulting',  'UAE',       'ME'),
('CUST-003', 'Dubai Municipality',      'Government',  'UAE',       'ME'),
('CUST-004', 'Infosys Ltd',             'IT',          'India',     'IND'),
('CUST-005', 'Wipro Technologies',      'IT',          'India',     'IND'),
('CUST-006', 'Tech Corp USA',           'Technology',  'USA',       'USA'),
('CUST-007', 'Microsoft Corporation',   'Technology',  'USA',       'USA'),
('CUST-008', 'DBS Bank',                'Banking',     'Singapore', 'APAC'),
('CUST-009', 'OCBC Bank',               'Banking',     'Singapore', 'APAC'),
('CUST-010', 'Etisalat (e&)',           'Telecom',     'UAE',       'ME');

-- ─── 3. Employees ─────────────────────────────────────────────
CREATE TABLE employees (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  emp_code        VARCHAR(20) UNIQUE NOT NULL,
  name            VARCHAR(100) NOT NULL,
  email           VARCHAR(120) DEFAULT NULL,
  company_id      INT,
  department      VARCHAR(60),
  designation     VARCHAR(100),
  role            VARCHAR(50)  DEFAULT '',
  cost_per_month  DECIMAL(15,2) DEFAULT 0,
  currency        VARCHAR(5) DEFAULT 'USD',
  join_date       DATE,
  active          TINYINT(1) DEFAULT 1,
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE SET NULL
);

INSERT INTO employees (emp_code, name, company_id, department, designation, cost_per_month, currency, join_date) VALUES
('EMP-001', 'Ravi Kumar',        1,  'Technology', 'Tech Lead',         8000,   'USD', '2020-01-15'),
('EMP-002', 'Malar Selvam',      2,  'Finance',    'Finance Manager',   90000,  'INR', '2019-03-01'),
('EMP-003', 'John Williams',     3,  'Sales',      'Sales Executive',   7000,   'USD', '2021-07-01'),
('EMP-004', 'Priya Nair',        2,  'HR',         'HR Manager',        80000,  'INR', '2018-06-01'),
('EMP-005', 'Ahmed Hassan',      5,  'Management', 'CEO',               15000,  'AED', '2015-01-01'),
('EMP-006', 'Li Wei',            4,  'Technology', 'Consultant',        9000,   'SGD', '2022-04-01'),
('EMP-007', 'Sara Al Mansoori',  8,  'Operations', 'Operations Manager',12000,  'AED', '2020-09-01'),
('EMP-008', 'Deepak Menon',      10, 'Technology', 'Product Manager',   11000,  'AED', '2021-01-01'),
('EMP-009', 'Anita Singh',       2,  'Technology', 'Senior Developer',  75000,  'INR', '2022-06-01'),
('EMP-010', 'Carlos Fernandez',  6,  'Sales',      'Business Director', 9500,   'USD', '2019-11-01');

-- ─── 4. Revenue & Expense Codes ──────────────────────────────
CREATE TABLE revenue_expense_codes (
  id              INT          AUTO_INCREMENT PRIMARY KEY,
  code            VARCHAR(30)  UNIQUE NOT NULL,
  emp_id          INT          DEFAULT NULL,
  com_id          INT          DEFAULT NULL,
  description     VARCHAR(200) NOT NULL,
  type            VARCHAR(10)  NOT NULL,
  category        VARCHAR(60)  DEFAULT '',
  contract_period VARCHAR(100) DEFAULT NULL,
  cost_type       VARCHAR(20)  DEFAULT 'N/A',
  active          TINYINT(1)   DEFAULT 1,
  FOREIGN KEY (emp_id) REFERENCES employees(id)  ON DELETE SET NULL,
  FOREIGN KEY (com_id) REFERENCES companies(id)  ON DELETE SET NULL
);

INSERT INTO revenue_expense_codes (code, description, type, category, cost_type) VALUES
('REV-LIC',  'License Revenue',         'revenue', 'Revenue',      'N/A'),
('REV-SVC',  'Service Revenue',         'revenue', 'Revenue',      'N/A'),
('REV-AMC',  'AMC Revenue',             'revenue', 'Revenue',      'N/A'),
('REV-ASP',  'ASP Revenue',             'revenue', 'Revenue',      'N/A'),
('REV-INC',  'Consulting Income',       'revenue', 'Revenue',      'N/A'),
('EXP-MAN',  'Total Manpower Cost',     'expense', 'Cost of Sales','Direct'),
('EXP-PRJ',  'Total Project Expenses',  'expense', 'Cost of Sales','Direct'),
('EXP-3PY',  'Third Party Expenses',    'expense', 'Cost of Sales','Direct'),
('EXP-COM',  'Communication Expenses',  'expense', 'SG&A',         'Allocated'),
('EXP-FIN',  'Finance Charges',         'expense', 'SG&A',         'Allocated'),
('EXP-MKT',  'Marketing Expenses',      'expense', 'SG&A',         'Direct'),
('EXP-ADM',  'Admin Charges',           'expense', 'SG&A',         'Allocated'),
('EXP-PROF', 'Professional Fees',       'expense', 'SG&A',         'Direct'),
('EXP-RNT',  'Rental Expenses',         'expense', 'SG&A',         'Allocated'),
('EXP-TRV',  'Travel Expenses',         'expense', 'SG&A',         'Direct'),
('EXP-VIS',  'Visa & PRO Charges',      'expense', 'SG&A',         'Allocated'),
('EXP-TAX',  'Taxes',                   'expense', 'SG&A',         'Allocated');

-- ─── 5. Sales Contracts ──────────────────────────────────────
CREATE TABLE sales_contracts (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  contract_no    VARCHAR(30) UNIQUE NOT NULL,
  company_id     INT,
  customer_id    INT,
  description    VARCHAR(250),
  lob            VARCHAR(50),
  contract_value DECIMAL(15,2) DEFAULT 0,
  currency       VARCHAR(5) DEFAULT 'USD',
  start_date     DATE,
  end_date       DATE,
  status         VARCHAR(20) DEFAULT 'active',
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)  ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)  ON DELETE SET NULL
);

INSERT INTO sales_contracts (contract_no, company_id, customer_id, description, lob, contract_value, currency, start_date, end_date, status) VALUES
('CON-2025-001', 1,  1,  'FSM AMC Contract',           'FSM',        85000,  'USD', '2025-04-01', '2026-03-31', 'active'),
('CON-2025-002', 5,  2,  'ERP Consulting License',     'Consulting', 120000, 'USD', '2025-04-01', '2026-03-31', 'active'),
('CON-2025-003', 1,  3,  'Dubai Municipality AMC',     'FSM',        60000,  'USD', '2025-04-01', '2026-03-31', 'active'),
('CON-2025-004', 2,  4,  'Infosys Service Contract',   'Services',   45000,  'USD', '2025-06-01', '2026-05-31', 'active'),
('CON-2025-005', 3,  6,  'Tech Corp License',          'Products',   200000, 'USD', '2025-04-01', '2026-03-31', 'active'),
('CON-2025-006', 4,  8,  'DBS Bank AMC',               'FSM',        60000,  'USD', '2025-07-01', '2026-06-30', 'active'),
('CON-2025-007', 8,  10, 'Etisalat Service Agreement', 'Services',   75000,  'USD', '2025-04-01', '2026-03-31', 'active'),
('CON-2025-008', 7,  5,  'Wipro Consulting',           'Consulting', 55000,  'USD', '2025-05-01', '2026-04-30', 'active'),
('CON-2024-001', 1,  1,  'Emirates AMC (prev year)',   'FSM',        78000,  'USD', '2024-04-01', '2025-03-31', 'expired'),
('CON-2024-002', 3,  6,  'Tech Corp License (prev)',   'Products',   180000, 'USD', '2024-04-01', '2025-03-31', 'expired');

-- ─── 6. Invoices ─────────────────────────────────────────────
CREATE TABLE invoices (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  invoice_no  VARCHAR(30) UNIQUE NOT NULL,
  company_id  INT,
  customer_id INT,
  contract_id INT DEFAULT NULL,
  lob         VARCHAR(50),
  invoice_date DATE,
  due_date     DATE,
  currency     VARCHAR(5) DEFAULT 'USD',
  amount       DECIMAL(15,2) DEFAULT 0,
  tax_amount   DECIMAL(15,2) DEFAULT 0,
  status       VARCHAR(20) DEFAULT 'draft',
  created_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)       ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)       ON DELETE SET NULL,
  FOREIGN KEY (contract_id) REFERENCES sales_contracts(id) ON DELETE SET NULL
);

CREATE TABLE invoice_lines (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  invoice_id  INT NOT NULL,
  rev_code_id INT DEFAULT NULL,
  description VARCHAR(200),
  quantity    DECIMAL(10,2) DEFAULT 1,
  unit_price  DECIMAL(15,2) DEFAULT 0,
  amount      DECIMAL(15,2) DEFAULT 0,
  FOREIGN KEY (invoice_id)  REFERENCES invoices(id)              ON DELETE CASCADE,
  FOREIGN KEY (rev_code_id) REFERENCES revenue_expense_codes(id) ON DELETE SET NULL
);

INSERT INTO invoices (invoice_no, company_id, customer_id, contract_id, lob, invoice_date, due_date, currency, amount, tax_amount, status) VALUES
('INV-2025-001', 1,  1,  1, 'FSM',        '2025-04-30', '2025-05-30', 'USD',  9083, 0, 'paid'),
('INV-2025-002', 5,  2,  2, 'Consulting', '2025-04-30', '2025-05-30', 'USD', 10000, 0, 'sent'),
('INV-2025-003', 3,  6,  5, 'Products',   '2025-04-30', '2025-05-30', 'USD', 18000, 0, 'paid'),
('INV-2025-004', 8,  10, 7, 'Services',   '2025-04-30', '2025-05-30', 'USD',  6250, 0, 'paid'),
('INV-2025-005', 4,  8,  6, 'FSM',        '2025-04-30', '2025-05-30', 'USD',  5000, 0, 'overdue'),
('INV-2025-006', 1,  1,  1, 'FSM',        '2025-05-31', '2025-06-30', 'USD',  9083, 0, 'paid'),
('INV-2025-007', 2,  4,  4, 'Services',   '2025-05-31', '2025-06-30', 'USD',  3750, 0, 'sent');

INSERT INTO invoice_lines (invoice_id, rev_code_id, description, quantity, unit_price, amount) VALUES
(1, 3, 'AMC — Apr 2025',            1, 7083,  7083),
(1, 2, 'Support Services Apr 2025', 1, 2000,  2000),
(2, 5, 'Consulting License',        1, 10000, 10000),
(3, 1, 'Software License x5',       5, 3000,  15000),
(3, 3, 'Annual Maintenance',        1, 3000,  3000),
(4, 2, 'Services Apr 2025',         1, 6250,  6250),
(5, 3, 'AMC Apr 2025',              1, 5000,  5000),
(6, 3, 'AMC — May 2025',            1, 7083,  7083),
(6, 2, 'Support Services May 2025', 1, 2000,  2000),
(7, 2, 'Staff Augmentation May',    1, 3750,  3750);

-- ─── 7. Projects ─────────────────────────────────────────────
CREATE TABLE projects (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  project_code    VARCHAR(20) UNIQUE NOT NULL,
  name            VARCHAR(250) NOT NULL,
  company_id      INT,
  customer_id     INT,
  lob             VARCHAR(50),
  contract_id     INT DEFAULT NULL,
  budget          DECIMAL(15,2) DEFAULT 0,
  currency        VARCHAR(5) DEFAULT 'USD',
  start_date      DATE,
  end_date        DATE,
  duration        VARCHAR(100) DEFAULT NULL,
  status          VARCHAR(20) DEFAULT 'planning',
  project_manager VARCHAR(100),
  created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)        ON DELETE SET NULL,
  FOREIGN KEY (customer_id) REFERENCES customers(id)        ON DELETE SET NULL,
  FOREIGN KEY (contract_id) REFERENCES sales_contracts(id)  ON DELETE SET NULL
);

INSERT INTO projects (project_code, name, company_id, customer_id, lob, contract_id, budget, currency, start_date, end_date, status, project_manager) VALUES
('PRJ-001', 'FSM Implementation — Emirates',       1, 1,  'FSM',        1, 85000,  'USD', '2025-04-01', '2025-09-30', 'active',    'Ravi Kumar'),
('PRJ-002', 'ERP Consulting — Accenture',          5, 2,  'Consulting', 2, 120000, 'USD', '2025-05-01', '2026-04-30', 'active',    'Ahmed Hassan'),
('PRJ-003', 'License Rollout — Infosys',           2, 4,  'Products',   4, 45000,  'USD', '2025-06-01', '2025-12-31', 'planning',  'Priya Nair'),
('PRJ-004', 'Staff Augmentation — Tech Corp',      3, 6,  'Services',   5, 200000, 'USD', '2025-04-01', '2026-03-31', 'active',    'John Williams'),
('PRJ-005', 'Cloud Migration — DBS Bank',          4, 8,  'Consulting', 6, 60000,  'USD', '2024-10-01', '2025-03-31', 'completed', 'Li Wei'),
('PRJ-006', 'Digital Transformation — Etisalat',  8, 10, 'Services',   7, 75000,  'USD', '2025-04-01', '2026-03-31', 'active',    'Sara Al Mansoori'),
('PRJ-007', 'Product Implementation — Wipro',      7, 5,  'Consulting', 8, 55000,  'USD', '2025-07-01', '2026-06-30', 'planning',  'Carlos Fernandez');

-- ─── 8. Resource Allocations ─────────────────────────────────
CREATE TABLE resource_allocations (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  project_id     INT NOT NULL,
  employee_id    INT NOT NULL,
  role           VARCHAR(100),
  allocation_pct DECIMAL(5,2) DEFAULT 100,
  start_date     DATE,
  end_date       DATE,
  billable       TINYINT(1) DEFAULT 1,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (project_id)  REFERENCES projects(id)   ON DELETE CASCADE,
  FOREIGN KEY (employee_id) REFERENCES employees(id)  ON DELETE CASCADE
);

INSERT INTO resource_allocations (project_id, employee_id, role, allocation_pct, start_date, end_date, billable) VALUES
(1, 1,  'Tech Lead',          100, '2025-04-01', '2025-09-30', 1),
(2, 5,  'Project Sponsor',    50,  '2025-05-01', '2026-04-30', 1),
(3, 4,  'Project Manager',    100, '2025-06-01', '2025-12-31', 1),
(4, 3,  'Sales Executive',    100, '2025-04-01', '2026-03-31', 1),
(5, 6,  'Consultant',         100, '2024-10-01', '2025-03-31', 1),
(6, 7,  'Operations Manager', 100, '2025-04-01', '2026-03-31', 1),
(1, 9,  'Developer',          80,  '2025-04-01', '2025-09-30', 1);

-- ─── 9. Financial Data ───────────────────────────────────────
CREATE TABLE financial_data (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  company_id     INT NOT NULL,
  lob            VARCHAR(50),
  fy_year        SMALLINT,
  month          TINYINT,
  revenue        DECIMAL(15,2) DEFAULT 0,
  cost_of_sales  DECIMAL(15,2) DEFAULT 0,
  gross_profit   DECIMAL(15,2) DEFAULT 0,
  sg_and_a       DECIMAL(15,2) DEFAULT 0,
  net_margin     DECIMAL(15,2) DEFAULT 0,
  headcount      SMALLINT DEFAULT 0,
  currency       VARCHAR(5) DEFAULT 'USD',
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id) REFERENCES companies(id) ON DELETE CASCADE
);

INSERT INTO financial_data (company_id, lob, fy_year, month, revenue, cost_of_sales, gross_profit, sg_and_a, net_margin, headcount, currency) VALUES
(1,'FSM',2025,4,15583,9000,6583,2500,4083,12,'USD'),(1,'FSM',2025,5,15583,9200,6383,2500,3883,12,'USD'),
(1,'FSM',2025,6,15583,9100,6483,2500,3983,12,'USD'),(1,'FSM',2025,7,15583,9000,6583,2600,3983,11,'USD'),
(1,'FSM',2025,8,15583,9000,6583,2600,3983,11,'USD'),(1,'FSM',2025,9,15583,9000,6583,2600,3983,11,'USD'),
(1,'FSM',2025,10,15583,8800,6783,2600,4183,10,'USD'),(1,'FSM',2025,11,15583,8800,6783,2600,4183,10,'USD'),
(5,'Consulting',2025,4,10000,6000,4000,2000,2000,8,'USD'),(5,'Consulting',2025,5,10000,6000,4000,2000,2000,8,'USD'),
(5,'Consulting',2025,6,10000,6000,4000,2000,2000,8,'USD'),(5,'Consulting',2025,7,10000,5800,4200,2000,2200,8,'USD'),
(5,'Consulting',2025,8,10000,5800,4200,2000,2200,8,'USD'),(5,'Consulting',2025,9,10000,5800,4200,2000,2200,8,'USD'),
(5,'Consulting',2025,10,12000,7000,5000,2200,2800,9,'USD'),(5,'Consulting',2025,11,12000,7000,5000,2200,2800,9,'USD'),
(2,'FSM',2025,4,5000,3000,2000,1200,800,5,'USD'),(2,'FSM',2025,5,5000,3000,2000,1200,800,5,'USD'),
(2,'FSM',2025,6,5000,3000,2000,1200,800,5,'USD'),(2,'FSM',2025,7,5500,3200,2300,1200,1100,5,'USD'),
(2,'FSM',2025,8,5500,3200,2300,1200,1100,5,'USD'),(2,'FSM',2025,9,5500,3200,2300,1200,1100,6,'USD'),
(2,'FSM',2025,10,6000,3400,2600,1300,1300,6,'USD'),(2,'FSM',2025,11,6000,3400,2600,1300,1300,6,'USD'),
(3,'Products',2025,4,18000,10000,8000,3000,5000,6,'USD'),(3,'Products',2025,5,18000,10000,8000,3000,5000,6,'USD'),
(3,'Products',2025,6,18000,10000,8000,3000,5000,6,'USD'),(3,'Products',2025,7,18000,10000,8000,3000,5000,6,'USD'),
(3,'Products',2025,8,18000,10000,8000,3000,5000,6,'USD'),(3,'Products',2025,9,18000,10000,8000,3000,5000,6,'USD'),
(3,'Products',2025,10,20000,11000,9000,3200,5800,7,'USD'),(3,'Products',2025,11,20000,11000,9000,3200,5800,7,'USD'),
(8,'Services',2025,4,6250,3500,2750,1500,1250,4,'USD'),(8,'Services',2025,5,6250,3500,2750,1500,1250,4,'USD'),
(8,'Services',2025,6,6250,3500,2750,1500,1250,4,'USD'),(8,'Services',2025,7,6250,3500,2750,1500,1250,4,'USD'),
(8,'Services',2025,8,7500,4000,3500,1700,1800,5,'USD'),(8,'Services',2025,9,7500,4000,3500,1700,1800,5,'USD'),
(8,'Services',2025,10,7500,4000,3500,1700,1800,5,'USD'),(8,'Services',2025,11,7500,4000,3500,1700,1800,5,'USD'),
(4,'FSM',2025,4,5000,3200,1800,1200,600,3,'USD'),(4,'FSM',2025,5,5000,3200,1800,1200,600,3,'USD'),
(4,'FSM',2025,6,5000,3200,1800,1200,600,3,'USD'),(4,'FSM',2025,7,5000,3200,1800,1200,600,3,'USD'),
(4,'FSM',2025,8,5000,3200,1800,1200,600,3,'USD'),(4,'FSM',2025,9,5000,3200,1800,1200,600,3,'USD'),
(4,'FSM',2025,10,5000,3000,2000,1200,800,3,'USD'),(4,'FSM',2025,11,5000,3000,2000,1200,800,3,'USD');

-- ─── 10. Upload Logs ─────────────────────────────────────────
CREATE TABLE upload_logs (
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

-- ─── 11. Financial Entries ───────────────────────────────────
CREATE TABLE financial_entries (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  company_id    INT,
  lob           VARCHAR(50),
  entry_type    VARCHAR(20) DEFAULT 'revenue',
  category      VARCHAR(100) DEFAULT '',
  sub_category  VARCHAR(100) DEFAULT '',
  description   VARCHAR(250) DEFAULT '',
  fy_year       SMALLINT NOT NULL,
  month         TINYINT NOT NULL,
  amount        DECIMAL(15,2) DEFAULT 0,
  currency      VARCHAR(5) DEFAULT 'USD',
  upload_log_id INT,
  created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)    REFERENCES companies(id)    ON DELETE SET NULL,
  FOREIGN KEY (upload_log_id) REFERENCES upload_logs(id)  ON DELETE SET NULL
);

CREATE INDEX idx_fe_company_period ON financial_entries (company_id, lob, fy_year, month);
CREATE INDEX idx_fe_type           ON financial_entries (entry_type, category);

-- ─── 12. Users ───────────────────────────────────────────────
CREATE TABLE users (
  id             INT AUTO_INCREMENT PRIMARY KEY,
  username       VARCHAR(60) UNIQUE NOT NULL,
  email          VARCHAR(120) UNIQUE NOT NULL,
  full_name      VARCHAR(100),
  password_hash  VARCHAR(255),
  plain_password VARCHAR(255) DEFAULT NULL,
  role           VARCHAR(30) DEFAULT 'viewer',
  designation    VARCHAR(60) DEFAULT '',
  company_ids    TEXT DEFAULT '',
  region_ids     TEXT DEFAULT '',
  active         TINYINT(1) DEFAULT 1,
  created_at     TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO users (username, email, full_name, password_hash, plain_password, role, designation, company_ids, region_ids) VALUES
('admin',    'admin@ducont.com',       'Admin User',        '$2y$10$placeholder_hash', 'Admin@123',     'admin',      'Admin Manager',     'all',     'all'),
('admin2',   'admin_exec@ducont.com',  'Admin Executive',   '$2y$10$placeholder_hash', 'AdminExec@123', 'admin',      'Admin Executive',   'all',     'all'),
('finance1', 'finance@ducont.com',     'Finance Manager',   '$2y$10$placeholder_hash', 'Finance@123',   'finance',    'Finance Manager',   '1,2,3,4', 'ME,IND,USA,APAC'),
('finance2', 'finance_exec@ducont.com','Finance Executive', '$2y$10$placeholder_hash', 'FinExec@123',   'finance',    'Finance Executive', '1,2,3,4', 'ME,IND,USA,APAC'),
('hr1',      'hr@ducont.com',          'HR Manager',        '$2y$10$placeholder_hash', 'HR@123',        'hr',         'HR Manager',        '1,5,8',   'ME'),
('hr2',      'hr_exec@ducont.com',     'HR Executive',      '$2y$10$placeholder_hash', 'HRExec@123',    'hr',         'HR Executive',      '1,5,8',   'ME'),
('mgmt1',    'mgmt@ducont.com',        'Management',        '$2y$10$placeholder_hash', 'Mgmt@123',      'management', 'Management',        'all',     'all');

-- ─── 13. RBAC: Menus ─────────────────────────────────────────
CREATE TABLE menus (
  id            INT AUTO_INCREMENT PRIMARY KEY,
  menu_name     VARCHAR(100)  NOT NULL,
  route_path    VARCHAR(200)  NOT NULL UNIQUE,
  icon_name     VARCHAR(60)   NOT NULL DEFAULT 'Circle',
  group_label   VARCHAR(60)   NOT NULL DEFAULT 'Other',
  display_order INT           NOT NULL DEFAULT 0,
  active        TINYINT(1)    NOT NULL DEFAULT 1
);

INSERT INTO menus (id, menu_name, route_path, icon_name, group_label, display_order) VALUES
(1,  'Dashboard',           '/dashboard',                         'LayoutDashboard', 'Overview', 10),
(2,  'Company Master',      '/dashboard/masters/company',         'Building2',       'Masters',  20),
(3,  'Customer Master',     '/dashboard/masters/customer',        'UserCircle',      'Masters',  21),
(4,  'Employee Master',     '/dashboard/masters/employee',        'Users',           'Masters',  22),
(5,  'Revenue & Expense',   '/dashboard/masters/revenue-expense', 'BookOpen',        'Masters',  23),
(6,  'Sales Contracts',     '/dashboard/finance/contracts',       'FileSignature',   'Finance',  30),
(7,  'Invoice & Billing',   '/dashboard/finance/invoices',        'Receipt',         'Finance',  31),
(8,  'P&L Report',          '/dashboard/finance/pnl',             'TrendingUp',      'Finance',  32),
(9,  'Project Master',      '/dashboard/projects/master',         'FolderKanban',    'Projects', 40),
(10, 'Resource Allocation', '/dashboard/projects/allocation',     'PieChart',        'Projects', 41),
(11, 'Project Costing',     '/dashboard/projects/costing',        'BarChart3',       'Projects', 42),
(12, 'Users & RBAC',        '/dashboard/settings/users',          'UserCog',         'Settings', 50),
(13, 'Data Upload',         '/dashboard/settings/upload',         'Upload',          'Settings', 51),
(14, 'Menu Master',         '/dashboard/settings/menus',          'Menu',            'Settings', 52),
(15, 'Expense',             '/dashboard/finance/expense',         'Wallet',          'Finance',  33);

-- ─── 14. RBAC: Role-Menu Access ──────────────────────────────
CREATE TABLE role_menu_access (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  role        VARCHAR(30)  NOT NULL,
  designation VARCHAR(60)  NOT NULL DEFAULT '',
  menu_id     INT          NOT NULL,
  can_create  TINYINT(1)   NOT NULL DEFAULT 0,
  can_read    TINYINT(1)   NOT NULL DEFAULT 1,
  can_update  TINYINT(1)   NOT NULL DEFAULT 0,
  can_delete  TINYINT(1)   NOT NULL DEFAULT 0,
  UNIQUE KEY uq_rdm (role, designation, menu_id),
  KEY idx_rma_role (role, designation)
);

INSERT INTO role_menu_access (role, designation, menu_id, can_create, can_read, can_update, can_delete) VALUES
('admin','Admin Manager',  1,  0,1,0,0),('admin','Admin Manager',  2,  1,1,1,1),
('admin','Admin Manager',  3,  1,1,1,1),('admin','Admin Manager',  4,  1,1,1,1),
('admin','Admin Manager',  9,  1,1,1,1),('admin','Admin Manager', 12,  1,1,1,1),
('admin','Admin Manager', 13,  1,1,1,1),('admin','Admin Manager', 14,  1,1,1,1),
('admin','Admin Executive',  2,  1,1,0,0),('admin','Admin Executive',  3,  1,1,0,0),
('admin','Admin Executive',  4,  1,1,0,0),('admin','Admin Executive',  9,  1,1,0,0),
('admin','Admin Executive', 12,  1,1,0,0),('admin','Admin Executive', 13,  1,1,0,0),
('admin','Admin Executive', 14,  1,1,0,0),
('finance','Finance Manager',  1,  0,1,0,0),('finance','Finance Manager',  5,  1,1,1,1),
('finance','Finance Manager',  6,  1,1,1,1),('finance','Finance Manager',  7,  1,1,1,1),
('finance','Finance Manager',  8,  0,1,0,0),('finance','Finance Manager', 15,  1,1,1,1),
('finance','Finance Executive',  5,  1,1,0,0),('finance','Finance Executive',  6,  1,1,0,0),
('finance','Finance Executive',  7,  1,1,0,0),('finance','Finance Executive',  8,  0,1,0,0),
('finance','Finance Executive', 15,  1,1,0,0),
('hr','HR Manager',  1,  0,1,0,0),('hr','HR Manager',  4,  1,1,1,1),
('hr','HR Manager', 12,  1,1,1,1),('hr','HR Manager', 13,  1,1,1,1),
('hr','HR Executive',  4,  1,1,0,0),('hr','HR Executive', 12,  1,1,0,0),
('hr','HR Executive', 13,  1,1,0,0),
('management','',  1,  0,1,0,0),('management','', 12,  0,1,0,0),
('management','', 13,  0,1,0,0);

-- ─── 15. RBAC: User Roles ────────────────────────────────────
CREATE TABLE user_roles (
  id          INT AUTO_INCREMENT PRIMARY KEY,
  user_id     INT         NOT NULL,
  role        VARCHAR(30) NOT NULL,
  designation VARCHAR(60) NOT NULL DEFAULT '',
  is_primary  TINYINT(1)  NOT NULL DEFAULT 0,
  UNIQUE KEY uq_ur (user_id, role, designation),
  KEY idx_ur_user (user_id)
);

-- ─── 16. Regions ─────────────────────────────────────────────
CREATE TABLE regions (
  id     VARCHAR(20)  PRIMARY KEY,
  name   VARCHAR(100) NOT NULL,
  active TINYINT(1)   NOT NULL DEFAULT 1
);

INSERT INTO regions (id, name) VALUES
('ME',   'Middle East'),
('IND',  'India'),
('USA',  'United States'),
('APAC', 'Asia Pacific');

-- ─── 17. User ↔ Company & Region ─────────────────────────────
CREATE TABLE user_companies (
  user_id    INT NOT NULL,
  company_id INT NOT NULL,
  PRIMARY KEY (user_id, company_id),
  KEY idx_uc_user    (user_id),
  KEY idx_uc_company (company_id)
);

CREATE TABLE user_regions (
  user_id   INT         NOT NULL,
  region_id VARCHAR(20) NOT NULL,
  PRIMARY KEY (user_id, region_id),
  KEY idx_ur_user (user_id)
);

-- ─── 18. Expenses ────────────────────────────────────────────
CREATE TABLE expenses (
  id          INT           AUTO_INCREMENT PRIMARY KEY,
  exp_id      VARCHAR(20)   UNIQUE NOT NULL,
  company_id  INT           NOT NULL,
  rev_code_id INT           NOT NULL,
  customer_id INT           DEFAULT NULL,
  amount      DECIMAL(15,2) NOT NULL DEFAULT 0,
  exp_date    DATE          NOT NULL,
  region      VARCHAR(100)  DEFAULT NULL,
  status      VARCHAR(30)   DEFAULT 'Pending',
  created_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (company_id)  REFERENCES companies(id)             ON DELETE RESTRICT,
  FOREIGN KEY (rev_code_id) REFERENCES revenue_expense_codes(id) ON DELETE RESTRICT,
  FOREIGN KEY (customer_id) REFERENCES customers(id)             ON DELETE SET NULL,
  KEY idx_exp_company (company_id),
  KEY idx_exp_code    (rev_code_id),
  KEY idx_exp_date    (exp_date)
);

-- Re-enable FK checks
SET foreign_key_checks = 1;

SELECT 'Database repair complete. All tables recreated successfully.' AS status;
