import { createContext, useContext, useState, useCallback, useEffect, ReactNode } from "react";
import { AuthUser, RoutePermission, RoleEntry, CompanyOption, RegionOption, authApi, setApiContext } from "@/lib/api";

export type Role = "admin" | "finance" | "hr" | "management";

export interface Country {
  code: string;
  name: string;
  flag: string;
  currency: string;
  currencySymbol: string;
  dateFormat: string;
}

// eslint-disable-next-line react-refresh/only-export-components
export const countries: Country[] = [
  { code: "AE", name: "UAE",          flag: "🇦🇪", currency: "AED", currencySymbol: "AED", dateFormat: "DD/MM/YYYY" },
  { code: "SA", name: "Saudi Arabia", flag: "🇸🇦", currency: "SAR", currencySymbol: "SAR", dateFormat: "DD/MM/YYYY" },
  { code: "IN", name: "India",        flag: "🇮🇳", currency: "INR", currencySymbol: "₹",   dateFormat: "DD/MM/YYYY" },
  { code: "US", name: "USA",          flag: "🇺🇸", currency: "USD", currencySymbol: "$",   dateFormat: "MM/DD/YYYY" },
  { code: "GB", name: "UK",           flag: "🇬🇧", currency: "GBP", currencySymbol: "£",   dateFormat: "DD/MM/YYYY" },
];

const EMPTY_PERMS: Record<string, RoutePermission> = {};

const DEFAULT_PERM: RoutePermission = {
  menu_id: 0, menu_name: "", icon_name: "", group_label: "", display_order: 0,
  can_create: false, can_read: false, can_update: false, can_delete: false,
};

// ─── localStorage session helpers ─────────────────────────────────────────────

const LS_KEY = 'ddp_session';

interface StoredSession {
  user: AuthUser;
  activeRegionId: string | null;
  activeCompanyId:   number | null;
  activeCompanyCode: string;
  activeCompanyName: string;
}

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function saveSession(
  user: AuthUser,
  regionId: string | null,
  companyId: number | null = null,
  companyCode = '',
  companyName = '',
) {
  try {
    const { plain_password: _, ...safeUser } = user as AuthUser & { plain_password?: string };
    localStorage.setItem(LS_KEY, JSON.stringify({
      user: safeUser,
      activeRegionId: regionId,
      activeCompanyId:   companyId,
      activeCompanyCode: companyCode,
      activeCompanyName: companyName,
    }));
  } catch { /* noop */ }
}

function clearSession() {
  try { localStorage.removeItem(LS_KEY); } catch { /* noop */ }
}

// ─── Context type ──────────────────────────────────────────────────────────────

interface AppContextType {
  role: Role;
  isLoggedIn: boolean;
  setIsLoggedIn: (v: boolean) => void;
  currentUser: AuthUser | null;
  setCurrentUser: (user: AuthUser | null) => void;
  logout: () => void;
  activeRole: string;
  activeDesignation: string;
  allRoles: RoleEntry[];
  routePerms: Record<string, RoutePermission>;
  switchRole: (role: string, designation: string) => Promise<void>;
  getPermissions: (route: string) => RoutePermission;
  activeRegionId: string | null;
  availableCompanies: CompanyOption[];
  availableRegions: RegionOption[];
  requiresContextSelection: boolean;
  switchContext: (regionId: string, company?: { id: number; code: string; name: string } | null) => Promise<void>;
  activeRegion: RegionOption | null;
  country: Country;
  setCountry: (country: Country) => void;
  formatCurrency: (amount: number) => string;
  selectedCompany: string;
  setSelectedCompany: (company: string) => void;
  // Finance Executive company context
  activeCompanyId:   number | null;
  activeCompanyCode: string;
  activeCompanyName: string;
  setActiveCompany:  (company: { id: number; code: string; name: string } | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [sessionInit] = useState<StoredSession | null>(loadSession);

  const [currentUser, setCurrentUserState]   = useState<AuthUser | null>(sessionInit?.user ?? null);
  const [isLoggedIn, setIsLoggedIn]          = useState<boolean>(!!sessionInit?.user);
  const [activeRole, setActiveRole]          = useState<string>(() => {
    const u = sessionInit?.user;
    return u ? (u.activeRole ?? u.role ?? "management").toLowerCase() : "management";
  });
  const [activeDesignation, setActiveDesig]  = useState<string>(
    () => sessionInit?.user?.activeDesignation ?? sessionInit?.user?.designation ?? ""
  );
  const [allRoles, setAllRoles]              = useState<RoleEntry[]>(() => {
    const u = sessionInit?.user;
    if (!u) return [];
    const r = (u.activeRole ?? u.role ?? "management").toLowerCase();
    const d = u.activeDesignation ?? u.designation ?? "";
    return u.allRoles ?? [{ role: r, designation: d, is_primary: true }];
  });
  const [routePerms, setRoutePerms]          = useState<Record<string, RoutePermission>>(
    () => sessionInit?.user?.permissions ?? EMPTY_PERMS
  );
  const [activeRegionId, setActiveRegionId]   = useState<string | null>(() => {
    // Role/designation overrides must be checked BEFORE session restore
    const r = (sessionInit?.user?.activeRole ?? sessionInit?.user?.role ?? '').toLowerCase();
    const d = (sessionInit?.user?.activeDesignation ?? sessionInit?.user?.designation ?? '');
    if (r === 'management') return 'all';
    if (r === 'finance' && d === 'Finance Manager') return ''; // all regions, ignore cached region
    if (sessionInit?.activeRegionId != null) return sessionInit.activeRegionId;
    return null;
  });
  const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>(
    () => sessionInit?.user?.availableCompanies ?? []
  );
  const [availableRegions, setAvailableRegions]     = useState<RegionOption[]>(
    () => sessionInit?.user?.availableRegions ?? []
  );
  const [requiresContextSelection, setRequiresCtx] = useState<boolean>(() => {
    const u = sessionInit?.user;
    if (!u) return false;
    const r = (u.activeRole ?? u.role ?? '').toLowerCase();
    const d = (u.activeDesignation ?? u.designation ?? '');
    if (r === 'management') return false;
    if (r === 'finance' && d === 'Finance Manager') return false;
    const isFinanceExecutive = r === 'finance' && d === 'Finance Executive';
    if (isFinanceExecutive) {
      // Finance Executive needs BOTH region AND company selected
      return sessionInit?.activeRegionId === null || (sessionInit?.activeCompanyId ?? null) === null;
    }
    if (sessionInit!.activeRegionId === null) return u.requiresContextSelection ?? false;
    return false;
  });
  const [country, setCountry]                 = useState<Country>(countries[0]);
  const [selectedCompany, setSelectedCompany] = useState<string>(
    () => sessionInit?.user?.company ?? ""
  );
  const [activeCompanyId,   setActiveCompanyId]   = useState<number | null>(
    () => sessionInit?.activeCompanyId ?? null
  );
  const [activeCompanyCode, setActiveCompanyCode] = useState<string>(
    () => sessionInit?.activeCompanyCode ?? ""
  );
  const [activeCompanyName, setActiveCompanyName] = useState<string>(
    () => sessionInit?.activeCompanyName ?? ""
  );

  const role: Role = (["admin","finance","hr","management"].includes(activeRole)
    ? activeRole : "management") as Role;

  const activeRegion = availableRegions.find((r) => r.id === activeRegionId) ?? null;

  // Keep API context headers in sync whenever region changes
  useEffect(() => {
    setApiContext(activeRegionId ?? '');
  }, [activeRegionId]);

  const setCurrentUser = (user: AuthUser | null) => {
    setCurrentUserState(user);
    if (user) {
      const r = (user.activeRole ?? user.role ?? "management").toLowerCase();
      const d = user.activeDesignation ?? user.designation ?? "";
      setActiveRole(r);
      setActiveDesig(d);
      setAllRoles(user.allRoles ?? [{ role: r, designation: d, is_primary: true }]);
      setRoutePerms(user.permissions ?? EMPTY_PERMS);
      setAvailableCompanies(user.availableCompanies ?? []);
      setAvailableRegions(user.availableRegions ?? []);
      const isManagement      = r === 'management';
      const isFinanceManager  = r === 'finance' && d === 'Finance Manager';
      const isFinanceExecutive = r === 'finance' && d === 'Finance Executive';
      const rId = isManagement ? 'all' : (isFinanceManager ? '' : (user.activeRegionId ?? null));
      const needsCtx = isManagement || isFinanceManager
        ? false
        : isFinanceExecutive
          ? true   // Finance Executive always picks region + company on fresh login
          : (user.requiresContextSelection ?? false);
      setRequiresCtx(needsCtx);
      setActiveRegionId(rId);
      // Clear any previously stored company on fresh login for Finance Executive
      if (isFinanceExecutive) {
        setActiveCompanyId(null);
        setActiveCompanyCode("");
        setActiveCompanyName("");
      }
      if (user.company) setSelectedCompany(user.company);
      saveSession(user, rId);
    }
  };

  const setActiveCompany = (company: { id: number; code: string; name: string } | null) => {
    const id   = company?.id   ?? null;
    const code = company?.code ?? "";
    const name = company?.name ?? "";
    setActiveCompanyId(id);
    setActiveCompanyCode(code);
    setActiveCompanyName(name);
    if (currentUser) saveSession(currentUser, activeRegionId, id, code, name);
  };

  const switchRole = useCallback(async (role: string, designation: string) => {
    if (!currentUser) return;
    const result = await authApi.switchRole(currentUser.id, role, designation);
    setActiveRole(result.activeRole);
    setActiveDesig(result.activeDesignation);
    setRoutePerms(result.permissions);
    const updated: AuthUser = {
      ...currentUser,
      activeRole: result.activeRole,
      activeDesignation: result.activeDesignation,
      permissions: result.permissions,
    };
    setCurrentUserState(updated);
    saveSession(updated, activeRegionId);
  }, [currentUser, activeRegionId]);

  const switchContext = useCallback(async (
    regionId: string,
    company?: { id: number; code: string; name: string } | null,
  ) => {
    if (!currentUser) return;
    await authApi.switchContext(currentUser.id, regionId);
    setActiveRegionId(regionId);
    const d = currentUser.activeDesignation ?? currentUser.designation ?? '';
    const r = (currentUser.activeRole ?? currentUser.role ?? '').toLowerCase();
    const isFinanceExecutive = r === 'finance' && d === 'Finance Executive';
    if (!isFinanceExecutive) setRequiresCtx(false);
    const updated: AuthUser = { ...currentUser, activeRegionId: regionId };
    setCurrentUserState(updated);
    // If a company is supplied (Finance Executive context), save both atomically
    if (company !== undefined) {
      const cId   = company?.id   ?? null;
      const cCode = company?.code ?? '';
      const cName = company?.name ?? '';
      setActiveCompanyId(cId);
      setActiveCompanyCode(cCode);
      setActiveCompanyName(cName);
      if (cId !== null) setRequiresCtx(false);
      saveSession(updated, regionId, cId, cCode, cName);
    } else {
      saveSession(updated, regionId, activeCompanyId, activeCompanyCode, activeCompanyName);
    }
  }, [currentUser, activeCompanyId, activeCompanyCode, activeCompanyName]);

  const getPermissions = useCallback((route: string): RoutePermission => {
    return routePerms[route] ?? DEFAULT_PERM;
  }, [routePerms]);

  const logout = () => {
    clearSession();
    setApiContext('');
    setCurrentUserState(null);
    setIsLoggedIn(false);
    setActiveRole("management");
    setActiveDesig("");
    setAllRoles([]);
    setRoutePerms(EMPTY_PERMS);
    setActiveRegionId(null);
    setAvailableCompanies([]);
    setAvailableRegions([]);
    setRequiresCtx(false);
    setSelectedCompany("");
    setActiveCompanyId(null);
    setActiveCompanyCode("");
    setActiveCompanyName("");
  };

  const formatCurrency = (amount: number) =>
    `${country.currencySymbol} ${amount.toLocaleString()}`;

  return (
    <AppContext.Provider value={{
      role,
      isLoggedIn, setIsLoggedIn,
      currentUser, setCurrentUser,
      logout,
      activeRole, activeDesignation,
      allRoles,
      routePerms,
      switchRole,
      getPermissions,
      activeRegionId,
      availableCompanies, availableRegions,
      requiresContextSelection,
      switchContext,
      activeRegion,
      country, setCountry,
      formatCurrency,
      selectedCompany, setSelectedCompany,
      activeCompanyId, activeCompanyCode, activeCompanyName, setActiveCompany,
    }}>
      {children}
    </AppContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useWorkContext = () => {
  const { activeRegion } = useApp();
  return {
    region: activeRegion
      ? { name: activeRegion.name, code: activeRegion.id }
      : null,
  };
};
