import { useApp } from "@/contexts/AppContext";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Bell, Building2, ChevronDown, FileText, LogOut, MapPin, Receipt, RefreshCw, Settings, User } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useNavigate } from "react-router-dom";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { userNotificationsApi, AppNotification } from "@/lib/api";

function timeAgo(dateStr: string) {
  const mins = Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function capitalize(s: string) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

const TopNavbar = () => {
  const {
    currentUser,
    activeRole, activeDesignation,
    allRoles,
    switchRole,
    logout,
    activeRegion,
    requiresContextSelection,
    activeCompanyName,
  } = useApp();
  const isFinanceExecutive = activeRole === 'finance' && activeDesignation === 'Finance Executive';
  const isFinanceManager   = activeRole === 'finance' && activeDesignation === 'Finance Manager';
  const navigate  = useNavigate();
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: notifications = [] } = useQuery<AppNotification[]>({
    queryKey: ['user_notifications'],
    queryFn:  userNotificationsApi.list,
    enabled:  isFinanceManager,
    refetchInterval: 30_000,
  });
  const unreadCount = notifications.filter(n => !n.is_read).length;

  const markRead = async (id: number) => {
    await userNotificationsApi.markRead(id);
    qc.invalidateQueries({ queryKey: ['user_notifications'] });
  };
  const markAllRead = async () => {
    await userNotificationsApi.markRead(0);
    qc.invalidateQueries({ queryKey: ['user_notifications'] });
  };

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

  const contextLabel = activeRegion ? activeRegion.id : null;
  const needsContext = requiresContextSelection && !contextLabel;

  return (
    <header className="h-16 border-b border-border bg-card/80 backdrop-blur-xl flex items-center justify-between px-4 sm:px-6 sticky top-0 z-30">
      <div className="flex items-center gap-3 flex-1">
        <SidebarTrigger className="text-muted-foreground hover:text-foreground hidden md:flex" />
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
            {isFinanceExecutive && activeCompanyName ? (
              <>
                <Building2 className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="font-medium text-foreground">{activeCompanyName}</span>
                <span className="text-muted-foreground">· {contextLabel}</span>
              </>
            ) : (
              <>
                <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                <span className="font-medium text-foreground">{contextLabel}</span>
              </>
            )}
            <button
              onClick={() => navigate("/select-context")}
              className="ml-1 text-muted-foreground hover:text-foreground transition-colors"
              title="Switch context"
            >
              <RefreshCw className="w-3 h-3" />
            </button>
          </div>
        ) : null}

        {/* ── Notifications (Finance Manager only) ────────── */}
        {isFinanceManager && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="relative p-2 rounded-lg hover:bg-muted transition-colors" aria-label="Notifications">
                <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'text-foreground' : 'text-muted-foreground'}`} />
                {notifications.length > 0 && (
                  <span className={`absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] rounded-full ring-2 ring-card text-[9px] font-bold text-white flex items-center justify-center px-1 ${unreadCount > 0 ? 'bg-destructive' : 'bg-slate-400'}`}>
                    {notifications.length > 9 ? '9+' : notifications.length}
                  </span>
                )}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80 p-0">
              <div className="flex items-center justify-between px-3 py-2.5 border-b">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">Notifications</span>
                  {notifications.length > 0 && (
                    <span className="text-xs bg-muted text-muted-foreground font-medium px-1.5 py-0.5 rounded-full">
                      {notifications.length}
                    </span>
                  )}
                </div>
                {unreadCount > 0 && (
                  <button onClick={markAllRead} className="text-xs text-primary hover:underline">
                    Mark all read
                  </button>
                )}
              </div>
              <div className="max-h-[400px] overflow-y-auto">
                {notifications.length === 0 ? (
                  <div className="px-4 py-8 text-center">
                    <Bell className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
                    <p className="text-xs text-muted-foreground">No notifications yet</p>
                  </div>
                ) : (
                  notifications.map(n => (
                    <div
                      key={n.id}
                      onClick={() => { if (!n.is_read) markRead(n.id); }}
                      className={`flex items-start gap-3 px-3 py-2.5 border-b last:border-0 cursor-pointer hover:bg-muted/50 transition-colors ${!n.is_read ? 'bg-blue-50/60' : ''}`}
                    >
                      <div className={`mt-0.5 w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${n.type === 'invoice_created' ? 'bg-blue-100' : 'bg-orange-100'}`}>
                        {n.type === 'invoice_created'
                          ? <FileText className="w-3.5 h-3.5 text-blue-600" />
                          : <Receipt  className="w-3.5 h-3.5 text-orange-500" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-semibold truncate">{n.title}</p>
                        <p className="text-xs text-muted-foreground truncate">{n.message}</p>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{timeAgo(n.created_at)}</p>
                      </div>
                      {!n.is_read && <div className="w-2 h-2 bg-blue-500 rounded-full mt-1.5 shrink-0" />}
                    </div>
                  ))
                )}
              </div>
            </DropdownMenuContent>
          </DropdownMenu>
        )}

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
                    {isFinanceExecutive && activeCompanyName
                      ? <><Building2 className="w-3 h-3" /> {activeCompanyName}</>
                      : <><MapPin className="w-3 h-3" /> {contextLabel}</>
                    }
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
