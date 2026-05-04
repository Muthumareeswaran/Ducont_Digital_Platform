import { createContext, useContext, useState, useCallback, ReactNode } from "react";
import { AuthUser, RoutePermission, RoleEntry, CompanyOption, RegionOption, authApi } from "@/lib/api";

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

interface AppContextType {
  // Legacy role enum (used by older components)
  role: Role;
  // Auth
  isLoggedIn: boolean;
  setIsLoggedIn: (v: boolean) => void;
  currentUser: AuthUser | null;
  setCurrentUser: (user: AuthUser | null) => void;
  logout: () => void;
  // Req 1: RBAC
  activeRole: string;
  activeDesignation: string;
  allRoles: RoleEntry[];
  routePerms: Record<string, RoutePermission>;
  switchRole: (role: string, designation: string) => Promise<void>;
  getPermissions: (route: string) => RoutePermission;
  // Req 2: Multi-company / multi-region
  activeCompanyId: number | null;
  activeRegionId: string | null;
  availableCompanies: CompanyOption[];
  availableRegions: RegionOption[];
  requiresContextSelection: boolean;
  switchContext: (companyId: number, regionId: string) => Promise<void>;
  activeCompany: CompanyOption | null;
  activeRegion: RegionOption | null;
  // Country / currency display
  country: Country;
  setCountry: (country: Country) => void;
  formatCurrency: (amount: number) => string;
  // Legacy company filter (kept for API compatibility)
  selectedCompany: string;
  setSelectedCompany: (company: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider = ({ children }: { children: ReactNode }) => {
  const [currentUser, setCurrentUserState]   = useState<AuthUser | null>(null);
  const [isLoggedIn, setIsLoggedIn]          = useState(false);
  const [activeRole, setActiveRole]          = useState<string>("management");
  const [activeDesignation, setActiveDesig]  = useState<string>("");
  const [allRoles, setAllRoles]              = useState<RoleEntry[]>([]);
  const [routePerms, setRoutePerms]          = useState<Record<string, RoutePermission>>(EMPTY_PERMS);
  // Req 2 state
  const [activeCompanyId, setActiveCompanyId]         = useState<number | null>(null);
  const [activeRegionId, setActiveRegionId]           = useState<string | null>(null);
  const [availableCompanies, setAvailableCompanies]   = useState<CompanyOption[]>([]);
  const [availableRegions, setAvailableRegions]       = useState<RegionOption[]>([]);
  const [requiresContextSelection, setRequiresCtx]   = useState(false);
  // Display
  const [country, setCountry]                = useState<Country>(countries[0]);
  const [selectedCompany, setSelectedCompany] = useState<string>("");

  const role: Role = (["admin","finance","hr","management"].includes(activeRole)
    ? activeRole : "management") as Role;

  const activeCompany = availableCompanies.find((c) => c.id === activeCompanyId) ?? null;
  const activeRegion  = availableRegions.find((r) => r.id === activeRegionId)    ?? null;

  const setCurrentUser = (user: AuthUser | null) => {
    setCurrentUserState(user);
    if (user) {
      const r = (user.activeRole ?? user.role ?? "management").toLowerCase();
      const d = user.activeDesignation ?? user.designation ?? "";
      setActiveRole(r);
      setActiveDesig(d);
      setAllRoles(user.allRoles ?? [{ role: r, designation: d, is_primary: true }]);
      setRoutePerms(user.permissions ?? EMPTY_PERMS);
      // Req 2
      setAvailableCompanies(user.availableCompanies ?? []);
      setAvailableRegions(user.availableRegions ?? []);
      setRequiresCtx(user.requiresContextSelection ?? false);
      setActiveCompanyId(user.activeCompanyId ?? null);
      setActiveRegionId(user.activeRegionId ?? null);
      if (user.company) setSelectedCompany(user.company);
    }
  };

  const switchRole = useCallback(async (role: string, designation: string) => {
    if (!currentUser) return;
    const result = await authApi.switchRole(currentUser.id, role, designation);
    setActiveRole(result.activeRole);
    setActiveDesig(result.activeDesignation);
    setRoutePerms(result.permissions);
    setCurrentUserState((prev) => prev ? {
      ...prev,
      activeRole: result.activeRole,
      activeDesignation: result.activeDesignation,
      permissions: result.permissions,
    } : prev);
  }, [currentUser]);

  const switchContext = useCallback(async (companyId: number, regionId: string) => {
    if (!currentUser) return;
    await authApi.switchContext(currentUser.id, companyId, regionId);
    setActiveCompanyId(companyId);
    setActiveRegionId(regionId);
    setRequiresCtx(false);
  }, [currentUser]);

  const getPermissions = useCallback((route: string): RoutePermission => {
    return routePerms[route] ?? DEFAULT_PERM;
  }, [routePerms]);

  const logout = () => {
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
