import { useState, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  TrendingUp, Building2, Globe, Receipt,
  Wallet, BarChart3, Target, Users, Download, Loader2,
} from "lucide-react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip as RechartsTip, ResponsiveContainer,
} from "recharts";
import { dashboardApi } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const MONTH_ORDER = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const MONTH_NAMES: Record<number, string> = {
  4:"Apr", 5:"May", 6:"Jun", 7:"Jul", 8:"Aug", 9:"Sep",
  10:"Oct", 11:"Nov", 12:"Dec", 1:"Jan", 2:"Feb", 3:"Mar",
};
const LOB_COLORS = ["#3b82f6","#10b981","#f59e0b","#8b5cf6","#ec4899","#14b8a6"];

function getCurrentFY() {
  const now = new Date();
  const y = now.getFullYear();
  return now.getMonth() >= 3 ? `${y}-${String(y+1).slice(2)}` : `${y-1}-${String(y).slice(2)}`;
}

function getFYOptions(detected?: number) {
  const cur = parseInt(getCurrentFY().split("-")[0]);
  const years = [cur, cur-1, cur-2];
  if (detected && !years.includes(detected)) years.push(detected);
  return years.sort((a,b) => b-a).map(y => ({
    value: `${y}-${String(y+1).slice(2)}`,
    label: `FY ${y}–${String(y+1).slice(2)}`,
  }));
}

function fmt(n: number) {
  if (n === 0) return "—";
  const abs = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000)     return `${sign}$${(abs / 1_000).toFixed(0)}K`;
  return `${sign}$${Math.round(abs).toLocaleString()}`;
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-slate-200 ${className ?? ""}`} />;
}

// ─── Custom tooltip for recharts ──────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: {
  active?: boolean; payload?: { value: number }[]; label?: string;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shadow-lg text-xs">
      <p className="font-semibold text-slate-700 mb-0.5">{label}</p>
      <p className="text-blue-600 font-mono">{fmt(payload[0].value)}</p>
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KPICard({
  label, value, sub, icon: Icon, accentColor, trend,
}: {
  label: string; value: string; sub: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  accentColor: string; trend?: "up" | "down" | "neutral";
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm relative overflow-hidden">
      {/* accent strip */}
      <div className="absolute top-0 left-0 right-0 h-0.5 rounded-t-2xl"
           style={{ backgroundColor: accentColor }} />
      <div className="flex items-start justify-between mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center"
             style={{ backgroundColor: accentColor + "18" }}>
          <Icon className="w-4 h-4" style={{ color: accentColor }} />
        </div>
        {trend === "up"      && <TrendingUp  className="w-4 h-4 text-emerald-500" />}
        {trend === "down"    && <TrendingUp  className="w-4 h-4 text-red-400 rotate-180" />}
      </div>
      <p className="text-[11px] text-slate-500 uppercase tracking-wider font-medium mb-1">{label}</p>
      <p className="text-2xl font-bold tabular-nums text-slate-900 tracking-tight">{value}</p>
      <p className="text-[11px] text-slate-400 mt-1">{sub}</p>
    </div>
  );
}

// ─── Main Component ────────────────────────────────────────────────────────────

export function FinanceExecutiveDashboard() {
  const {
    activeCompanyId, activeCompanyName, activeCompanyCode,
    activeRegionId, currentUser,
  } = useApp();

  const [fy, setFy] = useState("");
  const fyYear   = fy ? parseInt(fy.split("-")[0]) : 0;
  const companyId = activeCompanyId ?? 0;
  const region    = activeRegionId ?? "";

  // ── Queries ────────────────────────────────────────────────────
  const { data, isLoading } = useQuery({
    queryKey: ["dashboard", fyYear, region, currentUser?.id, companyId],
    queryFn: () => dashboardApi.get(fyYear, region, currentUser?.id ?? 0, companyId),
  });

  // ── Derived data ───────────────────────────────────────────────
  const detectedYear = data?.fy_year ?? 0;
  const kpi          = data?.kpi;
  const fyOptions    = getFYOptions(detectedYear);
  const displayFY    = fy || (detectedYear ? `${detectedYear}-${String(detectedYear+1).slice(2)}` : "");
  const fyLabel      = displayFY
    ? `FY ${displayFY.split("-")[0]}–${displayFY.split("-")[1]}`
    : "FY —";

  const totalRev = Number(kpi?.total_revenue ?? 0);
  const totalExp = Number(kpi?.total_expenses ?? 0);
  const totalGP  = Number(kpi?.total_gp ?? 0);
  const totalNM  = Number(kpi?.total_nm ?? 0);
  const nmPct    = totalRev ? Math.round((totalNM / totalRev) * 100) : 0;
  const gpPct    = totalRev ? Math.round((totalGP / totalRev) * 100) : 0;

  // Monthly trend
  const trendData = useMemo(() => {
    if (!data?.revenue_trend) return [];
    const byMonth: Record<number, number> = {};
    for (const row of data.revenue_trend) {
      byMonth[row.month] = (byMonth[row.month] ?? 0) + Number(row.revenue);
    }
    return MONTH_ORDER
      .filter(m => byMonth[m] !== undefined)
      .map(m => ({ month: MONTH_NAMES[m], revenue: byMonth[m] }));
  }, [data]);

  // LOB breakdown
  const lobData = useMemo(() => {
    if (!data?.business_summary) return [];
    const byLob: Record<string, number> = {};
    for (const row of data.business_summary) {
      byLob[row.lob] = (byLob[row.lob] ?? 0) + Number(row.revenue);
    }
    return Object.entries(byLob)
      .map(([lob, revenue]) => ({ lob, revenue }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [data]);

  // Expense category breakdown — comes pre-aggregated and FY-filtered from the dashboard API
  const expByCat = useMemo(() => {
    return (data?.expenses_by_category ?? []).map(e => ({
      cat: e.category,
      amt: e.amount,
      pct: e.pct,
    }));
  }, [data]);

  const totalExpAmt = expByCat.reduce((s, e) => s + e.amt, 0);
  const topCustomers   = data?.top_customers ?? [];
  const recentInvoices = data?.recent_invoices?.slice(0, 8) ?? [];

  // ── PDF export ─────────────────────────────────────────────────
  const dashboardRef  = useRef<HTMLDivElement>(null);
  const downloadBtnRef = useRef<HTMLButtonElement>(null);
  const [downloading, setDownloading] = useState(false);

  const downloadPDF = async () => {
    if (!dashboardRef.current) return;
    setDownloading(true);
    if (downloadBtnRef.current) downloadBtnRef.current.style.display = 'none';
    try {
      const html2canvas = (await import('html2canvas')).default;
      const { jsPDF }   = await import('jspdf');

      const el = dashboardRef.current;

      const canvas = await html2canvas(el, {
        scale:           1.8,
        useCORS:         true,
        allowTaint:      true,
        backgroundColor: '#f8fafc',
        logging:         false,
        scrollX:         0,
        scrollY:         -window.scrollY,
        windowWidth:     1280,
        width:           el.scrollWidth,
        height:          el.scrollHeight,
        onclone: (_doc, cloneEl) => {
          // Ensure all ignored elements and interactive controls are hidden
          cloneEl.querySelectorAll<HTMLElement>('[data-html2canvas-ignore]').forEach(el => {
            el.style.display = 'none';
          });
          cloneEl.querySelectorAll<HTMLElement>('select, button').forEach(el => {
            el.style.visibility = 'hidden';
          });
        },
      });

      const pdf  = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pw   = pdf.internal.pageSize.getWidth();
      const ph   = pdf.internal.pageSize.getHeight();
      const mg   = 10;
      const cw   = pw - mg * 2;

      const addHeader = (cont = false) => {
        pdf.setFillColor(13, 31, 60);
        pdf.rect(0, 0, pw, 14, 'F');
        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(10); pdf.setFont('helvetica', 'bold');
        pdf.text(`${activeCompanyName || 'Finance Executive'} — Dashboard${cont ? ' (cont.)' : ''}`, mg, 9);
        pdf.setFontSize(8); pdf.setFont('helvetica', 'normal');
        pdf.text(
          `${fyLabel}  ·  ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
          pw - mg, 9, { align: 'right' }
        );
      };

      addHeader();
      const startY   = 17;
      const contentH = ph - startY - 8;
      const imgH     = (canvas.height * cw) / canvas.width;

      if (imgH <= contentH) {
        pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', mg, startY, cw, imgH);
      } else {
        let yOff = 0;
        while (yOff < imgH) {
          if (yOff > 0) { pdf.addPage(); addHeader(true); }
          const slicePx = (contentH / imgH) * canvas.height;
          const offPx   = (yOff   / imgH) * canvas.height;
          const sc = document.createElement('canvas');
          sc.width  = canvas.width;
          sc.height = Math.min(Math.round(slicePx), canvas.height - Math.round(offPx));
          const ctx = sc.getContext('2d');
          if (ctx) ctx.drawImage(canvas, 0, Math.round(offPx), canvas.width, sc.height, 0, 0, canvas.width, sc.height);
          const sh = (sc.height / canvas.height) * imgH;
          pdf.addImage(sc.toDataURL('image/jpeg', 0.92), 'JPEG', mg, startY, cw, sh);
          yOff += contentH;
        }
      }

      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.setFontSize(7); pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(160, 160, 160);
        pdf.text(
          `Page ${p} of ${totalPages}  ·  Ducont Digital Platform  ·  Confidential`,
          pw / 2, ph - 4, { align: 'center' }
        );
      }

      const slug  = (activeCompanyName || 'dashboard').replace(/\s+/g, '_');
      const label = fyLabel.replace(/[\s/]+/g, '_');
      pdf.save(`${slug}_${label}_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF export failed', err);
    } finally {
      if (downloadBtnRef.current) downloadBtnRef.current.style.display = '';
      setDownloading(false);
    }
  };

  // ── Loading skeleton ────────────────────────────────────────────
  if (isLoading) {
    return (
      <div className="min-h-full">
        <div className="h-44 bg-gradient-to-br from-[#0d1f3c] to-[#0f4c75]" />
        <div className="p-6 space-y-5">
          <div className="grid grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => <Skeleton key={i} className="h-28" />)}
          </div>
          <div className="grid grid-cols-3 gap-5">
            <Skeleton className="col-span-2 h-64" />
            <Skeleton className="h-64" />
          </div>
          <div className="grid grid-cols-3 gap-5">
            <Skeleton className="col-span-2 h-52" />
            <div className="space-y-5">
              <Skeleton className="h-24" />
              <Skeleton className="h-24" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Render ─────────────────────────────────────────────────────
  return (
    <div ref={dashboardRef} className="min-h-full bg-slate-50">

      {/* ══════════════════════════════════════════════════════════
          HERO HEADER — dark navy gradient
      ══════════════════════════════════════════════════════════ */}
      <div
        className="relative overflow-hidden px-8 pt-7 pb-6"
        style={{ background: "linear-gradient(135deg, #0d1f3c 0%, #1a3a5c 55%, #0f4c75 100%)" }}
      >
        {/* Subtle grid overlay */}
        <div
          className="absolute inset-0 opacity-[0.045]"
          style={{
            backgroundImage: `
              linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px),
              linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)
            `,
            backgroundSize: "28px 28px",
          }}
        />
        {/* Glow orbs */}
        <div className="absolute -right-20 -top-20 w-72 h-72 rounded-full opacity-[0.08]"
             style={{ background: "radial-gradient(circle, #60a5fa 0%, transparent 70%)" }} />
        <div className="absolute right-1/3 bottom-0 w-48 h-48 rounded-full opacity-[0.06]"
             style={{ background: "radial-gradient(circle, #34d399 0%, transparent 70%)" }} />

        <div className="relative z-10 flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
          {/* Identity block */}
          <div>
            <p className="text-[11px] text-blue-300/80 uppercase tracking-[0.18em] font-medium mb-2">
              Finance Executive · Dashboard
            </p>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-11 h-11 rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-white" />
              </div>
              <h1 className="text-white text-[26px] font-bold tracking-tight leading-none">
                {activeCompanyName || "Company Dashboard"}
              </h1>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {activeRegionId && (
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-blue-100 bg-white/10 border border-white/10 px-2.5 py-1 rounded-full backdrop-blur-sm">
                  <Globe className="w-3 h-3" />{activeRegionId}
                </span>
              )}
              {activeCompanyCode && (
                <span className="text-[11px] font-mono text-blue-200 bg-white/10 border border-white/10 px-2.5 py-1 rounded-full">
                  {activeCompanyCode}
                </span>
              )}
              <span className="text-[11px] text-blue-300/70">{fyLabel}</span>
            </div>
          </div>

          {/* FY selector + Download — excluded from PDF capture */}
          <div className="flex items-center gap-2.5 shrink-0" data-html2canvas-ignore="true">
            <span className="text-[11px] text-blue-200/70 font-medium uppercase tracking-wider whitespace-nowrap">
              Financial Year
            </span>
            <Select value={displayFY} onValueChange={setFy}>
              <SelectTrigger
                className="w-36 h-9 text-sm border-white/20 text-white focus:ring-white/20"
                style={{ backgroundColor: "rgba(255,255,255,0.1)", backdropFilter: "blur(8px)" }}
              >
                <SelectValue placeholder="Auto" />
              </SelectTrigger>
              <SelectContent>
                {fyOptions.map(o => (
                  <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Download PDF — hidden in exported PDF via ref */}
            <button
              ref={downloadBtnRef}
              onClick={downloadPDF}
              disabled={downloading}
              title="Download as PDF"
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-white text-xs font-semibold border border-white/20 hover:bg-white/15 active:scale-[0.97] transition-all disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
              style={{ backgroundColor: "rgba(255,255,255,0.08)", backdropFilter: "blur(8px)" }}
            >
              {downloading
                ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Generating…</>
                : <><Download className="w-3.5 h-3.5" /> PDF</>}
            </button>
          </div>
        </div>
      </div>

      <div className="px-8 py-6 space-y-5">

        {/* ══════════════════════════════════════════════════════════
            KPI CARDS
        ══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          <KPICard
            label="Total Revenue"
            value={fmt(totalRev)}
            sub={fyLabel}
            icon={TrendingUp}
            accentColor="#3b82f6"
            trend="up"
          />
          <KPICard
            label="Total Expenses"
            value={fmt(totalExp)}
            sub="Cost of operations"
            icon={Receipt}
            accentColor="#ef4444"
          />
          <KPICard
            label="Gross Profit"
            value={fmt(totalGP)}
            sub={`${gpPct}% GP margin`}
            icon={Target}
            accentColor="#10b981"
            trend={totalGP >= 0 ? "up" : "down"}
          />
          <KPICard
            label="Net Margin"
            value={fmt(totalNM)}
            sub={`${nmPct >= 0 ? "+" : ""}${nmPct}% of revenue`}
            icon={Wallet}
            accentColor={nmPct >= 0 ? "#10b981" : "#ef4444"}
            trend={nmPct >= 0 ? "up" : "down"}
          />
        </div>

        {/* ══════════════════════════════════════════════════════════
            CHARTS ROW
        ══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-3 gap-5">

          {/* Monthly Revenue Trend */}
          <div className="col-span-2 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Monthly Revenue Trend</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">{fyLabel} · all lines of business</p>
              </div>
              <BarChart3 className="w-4 h-4 text-slate-300" />
            </div>
            {trendData.length > 0 ? (
              <ResponsiveContainer width="100%" height={210}>
                <AreaChart data={trendData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="fedash-rev-grad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%"   stopColor="#3b82f6" stopOpacity={0.22} />
                      <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false} tickLine={false}
                  />
                  <YAxis
                    tickFormatter={v => v >= 1000 ? `$${(v/1000).toFixed(0)}K` : `$${v}`}
                    tick={{ fontSize: 11, fill: "#94a3b8" }}
                    axisLine={false} tickLine={false} width={52}
                  />
                  <RechartsTip content={<ChartTooltip />} />
                  <Area
                    type="monotone" dataKey="revenue"
                    stroke="#3b82f6" strokeWidth={2}
                    fill="url(#fedash-rev-grad)"
                    dot={{ r: 3, fill: "#3b82f6", strokeWidth: 0 }}
                    activeDot={{ r: 5, fill: "#3b82f6", strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-52 flex flex-col items-center justify-center text-slate-400 gap-2">
                <TrendingUp className="w-8 h-8 opacity-30" />
                <p className="text-sm">No trend data for {fyLabel}</p>
              </div>
            )}
          </div>

          {/* Revenue by LOB */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="text-sm font-semibold text-slate-900">Revenue by LOB</h2>
              <p className="text-[11px] text-slate-400 mt-0.5">{fyLabel}</p>
            </div>
            {lobData.length > 0 ? (
              <div className="space-y-4 mt-2">
                {lobData.map((item, i) => {
                  const maxRev = lobData[0].revenue;
                  const pct    = maxRev ? Math.round((item.revenue / maxRev) * 100) : 0;
                  const color  = LOB_COLORS[i % LOB_COLORS.length];
                  return (
                    <div key={item.lob}>
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: color }} />
                          <span className="text-xs font-medium text-slate-700">{item.lob}</span>
                        </div>
                        <span className="text-xs font-mono text-slate-500">{fmt(item.revenue)}</span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${pct}%`, backgroundColor: color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="h-44 flex items-center justify-center text-slate-400 text-sm">
                No LOB data
              </div>
            )}
          </div>
        </div>

        {/* ══════════════════════════════════════════════════════════
            BOTTOM ROW — Invoices + Top Customers + Expenses
        ══════════════════════════════════════════════════════════ */}
        <div className="grid grid-cols-3 gap-5">

          {/* Recent Invoices */}
          <div className="col-span-2 bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Recent Invoices</h2>
                <p className="text-[11px] text-slate-400 mt-0.5">{fyLabel}</p>
              </div>
              <Receipt className="w-4 h-4 text-slate-300" />
            </div>
            {recentInvoices.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[480px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-100">
                      <th className="text-left px-5 py-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Invoice
                      </th>
                      <th className="text-left px-3 py-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Customer
                      </th>
                      <th className="text-left px-3 py-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Date
                      </th>
                      <th className="text-right px-5 py-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Amount
                      </th>
                      <th className="text-center px-3 py-2.5 text-[10px] font-semibold text-slate-400 uppercase tracking-wider">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentInvoices.map((inv, i) => (
                      <tr key={i} className="border-t border-slate-50 hover:bg-slate-50/70 transition-colors">
                        <td className="px-5 py-3 font-mono text-xs text-slate-700 font-medium">
                          {inv.invoice_no}
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-600 max-w-[160px]">
                          <span className="truncate block">{inv.customer_name}</span>
                        </td>
                        <td className="px-3 py-3 text-xs text-slate-400 whitespace-nowrap">
                          {inv.invoice_date}
                        </td>
                        <td className="px-5 py-3 text-xs text-right font-mono font-semibold text-slate-800">
                          {inv.currency}&nbsp;{Number(inv.amount).toLocaleString()}
                        </td>
                        <td className="px-3 py-3 text-center">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${
                            inv.status === "paid"    ? "bg-emerald-100 text-emerald-700" :
                            inv.status === "sent"    ? "bg-blue-100 text-blue-700" :
                            inv.status === "overdue" ? "bg-red-100 text-red-700" :
                                                       "bg-slate-100 text-slate-500"
                          }`}>
                            {inv.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-14 flex flex-col items-center gap-2 text-slate-400">
                <Receipt className="w-8 h-8 opacity-30" />
                <p className="text-sm">No invoices for {fyLabel}</p>
              </div>
            )}
          </div>

          {/* Right column */}
          <div className="space-y-4">

            {/* Top 5 Customers */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Top 5 Customers</h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">by revenue · {activeCompanyName}</p>
                </div>
                <Users className="w-4 h-4 text-slate-300" />
              </div>
              {topCustomers.length > 0 ? (
                <div className="space-y-3">
                  {topCustomers.map((c, i) => {
                    const maxRev = topCustomers[0].ytd_revenue;
                    const pct = maxRev ? Math.round((c.ytd_revenue / maxRev) * 100) : 0;
                    return (
                      <div key={c.customer_name}>
                        <div className="flex items-center justify-between mb-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] font-bold text-slate-400 w-4">#{i + 1}</span>
                            <span className="text-[11px] text-slate-700 truncate max-w-[110px]">{c.customer_name}</span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-600 ml-1 shrink-0">{fmt(c.ytd_revenue)}</span>
                        </div>
                        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full rounded-full bg-blue-400 transition-all duration-500"
                               style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center text-slate-400 text-xs py-4">No customer data</div>
              )}
            </div>

            {/* Expense Categories */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Expenses by Category</h2>
                  <p className="text-[11px] text-slate-400 mt-0.5">{fmt(totalExpAmt)} total</p>
                </div>
                <Wallet className="w-4 h-4 text-slate-300" />
              </div>
              {expByCat.length > 0 ? (
                <div className="space-y-3">
                  {expByCat.map((item) => (
                    <div key={item.cat}>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] text-slate-600 truncate max-w-[130px]">{item.cat}</span>
                        <span className="text-[11px] font-mono text-slate-500 ml-1 shrink-0">
                          {item.pct}%
                        </span>
                      </div>
                      <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full bg-rose-400 transition-all duration-500"
                          style={{ width: `${item.pct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center text-slate-400 text-xs py-3">No expense data</div>
              )}
            </div>

          </div>
        </div>

      </div>
    </div>
  );
}
