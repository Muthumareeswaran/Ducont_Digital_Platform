import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Upload } from "lucide-react";
import MassUploadModal from "@/components/MassUploadModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { revCodesApi, employeesApi, companiesApi, type RevCode } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useToast } from "@/hooks/use-toast";

const REVENUE_CATEGORIES = ["Revenue"];
const EXPENSE_CATEGORIES = ["Cost of Sales", "SG&A", "Functional Cost", "Manpower Cost", "Project Cost", "Other"];
const COST_TYPES = ["Direct", "Allocated", "N/A"];

type CodeForm = {
  emp_id: number | null;
  com_id: number | null;
  description: string;
  type: "revenue" | "expense";
  category: string;
  contract_period: string;
  cost_type: string;
  active: number;
};

const emptyForm = (type: "revenue" | "expense"): CodeForm => ({
  emp_id: null, com_id: null, description: "",
  type, category: "", contract_period: "", cost_type: "N/A", active: 1,
});

export default function RevenueExpenseMaster() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, getPermissions, activeDesignation, activeCompanyId } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;
  const basePerm = getPermissions("/dashboard/masters/revenue-expense");
  const perm = isFinanceExecutive
    ? { can_read: true, can_create: true, can_update: true, can_delete: true }
    : basePerm;

  const [search, setSearch]     = useState("");
  const [open, setOpen]         = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing]   = useState<RevCode | null>(null);
  const [form, setForm]         = useState<CodeForm>(emptyForm("revenue"));

  const { data = [], isLoading } = useQuery({
    queryKey: ["rev_codes", search, companyFilter],
    queryFn: () => revCodesApi.list(search, '', companyFilter),
  });

  const { data: employees = [] } = useQuery({ queryKey: ["employees", activeRegionId, companyFilter], queryFn: () => employeesApi.list('', activeRegionId ?? '', 0, companyFilter) });
  const { data: companies  = [] } = useQuery({ queryKey: ["companies", activeRegionId, companyFilter], queryFn: () => companiesApi.list('', activeRegionId ?? '', 0, companyFilter) });

  const revenue = data.filter(d => d.type === "revenue");
  const expense = data.filter(d => d.type === "expense");

  const createMut = useMutation({
    mutationFn: (d: CodeForm) => revCodesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rev_codes"] }); setOpen(false); toast({ title: "Code added" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<RevCode> }) => revCodesApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rev_codes"] }); setOpen(false); toast({ title: "Code updated" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMut = useMutation({
    mutationFn: revCodesApi.remove,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["rev_codes"] }); toast({ title: "Code deleted" }); },
    onError: (e: Error) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const openAdd  = (type: "revenue" | "expense") => { setEditing(null); setForm(emptyForm(type)); setOpen(true); };
  const openEdit = (r: RevCode) => {
    setEditing(r);
    setForm({
      emp_id: r.emp_id, com_id: r.com_id,
      description: r.description, type: r.type,
      category: r.category, contract_period: r.contract_period ?? "",
      cost_type: r.cost_type, active: r.active,
    });
    setOpen(true);
  };

  const handleSave = () => {
    if (!form.description.trim()) {
      toast({ title: "Description is required", variant: "destructive" }); return;
    }
    if (!form.category) {
      toast({ title: "Category is required", variant: "destructive" }); return;
    }
    if (editing) updateMut.mutate({ id: editing.id, d: form });
    else createMut.mutate(form);
  };

  const categories = form.type === "revenue" ? REVENUE_CATEGORIES : EXPENSE_CATEGORIES;

  const renderRows = (rows: RevCode[]) =>
    rows.length === 0 ? (
      <TableRow><TableCell colSpan={7} className="text-center py-8 text-muted-foreground">No codes found</TableCell></TableRow>
    ) : rows.map(r => (
      <TableRow key={r.id}>
        <TableCell className="font-mono text-sm font-medium">{r.code}</TableCell>
        <TableCell>{r.description}</TableCell>
        <TableCell><Badge variant="outline">{r.category}</Badge></TableCell>
        <TableCell>
          <Badge className={r.cost_type === "Direct" ? "bg-blue-100 text-blue-800" : r.cost_type === "Allocated" ? "bg-purple-100 text-purple-800" : "bg-gray-100 text-gray-700"}>
            {r.cost_type}
          </Badge>
        </TableCell>
        <TableCell className="text-sm text-muted-foreground">{r.contract_period || "—"}</TableCell>
        <TableCell>
          <Badge className={r.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
            {r.active ? "Active" : "Inactive"}
          </Badge>
        </TableCell>
        <TableCell className="text-right">
          <div className="flex justify-end gap-2">
            {perm.can_update && (
              <Button variant="ghost" size="icon" onClick={() => openEdit(r)}><Pencil className="w-4 h-4" /></Button>
            )}
            {perm.can_delete && (
              <Button variant="ghost" size="icon" className="text-destructive"
                onClick={() => { if (confirm("Delete this code?")) deleteMut.mutate(r.id); }}>
                <Trash2 className="w-4 h-4" />
              </Button>
            )}
          </div>
        </TableCell>
      </TableRow>
    ));

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Revenue & Expense Master</h1>
          <p className="text-muted-foreground text-sm">Manage P&L line item codes for reporting</p>
        </div>
        {perm.can_create && (
          <Button size="sm" variant="outline" onClick={() => setMassUpload(true)}>
            <Upload className="w-4 h-4 mr-2" />Mass Upload
          </Button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Revenue Codes</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{revenue.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Expense Codes</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-red-600">{expense.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Codes</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.filter(d => d.active).length}</p></CardContent></Card>
      </div>

      {/* Search */}
      <div className="flex items-center gap-3">
        <Search className="w-4 h-4 text-muted-foreground" />
        <Input placeholder="Search codes or descriptions..." value={search} onChange={e => setSearch(e.target.value)} className="max-w-sm" />
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
      ) : (
        <Tabs defaultValue="revenue">
          <TabsList>
            <TabsTrigger value="revenue">Revenue Codes ({revenue.length})</TabsTrigger>
            <TabsTrigger value="expense">Expense Codes ({expense.length})</TabsTrigger>
          </TabsList>

          {(["revenue", "expense"] as const).map(tab => (
            <TabsContent key={tab} value={tab}>
              <Card>
                <CardHeader className="pb-3 flex flex-row items-center justify-between">
                  <CardTitle className="text-base capitalize">{tab} Codes</CardTitle>
                  {perm.can_create && (
                    <Button size="sm" onClick={() => openAdd(tab)}>
                      <Plus className="w-4 h-4 mr-2" />Add {tab === "revenue" ? "Revenue" : "Expense"} Code
                    </Button>
                  )}
                </CardHeader>
                <CardContent className="p-0">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Code</TableHead>
                        <TableHead>Description</TableHead>
                        <TableHead>Category</TableHead>
                        <TableHead>Cost Type</TableHead>
                        <TableHead>Contract Period</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>{renderRows(tab === "revenue" ? revenue : expense)}</TableBody>
                  </Table>
                </CardContent>
              </Card>
            </TabsContent>
          ))}
        </Tabs>
      )}

      {/* Add / Edit Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {editing ? "Edit Code" : `Add ${form.type === "revenue" ? "Revenue" : "Expense"} Code`}
            </DialogTitle>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-3 py-2">

            <div className="space-y-1">
              <Label>Code</Label>
              <div className="flex h-9 items-center rounded-md border bg-muted px-3 text-sm text-muted-foreground font-mono">
                {editing ? editing.code : `Auto-generated (${form.type === "revenue" ? "REV-XXX" : "EXP-XXX"})`}
              </div>
            </div>

            <div className="space-y-1">
              <Label>Category *</Label>
              <Select
                value={form.category !== "" ? form.category : undefined}
                onValueChange={v => setForm(f => ({ ...f, category: v }))}
              >
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>{categories.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div className="space-y-1 col-span-2">
              <Label>Description *</Label>
              <Input value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} />
            </div>

            <div className="space-y-1">
              <Label>Cost Type</Label>
              <Select value={form.cost_type} onValueChange={v => setForm(f => ({ ...f, cost_type: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{COST_TYPES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Contract Period <span className="text-muted-foreground">(optional)</span></Label>
              <Input value={form.contract_period} placeholder="e.g. 12 months"
                onChange={e => setForm(f => ({ ...f, contract_period: e.target.value }))} />
            </div>

            <div className="space-y-1">
              <Label>Employee <span className="text-muted-foreground">(optional)</span></Label>
              <Select
                value={form.emp_id ? String(form.emp_id) : "none"}
                onValueChange={v => setForm(f => ({ ...f, emp_id: v === "none" ? null : Number(v) }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {employees.map(e => <SelectItem key={e.id} value={String(e.id)}>{e.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label>Company <span className="text-muted-foreground">(optional)</span></Label>
              <Select
                value={form.com_id ? String(form.com_id) : "none"}
                onValueChange={v => setForm(f => ({ ...f, com_id: v === "none" ? null : Number(v) }))}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {companies.map(c => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-3 col-span-2 pt-1">
              <Switch
                checked={!!form.active}
                onCheckedChange={v => setForm(f => ({ ...f, active: v ? 1 : 0 }))}
              />
              <Label>Active</Label>
            </div>

          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMut.isPending || updateMut.isPending}>
              {editing ? "Save Changes" : "Add Code"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MassUploadModal
        module="rev_codes"
        open={massUpload}
        onClose={() => setMassUpload(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["rev_codes"] })}
      />
    </div>
  );
}
