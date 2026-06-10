import { useState, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp } from "lucide-react";
import { ExportDropdown } from "@/components/ExportDropdown";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { financialApi, BusinessSummaryRow, PnLLineItem } from "@/lib/api";
import { exportToExcel } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";

// ─── Month utilities ───────────────────────────────────────────
const MONTH_NUMS  = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function monthLabel(mon: number, fyYear: number) {
  const yr = mon >= 4 ? fyYear : fyYear + 1;
  return `${MONTH_NAMES[mon - 1]}'${String(yr).slice(2)}`;
}

// ─── Currency & Scale configs ──────────────────────────────────
const CURRENCIES = [
  { code: "USD", symbol: "$",   multiplier: 1.0  },
  { code: "AED", symbol: "AED", multiplier: 3.67 },
  { code: "INR", symbol: "₹",   multiplier: 83.5 },
  { code: "GBP", symbol: "£",   multiplier: 0.79 },
  { code: "EUR", symbol: "€",   multiplier: 0.92 },
];

const SCALES = [
  { label: "Actuals", divisor: 1           },
  { label: "K",       divisor: 1_000       },
  { label: "L",       divisor: 100_000     },
  { label: "M",       divisor: 1_000_000   },
  { label: "Cr",      divisor: 10_000_000  },
];

const REGIONS = [
  { value: "all", label: "All Regions" },
  { value: "ME",  label: "Middle East" },
  { value: "IND", label: "India"       },
  { value: "USA", label: "USA"         },
  { value: "APAC",label: "Asia Pacific"},
];

// ─── Format value: rawUSD → × multiplier ÷ divisor (no symbol — shown above table) ──
function makeFmt(multiplier: number, divisor: number) {
  return (rawUsd: number): string => {
    if (rawUsd === 0) return "–";
    const v = (rawUsd * multiplier) / divisor;
    return Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 });
  };
}

// ─── Business Summary ──────────────────────────────────────────
function BusinessSummary({
  summaryData, fyYear, activeRegion, fmt, currencyLabel,
}: {
  summaryData: BusinessSummaryRow[];
  fyYear: number;
  activeRegion: string | null;
  fmt: (n: number) => string;
  currencyLabel: string;
}) {
  const lobs       = [...new Set(summaryData.map(d => d.lob))].sort();
  const allRegions = [...new Set(summaryData.map(d => d.region))].sort();
  const regions    = activeRegion ? [activeRegion] : allRegions;
  const regionColors: Record<string, string> = {
    ME: "#1a3a5c", USA: "#8b3a0f", IND: "#2d6a2d", APAC: "#6b46c1",
  };
  const getColor = (r: string) => regionColors[r] ?? "#475569";
  const get = (lob: string, region: string) =>
    summaryData.find(d => d.lob === lob && d.region === region);

  const totals = regions.map(r => ({
    rev: lobs.reduce((s, l) => s + Number(get(l, r)?.revenue      ?? 0), 0),
    gp:  lobs.reduce((s, l) => s + Number(get(l, r)?.gross_profit ?? 0), 0),
    nm:  lobs.reduce((s, l) => s + Number(get(l, r)?.net_margin   ?? 0), 0),
  }));
  const overallRev = totals.reduce((s, t) => s + t.rev, 0);
  const overallGp  = totals.reduce((s, t) => s + t.gp,  0);
  const overallNm  = totals.reduce((s, t) => s + t.nm,  0);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <h2 className="font-semibold text-lg mb-1">Business Summary — FY {fyYear}-{String(fyYear + 1).slice(2)}</h2>
          <p className="text-sm text-muted-foreground">Management view · Amounts in {currencyLabel}</p>
        </CardContent>
      </Card>
      <div className="rounded-lg border overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="border px-4 py-2 bg-white min-w-[120px]">LOB</th>
              {regions.map(r => (
                <th key={r} colSpan={3} className="border px-4 py-2 text-white font-bold text-center"
                    style={{ backgroundColor: getColor(r) }}>{r}</th>
              ))}
            </tr>
            <tr>
              <th className="border px-4 py-2 bg-gray-100"></th>
              {regions.map(r =>
                ["Revenue", "Gross Profit", "Net Margin"].map(col => (
                  <th key={`${r}-${col}`} className="border px-3 py-1.5 text-white text-center text-xs font-semibold min-w-[90px]"
                      style={{ backgroundColor: getColor(r), opacity: 0.85 }}>
                    {col}
                  </th>
                ))
              )}
            </tr>
          </thead>
          <tbody>
            {lobs.map((lob, li) => (
              <tr key={lob} className={li % 2 === 0 ? "bg-white" : "bg-gray-50"}>
                <td className="border px-4 py-2 font-semibold">{lob}</td>
                {regions.map(r => {
                  const d  = get(lob, r);
                  const rev = Number(d?.revenue      ?? 0);
                  const gp  = Number(d?.gross_profit ?? 0);
                  const nm  = Number(d?.net_margin   ?? 0);
                  return (
                    <>
                      <td key={`${r}-rev`} className="border px-3 py-1.5 text-right tabular-nums">{fmt(rev)}</td>
                      <td key={`${r}-gp`}  className={`border px-3 py-1.5 text-right tabular-nums ${gp < 0 ? "text-red-600" : "text-green-700"}`}>{fmt(gp)}</td>
                      <td key={`${r}-nm`}  className={`border px-3 py-1.5 text-right tabular-nums font-medium ${nm < 0 ? "text-red-600" : "text-green-700"}`}>{fmt(nm)}</td>
                    </>
                  );
                })}
              </tr>
            ))}
            <tr className="bg-gray-800 text-white font-bold">
              <td className="border border-gray-600 px-4 py-2">Total</td>
              {totals.map((t, i) => (
                <>
                  <td key={`t-${i}-r`} className="border border-gray-600 px-3 py-1.5 text-right tabular-nums">{fmt(t.rev)}</td>
                  <td key={`t-${i}-g`} className={`border border-gray-600 px-3 py-1.5 text-right tabular-nums ${t.gp < 0 ? "text-red-300" : "text-green-300"}`}>{fmt(t.gp)}</td>
                  <td key={`t-${i}-n`} className={`border border-gray-600 px-3 py-1.5 text-right tabular-nums ${t.nm < 0 ? "text-red-300" : "text-green-300"}`}>{fmt(t.nm)}</td>
                </>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Revenue",      value: overallRev, color: "text-blue-700" },
          { label: "Total Gross Profit", value: overallGp,  color: overallGp >= 0 ? "text-green-700" : "text-red-600" },
          { label: "Total Net Margin",   value: overallNm,  color: overallNm >= 0 ? "text-green-700" : "text-red-700" },
        ].map(item => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className={`text-2xl font-bold mt-1 ${item.color}`}>{fmt(item.value)}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

// ─── Detailed P&L Table ────────────────────────────────────────
function DetailedPnLTable({
  data, activeLOB, fyYear, fmt, currencyLabel,
}: {
  data: PnLLineItem[];
  activeLOB: string;
  fyYear: number;
  fmt: (n: number) => string;
  currencyLabel: string;
}) {
  const incomeRows  = useMemo(() => data.filter(d => d.type === 'income'  && (activeLOB === 'all' || d.lob === activeLOB)), [data, activeLOB]);
  const expenseRows = useMemo(() => data.filter(d => d.type === 'expense' && (activeLOB === 'all' || d.lob === activeLOB || !d.lob)), [data, activeLOB]);

  const incomeCodes  = useMemo(() => [...new Set(incomeRows.map(d => d.code))].sort(),  [incomeRows]);
  const expenseCodes = useMemo(() => [...new Set(expenseRows.map(d => d.code))].sort(), [expenseRows]);

  const getAmt = (rows: PnLLineItem[], code: string, mon: number) => {
    const yr = mon >= 4 ? fyYear : fyYear + 1;
    return rows.filter(d => d.code === code && Number(d.yr) === yr && Number(d.mon) === mon)
               .reduce((s, d) => s + Number(d.amount), 0);
  };

  const monthTotals = useMemo(() =>
    MONTH_NUMS.map(mon => {
      const income  = incomeCodes.reduce((s, c)  => s + getAmt(incomeRows,  c, mon), 0);
      const expense = expenseCodes.reduce((s, c) => s + getAmt(expenseRows, c, mon), 0);
      return { income, expense, gp: income - expense };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [incomeRows, expenseRows, incomeCodes, expenseCodes, fyYear]
  );

  const totIncome  = monthTotals.reduce((s, m) => s + m.income,  0);
  const totExpense = monthTotals.reduce((s, m) => s + m.expense, 0);
  const totGP      = totIncome - totExpense;

  const pct = (nm: number, inc: number) => inc ? `${Math.round((nm / inc) * 100)}%` : "–";

  if (!totIncome && !totExpense) {
    return (
      <div className="rounded-lg border p-12 text-center text-muted-foreground">
        <TrendingUp className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="font-medium">No data for the selected period</p>
        <p className="text-sm mt-1">P&L data for this period will appear here automatically.</p>
      </div>
    );
  }

  const HDR  = "bg-slate-700 text-white";
  const cols = MONTH_NUMS.length + 2;

  return (
    <>
      <p className="text-xs text-muted-foreground mb-1 px-0.5">Amounts in {currencyLabel}</p>
      <div className="overflow-auto rounded-lg border">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className={HDR}>
            <th className={`text-left px-4 py-2.5 font-semibold min-w-[200px] sticky left-0 ${HDR}`}>Description</th>
            {MONTH_NUMS.map(m => (
              <th key={m} className="text-right px-3 py-2.5 whitespace-nowrap min-w-[90px] font-semibold">
                {monthLabel(m, fyYear)}
              </th>
            ))}
            <th className="text-right px-3 py-2.5 min-w-[100px] bg-slate-800 font-semibold">Total</th>
          </tr>
        </thead>
        <tbody>
          {/* Income */}
          <tr className="bg-blue-50">
            <td colSpan={cols} className="px-4 py-1 text-xs font-bold text-blue-800 uppercase tracking-wider sticky left-0 bg-blue-50">
              Income
            </td>
          </tr>
          {incomeCodes.map(code => {
            const rowTotal = MONTH_NUMS.reduce((s, m) => s + getAmt(incomeRows, code, m), 0);
            return (
              <tr key={code} className="border-b hover:bg-blue-50/30">
                <td className="px-4 py-2 pl-8 sticky left-0 bg-white text-slate-700">{code}</td>
                {MONTH_NUMS.map(m => (
                  <td key={m} className="text-right px-3 py-2 tabular-nums text-slate-600">
                    {fmt(getAmt(incomeRows, code, m))}
                  </td>
                ))}
                <td className="text-right px-3 py-2 tabular-nums font-medium bg-slate-50">{fmt(rowTotal)}</td>
              </tr>
            );
          })}
          <tr className="border-b border-blue-200">
            <td className="px-4 py-2.5 sticky left-0 bg-blue-100 font-bold text-blue-900">Total Income</td>
            {monthTotals.map((m, i) => (
              <td key={i} className="text-right px-3 py-2.5 tabular-nums font-semibold text-blue-800">{fmt(m.income)}</td>
            ))}
            <td className="text-right px-3 py-2.5 tabular-nums font-bold text-blue-900 bg-blue-100">{fmt(totIncome)}</td>
          </tr>

          {/* Expenses */}
          <tr className="bg-red-50">
            <td colSpan={cols} className="px-4 py-1 text-xs font-bold text-red-800 uppercase tracking-wider sticky left-0 bg-red-50">
              Expenses
            </td>
          </tr>
          {expenseCodes.map(code => {
            const rowTotal = MONTH_NUMS.reduce((s, m) => s + getAmt(expenseRows, code, m), 0);
            return (
              <tr key={code} className="border-b hover:bg-red-50/30">
                <td className="px-4 py-2 pl-8 sticky left-0 bg-white text-slate-700">{code}</td>
                {MONTH_NUMS.map(m => (
                  <td key={m} className="text-right px-3 py-2 tabular-nums text-red-700">
                    {fmt(getAmt(expenseRows, code, m))}
                  </td>
                ))}
                <td className="text-right px-3 py-2 tabular-nums font-medium text-red-700 bg-slate-50">{fmt(rowTotal)}</td>
              </tr>
            );
          })}
          <tr className="border-b border-red-200">
            <td className="px-4 py-2.5 sticky left-0 bg-red-100 font-bold text-red-900">Total Expense</td>
            {monthTotals.map((m, i) => (
              <td key={i} className="text-right px-3 py-2.5 tabular-nums font-semibold text-red-700">{fmt(m.expense)}</td>
            ))}
            <td className="text-right px-3 py-2.5 tabular-nums font-bold text-red-700 bg-red-100">{fmt(totExpense)}</td>
          </tr>

          {/* Gross Profit */}
          <tr className="border-b bg-emerald-50">
            <td className="px-4 py-2.5 sticky left-0 bg-emerald-100 font-bold text-emerald-900">Gross Profit</td>
            {monthTotals.map((m, i) => (
              <td key={i} className={`text-right px-3 py-2.5 tabular-nums font-medium ${m.gp < 0 ? "text-red-600" : "text-emerald-700"}`}>
                {fmt(m.gp)}
              </td>
            ))}
            <td className={`text-right px-3 py-2.5 tabular-nums font-bold bg-emerald-100 ${totGP < 0 ? "text-red-600" : "text-emerald-700"}`}>
              {fmt(totGP)}
            </td>
          </tr>

          {/* Net Margin */}
          <tr className="border-b" style={{ backgroundColor: "#1a3a5c", color: "white" }}>
            <td className="px-4 py-2.5 sticky left-0 font-bold" style={{ backgroundColor: "#1a3a5c" }}>Net Margin</td>
            {monthTotals.map((m, i) => (
              <td key={i} className="text-right px-3 py-2.5 tabular-nums">
                <span className={m.gp < 0 ? "text-red-300 font-bold" : "text-green-300"}>{fmt(m.gp)}</span>
              </td>
            ))}
            <td className="text-right px-3 py-2.5 tabular-nums font-bold" style={{ backgroundColor: "#143050" }}>
              <span className={totGP < 0 ? "text-red-300 font-bold" : "text-green-300"}>{fmt(totGP)}</span>
            </td>
          </tr>

          {/* Net Margin % */}
          <tr style={{ backgroundColor: "#1a3a5c", color: "white" }}>
            <td className="px-4 py-2 sticky left-0 italic text-sm" style={{ backgroundColor: "#1a3a5c" }}>Net Margin %</td>
            {monthTotals.map((m, i) => (
              <td key={i} className="text-right px-3 py-2 tabular-nums text-sm italic">
                <span className={m.gp < 0 ? "text-red-300 font-bold" : "text-green-300 font-bold"}>
                  {pct(m.gp, m.income)}
                </span>
              </td>
            ))}
            <td className="text-right px-3 py-2 tabular-nums text-sm italic font-bold" style={{ backgroundColor: "#143050" }}>
              <span className={totGP < 0 ? "text-red-300 font-bold" : "text-green-300 font-bold"}>
                {pct(totGP, totIncome)}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    </>
  );
}

// ─── Main Page ─────────────────────────────────────────────────
export default function ManagementPnL() {
  const { toast } = useToast();
  const pdfRef = useRef<HTMLDivElement>(null);

  const [fy,           setFy]           = useState("2025-26");
  const [activeLOB,    setActiveLOB]    = useState("all");
  const [activeRegion, setActiveRegion] = useState("all");
  const [currencyCode, setCurrencyCode] = useState("USD");
  const [scaleLabel,   setScaleLabel]   = useState("Actuals");
  const [activeTab,    setActiveTab]    = useState<"pnl" | "summary">("pnl");

  const fyYear   = parseInt(fy.split("-")[0]);
  const currency = CURRENCIES.find(c => c.code === currencyCode) ?? CURRENCIES[0];
  const scale    = SCALES.find(s => s.label === scaleLabel)      ?? SCALES[0];

  const fmt = useMemo(
    () => makeFmt(currency.multiplier, scale.divisor),
    [currency, scale]
  );

  const currencyLabel = `${currency.symbol} ${currencyCode}${scaleLabel !== "Actuals" ? ` · ${scaleLabel}` : ""}`;

  const regionParam = activeRegion === "all" ? "" : activeRegion;

  const { data: pnlData = [], isLoading: loadingPnl } = useQuery({
    queryKey: ["mgmt", "pnl_live", fyYear, activeRegion],
    queryFn:  () => financialApi.pnlLive({
      fy_year: fyYear,
      ...(regionParam ? { region: regionParam } : {}),
    }),
    staleTime: 60_000,
  });

  const { data: lineItems = [] } = useQuery({
    queryKey: ["mgmt", "pnl_lines", fyYear, activeRegion],
    queryFn:  () => financialApi.pnlLines({
      fy_year: fyYear,
      ...(regionParam ? { region: regionParam } : {}),
    }),
    staleTime: 60_000,
  });

  const availableLobs = useMemo(
    () => [...new Set(lineItems.filter(d => d.type === 'income' && d.lob).map(d => d.lob!))].sort(),
    [lineItems]
  );

  const summaryData = useMemo<BusinessSummaryRow[]>(() => {
    const map: Record<string, BusinessSummaryRow> = {};
    for (const d of pnlData) {
      const key = `${d.lob}|${d.region}`;
      if (!map[key]) map[key] = { lob: d.lob ?? "", region: d.region ?? "", revenue: 0, gross_profit: 0, net_margin: 0 };
      map[key].revenue      += Number(d.revenue      ?? 0);
      map[key].gross_profit += Number(d.gross_profit ?? 0);
      map[key].net_margin   += Number(d.net_margin   ?? 0);
    }
    return Object.values(map);
  }, [pnlData]);

  const handleExportExcel = () => {
    const rows = pnlData.map(d => ({
      "LOB":           d.lob ?? "",
      "Region":        d.region ?? "",
      "Month":         d.month,
      "FY Year":       d.fy_year,
      "Revenue (USD)": d.revenue,
      "Gross Profit":  d.gross_profit,
      "Net Margin":    d.net_margin,
      "Currency":      d.currency ?? "USD",
    }));
    exportToExcel(`Management_PnL_${activeRegion === 'all' ? 'AllRegions' : activeRegion}_FY${fy}.xlsx`, rows);
  };

  const handleExportPDF = async () => {
    const el = pdfRef.current;
    if (!el) return;
    toast({ title: "Generating PDF…", description: "Please wait" });
    try {
      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ]);
      const canvas   = await html2canvas(el, { scale: 2, useCORS: true, logging: false });
      const imgData  = canvas.toDataURL('image/png');
      const pdf      = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW    = pdf.internal.pageSize.getWidth();
      const pageH    = pdf.internal.pageSize.getHeight();
      const margin   = 14;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(16);
      pdf.setTextColor(26, 58, 92);
      pdf.text('Management P&L Report', margin, 16);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(110, 110, 110);
      const regionLabel = REGIONS.find(r => r.value === activeRegion)?.label ?? activeRegion;
      pdf.text(
        `FY ${fy}  ·  Region: ${regionLabel}  ·  Currency: ${currencyCode}  ·  Scale: ${scaleLabel}`,
        margin, 22
      );
      pdf.text(
        `Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
        pageW - margin, 22, { align: 'right' }
      );
      pdf.setDrawColor(210, 210, 210);
      pdf.line(margin, 26, pageW - margin, 26);

      const startY = 30;
      const availW = pageW - margin * 2;
      const availH = pageH - startY - margin;
      const imgH   = (canvas.height / canvas.width) * availW;
      if (imgH <= availH) {
        pdf.addImage(imgData, 'PNG', margin, startY, availW, imgH);
      } else {
        const s = availH / imgH;
        pdf.addImage(imgData, 'PNG', margin, startY, availW * s, availH);
      }
      pdf.save(`Management_PnL_${activeRegion}_FY${fy}.pdf`);
      toast({ title: "PDF exported successfully" });
    } catch {
      toast({ title: "PDF export failed", variant: "destructive" });
    }
  };

  return (
    <div className="p-6 space-y-4">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Management P&L Report</h1>
          <p className="text-muted-foreground text-sm">Cross-region profit & loss — management view</p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {loadingPnl && <span className="text-xs text-muted-foreground">Loading…</span>}

          {/* Region */}
          <Select value={activeRegion} onValueChange={setActiveRegion}>
            <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              {REGIONS.map(r => (
                <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Currency */}
          <Select value={currencyCode} onValueChange={setCurrencyCode}>
            <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
            <SelectContent>
              {CURRENCIES.map(c => (
                <SelectItem key={c.code} value={c.code}>{c.code}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* Scale */}
          <Select value={scaleLabel} onValueChange={setScaleLabel}>
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {SCALES.map(s => (
                <SelectItem key={s.label} value={s.label}>{s.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>

          {/* FY */}
          <Select value={fy} onValueChange={setFy}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2025-26">FY 2025-26</SelectItem>
              <SelectItem value="2024-25">FY 2024-25</SelectItem>
            </SelectContent>
          </Select>

          <ExportDropdown
            onExcel={handleExportExcel}
            onPDF={handleExportPDF}
            disabled={pnlData.length === 0}
          />
        </div>
      </div>

      {/* ── Tab bar ────────────────────────────────────────────── */}
      <div className="flex items-center gap-1 border-b">
        <button
          onClick={() => setActiveTab("pnl")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "pnl"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >P&L Detail</button>
        <button
          onClick={() => setActiveTab("summary")}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            activeTab === "summary"
              ? "border-blue-600 text-blue-700"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >Business Summary</button>
      </div>

      {activeTab === "summary" ? (
        <BusinessSummary
          summaryData={summaryData}
          fyYear={fyYear}
          activeRegion={activeRegion === "all" ? null : activeRegion}
          fmt={fmt}
          currencyLabel={currencyLabel}
        />
      ) : (
        <div ref={pdfRef} className="space-y-4">
          {/* ── LOB filter ─────────────────────────────────────── */}
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-muted-foreground">LOB:</span>
            {["all", ...availableLobs].map(lob => (
              <button key={lob} onClick={() => setActiveLOB(lob)}
                className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                  activeLOB === lob
                    ? "bg-slate-700 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}>
                {lob === "all" ? "All" : lob}
              </button>
            ))}
            <div className="ml-auto flex gap-2">
              {activeLOB !== "all" && <Badge variant="secondary">{activeLOB}</Badge>}
              <Badge variant="outline">{REGIONS.find(r => r.value === activeRegion)?.label ?? activeRegion}</Badge>
              <Badge variant="outline">{currencyCode} · {scaleLabel}</Badge>
              <Badge variant="outline">FY {fy}</Badge>
            </div>
          </div>

          <DetailedPnLTable data={lineItems} activeLOB={activeLOB} fyYear={fyYear} fmt={fmt} currencyLabel={currencyLabel} />
        </div>
      )}
    </div>
  );
}
