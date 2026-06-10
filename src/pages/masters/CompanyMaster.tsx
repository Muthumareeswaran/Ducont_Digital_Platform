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
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { companiesApi, type Company } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { useToast } from "@/hooks/use-toast";

type FormData = {
  code: string;
  name: string;
  lob: string;
  country: string;
  region: string;
  transaction_currency: string;
  reporting_currency: string;
  active: number;
};

const emptyForm: FormData = {
  code: "", name: "", lob: "", country: "", region: "",
  transaction_currency: "", reporting_currency: "USD", active: 1,
};

export default function CompanyMaster({ readOnly = false, fullAccess = false }: { readOnly?: boolean; fullAccess?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, getPermissions, currentUser, activeDesignation, activeCompanyId } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const companyFilter = isFinanceExecutive ? (activeCompanyId ?? 0) : 0;
  const lookups = useLookups();
  const basePerm = getPermissions("/dashboard/masters/company");
  const perm = fullAccess
    ? { can_read: true, can_create: true, can_update: true, can_delete: true }
    : basePerm;
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data = [], isLoading } = useQuery({
    queryKey: ["companies", search, activeRegionId, currentUser?.id, companyFilter],
    queryFn: () => companiesApi.list(search, activeRegionId ?? '', currentUser?.id ?? 0, companyFilter),
  });

  const createMutation = useMutation({
    mutationFn: (d: Omit<Company, "id">) => companiesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); setOpen(false); toast({ title: "Company created successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to create company", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Company> }) => companiesApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); setOpen(false); toast({ title: "Company updated successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to update company", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => companiesApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); toast({ title: "Company deleted" }); },
    onError: (e: Error) => toast({ title: "Failed to delete company", description: e.message, variant: "destructive" }),
  });

  useEffect(() => {
    if (!open || editing) return;
    companiesApi.nextCode(form.name, form.lob, form.region).then(({ code }) => {
      setForm((prev) => ({ ...prev, code }));
    }).catch(() => {});
  }, [open, editing, form.name, form.lob, form.region]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (c: Company) => {
    setEditing(c);
    setForm({
      code: c.code, name: c.name, lob: c.lob ?? "", country: c.country, region: c.region,
      transaction_currency: c.transaction_currency, reporting_currency: c.reporting_currency,
      active: c.active,
    });
    setOpen(true);
  };

  const handleSave = () => {
    if (editing) {
      updateMutation.mutate({ id: editing.id, d: form });
    } else {
      createMutation.mutate(form as Omit<Company, "id">);
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Company Master</h1>
          <p className="text-muted-foreground text-sm">Manage companies, currencies and business regions</p>
          <Badge variant="outline" className="mt-1 text-xs border-blue-400 text-blue-700">{activeRegionId ? `${activeRegionId} only` : "All Regions"}</Badge>
        </div>
        <div className="flex gap-2">
          {perm.can_read && data.length > 0 && (
            <ExportDropdown
              onExcel={() => exportToExcel("companies_export.xlsx", data.map(({ id: _id, ...r }) => r))}
              onPDF={() => exportToPDF("companies_export.pdf", "Company Master", data.map(({ id: _id, ...r }) => r))}
            />
          )}
          {perm.can_create && !readOnly && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add Company</Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Companies</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{data.filter((c) => c.active).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Regions</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(data.map((c) => c.region)).size}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Countries</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(data.map((c) => c.country)).size}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, code or region..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-sm"
            />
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
                  <TableHead>Company Name</TableHead>
                  <TableHead>Country</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Txn Currency</TableHead>
                  <TableHead>Reporting Currency</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                      <p className="font-medium">No companies found</p>
                      <p className="text-xs mt-1">Add a company to get started</p>
                    </TableCell>
                  </TableRow>
                ) : data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-sm">{c.code}</TableCell>
                    <TableCell className="font-medium">{c.name}</TableCell>
                    <TableCell>{c.country}</TableCell>
                    <TableCell><Badge variant="outline">{c.region}</Badge></TableCell>
                    <TableCell>{c.transaction_currency}</TableCell>
                    <TableCell>{c.reporting_currency}</TableCell>
                    <TableCell>
                      <Badge className={c.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                        {c.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        {perm.can_update && !readOnly && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && !readOnly && (
                          <Button
                            variant="ghost" size="icon" className="text-destructive"
                            onClick={() => { if (confirm("Delete this company?")) deleteMutation.mutate(c.id); }}
                          ><Trash2 className="w-4 h-4" /></Button>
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
          <DialogHeader>
            <DialogTitle>{editing ? "Edit Company" : "Add Company"}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Company Code</Label>
                <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="Auto-generating…" />
                {!editing && <p className="text-xs text-muted-foreground">Auto-generated · you can override</p>}
              </div>
              <div className="space-y-1">
                <Label>Company Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="FSM Global (ME)" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Line of Business</Label>
                <Select value={form.lob} onValueChange={(v) => setForm({ ...form, lob: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.lobs.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Business Region</Label>
                <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.regions.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Country</Label>
              <Select value={form.country} onValueChange={(v) => setForm({ ...form, country: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{lookups.countries.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Transaction Currency</Label>
                <Select value={form.transaction_currency} onValueChange={(v) => setForm({ ...form, transaction_currency: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Reporting Currency</Label>
                <Select value={form.reporting_currency} onValueChange={(v) => setForm({ ...form, reporting_currency: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            {editing && (
              <div className="space-y-1">
                <Label>Status</Label>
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
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Add Company"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MassUploadModal
        module="companies"
        open={massUpload}
        onClose={() => setMassUpload(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["companies"] })}
      />
    </div>
  );
}
