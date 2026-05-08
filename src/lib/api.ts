const BASE = '/api';

// ─── Work-context headers ─────────────────────────────────────────────────────
// Initialised from localStorage at module load so the very first API call
// (before React mounts) already carries the right X-Company / X-Region headers.
function _headersFromStorage(): Record<string, string> {
  try {
    const raw = localStorage.getItem('ddp_session');
    if (!raw) return {};
    const { user, activeCompanyId, activeRegionId } = JSON.parse(raw);
    const company = (user?.availableCompanies ?? []).find((c: { id: number }) => c.id === activeCompanyId);
    if (company?.code && activeRegionId) {
      return { 'X-Company': company.code, 'X-Region': activeRegionId };
    }
  } catch {}
  return {};
}

let _contextHeaders: Record<string, string> = _headersFromStorage();

/** Called by AppContext whenever the active company / region changes. */
export function setApiContext(companyCode: string, regionId: string) {
  if (companyCode && regionId) {
    _contextHeaders = { 'X-Company': companyCode, 'X-Region': regionId };
  } else {
    _contextHeaders = {};
  }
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
  // Req 2: Multi-company / multi-region context
  requiresContextSelection?: boolean;
  availableCompanies?: CompanyOption[];
  availableRegions?: RegionOption[];
  activeCompanyId?: number | null;
  activeRegionId?: string | null;
}

export interface SwitchRoleResult {
  activeRole: string;
  activeDesignation: string;
  permissions: Record<string, RoutePermission>;
  defaultRoute: string;
}

export interface SelectContextResult {
  activeCompanyId: number;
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
  selectContext: (userId: number, companyId: number, regionId: string) =>
    request<SelectContextResult>('auth', { action: 'select_context' }, {
      method: 'POST',
      body: JSON.stringify({ userId, companyId, regionId }),
    }),
  switchContext: (userId: number, companyId: number, regionId: string) =>
    request<SelectContextResult>('auth', { action: 'switch_context' }, {
      method: 'POST',
      body: JSON.stringify({ userId, companyId, regionId }),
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
  list: (search = '', region = '') => get<Company[]>('companies', { ...(search ? { search } : {}), ...(region ? { region } : {}) }),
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
  industry: string;
  country: string;
  region: string;
  active: number;
}

export const customersApi = {
  list: (search = '', region = '') => get<Customer[]>('customers', { ...(search ? { search } : {}), ...(region ? { region } : {}) }),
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
}

export const employeesApi = {
  list: (search = '', company_id?: number, region = '') =>
    get<Employee[]>('employees', { ...(search ? { search } : {}), ...(company_id ? { company_id } : {}), ...(region ? { region } : {}) }),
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
  list: (search = '', type = '') =>
    get<RevCode[]>('rev_codes', { ...(search ? { search } : {}), ...(type ? { type } : {}) }),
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
  list: (search = '', region = '', company_id = 0) => get<Contract[]>('contracts', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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
}

export const invoicesApi = {
  list: (search = '', region = '', company_id = 0) => get<Invoice[]>('invoices', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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
  list: (search = '', region = '', company_id = 0) => get<Project[]>('projects', { ...(search ? { search } : {}), ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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

export const financialApi = {
  list: (params: { company_id?: number; fy_year?: number; lob?: string } = {}) =>
    get<FinancialRow[]>('financial', params as Record<string, number | string>),
  pnl: (params: { company_id?: number; fy_year?: number; lob?: string; region?: string } = {}) =>
    get<FinancialRow[]>('financial', { view: 'pnl', ...(params as Record<string, number | string>) }),
  summary: (fy_year?: number, region?: string) =>
    get<BusinessSummaryRow[]>('financial', { view: 'summary', ...(fy_year ? { fy_year } : {}), ...(region ? { region } : {}) }),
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
  list: (search = '', region = '') => get<AppUser[]>('users', { ...(search ? { search } : {}), ...(region ? { region } : {}) }),
  create: (data: Omit<AppUser, 'id' | 'created_at'> & { password: string }) => post<{ id: number }>('users', data),
  update: (id: number, data: Partial<AppUser> & { password?: string }) => put<{ updated: number }>('users', id, data),
  remove: (id: number) => del<{ deleted: number }>('users', id),
};

// ─── Dashboard ───────────────────────────────────────────────
export interface DashboardData {
  kpi: {
    total_revenue: number;
    total_gp: number;
    total_nm: number;
    avg_headcount: number;
    companies: number;
    active_projects: number;
  };
  business_summary: BusinessSummaryRow[];
  revenue_trend: { month: number; lob: string; revenue: number; gross_profit: number }[];
  recent_invoices: { invoice_no: string; amount: number; currency: string; status: string; invoice_date: string; customer_name: string }[];
}

export const dashboardApi = {
  get: (fy_year = 2025, region = '', company_id = 0) =>
    get<DashboardData>('dashboard', { fy_year, ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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
  amount: number;
  exp_date: string;
  region: string;
  status: string;
}

export const expensesApi = {
  list: (search = '', status = '', region = '', company_id = 0) =>
    get<Expense[]>('expenses', { ...(search ? { search } : {}), ...(status ? { status } : {}), ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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
  get: (region = '', company_id = 0) => get<AdminDashboardData>('dashboard', { action: 'admin', ...(region ? { region } : {}), ...(company_id ? { company_id } : {}) }),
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

export const menuApi = {
  list: () => get<MenuItem[]>('menus'),
  matrix: () => get<AccessMatrix>('menus', { action: 'access_matrix' }),
  userMenus: (role: string, designation: string) =>
    get<Record<string, RoutePermission>>('menus', { action: 'user_menus', role, designation }),
  setAccess: (data: {
    role: string; designation: string; menu_id: number;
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
