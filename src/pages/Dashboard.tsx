import { useQuery } from "@tanstack/react-query";
import { useApp, useWorkContext } from "@/contexts/AppContext";
import { TrendingUp, DollarSign, Users, Briefcase, ArrowUpRight, Globe, Download } from "lucide-react";
import { Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { dashboardApi, type DashboardData } from "@/lib/api";
import AdminDashboard from "@/components/AdminDashboard";

const REGIONS = ["APAC", "USA", "IND", "ME"];

const REGION_COLORS: Record<string, string> = {
  APAC: "#1a3a5c", USA: "#8b3a0f", IND: "#2d6a2d", ME: "#c00000",
};

const LOB_COLORS: Record<string, string> = {
  FSM: "#c00000", Consulting: "#1a3a5c", Services: "#2d6a2d", Products: "#8b3a0f",
};

const LOB_BG: Record<string, string> = {
  FSM: "bg-red-50 border-red-200",
  Consulting: "bg-blue-50 border-blue-200",
  Services: "bg-green-50 border-green-200",
  Products: "bg-orange-50 border-orange-200",
};

const MONTH_NAMES: Record<number, string> = {
  4: "Apr", 5: "May", 6: "Jun", 7: "Jul", 8: "Aug", 9: "Sep",
  10: "Oct", 11: "Nov", 12: "Dec", 1: "Jan", 2: "Feb", 3: "Mar",
};

const fmt = (n: number) => n === 0 ? "—" : `$${(n / 1000).toFixed(0)}K`;
const fmtFull = (n: number) => `$${Math.round(n).toLocaleString()}`;

function KPICard({ title, value, sub, icon: Icon, color }: { title: string; value: string; sub: string; icon: React.ComponentType<{ className?: string }>; color: string }) {
  return (
    <Card className="border-border/60">
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: color + "20" }}>
            <Icon className="w-4 h-4" style={{ color }} />
          </div>
          <ArrowUpRight className="w-4 h-4 text-green-600" />
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider">{title}</p>
        <p className="text-2xl font-bold mt-0.5">{value}</p>
        <p className="text-xs text-muted-foreground mt-1">{sub}</p>
      </CardContent>
    </Card>
  );
}

function buildTrendData(trend: DashboardData["revenue_trend"]) {
  const byMonth: Record<number, Record<string, number>> = {};
  for (const row of trend) {
    if (!byMonth[row.month]) byMonth[row.month] = {};
    byMonth[row.month][row.lob] = (byMonth[row.month][row.lob] ?? 0) + row.revenue;
  }
  return Object.entries(byMonth)
    .sort(([a], [b]) => {
      const order = [4,5,6,7,8,9,10,11,12,1,2,3];
      return order.indexOf(+a) - order.indexOf(+b);
    })
    .map(([month, lobs]) => ({ month: MONTH_NAMES[+month] ?? month, ...lobs }));
}

function buildLobSummary(summary: DashboardData["business_summary"]) {
  const byLob: Record<string, { revenue: number; gross_profit: number; net_margin: number }> = {};
  for (const row of summary) {
    if (!byLob[row.lob]) byLob[row.lob] = { revenue: 0, gross_profit: 0, net_margin: 0 };
    byLob[row.lob].revenue += row.revenue;
    byLob[row.lob].gross_profit += row.gross_profit;
    byLob[row.lob].net_margin += row.net_margin;
  }
  return byLob;
}

function buildMatrixData(summary: DashboardData["business_summary"]) {
  const matrix: Record<string, Record<string, { rev: number; net: number }>> = {};
  for (const row of summary) {
    if (!matrix[row.lob]) matrix[row.lob] = {};
    matrix[row.lob][row.region] = { rev: row.revenue, net: row.net_margin };
  }
  return matrix;
}

export default function Dashboard() {
  const { activeRole, activeDesignation, activeRegionId, activeCompanyId } = useApp();
  const { company, region: workRegion } = useWorkContext();

  if (activeRole === "admin") {
    if (activeDesignation === "Admin Manager") return <AdminDashboard />;
    return <Navigate to="/dashboard/masters/company" replace />;
  }

  const region = activeRegionId ?? '';

  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", region, activeCompanyId],
    queryFn: () => dashboardApi.get(2025, region, activeCompanyId ?? 0),
  });

  // Only show columns for the active region in the matrix; fall back to all when no context
  const displayRegions = workRegion ? [workRegion.code] : REGIONS;

  const kpi = data?.kpi;
  const trendData = data ? buildTrendData(data.revenue_trend) : [];
  const lobSummary = data ? buildLobSummary(data.business_summary) : {};
  const matrix = data ? buildMatrixData(data.business_summary) : {};

  const totalRev = kpi?.total_revenue ?? 0;
  const totalNM  = kpi?.total_nm ?? 0;

  const ALL_COMPANIES = [
    {
      brand: "FSM Global", logoInitial: "F", bg: "from-red-700 to-red-900",
      lobs: ["FSM"], regions: workRegion ? [workRegion.code] : ["ME", "IND", "USA", "APAC"],
      net: (lobSummary["FSM"]?.net_margin ?? 0),
      rev: (lobSummary["FSM"]?.revenue ?? 0),
    },
    {
      brand: "Ducont", logoInitial: "D", bg: "from-[#1a3a5c] to-[#0d2240]",
      lobs: ["Consulting", "Services", "Products"], regions: workRegion ? [workRegion.code] : ["ME", "IND", "USA"],
      rev: (["Consulting","Services","Products"].reduce((s, l) => s + (lobSummary[l]?.revenue ?? 0), 0)),
      net: (["Consulting","Services","Products"].reduce((s, l) => s + (lobSummary[l]?.net_margin ?? 0), 0)),
    },
  ];
  // Show only the card whose brand name matches the selected company (or all when no context)
  const COMPANIES = company
    ? ALL_COMPANIES.filter(co => company.name.toLowerCase().includes(co.brand.toLowerCase()))
    : ALL_COMPANIES;
  const contextLabel = company ? `${company.name}` : "FSM Global + Ducont";

  if (isLoading) {
    return (
      <div className="p-6 flex items-center justify-center h-64 text-muted-foreground text-sm">
        Loading dashboard data...
      </div>
    );
  }

  const printDate = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
  const nmPct     = totalRev ? Math.round((totalNM / totalRev) * 100) : 0;

  return (
    <div className="p-6 space-y-6">

      {/* ── Screen-only: Export button ─────────────────────────── */}
      <div className="flex items-center justify-end print:hidden">
        <Button variant="outline" size="sm" onClick={() => window.print()}>
          <Download className="w-4 h-4 mr-2" />Export PDF
        </Button>
      </div>

      {/* ── Print-only: Professional report header ─────────────── */}
      <div className="hidden print:block">
        {/* Top bar */}
        <div className="flex items-start justify-between pb-4 mb-4 border-b-2 border-[#0d2240]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0d2240] flex items-center justify-center text-white font-bold text-base shrink-0">D</div>
            <div>
              <p className="text-[10px] font-semibold tracking-widest text-gray-400 uppercase">Ducont Digital Platform</p>
              <h1 className="text-xl font-bold text-gray-900 leading-tight">Overall Business Summary</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                FY 2025–26 &nbsp;·&nbsp; Amounts in USD
                {region ? <>&nbsp;·&nbsp; Region: <strong>{region}</strong></> : " · All Regions"}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[10px] text-gray-400 uppercase tracking-wider">Generated</p>
            <p className="text-sm font-semibold text-gray-700">{printDate}</p>
          </div>
        </div>

        {/* KPI summary strip */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          {[
            { label: "YTD Revenue",     value: fmtFull(totalRev),              sub: "FSM Global + Ducont",  color: "#1a3a5c" },
            { label: "Net Margin",      value: fmtFull(totalNM),               sub: `${nmPct}% of revenue`, color: nmPct >= 0 ? "#2d6a2d" : "#c00000" },
            { label: "Total Employees", value: String(kpi?.avg_headcount ?? "—"), sub: "Across all companies", color: "#8b3a0f" },
            { label: "Active Projects", value: String(kpi?.active_projects ?? "—"), sub: "Across all regions",   color: "#c00000" },
          ].map((k) => (
            <div key={k.label} className="border rounded-lg p-3" style={{ borderLeftWidth: 3, borderLeftColor: k.color }}>
              <p className="text-[10px] text-gray-500 uppercase tracking-wider">{k.label}</p>
              <p className="text-lg font-bold mt-0.5" style={{ color: k.color }}>{k.value}</p>
              <p className="text-[10px] text-gray-400">{k.sub}</p>
            </div>
          ))}
        </div>
      </div>

      {/* ── Screen-only: Hero Banner ────────────────────────────── */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0d2240] to-[#1a3a5c] p-6 text-white print:hidden">
        <div className="absolute -top-16 -right-16 w-64 h-64 rounded-full bg-white/5 blur-3xl" />
        <div className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-[#c00000]/10 blur-3xl" />
        <div className="relative flex items-start justify-between flex-wrap gap-4">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-xs font-medium">
                <span className="w-2 h-2 rounded-full bg-green-400 animate-pulse" />
                FSM Global + Ducont Digital Platform
              </div>
            </div>
            <h1 className="text-3xl font-bold">Overall Business Summary</h1>
            <p className="text-white/70 mt-1 text-sm">FY 2025–26 · Numbers in USD</p>
            <div className="flex flex-wrap gap-3 mt-4">
              {(workRegion ? [workRegion.code] : ["ME", "IND", "USA", "APAC"]).map((r) => (
                <Badge key={r} className="bg-white/15 text-white border-white/20 text-xs">
                  <Globe className="w-3 h-3 mr-1" />{r}
                </Badge>
              ))}
            </div>
          </div>
          <div className="flex gap-4 flex-wrap">
            <div className="bg-white/10 rounded-xl px-4 py-3 text-center min-w-[100px]">
              <p className="text-xs text-white/60">Total Revenue</p>
              <p className="text-xl font-bold text-green-300">{fmtFull(totalRev)}</p>
            </div>
            <div className="bg-white/10 rounded-xl px-4 py-3 text-center min-w-[100px]">
              <p className="text-xs text-white/60">Net Margin</p>
              <p className={`text-xl font-bold ${totalNM >= 0 ? "text-green-300" : "text-red-300"}`}>{fmtFull(totalNM)}</p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Row — hidden in print (shown in print header instead) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
        <KPICard title="YTD Revenue" value={fmtFull(totalRev)} sub={contextLabel} icon={DollarSign} color="#1a3a5c" />
        <KPICard title="Net Margin" value={fmtFull(totalNM)} sub={totalRev ? `${Math.round((totalNM / totalRev) * 100)}% margin` : "—"} icon={TrendingUp} color={totalNM >= 0 ? "#2d6a2d" : "#c00000"} />
        <KPICard title="Total Employees" value={String(kpi?.avg_headcount ?? "—")} sub={workRegion ? `${workRegion.code} region` : "Across all companies"} icon={Users} color="#8b3a0f" />
        <KPICard title="Active Projects" value={String(kpi?.active_projects ?? "—")} sub={workRegion ? `${workRegion.code} region` : "Across all regions"} icon={Briefcase} color="#c00000" />
      </div>

      {/* Company Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {COMPANIES.map((co) => (
          <Card key={co.brand} className="overflow-hidden border-border/60">
            <div className={`bg-gradient-to-r ${co.bg} p-4 text-white`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-white/20 flex items-center justify-center font-bold text-lg">{co.logoInitial}</div>
                  <div>
                    <h3 className="font-bold text-lg">{co.brand}</h3>
                    <div className="flex gap-1 mt-0.5">
                      {co.lobs.map((l) => <Badge key={l} className="bg-white/20 text-white text-[10px] py-0">{l}</Badge>)}
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-white/60">Net Margin</p>
                  <p className={`text-xl font-bold ${co.net >= 0 ? "text-green-300" : "text-red-300"}`}>{fmtFull(co.net)}</p>
                </div>
              </div>
            </div>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div>
                  <p className="text-xs text-muted-foreground">Revenue</p>
                  <p className="font-bold text-sm text-green-700">{fmtFull(co.rev)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Net Margin</p>
                  <p className={`font-bold text-sm ${co.net >= 0 ? "text-green-700" : "text-red-600"}`}>{fmtFull(co.net)}</p>
                </div>
              </div>
              <div className="flex gap-1 mt-3">
                {co.regions.map((r) => <Badge key={r} variant="outline" className="text-[10px] py-0">{r}</Badge>)}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Business Summary Matrix */}
      <Card className="border-border/60">
        <CardHeader>
          <CardTitle className="text-base">Business Summary — Region × LOB</CardTitle>
          <CardDescription className="text-xs">Revenue / Net Margin per line of business and region (USD)</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="border px-4 py-2 bg-gray-50 min-w-[100px] text-left font-semibold"></th>
                {displayRegions.map((r) => (
                  <th key={r} colSpan={2} className="border px-3 py-2 text-white font-bold text-center"
                    style={{ backgroundColor: REGION_COLORS[r] ?? "#1a3a5c" }}>
                    {r}
                  </th>
                ))}
                <th className="border px-3 py-2 bg-gray-800 text-white font-bold text-center" colSpan={2}>Total</th>
              </tr>
              <tr className="bg-gray-100">
                <th className="border px-4 py-1.5 text-left text-xs text-muted-foreground">LOB</th>
                {displayRegions.map((r) =>
                  ["Rev", "Net"].map((col) => (
                    <th key={`${r}-${col}`} className="border px-2 py-1.5 text-xs font-medium text-center min-w-[70px]"
                      style={{ color: REGION_COLORS[r] ?? "#1a3a5c" }}>
                      {col}
                    </th>
                  ))
                )}
                <th className="border px-2 py-1.5 text-xs font-medium text-center text-gray-700">Rev</th>
                <th className="border px-2 py-1.5 text-xs font-medium text-center text-gray-700">Net</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(lobSummary).map(([lob, totals], li) => {
                const lobRegions = matrix[lob] ?? {};
                return (
                  <tr key={lob} className={li % 2 === 0 ? "bg-white" : "bg-gray-50/50"}>
                    <td className="border px-4 py-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full" style={{ backgroundColor: LOB_COLORS[lob] ?? "#666" }} />
                        <span className="font-semibold text-sm">{lob}</span>
                      </div>
                    </td>
                    {displayRegions.map((r) => {
                      const d = lobRegions[r] ?? { rev: 0, net: 0 };
                      return (
                        <>
                          <td key={`${r}-rev`} className="border px-2 py-1.5 text-right text-xs tabular-nums">{fmt(d.rev)}</td>
                          <td key={`${r}-net`} className={`border px-2 py-1.5 text-right text-xs tabular-nums font-medium ${d.net > 0 ? "text-green-700" : d.net < 0 ? "text-red-600" : "text-gray-400"}`}>
                            {fmt(d.net)}
                          </td>
                        </>
                      );
                    })}
                    <td className="border px-2 py-1.5 text-right text-xs font-semibold tabular-nums">{fmt(totals.revenue)}</td>
                    <td className={`border px-2 py-1.5 text-right text-xs font-semibold tabular-nums ${totals.net_margin >= 0 ? "text-green-700" : "text-red-600"}`}>
                      {fmt(totals.net_margin)}
                    </td>
                  </tr>
                );
              })}
              <tr className="bg-gray-800 text-white font-bold">
                <td className="border border-gray-600 px-4 py-2 text-sm">Total</td>
                {displayRegions.map((r) => {
                  const rev = Object.values(matrix).reduce((s, lobs) => s + (lobs[r]?.rev ?? 0), 0);
                  const net = Object.values(matrix).reduce((s, lobs) => s + (lobs[r]?.net ?? 0), 0);
                  return (
                    <>
                      <td key={`tot-${r}-rev`} className="border border-gray-600 px-2 py-2 text-right text-xs tabular-nums text-green-300">{fmt(rev)}</td>
                      <td key={`tot-${r}-net`} className={`border border-gray-600 px-2 py-2 text-right text-xs tabular-nums ${net >= 0 ? "text-green-300" : "text-red-300"}`}>{fmt(net)}</td>
                    </>
                  );
                })}
                <td className="border border-gray-600 px-2 py-2 text-right text-xs tabular-nums text-green-300">{fmt(totalRev)}</td>
                <td className={`border border-gray-600 px-2 py-2 text-right text-xs tabular-nums ${totalNM >= 0 ? "text-green-300" : "text-red-300"}`}>{fmt(totalNM)}</td>
              </tr>
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 border-border/60">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Revenue Trend by LOB</CardTitle>
            <CardDescription className="text-xs">Monthly revenue by line of business (USD)</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={trendData}>
                <defs>
                  {Object.entries(LOB_COLORS).map(([lob, color]) => (
                    <linearGradient key={lob} id={`grad-${lob}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={color} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={color} stopOpacity={0} />
                    </linearGradient>
                  ))}
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="month" fontSize={10} axisLine={false} tickLine={false} />
                <YAxis fontSize={10} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`} />
                <Tooltip formatter={(v: number, n: string) => [`$${v.toLocaleString()}`, n]} contentStyle={{ fontSize: 11, borderRadius: 8 }} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                {Object.entries(LOB_COLORS).map(([lob, color]) => (
                  <Area key={lob} type="monotone" dataKey={lob} stroke={color} fill={`url(#grad-${lob})`} strokeWidth={2} />
                ))}
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h3 className="font-semibold text-sm text-muted-foreground px-1">LOB Performance</h3>
          {Object.entries(lobSummary).map(([lob, totals]) => {
            const color = LOB_COLORS[lob] ?? "#666";
            const pct = totals.revenue ? Math.round((totals.net_margin / totals.revenue) * 100) : 0;
            return (
              <Card key={lob} className={`border ${LOB_BG[lob] ?? ""}`}>
                <CardContent className="p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: color }} />
                      <span className="font-semibold text-sm">{lob}</span>
                    </div>
                    <span className={`text-xs font-bold ${pct >= 0 ? "text-green-700" : "text-red-600"}`}>{pct}%</span>
                  </div>
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>Rev: <span className="font-medium text-foreground">{fmtFull(totals.revenue)}</span></span>
                    <span>Net: <span className={`font-medium ${totals.net_margin >= 0 ? "text-green-700" : "text-red-600"}`}>{fmtFull(totals.net_margin)}</span></span>
                  </div>
                  <div className="mt-2 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                    <div className="h-full rounded-full" style={{ width: `${Math.min(Math.max(pct + 50, 5), 100)}%`, backgroundColor: color }} />
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

    </div>
  );
}
