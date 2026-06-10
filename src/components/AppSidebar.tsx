import {
  LayoutDashboard,
  BarChart3,
  Building2,
  UserCircle,
  Users,
  BookOpen,
  FileSignature,
  Receipt,
  TrendingUp,
  FolderKanban,
  PieChart,
  UserCog,
  Upload,
  Menu,
  Circle,
  Wallet,
  ChevronDown,
  ChevronRight,
  type LucideProps,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useState, useMemo } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSidebar } from "@/components/ui/sidebar";
import { useApp } from "@/contexts/AppContext";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import { RoutePermission } from "@/lib/api";

// ─── Icon map: icon_name string → Lucide component ───────────────────────────

type IconComponent = React.ComponentType<LucideProps>;

const ICON_MAP: Record<string, IconComponent> = {
  LayoutDashboard, BarChart3, Building2, UserCircle, Users,
  BookOpen, FileSignature, Receipt, TrendingUp, FolderKanban,
  PieChart, UserCog, Upload, Menu, Circle, Wallet,
};

function getIcon(name: string): IconComponent {
  return ICON_MAP[name] ?? Circle;
}

// ─── Build nav groups from routePerms ────────────────────────────────────────

type NavItem = { title: string; url: string; icon: IconComponent };
type NavGroup = { label: string; items: NavItem[]; defaultOpen: boolean };

function buildNavGroups(routePerms: Record<string, RoutePermission>): NavGroup[] {
  const groups: Record<string, NavItem[]> = {};
  const groupOrder: string[] = [];

  const sorted = Object.entries(routePerms).sort(
    ([, a], [, b]) => a.display_order - b.display_order
  );

  for (const [route, perm] of sorted) {
    if (!perm.can_read) continue;
    const label = perm.group_label || "Other";
    if (!groups[label]) {
      groups[label] = [];
      groupOrder.push(label);
    }
    groups[label].push({
      title: perm.menu_name,
      url: route,
      icon: getIcon(perm.icon_name),
    });
  }

  return groupOrder.map((label) => ({
    label,
    items: groups[label],
    defaultOpen: true,
  }));
}

// ─── Finance Executive master screens (hardcoded — not in routePerms) ────────

const FE_MASTER_ITEMS: NavItem[] = [
  { title: "Company Master",  url: "/dashboard/finance/company",  icon: Building2  },
  { title: "Customer Master", url: "/dashboard/finance/customer", icon: Users      },
  { title: "Employee Master", url: "/dashboard/finance/employee", icon: UserCircle },
  { title: "Menu Master",     url: "/dashboard/finance/menu",     icon: Menu       },
];

/** Merges FE master items into the existing Masters group (case-insensitive), or prepends a new one.
 *  Also prepends an OVERVIEW group with a Dashboard link if not already present in routePerms. */
function mergeFeGroups(navGroups: NavGroup[]): NavGroup[] {
  // 1. Merge master items — remove any stale routePerms entries that FE_MASTER_ITEMS replaces
  const feItemTitles = new Set(FE_MASTER_ITEMS.map((i) => i.title.toUpperCase()));
  const idx = navGroups.findIndex((g) => g.label.toUpperCase().includes("MASTER"));
  const withMasters = idx === -1
    ? [{ label: "MASTERS", defaultOpen: true, items: FE_MASTER_ITEMS }, ...navGroups]
    : navGroups.map((g, i) =>
        i === idx
          ? { ...g, items: [...g.items.filter((item) => !feItemTitles.has(item.title.toUpperCase())), ...FE_MASTER_ITEMS] }
          : g
      );

  // 2. Prepend Dashboard link if routePerms didn't include it
  const hasDashboard = withMasters.some((g) => g.items.some((item) => item.url === "/dashboard"));
  if (hasDashboard) return withMasters;
  return [
    { label: "OVERVIEW", defaultOpen: true, items: [{ title: "Dashboard", url: "/dashboard", icon: LayoutDashboard }] },
    ...withMasters,
  ];
}

// ─── Mobile: icon-only fixed sidebar ─────────────────────────────────────────

function MobileSidebar() {
  const { routePerms, activeDesignation } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const navGroups = useMemo(() => {
    const base = buildNavGroups(routePerms);
    return isFinanceExecutive ? mergeFeGroups(base) : base;
  }, [routePerms, isFinanceExecutive]);
  const allItems = useMemo(() => navGroups.flatMap((g) => g.items), [navGroups]);

  return (
    <TooltipProvider delayDuration={200}>
      <aside className="fixed left-0 top-0 h-full w-14 bg-sidebar border-r border-sidebar-border flex flex-col items-center py-3 gap-1 z-40">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-glow to-sidebar-primary flex items-center justify-center mb-3 shrink-0">
          <BarChart3 className="w-4 h-4 text-white" />
        </div>
        <div className="flex flex-col gap-0.5 flex-1 w-full px-1.5 overflow-y-auto">
          {allItems.map((item) => (
            <Tooltip key={item.url}>
              <TooltipTrigger asChild>
                <NavLink
                  to={item.url}
                  end={item.url === "/dashboard"}
                  className="flex items-center justify-center w-full h-10 rounded-lg text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-all"
                  activeClassName="!bg-sidebar-accent !text-sidebar-foreground"
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                </NavLink>
              </TooltipTrigger>
              <TooltipContent side="right" className="text-xs font-medium">
                {item.title}
              </TooltipContent>
            </Tooltip>
          ))}
        </div>
      </aside>
    </TooltipProvider>
  );
}

// ─── Desktop nav group ────────────────────────────────────────────────────────

function DesktopNavGroup({ group, collapsed }: { group: NavGroup; collapsed: boolean }) {
  const [open, setOpen] = useState(group.defaultOpen);

  if (collapsed) {
    return (
      <SidebarGroup>
        <SidebarGroupContent>
          <SidebarMenu className="gap-0.5">
            {group.items.map((item) => (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton asChild className="h-9 justify-center">
                  <TooltipProvider delayDuration={200}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <NavLink
                          to={item.url}
                          end={item.url === "/dashboard"}
                          className="flex items-center justify-center rounded-lg text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-sidebar-foreground transition-all"
                          activeClassName="!bg-sidebar-accent !text-sidebar-foreground"
                        >
                          <item.icon className="w-4 h-4 shrink-0" />
                        </NavLink>
                      </TooltipTrigger>
                      <TooltipContent side="right" className="text-xs">{item.title}</TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      </SidebarGroup>
    );
  }

  return (
    <SidebarGroup>
      <SidebarGroupLabel
        className="text-[10px] uppercase tracking-widest text-sidebar-foreground/40 px-3 flex items-center justify-between cursor-pointer select-none hover:text-sidebar-foreground/60 transition-colors"
        onClick={() => setOpen((v) => !v)}
      >
        {group.label}
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      </SidebarGroupLabel>
      {open && (
        <SidebarGroupContent>
          <SidebarMenu className="gap-0.5">
            {group.items.map((item) => (
              <SidebarMenuItem key={item.url}>
                <SidebarMenuButton asChild className="h-9">
                  <NavLink
                    to={item.url}
                    end={item.url === "/dashboard"}
                    className="rounded-lg transition-all text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
                    activeClassName="!bg-sidebar-accent !text-sidebar-foreground font-medium relative before:absolute before:left-0 before:top-1.5 before:bottom-1.5 before:w-0.5 before:bg-sidebar-primary before:rounded-r"
                  >
                    <item.icon className="mr-2 h-4 w-4 shrink-0" />
                    <span className="text-sm truncate">{item.title}</span>
                  </NavLink>
                </SidebarMenuButton>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarGroupContent>
      )}
    </SidebarGroup>
  );
}

// ─── Desktop sidebar ──────────────────────────────────────────────────────────

function DesktopSidebar() {
  const { state } = useSidebar();
  const { currentUser, activeDesignation, activeRole, routePerms } = useApp();
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const collapsed   = state === "collapsed";
  const navGroups   = useMemo(() => {
    const base = buildNavGroups(routePerms);
    return isFinanceExecutive ? mergeFeGroups(base) : base;
  }, [routePerms, isFinanceExecutive]);

  const initials = (currentUser?.full_name ?? "U")
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const footerLabel = activeDesignation || activeRole || currentUser?.role || "";

  return (
    <Sidebar collapsible="icon" className="border-r border-sidebar-border hidden md:flex">
      <SidebarHeader className="p-3 border-b border-sidebar-border/50">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary-glow to-sidebar-primary flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          {!collapsed && (
            <div className="flex flex-col leading-tight min-w-0">
              <span className="font-bold text-base text-sidebar-foreground truncate">Ducont</span>
              <span className="text-[10px] uppercase tracking-widest text-sidebar-foreground/50">Digital Platform</span>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2 py-3 overflow-y-auto">
        {navGroups.map((group) => (
          <DesktopNavGroup key={group.label} group={group} collapsed={collapsed} />
        ))}
      </SidebarContent>

      {!collapsed && (
        <SidebarFooter className="p-3 border-t border-sidebar-border/50">
          <div className="flex items-center gap-2 px-1">
            <div className="w-7 h-7 rounded-full bg-sidebar-accent flex items-center justify-center text-xs font-bold text-sidebar-foreground shrink-0">
              {initials}
            </div>
            <div className="flex flex-col leading-tight flex-1 min-w-0">
              <span className="text-xs font-medium text-sidebar-foreground truncate">
                {currentUser?.full_name ?? "User"}
              </span>
              <span className="text-[10px] text-sidebar-foreground/50 truncate">{footerLabel}</span>
            </div>
          </div>
        </SidebarFooter>
      )}
    </Sidebar>
  );
}

// ─── Export ───────────────────────────────────────────────────────────────────

export function AppSidebar() {
  const isMobile = useIsMobile();
  return isMobile ? <MobileSidebar /> : <DesktopSidebar />;
}
