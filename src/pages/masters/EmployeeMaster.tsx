import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Upload } from "lucide-react";
import MassUploadModal from "@/components/MassUploadModal";
import { ExportDropdown } from "@/components/ExportDropdown";
import { exportToExcel, exportToPDF } from "@/lib/exportUtils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { employeesApi, companiesApi, type Employee } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { useToast } from "@/hooks/use-toast";

type FormData = {
  emp_code: string; name: string; email: string; company_id: number; department: string;
  designation: string; role: string; cost_per_month: number; currency: string; join_date: string;
  active: number; attrition_date: string; attrition_description: string;
};

const emptyForm: FormData = {
  emp_code: "", name: "", email: "", company_id: 0, department: "", designation: "",
  role: "", cost_per_month: 0, currency: "USD", join_date: "", active: 1,
  attrition_date: "", attrition_description: "",
};

const DEPT_DESIGNATIONS: Record<string, string[]> = {
  Technical:   ["Developer", "QA Engineer", "DevOps Engineer", "UI/UX Designer", "Tech Lead", "Software Architect"],
  Support:     ["Customer Support Executive", "Support Specialist"],
  HR:          ["HR Executive", "HR Manager", "HR Business Partner", "HR Director"],
  Finance:     ["Accounts Executive", "Finance Executive", "Finance Manager", "Finance Director", "CFO"],
  Sales:       ["Sales Executive", "BD Executive", "Sales Manager", "Sales Director"],
  Operations:  ["Operations Executive", "Operations Manager", "Operations Director"],
  Management:  ["Team Lead", "Assistant Manager", "Manager", "Senior Manager", "General Manager", "Director", "VP"],
  Consulting:  ["Consultant", "Senior Consultant", "Managing Consultant"],
};
const DEPARTMENTS = Object.keys(DEPT_DESIGNATIONS);


export default function EmployeeMaster({ readOnly = false, fullAccess = false }: { readOnly?: boolean; fullAccess?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, getPermissions, currentUser, role, activeDesignation, activeCompanyId } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;
  const lookups = useLookups();
  const basePerm = getPermissions("/dashboard/masters/employee");
  const perm = fullAccess
    ? { can_read: true, can_create: true, can_update: true, can_delete: true }
    : basePerm;
  // HR users are region-scoped, not company-scoped — skip user_id filter
  const employeeUserId = role === "hr" ? 0 : (currentUser?.id ?? 0);
  const [search, setSearch] = useState("");
  const [filterCompany, setFilterCompany] = useState<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data: companies = [] } = useQuery({ queryKey: ["companies", activeRegionId, employeeUserId, companyFilter], queryFn: () => companiesApi.list('', activeRegionId ?? '', employeeUserId, companyFilter) });

  const { data: allEmployees = [], isLoading } = useQuery({
    queryKey: ["employees", search, activeRegionId, employeeUserId, companyFilter],
    queryFn: () => employeesApi.list(search, activeRegionId ?? '', employeeUserId, companyFilter),
  });
  const data = filterCompany ? allEmployees.filter((e) => Number(e.company_id) === filterCompany) : allEmployees;

  const createMutation = useMutation({
    mutationFn: (d: Omit<Employee, "id" | "company_name">) => employeesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); setOpen(false); toast({ title: "Employee created successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to create employee", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Employee> }) => employeesApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); setOpen(false); toast({ title: "Employee updated successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to update employee", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => employeesApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["employees"] }); toast({ title: "Employee deleted" }); },
    onError: (e: Error) => toast({ title: "Failed to delete employee", description: e.message, variant: "destructive" }),
  });

  useEffect(() => { setFilterCompany(undefined); }, [activeRegionId]);

  useEffect(() => {
    if (!open || editing) return;
    employeesApi.nextCode().then(({ code }) => {
      setForm((prev) => ({ ...prev, emp_code: code }));
    }).catch(() => {});
  }, [open, editing]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (e: Employee) => {
    setEditing(e);
    setForm({ emp_code: e.emp_code, name: e.name, email: e.email ?? "", company_id: e.company_id, department: e.department, designation: e.designation, role: e.role ?? "", cost_per_month: e.cost_per_month, currency: e.currency, join_date: e.join_date, active: e.active, attrition_date: e.attrition_date ?? "", attrition_description: e.attrition_description ?? "" });
    setOpen(true);
  };

  const handleSave = () => {
    if (editing) updateMutation.mutate({ id: editing.id, d: form });
    else createMutation.mutate(form);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Employee Master</h1>
          <p className="text-muted-foreground text-sm">Manage employee records across all companies</p>
        </div>
        <div className="flex gap-2">
          {perm.can_read && data.length > 0 && (
            <ExportDropdown
              onExcel={() => exportToExcel("employees_export.xlsx", data.map(({ id: _id, ...r }) => r))}
              onPDF={() => exportToPDF("employees_export.pdf", "Employee Master", data.map(({ id: _id, ...r }) => r))}
            />
          )}
          {perm.can_create && !readOnly && (
            <Button size="sm" variant="outline" onClick={() => setMassUpload(true)}><Upload className="w-4 h-4 mr-2" />Mass Upload</Button>
          )}
          {perm.can_create && !readOnly && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add Employee</Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Employees</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{allEmployees.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{allEmployees.filter((e) => e.active).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Companies</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(allEmployees.map((e) => e.company_id)).size}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Departments</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(allEmployees.map((e) => e.department)).size}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by name, code or department..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            {!isFinanceExecutive && (
              <Select value={filterCompany ? String(filterCompany) : "all"} onValueChange={(v) => setFilterCompany(v === "all" ? undefined : +v)}>
                <SelectTrigger className="w-44"><SelectValue placeholder="All Companies" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {companies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Emp Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Department</TableHead>
                  <TableHead>Designation</TableHead>
                  <TableHead>Monthly Cost</TableHead>
                  <TableHead>Join Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                      <p className="font-medium">No employees found</p>
                      <p className="text-xs mt-1">Add an employee to get started</p>
                    </TableCell>
                  </TableRow>
                ) : data.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell className="font-mono text-sm">{e.emp_code}</TableCell>
                    <TableCell className="font-medium">{e.name}</TableCell>
                    <TableCell><Badge variant="outline">{e.company_name ?? e.company_id}</Badge></TableCell>
                    <TableCell>{e.department}</TableCell>
                    <TableCell>{e.designation}</TableCell>
                    <TableCell className="tabular-nums">{e.currency} {Number(e.cost_per_month).toLocaleString()}</TableCell>
                    <TableCell>{e.join_date}</TableCell>
                    <TableCell>
                      <Badge className={e.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                        {e.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {perm.can_update && !readOnly && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(e)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && !readOnly && (
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (confirm("Delete this employee?")) deleteMutation.mutate(e.id); }}><Trash2 className="w-4 h-4" /></Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{editing ? "Edit Employee" : "Add Employee"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Employee Code</Label>
                <Input value={form.emp_code} onChange={(e) => setForm({ ...form, emp_code: e.target.value })} placeholder="Auto-generating…" />
                {!editing && <p className="text-xs text-muted-foreground">Auto-generated · you can override</p>}
              </div>
              <div className="space-y-1"><Label>Full Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Company</Label>
                <Select value={form.company_id ? String(form.company_id) : ""} onValueChange={(v) => setForm({ ...form, company_id: +v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Department</Label>
                <Select value={form.department} onValueChange={(v) => setForm({ ...form, department: v, designation: "" })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{DEPARTMENTS.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="Optional" /></div>
            <div className="space-y-1">
              <Label>Designation</Label>
              <Select
                value={form.designation}
                onValueChange={(v) => setForm({ ...form, designation: v })}
                disabled={!form.department}
              >
                <SelectTrigger><SelectValue placeholder={form.department ? "Select designation" : "Select department first"} /></SelectTrigger>
                <SelectContent>
                  {(DEPT_DESIGNATIONS[form.department] ?? []).map((d) => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">Job title / level within the company</p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Join Date</Label><Input type="date" value={form.join_date} onChange={(e) => setForm({ ...form, join_date: e.target.value })} /></div>
              <div className="space-y-1"><Label>Currency</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Monthly Salary</Label><Input type="number" value={form.cost_per_month} onChange={(e) => setForm({ ...form, cost_per_month: +e.target.value })} min={0} /></div>
            {editing && (
              <div className="space-y-1"><Label>Status</Label>
                <Select value={String(form.active)} onValueChange={(v) => setForm({ ...form, active: +v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Active</SelectItem>
                    <SelectItem value="0">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}
            {editing && form.active === 0 && (
              <div className="rounded-lg border border-red-100 bg-red-50/50 p-3 space-y-3">
                <p className="text-xs font-medium text-red-700 uppercase tracking-wide">Attrition Details</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Attrition Date</Label>
                    <Input type="date" value={form.attrition_date} onChange={(e) => setForm({ ...form, attrition_date: e.target.value })} />
                  </div>
                  <div className="space-y-1">
                    <Label>Reason / Description</Label>
                    <Input value={form.attrition_description} onChange={(e) => setForm({ ...form, attrition_description: e.target.value })} placeholder="e.g. Resigned, Terminated…" />
                  </div>
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Add Employee"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MassUploadModal
        module="employees"
        open={massUpload}
        onClose={() => setMassUpload(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["employees"] })}
      />
    </div>
  );
}
