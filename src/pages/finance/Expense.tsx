import { useState, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Pencil, Trash2, Upload, FileSpreadsheet } from "lucide-react";
import { ExportDropdown } from "@/components/ExportDropdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { expensesApi, companiesApi, customersApi, employeesApi, revCodesApi, type Expense, type RevCode } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useApp } from "@/contexts/AppContext";
import { exportToExcel, exportToPDF, downloadTemplateWithDropdowns, parseExcelFile } from "@/lib/exportUtils";
import { useLookups } from "@/hooks/useLookups";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const statusColor = (s: string) =>
  ({ Approved: "bg-green-100 text-green-800", Paid: "bg-blue-100 text-blue-800", Pending: "bg-yellow-100 text-yellow-800" }[s] ?? "bg-gray-100 text-gray-700");

const STATUSES = ["Pending", "Approved", "Paid"];


type FormState = {
  company_id: number;
  rev_code_id: number;
  customer_id: number | null;
  employee_id: number | null;
  amount: number;
  exp_date: string;
  region: string;
  status: string;
};

const emptyForm = (): FormState => ({
  company_id: 0,
  rev_code_id: 0,
  customer_id: null,
  employee_id: null,
  amount: 0,
  exp_date: new Date().toISOString().slice(0, 10),
  region: "",
  status: "Pending",
});

function isEmployeeCode(code: RevCode | undefined): boolean {
  if (!code) return false;
  return /manpower|employee|salary/i.test(`${code.category} ${code.description} ${code.cost_type}`);
}

export default function Expense() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, activeCompanyId, activeDesignation, currentUser, getPermissions } = useApp();
  const perm = getPermissions("/dashboard/finance/expense");
  const fileRef = useRef<HTMLInputElement>(null);
  const isFinanceManager   = activeDesignation === 'Finance Manager';
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter      = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;

  const [search, setSearch]             = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [regionFilter, setRegionFilter] = useState('');
  const [dialog, setDialog]             = useState<"add" | "edit" | null>(null);
  const [form, setForm]                 = useState<FormState>(emptyForm());
  const [editId, setEditId]             = useState<number | null>(null);
  const [importOpen, setImportOpen]     = useState(false);
  const [importing, setImporting]       = useState(false);

  const lookups   = useLookups();
  const region    = isFinanceManager ? regionFilter : (activeRegionId ?? '');
  const apiStatus = statusFilter === "all" ? "" : statusFilter;

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["expenses", search, apiStatus, region, currentUser?.id, activeCompanyId],
    queryFn: () => expensesApi.list(search, apiStatus, region, currentUser?.id ?? 0, activeCompanyId ?? 0),
  });

  const { data: companies = [] } = useQuery({ queryKey: ["companies", region, currentUser?.id, companyFilter],  queryFn: () => companiesApi.list('', region, currentUser?.id ?? 0, companyFilter) });
  const { data: customers = [] } = useQuery({ queryKey: ["customers", region, companyFilter],  queryFn: () => customersApi.list('', region, companyFilter) });
  const { data: revCodes  = [] } = useQuery({ queryKey: ["rev_codes", "expense", companyFilter], queryFn: () => revCodesApi.list("", "expense", companyFilter) });
  const { data: employees = [] } = useQuery({ queryKey: ["employees", region, companyFilter],   queryFn: () => employeesApi.list('', region, 0, companyFilter) });

  const createMut = useMutation({
    mutationFn: (data: FormState) => expensesApi.create({ ...data, created_by: currentUser?.id, created_by_name: currentUser?.full_name }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); closeDialog(); toast({ title: "Expense added" }); },
    onError:   (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: Partial<Expense> }) => expensesApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); closeDialog(); toast({ title: "Expense updated" }); },
    onError:   (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: expensesApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["expenses"] }); toast({ title: "Expense deleted" }); },
    onError:   (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  function openAdd()  {
    setForm({ ...emptyForm(), region: activeRegionId ?? "" });
    setEditId(null);
    setDialog("add");
  }
  function openEdit(e: Expense) {
    setForm({ company_id: e.company_id, rev_code_id: e.rev_code_id, customer_id: e.customer_id,
              employee_id: e.employee_id, amount: e.amount, exp_date: e.exp_date, region: e.region ?? "", status: e.status });
    setEditId(e.id);
    setDialog("edit");
  }
  function closeDialog() { setDialog(null); setEditId(null); }

  function handleSave() {
    if (!form.company_id || !form.rev_code_id || !form.amount || !form.exp_date) {
      toast({ title: "Required fields missing", variant: "destructive" }); return;
    }
    if (dialog === "edit" && editId) updateMut.mutate({ id: editId, data: form });
    else createMut.mutate(form);
  }

  // ── Template download ─────────────────────────────────────────
  const handleDownloadTemplate = () => downloadTemplateWithDropdowns("expense_template.xlsx", "Expense", [
    { key: "Company",      dropdown: companies.map(c => c.name) },
    { key: "Expense Code", dropdown: revCodes.map(r => `${r.code} — ${r.description}`) },
    { key: "Customer",     label: "Customer (optional)", dropdown: customers.map(c => c.name) },
    { key: "Amount",       label: "Amount (number)" },
    { key: "Expense Date", label: "Expense Date (YYYY-MM-DD)" },
    { key: "Region",       dropdown: lookups?.regions ?? [] },
    { key: "Status",       dropdown: STATUSES },
  ]);

  // ── Export ────────────────────────────────────────────────────
  const buildExpenseRows = () => expenses.map(e => ({
    "Exp ID":       e.exp_id,
    "Company":      e.company_name ?? "",
    "Expense Code": e.expense_code ?? "",
    "Category":     e.category ?? "",
    "Customer":     e.customer_name ?? "",
    "Region":       e.region,
    "Date":         e.exp_date,
    "Amount":       e.amount,
    "Status":       e.status,
  }));
  const handleExportExcel = () => exportToExcel(`expenses_${region || "all"}_${new Date().toISOString().slice(0,10)}.xlsx`, buildExpenseRows());
  const handleExportPDF   = () => exportToPDF(`expenses_${region || "all"}_${new Date().toISOString().slice(0,10)}.pdf`, "Expenses", buildExpenseRows(), region ? `Region: ${region}` : undefined);

  // ── Import ─────────────────────────────────────────────────────
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const allRows = await parseExcelFile(file);
      // Skip any hint/description rows (rows where "Company" starts with "(")
      const rows = allRows.filter(r => !String(r["Company"] ?? "").startsWith("("));
      let created = 0;
      const errors: string[] = [];

      for (const row of rows) {
        const companyVal = String(row["Company"] ?? "").trim();
        // Dropdown value may be "EXP-001 — Description"; extract code before " — "
        const codeVal    = String(row["Expense Code"] ?? "").trim().split(" — ")[0].trim();

        const co = companies.find(c => c.name.toLowerCase() === companyVal.toLowerCase());
        const rc = revCodes.find(r => r.code.toLowerCase() === codeVal.toLowerCase());

        if (!co) { errors.push(`Company not found: "${companyVal}"`); continue; }
        if (!rc) { errors.push(`Expense code not found: "${codeVal}"`); continue; }

        const cuVal = String(row["Customer"] ?? "").trim();
        const cu    = cuVal ? customers.find(c => c.name.toLowerCase() === cuVal.toLowerCase()) : null;

        try {
          await expensesApi.create({
            company_id:  co.id,
            rev_code_id: rc.id,
            customer_id: cu?.id ?? null,
            amount:      parseFloat(String(row["Amount"] ?? "0").trim()) || 0,
            exp_date:    String(row["Expense Date"] ?? new Date().toISOString().slice(0, 10)).trim(),
            region:      String(row["Region"] ?? activeRegionId ?? "").trim(),
            status:      String(row["Status"] ?? "Pending").trim(),
          });
          created++;
        } catch {
          errors.push(`Save failed for company "${companyVal}"`);
        }
      }

      qc.invalidateQueries({ queryKey: ["expenses"] });
      const desc = errors.length
        ? `${created} created, ${errors.length} skipped — ${errors[0]}`
        : `${created} records created`;
      toast({ title: "Import complete", description: desc, variant: errors.length && !created ? "destructive" : "default" });
      if (errors.length) console.warn("Import errors:", errors);
      setImportOpen(false);
    } catch (err) {
      toast({ title: "Import failed", description: String(err), variant: "destructive" });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const selectedCode = revCodes.find(r => Number(r.id) === form.rev_code_id);
  const empExpense   = isEmployeeCode(selectedCode);

  const totalAmount   = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalPending  = expenses.filter(e => e.status === "Pending").reduce((s, e) => s + Number(e.amount), 0);
  const totalApproved = expenses.filter(e => e.status === "Approved" || e.status === "Paid").reduce((s, e) => s + Number(e.amount), 0);

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Expense</h1>
          <p className="text-muted-foreground text-sm">
            Expenses linked to revenue/expense codes{region ? ` · ${region} region` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isFinanceManager && (
            <Select value={regionFilter || "_all"} onValueChange={(v) => setRegionFilter(v === "_all" ? "" : v)}>
              <SelectTrigger className="h-8 w-36 text-xs">
                <SelectValue placeholder="All Regions" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="_all">All Regions</SelectItem>
                {["ME", "IND", "USA", "APAC"].map(r => (
                  <SelectItem key={r} value={r}>{r}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          {perm.can_create && (
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="w-4 h-4 mr-2" />Import
            </Button>
          )}
          <ExportDropdown
            onExcel={handleExportExcel}
            onPDF={handleExportPDF}
            disabled={expenses.length === 0}
          />
          {perm.can_create && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />New Expense</Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Expenses</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{expenses.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Amount</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{fmt(totalAmount)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Pending</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-yellow-600">{fmt(totalPending)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Approved / Paid</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{fmt(totalApproved)}</p></CardContent></Card>
      </div>

      {/* Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by ID, company or code…" value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm" />
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading…</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Exp ID</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Expense Code</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Customer / Employee</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {expenses.length === 0 ? (
                  <TableRow><TableCell colSpan={10} className="text-center py-8 text-muted-foreground">No expenses found</TableCell></TableRow>
                ) : expenses.map(exp => (
                  <TableRow key={exp.id}>
                    <TableCell className="font-mono text-sm font-medium">{exp.exp_id}</TableCell>
                    <TableCell>{exp.company_name}</TableCell>
                    <TableCell><Badge variant="outline">{exp.expense_code}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{exp.category}</Badge></TableCell>
                    <TableCell>{exp.employee_name ?? exp.customer_name ?? "—"}</TableCell>
                    <TableCell>{exp.region || "—"}</TableCell>
                    <TableCell>{exp.exp_date}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{fmt(Number(exp.amount))}</TableCell>
                    <TableCell><Badge className={statusColor(exp.status)}>{exp.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {perm.can_update && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(exp)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && (
                          <Button variant="ghost" size="icon" onClick={() => { if (confirm("Delete this expense?")) deleteMut.mutate(exp.id); }}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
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

      {/* ── Import Dialog ──────────────────────────────────────── */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import Expenses</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border p-4 space-y-2 bg-muted/30">
              <p className="text-sm font-medium">Step 1 — Download the template</p>
              <p className="text-xs text-muted-foreground">
                Company must match exactly. Expense Code must match a code in the master (e.g. EXP-001).
              </p>
              <Button variant="outline" size="sm" onClick={handleDownloadTemplate}>
                <FileSpreadsheet className="w-4 h-4 mr-2" />Download Template
              </Button>
            </div>
            <div className="rounded-lg border p-4 space-y-2">
              <p className="text-sm font-medium">Step 2 — Upload filled template</p>
              <p className="text-xs text-muted-foreground">Accepted: .xlsx or .xls</p>
              <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportFile} />
              <Button variant="outline" size="sm" disabled={importing} onClick={() => fileRef.current?.click()}>
                <Upload className="w-4 h-4 mr-2" />{importing ? "Importing…" : "Choose File & Import"}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Dialog */}
      <Dialog open={!!dialog} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog === "edit" ? "Edit Expense" : "New Expense"}</DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-4 py-2">

            <div className="space-y-1">
              <Label>Company *</Label>
              <Select
                value={form.company_id ? String(form.company_id) : undefined}
                onValueChange={v => setForm(f => ({ ...f, company_id: Number(v) }))}
              >
                <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                <SelectContent>
                  {companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Expense Code *</Label>
              <Select
                value={form.rev_code_id ? String(form.rev_code_id) : undefined}
                onValueChange={v => setForm(f => ({ ...f, rev_code_id: Number(v), customer_id: null, employee_id: null }))}
              >
                <SelectTrigger><SelectValue placeholder="Select code" /></SelectTrigger>
                <SelectContent>
                  {revCodes.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.code} — {r.description}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              {empExpense ? (
                <>
                  <Label>Employee *</Label>
                  <Select
                    value={form.employee_id ? String(form.employee_id) : "none"}
                    onValueChange={v => setForm(f => ({ ...f, employee_id: v === "none" ? null : Number(v), customer_id: null }))}
                  >
                    <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {employees.filter(e => Number(e.active) === 1).map(e => (
                        <SelectItem key={e.id} value={String(e.id)}>{e.emp_code} — {e.name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </>
              ) : (
                <>
                  <Label>Customer</Label>
                  <Select
                    value={form.customer_id ? String(form.customer_id) : "none"}
                    onValueChange={v => setForm(f => ({ ...f, customer_id: v === "none" ? null : Number(v), employee_id: null }))}
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      {customers.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </>
              )}
            </div>

            <div className="space-y-1">
              <Label>Amount *</Label>
              <Input type="number" min={0} step={0.01} value={form.amount}
                onChange={e => setForm(f => ({ ...f, amount: parseFloat(e.target.value) || 0 }))} />
            </div>

            <div className="space-y-1">
              <Label>Expense Date *</Label>
              <Input type="date" value={form.exp_date}
                onChange={e => setForm(f => ({ ...f, exp_date: e.target.value }))} />
            </div>

            <div className="space-y-1">
              <Label>Region</Label>
              <Input value={form.region} placeholder="e.g. ME, USA, IND"
                onChange={e => setForm(f => ({ ...f, region: e.target.value }))} />
            </div>

            <div className="space-y-1 col-span-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

          </div>
          <DialogFooter>
            <Button variant="outline" onClick={closeDialog}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMut.isPending || updateMut.isPending}>
              {dialog === "edit" ? "Save Changes" : "Add Expense"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
