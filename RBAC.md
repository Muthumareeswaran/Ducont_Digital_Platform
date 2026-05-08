# Application Specification

## Overview

This document defines the role-based access control, module structure, data schemas, and UI layout for the internal management platform.

---

## 1. Role-Based Access Control

### Admin

| Role            | Accessible Screens |
|-----------------|--------------------|
| Admin Manager   | Dashboard, Customer Master, Company Master, Project Master, Menu Master, Employee Master |
| Admin Executive | Customer Master, Company Master, Project Master, Menu Master, Employee Master |

### Finance

| Role              | Accessible Screens |
|-------------------|--------------------|
| Finance Manager   | Dashboard, Revenue & Expense Master, Expense, Invoice & Billing, P&L |
| Finance Executive | Revenue & Expense Master, Expense, Invoice & Billing, P&L |

### HR

| Role         | Accessible Screens |
|--------------|--------------------|
| HR Manager   | Dashboard, Employee Master |
| HR Executive | Employee Master |

### Management

| Role       | Accessible Screens |
|------------|--------------------|
| Management | Dashboard (aggregates Finance, Admin, and HR data) |

---

## 2. Finance Module

### 2.1 Finance Dashboard

**KPIs:**
- YTD Revenue
- Net Margin
- Highest Expense
- Highest Revenue

**Widgets:**
- **Profit Visualization:** Company-based Profit & Loss chart
- **Business Summary:** Tabular data by revenue item with region filter
- **Revenue Trend:** Monthly revenue trend by Line of Service (LOS)

---

### 2.2 Revenue & Expense Master

**KPIs:**
- Revenue Codes
- Expense Codes
- Total Codes
- Active Codes

**Purpose:** Define and manage revenue/expense codes for products.

**Schema:**

| Field           | Description |
|-----------------|-------------|
| id              | Primary key (auto-generated) |
| code            | Unique identifier (format: `Rev-001` / `Exp-001`) |
| emp_id          | *(Optional)* Reference from Employee Master |
| description     | Description of the revenue/expense item |
| type            | `Revenue` or `Expense` |
| category        | Revenue: `Service`, `Product`, `Consulting`, `FSM`; Expense: `Functional Cost`, `Manpower Cost`, `Project Cost` |
| contract_period | *(Optional)* Contract duration for the product |
| cost_type       | Type of cost associated with the code |
| status          | Current status of the record |

---

### 2.3 Expense

> Expenses are linked to a revenue/expense code from the Revenue & Expense Master. Each expense record captures company, customer, amount, date, and region details.

**Schema:**

| Field      | Description |
|------------|-------------|
| id         | Primary key (auto-generated) |
| exp_id     | Auto-generated Expense ID (e.g., `EXP-001`) |
| company_id | Reference from Company Master |
| code       | Revenue/Expense code (lookup from Revenue & Expense Master) |
| customer_id| Reference from Customer Master |
| amount     | Expense amount |
| exp_date   | Date of the expense |
| region     | Region associated with the expense |
| status     | *(Optional)* e.g., Approved, Paid |

---

### 2.4 Profit & Loss Report

- **Categories:** Region-based companies
- **Layout:** Table format
  - Rows: Expenses broken down by category; Revenue broken down by invoice type
  - Columns: Monthly breakdown + Overall P&L
  - Calculated fields: Profit, Profit Margin
