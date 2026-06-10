import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from "@/contexts/AppContext";
import { Component, ReactNode } from "react";

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: "monospace" }}>
          <h2 style={{ color: "red" }}>Runtime Error</h2>
          <pre style={{ whiteSpace: "pre-wrap", color: "#333", fontSize: 13 }}>
            {(this.state.error as Error).message}
            {"\n\n"}
            {(this.state.error as Error).stack}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
import { Navigate } from "react-router-dom";
import { useApp } from "./contexts/AppContext";
import Login from "./pages/Login";
import ContextSelection from "./pages/ContextSelection";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";

/** Guard: redirects to /dashboard if the current user is not Finance Executive */
function FinanceExecutiveGuard({ children }: { children: React.ReactNode }) {
  const { activeDesignation } = useApp();
  if (activeDesignation !== 'Finance Executive') return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

// Masters
import CompanyMaster from "./pages/masters/CompanyMaster";
import CustomerMaster from "./pages/masters/CustomerMaster";
import EmployeeMaster from "./pages/masters/EmployeeMaster";
import RevenueExpenseMaster from "./pages/masters/RevenueExpenseMaster";

// Finance
import SalesContracts from "./pages/finance/SalesContracts";
import InvoiceBilling from "./pages/finance/InvoiceBilling";
import ProfitLossReport from "./pages/finance/ProfitLossReport";
import Expense from "./pages/finance/Expense";

// Projects
import ProjectMaster from "./pages/projects/ProjectMaster";
import ResourceAllocation from "./pages/projects/ResourceAllocation";
import ProjectCostingReport from "./pages/projects/ProjectCostingReport";

// Management
import ManagementPnL from "./pages/Management/ManagementPnL";

// Settings
import UserManagement from "./pages/settings/UserManagement";
import DataUpload from "./pages/settings/DataUpload";
import MenuMaster from "./pages/settings/MenuMaster";

const queryClient = new QueryClient();

const App = () => (
  <ErrorBoundary>
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AppProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Login />} />
            <Route path="/select-context" element={<ContextSelection allowCancel />} />
            <Route path="/dashboard" element={<DashboardLayout />}>
              <Route index element={<Dashboard />} />

              {/* Masters */}
              <Route path="masters/company" element={<CompanyMaster />} />
              <Route path="masters/customer" element={<CustomerMaster />} />
              <Route path="masters/employee" element={<EmployeeMaster />} />
              <Route path="masters/revenue-expense" element={<RevenueExpenseMaster />} />

              {/* Finance */}
              <Route path="finance/contracts" element={<SalesContracts />} />
              <Route path="finance/invoices" element={<InvoiceBilling />} />
              <Route path="finance/pnl" element={<ProfitLossReport />} />
              <Route path="finance/expense" element={<Expense />} />

              {/* Projects */}
              <Route path="projects/master" element={<ProjectMaster />} />
              <Route path="projects/allocation" element={<ResourceAllocation />} />
              <Route path="projects/costing" element={<ProjectCostingReport />} />

              {/* Management */}
              <Route path="management/pnl" element={<ManagementPnL />} />

              {/* Settings */}
              <Route path="settings/users" element={<UserManagement />} />
              <Route path="settings/upload" element={<DataUpload />} />
              <Route path="settings/menus" element={<MenuMaster />} />

              {/* Finance Executive — master screens */}
              <Route path="finance/company" element={<FinanceExecutiveGuard><CompanyMaster fullAccess /></FinanceExecutiveGuard>} />
              <Route path="finance/customer" element={<FinanceExecutiveGuard><CustomerMaster fullAccess /></FinanceExecutiveGuard>} />
              <Route path="finance/employee" element={<FinanceExecutiveGuard><EmployeeMaster fullAccess /></FinanceExecutiveGuard>} />
              <Route path="finance/menu" element={<FinanceExecutiveGuard><MenuMaster fullAccess /></FinanceExecutiveGuard>} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </TooltipProvider>
  </QueryClientProvider>
  </ErrorBoundary>
);

export default App;
