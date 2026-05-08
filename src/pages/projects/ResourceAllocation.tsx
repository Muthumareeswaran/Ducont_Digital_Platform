import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { allocationsApi, projectsApi, employeesApi, type Allocation } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";

type FormData = {
  project_id: number; employee_id: number; role: string;
  allocation_pct: number; start_date: string; end_date: string; billable: number;
};

const emptyForm: FormData = {
  project_id: 0, employee_id: 0, role: "", allocation_pct: 100, start_date: "", end_date: "", billable: 1,
};

export default function ResourceAllocation() {
  const qc = useQueryClient();
  const { activeRegionId, activeCompanyId } = useApp();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormData>(emptyForm);

  const companyId = activeCompanyId ?? 0;

  const { data: projects = [] } = useQuery({ queryKey: ["projects", activeRegionId, companyId], queryFn: () => projectsApi.list('', activeRegionId ?? '', companyId) });
  const { data: employees = [] } = useQuery({ queryKey: ["employees", activeRegionId], queryFn: () => employeesApi.list('', undefined, activeRegionId ?? '') });
  const { data = [], isLoading } = useQuery({
    queryKey: ["allocations"],
    queryFn: () => allocationsApi.list(),
  });

  const filtered = data.filter((a) =>
    (a.employee_name ?? "").toLowerCase().includes(search.toLowerCase()) ||
    (a.project_name ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const createMutation = useMutation({
    mutationFn: (d: Omit<Allocation, "id" | "project_name" | "project_code" | "employee_name" | "designation">) =>
      allocationsApi.create(d),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["allocations"] }); setOpen(false); },
  });

  const handleSave = () => {
    createMutation.mutate(form);
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Resource Allocation</h1>
          <p className="text-muted-foreground text-sm">Resource assignments by project — billable and non-billable</p>
        </div>
        <Button size="sm" onClick={() => { setForm(emptyForm); setOpen(true); }}><Plus className="w-4 h-4 mr-2" />Add Allocation</Button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Allocations</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{data.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Billable</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{data.filter((a) => a.billable).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Non-Billable</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-orange-600">{data.filter((a) => !a.billable).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Projects</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(data.map((a) => a.project_id)).size}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search by employee or project..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Project</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead className="text-right">Allocation %</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Billable</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className="font-medium">{a.employee_name}</div>
                      <div className="text-xs text-muted-foreground">{a.designation}</div>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm font-medium">{a.project_name}</div>
                      <div className="text-xs text-muted-foreground">{a.project_code}</div>
                    </TableCell>
                    <TableCell>{a.role}</TableCell>
                    <TableCell className="text-right">
                      <span className={`font-medium ${Number(a.allocation_pct) === 100 ? "text-green-600" : Number(a.allocation_pct) >= 50 ? "text-blue-600" : "text-orange-500"}`}>
                        {a.allocation_pct}%
                      </span>
                    </TableCell>
                    <TableCell>{a.start_date}</TableCell>
                    <TableCell>{a.end_date}</TableCell>
                    <TableCell>
                      <Badge className={a.billable ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-700"}>
                        {a.billable ? "Billable" : "Non-Billable"}
                      </Badge>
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
          <DialogHeader><DialogTitle>Add Resource Allocation</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="space-y-1"><Label>Project</Label>
              <Select value={form.project_id ? String(form.project_id) : ""} onValueChange={(v) => setForm({ ...form, project_id: +v })}>
                <SelectTrigger><SelectValue placeholder="Select project" /></SelectTrigger>
                <SelectContent>{projects.map((p) => <SelectItem key={p.id} value={String(p.id)}>{p.project_code} — {p.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1"><Label>Employee</Label>
              <Select value={form.employee_id ? String(form.employee_id) : ""} onValueChange={(v) => setForm({ ...form, employee_id: +v })}>
                <SelectTrigger><SelectValue placeholder="Select employee" /></SelectTrigger>
                <SelectContent>{employees.map((e) => <SelectItem key={e.id} value={String(e.id)}>{e.name} — {e.designation}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Role on Project</Label><Input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} /></div>
              <div className="space-y-1"><Label>Allocation %</Label><Input type="number" min={1} max={100} value={form.allocation_pct} onChange={(e) => setForm({ ...form, allocation_pct: +e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Start Date</Label><Input type="date" value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} /></div>
              <div className="space-y-1"><Label>End Date</Label><Input type="date" value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} /></div>
            </div>
            <div className="space-y-1"><Label>Billable</Label>
              <Select value={String(form.billable)} onValueChange={(v) => setForm({ ...form, billable: +v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Billable</SelectItem>
                  <SelectItem value="0">Non-Billable</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={createMutation.isPending}>Add Allocation</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
