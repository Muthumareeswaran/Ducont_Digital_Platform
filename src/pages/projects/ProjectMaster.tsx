import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Upload, Globe } from "lucide-react";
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
import { projectsApi, companiesApi, customersApi, type Project } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useLookups } from "@/hooks/useLookups";
import { useToast } from "@/hooks/use-toast";

const STATUSES = ["active", "on-hold", "completed", "cancelled"];

type FormData = {
  project_code: string; name: string; company_id: number; customer_id: number;
  lob: string; contract_id: number | null; budget: number; currency: string;
  start_date: string; end_date: string; duration: string; status: string; project_manager: string;
};

const emptyForm: FormData = {
  project_code: "", name: "", company_id: 0, customer_id: 0, lob: "FSM",
  contract_id: null, budget: 0, currency: "USD", start_date: "", end_date: "",
  duration: "", status: "active", project_manager: "",
};

function calcDuration(start: string, end: string): string {
  if (!start || !end) return "";
  const s = new Date(start), e = new Date(end);
  const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  if (months <= 0) return "";
  if (months >= 12) {
    const y = Math.floor(months / 12), m = months % 12;
    return `${y} year${y > 1 ? "s" : ""}${m > 0 ? ` ${m} months` : ""}`;
  }
  return `${months} months`;
}

const statusColor = (s: string) => ({
  active: "bg-green-100 text-green-800",
  completed: "bg-blue-100 text-blue-800",
  "on-hold": "bg-yellow-100 text-yellow-800",
  cancelled: "bg-red-100 text-red-800",
}[s?.toLowerCase()] ?? "bg-gray-100 text-gray-700");

const fmt = (n: number, cur: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n);

export default function ProjectMaster() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { activeRegionId, getPermissions, currentUser } = useApp();
  const lookups = useLookups();
  const perm = getPermissions("/dashboard/projects/master");
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("all");
  const [filterCompany, setFilterCompany] = useState<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [massUpload, setMassUpload] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [form, setForm] = useState<FormData>(emptyForm);

  const { data: companies = [] } = useQuery({ queryKey: ["companies", activeRegionId, currentUser?.id], queryFn: () => companiesApi.list('', activeRegionId ?? '', currentUser?.id ?? 0) });
  const { data: customers = [] } = useQuery({ queryKey: ["customers", activeRegionId], queryFn: () => customersApi.list('', activeRegionId ?? '') });
  const { data = [], isLoading } = useQuery({
    queryKey: ["projects", search, activeRegionId, currentUser?.id],
    queryFn: () => projectsApi.list(search, activeRegionId ?? '', currentUser?.id ?? 0),
  });

  const filtered = data.filter((p) =>
    (filterStatus === "all" || p.status?.toLowerCase() === filterStatus) &&
    (!filterCompany || Number(p.company_id) === filterCompany)
  );

  const createMutation = useMutation({
    mutationFn: (d: Omit<Project, "id" | "company_name" | "customer_name">) => projectsApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setOpen(false); toast({ title: "Project created successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to create project", description: e.message, variant: "destructive" }),
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, d }: { id: number; d: Partial<Project> }) => projectsApi.update(id, d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); setOpen(false); toast({ title: "Project updated successfully" }); },
    onError: (e: Error) => toast({ title: "Failed to update project", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => projectsApi.remove(id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["projects"] }); toast({ title: "Project deleted" }); },
    onError: (e: Error) => toast({ title: "Failed to delete project", description: e.message, variant: "destructive" }),
  });

  useEffect(() => { setFilterCompany(undefined); }, [activeRegionId]);

  useEffect(() => {
    if (!open || editing) return;
    projectsApi.nextCode().then(({ code }) => {
      setForm((prev) => ({ ...prev, project_code: code }));
    }).catch(() => {});
  }, [open, editing]);

  const openAdd = () => { setEditing(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (p: Project) => {
    setEditing(p);
    setForm({ project_code: p.project_code, name: p.name, company_id: p.company_id, customer_id: p.customer_id, lob: p.lob, contract_id: p.contract_id, budget: p.budget, currency: p.currency, start_date: p.start_date, end_date: p.end_date, duration: p.duration ?? "", status: p.status, project_manager: p.project_manager });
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
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Project Master</h1>
            <p className="text-muted-foreground text-sm">Manage projects by company with cross-company reference support</p>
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
              onExcel={() => exportToExcel("projects_export.xlsx", filtered.map(({ id: _id, ...row }) => row))}
              onPDF={() => exportToPDF("projects_export.pdf", "Project Master", filtered.map(({ id: _id, ...row }) => row))}
            />
          )}
          {perm.can_create && (
            <Button size="sm" variant="outline" onClick={() => setMassUpload(true)}>
              <Upload className="w-4 h-4 mr-2" />Mass Upload
            </Button>
          )}
          {perm.can_create && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />New Project</Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Projects</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{data.filter((p) => p.status?.toLowerCase() === "active").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">On Hold</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-yellow-600">{data.filter((p) => p.status?.toLowerCase() === "on-hold").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Completed</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-blue-600">{data.filter((p) => p.status?.toLowerCase() === "completed").length}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search projects..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
            <Select value={filterCompany ? String(filterCompany) : "all"} onValueChange={(v) => setFilterCompany(v === "all" ? undefined : +v)}>
              <SelectTrigger className="w-48"><SelectValue placeholder="All Companies" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Companies</SelectItem>
                {companies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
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
                {filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8 text-muted-foreground">
                      No projects found
                    </TableCell>
                  </TableRow>
                ) : filtered.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-mono text-sm">{p.project_code}</TableCell>
                    <TableCell className="font-medium max-w-[180px] truncate">{p.name}</TableCell>
                    <TableCell>{p.customer_name}</TableCell>
                    <TableCell><Badge variant="outline">{p.company_name}</Badge></TableCell>
                    <TableCell><Badge variant="secondary">{p.lob}</Badge></TableCell>
                    <TableCell>{p.project_manager}</TableCell>
                    <TableCell className="text-right tabular-nums">{fmt(Number(p.budget), p.currency)}</TableCell>
                    <TableCell><Badge className={statusColor(p.status)}>{p.status.replace("-", " ")}</Badge></TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        {perm.can_update && (
                          <Button variant="ghost" size="icon" onClick={() => openEdit(p)}><Pencil className="w-4 h-4" /></Button>
                        )}
                        {perm.can_delete && (
                          <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (confirm("Delete this project?")) deleteMutation.mutate(p.id); }}><Trash2 className="w-4 h-4" /></Button>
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
          <DialogHeader><DialogTitle>{editing ? "Edit Project" : "New Project"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Project Code</Label>
                <Input value={form.project_code} onChange={(e) => setForm({ ...form, project_code: e.target.value })} placeholder="Auto-generating…" />
                {!editing && <p className="text-xs text-muted-foreground">Auto-generated · you can override</p>}
              </div>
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
                  <SelectContent>{companies.map((c) => <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>)}</SelectContent>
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
                  <SelectContent>{lookups.lobs.map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Project Manager</Label><Input value={form.project_manager} onChange={(e) => setForm({ ...form, project_manager: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1 col-span-2"><Label>Budget</Label><Input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: +e.target.value })} /></div>
              <div className="space-y-1"><Label>Currency</Label>
                <Select value={form.currency} onValueChange={(v) => setForm({ ...form, currency: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{lookups.currencies.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => { const s = e.target.value; setForm((f) => ({ ...f, start_date: s, duration: calcDuration(s, f.end_date) })); }} /></div>
              <div className="space-y-1"><Label>End Date</Label><Input type="date" value={form.end_date} onChange={(e) => { const en = e.target.value; setForm((f) => ({ ...f, end_date: en, duration: calcDuration(f.start_date, en) })); }} /></div>
            </div>
            <div className="space-y-1"><Label>Duration</Label><Input value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="Auto-calculated or enter manually" /></div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isPending}>{editing ? "Save Changes" : "Create Project"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <MassUploadModal
        module="projects"
        open={massUpload}
        onClose={() => setMassUpload(false)}
        onSuccess={() => qc.invalidateQueries({ queryKey: ["projects"] })}
      />
    </div>
  );
}