import { useApp, countries } from "@/contexts/AppContext";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, ChevronDown, LogOut, MapPin, RefreshCw, Search, Settings, User } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

const TopNavbar = () => {
  const {
    country, setCountry,
    currentUser,
    activeRole, activeDesignation,
    allRoles,
    switchRole,
    logout,
    // Req 2: context
    activeCompany, activeRegion,
    requiresContextSelection,
  } = useApp();
  const navigate  = useNavigate();
  const { toast } = useToast();

  const displayName  = currentUser?.full_name || "User";
  const displayEmail = currentUser?.email || "";
  const initials     = displayName.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase();

  const roleKey     = `${activeRole}|${activeDesignation}`;
  const isMultiRole = allRoles.length > 1;

  // Role label format: "Finance · Finance Manager"
  const makeRoleLabel = (role: string, designation: string) => {
    const r = capitalize(role);
    return designation ? `${r} · ${designation}` : r;
  };
  const currentRoleLabel = makeRoleLabel(activeRole, activeDesignation);

  const handleRoleSwitch = async (value: string) => {
    const [role, designation] = value.split("|");
    try {
      await switchRole(role, designation);
      toast({ title: "Role switched", description: makeRoleLabel(role, designation) });
      navigate("/dashboard");
    } catch {
      toast({ title: "Role switch failed", variant: "destructive" });
    }
  };

  // Context label: "FSM-ME · ME"
  const contextLabel = activeCompany && activeRegion
    ? `${activeCompany.code} · ${activeRegion.id}`
    : null;
  const needsContext = requiresContextSelection && !contextLabel;

  return (
    <header className="h-16 border-b border-border bg-card/80 backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
      <div className="flex items-center gap-3 flex-1">
        <SidebarTrigger className="text-muted-foreground hover:text-foreground hidden md:flex" />
        <div className="hidden md:flex items-center relative max-w-sm flex-1">
          <Search className="w-4 h-4 absolute left-3 text-muted-foreground" />
          <Input
            placeholder="Search anything..."
            className="pl-9 h-9 bg-muted/40 border-transparent focus-visible:bg-card focus-visible:border-border"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">

        {/* ── Role selector / badge ─────────────────────────── */}
        {isMultiRole ? (
          <Select value={roleKey} onValueChange={handleRoleSwitch}>
            <SelectTrigger className="w-auto h-9 text-xs gap-2 bg-accent border-accent font-medium">
              <span className="hidden sm:inline text-muted-foreground font-normal">Role:</span>
              <SelectValue>{currentRoleLabel}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {allRoles.map((r) => {
                const key   = `${r.role}|${r.designation}`;
                const label = makeRoleLabel(r.role, r.designation);
                return <SelectItem key={key} value={key}>{label}</SelectItem>;
              })}
            </SelectContent>
          </Select>
        ) : (
          <Badge variant="secondary" className="h-9 px-3 text-xs font-medium hidden sm:flex items-center gap-2">
            <span className="text-muted-foreground font-normal">Role:</span>
            {currentRoleLabel}
          </Badge>
        )}

        {/* ── Context indicator: Company · Region [Switch] ─── */}
        {needsContext ? (
          <button
            onClick={() => navigate("/select-context")}
            className="h-9 px-3 rounded-lg text-xs font-medium bg-amber-50 border border-amber-200 text-amber-700 flex items-center gap-1.5 hover:bg-amber-100 transition-colors"
          >
            <MapPin className="w-3.5 h-3.5" />
            Select Context
          </button>
        ) : contextLabel ? (
          <div className="hidden sm:flex items-center gap-1.5 h-9 px-3 rounded-lg bg-muted border border-border text-xs">
            <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
            <span className="font-medium text-foreground">{contextLabel}</span>
            <button
              onClick={() => navigate("/select-context")}
              className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
              title="Switch context"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
        ) : null}

        {/* ── Country Switcher ─────────────────────────────── */}
        <Select value={country.code} onValueChange={(v) => setCountry(countries.find((c) => c.code === v)!)}>
          <SelectTrigger className="w-auto h-9 text-xs gap-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {countries.map((c) => (
              <SelectItem key={c.code} value={c.code}>
                {c.flag} {c.name} · {c.currency}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* ── Notifications ───────────────────────────────── */}
        <button className="relative p-2 rounded-lg hover:bg-muted transition-colors" aria-label="Notifications">
          <Bell className="w-4 h-4 text-muted-foreground" />
          <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-destructive rounded-full ring-2 ring-card" />
        </button>

        {/* ── Profile ─────────────────────────────────────── */}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 hover:bg-muted p-1 pr-2 rounded-xl transition-colors">
            <Avatar className="w-9 h-9 ring-2 ring-border">
              <AvatarFallback className="gradient-primary text-white text-xs font-semibold">{initials}</AvatarFallback>
            </Avatar>
            <div className="hidden sm:flex flex-col items-start leading-tight">
              <span className="text-xs font-semibold text-foreground">{displayName}</span>
              <span className="text-[10px] text-muted-foreground">{currentRoleLabel}</span>
            </div>
            <ChevronDown className="w-3 h-3 text-muted-foreground hidden sm:block" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col">
                <span className="text-sm font-semibold">{displayName}</span>
                <span className="text-xs text-muted-foreground">{displayEmail}</span>
                {contextLabel && (
                  <span className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3 h-3" /> {contextLabel}
                  </span>
                )}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem><User className="w-4 h-4 mr-2" /> Profile</DropdownMenuItem>
            <DropdownMenuItem><Settings className="w-4 h-4 mr-2" /> Settings</DropdownMenuItem>
            {contextLabel && (
              <DropdownMenuItem onClick={() => navigate("/select-context")}>
                <RefreshCw className="w-4 h-4 mr-2" /> Switch Context
              </DropdownMenuItem>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => { logout(); navigate("/"); }}
              className="text-destructive focus:text-destructive"
            >
              <LogOut className="w-4 h-4 mr-2" /> Sign Out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
};

export default TopNavbar;
