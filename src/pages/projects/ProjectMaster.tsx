import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Eye, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { projectsApi, companiesApi, customersApi, type Project } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";

const LOBS = ["FSM", "Consulting", "Services", "Products"];
const STATUSES = ["active", "planning", "on_hold", "completed"];
const CURRENCIES = ["USD", "AED", "INR", "SGD"];

type FormData = {
  project_code: string; name: string; company_id: number; customer_id: number;
  lob: string; contract_id: number | null; budget: number; currency: string;
  start_date: string; end_date: string; status: string; project_manager: string;
};

const emptyForm: FormData = {
  project_code: "", name: "", company_id: 0, customer_id: 0, lob: "FSM",
  contract_id: null, budget: 0, currency: "USD", start_date: "", end_date: "",
  status: "planning", project_manager: "",
};

const statusColor = (s: string) => ({
  active: "bg-green-100 text-green-800",
  completed: "bg-blue-100 text-blue-800",
  on_hold: "bg-yellow-100 text-yellow-800",
  planning: "bg-gray-100 text-gray-800",
}[s?.toLowerCase()] ?? "bg-gray-100 text-gray-700");

const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);

export default function ProjectMaster() {
  const qc = useQueryClient();
  const { activeRegionId } = useApp();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data: companies = [] } = useQuery({ queryKey: ["companies", activeRegionId], queryFn: () => companiesApi.list('', activeRegionId ?? '') });
  const { data: customers = [] } = useQuery({ queryKey: ["customers", activeRegionId], queryFn: () => customersApi.list('', activeRegionId ?? '') });
  const { data = [], isLoading } = useQuery({
    queryKey: ["projects", search, activeRegionId],
    queryFn: () => projectsApi.list(search, activeRegionId ?? ''),
  });

  const filtered = filterStatus === "all" ? data : data.filter((p) => p.status?.toLowerCase() === filterStatus);

  const createMutation = useMutation({
    mutationFn: (d: Omit<Project, "id" | "company_name" | "customer_name">) => projectsApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setOpen(false); },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Project> }) => projectsApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setOpen(false); },
  });

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({ project_code: p.project_code, name: p.name, company_id: p.company_id, customer_id: p.customer_id, lob: p.lob, contract_id: p.contract_id, budget: p.budget, currency: p.currency, start_date: p.start_date, end_date: p.end_date, status: p.status, project_manager: p.project_manager });
    setOpen(true);
  };

  const handleSave = () => {
    if (editing) updateMutation.mutate({ id: editing.id, d: form });
    else createMutation.mutate(form as Omit<Project, "id" | "company_name" | "customer_name">);
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Project Master</h1>
          <p className="text-muted-foreground text-sm">Manage projects by company with cross-company reference support</p>
          <Badge variant="outline" className="mt-1 text-xs border-blue-400 text-blue-700">{activeRegionId ? `${activeRegionId} only` : "All Regions"}</Badge>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />New Project</Button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Projects</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{data.filter((p) => p.status?.toLowerCase() === "active").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Planning</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-gray-600">{data.filter((p) => p.status?.toLowerCase() === "planning").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Completed</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-blue-600">{data.filter((p) => p.status?.toLowerCase() === "completed").length}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search projects..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                {STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}
              </SelectContent>
            </Select>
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
                  <TableHead>Project Name</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>LOB</TableHead>
                  <TableHead>PM</TableHead>
                  <TableHead className="text-right">Budget</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-sm">{p.project_code}</TableCell>
                    <TableCell className="font-medium max-w-[180px] truncate">{p.name}</TableCell>
                    <TableCell>{p.customer_name}</TableCell>
                    <TableCell><Badge variant="outline">{p.company_name}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{p.lob}</Badge></TableCell>
                    <TableCell>{p.project_manager}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmt(Number(p.budget), p.currency)}</TableCell>
                    <TableCell><Badge className={statusColor(p.status)}>{p.status}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon"><Eye className="w-4 h-4" /></Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(p)}><Pencil className="w-4 h-4" /></Button>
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
          <DialogHeader><DialogTitle>{editing ? "Edit Project" : "New Project"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Project Code</Label><Input value={form.project_code} onChange={(e) => setForm({ ...form, project_code: e.target.value })} placeholder="PRJ-001" /></div>
              <div className="space-y-1"><Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s} className="capitalize">{s.replace("_", " ")}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1"><Label>Project Name</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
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
              <div className="space-y-1"><Label>LOB</Label>
                <Select value={form.lob} onValueChange={(v) => setForm({ ...form, lob: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{LOBS.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Project Manager</Label><Input value={form.project_manager} onChange={(e) => setForm({ ...form, project_manager: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2"><Label>Budget</Label><Input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: +e.target.value })} /></div>
              <div className="space-y-1"><Label>Currency</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{CURRENCIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div className="space-y-1"><Label>End Date</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Create Project"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
