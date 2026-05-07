import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Pencil, Trash2, Search, Shield, Eye, EyeOff } from "lucide-react";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { usersApi, AppUser } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";

type Role = "Admin" | "Finance Manager" | "Finance Viewer" | "HR Manager" | "Project Manager" | "Read Only";

const ALL_COMPANIES = ["FSM-ME", "DCT-ME", "FSM-IND", "FSM-US", "FSM-APAC"];
const ALL_REGIONS = ["ME", "IND", "USA", "APAC"];
const ROLES: Role[] = ["Admin", "Finance Manager", "Finance Viewer", "HR Manager", "Project Manager", "Read Only"];

const ROLE_PERMISSIONS: Record<Role, { modules: string[]; actions: string[] }> = {
  Admin: { modules: ["All Modules"], actions: ["Create", "Read", "Update", "Delete", "Upload", "Download"] },
  "Finance Manager": { modules: ["Finance", "Reports", "Masters"], actions: ["Create", "Read", "Update", "Upload", "Download"] },
  "Finance Viewer": { modules: ["Finance", "Reports"], actions: ["Read", "Download"] },
  "HR Manager": { modules: ["HR", "Employee Master"], actions: ["Create", "Read", "Update", "Upload"] },
  "Project Manager": { modules: ["Projects", "Resource Allocation"], actions: ["Create", "Read", "Update"] },
  "Read Only": { modules: ["Dashboard", "Reports"], actions: ["Read"] },
};

const roleColor = (r: string) => ({
  Admin: "bg-purple-100 text-purple-800",
  "Finance Manager": "bg-blue-100 text-blue-800",
  "Finance Viewer": "bg-cyan-100 text-cyan-800",
  "HR Manager": "bg-green-100 text-green-800",
  "Project Manager": "bg-orange-100 text-orange-800",
  "Read Only": "bg-gray-100 text-gray-800",
}[r] ?? "bg-gray-100 text-gray-800");

type FormState = {
  username: string;
  full_name: string;
  email: string;
  plain_password: string;
  role: string;
  company_ids: string;
  region_ids: string;
  active: number;
};

const emptyForm: FormState = {
  username: "", full_name: "", email: "", plain_password: "",
  role: "Finance Viewer", company_ids: "", region_ids: "", active: 1,
};

function toCompanyArr(ids: string): string[] {
  return ids ? ids.split(",").map((s) => s.trim()).filter(Boolean) : [];
}
function toRegionArr(ids: string): string[] {
  return ids ? ids.split(",").map((s) => s.trim()).filter(Boolean) : [];
}
function toggleItem(list: string[], item: string) {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

export default function UserManagement() {
  const qc = useQueryClient();
  const { activeRegionId } = useApp();
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [showPasswords, setShowPasswords] = useState<Record<number, boolean>>({});

  const { data: users = [], isLoading } = useQuery({
    queryKey: ["users", search, activeRegionId],
    queryFn: () => usersApi.list(search, activeRegionId ?? ''),
  });

  const createMut = useMutation({
    mutationFn: (data: FormState) =>
      usersApi.create({ ...data, password: data.plain_password }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["users"] }); setOpen(false); },
  });

  const updateMut = useMutation({
    mutationFn: ({ id, data }: { id: number; data: FormState }) =>
      usersApi.update(id, data),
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
      username: u.username,
      full_name: u.full_name,
      email: u.email,
      plain_password: u.plain_password ?? "",
      role: u.role,
      company_ids: u.company_ids ?? "",
      region_ids: u.region_ids ?? "",
      active: u.active,
    });
    setOpen(true);
  };

  const handleSave = () => {
    if (editingId) {
      updateMut.mutate({ id: editingId, data: form });
    } else {
      createMut.mutate(form);
    }
  };

  const companies = toCompanyArr(form.company_ids);
  const regions = toRegionArr(form.region_ids);
  const selectedPerms = ROLE_PERMISSIONS[form.role as Role];

  const isSaving = createMut.isPending || updateMut.isPending;

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">User Management & RBAC</h1>
          <p className="text-muted-foreground text-sm">Role-based access control at company, region and activity level</p>
          <Badge variant="outline" className="mt-1 text-xs border-blue-400 text-blue-700">{activeRegionId ? `${activeRegionId} only` : "All Regions"}</Badge>
        </div>
        <Button size="sm" onClick={openAdd}><Plus className="w-4 h-4 mr-2" />Add User</Button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Total Users</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{users.length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Admins</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-purple-600">{users.filter((u) => u.role === "Admin").length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Active</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-green-600">{users.filter((u) => u.active).length}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Roles Defined</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{ROLES.length}</p></CardContent></Card>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users">Users</TabsTrigger>
          <TabsTrigger value="roles">Role Permissions</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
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
                    <TableHead>Password</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Companies</TableHead>
                    <TableHead>Regions</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">Loading...</TableCell></TableRow>
                  ) : users.length === 0 ? (
                    <TableRow><TableCell colSpan={9} className="text-center py-8 text-muted-foreground">No users found</TableCell></TableRow>
                  ) : users.map((u) => {
                    const visible = showPasswords[u.id];
                    const comps = toCompanyArr(u.company_ids ?? "");
                    const regs = toRegionArr(u.region_ids ?? "");
                    return (
                      <TableRow key={u.id}>
                        <TableCell className="font-medium">{u.full_name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{u.username}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{u.email}</TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-mono">
                              {visible ? (u.plain_password || "—") : "••••••••"}
                            </span>
                            <button
                              type="button"
                              className="text-muted-foreground hover:text-foreground"
                              onClick={() => setShowPasswords((p) => ({ ...p, [u.id]: !p[u.id] }))}
                            >
                              {visible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </TableCell>
                        <TableCell><Badge className={roleColor(u.role)}><Shield className="w-3 h-3 mr-1" />{u.role}</Badge></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {comps.length === ALL_COMPANIES.length ? <Badge variant="outline">All</Badge> : comps.map((c) => <Badge key={c} variant="outline" className="text-xs">{c}</Badge>)}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {regs.length === ALL_REGIONS.length ? <Badge variant="outline">All</Badge> : regs.map((r) => <Badge key={r} variant="secondary" className="text-xs">{r}</Badge>)}
                          </div>
                        </TableCell>
                        <TableCell><Badge className={u.active ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>{u.active ? "Active" : "Inactive"}</Badge></TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="icon" onClick={() => openEdit(u)}><Pencil className="w-4 h-4" /></Button>
                            <Button variant="ghost" size="icon" className="text-destructive" onClick={() => deleteMut.mutate(u.id)}><Trash2 className="w-4 h-4" /></Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="roles">
          <div className="grid grid-cols-2 gap-4">
            {ROLES.map((role) => {
              const perms = ROLE_PERMISSIONS[role];
              return (
                <Card key={role}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Shield className="w-4 h-4" />
                      <Badge className={roleColor(role)}>{role}</Badge>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">MODULES</p>
                      <div className="flex flex-wrap gap-1">{perms.modules.map((m) => <Badge key={m} variant="secondary" className="text-xs">{m}</Badge>)}</div>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-muted-foreground mb-1">ACTIONS</p>
                      <div className="flex flex-wrap gap-1">{perms.actions.map((a) => <Badge key={a} variant="outline" className="text-xs">{a}</Badge>)}</div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader><DialogTitle>{editingId ? "Edit User" : "Add User"}</DialogTitle></DialogHeader>
          <div className="grid gap-3 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Full Name</Label>
                <Input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Username</Label>
                <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>{editingId ? "New Password (leave blank to keep)" : "Password"}</Label>
                <Input
                  type="text"
                  placeholder={editingId ? "••••••••" : "Enter password"}
                  value={form.plain_password}
                  onChange={(e) => setForm({ ...form, plain_password: e.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Role</Label>
              <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}><Badge className={roleColor(r)}>{r}</Badge></SelectItem>)}</SelectContent>
              </Select>
            </div>
            {form.role !== "Admin" && (
              <>
                <div className="space-y-2">
                  <Label>Company Access</Label>
                  <div className="flex flex-wrap gap-2">
                    {ALL_COMPANIES.map((c) => (
                      <label key={c} className="flex items-center gap-1.5 cursor-pointer">
                        <Checkbox
                          checked={companies.includes(c)}
                          onCheckedChange={() =>
                            setForm({ ...form, company_ids: toggleItem(companies, c).join(",") })
                          }
                        />
                        <span className="text-sm">{c}</span>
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
                          checked={regions.includes(r)}
                          onCheckedChange={() =>
                            setForm({ ...form, region_ids: toggleItem(regions, r).join(",") })
                          }
                        />
                        <span className="text-sm">{r}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </>
            )}
            {form.role === "Admin" && (
              <p className="text-sm text-muted-foreground bg-purple-50 p-3 rounded-lg">Admin users have access to all companies, regions and modules.</p>
            )}
            {selectedPerms && (
              <div className="bg-muted/50 rounded-lg p-3 text-sm">
                <p className="font-medium mb-1">Permissions for {form.role}:</p>
                <p className="text-muted-foreground">Modules: {selectedPerms.modules.join(", ")}</p>
                <p className="text-muted-foreground">Actions: {selectedPerms.actions.join(", ")}</p>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? "Saving..." : editingId ? "Save Changes" : "Add User"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
