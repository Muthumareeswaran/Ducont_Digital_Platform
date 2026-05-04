import { Outlet, Navigate, useLocation } from "react-router-dom";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/AppSidebar";
import TopNavbar from "@/components/TopNavbar";
import { useIsMobile } from "@/hooks/use-mobile";
import { useApp } from "@/contexts/AppContext";

const DashboardLayout = () => {
  const isMobile = useIsMobile();
  const { isLoggedIn, getPermissions } = useApp();
  const location = useLocation();

  if (!isLoggedIn) {
    return <Navigate to="/" state={{ from: location }} replace />;
  }

  // Derive the route key from the current path
  // Exact match for /dashboard, prefix match for sub-routes
  const path = location.pathname;
  const route = path === "/dashboard" ? "/dashboard" : path.replace(/\/$/, "");

  // If the user has explicit perms loaded (non-empty routePerms) and can_read is false → 403
  const perm = getPermissions(route);
  const routeIsKnown = perm.menu_id !== 0;
  if (routeIsKnown && !perm.can_read) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="text-center space-y-2">
          <h1 className="text-4xl font-bold text-muted-foreground">403</h1>
          <p className="text-muted-foreground">You don't have permission to view this page.</p>
        </div>
      </div>
    );
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full">
        <AppSidebar />
        <div className={`flex-1 flex flex-col min-w-0 ${isMobile ? "pl-14" : ""}`}>
          <TopNavbar />
          <main className="flex-1 bg-background overflow-auto">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
};

export default DashboardLayout;
