import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AppProvider } from "@/contexts/AppContext";
import Login from "./pages/Login";
import ContextSelection from "./pages/ContextSelection";
import DashboardLayout from "./layouts/DashboardLayout";
import Dashboard from "./pages/Dashboard";
import NotFound from "./pages/NotFound";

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

// Settings
import UserManagement from "./pages/settings/UserManagement";
import DataUpload from "./pages/settings/DataUpload";
import MenuMaster from "./pages/settings/MenuMaster";

const queryClient = new QueryClient();

const App = () => (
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

              {/* Settings */}
              <Route path="settings/users" element={<UserManagement />} />
              <Route path="settings/upload" element={<DataUpload />} />
              <Route path="settings/menus" element={<MenuMaster />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
