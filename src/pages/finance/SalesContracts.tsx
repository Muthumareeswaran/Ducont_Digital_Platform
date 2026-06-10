import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Eye, Search, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { contractsApi, companiesApi, customersApi, type Contract } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { useToast } from "@/hooks/use-toast";

const STATUSES = ["active", "expired", "draft"];

type FormData = {
  contract_no: string; company_id: number; customer_id: number;
  description: string; lob: string; contract_value: number;
  currency: string; start_date: string; end_date: string; status: string;
};

const emptyForm: FormData = {
  contract_no: "", company_id: 0, customer_id: 0, description: "", lob: "FSM",
  contract_value: 0, currency: "USD", start_date: "", end_date: "", status: "active",
};

const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);

const statusColor = (s: string) => ({
  active: "bg-green-100 text-green-800",
  expired: "bg-red-100 text-red-800",
  draft: "bg-yellow-100 text-yellow-800",
}[s] ?? "bg-gray-100 text-gray-700");

export default function SalesContracts() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, activeCompanyId, currentUser, getPermissions } = useApp();
  const perm = getPermissions("/dashboard/finance/contracts");
  const lookups = useLookups();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Contract | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data: companies = [] } = useQuery({ queryKey: ["companies", activeRegionId, currentUser?.id], queryFn: () => companiesApi.list('', activeRegionId ?? '', currentUser?.id ?? 0) });
  const { data: customers = [] } = useQuery({ queryKey: ["customers", activeRegionId], queryFn: () => customersApi.list('', activeRegionId ?? '') });
  const { data = [], isLoading } = useQuery({
    queryKey: ["contracts", search, activeRegionId, currentUser?.id, activeCompanyId],
    queryFn: () => contractsApi.list(search, activeRegionId ?? '', currentUser?.id ?? 0, activeCompanyId ?? 0),
  });

  const createMutation = useMutation({
    mutationFn: (d: Omit<Contract, "id" | "company_name" | "customer_name">) => contractsApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["contracts"] }); setOpen(false); toast({ title: "Contract created successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to create contract", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Contract> }) => contractsApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["contracts"] }); setOpen(false); toast({ title: "Contract updated successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to update contract", description: e.message, variant: "destructive" }),
  });

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (c: Contract) => {
    setEditing(c);
    setForm({ contract_no: c.contract_no, company_id: c.company_id, customer_id: c.customer_id, description: c.description, lob: c.lob, contract_value: c.contract_value, currency: c.currency, start_date: c.start_date, end_date: c.end_date, status: c.status });
    setOpen(true);
  };

  const handleSave = () => {
    if (editing) updateMutation.mutate({ id: editing.id, d: form });
    else createMutation.mutate(form as Omit<Contract, "id" | "company_name" | "customer_name">);
  };

  const totalActive = data.filter((c) => c.status === "active").reduce((s, c) => s + Number(c.contract_value), 0);
  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Sales Contracts</h1>
          <p className="text-muted-foreground text-sm">AMC and license agreements — period based</p>
        </div>
        <div className="flex gap-2 items-center">
          {perm.can_create && <Button variant="outline" size="sm"><Upload className="w-4 h-4 mr-2" />Mass Upload</Button>}
          {perm.can_create && <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />New Contract</Button>}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Contracts</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active Value</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">${(totalActive / 1000).toFixed(0)}K</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active Contracts</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.filter((c) => c.status === "active").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Draft</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-orange-600">{data.filter((c) => c.status === "draft").length}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by contract no or customer..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Contract No</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>LOB</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead className="text-right">Value</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                      <p className="font-medium">No contracts found</p>
                      <p className="text-xs mt-1">Add a contract to get started</p>
                    </TableCell>
                  </TableRow>
                ) : data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-mono text-sm font-medium">{c.contract_no}</TableCell>
                    <TableCell>{c.customer_name}</TableCell>
                    <TableCell><Badge variant="outline">{c.company_name}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{c.lob}</Badge></TableCell>
                    <TableCell>{c.start_date}</TableCell>
                    <TableCell>{c.end_date}</TableCell>
                    <TableCell className="text-right font-medium tabular-nums">{fmt(Number(c.contract_value), c.currency)}</TableCell>
                    <TableCell><Badge className={statusColor(c.status)}>{c.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(c)}><Pencil className="w-4 h-4" /></Button>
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
          <DialogHeader><DialogTitle>{editing ? "Edit Contract" : "New Contract"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Contract No</Label><Input value={form.contract_no} onChange={(e) => setForm({ ...form, contract_no: e.target.value })} placeholder="CON-2025-001" /></div>
              <div className="space-y-1"><Label>LOB</Label>
                <Select value={form.lob} onValueChange={(v) => setForm({ ...form, lob: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.lobs.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Description</Label><Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Company</Label>
                <Select value={form.company_id ? String(form.company_id) : ""} onValueChange={(v) => setForm({ ...form, company_id: +v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.code}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Customer</Label>
                <Select value={form.customer_id ? String(form.customer_id) : ""} onValueChange={(v) => setForm({ ...form, customer_id: +v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{customers.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div className="space-y-1"><Label>End Date</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2"><Label>Contract Value</Label><Input type="number" value={form.contract_value} onChange={(e) => setForm({ ...form, contract_value: +e.target.value })} /></div>
              <div className="space-y-1"><Label>Currency</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Create Contract"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
