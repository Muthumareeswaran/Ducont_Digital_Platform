import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Shield, Download, Globe } from "lucide-react";
import * as XLSX from "xlsx";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { usersApi, companiesApi, AppUser } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";

const SYSTEM_ROLES = ["admin", "finance", "hr", "management"] as const;

const DESIGNATION_MAP: Record<string, string[]> = {
  admin:      ["Admin Manager", "Admin Executive"],
  finance:    ["Finance Manager", "Finance Executive"],
  hr:         ["HR Manager", "HR Executive"],
  management: ["Management"],
};

const ALL_REGIONS = ["IND", "UAE", "SGP", "USA"];

const roleColor = (r: string) => ({
  admin:      "bg-purple-100 text-purple-800",
  finance:    "bg-blue-100 text-blue-800",
  hr:         "bg-green-100 text-green-800",
  management: "bg-orange-100 text-orange-800",
}[r] ?? "bg-gray-100 text-gray-800");

type FormState = {
  username: string; full_name: string; email: string; password: string;
  role: string; designation: string; company_ids: string; region_ids: string; active: number;
};

const emptyForm: FormState = {
  username: "", full_name: "", email: "", password: "",
  role: "finance", designation: "Finance Executive", company_ids: "", region_ids: "", active: 1,
};

function toArr(ids: string): string[] {
  return ids ? ids.split(",").map((s) => s.trim()).filter(Boolean) : [];
}
function toggleItem(list: string[], item: string) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export default function UserManagement() {
  const qc = useQueryClient();
  const { getPermissions, activeDesignation, activeRegion } = useApp();
  const activeRegionId = activeRegion?.id ?? '';
  const perm = getPermissions("/dashboard/settings/users");

  // Only Admin Manager can create/edit/delete
  const isManager = activeDesignation === "Admin Manager";

  const [search, setSearch]     = useState("");
  const [open, setOpen]         = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm]         = useState<FormState>(emptyForm);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users", search],
    queryFn: () => usersApi.list(search),
  });

  const { data: allCompanies = [] } = useQuery({
    queryKey: ["companies"],
    queryFn: () => companiesApi.list(),
  });

  const createMut = useMutation({
    mutationFn: (data: FormState) =>
      usersApi.create({ ...data, password: data.password || "changeme123" }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); setOpen(false); },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: FormState }) =>
      usersApi.update(id, { ...data, ...(data.password ? { password: data.password } : {}) }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); setOpen(false); },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) => usersApi.remove(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });

  const openAdd = () => { setEditingId(null); setForm(emptyForm); setOpen(true); };
  const openEdit = (u: AppUser) => {
    setEditingId(u.id);
    setForm({
      username: u.username, full_name: u.full_name, email: u.email, password: "",
      role: u.role, designation: u.designation ?? "",
      company_ids: u.company_ids ?? "", region_ids: u.region_ids ?? "", active: u.active,
    });
    setOpen(true);
  };

  const handleSave = () => {
    if (editingId) updateMut.mutate({ id: editingId, data: form });
    else createMut.mutate(form);
  };

  const selectedCompanies = toArr(form.company_ids);
  const selectedRegions   = toArr(form.region_ids);
  const designations      = DESIGNATION_MAP[form.role] ?? [];
  const isSaving          = createMut.isPending || updateMut.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold">Users &amp; RBAC</h1>
            <p className="text-muted-foreground text-sm">Manage platform users and role-based access</p>
          </div>
          {activeRegionId && (
            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium border border-blue-100 dark:border-blue-800">
              <Globe className="w-3 h-3" />{activeRegionId} only
            </span>
          )}
        </div>
        <div className="flex gap-2">
          {perm.can_read && users.length > 0 && (
            <Button size="sm" variant="outline" onClick={() => {
              const safe = users.map(({ id: _id, ...r }) => {
                const { ...row } = r as Record<string, unknown>;
                delete row.password_hash;
                delete row.plain_password;
                return row;
              });
              const ws = XLSX.utils.json_to_sheet(safe);
              const wb = XLSX.utils.book_new();
              XLSX.utils.book_append_sheet(wb, ws, "Users");
              XLSX.writeFile(wb, "users_export.xlsx");
            }}><Download className="w-4 h-4 mr-2" />Export</Button>
          )}
          {isManager && perm.can_create && (
            <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add User</Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Users</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{users.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{users.filter((u) => u.active).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Admins</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-purple-600">{users.filter((u) => u.role === "admin").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Roles</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{new Set(users.map((u) => u.role)).size}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center gap-3">
            <Search className="w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search users..." value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Username</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Designation</TableHead>
                <TableHead>Companies</TableHead>
                <TableHead>Regions</TableHead>
                <TableHead>Status</TableHead>
                {isManager && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
              ) : users.length === 0 ? (
                <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No users found</TableCell></TableRow>
              ) : users.map((u) => {
                const comps  = toArr(u.company_ids ?? "");
                const regs   = toArr(u.region_ids  ?? "");
                return (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.full_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.username}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{u.email}</TableCell>
                    <TableCell>
                      <Badge className={roleColor(u.role)}><Shield className="w-3 h-3 mr-1" />{u.role}</Badge>
                    </TableCell>
                    <TableCell className="text-sm">{u.designation || "—"}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {comps[0]?.toLowerCase() === "all" ? (
                          <Badge variant="outline">All</Badge>
                        ) : comps.slice(0, 3).map((c) => <Badge key={c} variant="outline" className="text-xs">{c}</Badge>)}
                        {comps.length > 3 && <Badge variant="outline" className="text-xs">+{comps.length - 3}</Badge>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {regs[0]?.toLowerCase() === "all" ? (
                          <Badge variant="outline">All</Badge>
                        ) : regs.map((r) => <Badge key={r} variant="secondary" className="text-xs">{r}</Badge>)}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge className={u.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                        {u.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    {isManager && (
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          {perm.can_update && (
                            <Button variant="ghost" size="icon" onClick={() => openEdit(u)}><Pencil className="w-4 h-4" /></Button>
                          )}
                          {perm.can_delete && (
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => { if (confirm("Deactivate this user?")) deleteMut.mutate(u.id); }}><Trash2 className="w-4 h-4" /></Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editingId ? "Edit User" : "Add User"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Full Name</Label><Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div className="space-y-1"><Label>Username</Label><Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
              <div className="space-y-1">
                <Label>{editingId ? "New Password (leave blank to keep)" : "Password"}</Label>
                <Input type="password" placeholder={editingId ? "Leave blank to keep" : "Enter password"} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><Label>Role</Label>
                <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v, designation: DESIGNATION_MAP[v]?.[0] ?? "" })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{SYSTEM_ROLES.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1"><Label>Designation</Label>
                <Select value={form.designation} onValueChange={(v) => setForm({ ...form, designation: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>{designations.map((d) => <SelectItem key={d} value={d}>{d}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Company Access</Label>
              <div className="flex flex-wrap gap-2">
                {allCompanies.map((c) => (
                  <label key={c.id} className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={selectedCompanies.includes(String(c.id))}
                      onCheckedChange={() => setForm({ ...form, company_ids: toggleItem(selectedCompanies, String(c.id)).join(",") })}
                    />
                    <span className="text-sm">{c.code}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>Region Access</Label>
              <div className="flex flex-wrap gap-2">
                {ALL_REGIONS.map((r) => (
                  <label key={r} className="flex items-center gap-1.5 cursor-pointer">
                    <Checkbox
                      checked={selectedRegions.includes(r)}
                      onCheckedChange={() => setForm({ ...form, region_ids: toggleItem(selectedRegions, r).join(",") })}
                    />
                    <span className="text-sm">{r}</span>
                  </label>
                ))}
              </div>
            </div>
            <div className="space-y-1"><Label>Status</Label>
              <Select value={String(form.active)} onValueChange={(v) => setForm({ ...form, active: +v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">Active</SelectItem>
                  <SelectItem value="0">Inactive</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>{isSaving ? "Saving..." : editingId ? "Save Changes" : "Add User"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
