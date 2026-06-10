import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Upload, Eye, Globe } from "lucide-react";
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
import { customersApi, companiesApi, type Customer } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { useToast } from "@/hooks/use-toast";

type FormData = Omit<Customer, "id" | "company_name">;

const emptyForm: FormData = { code: "", name: "", company_id: null, industry: "", country: "", region: "", active: 1 };

export default function CustomerMaster({ readOnly = false, fullAccess = false }: { readOnly?: boolean; fullAccess?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, getPermissions, activeDesignation, activeCompanyId } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;
  const basePerm = getPermissions("/dashboard/masters/customer");
  const perm = fullAccess
    ? { can_read: true, can_create: true, can_update: true, can_delete: true }
    : basePerm;
  const lookups = useLookups();
  const [search, setSearch] = useState("");
  const [filterCompany, setFilterCompany] = useState<number | "all">("all");
  const [open, setOpen] = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data: allCompanies = [] } = useQuery({
    queryKey: ["companies", activeRegionId, companyFilter],
    queryFn: () => companiesApi.list("", activeRegionId ?? "", 0, companyFilter),
  });

  const { data = [], isLoading } = useQuery({
    queryKey: ["customers", search, activeRegionId, companyFilter],
    queryFn: () => customersApi.list(search, activeRegionId ?? '', companyFilter),
  });

  const filtered = filterCompany === "all" ? data : data.filter((c) => Number(c.company_id) === filterCompany);

  const createMutation = useMutation({
    mutationFn: (d: FormData) => customersApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["customers"] }); setOpen(false); toast({ title: "Customer created successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to create customer", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Customer> }) => customersApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["customers"] }); setOpen(false); toast({ title: "Customer updated successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to update customer", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => customersApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["customers"] }); toast({ title: "Customer deleted" }); },
    onError: (e: Error) => toast({ title: "Failed to delete customer", description: e.message, variant: "destructive" }),
  });

  useEffect(() => { setFilterCompany("all"); }, [activeRegionId]);

  useEffect(() => {
    if (!open || editing) return;
    customersApi.nextCode().then(({ code }) => {
      setForm((prev) => ({ ...prev, code }));
    }).catch(() => {});
  }, [open, editing]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({ code: c.code, name: c.name, company_id: c.company_id, industry: c.industry, country: c.country, region: c.region, active: c.active });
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
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Customer Master</h1>
            <p className="text-muted-foreground text-sm">Manage customers across all companies and regions</p>
          </div>
          {activeRegionId && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium border border-blue-100 dark:border-blue-800">
              <Globe className="w-3 h-3" />{activeRegionId} only
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {perm.can_read && filtered.length > 0 && (
            <ExportDropdown
              onExcel={() => exportToExcel("customers_export.xlsx", filtered.map(({ id: _id, ...r }) => r))}
              onPDF={() => exportToPDF("customers_export.pdf", "Customer Master", filtered.map(({ id: _id, ...r }) => r))}
            />
          )}
          {perm.can_create && !readOnly && (
            <Button size="sm" variant="outline" onClick={() => setMassUpload(true)}><Upload className="w-4 h-4 mr-2" />Mass Upload</Button>
          )}
          {perm.can_create && !readOnly && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add Customer</Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Customers</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Companies</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(data.map((c) => c.company_id).filter(Boolean)).size}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.filter((c) => c.active).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Industries</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(data.map((c) => c.industry).filter(Boolean)).size}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by name, code or industry..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            {!isFinanceExecutive && (
              <Select value={filterCompany === "all" ? "all" : String(filterCompany)} onValueChange={(v) => setFilterCompany(v === "all" ? "all" : +v)}>
                <SelectTrigger className="w-44"><SelectValue placeholder="All Companies" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Companies</SelectItem>
                  {allCompanies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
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
                  <TableHead>Code</TableHead>
                  <TableHead>Customer Name</TableHead>
                  <TableHead>Industry</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                      <p className="font-medium">No customers found</p>
                      <p className="text-xs mt-1">Add a customer to get started</p>
                    </TableCell>
                  </TableRow>
                ) : filtered.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-sm">{c.code}</TableCell>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{c.industry}</TableCell>
                    <TableCell>{c.country}</TableCell>
                    <TableCell><Badge variant="outline">{c.region}</Badge></TableCell>
                    <TableCell>
                      <Badge className={c.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                        {c.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {perm.can_update && !readOnly && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && !readOnly && (
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (confirm("Delete this customer?")) deleteMutation.mutate(c.id); }}><Trash2 className="w-4 h-4" /></Button>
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
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>{editing ? "Edit Customer" : "Add Customer"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Customer Code</Label>
                <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Auto-generating…" />
                {!editing && <p className="text-xs text-muted-foreground">Auto-generated · you can override</p>}
              </div>
              <div className="space-y-1"><Label>Customer Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label>Company <span className="text-muted-foreground text-xs">(optional)</span></Label>
              <Select value={form.company_id ? String(form.company_id) : "none"} onValueChange={(v) => setForm({ ...form, company_id: v === "none" ? null : +v })}>
                <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {allCompanies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.code} — {c.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Industry</Label>
                <Select value={form.industry} onValueChange={(v) => setForm({ ...form, industry: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Country</Label>
                <Select value={form.country} onValueChange={(v) => setForm({ ...form, country: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Region</Label>
              <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{lookups.regions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
              </Select>
            </div>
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
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Add Customer"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MassUploadModal
        module="customers"
        open={massUpload}
        onClose={() => setMassUpload(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["customers"] })}
      />
    </div>
  );
}
