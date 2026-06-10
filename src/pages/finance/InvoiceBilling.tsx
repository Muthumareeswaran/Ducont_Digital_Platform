import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Eye, Pencil, Search, Trash2, Upload, FileSpreadsheet } from "lucide-react";
import { ExportDropdown } from "@/components/ExportDropdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { invoicesApi, companiesApi, customersApi, revCodesApi, type Invoice, type InvoiceLine } from "@/lib/api";
import { useToast } from "@/hooks/use-toast";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { exportToExcel, exportToPDF, downloadTemplateWithDropdowns, parseExcelFile } from "@/lib/exportUtils";

const fmt = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

const statusColor = (s: string) =>
  ({ paid: "bg-green-100 text-green-800", sent: "bg-blue-100 text-blue-800",
     draft: "bg-gray-100 text-gray-800", overdue: "bg-red-100 text-red-800" }[s?.toLowerCase()] ?? "bg-gray-100 text-gray-700");

const STATUSES = ["draft", "sent", "paid", "overdue"];


type LineForm = { rev_code_id: number; description: string; quantity: number; unit_price: number; amount: number };
type InvoiceForm = {
  company_id: number; customer_id: number; contract_id: number | null;
  contract_period: string;
  lob: string; invoice_date: string; due_date: string;
  currency: string; tax_amount: number; status: string;
  lines: LineForm[];
};

const emptyLine = (): LineForm => ({ rev_code_id: 0, description: "", quantity: 1, unit_price: 0, amount: 0 });
const emptyForm = (): InvoiceForm => ({
  company_id: 0, customer_id: 0, contract_id: null, contract_period: "",
  lob: "", invoice_date: new Date().toISOString().slice(0, 10),
  due_date: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  currency: "USD", tax_amount: 0, status: "draft",
  lines: [emptyLine()],
});

export default function InvoiceBilling() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, activeCompanyId, activeDesignation, currentUser, getPermissions } = useApp();
  const perm = getPermissions("/dashboard/finance/invoices");
  const lookups = useLookups();
  const fileRef = useRef<HTMLInputElement>(null);
  const isFinanceManager   = activeDesignation === 'Finance Manager';
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter      = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;

  const [search, setSearch]         = useState("");
  const [regionFilter, setRegionFilter] = useState('');
  const [viewId, setViewId]         = useState<number | null>(null);
  const [newOpen, setNewOpen]       = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting]   = useState(false);
  const [form, setForm]             = useState<InvoiceForm>(emptyForm());
  const [editId, setEditId]         = useState<number | null>(null);
  const [editForm, setEditForm]     = useState<InvoiceForm>(emptyForm());

  const region = isFinanceManager ? regionFilter : (activeRegionId ?? '');

  const { data = [], isLoading } = useQuery({
    queryKey: ["invoices", search, region, currentUser?.id, activeCompanyId],
    queryFn: () => invoicesApi.list(search, region, currentUser?.id ?? 0, activeCompanyId ?? 0),
  });

  const { data: viewInvoice, isLoading: viewLoading } = useQuery({
    queryKey: ["invoice", viewId],
    queryFn: () => invoicesApi.get(viewId!),
    enabled: viewId !== null,
  });

  const { data: companies = [] } = useQuery({ queryKey: ["companies", region, currentUser?.id, companyFilter], queryFn: () => companiesApi.list('', region, currentUser?.id ?? 0, companyFilter) });
  const { data: customers = [] } = useQuery({ queryKey: ["customers", region, companyFilter], queryFn: () => customersApi.list('', region, companyFilter) });
  const { data: revCodes  = [] } = useQuery({ queryKey: ["rev_codes", "revenue", companyFilter], queryFn: () => revCodesApi.list("", "revenue", companyFilter) });

  const createMut = useMutation({
    mutationFn: (data: InvoiceForm) => {
      const total = data.lines.reduce((s, l) => s + l.amount, 0);
      return invoicesApi.create({ ...data, amount: total, created_by: currentUser?.id, created_by_name: currentUser?.full_name });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      setNewOpen(false);
      setForm(emptyForm());
      toast({ title: "Invoice created" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  // ── Template download ─────────────────────────────────────────
  const handleDownloadTemplate = () => downloadTemplateWithDropdowns("invoice_template.xlsx", "Invoice", [
    { key: "Company",         dropdown: companies.map(c => c.name) },
    { key: "Customer",        dropdown: customers.map(c => c.name) },
    { key: "LOB",             dropdown: lookups.lobs },
    { key: "Invoice Date",    label: "Invoice Date (YYYY-MM-DD)" },
    { key: "Due Date",        label: "Due Date (YYYY-MM-DD)" },
    { key: "Currency",        dropdown: lookups.currencies },
    { key: "Amount" },
    { key: "Tax Amount" },
    { key: "Status",          label: "Status (draft/sent/paid/overdue)", dropdown: STATUSES },
    { key: "Contract Period" },
  ]);

  // ── Export ────────────────────────────────────────────────────
  const buildInvoiceRows = () => data.map(inv => ({
    "Invoice No":      inv.invoice_no,
    "Customer":        inv.customer_name ?? "",
    "Company":         inv.company_name ?? "",
    "LOB":             inv.lob,
    "Invoice Date":    inv.invoice_date,
    "Due Date":        inv.due_date,
    "Currency":        inv.currency,
    "Amount":          inv.amount,
    "Tax Amount":      inv.tax_amount,
    "Status":          inv.status,
    "Contract Period": inv.contract_period ?? "",
  }));
  const handleExportExcel = () => exportToExcel(`invoices_${region || "all"}_${new Date().toISOString().slice(0,10)}.xlsx`, buildInvoiceRows());
  const handleExportPDF   = () => exportToPDF(`invoices_${region || "all"}_${new Date().toISOString().slice(0,10)}.pdf`, "Invoice & Billing", buildInvoiceRows(), region ? `Region: ${region}` : undefined);

  // ── Import ─────────────────────────────────────────────────────
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const allRows = await parseExcelFile(file);
      const rows = allRows.filter(r => !String(r["Company"] ?? "").startsWith("("));
      let created = 0;
      const errors: string[] = [];

      for (const row of rows) {
        const companyVal  = String(row["Company"] ?? "").trim();
        const customerVal = String(row["Customer"] ?? "").trim();

        const co = companies.find(c => c.name.toLowerCase() === companyVal.toLowerCase());
        const cu = customers.find(c => c.name.toLowerCase() === customerVal.toLowerCase());

        if (!co) { errors.push(`Company not found: "${companyVal}"`); continue; }
        if (!cu) { errors.push(`Customer not found: "${customerVal}"`); continue; }

        try {
          await invoicesApi.create({
            company_id:      co.id,
            customer_id:     cu.id,
            contract_id:     null,
            contract_period: String(row["Contract Period"] ?? "").trim(),
            lob:             String(row["LOB"] ?? "").trim(),
            invoice_date:    String(row["Invoice Date"] ?? new Date().toISOString().slice(0, 10)).trim(),
            due_date:        String(row["Due Date"] ?? new Date().toISOString().slice(0, 10)).trim(),
            currency:        String(row["Currency"] ?? "USD").trim(),
            amount:          parseFloat(String(row["Amount"] ?? "0").trim()) || 0,
            tax_amount:      parseFloat(String(row["Tax Amount"] ?? "0").trim()) || 0,
            status:          String(row["Status"] ?? "draft").trim(),
            lines:           [],
            created_by:      currentUser?.id,
            created_by_name: currentUser?.full_name,
          });
          created++;
        } catch {
          errors.push(`Save failed for customer "${customerVal}"`);
        }
      }

      qc.invalidateQueries({ queryKey: ["invoices"] });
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

  // ── Line helpers ──────────────────────────────────────────────
  const updateLine = (i: number, patch: Partial<LineForm>) => {
    setForm(f => {
      const lines = [...f.lines];
      lines[i] = { ...lines[i], ...patch };
      if ("quantity" in patch || "unit_price" in patch) {
        lines[i].amount = +(lines[i].quantity * lines[i].unit_price).toFixed(2);
      }
      return { ...f, lines };
    });
  };

  const setLineCode = (i: number, codeId: number) => {
    const rc = revCodes.find(r => r.id === codeId);
    updateLine(i, { rev_code_id: codeId, description: rc?.description ?? "" });
    if (rc?.contract_period && !form.contract_period) {
      setForm(f => ({ ...f, contract_period: rc.contract_period ?? "" }));
    }
  };

  const addLine    = () => setForm(f => ({ ...f, lines: [...f.lines, emptyLine()] }));
  const removeLine = (i: number) => setForm(f => ({ ...f, lines: f.lines.filter((_, idx) => idx !== i) }));

  const subtotal   = form.lines.reduce((s, l) => s + l.amount, 0);
  const grandTotal = subtotal + Number(form.tax_amount);

  // ── Edit invoice ──────────────────────────────────────────────
  const { data: editInvoice } = useQuery({
    queryKey: ["invoice", editId],
    queryFn: () => invoicesApi.get(editId!),
    enabled: editId !== null,
  });

  useEffect(() => {
    if (!editInvoice) return;
    setEditForm({
      company_id:      editInvoice.company_id,
      customer_id:     editInvoice.customer_id,
      contract_id:     editInvoice.contract_id,
      contract_period: editInvoice.contract_period ?? "",
      lob:             editInvoice.lob,
      invoice_date:    editInvoice.invoice_date,
      due_date:        editInvoice.due_date,
      currency:        editInvoice.currency,
      tax_amount:      Number(editInvoice.tax_amount ?? 0),
      status:          editInvoice.status,
      lines: editInvoice.lines?.length
        ? editInvoice.lines.map(l => ({
            rev_code_id: l.rev_code_id ?? 0,
            description: l.description || l.code_description || "",
            quantity:    Number(l.quantity),
            unit_price:  Number(l.unit_price),
            amount:      Number(l.amount),
          }))
        : [emptyLine()],
    });
  }, [editInvoice]);

  const updateEditLine = (i: number, patch: Partial<LineForm>) => {
    setEditForm(f => {
      const lines = [...f.lines];
      lines[i] = { ...lines[i], ...patch };
      if ("quantity" in patch || "unit_price" in patch) {
        lines[i].amount = +(lines[i].quantity * lines[i].unit_price).toFixed(2);
      }
      return { ...f, lines };
    });
  };

  const setEditLineCode = (i: number, codeId: number) => {
    const rc = revCodes.find(r => r.id === codeId);
    updateEditLine(i, { rev_code_id: codeId, description: rc?.description ?? "" });
    if (rc?.contract_period && !editForm.contract_period) {
      setEditForm(f => ({ ...f, contract_period: rc.contract_period ?? "" }));
    }
  };

  const updateMut = useMutation({
    mutationFn: () => {
      const total = editForm.lines.reduce((s, l) => s + l.amount, 0);
      return invoicesApi.update(editId!, { ...editForm, amount: total });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["invoice", editId] });
      setEditId(null);
      toast({ title: "Invoice updated" });
    },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const editSubtotal   = editForm.lines.reduce((s, l) => s + l.amount, 0);
  const editGrandTotal = editSubtotal + Number(editForm.tax_amount);

  const handleEditSave = () => {
    if (!editForm.company_id || !editForm.customer_id || !editForm.lob || !editForm.invoice_date || !editForm.due_date) {
      toast({ title: "Please fill all required fields", variant: "destructive" }); return;
    }
    updateMut.mutate();
  };

  const handleSave = () => {
    if (!form.company_id || !form.customer_id || !form.lob || !form.invoice_date || !form.due_date) {
      toast({ title: "Please fill all required fields", variant: "destructive" }); return;
    }
    if (form.lines.every(l => !l.rev_code_id)) {
      toast({ title: "Add at least one line item", variant: "destructive" }); return;
    }
    createMut.mutate(form);
  };

  const totalPaid    = data.filter(i => i.status?.toLowerCase() === "paid").reduce((s, i) => s + Number(i.amount), 0);
  const totalPending = data.filter(i => i.status?.toLowerCase() !== "paid").reduce((s, i) => s + Number(i.amount), 0);

  return (
    <div className="p-6 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Invoice & Billing</h1>
          <p className="text-muted-foreground text-sm">
            Client invoices by LOB and revenue code{region ? ` · ${region} region` : ""}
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
            disabled={data.length === 0}
          />
          {perm.can_create && (
            <Button size="sm" onClick={() => { setForm(emptyForm()); setNewOpen(true); }}>
              <Plus className="w-4 h-4 mr-2" />New Invoice
            </Button>
          )}
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Invoices</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Collected</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{fmt(totalPaid)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Pending</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-orange-600">{fmt(totalPending)}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Overdue</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-red-600">{data.filter(i => i.status?.toLowerCase() === "overdue").length}</p></CardContent></Card>
      </div>

      {/* Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by invoice no or customer..." value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice No</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>LOB</TableHead>
                  <TableHead>Invoice Date</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.length === 0 ? (
                  <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No invoices found</TableCell></TableRow>
                ) : data.map(inv => (
                  <TableRow key={inv.id}>
                    <TableCell className="font-mono text-sm font-medium">{inv.invoice_no}</TableCell>
                    <TableCell>{inv.customer_name}</TableCell>
                    <TableCell><Badge variant="outline">{inv.company_name}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{inv.lob}</Badge></TableCell>
                    <TableCell>{inv.invoice_date}</TableCell>
                    <TableCell>{inv.due_date}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{fmt(Number(inv.amount))}</TableCell>
                    <TableCell><Badge className={statusColor(inv.status)}>{inv.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {(isFinanceManager || isFinanceExecutive) && perm.can_update && (
                          <Button variant="ghost" size="icon" onClick={() => setEditId(inv.id)}>
                            <Pencil className="w-4 h-4" />
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" onClick={() => setViewId(inv.id)}><Eye className="w-4 h-4" /></Button>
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
            <DialogTitle>Import Invoices</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border p-4 space-y-2 bg-muted/30">
              <p className="text-sm font-medium">Step 1 — Download the template</p>
              <p className="text-xs text-muted-foreground">Fill in Company and Customer names exactly as they appear in the system.</p>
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

      {/* ── New Invoice Dialog ─────────────────────────────────── */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Invoice</DialogTitle>
            <p className="text-sm text-muted-foreground">Invoice number will be auto-generated on save</p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Row 1 */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Company *</Label>
                <Select value={form.company_id ? String(form.company_id) : undefined}
                  onValueChange={v => setForm(f => ({ ...f, company_id: Number(v) }))}>
                  <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                  <SelectContent>{companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Customer *</Label>
                <Select value={form.customer_id ? String(form.customer_id) : undefined}
                  onValueChange={v => setForm(f => ({ ...f, customer_id: Number(v) }))}>
                  <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
                  <SelectContent>{customers.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Contract Period <span className="text-muted-foreground">(optional)</span></Label>
                <Input
                  value={form.contract_period}
                  placeholder="Auto-filled from revenue code"
                  onChange={e => setForm(f => ({ ...f, contract_period: e.target.value }))}
                />
              </div>
            </div>

            {/* Row 2 */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>LOB *</Label>
                <Select value={form.lob || undefined} onValueChange={v => setForm(f => ({ ...f, lob: v }))}>
                  <SelectTrigger><SelectValue placeholder="Line of business" /></SelectTrigger>
                  <SelectContent>{lookups.lobs.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <Select value={form.currency} onValueChange={v => setForm(f => ({ ...f, currency: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={v => setForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            {/* Row 3 */}
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Invoice Date *</Label>
                <Input type="date" value={form.invoice_date} onChange={e => setForm(f => ({ ...f, invoice_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Due Date *</Label>
                <Input type="date" value={form.due_date} onChange={e => setForm(f => ({ ...f, due_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Tax Amount</Label>
                <Input type="number" min={0} step={0.01} value={form.tax_amount}
                  onChange={e => setForm(f => ({ ...f, tax_amount: parseFloat(e.target.value) || 0 }))} />
              </div>
            </div>

            <Separator />

            {/* Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Line Items</Label>
                <Button type="button" variant="outline" size="sm" onClick={addLine}>
                  <Plus className="w-4 h-4 mr-1" />Add Line
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[200px]">Revenue Code</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-20 text-right">Qty</TableHead>
                    <TableHead className="w-28 text-right">Unit Price</TableHead>
                    <TableHead className="w-28 text-right">Amount</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {form.lines.map((line, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <Select value={line.rev_code_id ? String(line.rev_code_id) : undefined}
                          onValueChange={v => setLineCode(i, Number(v))}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select code" /></SelectTrigger>
                          <SelectContent>{revCodes.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.code}</SelectItem>)}</SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm" value={line.description}
                          onChange={e => updateLine(i, { description: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm text-right" type="number" min={0} step={0.01} value={line.quantity}
                          onChange={e => updateLine(i, { quantity: parseFloat(e.target.value) || 0 })} />
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm text-right" type="number" min={0} step={0.01} value={line.unit_price}
                          onChange={e => updateLine(i, { unit_price: parseFloat(e.target.value) || 0 })} />
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium tabular-nums">{fmt(line.amount)}</TableCell>
                      <TableCell>
                        {form.lines.length > 1 && (
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => removeLine(i)}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {/* Totals */}
              <div className="flex justify-end gap-8 pr-10 text-sm pt-1">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums font-medium w-24 text-right">{fmt(subtotal)}</span>
              </div>
              <div className="flex justify-end gap-8 pr-10 text-sm">
                <span className="text-muted-foreground">Tax</span>
                <span className="tabular-nums font-medium w-24 text-right">{fmt(Number(form.tax_amount))}</span>
              </div>
              <div className="flex justify-end gap-8 pr-10 text-base font-bold border-t pt-2">
                <span>Total</span>
                <span className="tabular-nums w-24 text-right">{fmt(grandTotal)}</span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMut.isPending}>
              {createMut.isPending ? "Saving…" : "Create Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Invoice Dialog ───────────────────────────────── */}
      <Dialog open={editId !== null} onOpenChange={(open) => { if (!open) setEditId(null); }}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Invoice — {editInvoice?.invoice_no}</DialogTitle>
            <p className="text-sm text-muted-foreground">Update invoice details and line items</p>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Company *</Label>
                <Select value={editForm.company_id ? String(editForm.company_id) : undefined}
                  onValueChange={v => setEditForm(f => ({ ...f, company_id: Number(v) }))}>
                  <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                  <SelectContent>{companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Customer *</Label>
                <Select value={editForm.customer_id ? String(editForm.customer_id) : undefined}
                  onValueChange={v => setEditForm(f => ({ ...f, customer_id: Number(v) }))}>
                  <SelectTrigger><SelectValue placeholder="Select customer" /></SelectTrigger>
                  <SelectContent>{customers.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Contract Period <span className="text-muted-foreground">(optional)</span></Label>
                <Input value={editForm.contract_period} placeholder="e.g. Jan 2025 – Dec 2025"
                  onChange={e => setEditForm(f => ({ ...f, contract_period: e.target.value }))} />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>LOB *</Label>
                <Select value={editForm.lob || undefined} onValueChange={v => setEditForm(f => ({ ...f, lob: v }))}>
                  <SelectTrigger><SelectValue placeholder="Line of business" /></SelectTrigger>
                  <SelectContent>{lookups.lobs.map(l => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Currency</Label>
                <Select value={editForm.currency} onValueChange={v => setEditForm(f => ({ ...f, currency: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <Select value={editForm.status} onValueChange={v => setEditForm(f => ({ ...f, status: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map(s => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label>Invoice Date *</Label>
                <Input type="date" value={editForm.invoice_date} onChange={e => setEditForm(f => ({ ...f, invoice_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Due Date *</Label>
                <Input type="date" value={editForm.due_date} onChange={e => setEditForm(f => ({ ...f, due_date: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label>Tax Amount</Label>
                <Input type="number" min={0} step={0.01} value={editForm.tax_amount}
                  onChange={e => setEditForm(f => ({ ...f, tax_amount: parseFloat(e.target.value) || 0 }))} />
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-base font-semibold">Line Items</Label>
                <Button type="button" variant="outline" size="sm"
                  onClick={() => setEditForm(f => ({ ...f, lines: [...f.lines, emptyLine()] }))}>
                  <Plus className="w-4 h-4 mr-1" />Add Line
                </Button>
              </div>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[200px]">Revenue Code</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead className="w-20 text-right">Qty</TableHead>
                    <TableHead className="w-28 text-right">Unit Price</TableHead>
                    <TableHead className="w-28 text-right">Amount</TableHead>
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {editForm.lines.map((line, i) => (
                    <TableRow key={i}>
                      <TableCell>
                        <Select value={line.rev_code_id ? String(line.rev_code_id) : undefined}
                          onValueChange={v => setEditLineCode(i, Number(v))}>
                          <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select code" /></SelectTrigger>
                          <SelectContent>{revCodes.map(r => <SelectItem key={r.id} value={String(r.id)}>{r.code}</SelectItem>)}</SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm" value={line.description}
                          onChange={e => updateEditLine(i, { description: e.target.value })} />
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm text-right" type="number" min={0} step={0.01} value={line.quantity}
                          onChange={e => updateEditLine(i, { quantity: parseFloat(e.target.value) || 0 })} />
                      </TableCell>
                      <TableCell>
                        <Input className="h-8 text-sm text-right" type="number" min={0} step={0.01} value={line.unit_price}
                          onChange={e => updateEditLine(i, { unit_price: parseFloat(e.target.value) || 0 })} />
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium tabular-nums">{fmt(line.amount)}</TableCell>
                      <TableCell>
                        {editForm.lines.length > 1 && (
                          <Button variant="ghost" size="icon" className="h-8 w-8"
                            onClick={() => setEditForm(f => ({ ...f, lines: f.lines.filter((_, idx) => idx !== i) }))}>
                            <Trash2 className="w-4 h-4 text-destructive" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              <div className="flex justify-end gap-8 pr-10 text-sm pt-1">
                <span className="text-muted-foreground">Subtotal</span>
                <span className="tabular-nums font-medium w-24 text-right">{fmt(editSubtotal)}</span>
              </div>
              <div className="flex justify-end gap-8 pr-10 text-sm">
                <span className="text-muted-foreground">Tax</span>
                <span className="tabular-nums font-medium w-24 text-right">{fmt(Number(editForm.tax_amount))}</span>
              </div>
              <div className="flex justify-end gap-8 pr-10 text-base font-bold border-t pt-2">
                <span>Total</span>
                <span className="tabular-nums w-24 text-right">{fmt(editGrandTotal)}</span>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditId(null)}>Cancel</Button>
            <Button onClick={handleEditSave} disabled={updateMut.isPending}>
              {updateMut.isPending ? "Saving…" : "Update Invoice"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── View Invoice Dialog ────────────────────────────────── */}
      {viewId !== null && (
        <Dialog open={viewId !== null} onOpenChange={() => setViewId(null)}>
          <DialogContent className="sm:max-w-3xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-3">
                <span className="font-mono text-lg">
                  {viewLoading ? "Loading…" : viewInvoice?.invoice_no}
                </span>
                {viewInvoice && (
                  <Badge className={statusColor(viewInvoice.status)}>{viewInvoice.status}</Badge>
                )}
              </DialogTitle>
            </DialogHeader>

            {viewLoading ? (
              <div className="py-12 text-center text-muted-foreground text-sm">Loading invoice…</div>
            ) : viewInvoice ? (() => {
              const lines      = viewInvoice.lines ?? [];
              const subtotal   = lines.reduce((s, l) => s + Number(l.amount), 0);
              const taxAmt     = Number(viewInvoice.tax_amount ?? 0);
              const grandTotal = subtotal + taxAmt;
              return (
                <>
                  {/* ── Header info grid ── */}
                  <div className="grid grid-cols-3 gap-x-6 gap-y-3 text-sm bg-muted/30 rounded-lg p-4">
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Customer</p>
                      <p className="font-semibold">{viewInvoice.customer_name}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Company</p>
                      <p className="font-semibold">{viewInvoice.company_name}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">LOB</p>
                      <p className="font-semibold">{viewInvoice.lob}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Invoice Date</p>
                      <p className="font-semibold">{viewInvoice.invoice_date}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Due Date</p>
                      <p className="font-semibold">{viewInvoice.due_date}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Currency</p>
                      <p className="font-semibold">{viewInvoice.currency}</p>
                    </div>
                    {viewInvoice.contract_period && (
                      <div className="col-span-3">
                        <p className="text-[11px] text-muted-foreground uppercase tracking-wide mb-0.5">Contract Period</p>
                        <p className="font-semibold">{viewInvoice.contract_period}</p>
                      </div>
                    )}
                  </div>

                  <Separator />

                  {/* ── Line items ── */}
                  <div>
                    <p className="text-sm font-semibold mb-2">Line Items</p>
                    {lines.length > 0 ? (
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/40">
                            <TableHead className="w-8 text-center">#</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Revenue Code</TableHead>
                            <TableHead className="text-right w-16">Qty</TableHead>
                            <TableHead className="text-right w-28">Unit Price</TableHead>
                            <TableHead className="text-right w-28">Amount</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {lines.map((line: InvoiceLine, i: number) => (
                            <TableRow key={i} className="hover:bg-muted/20">
                              <TableCell className="text-center text-xs text-muted-foreground">{i + 1}</TableCell>
                              <TableCell className="text-sm">{line.description || line.code_description || "—"}</TableCell>
                              <TableCell className="text-xs text-muted-foreground font-mono">
                                {line.code_description && line.code_description !== line.description
                                  ? line.code_description
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">{line.quantity}</TableCell>
                              <TableCell className="text-right tabular-nums">{fmt(Number(line.unit_price))}</TableCell>
                              <TableCell className="text-right tabular-nums font-medium">{fmt(Number(line.amount))}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    ) : (
                      <p className="text-sm text-muted-foreground text-center py-6 bg-muted/20 rounded-lg">
                        No line items recorded for this invoice
                      </p>
                    )}
                  </div>

                  {/* ── Totals block ── */}
                  <div className="flex justify-end">
                    <div className="w-72 border rounded-lg overflow-hidden text-sm">
                      <div className="flex justify-between px-4 py-2.5 bg-muted/20">
                        <span className="text-muted-foreground">Subtotal</span>
                        <span className="tabular-nums font-medium">{fmt(subtotal)}</span>
                      </div>
                      <div className="flex justify-between px-4 py-2.5 border-t">
                        <span className="text-muted-foreground">Tax Amount</span>
                        <span className="tabular-nums font-medium">{taxAmt > 0 ? fmt(taxAmt) : "—"}</span>
                      </div>
                      <div className="flex justify-between px-4 py-3 border-t bg-primary/5 font-bold text-base">
                        <span>Grand Total</span>
                        <span className="tabular-nums">{fmt(grandTotal || Number(viewInvoice.amount))}</span>
                      </div>
                    </div>
                  </div>
                </>
              );
            })() : (
              <p className="text-sm text-muted-foreground text-center py-6">Invoice not found</p>
            )}

            <DialogFooter>
              <Button variant="outline" onClick={() => setViewId(null)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
