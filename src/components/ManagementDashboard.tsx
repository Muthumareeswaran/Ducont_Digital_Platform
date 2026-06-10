import { useState, useEffect, useCallback } from "react";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Download, TrendingUp, DollarSign, Users, Briefcase, FileText, Activity, Globe, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from "recharts";
import {
  managementDashboardApi,
  type MgmtFinancialKPIs, type MgmtOperationsKPIs, type MgmtExpenseKPIs,
  type MgmtTrendPoint, type MgmtCompanyPL, type MgmtRegionLOB,
  type MgmtExpenseSlice, type MgmtInvoiceHealth, type MgmtEmployeeDist,
  type MgmtTopCustomers,
} from "@/lib/api";

// ── Helpers ───────────────────────────────────────────────────────────────────
const fmt = (v: number): string => {
  if (v === undefined || v === null) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)     return `${sign}$${(abs / 1_000).toFixed(0)}K`;
  return `${sign}$${abs.toFixed(0)}`;
};

const fmtPct = (v: number) => `${v >= 0 ? "+" : ""}${(v ?? 0).toFixed(1)}%`;

const REGIONS = ["all", "ME", "IND", "USA", "APAC"];
const REGION_LABELS: Record<string, string> = {
  all:  "All Regions",
  ME:   "Middle East",
  IND:  "India",
  USA:  "USA",
  APAC: "Asia Pacific",
};

const REGION_COLOR: Record<string, string> = {
  ME: "bg-amber-100 text-amber-800 border-amber-200",
  IND: "bg-green-100 text-green-800 border-green-200",
  USA: "bg-blue-100 text-blue-800 border-blue-200",
  APAC: "bg-purple-100 text-purple-800 border-purple-200",
};

const ALL_LOBS = ["FSM", "Consulting", "Products", "Services"];
const ALL_REGIONS_TABLE = ["ME", "IND", "USA", "APAC"];

const EXP_COLORS: Record<string, string> = {
  "SG&A":           "#f97316",
  "Manpower Cost":  "#8b5cf6",
  "Cost of Sales":  "#10b981",
  "Revenue":        "#3b82f6",
  "Other":          "#94a3b8",
};
const FALLBACK_COLORS = ["#f97316", "#8b5cf6", "#10b981", "#3b82f6", "#ef4444", "#94a3b8"];

// ── KPI Card ──────────────────────────────────────────────────────────────────
function KpiCard({
  label, value, subtitle, badge, accentColor, icon: Icon,
}: {
  label: string;
  value: string;
  subtitle?: string;
  badge?: { text: string; positive: boolean };
  accentColor: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}) {
  return (
    <Card className="border-border/60 relative overflow-hidden">
      <div className={`absolute bottom-0 left-0 right-0 h-0.5 ${accentColor}`} />
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center bg-slate-100 dark:bg-slate-800">
            <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
          </div>
          {badge && (
            <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${badge.positive ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
              {badge.text}
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground uppercase tracking-wide mt-2">{label}</p>
        <p className="text-xl font-bold mt-0.5 tabular-nums">{value}</p>
        {subtitle && <p className="text-[11px] text-muted-foreground mt-0.5">{subtitle}</p>}
      </CardContent>
    </Card>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ManagementDashboard() {
  const [activeRegion, setActiveRegion] = useState("all");
  const [isDownloading, setIsDownloading] = useState(false);
  const [loading, setLoading] = useState(true);

  const [finKpis,   setFinKpis]   = useState<MgmtFinancialKPIs | null>(null);
  const [opsKpis,   setOpsKpis]   = useState<MgmtOperationsKPIs | null>(null);
  const [expKpis,   setExpKpis]   = useState<MgmtExpenseKPIs | null>(null);
  const [trend,     setTrend]     = useState<MgmtTrendPoint[]>([]);
  const [compPL,    setCompPL]    = useState<MgmtCompanyPL[]>([]);
  const [lobData,   setLobData]   = useState<MgmtRegionLOB | null>(null);
  const [expSlices, setExpSlices] = useState<MgmtExpenseSlice[]>([]);
  const [invHealth, setInvHealth] = useState<MgmtInvoiceHealth | null>(null);
  const [empDist,   setEmpDist]   = useState<MgmtEmployeeDist[]>([]);
  const [topCust,   setTopCust]   = useState<MgmtTopCustomers | null>(null);

  const fetchAll = useCallback(async (region: string) => {
    setLoading(true);
    const r = region === "all" ? "" : region;
    try {
      const [fin, ops, exp, tr, pl, lob, expBrk, inv, emp, cust] = await Promise.all([
        managementDashboardApi.financialKpis(r),
        managementDashboardApi.operationsKpis(r),
        managementDashboardApi.expenseKpis(r),
        managementDashboardApi.revenueTrend(r),
        managementDashboardApi.companyPL(r),
        managementDashboardApi.regionLOB(r),
        managementDashboardApi.expenseBreakdown(r),
        managementDashboardApi.invoiceHealth(r),
        managementDashboardApi.employeeDist(r),
        managementDashboardApi.topCustomers(r),
      ]);
      setFinKpis(fin); setOpsKpis(ops); setExpKpis(exp);
      setTrend(tr); setCompPL(pl); setLobData(lob);
      setExpSlices(expBrk); setInvHealth(inv); setEmpDist(emp); setTopCust(cust);
    } catch (e) {
      console.error("Management dashboard fetch error:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(activeRegion); }, [activeRegion, fetchAll]);

  // ── PDF Export ────────────────────────────────────────────────────────────
  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    const el = document.getElementById("mgmt-dashboard-content");
    if (!el) { setIsDownloading(false); return; }
    try {
      const canvas = await html2canvas(el, {
        scale: 1.5, useCORS: true, backgroundColor: "#ffffff", logging: false,
        windowWidth: 1440,
        onclone: (_doc, cloneEl) => {
          cloneEl.style.padding = "24px";
          cloneEl.style.background = "#fff";
          // Hide all interactive filter controls and buttons
          cloneEl.querySelectorAll<HTMLElement>('[data-html2canvas-ignore]').forEach(el => {
            el.style.display = 'none';
          });
          // Hide any remaining select/button elements inside the banner
          cloneEl.querySelectorAll<HTMLElement>('select, button').forEach(el => {
            el.style.visibility = 'hidden';
          });
        },
      });
      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const margin = 12;
      const cw = pw - margin * 2;
      const startY = 17;
      const pageH = ph - startY - 8;
      const imgH = (canvas.height * cw) / canvas.width;

      const addHeader = (cont = false) => {
        pdf.setFillColor(15, 27, 45);
        pdf.rect(0, 0, pw, 14, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(10); pdf.setFont("helvetica", "bold");
        pdf.text(`Ducont Digital Platform — Executive Dashboard${cont ? " (cont.)" : ""}`, margin, 9);
        pdf.setFontSize(8); pdf.setFont("helvetica", "normal");
        pdf.text(
          `Region: ${activeRegion === "all" ? "All" : activeRegion} · ${new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`,
          pw - margin, 9, { align: "right" }
        );
      };

      addHeader();
      if (imgH <= pageH) {
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", margin, startY, cw, imgH);
      } else {
        let yOff = 0;
        while (yOff < imgH) {
          if (yOff > 0) { pdf.addPage(); addHeader(true); }
          const slicePx  = Math.min((pageH / imgH) * canvas.height, canvas.height - (yOff / imgH) * canvas.height);
          const offPx    = (yOff / imgH) * canvas.height;
          const sc = document.createElement("canvas");
          sc.width = canvas.width; sc.height = Math.round(slicePx);
          const ctx = sc.getContext("2d");
          if (ctx) ctx.drawImage(canvas, 0, offPx, canvas.width, sc.height, 0, 0, canvas.width, sc.height);
          const sh = (sc.height / canvas.height) * imgH;
          pdf.addImage(sc.toDataURL("image/png"), "PNG", margin, startY, cw, sh);
          yOff += pageH;
        }
      }

      const pages = pdf.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        pdf.setPage(i); pdf.setFontSize(7); pdf.setTextColor(150);
        pdf.text(`Page ${i} of ${pages} · Ducont Digital Platform · Confidential`, pw / 2, ph - 4, { align: "center" });
      }
      pdf.save(`Management_Dashboard_${activeRegion === "all" ? "ALL" : activeRegion}_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}.pdf`);
    } catch (e) {
      console.error("PDF error:", e);
    } finally {
      setIsDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-24 bg-muted rounded-xl animate-pulse" />
        <div className="grid grid-cols-6 gap-3">
          {Array.from({ length: 12 }).map((_, i) => <div key={i} className="h-24 bg-muted rounded animate-pulse" />)}
        </div>
        <div className="h-64 bg-muted rounded animate-pulse" />
      </div>
    );
  }

  const regionLabel = REGION_LABELS[activeRegion] ?? activeRegion;

  return (
    <div className="p-4 space-y-4" id="mgmt-dashboard-content">

      {/* ── Banner ──────────────────────────────────────────────────────────── */}
      <div className="rounded-xl p-5" style={{ background: "#0f1b2d" }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-white font-semibold text-xl">Executive Overview</h1>
            <p className="text-slate-400 text-sm mt-0.5">
              Ducont Digital Platform · FY 2025-26 · {regionLabel}
            </p>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {/* Region dropdown */}
            <div className="relative" data-html2canvas-ignore="true">
              <select
                value={activeRegion}
                onChange={(e) => setActiveRegion(e.target.value)}
                className="appearance-none pl-3 pr-8 py-1.5 rounded-lg border border-white/20 bg-white/10 text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-white/30 cursor-pointer backdrop-blur-sm"
              >
                {REGIONS.map((rg) => (
                  <option key={rg} value={rg} className="bg-slate-800 text-white">
                    {REGION_LABELS[rg] ?? rg}
                  </option>
                ))}
              </select>
              <div className="pointer-events-none absolute inset-y-0 right-2 flex items-center">
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2 4L6 8L10 4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
                </svg>
              </div>
            </div>
            {/* Big KPI numbers */}
            <div className="hidden md:flex items-center gap-4">
              <div className="w-px h-8 bg-white/15" />
              <div className="text-right">
                <p className="text-slate-400 text-[10px] uppercase tracking-wide">Revenue</p>
                <p className="text-emerald-400 font-semibold text-lg">{fmt(finKpis?.ytd_revenue ?? 0)}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-[10px] uppercase tracking-wide">Net Profit</p>
                <p className={`font-semibold text-lg ${(finKpis?.net_profit ?? 0) >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {fmt(finKpis?.net_profit ?? 0)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-[10px] uppercase tracking-wide">Margin</p>
                <p className="text-emerald-400 font-semibold text-lg">{finKpis?.margin_percent ?? 0}%</p>
              </div>
            </div>
            {/* PDF download */}
            <button
              data-html2canvas-ignore="true"
              onClick={handleDownloadPDF}
              disabled={isDownloading}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-white text-sm border border-white/20 hover:bg-white/20 transition-all disabled:opacity-50"
            >
              {isDownloading
                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating...</>
                : <><Download className="w-3.5 h-3.5" /> PDF</>
              }
            </button>
          </div>
        </div>
      </div>

      {/* ── Financial KPIs (6 cards) ─────────────────────────────────────────── */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Financial</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard label="YTD Revenue" value={fmt(finKpis?.ytd_revenue ?? 0)}
            subtitle="All income" accentColor="bg-emerald-500" icon={DollarSign} />
          <KpiCard label="Net Profit" value={fmt(finKpis?.net_profit ?? 0)}
            subtitle={`${finKpis?.margin_percent ?? 0}% margin`}
            accentColor={(finKpis?.net_profit ?? 0) >= 0 ? "bg-emerald-500" : "bg-red-500"}
            icon={TrendingUp}
            badge={finKpis ? { text: `${finKpis.margin_percent}%`, positive: finKpis.net_profit >= 0 } : undefined} />
          <KpiCard label="Total Expenses" value={fmt(finKpis?.ytd_expenses ?? 0)}
            subtitle="Cost of Sales + SG&A" accentColor="bg-orange-400" icon={Activity} />
          <KpiCard label="Outstanding Inv." value={fmt(finKpis?.outstanding_invoices ?? 0)}
            subtitle="Sent + overdue" accentColor="bg-amber-400" icon={FileText} />
          <KpiCard label="Cash Collected" value={fmt(finKpis?.cash_collected ?? 0)}
            subtitle="Paid invoices" accentColor="bg-purple-400" icon={DollarSign} />
          <KpiCard label="MoM Revenue" value={fmtPct(finKpis?.revenue_mom_change ?? 0)}
            subtitle="vs last month"
            accentColor={(finKpis?.revenue_mom_change ?? 0) >= 0 ? "bg-emerald-400" : "bg-red-400"}
            icon={TrendingUp}
            badge={finKpis ? { text: fmtPct(finKpis.revenue_mom_change), positive: finKpis.revenue_mom_change >= 0 } : undefined} />
        </div>
      </div>

      {/* ── Operations KPIs (6 cards) ────────────────────────────────────────── */}
      <div>
        <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider mb-2">Operations</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <KpiCard label="Total Employees" value={String(opsKpis?.total_employees ?? 0)}
            subtitle={`+${opsKpis?.new_this_month ?? 0} this month`} accentColor="bg-teal-400" icon={Users} />
          <KpiCard label="Active Projects" value={String(opsKpis?.active_projects ?? 0)}
            subtitle={`${opsKpis?.planning_projects ?? 0} planning`} accentColor="bg-blue-400" icon={Briefcase} />
          <KpiCard label="Active Customers" value={String(opsKpis?.active_customers ?? 0)}
            subtitle={regionLabel} accentColor="bg-emerald-400" icon={Globe} />
          <KpiCard label="Rev / Employee" value={fmt(opsKpis?.revenue_per_employee ?? 0)}
            subtitle="YTD" accentColor="bg-green-400" icon={TrendingUp} />
          <KpiCard label="Cost of Sales" value={fmt(expKpis?.manpower_cost ?? 0)}
            subtitle={`${expKpis?.manpower_pct_revenue ?? 0}% of revenue`} accentColor="bg-amber-500" icon={DollarSign} />
          <KpiCard label="SG&A" value={fmt(expKpis?.cloud_cost ?? 0)}
            subtitle={`${expKpis?.cloud_pct_revenue ?? 0}% of revenue`} accentColor="bg-cyan-400" icon={Activity} />
        </div>
      </div>

      {/* ── Chart Row 1: Trend + P&L by Company ─────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Revenue vs Expenses Trend */}
        <Card className="border-border/60 flex flex-col h-[320px]">
          <CardHeader className="pb-2 shrink-0">
            <CardTitle className="text-sm">Revenue vs Expenses Trend</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-0">
            {trend.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trend} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="mgRevGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#10b981" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="mgExpGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="#ef4444" stopOpacity={0.15} />
                      <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false}
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`} />
                  <Tooltip formatter={(v: number, n: string) => [fmt(v), n]}
                    labelStyle={{ fontWeight: 600, fontSize: 11 }} contentStyle={{ fontSize: 11 }} />
                  <Area type="monotone" dataKey="revenue"  name="Revenue"
                    stroke="#10b981" strokeWidth={2} fill="url(#mgRevGrad)" />
                  <Area type="monotone" dataKey="expenses" name="Expenses"
                    stroke="#ef4444" strokeWidth={2} fill="url(#mgExpGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* P&L by Company */}
        <Card className="border-border/60 flex flex-col h-[320px]">
          <CardHeader className="pb-2 shrink-0">
            <CardTitle className="text-sm">P&L by Company</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 min-h-0 overflow-y-auto pr-2">
            {compPL.length === 0 ? (
              <div className="h-full flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(240, compPL.length * 36)}>
                <BarChart layout="vertical" data={compPL}
                  margin={{ top: 4, right: 60, left: 0, bottom: 4 }}>
                  <XAxis type="number" tick={{ fontSize: 10 }} axisLine={false} tickLine={false}
                    tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`} />
                  <YAxis type="category" dataKey="company_name" width={170} tick={{ fontSize: 10 }}
                    tickLine={false} axisLine={false} interval={0}
                    tickFormatter={(n: string) => n.replace("(Middle East)", "(ME)").replace("(India)", "(IND)").replace("(United States)", "(USA)")} />
                  <Tooltip formatter={(v: number) => [fmt(v), ""]} contentStyle={{ fontSize: 11 }} />
                  <Bar dataKey="revenue" name="Revenue" fill="#10b981" radius={[0, 4, 4, 0]} maxBarSize={20}
                    label={{ position: "right", fontSize: 10, fill: "#64748b", formatter: (v: number) => v > 0 ? fmt(v) : "" }} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Row 2: LOB Table + Expense Donut + Invoice Health ───────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">

        {/* Region × LOB table */}
        <Card className="border-border/60 lg:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Region × LOB Revenue</CardTitle>
          </CardHeader>
          <CardContent className="p-0 overflow-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-900">
                  <th className="text-left px-3 py-2 font-medium text-slate-500">LOB</th>
                  {ALL_REGIONS_TABLE.map((rg) => (
                    <th key={rg} className="text-right px-2 py-2 font-medium">
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] border ${REGION_COLOR[rg] ?? "bg-slate-100 text-slate-700"}`}>{rg}</span>
                    </th>
                  ))}
                  <th className="text-right px-3 py-2 font-medium text-slate-600 dark:text-slate-300">Total</th>
                </tr>
              </thead>
              <tbody>
                {ALL_LOBS.map((lob) => {
                  const lobRow = lobData?.data?.[lob] ?? {};
                  const total = ALL_REGIONS_TABLE.reduce((s, rg) => s + (lobRow[rg]?.revenue ?? 0), 0);
                  if (total === 0) return null;
                  return (
                    <tr key={lob} className="border-t border-slate-100 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="px-3 py-2 font-medium">{lob}</td>
                      {ALL_REGIONS_TABLE.map((rg) => (
                        <td key={rg} className="px-2 py-2 text-right">
                          {(lobRow[rg]?.revenue ?? 0) > 0
                            ? <span className="text-emerald-600 dark:text-emerald-400">{fmt(lobRow[rg].revenue)}</span>
                            : <span className="text-slate-300">—</span>}
                        </td>
                      ))}
                      <td className="px-3 py-2 text-right font-medium">{fmt(total)}</td>
                    </tr>
                  );
                })}
                <tr className="border-t-2 border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900 font-medium">
                  <td className="px-3 py-2 text-slate-700 dark:text-slate-200">Total</td>
                  {ALL_REGIONS_TABLE.map((rg) => {
                    const t = ALL_LOBS.reduce((s, lob) => s + (lobData?.data?.[lob]?.[rg]?.revenue ?? 0), 0);
                    return <td key={rg} className="px-2 py-2 text-right">{t > 0 ? fmt(t) : "—"}</td>;
                  })}
                  <td className="px-3 py-2 text-right text-emerald-600">{fmt(finKpis?.ytd_revenue ?? 0)}</td>
                </tr>
              </tbody>
            </table>
          </CardContent>
        </Card>

        {/* Expense breakdown donut */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Expense Breakdown</CardTitle>
          </CardHeader>
          <CardContent>
            {expSlices.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              <div className="flex flex-col items-center">
                <PieChart width={180} height={160}>
                  <Pie data={expSlices} cx="50%" cy="50%"
                    outerRadius={70} innerRadius={42}
                    dataKey="value" nameKey="name" paddingAngle={2} strokeWidth={0}>
                    {expSlices.map((entry, i) => (
                      <Cell key={i} fill={EXP_COLORS[entry.name] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v: number) => [fmt(v), ""]} contentStyle={{ fontSize: 11 }} />
                </PieChart>
                <div className="space-y-1.5 w-full mt-1">
                  {expSlices.map((s, i) => (
                    <div key={s.name} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: EXP_COLORS[s.name] ?? FALLBACK_COLORS[i % FALLBACK_COLORS.length] }} />
                        {s.name}
                      </span>
                      <span className="font-medium tabular-nums">{s.percent}%</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Invoice health */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Invoice Health</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {!invHealth ? (
              <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              <>
                {[
                  { key: "paid",    label: "Paid",    color: "bg-emerald-500", textColor: "text-emerald-700" },
                  { key: "sent",    label: "Sent",    color: "bg-blue-500",    textColor: "text-blue-700"    },
                  { key: "overdue", label: "Overdue", color: "bg-red-500",     textColor: "text-red-700"     },
                ].map(({ key, label, color, textColor }) => {
                  const bucket = invHealth[key as keyof MgmtInvoiceHealth] as { count: number; amount: number } | undefined;
                  const pct = invHealth.total_invoiced > 0 && bucket
                    ? Math.round((bucket.amount / invHealth.total_invoiced) * 100) : 0;
                  return (
                    <div key={key}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className={`font-medium ${textColor}`}>{label}</span>
                        <span className="tabular-nums">{bucket ? `${fmt(bucket.amount)} (${bucket.count})` : "—"}</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">Collection Rate</span>
                    <span className={`font-semibold ${invHealth.collection_rate >= 70 ? "text-emerald-600" : "text-amber-600"}`}>
                      {invHealth.collection_rate}%
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${invHealth.collection_rate}%` }} />
                  </div>
                  <p className="text-[10px] text-muted-foreground mt-1">Total invoiced: {fmt(invHealth.total_invoiced)}</p>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* ── Row 3: Employee Distribution + Top Customers ─────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">

        {/* Employee Distribution */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Employee Distribution by Region</CardTitle>
          </CardHeader>
          <CardContent>
            {empDist.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(140, empDist.length * 40)}>
                <BarChart layout="vertical" data={empDist}
                  margin={{ top: 4, right: 40, left: 0, bottom: 4 }}>
                  <XAxis type="number" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="region" width={50} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip contentStyle={{ fontSize: 11 }}
                    formatter={(v: number, n: string) => [v, n === "employee_count" ? "Employees" : n]} />
                  <Bar dataKey="employee_count" name="Employees" fill="#0ea5e9" radius={[0, 4, 4, 0]} maxBarSize={24}
                    label={{ position: "right", fontSize: 10, fill: "#64748b" }} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Top 5 Customers */}
        <Card className="border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between">
              <span>Top 5 Customers</span>
              {topCust && <span className="text-[11px] font-normal text-muted-foreground">Top 5 = {topCust.top5_concentration}% of revenue</span>}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!topCust || topCust.customers.length === 0 ? (
              <div className="h-44 flex items-center justify-center text-muted-foreground text-sm">No data</div>
            ) : (
              topCust.customers.map((c, i) => (
                <div key={c.customer_name} className="flex items-center gap-3">
                  <span className="w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold flex items-center justify-center shrink-0 text-slate-500">
                    {i + 1}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium truncate">{c.customer_name}</p>
                    <p className="text-[10px] text-muted-foreground">{c.invoice_count} invoice{c.invoice_count !== 1 ? "s" : ""}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-semibold text-emerald-600 tabular-nums">{fmt(c.ytd_revenue)}</p>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${REGION_COLOR[c.region] ?? "bg-slate-100 text-slate-700 border-slate-200"}`}>
                      {c.region}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

    </div>
  );
}
