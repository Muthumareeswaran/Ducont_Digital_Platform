import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import {
  BarChart, Bar, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Legend,
} from "recharts";
import {
  FileDown, Loader2, Globe, Users, UserPlus, UserMinus,
  Building2, Clock, DollarSign, Briefcase, Store,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useApp } from "@/contexts/AppContext";
import {
  hrDashboardApi,
  type HRKpis, type HRJoiningAttrition, type HRManpowerTrend, type HRDeptCost,
} from "@/lib/api";

const fmtAmt = (v: number, currency = ""): string => {
  if (v === null || v === undefined) return "—";
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  const num = abs >= 1_000_000
    ? `${(abs / 1_000_000).toFixed(1)}M`
    : abs >= 1_000
      ? `${(abs / 1_000).toFixed(0)}K`
      : abs.toFixed(0);
  return `${sign}${currency} ${num}`.trim();
};

const fmt = (v: number): string => fmtAmt(v, "$");

const fmtMpCost = (list: Array<{ currency: string; total: number }> | undefined): string => {
  if (!list || list.length === 0) return "—";
  return list.map((m) => fmtAmt(m.total, m.currency)).join(" + ");
};

// ─── KPI Card ────────────────────────────────────────────────────────────────
function KpiCard({
  title, value, sub, icon: Icon, accent, badge,
}: {
  title: string; value: string | number; sub?: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  accent: string;
  badge?: { text: string; positive: boolean };
}) {
  return (
    <Card className="border-border/60" style={{ borderBottom: `3px solid ${accent}` }}>
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ backgroundColor: accent + "20" }}>
            <Icon className="w-4 h-4" style={{ color: accent }} />
          </div>
          {badge && (
            <Badge className={badge.positive
              ? "bg-emerald-100 text-emerald-700 border-emerald-200"
              : "bg-red-100 text-red-700 border-red-200"}>
              {badge.text}
            </Badge>
          )}
        </div>
        <p className="text-xs text-muted-foreground uppercase tracking-wider">{title}</p>
        <p className="text-2xl font-bold mt-0.5">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
      </CardContent>
    </Card>
  );
}

// ─── HR Dashboard ─────────────────────────────────────────────────────────────
export default function HRDashboard() {
  const { activeRegion, activeRegionId } = useApp();
  const region = activeRegionId ?? "";
  const [isDownloading, setIsDownloading] = useState(false);

  const { data: kpis, isLoading: kpisLoading } = useQuery<HRKpis>({
    queryKey: ["hr-kpis", region],
    queryFn: () => hrDashboardApi.kpis(region),
  });

  const { data: joiningData = [] } = useQuery<HRJoiningAttrition[]>({
    queryKey: ["hr-joining", region],
    queryFn: () => hrDashboardApi.joiningAttrition(region),
  });

  const { data: manpowerData = [] } = useQuery<HRManpowerTrend[]>({
    queryKey: ["hr-manpower", region],
    queryFn: () => hrDashboardApi.manpowerTrend(region),
  });

  const { data: deptData = [] } = useQuery<HRDeptCost[]>({
    queryKey: ["hr-dept-cost", region],
    queryFn: () => hrDashboardApi.departmentCost(region),
  });

  const attritionRate  = kpis?.attrition_rate ?? 0;
  const totalDeptCost  = deptData.reduce((s, d) => s + d.total_cost, 0);
  const attritionAccent = attritionRate > 5 ? "#ef4444" : attritionRate > 2 ? "#f59e0b" : "#10b981";

  const handleDownloadPDF = async () => {
    setIsDownloading(true);
    const el = document.getElementById("hr-dashboard-content");
    if (!el) { setIsDownloading(false); return; }
    try {
      const canvas = await html2canvas(el, {
        scale: 1.5, useCORS: true, backgroundColor: "#ffffff",
        logging: false, windowWidth: 1440,
        onclone: (doc) => {
          const clone = doc.getElementById("hr-dashboard-content");
          if (clone) { clone.style.padding = "24px"; clone.style.background = "#fff"; }
        },
      });

      const pdf = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const pw = pdf.internal.pageSize.getWidth();
      const ph = pdf.internal.pageSize.getHeight();
      const mg = 10;
      const cw = pw - mg * 2;

      const addHeader = (cont = false) => {
        pdf.setFillColor(15, 27, 45);
        pdf.rect(0, 0, pw, 14, "F");
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(10); pdf.setFont("helvetica", "bold");
        pdf.text(`Ducont Digital Platform — HR Dashboard${cont ? " (cont.)" : ""}`, mg, 9);
        pdf.setFontSize(8); pdf.setFont("helvetica", "normal");
        pdf.text(
          `Region: ${region || "All"} · ${new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}`,
          pw - mg, 9, { align: "right" }
        );
      };

      addHeader();
      const startY = 17;
      const pageH  = ph - startY - 8;
      const imgH   = (canvas.height * cw) / canvas.width;

      if (imgH <= pageH) {
        pdf.addImage(canvas.toDataURL("image/png"), "PNG", mg, startY, cw, imgH);
      } else {
        let yOff = 0;
        while (yOff < imgH) {
          if (yOff > 0) { pdf.addPage(); addHeader(true); }
          const slicePx = (pageH / imgH) * canvas.height;
          const offPx   = (yOff  / imgH) * canvas.height;
          const sc = document.createElement("canvas");
          sc.width = canvas.width;
          sc.height = Math.min(slicePx, canvas.height - offPx);
          const ctx = sc.getContext("2d");
          if (ctx) ctx.drawImage(canvas, 0, offPx, canvas.width, sc.height, 0, 0, canvas.width, sc.height);
          const sh = (sc.height / canvas.height) * imgH;
          pdf.addImage(sc.toDataURL("image/png"), "PNG", mg, startY, cw, sh);
          yOff += pageH;
        }
      }

      const pages = pdf.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        pdf.setPage(i); pdf.setFontSize(7); pdf.setTextColor(150);
        pdf.text(`Page ${i} of ${pages} · Ducont Digital Platform · Confidential`, pw / 2, ph - 4, { align: "center" });
      }
      pdf.save(`HR_Dashboard_${region || "All"}_${new Date().toISOString().slice(0, 10).replace(/-/g, "")}.pdf`);
    } catch (e) {
      console.error("HR PDF error:", e);
    } finally {
      setIsDownloading(false);
    }
  };

  if (kpisLoading) {
    return (
      <div className="p-6 space-y-4">
        <div className="h-24 bg-muted rounded-xl animate-pulse" />
        <div className="grid grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-28 bg-muted rounded animate-pulse" />)}
        </div>
      </div>
    );
  }

  return (
    <div id="hr-dashboard-content" className="p-6 space-y-4">

      {/* ── Banner ────────────────────────────────────────────────────────── */}
      <div className="rounded-xl p-5" style={{ background: "#0f1b2d" }}>
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-white font-semibold text-xl">HR Overview</h1>
            <p className="text-slate-400 text-sm mt-0.5">
              {activeRegion?.name ?? "All Regions"} · FY 2025-26
            </p>
          </div>
          <div className="flex items-center gap-4 flex-wrap">
            {region && (
              <span className="flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white/80 text-xs font-medium border border-white/20">
                <Globe className="w-3 h-3" />{region}
              </span>
            )}
            <div className="hidden md:flex items-center gap-4">
              <div className="w-px h-8 bg-white/15" />
              <div className="text-right">
                <p className="text-slate-400 text-xs uppercase tracking-wide">Headcount</p>
                <p className="text-white font-semibold text-xl">{kpis?.total_employees ?? "—"}</p>
              </div>
              <div className="text-right">
                <p className="text-slate-400 text-xs uppercase tracking-wide">Manpower Cost</p>
                <p className="text-amber-400 font-semibold text-xl">{fmtMpCost(kpis?.manpower_by_currency)}</p>
              </div>
            </div>
            <button
              data-html2canvas-ignore="true"
              onClick={handleDownloadPDF}
              disabled={isDownloading}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/10 text-white text-sm border border-white/20 hover:bg-white/20 transition-all disabled:opacity-50"
            >
              {isDownloading
                ? <><Loader2 className="w-4 h-4 animate-spin" />Generating...</>
                : <><FileDown className="w-4 h-4" />Download PDF</>
              }
            </button>
          </div>
        </div>
      </div>

      {/* ── KPI Row A ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          title="Total Employees" value={kpis?.total_employees ?? 0}
          sub="active headcount" icon={Users} accent="#0d9488"
        />
        <KpiCard
          title="New Joiners MTD" value={kpis?.new_joiners_mtd ?? 0}
          sub="joined this month" icon={UserPlus} accent="#10b981"
          badge={kpis?.new_joiners_mtd ? { text: `+${kpis.new_joiners_mtd}`, positive: true } : undefined}
        />
        <KpiCard
          title="Attrition" value={kpis?.attrition_mtd ?? 0}
          sub="inactive employees" icon={UserMinus} accent={attritionAccent}
          badge={attritionRate > 0 ? { text: `${attritionRate}%`, positive: attritionRate <= 2 } : undefined}
        />
        <KpiCard
          title="Departments" value={kpis?.departments ?? 0}
          sub="across company" icon={Briefcase} accent="#3b82f6"
        />
      </div>

      {/* ── KPI Row B ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <KpiCard
          title="Avg Tenure" value={kpis?.avg_tenure_label ?? "—"}
          sub="avg service length" icon={Clock} accent="#8b5cf6"
        />
        <KpiCard
          title="Manpower Cost" value={fmtMpCost(kpis?.manpower_by_currency)}
          sub="total monthly salary by currency" icon={DollarSign} accent="#f59e0b"
        />
        <KpiCard
          title="Total Companies" value={kpis?.total_companies ?? 0}
          sub="active in region" icon={Building2} accent="#6366f1"
        />
        <KpiCard
          title="Total Customers" value={kpis?.total_customers ?? 0}
          sub="active customers" icon={Store} accent="#06b6d4"
        />
      </div>

      {/* ── Chart 3: Monthly Joining vs Attrition ─────────────────────────── */}
      <Card className="border-border/60">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold">Monthly Joining vs Attrition</CardTitle>
          <p className="text-xs text-muted-foreground">Last 12 months{region ? ` · ${region} region` : ""}</p>
        </CardHeader>
        <CardContent>
          {joiningData.length === 0 ? (
            <div className="h-60 flex flex-col items-center justify-center text-muted-foreground gap-2">
              <p className="font-medium text-sm">No joining / attrition data</p>
              <p className="text-xs">Monthly headcount changes will appear here</p>
            </div>
          ) : (
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={joiningData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
              <XAxis dataKey="month" tick={{ fontSize: 10 }} tickFormatter={(m) => m.slice(0, 3)} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
              <Tooltip labelStyle={{ fontWeight: 600, fontSize: 12 }} />
              <Legend iconType="circle" iconSize={8} formatter={(v) => <span style={{ fontSize: 12 }}>{v}</span>} />
              <Bar dataKey="joiners"   name="New Joiners" fill="#10b981" radius={[3, 3, 0, 0]} maxBarSize={24} />
              <Bar dataKey="attrition" name="Attrition"   fill="#ef4444" radius={[3, 3, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      {/* ── Charts Row: Manpower Trend + Department Cost ──────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">

        {/* Manpower Cost Trend */}
        <Card className="lg:col-span-3 border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Manpower Cost Trend</CardTitle>
            <p className="text-xs text-muted-foreground">Monthly salary cost · Last 12 months · USD</p>
          </CardHeader>
          <CardContent>
            {manpowerData.length === 0 ? (
              <div className="h-56 flex flex-col items-center justify-center text-muted-foreground gap-2">
                <p className="font-medium text-sm">No manpower cost data</p>
                <p className="text-xs">Monthly salary trends will appear here</p>
              </div>
            ) : (
            <ResponsiveContainer width="100%" height={220}>
              <AreaChart data={manpowerData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="hrMpGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%"  stopColor="#f59e0b" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                <XAxis dataKey="month" tick={{ fontSize: 10 }} tickFormatter={(m) => m.slice(0, 3)} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => `$${(v / 1000).toFixed(0)}K`} />
                <Tooltip formatter={(v: number) => [fmt(v), "Manpower Cost"]} labelStyle={{ fontWeight: 600, fontSize: 12 }} />
                <Area type="monotone" dataKey="manpower_cost" stroke="#f59e0b" strokeWidth={2.5} fill="url(#hrMpGrad)"
                  dot={{ r: 3, fill: "#f59e0b", strokeWidth: 0 }} activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Department-wise Manpower Cost */}
        <Card className="lg:col-span-2 border-border/60">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold">Department Manpower Cost</CardTitle>
            <p className="text-xs text-muted-foreground">Active employees · cost per department</p>
          </CardHeader>
          <CardContent className="p-0 pb-4">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="bg-muted/40">
                  <th className="text-left px-3 py-2 text-muted-foreground font-medium">Department</th>
                  <th className="text-center px-3 py-2 text-muted-foreground font-medium">Employees</th>
                  <th className="text-right px-3 py-2 text-muted-foreground font-medium">Monthly Cost</th>
                  <th className="text-right px-3 py-2 text-muted-foreground font-medium">Share</th>
                </tr>
              </thead>
              <tbody>
                {deptData.map((row, i) => {
                  const share = totalDeptCost > 0 ? Math.round((row.total_cost / totalDeptCost) * 100) : 0;
                  return (
                    <tr key={i} className={`border-t border-border/40 ${i % 2 === 0 ? "" : "bg-muted/20"}`}>
                      <td className="px-3 py-2">
                        <div className="font-medium text-foreground">{row.department}</div>
                        <div className="mt-1 h-1 bg-muted rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-amber-400" style={{ width: `${share}%` }} />
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center tabular-nums">{row.employee_count}</td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-amber-600">
                        {fmt(row.total_cost)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 font-medium border border-amber-100">
                          {share}%
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {deptData.length > 0 && (
              <div className="mx-3 mt-3 pt-3 border-t border-border flex justify-between text-xs font-semibold">
                <span className="text-muted-foreground">Total</span>
                <span className="text-muted-foreground">{deptData.reduce((s, d) => s + d.employee_count, 0)} employees</span>
                <span className="text-amber-600">{fmt(totalDeptCost)}</span>
                <span className="text-muted-foreground">100%</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
