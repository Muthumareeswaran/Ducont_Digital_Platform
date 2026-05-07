import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Upload, Download, Globe } from "lucide-react";
import MassUploadModal from "@/components/MassUploadModal";
import * as XLSX from "xlsx";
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

const REGIONS = ["IND", "UAE", "SGP", "USA"];
const CURRENCIES = ["USD", "AED", "INR", "SGD", "EUR", "GBP"];
const COUNTRIES = ["UAE", "USA", "India", "Singapore", "UK"];
const LOBS = ["Consulting", "Products", "Service", "FSM"];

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

export default function CompanyMaster() {
  const qc = useQueryClient();
  const { getPermissions, activeRegion } = useApp();
  const perm = getPermissions("/dashboard/masters/company");
  const activeRegionId = activeRegion?.id ?? '';
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing] = useState<Company | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data = [], isLoading } = useQuery({
    queryKey: ["companies", search, activeRegionId],
    queryFn: () => companiesApi.list(search, activeRegionId),
  });

  const createMutation = useMutation({
    mutationFn: (d: Omit<Company, "id">) => companiesApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); setOpen(false); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Company> }) => companiesApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["companies"] }); setOpen(false); },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => companiesApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["companies"] }),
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
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Company Master</h1>
            <p className="text-muted-foreground text-sm">Manage companies, currencies and business regions</p>
          </div>
          {activeRegionId && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium border border-blue-100 dark:border-blue-800">
              <Globe className="w-3 h-3" />{activeRegionId} only
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {perm.can_read && data.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => {
              const ws = XLSX.utils.json_to_sheet(data.map(({ id: _id, ...r }) => r));
              const wb = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wb, ws, "Companies");
              XLSX.writeFile(wb, "companies_export.xlsx");
            }}><Download className="w-4 h-4 mr-2" />Export</Button>
          )}
          {perm.can_create && (
            <Button size="sm" variant="outline" onClick={() => setMassUpload(true)}><Upload className="w-4 h-4 mr-2" />Mass Upload</Button>
          )}
          {perm.can_create && (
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
                {data.map((c) => (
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
                        {perm.can_update && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && (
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
                  <SelectContent>{LOBS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Business Region</Label>
                <Select value={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{REGIONS.map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1">
              <Label>Country</Label>
              <Select value={form.country} onValueChange={(v) => setForm({ ...form, country: v })}>
                <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                <SelectContent>{COUNTRIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Transaction Currency</Label>
                <Select value={form.transaction_currency} onValueChange={(v) => setForm({ ...form, transaction_currency: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Reporting Currency</Label>
                <Select value={form.reporting_currency} onValueChange={(v) => setForm({ ...form, reporting_currency: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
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
