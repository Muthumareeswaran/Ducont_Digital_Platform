const BASE = '/api';

// ─── Work-context headers ─────────────────────────────────────────────────────
function _headersFromStorage(): Record<string, string> {
  try {
    const raw = localStorage.getItem('ddp_session');
    if (!raw) return {};
    const { activeRegionId } = JSON.parse(raw);
    if (activeRegionId) return { 'X-Region': activeRegionId };
  } catch { /* noop */ }
  return {};
}

let _contextHeaders: Record<string, string> = _headersFromStorage();

/** Called by AppContext whenever the active region changes. */
export function setApiContext(regionId: string) {
  _contextHeaders = regionId ? { 'X-Region': regionId } : {};
}

// ─── RBAC ─────────────────────────────────────────────────────
export interface RoutePermission {
  menu_id: number;
  menu_name: string;
  icon_name: string;
  group_label: string;
  display_order: number;
  can_create: boolean;
  can_read: boolean;
  can_update: boolean;
  can_delete: boolean;
}

export interface RoleEntry {
  role: string;
  designation: string;
  is_primary: boolean;
}

// ─── Req 2: Company + Region context ─────────────────────────
export interface CompanyOption {
  id: number;
  code: string;
  name: string;
  region: string;
  currency: string;
}

export interface RegionOption {
  id: string;
  name: string;
}

// ─── Auth ─────────────────────────────────────────────────────
export interface AuthUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string;
  designation?: string;
  company_ids: string;
  region_ids: string;
  active: number;
  country?: string;
  company?: string;
  // Req 1: RBAC
  activeRole?: string;
  activeDesignation?: string;
  allRoles?: RoleEntry[];
  permissions?: Record<string, RoutePermission>;
  defaultRoute?: string;
  // Req 2: Multi-region context
  requiresContextSelection?: boolean;
  availableCompanies?: CompanyOption[];
  availableRegions?: RegionOption[];
  activeRegionId?: string | null;
}

export interface SwitchRoleResult {
  activeRole: string;
  activeDesignation: string;
  permissions: Record<string, RoutePermission>;
  defaultRoute: string;
}

export interface SelectContextResult {
  activeRegionId: string;
}

export const authApi = {
  login: (username: string, password: string) =>
    request<AuthUser>('auth', {}, { method: 'POST', body: JSON.stringify({ username, password }) }),
  switchRole: (userId: number, role: string, designation: string) =>
    request<SwitchRoleResult>('auth', { action: 'switch_role' }, {
      method: 'POST',
      body: JSON.stringify({ userId, role, designation }),
    }),
  selectContext: (userId: number, regionId: string) =>
    request<SelectContextResult>('auth', { action: 'select_context' }, {
      method: 'POST',
      body: JSON.stringify({ userId, regionId }),
    }),
  switchContext: (userId: number, regionId: string) =>
    request<SelectContextResult>('auth', { action: 'switch_context' }, {
      method: 'POST',
      body: JSON.stringify({ userId, regionId }),
    }),
};

async function request<T>(module: string, params: Record<string, string | number> = {}, options: RequestInit = {}): Promise<T> {
  const query = new URLSearchParams({ module, ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])) });
  const res = await fetch(`${BASE}?${query}`, {
    headers: { 'Content-Type': 'application/json', ..._contextHeaders },
    ...options,
  });
  const json = await res.json();
  if (!json.success) throw new Error(json.error ?? 'API error');
  return json.data as T;
}

function get<T>(module: string, params: Record<string, string | number> = {}) {
  return request<T>(module, params);
}

function post<T>(module: string, body: unknown) {
  return request<T>(module, {}, { method: 'POST', body: JSON.stringify(body) });
}

function put<T>(module: string, id: number, body: unknown) {
  return request<T>(module, { id }, { method: 'PUT', body: JSON.stringify(body) });
}

function del<T>(module: string, id: number) {
  return request<T>(module, { id }, { method: 'DELETE' });
}

// ─── Companies ────────────────────────────────────────────────
export interface Company {
  id: number;
  code: string;
  name: string;
  lob?: string;
  country: string;
  region: string;
  transaction_currency: string;
  reporting_currency: string;
  active: number;
}

export const companiesApi = {
  list: (search = '', region = '', userId = 0, companyId = 0) => get<Company[]>('companies', { ...(search ? { search } : {}), ...(region ? { scope_region: region } : {}), ...(userId ? { user_id: userId } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<Company, 'id'>) => post<{ id: number }>('companies', data),
  update: (id: number, data: Partial<Company>) => put<{ updated: number }>('companies', id, data),
  remove: (id: number) => del<{ deleted: number }>('companies', id),
  nextCode: (name: string, lob: string, region: string) =>
    get<{ code: string }>('companies', { action: 'next_code', name, lob, region }),
};

// ─── Customers ────────────────────────────────────────────────
export interface Customer {
  id: number;
  code: string;
  name: string;
  company_id: number | null;
  company_name?: string;
  industry: string;
  country: string;
  region: string;
  active: number;
}

export const customersApi = {
  list: (search = '', region = '', companyId = 0) => get<Customer[]>('customers', { ...(search ? { search } : {}), ...(region ? { scope_region: region } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<Customer, 'id'>) => post<{ id: number }>('customers', data),
  update: (id: number, data: Partial<Customer>) => put<{ updated: number }>('customers', id, data),
  remove: (id: number) => del<{ deleted: number }>('customers', id),
  nextCode: () => get<{ code: string }>('customers', { action: 'next_code' }),
};

// ─── Employees ────────────────────────────────────────────────
export interface Employee {
  id: number;
  emp_code: string;
  name: string;
  email?: string;
  company_id: number;
  company_name?: string;
  department: string;
  designation: string;
  role?: string;
  cost_per_month: number;
  currency: string;
  join_date: string;
  active: number;
  attrition_date?: string | null;
  attrition_description?: string | null;
}

export const employeesApi = {
  list: (search = '', region = '', userId = 0, companyId = 0) =>
    get<Employee[]>('employees', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<Employee, 'id' | 'company_name'>) => post<{ id: number }>('employees', data),
  update: (id: number, data: Partial<Employee>) => put<{ updated: number }>('employees', id, data),
  remove: (id: number) => del<{ deleted: number }>('employees', id),
  nextCode: () => get<{ code: string }>('employees', { action: 'next_code' }),
};

// ─── Revenue/Expense Codes ────────────────────────────────────
export interface RevCode {
  id: number;
  code: string;
  emp_id: number | null;
  com_id: number | null;
  description: string;
  type: 'revenue' | 'expense';
  category: string;
  contract_period: string | null;
  cost_type: string;
  active: number;
  // joined fields
  employee_name?: string;
  company_name?: string;
}

export const revCodesApi = {
  list: (search = '', type = '', companyId = 0) =>
    get<RevCode[]>('rev_codes', { ...(search ? { search } : {}), ...(type ? { type } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<RevCode, 'id' | 'code' | 'employee_name' | 'company_name'>) =>
    post<{ id: number; code: string }>('rev_codes', data),
  update: (id: number, data: Partial<RevCode>) => put<{ updated: number }>('rev_codes', id, data),
  remove: (id: number) => del<{ deleted: number }>('rev_codes', id),
};

// ─── Sales Contracts ──────────────────────────────────────────
export interface Contract {
  id: number;
  contract_no: string;
  company_id: number;
  company_name?: string;
  customer_id: number;
  customer_name?: string;
  description: string;
  lob: string;
  contract_value: number;
  currency: string;
  start_date: string;
  end_date: string;
  status: string;
}

export const contractsApi = {
  list: (search = '', region = '', userId = 0, companyId = 0) => get<Contract[]>('contracts', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<Contract, 'id' | 'company_name' | 'customer_name'>) => post<{ id: number }>('contracts', data),
  update: (id: number, data: Partial<Contract>) => put<{ updated: number }>('contracts', id, data),
  remove: (id: number) => del<{ deleted: number }>('contracts', id),
};

// ─── Invoices ────────────────────────────────────────────────
export interface InvoiceLine {
  id?: number;
  invoice_id?: number;
  rev_code_id: number;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
  code_description?: string;
}

export interface Invoice {
  id: number;
  invoice_no: string;
  company_id: number;
  company_name?: string;
  customer_id: number;
  customer_name?: string;
  contract_id: number | null;
  contract_period: string | null;
  lob: string;
  invoice_date: string;
  due_date: string;
  currency: string;
  amount: number;
  tax_amount: number;
  status: string;
  lines?: InvoiceLine[];
  created_by?: number;
  created_by_name?: string;
}

export const invoicesApi = {
  list: (search = '', region = '', userId = 0, companyId = 0) => get<Invoice[]>('invoices', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  get: (id: number) => get<Invoice>('invoices', { id }),
  create: (data: Omit<Invoice, 'id' | 'invoice_no' | 'company_name' | 'customer_name'>) =>
    post<{ id: number; invoice_no: string }>('invoices', data),
  update: (id: number, data: Partial<Invoice>) => put<{ updated: number }>('invoices', id, data),
  remove: (id: number) => del<{ deleted: number }>('invoices', id),
};

// ─── Projects ────────────────────────────────────────────────
export interface Project {
  id: number;
  project_code: string;
  name: string;
  company_id: number;
  company_name?: string;
  customer_id: number;
  customer_name?: string;
  lob: string;
  contract_id: number | null;
  budget: number;
  currency: string;
  start_date: string;
  end_date: string;
  duration?: string;
  status: string;
  project_manager: string;
}

export const projectsApi = {
  list: (search = '', region = '', userId = 0) => get<Project[]>('projects', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}) }),
  create: (data: Omit<Project, 'id' | 'company_name' | 'customer_name'>) => post<{ id: number }>('projects', data),
  update: (id: number, data: Partial<Project>) => put<{ updated: number }>('projects', id, data),
  remove: (id: number) => del<{ deleted: number }>('projects', id),
  nextCode: () => get<{ code: string }>('projects', { action: 'next_code' }),
};

// ─── Resource Allocations ─────────────────────────────────────
export interface Allocation {
  id: number;
  project_id: number;
  project_name?: string;
  project_code?: string;
  employee_id: number;
  employee_name?: string;
  designation?: string;
  role: string;
  allocation_pct: number;
  start_date: string;
  end_date: string;
  billable: number;
}

export const allocationsApi = {
  list: (project_id?: number, employee_id?: number) =>
    get<Allocation[]>('allocations', {
      ...(project_id ? { project_id } : {}),
      ...(employee_id ? { employee_id } : {}),
    }),
  create: (data: Omit<Allocation, 'id' | 'project_name' | 'project_code' | 'employee_name' | 'designation'>) =>
    post<{ id: number }>('allocations', data),
  update: (id: number, data: Partial<Allocation>) => put<{ updated: number }>('allocations', id, data),
  remove: (id: number) => del<{ deleted: number }>('allocations', id),
};

// ─── Financial Data ───────────────────────────────────────────
export interface FinancialRow {
  id: number;
  company_id: number;
  company_name?: string;
  company_code?: string;
  region?: string;
  lob: string;
  fy_year: number;
  month: number;
  revenue: number;
  cost_of_sales: number;
  gross_profit: number;
  sg_and_a: number;
  net_margin: number;
  headcount: number;
  currency: string;
}

export interface BusinessSummaryRow {
  lob: string;
  region: string;
  revenue: number;
  gross_profit: number;
  net_margin: number;
}

export interface PnLLineItem {
  code: string;
  type: 'income' | 'expense';
  lob: string | null;
  yr: number;
  mon: number;
  amount: number;
}

export const financialApi = {
  list: (params: { fy_year?: number; lob?: string; user_id?: number } = {}) =>
    get<FinancialRow[]>('financial', params as Record<string, number | string>),
  pnl: (params: { fy_year?: number; lob?: string; region?: string; user_id?: number } = {}) =>
    get<FinancialRow[]>('financial', { view: 'pnl', ...(params as Record<string, number | string>) }),
  pnlLive: (params: { fy_year?: number; region?: string; user_id?: number; company_id?: number } = {}) =>
    get<FinancialRow[]>('financial', { view: 'pnl_live', ...(params as Record<string, number | string>) }),
  pnlLines: (params: { fy_year?: number; region?: string; user_id?: number; company_id?: number } = {}) =>
    get<PnLLineItem[]>('financial', { view: 'pnl_lines', ...(params as Record<string, number | string>) }),
  summary: (fy_year?: number, region?: string, userId?: number) =>
    get<BusinessSummaryRow[]>('financial', { view: 'summary', ...(fy_year ? { fy_year } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}) }),
  create: (data: Omit<FinancialRow, 'id' | 'company_name' | 'company_code' | 'region'>) =>
    post<{ id: number }>('financial', data),
  update: (id: number, data: Partial<FinancialRow>) => put<{ updated: number }>('financial', id, data),
  remove: (id: number) => del<{ deleted: number }>('financial', id),
};

// ─── Users ────────────────────────────────────────────────────
export interface AppUser {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: string;
  designation?: string;
  company_ids: string;
  region_ids: string;
  active: number;
  created_at?: string;
}

export const usersApi = {
  list: (search = '', region = '') => get<AppUser[]>('users', { ...(search ? { search } : {}), ...(region ? { scope_region: region } : {}) }),
  create: (data: Omit<AppUser, 'id' | 'created_at'> & { password: string }) => post<{ id: number }>('users', data),
  update: (id: number, data: Partial<AppUser> & { password?: string }) => put<{ updated: number }>('users', id, data),
  remove: (id: number) => del<{ deleted: number }>('users', id),
};

// ─── Email Report ─────────────────────────────────────────────
export const emailReportApi = {
  send: (data: {
    pdf_base64: string;
    recipients: string[];
    subject: string;
    filename: string;
    body_html: string;
  }) => post<{ sent: number; failed: string[] }>('email_report', data),
};

// ─── Dashboard ───────────────────────────────────────────────
export interface CompanySummaryRow {
  company_id: number;
  company_name: string;
  company_code: string;
  revenue: number;
  net_margin: number;
}

export interface DashboardData {
  fy_year: number;
  kpi: {
    total_revenue: number;
    total_expenses: number;
    total_gp: number;
    total_nm: number;
    avg_headcount: number;
    companies: number;
    active_projects: number;
  };
  business_summary: BusinessSummaryRow[];
  company_summary: CompanySummaryRow[];
  revenue_trend: { month: number; lob: string; revenue: number; gross_profit: number }[];
  recent_invoices: { invoice_no: string; amount: number; currency: string; status: string; invoice_date: string; customer_name: string }[];
  expenses_by_category: { category: string; amount: number; pct: number }[];
  top_customers?: { customer_name: string; ytd_revenue: number; invoice_count: number }[];
}

export const dashboardApi = {
  get: (fy_year = 2025, region = '', userId = 0, companyId = 0) =>
    get<DashboardData>('dashboard', {
      fy_year,
      ...(region    ? { region }              : {}),
      ...(userId    ? { user_id: userId }     : {}),
      ...(companyId ? { company_id: companyId } : {}),
    }),
};

// ─── Expenses (RBAC.md §2.3) ─────────────────────────────────
export interface Expense {
  id: number;
  exp_id: string;
  company_id: number;
  company_name?: string;
  rev_code_id: number;
  expense_code?: string;
  code_description?: string;
  category?: string;
  customer_id: number | null;
  customer_name?: string;
  employee_id: number | null;
  employee_name?: string;
  amount: number;
  exp_date: string;
  region: string;
  status: string;
  created_by?: number;
  created_by_name?: string;
}

export const expensesApi = {
  list: (search = '', status = '', region = '', userId = 0, companyId = 0) =>
    get<Expense[]>('expenses', { ...(search ? { search } : {}), ...(status ? { status } : {}), ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}), ...(companyId ? { company_id: companyId } : {}) }),
  create: (data: Omit<Expense, 'id' | 'exp_id' | 'company_name' | 'expense_code' | 'code_description' | 'category' | 'customer_name'>) =>
    post<{ id: number; exp_id: string }>('expenses', data),
  update: (id: number, data: Partial<Expense>) => put<{ updated: number }>('expenses', id, data),
  remove: (id: number) => del<{ deleted: number }>('expenses', id),
};

// ─── Admin Dashboard ─────────────────────────────────────────
export interface AdminDashboardData {
  kpi: {
    companies: number;
    customers: number;
    employees: number;
    projects: number;
    regions_count: number;
    new_this_month: number;
    departments: number;
    on_hold: number;
  };
  emp_by_company: { company_name: string; employee_count: number }[];
  project_status: { name: string; value: number }[];
  onboarding: { month: string; joiners: number }[];
  menu_summary: {
    role_name: string;
    designation_name: string;
    total_screens: number;
    screens_create: number;
    screens_read: number;
    screens_update: number;
    screens_delete: number;
  }[];
}

export const adminDashboardApi = {
  get: (region = '', userId = 0) => get<AdminDashboardData>('dashboard', { action: 'admin', ...(region ? { region } : {}), ...(userId ? { user_id: userId } : {}) }),
};

// ─── Management Dashboard ─────────────────────────────────────
export interface MgmtFinancialKPIs {
  ytd_revenue: number;
  ytd_expenses: number;
  net_profit: number;
  margin_percent: number;
  cash_collected: number;
  outstanding_invoices: number;
  revenue_mom_change: number;
}
export interface MgmtOperationsKPIs {
  total_employees: number;
  new_this_month: number;
  active_projects: number;
  planning_projects: number;
  active_customers: number;
  revenue_per_employee: number;
}
export interface MgmtExpenseKPIs {
  manpower_cost: number;
  cloud_cost: number;
  total_expenses: number;
  manpower_pct_revenue: number;
  cloud_pct_revenue: number;
}
export interface MgmtTrendPoint {
  month: string;
  revenue: number;
  expenses: number;
  net: number;
}
export interface MgmtCompanyPL {
  company_name: string;
  region: string;
  revenue: number;
  net_margin: number;
  margin_percent: number;
}
export interface MgmtRegionLOB {
  data: Record<string, Record<string, { revenue: number; net_margin: number }>>;
  regions: string[];
}
export interface MgmtExpenseSlice {
  name: string;
  value: number;
  percent: number;
}
export interface MgmtInvoiceHealth {
  paid: { count: number; amount: number };
  sent: { count: number; amount: number };
  overdue: { count: number; amount: number };
  collection_rate: number;
  total_invoiced: number;
}
export interface MgmtEmployeeDist {
  region: string;
  employee_count: number;
  new_this_month: number;
}
export interface MgmtTopCustomers {
  customers: { customer_name: string; region: string; ytd_revenue: number; invoice_count: number }[];
  top5_concentration: number;
}

function mgmtGet<T>(action: string, region: string) {
  return get<T>('management_dashboard', { action, ...(region ? { region } : {}) });
}

export const managementDashboardApi = {
  financialKpis:     (region = '') => mgmtGet<MgmtFinancialKPIs>('financial_kpis', region),
  operationsKpis:    (region = '') => mgmtGet<MgmtOperationsKPIs>('operations_kpis', region),
  expenseKpis:       (region = '') => mgmtGet<MgmtExpenseKPIs>('expense_kpis', region),
  revenueTrend:      (region = '') => mgmtGet<MgmtTrendPoint[]>('revenue_expense_trend', region),
  companyPL:         (region = '') => mgmtGet<MgmtCompanyPL[]>('company_pl', region),
  regionLOB:         (region = '') => mgmtGet<MgmtRegionLOB>('region_lob_summary', region),
  expenseBreakdown:  (region = '') => mgmtGet<MgmtExpenseSlice[]>('expense_breakdown', region),
  invoiceHealth:     (region = '') => mgmtGet<MgmtInvoiceHealth>('invoice_health', region),
  employeeDist:      (region = '') => mgmtGet<MgmtEmployeeDist[]>('employee_distribution', region),
  topCustomers:      (region = '') => mgmtGet<MgmtTopCustomers>('top_customers', region),
};

// ─── Management P&L ───────────────────────────────────────────

function mgmtPlGet<T>(params: Record<string, string | number>) {
  return get<T>('management_pl', params);
}

export const managementPlApi = {
  pnlLive: (params: { fy_year?: number; region?: string; currency?: string } = {}) =>
    mgmtPlGet<FinancialRow[]>({ view: 'pnl_live', ...(params as Record<string, number | string>) }),
  pnlLines: (params: { fy_year?: number; region?: string; currency?: string } = {}) =>
    mgmtPlGet<PnLLineItem[]>({ view: 'pnl_lines', ...(params as Record<string, number | string>) }),
};

// ─── HR Dashboard ─────────────────────────────────────────────
export interface HRKpis {
  total_employees: number;
  new_joiners_mtd: number;
  attrition_mtd: number;
  attrition_rate: number;
  departments: number;
  avg_tenure_months: number;
  avg_tenure_label: string;
  total_manpower_cost: number;
  manpower_by_currency: Array<{ currency: string; total: number }>;
  total_companies: number;
  total_customers: number;
}
export interface HRJoiningAttrition { month: string; joiners: number; attrition: number; }
export interface HRManpowerTrend    { month: string; manpower_cost: number; }
export interface HRPlSummary        { month: string; revenue: number; expenses: number; net_margin: number; margin_percent: number; }
export interface HRDeptCost         { department: string; employee_count: number; total_cost: number; }

function hrGet<T>(action: string, region: string) {
  return get<T>('hr_dashboard', { action, ...(region ? { region } : {}) });
}
export const hrDashboardApi = {
  kpis:             (region = '') => hrGet<HRKpis>('kpis', region),
  joiningAttrition: (region = '') => hrGet<HRJoiningAttrition[]>('joining_attrition', region),
  manpowerTrend:    (region = '') => hrGet<HRManpowerTrend[]>('manpower_trend', region),
  plSummary:        (region = '') => hrGet<HRPlSummary[]>('pl_summary', region),
  departmentCost:   (region = '') => hrGet<HRDeptCost[]>('department_cost', region),
};

// ─── Upload ───────────────────────────────────────────────────
export interface UploadLog {
  id: number;
  module: string;
  file_name: string;
  company: string;
  period: string;
  uploaded_by: string;
  uploaded_at: string;
  records_total: number;
  records_inserted: number;
  errors_count: number;
  status: 'Success' | 'Partial' | 'Failed';
}

export interface UploadResult {
  inserted: number;
  total: number;
  errors: string[];
  log_id: number;
  status: 'Success' | 'Partial' | 'Failed';
}

export interface UploadPayload {
  module: string;
  rows: Record<string, string>[];
  company: string;
  period: string;
  fileName: string;
  user: string;
}

export const uploadApi = {
  upload: (data: UploadPayload) => post<UploadResult>('upload', data),
  logs: () => get<UploadLog[]>('upload'),
};

// ─── Menus / RBAC ────────────────────────────────────────────
export interface MenuItem {
  id: number;
  menu_name: string;
  route_path: string;
  icon_name: string;
  group_label: string;
  display_order: number;
  active: number;
}

export interface AccessMatrixEntry {
  id: number;
  role: string;
  designation: string;
  company_id: number;
  menu_id: number;
  route_path: string;
  can_create: number;
  can_read: number;
  can_update: number;
  can_delete: number;
}

export interface AccessMatrix {
  menus: MenuItem[];
  access: Record<string, AccessMatrixEntry[]>;
}

// ─── Lookup (DB-driven dropdowns) ────────────────────────────
export interface LookupData {
  regions: string[];
  currencies: string[];
  countries: string[];
  lobs: string[];
  departments: string[];
  designations: string[];
  roles: string[];
  industries: string[];
  role_designations: Record<string, string[]>;
}

export const lookupApi = {
  get: () => get<LookupData>('lookup', {}),
};

// ─── In-app Notifications ────────────────────────────────────
export interface AppNotification {
  id: number;
  type: 'invoice_created' | 'expense_created';
  title: string;
  message: string;
  reference_id: string;
  reference_type: 'invoice' | 'expense';
  region: string;
  created_by: number;
  created_by_name: string;
  is_read: number;
  created_at: string;
}

export const userNotificationsApi = {
  list: () => get<AppNotification[]>('user_notifications'),
  markRead: (id = 0) => put<{ updated: number }>('user_notifications', id, {}),
};

export const menuApi = {
  list: () => get<MenuItem[]>('menus'),
  matrix: () => get<AccessMatrix>('menus', { action: 'access_matrix' }),
  userMenus: (role: string, designation: string, companyId = 0) =>
    get<Record<string, RoutePermission>>('menus', { action: 'user_menus', role, designation, company_id: companyId }),
  setAccess: (data: {
    role: string; designation: string; company_id: number; menu_id: number;
    can_create: boolean; can_read: boolean; can_update: boolean; can_delete: boolean;
  }) => request<{ updated: number }>('menus', { action: 'set_access' }, {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  create: (data: Omit<MenuItem, 'id' | 'active'>) =>
    request<{ id: number }>('menus', { action: 'create' }, { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<MenuItem>) => put<{ updated: number }>('menus', id, data),
  remove: (id: number) => del<{ deleted: number }>('menus', id),
};
