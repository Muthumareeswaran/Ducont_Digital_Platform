import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useMemo } from "react";
import { menuApi, companiesApi, Company, AccessMatrixEntry, MenuItem } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Menu, Save, ShieldAlert } from "lucide-react";


type ColKey = "visible" | "can_create" | "can_read" | "can_update" | "can_delete";
const COLUMNS: { key: ColKey; label: string }[] = [
  { key: "visible",    label: "Visible" },
  { key: "can_create", label: "Create"  },
  { key: "can_read",   label: "Read"    },
  { key: "can_update", label: "Update"  },
  { key: "can_delete", label: "Delete"  },
];

function dbKey(col: ColKey): "can_read" | "can_create" | "can_update" | "can_delete" {
  return col === "visible" ? "can_read" : col;
}

interface PermRow { can_read: boolean; can_create: boolean; can_update: boolean; can_delete: boolean }
type PendingMap = Record<number, PermRow>;

function getRowFromMatrix(
  access: Record<string, AccessMatrixEntry[]>,
  role: string, desig: string, companyId: number, menuId: number,
): PermRow {
  // Company-specific row takes priority over global (company_id=0) row
  const specificKey = `${role}|${desig}|${companyId}`;
  const globalKey   = `${role}|${desig}|0`;

  const specificRows = access[specificKey] ?? [];
  const globalRows   = access[globalKey]   ?? [];

  const entry =
    specificRows.find((r) => r.menu_id === menuId) ??
    (companyId !== 0 ? globalRows.find((r) => r.menu_id === menuId) : undefined);

  if (!entry) return { can_read: false, can_create: false, can_update: false, can_delete: false };
  return {
    can_read:   !!entry.can_read,
    can_create: !!entry.can_create,
    can_update: !!entry.can_update,
    can_delete: !!entry.can_delete,
  };
}

// ─── Checkbox toggle with SVG tick ───────────────────────────────────────────
function CheckboxToggle({
  checked, disabled, onChange,
}: { checked: boolean; disabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onChange}
      className={`w-5 h-5 rounded flex items-center justify-center border-2 transition-all mx-auto
        ${disabled ? "cursor-default opacity-50" : "cursor-pointer"}
        ${checked
          ? "bg-blue-600 border-blue-600 hover:bg-blue-700 hover:border-blue-700"
          : "bg-white border-gray-300 hover:border-blue-400"
        }`}
      aria-checked={checked}
    >
      {checked && (
        <svg width="11" height="8" viewBox="0 0 11 8" fill="none" aria-hidden>
          <path d="M1 3.5L4 6.5L10 1" stroke="white" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round"/>
        </svg>
      )}
    </button>
  );
}

// ─── Static role / designation options for Menu Master ───────────────────────
const MENU_ROLES = ["finance", "management"] as const;
const MENU_DESIGNATIONS: Record<string, string[]> = {
  finance:    ["Finance Executive", "Finance Manager"],
  management: [],
};

// ─── Main component ───────────────────────────────────────────────────────────
export default function MenuMaster({ readOnly = false, fullAccess = false }: { readOnly?: boolean; fullAccess?: boolean }) {
  const { getPermissions, activeRegionId, activeRole, activeDesignation, activeCompanyId, activeCompanyName, availableCompanies } = useApp();
  const isFinanceExecutive = activeRole === "finance" && activeDesignation === "Finance Executive";
  const isFinanceManager   = activeRole === "finance" && activeDesignation === "Finance Manager";
  // Both Finance designations and Management get company-scoped treatment
  const isCompanyScopedUser = isFinanceExecutive || isFinanceManager || activeRole === "management";

  const basePerm = getPermissions("/dashboard/settings/menus");
  const perm = fullAccess
    ? { can_read: true, can_create: true, can_update: true, can_delete: true }
    : basePerm;
  const { toast } = useToast();
  const qc      = useQueryClient();

  const [selectedRole,    setSelectedRole]    = useState("");
  const [selectedDesig,   setSelectedDesig]   = useState("");
  const [selectedCompany, setSelectedCompany] = useState<number>(0);
  const [pending,  setPending]  = useState<PendingMap>({});
  const [isDirty,  setIsDirty]  = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["menu-matrix"],
    queryFn: menuApi.matrix,
  });

  const { data: allCompanies = [] } = useQuery<Company[]>({
    queryKey: ["companies-all", activeRegionId],
    queryFn: () => companiesApi.list("", activeRegionId ?? ""),
    staleTime: 5 * 60 * 1000,
    enabled: !isCompanyScopedUser, // company-scoped users don't need the full list
  });

  // For Finance Executive: company is locked to activeCompanyId.
  // For Finance Manager / Management: limit dropdown to their allocated companies.
  // For Admin/HR: show all companies.
  const companies: Company[] = isFinanceExecutive
    ? [] // no dropdown needed — locked
    : isFinanceManager || activeRole === "management"
      ? availableCompanies.map(c => ({ id: c.id, code: c.code, name: c.name, region: c.region, transaction_currency: c.currency } as Company))
      : allCompanies;

  const visibleRoles = MENU_ROLES;

  const setAccess = useMutation({
    mutationFn: menuApi.setAccess,
    onError: () => toast({ title: "Save failed", variant: "destructive" }),
  });

  // Menus relevant to this role + designation combination only
  const filteredMenus = useMemo<MenuItem[]>(() => {
    if (!data) return [];
    const prefix = selectedDesig
      ? `${selectedRole}|${selectedDesig}|`
      : `${selectedRole}||`;
    const roleDesigMenuIds = new Set<number>(
      Object.entries(data.access)
        .filter(([key]) => key.startsWith(prefix))
        .flatMap(([, entries]) => entries.map((e) => e.menu_id))
    );
    if (roleDesigMenuIds.size === 0) return data.menus;
    return data.menus.filter((m) => roleDesigMenuIds.has(m.id));
  }, [data, selectedRole, selectedDesig]);

  // Lock company to activeCompanyId for Finance Executive
  useEffect(() => {
    if (isFinanceExecutive && activeCompanyId) {
      setSelectedCompany(activeCompanyId);
    }
  }, [isFinanceExecutive, activeCompanyId]);

  // For Finance Manager / Management: default to first available company if they have one
  useEffect(() => {
    if ((isFinanceManager || activeRole === "management") && companies.length > 0 && selectedCompany === 0) {
      setSelectedCompany(companies[0].id);
    }
  }, [isFinanceManager, activeRole, companies, selectedCompany]);

  useEffect(() => {
    if (visibleRoles.length && !selectedRole) setSelectedRole(visibleRoles[0]);
  }, [visibleRoles, selectedRole]);

  useEffect(() => {
    const desigs = MENU_DESIGNATIONS[selectedRole] ?? [];
    setSelectedDesig(desigs[0] ?? "");
  }, [selectedRole]);

  // Re-populate pending whenever role / desig / company / data changes
  useEffect(() => {
    if (!data) return;
    const map: PendingMap = {};
    filteredMenus.forEach((m) => {
      map[m.id] = getRowFromMatrix(data.access, selectedRole, selectedDesig, selectedCompany, m.id);
    });
    setPending(map);
    setIsDirty(false);
  }, [data, selectedRole, selectedDesig, selectedCompany, filteredMenus]);

  const visibleCount = useMemo(
    () => Object.values(pending).filter((r) => r.can_read).length,
    [pending],
  );
  const totalCount = filteredMenus.length;

  const handleToggle = (menuId: number, col: ColKey) => {
    if (!perm.can_update) return;
    const db    = dbKey(col);
    const cur   = pending[menuId] ?? { can_read: false, can_create: false, can_update: false, can_delete: false };
    const newVal = !cur[db];
    const next: PermRow = { ...cur, [db]: newVal };

    if (db === "can_read" && !newVal) {
      next.can_create = false; next.can_update = false; next.can_delete = false;
    }
    if ((db === "can_create" || db === "can_update" || db === "can_delete") && newVal) {
      next.can_read = true;
    }

    setPending((prev) => ({ ...prev, [menuId]: next }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!data || isSaving) return;
    setIsSaving(true);
    try {
      await Promise.all(
        filteredMenus.map((m) => {
          const row = pending[m.id] ?? { can_read: false, can_create: false, can_update: false, can_delete: false };
          return setAccess.mutateAsync({
            role: selectedRole, designation: selectedDesig,
            company_id: selectedCompany, menu_id: m.id,
            can_create: row.can_create, can_read: row.can_read,
            can_update: row.can_update, can_delete: row.can_delete,
          });
        }),
      );
      await qc.invalidateQueries({ queryKey: ["menu-matrix"] });
      setIsDirty(false);
      toast({
        title: "Changes saved",
        description: `Permissions updated for ${selectedDesig || selectedRole} — ${selectedCompanyName}`,
      });
    } catch {
      toast({ title: "Save failed", variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  };

  if (!perm.can_read) {
    return (
      <div className="flex flex-col items-center justify-center h-64 gap-3 text-muted-foreground">
        <ShieldAlert className="w-10 h-10" />
        <p>You don't have permission to view Menu Master.</p>
      </div>
    );
  }

  const selectedCompanyName = isFinanceExecutive
    ? (activeCompanyName || `Company ${activeCompanyId}`)
    : selectedCompany === 0
      ? "All Companies"
      : (companies.find(c => c.id === selectedCompany)?.name ?? `Company ${selectedCompany}`);

  return (
    <div className="p-6 space-y-5">

      {/* ── Page header ── */}
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
            <Menu className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-foreground">Menu Master</h1>
            <p className="text-sm text-muted-foreground">
              {isCompanyScopedUser
                ? `Configure screen visibility and permissions for ${selectedCompanyName}`
                : "Configure screen visibility and permissions per company, role & designation"}
            </p>
          </div>
        </div>

        {perm.can_update && !readOnly && (
          <button
            onClick={handleSave}
            disabled={!isDirty || isSaving}
            className="flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: "hsl(222, 60%, 20%)" }}
          >
            <Save className="w-4 h-4" />
            {isSaving ? "Saving…" : "Save Changes"}
          </button>
        )}
      </div>

      {/* ── Filter card ── */}
      <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 p-5 mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {isCompanyScopedUser ? "Filter by Role & Designation" : "Filter by Company, Role & Designation"}
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Changes take effect on the user's next login or role switch.
              {isCompanyScopedUser
                ? ` Settings apply only to ${selectedCompanyName}.`
                : ` Company-specific settings override "All Companies" defaults.`}
            </p>
          </div>
          {!isLoading && (
            <Badge variant="secondary" className="text-xs font-medium px-3 py-1 h-8 rounded-lg">
              {visibleCount} of {totalCount} screens visible
            </Badge>
          )}
        </div>
        <div className="flex flex-wrap items-end gap-4">
          {/* Company — hidden for Finance Executive (locked); limited for Finance Manager / Management */}
          {isFinanceExecutive ? (
            <div className="space-y-1.5 min-w-[200px]">
              <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Company</label>
              <div className="h-9 px-3 rounded-md border border-input bg-muted/50 flex items-center text-sm font-medium text-foreground">
                {selectedCompanyName}
              </div>
            </div>
          ) : (
            <div className="space-y-1.5 min-w-[200px]">
              <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Company</label>
              <Select value={String(selectedCompany)} onValueChange={(v) => setSelectedCompany(Number(v))}>
                <SelectTrigger className="h-9 text-sm w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {!isCompanyScopedUser && <SelectItem value="0">All Companies (default)</SelectItem>}
                  {companies.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          {/* Role — limited to finance + management for company-scoped users */}
          <div className="space-y-1.5 min-w-[160px]">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Role</label>
            <Select value={selectedRole} onValueChange={setSelectedRole}>
              <SelectTrigger className="h-9 text-sm w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                {visibleRoles.map((r) => <SelectItem key={r} value={r} className="capitalize">{r}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          {/* Designation — disabled for Management (no designation) */}
          <div className="space-y-1.5 min-w-[190px]">
            <label className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Designation</label>
            {selectedRole === "management" ? (
              <div className="h-9 px-3 rounded-md border border-input bg-muted/30 flex items-center text-sm text-muted-foreground cursor-not-allowed select-none">
                Not applicable
              </div>
            ) : (
              <Select value={selectedDesig} onValueChange={setSelectedDesig}>
                <SelectTrigger className="h-9 text-sm w-full"><SelectValue placeholder="Select designation" /></SelectTrigger>
                <SelectContent>
                  {(MENU_DESIGNATIONS[selectedRole] ?? []).map((d) => (
                    <SelectItem key={d} value={d}>{d}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </div>

        {/* Context pill — shows what you're editing */}
        {selectedRole && (
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
            <span>Editing:</span>
            <Badge variant="outline" className="text-xs">{selectedCompanyName}</Badge>
            <span>·</span>
            <Badge variant="outline" className="text-xs capitalize">{selectedRole}</Badge>
            {selectedDesig && selectedRole !== "management" && <>
              <span>·</span>
              <Badge variant="outline" className="text-xs">{selectedDesig}</Badge>
            </>}
          </div>
        )}
      </div>

      {/* ── Permissions table ── */}
      {isLoading ? (
        <div className="space-y-2">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-12 w-full rounded-lg" />)}
        </div>
      ) : data && (
        <div className="bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-900/50">
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider w-1/3">Screen Name</th>
                {COLUMNS.map((col) => (
                  <th key={col.key} className="text-center px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider">{col.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filteredMenus.length === 0 ? (
                <tr>
                  <td colSpan={7} className="text-center py-12 text-slate-400 text-sm">
                    <p className="font-medium">No menu items found</p>
                    <p className="text-xs mt-1">Select a role or designation to view menu access</p>
                  </td>
                </tr>
              ) : filteredMenus.map((menu: MenuItem, idx: number) => {
                const row     = pending[menu.id] ?? { can_read: false, can_create: false, can_update: false, can_delete: false };
                const visible = row.can_read;
                return (
                  <tr
                    key={menu.id}
                    className={`border-b border-slate-100 dark:border-slate-700 transition-colors
                      ${visible
                        ? (idx % 2 === 0 ? 'bg-white dark:bg-slate-800' : 'bg-slate-50/50 dark:bg-slate-800/50')
                        : 'bg-slate-50 dark:bg-slate-900'}
                      ${visible ? 'hover:bg-blue-50/30 dark:hover:bg-blue-900/10' : ''}`}
                  >
                    <td className="px-4 py-3">
                      <span className={`font-medium ${visible ? "text-foreground" : "text-slate-400 italic"}`}>
                        {menu.menu_name}
                        {!visible && <span className="ml-2 text-xs text-slate-300">(not visible)</span>}
                      </span>
                    </td>
                    {COLUMNS.map((col) => {
                      const db      = dbKey(col.key);
                      const checked = row[db];
                      const disabled = readOnly || !perm.can_update ||
                        (col.key !== "visible" && col.key !== "can_read" && !row.can_read);
                      return (
                        <td key={col.key} className="px-4 py-3 text-center">
                          <CheckboxToggle
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleToggle(menu.id, col.key)}
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
          {perm.can_update && (
            <div className="flex justify-between items-center pt-4 px-4 pb-4 mt-2 border-t border-slate-200 dark:border-slate-700">
              <p className="text-xs text-slate-400">Changes apply on next login or role switch</p>
              <button
                onClick={handleSave}
                disabled={!isDirty || isSaving}
                className="flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-semibold text-white transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ background: "hsl(222, 60%, 20%)" }}
              >
                <Save className="w-4 h-4" />
                {isSaving ? "Saving…" : "Save Changes"}
              </button>
            </div>
          )}
        </div>
      )}

      {isDirty && (
        <p className="text-xs text-amber-600 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-amber-500 inline-block" />
          You have unsaved changes — click <strong>Save Changes</strong> to apply.
        </p>
      )}
    </div>
  );
}
