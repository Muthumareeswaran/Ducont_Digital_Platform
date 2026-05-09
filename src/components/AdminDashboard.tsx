import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Building2, Users, UserCheck, FolderKanban, ArrowUpRight, FileDown, Globe, Loader2 } from "lucide-react";
import { useApp } from "@/contexts/AppContext";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";
import { adminDashboardApi, type AdminDashboardData } from "@/lib/api";

// ─── Colour palette (matches existing app) ───────────────────────────────────
const ACCENT = { blue: "#1a3a5c", green: "#2d6a2d", purple: "#5b2d8b", orange: "#8b3a0f" };

const STATUS_COLORS: Record<string, string> = {
  active:    "#2d6a2d",
  "on-hold": "#b45309",
  on_hold:   "#b45309",
  planning:  "#64748b",
  completed: "#1a3a5c",
  cancelled: "#c00000",
};

const ROLE_BADGE: Record<string, string> = {
  admin:      "bg-blue-100 text-blue-800",
  finance:    "bg-green-100 text-green-800",
  hr:         "bg-purple-100 text-purple-800",
  management: "bg-orange-100 text-orange-800",
};

// Static RBAC summary — sourced from DucontDigitalPlatform_RBAC_Requirements.md
// and fix_rbac_permissions.sql. Not read from DB to avoid data-quality issues.
const RBAC_SUMMARY = [
  { role_name: "admin",      designation_name: "Admin Manager",     total_screens: 7, screens_create: 7, screens_read: 7, screens_update: 7, screens_delete: 7 },
  { role_name: "admin",      designation_name: "Admin Executive",   total_screens: 7, screens_create: 7, screens_read: 7, screens_update: 0, screens_delete: 0 },
  { role_name: "finance",    designation_name: "Finance Executive",  total_screens: 5, screens_create: 4, screens_read: 5, screens_update: 0, screens_delete: 0 },
  { role_name: "finance",    designation_name: "Finance Manager",   total_screens: 6, screens_create: 4, screens_read: 6, screens_update: 4, screens_delete: 4 },
  { role_name: "hr",         designation_name: "HR Executive",      total_screens: 3, screens_create: 3, screens_read: 3, screens_update: 0, screens_delete: 0 },
  { role_name: "hr",         designation_name: "HR Manager",        total_screens: 4, screens_create: 3, screens_read: 4, screens_update: 3, screens_delete: 3 },
  { role_name: "management", designation_name: "",                   total_screens: 3, screens_create: 0, screens_read: 3, screens_update: 0, screens_delete: 0 },
];

// ─── KPI card ────────────────────────────────────────────────────────────────
function KpiCard({
  title, value, subtitle, icon: Icon, accent, to,
}: {
  title: string; value: number; subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string; to: string;
}) {
  const navigate = useNavigate();
  return (
    <Card
      className="border-border/60 cursor-pointer hover:shadow-md transition-shadow"
      onClick={() => navigate(to)}
    >
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: accent + "20" }}>
            <Icon className="w-4 h-4" style={{ color: accent }} />
          </div>
          <ArrowUpRight className="w-4 h-4 text-green-600" />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider">{title}</p>
        <p className="text-2xl font-bold mt-0.5">{value}</p>
        {subtitle && <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

// ─── Admin Dashboard ─────────────────────────────────────────────────────────
export default function AdminDashboard() {
  const { activeRegion, currentUser } = useApp();
  const activeRegionId = activeRegion?.id ?? '';
  const [isDownloading, setIsDownloading] = useState(false);

  const { data, isLoading } = useQuery<AdminDashboardData>({
    queryKey: ["admin-dashboard", activeRegionId, currentUser?.id],
    queryFn: () => adminDashboardApi.get(activeRegionId, currentUser?.id ?? 0),
  });

  if (isLoading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-8 bg-muted rounded w-64 animate-pulse" />
        <div className="grid grid-cols-4 gap-4">
          {[0,1,2,3].map((i) => <div key={i} className="h-28 bg-muted rounded animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (!data) return null;

  const { kpi, emp_by_company, project_status, onboarding } = data;

  const shortenCompanyName = (name: string): string =>
    name
      .replace('(Middle East)', '(ME)')
      .replace('Middle East', 'ME')
      .replace('(India)', '(IND)')
      .replace('(United States)', '(USA)')
      .replace('(Singapore)', '(SGP)')
      .trim();

  const chartData = emp_by_company.map(d => ({
    ...d,
    display_name: shortenCompanyName(d.company_name),
  }));

  const hasProjectData = project_status.some(d => d.value > 0);

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    const element = document.getElementById('admin-dashboard-content');
    if (!element) { setIsDownloading(false); return; }
    try {
      const canvas = await html2canvas(element, {
        scale: 1.5,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1440,
        scrollX: 0,
        scrollY: 0,
        onclone: (clonedDoc) => {
          const el = clonedDoc.getElementById('admin-dashboard-content');
          if (el) { el.style.padding = '24px'; el.style.background = '#ffffff'; }
        },
      });

      const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageWidth  = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin     = 12;
      const contentWidth = pageWidth - margin * 2;
      const imgHeight    = (canvas.height * contentWidth) / canvas.width;
      const startY       = 20;

      const addHeader = (continued = false) => {
        pdf.setFillColor(15, 27, 45);
        pdf.rect(0, 0, pageWidth, 16, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(11);
        pdf.setFont('helvetica', 'bold');
        pdf.text(`Ducont Digital Platform — Admin Dashboard${continued ? ' (continued)' : ''}`, margin, 10);
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        pdf.text(
          `Region: ${activeRegionId || 'All'}  ·  ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
          pageWidth - margin, 10, { align: 'right' }
        );
      };

      addHeader();

      const pageImgH = pageHeight - startY - 10;
      if (imgHeight <= pageImgH) {
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', margin, startY, contentWidth, imgHeight);
      } else {
        let yOffset = 0;
        while (yOffset < imgHeight) {
          if (yOffset > 0) { pdf.addPage(); addHeader(true); }
          const sliceH   = Math.min(pageImgH, imgHeight - yOffset);
          const slicePx  = (sliceH  / imgHeight) * canvas.height;
          const sliceYPx = (yOffset / imgHeight) * canvas.height;
          const sc = document.createElement('canvas');
          sc.width = canvas.width; sc.height = Math.round(slicePx);
          const ctx = sc.getContext('2d');
          if (ctx) ctx.drawImage(canvas, 0, sliceYPx, canvas.width, sc.height, 0, 0, canvas.width, sc.height);
          pdf.addImage(sc.toDataURL('image/png'), 'PNG', margin, startY, contentWidth, sliceH);
          yOffset += pageImgH;
        }
      }

      const pages = pdf.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        pdf.setPage(i);
        pdf.setFontSize(7);
        pdf.setTextColor(150, 150, 150);
        pdf.text(`Page ${i} of ${pages}  ·  Ducont Digital Platform  ·  Confidential`, pageWidth / 2, pageHeight - 4, { align: 'center' });
      }

      const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
      pdf.save(`Admin_Dashboard_${activeRegionId || 'All'}_${dateStr}.pdf`);
    } catch (err) {
      console.error('PDF generation failed:', err);
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div id="admin-dashboard-content" className="p-6 space-y-6">
      {/* Banner */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Admin Control Center</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Platform administration overview</p>
          </div>
          {activeRegionId && (
            <span
              data-html2canvas-ignore="true"
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-xs font-medium border border-blue-100 dark:border-blue-800"
            >
              <Globe className="w-3 h-3" />{activeRegionId} only
            </span>
          )}
        </div>
        <button
          data-html2canvas-ignore="true"
          onClick={handleDownloadPDF}
          disabled={isDownloading}
          className={`flex items-center gap-2 h-9 px-4 rounded-lg text-sm font-semibold border border-border bg-white transition-colors print:hidden
            ${isDownloading ? 'opacity-60 cursor-not-allowed' : 'hover:bg-muted/40 cursor-pointer'}`}
        >
          {isDownloading
            ? <><Loader2 className="w-4 h-4 animate-spin" />Generating...</>
            : <><FileDown className="w-4 h-4" />Download PDF</>
          }
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard title="Companies" value={kpi.companies} subtitle={`across ${kpi.regions_count} region${kpi.regions_count !== 1 ? 's' : ''}`}  icon={Building2}    accent={ACCENT.blue}   to="/dashboard/masters/company" />
        <KpiCard title="Customers" value={kpi.customers} subtitle={`${kpi.new_this_month} new this month`}                                        icon={Users}        accent={ACCENT.green}  to="/dashboard/masters/customer" />
        <KpiCard title="Employees" value={kpi.employees} subtitle={`${kpi.departments} department${kpi.departments !== 1 ? 's' : ''}`}             icon={UserCheck}    accent={ACCENT.purple} to="/dashboard/masters/employee" />
        <KpiCard title="Projects"  value={kpi.projects}  subtitle={`${kpi.on_hold} on hold`}                                                       icon={FolderKanban} accent={ACCENT.orange} to="/dashboard/projects/master" />
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Chart 1: Employees per company — horizontal bars */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Employees by Company</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={Math.max(220, chartData.length * 44)}>
              <BarChart
                layout="vertical"
                data={chartData}
                margin={{ top: 8, right: 40, left: 0, bottom: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#e2e8f0" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="display_name"
                  width={200}
                  tick={{ fontSize: 12, fill: '#64748b', textAnchor: 'end' }}
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                />
                <Tooltip
                  formatter={(value: number) => [`${value} employees`, 'Count']}
                  cursor={{ fill: 'rgba(99,102,241,0.05)' }}
                />
                <Bar
                  dataKey="employee_count"
                  name="Employees"
                  fill={ACCENT.blue}
                  radius={[0, 4, 4, 0]}
                  maxBarSize={32}
                  label={{
                    position: 'right',
                    fontSize: 11,
                    fill: '#64748b',
                    formatter: (v: number) => v > 0 ? v : '',
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chart 2: Project status donut */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Project Status Breakdown</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-center">
            {hasProjectData ? (
              <ResponsiveContainer width="100%" height={260}>
                <PieChart>
                  <Pie
                    data={project_status}
                    cx="50%"
                    cy="45%"
                    outerRadius={100}
                    innerRadius={58}
                    dataKey="value"
                    nameKey="name"
                    paddingAngle={project_status.length > 1 ? 3 : 0}
                    strokeWidth={0}
                  >
                    {project_status.map((entry, i) => (
                      <Cell key={i} fill={STATUS_COLORS[entry.name] ?? "#94a3b8"} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      `${value} project${value !== 1 ? 's' : ''}`,
                      name.charAt(0).toUpperCase() + name.slice(1),
                    ]}
                  />
                  <Legend
                    layout="horizontal"
                    verticalAlign="bottom"
                    align="center"
                    iconType="circle"
                    iconSize={10}
                    formatter={(value) => (
                      <span style={{ fontSize: 12, color: '#64748b', textTransform: 'capitalize' }}>
                        {value}
                      </span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-64 flex items-center justify-center text-muted-foreground text-sm">No projects yet</div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Chart 3: Monthly onboarding — area chart */}
      <Card className="border-border/60">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Monthly Employee Onboarding (Last 12 Months)</CardTitle>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={220}>
            <AreaChart data={onboarding} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="onboardGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%"  stopColor={ACCENT.purple} stopOpacity={0.3} />
                  <stop offset="95%" stopColor={ACCENT.purple} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} tickFormatter={(m) => m.slice(0, 3)} axisLine={{ stroke: '#cbd5e1' }} tickLine={{ stroke: '#cbd5e1' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={{ stroke: '#cbd5e1' }} />
              <Tooltip formatter={(v) => [`${v} new joiners`, "Onboarding"]} labelStyle={{ fontWeight: 600 }} />
              <Area type="monotone" dataKey="joiners" stroke={ACCENT.purple} strokeWidth={2.5} fill="url(#onboardGrad)" name="New Joiners" />
            </AreaChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Menu Access Summary — role × designation table */}
      <Card className="border-border/60">
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-semibold">Menu Access Summary</CardTitle>
          <p className="text-xs text-muted-foreground">Role × Designation permission overview</p>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40">
                  <th className="text-left p-3 font-medium text-muted-foreground">Role</th>
                  <th className="text-left p-3 font-medium text-muted-foreground">Designation</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Screens</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Create</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Read</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Update</th>
                  <th className="text-center p-3 font-medium text-muted-foreground">Delete</th>
                </tr>
              </thead>
              <tbody>
                {RBAC_SUMMARY.map((row, i) => {
                  const screens = Number(row.total_screens);
                  return (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/20 transition-colors">
                      <td className="p-3">
                        <Badge className={ROLE_BADGE[row.role_name] ?? "bg-gray-100 text-gray-800"}>
                          {row.role_name}
                        </Badge>
                      </td>
                      <td className="p-3 text-sm">{row.designation_name || <span className="text-muted-foreground italic">—</span>}</td>
                      <td className="p-3 text-center">
                        <span className={`font-semibold tabular-nums ${screens > 0 ? "text-green-600" : "text-amber-600"}`}>
                          {screens}
                        </span>
                      </td>
                      <td className="p-3 text-center tabular-nums">{Number(row.screens_create)}</td>
                      <td className="p-3 text-center tabular-nums">{Number(row.screens_read)}</td>
                      <td className="p-3 text-center tabular-nums">{Number(row.screens_update)}</td>
                      <td className="p-3 text-center tabular-nums">{Number(row.screens_delete)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
