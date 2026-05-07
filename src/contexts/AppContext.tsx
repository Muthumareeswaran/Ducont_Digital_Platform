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
  activeCompanyId: number | null;
  activeRegionId: string | null;
}

function loadSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as StoredSession) : null;
  } catch {
    return null;
  }
}

function saveSession(user: AuthUser, companyId: number | null, regionId: string | null) {
  try {
    // Strip plain_password before persisting
    const { plain_password: _, ...safeUser } = user as AuthUser & { plain_password?: string };
    localStorage.setItem(LS_KEY, JSON.stringify({ user: safeUser, activeCompanyId: companyId, activeRegionId: regionId }));
  } catch {}
}

function clearSession() {
  try { localStorage.removeItem(LS_KEY); } catch {}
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
  activeCompanyId: number | null;
  activeRegionId: string | null;
  availableCompanies: CompanyOption[];
  availableRegions: RegionOption[];
  requiresContextSelection: boolean;
  switchContext: (companyId: number, regionId: string) => Promise<void>;
  activeCompany: CompanyOption | null;
  activeRegion: RegionOption | null;
  country: Country;
  setCountry: (country: Country) => void;
  formatCurrency: (amount: number) => string;
  selectedCompany: string;
  setSelectedCompany: (company: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  // Rehydrate from localStorage synchronously — prevents flash-of-redirect on page refresh.
  // useState(fn) calls fn ONLY on mount; subsequent renders use the cached value.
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
  const [activeCompanyId, setActiveCompanyId] = useState<number | null>(sessionInit?.activeCompanyId ?? null);
  const [activeRegionId, setActiveRegionId]   = useState<string | null>(sessionInit?.activeRegionId ?? null);
  const [availableCompanies, setAvailableCompanies] = useState<CompanyOption[]>(
    () => sessionInit?.user?.availableCompanies ?? []
  );
  const [availableRegions, setAvailableRegions]     = useState<RegionOption[]>(
    () => sessionInit?.user?.availableRegions ?? []
  );
  const [requiresContextSelection, setRequiresCtx] = useState<boolean>(() => {
    const u = sessionInit?.user;
    if (!u) return false;
    // If we have a stored user but no context yet, flag it
    if (sessionInit.activeCompanyId === null || sessionInit.activeRegionId === null) {
      return u.requiresContextSelection ?? false;
    }
    return false;
  });
  const [country, setCountry]                 = useState<Country>(countries[0]);
  const [selectedCompany, setSelectedCompany] = useState<string>(
    () => sessionInit?.user?.company ?? ""
  );

  const role: Role = (["admin","finance","hr","management"].includes(activeRole)
    ? activeRole : "management") as Role;

  const activeCompany = availableCompanies.find((c) => c.id === activeCompanyId) ?? null;
  const activeRegion  = availableRegions.find((r) => r.id === activeRegionId)    ?? null;

  // Keep API context headers in sync whenever company/region changes
  useEffect(() => {
    if (activeCompany?.code && activeRegionId) {
      setApiContext(activeCompany.code, activeRegionId);
    }
  }, [activeCompany?.code, activeRegionId]);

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
      setRequiresCtx(user.requiresContextSelection ?? false);
      const cId = user.activeCompanyId ?? null;
      const rId = user.activeRegionId ?? null;
      setActiveCompanyId(cId);
      setActiveRegionId(rId);
      if (user.company) setSelectedCompany(user.company);
      saveSession(user, cId, rId);
    }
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
    saveSession(updated, activeCompanyId, activeRegionId);
  }, [currentUser, activeCompanyId, activeRegionId]);

  const switchContext = useCallback(async (companyId: number, regionId: string) => {
    if (!currentUser) return;
    await authApi.switchContext(currentUser.id, companyId, regionId);
    setActiveCompanyId(companyId);
    setActiveRegionId(regionId);
    setRequiresCtx(false);
    const updated: AuthUser = { ...currentUser, activeCompanyId: companyId, activeRegionId: regionId };
    setCurrentUserState(updated);
    saveSession(updated, companyId, regionId);
  }, [currentUser]);

  const getPermissions = useCallback((route: string): RoutePermission => {
    return routePerms[route] ?? DEFAULT_PERM;
  }, [routePerms]);

  const logout = () => {
    clearSession();
    setApiContext('', '');
    setCurrentUserState(null);
    setIsLoggedIn(false);
    setActiveRole("management");
    setActiveDesig("");
    setAllRoles([]);
    setRoutePerms(EMPTY_PERMS);
    setActiveCompanyId(null);
    setActiveRegionId(null);
    setAvailableCompanies([]);
    setAvailableRegions([]);
    setRequiresCtx(false);
    setSelectedCompany("");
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
      activeCompanyId, activeRegionId,
      availableCompanies, availableRegions,
      requiresContextSelection,
      switchContext,
      activeCompany, activeRegion,
      country, setCountry,
      formatCurrency,
      selectedCompany, setSelectedCompany,
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
};

/**
 * Convenience hook that exposes the selected work context in a structured shape.
 * Returns null for company/region until a context has been selected.
 */
export const useWorkContext = () => {
  const { activeCompany, activeRegion } = useApp();
  return {
    company: activeCompany
      ? { name: activeCompany.name, code: activeCompany.code, currency: activeCompany.currency }
      : null,
    region: activeRegion
      ? { name: activeRegion.name, code: activeRegion.id }
      : null,
  };
};
