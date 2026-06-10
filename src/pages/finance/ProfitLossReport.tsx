import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { TrendingUp, Upload, FileSpreadsheet, Mail, Loader2 } from "lucide-react";
import { ExportDropdown } from "@/components/ExportDropdown";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { financialApi, companiesApi, Company, BusinessSummaryRow, PnLLineItem, emailReportApi, usersApi, AppUser } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { downloadTemplate, parseExcelFile, exportToExcel } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";

// ─── Month utilities ───────────────────────────────────────────
const MONTH_NUMS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
const MONTH_NAMES = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function monthLabel(mon: number, fyYear: number) {
  const yr = mon >= 4 ? fyYear : fyYear + 1;
  return `${MONTH_NAMES[mon - 1]}'${String(yr).slice(2)}`;
}

// ─── Currency & Scale configs ──────────────────────────────────
const DISPLAY_CURRENCIES = ["USD","AED","EUR","GBP","INR","SGD","SAR","QAR","BHD","KWD","OMR"] as const;
type DisplayCurrency = typeof DISPLAY_CURRENCIES[number];
const CURRENCY_SYMBOLS: Record<string, string> = {
  USD: "$", AED: "AED", EUR: "€", GBP: "£", INR: "₹",
  SGD: "S$", SAR: "SAR", QAR: "QAR", BHD: "BHD", KWD: "KWD", OMR: "OMR",
};
const REGION_BASE_CURRENCY: Record<string, DisplayCurrency> = {
  IND: "INR", ME: "AED", USA: "USD", SGP: "SGD", APAC: "USD",
};

interface ExchangeRateResponse {
  result: string;
  base_code: string;
  rates: Record<string, number>;
}

async function fetchExchangeRates(): Promise<ExchangeRateResponse> {
  const res = await fetch("https://open.exchangerate-api.com/v6/latest/USD");
  if (!res.ok) throw new Error("Failed to fetch exchange rates");
  return res.json();
}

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

function makeFmt(conversionRate: number, divisor: number) {
  return (rawAmt: number): string => {
    if (rawAmt === 0) return "–";
    const v = (rawAmt * conversionRate) / divisor;
    return Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };
}

// ─── Business Summary ─────────────────────────────────────────
function BusinessSummary({ summaryData, fyYear, activeRegion, fmt: fmtProp, currencyLabel }: {
  summaryData: BusinessSummaryRow[];
  fyYear: number;
  activeRegion?: string | null;
  fmt?: (n: number) => string;
  currencyLabel?: string;
}) {
  const lobs       = [...new Set(summaryData.map(d => d.lob))].sort();
  const allRegions = [...new Set(summaryData.map(d => d.region))].sort();
  const regions    = activeRegion ? [activeRegion] : allRegions;
  const regionColors: Record<string, string> = { ME: "#1a3a5c", USA: "#8b3a0f", IND: "#2d6a2d", APAC: "#6b46c1", SGP: "#0f766e" };
  const getColor = (r: string) => regionColors[r] ?? "#475569";

  const get = (lob: string, region: string) =>
    summaryData.find(d => d.lob === lob && d.region === region);

  const fmt = fmtProp ?? ((n: number) => n ? `$ ${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : "$ -");

  const totals = regions.map(r => ({
    rev: lobs.reduce((s, l) => s + Number(get(l, r)?.revenue ?? 0), 0),
    gp:  lobs.reduce((s, l) => s + Number(get(l, r)?.gross_profit ?? 0), 0),
    nm:  lobs.reduce((s, l) => s + Number(get(l, r)?.net_margin ?? 0), 0),
  }));
  const overallRev = totals.reduce((s, t) => s + t.rev, 0);
  const overallGp  = totals.reduce((s, t) => s + t.gp, 0);
  const overallNm  = totals.reduce((s, t) => s + t.nm, 0);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="p-4">
          <h2 className="font-semibold text-lg mb-1">Business Summary — FY {fyYear}-{String(fyYear + 1).slice(2)}</h2>
          <p className="text-sm text-muted-foreground">Amounts in {currencyLabel ?? "$ USD"}</p>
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
                  const d = get(lob, r);
                  const rev = Number(d?.revenue ?? 0);
                  const gp  = Number(d?.gross_profit ?? 0);
                  const nm  = Number(d?.net_margin ?? 0);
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

// ─── Detailed P&L Table (named income/expense line items) ────────
function DetailedPnLTable({ data, activeLOB, fyYear, fmt: fmtProp, currencyLabel }: {
  data: PnLLineItem[];
  activeLOB: string;
  fyYear: number;
  fmt?: (n: number) => string;
  currencyLabel?: string;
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
      const income  = incomeCodes.reduce((s, c)  => s + getAmt(incomeRows, c, mon),  0);
      const expense = expenseCodes.reduce((s, c) => s + getAmt(expenseRows, c, mon), 0);
      return { income, expense, gp: income - expense };
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [incomeRows, expenseRows, incomeCodes, expenseCodes, fyYear]
  );

  const totIncome  = monthTotals.reduce((s, m) => s + m.income,  0);
  const totExpense = monthTotals.reduce((s, m) => s + m.expense, 0);
  const totGP      = totIncome - totExpense;

  const fmt = fmtProp ?? ((n: number) => n === 0 ? "$ -" : `$ ${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const pct = (nm: number, inc: number) => inc ? `${Math.round((nm / inc) * 100)}%` : "–";

  if (!totIncome && !totExpense) {
    return (
      <div className="rounded-lg border p-12 text-center text-muted-foreground">
        <TrendingUp className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="font-medium">No data for the selected period</p>
        <p className="text-sm mt-1">Invoices or expenses for this period will appear here automatically.</p>
      </div>
    );
  }

  const HDR = "bg-slate-700 text-white";
  const cols = MONTH_NUMS.length + 2;

  return (
    <>
      {currencyLabel && <p className="text-xs text-muted-foreground mb-1 px-0.5">Amounts in {currencyLabel}</p>}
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
          {/* ── Income section ── */}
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

          {/* ── Expense section ── */}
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

          {/* ── Gross Profit ── */}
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

          {/* ── Net Margin ── */}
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

          {/* ── Net Margin % ── */}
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

// ─── Import columns template ───────────────────────────────────
const PNL_IMPORT_COLUMNS = [
  { key: "Company Code", label: "Company Code" },
  { key: "LOB",          label: "LOB (FSM/Consulting/Services/Products)" },
  { key: "FY Year",      label: "FY Year (e.g. 2025)" },
  { key: "Month",        label: "Month (1-12)" },
  { key: "Revenue",      label: "Revenue" },
  { key: "Cost of Sales", label: "Cost of Sales" },
  { key: "Gross Profit", label: "Gross Profit" },
  { key: "SG&A",         label: "SG&A" },
  { key: "Net Margin",   label: "Net Margin" },
  { key: "Headcount",    label: "Headcount" },
  { key: "Currency",     label: "Currency" },
];

// ─── Main Page ────────────────────────────────────────────────
export default function ProfitLossReport() {
  const navigate = useNavigate();
  const { activeRegionId, activeCompanyId, activeCompanyName: ctxCompanyName, activeDesignation, currentUser, activeRole } = useApp();
  const isFinanceManager   = activeDesignation === 'Finance Manager';
  const isFinanceExecutive = activeDesignation === 'Finance Executive';
  const activeCompanyName  = isFinanceExecutive ? ctxCompanyName : null;
  const hasFullFeatures    = isFinanceManager || isFinanceExecutive;
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const pdfRef  = useRef<HTMLDivElement>(null);

  const [fy, setFy]               = useState("2025-26");
  const [activeLOB, setActiveLOB] = useState("all");
  const [activeRegion, setActiveRegion] = useState(isFinanceManager ? "" : (activeRegionId ?? ""));
  const [currencyCode, setCurrencyCode] = useState<DisplayCurrency>(
    REGION_BASE_CURRENCY[activeRegionId ?? ""] ?? "USD"
  );
  const [scaleLabel,   setScaleLabel]   = useState("Actuals");
  const [activeTab, setActiveTab] = useState<"pnl" | "summary">("pnl");
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting]   = useState(false);
  const [emailOpen,    setEmailOpen]    = useState(false);
  const [sending,      setSending]      = useState(false);
  const [recipientIds, setRecipientIds] = useState<number[]>([]);
  const [emailSubject, setEmailSubject] = useState("");

  useEffect(() => {
    if (!isFinanceManager) setActiveRegion(activeRegionId ?? "");
  }, [activeRegionId, isFinanceManager]);

  useEffect(() => {
    const localCurrency = REGION_BASE_CURRENCY[activeRegion];
    if (localCurrency) setCurrencyCode(localCurrency);
  }, [activeRegion]);

  const fyYear = parseInt(fy.split("-")[0]);

  const regionParam = activeRegion;

  // Finance Executive must have a company selected before any data is fetched
  const feReady = !isFinanceExecutive || !!activeCompanyId;

  const { data: pnlData = [], isLoading: loadingPnl } = useQuery({
    queryKey: ["financial", "pnl_live", fyYear, activeRegion, currentUser?.id, activeCompanyId],
    queryFn: () => financialApi.pnlLive({
      fy_year: fyYear,
      user_id: currentUser?.id ?? 0,
      ...(regionParam ? { region: regionParam } : {}),
      ...(activeCompanyId ? { company_id: activeCompanyId } : {}),
    }),
    staleTime: 60_000,
    enabled: feReady,
  });

  const { data: lineItems = [] } = useQuery({
    queryKey: ["financial", "pnl_lines", fyYear, activeRegion, currentUser?.id, activeCompanyId],
    queryFn: () => financialApi.pnlLines({
      fy_year: fyYear,
      user_id: currentUser?.id ?? 0,
      ...(regionParam ? { region: regionParam } : {}),
      ...(activeCompanyId ? { company_id: activeCompanyId } : {}),
    }),
    staleTime: 60_000,
    enabled: feReady,
  });

  // Companies list — used only by the import handler for company code matching
  const { data: companies = [] } = useQuery({
    queryKey: ["companies", activeRegionId, currentUser?.id],
    queryFn: () => companiesApi.list("", activeRegionId ?? "", currentUser?.id ?? 0),
  });

  const { data: ratesData } = useQuery({
    queryKey: ["exchangeRates"],
    queryFn: fetchExchangeRates,
    staleTime: 60 * 60 * 1000,
    refetchOnMount: true,
    retry: 2,
  });

  const { data: emailUsers = [], isLoading: loadingEmailUsers } = useQuery<AppUser[]>({
    queryKey: ["users", "email", activeRegion],
    queryFn: () => usersApi.list("", activeRegion),
    enabled: emailOpen,
    staleTime: 5 * 60 * 1000,
  });

  const baseCurrency = REGION_BASE_CURRENCY[activeRegion] ?? "USD";
  const conversionRate = ratesData
    ? (ratesData.rates[currencyCode] ?? 1) / (ratesData.rates[baseCurrency] ?? 1)
    : 1;

  // LOBs derived from income line items (pnl_lines) — exact match with Invoice & Billing
  const availableLobs = useMemo(() =>
    [...new Set(lineItems.filter(d => d.type === 'income' && d.lob).map(d => d.lob!))].sort(),
    [lineItems]
  );
  const availableRegions = useMemo(() => {
    if (isFinanceManager) return ["ME", "IND", "USA", "APAC"]; // all regions with filter
    if (activeRegionId) return [activeRegionId];
    return (currentUser?.availableRegions ?? []).map(r => r.id).sort();
  }, [isFinanceManager, activeRegionId, currentUser]);

  // Auto-select first region for admin; Finance Manager starts at '' (all regions)
  useEffect(() => {
    if (!isFinanceManager && !activeRegion && availableRegions.length > 0) {
      setActiveRegion(availableRegions[0]);
    }
  }, [isFinanceManager, availableRegions, activeRegion]);

  // Business summary derived from live data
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

  const scale = SCALES.find(s => s.label === scaleLabel) ?? SCALES[0];
  const fmt   = useMemo(
    () => hasFullFeatures
      ? makeFmt(conversionRate, scale.divisor)
      : (n: number) => n === 0 ? "$ -" : `$ ${Math.abs(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
    [hasFullFeatures, conversionRate, scale]
  );
  const currencyLabel = hasFullFeatures
    ? `${CURRENCY_SYMBOLS[currencyCode] ?? currencyCode} ${currencyCode}${scaleLabel !== "Actuals" ? ` · ${scaleLabel}` : ""}`
    : "$ USD";

  // ── Export Excel ────────────────────────────────────────────
  const handleExportExcel = () => {
    const rows = pnlData.map((d) => ({
      "Company":       d.company_name ?? "",
      "LOB":           d.lob ?? "",
      "Region":        d.region ?? "",
      "Month":         d.month,
      "FY Year":       d.fy_year,
      "Revenue":       d.revenue,
      "Cost of Sales": d.cost_of_sales,
      "Gross Profit":  d.gross_profit,
      "SG&A":          d.sg_and_a,
      "Net Margin":    d.net_margin,
      "Currency":      d.currency ?? "USD",
    }));
    const xlSlug = isFinanceExecutive
      ? `PnL_${(activeCompanyName ?? 'Company').replace(/\s+/g, '_')}_FY${fy}`
      : `PnL_${activeRegion === 'all' ? 'AllRegions' : activeRegion}_FY${fy}`;
    exportToExcel(`${xlSlug}.xlsx`, rows);
  };

  // ── Export PDF ──────────────────────────────────────────────
  const handleExportPDF = async () => {
    const el = pdfRef.current;
    if (!el) return;

    toast({ title: "Generating PDF…", description: "Please wait" });
    try {
      const [{ jsPDF }, { default: html2canvas }] = await Promise.all([
        import('jspdf'),
        import('html2canvas'),
      ]);

      const canvas = await html2canvas(el, {
        scale: 2,
        useCORS: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
        width: el.scrollWidth,
        height: el.scrollHeight,
      });

      const imgData  = canvas.toDataURL('image/png');
      const pdf      = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW    = pdf.internal.pageSize.getWidth();
      const pageH    = pdf.internal.pageSize.getHeight();
      const margin   = 14;

      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(16);
      pdf.setTextColor(26, 58, 92);
      pdf.text('Profit & Loss Report', margin, 16);

      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(8.5);
      pdf.setTextColor(110, 110, 110);
      const sub = isFinanceExecutive
        ? `FY ${fy}  ·  Company: ${activeCompanyName ?? ''}  ·  ${currencyCode} · ${scaleLabel}  ·  LOB: ${activeLOB === 'all' ? 'All' : activeLOB}`
        : isFinanceManager
          ? `FY ${fy}  ·  Region: ${activeRegion === 'all' ? 'All Regions' : activeRegion}  ·  ${currencyCode} · ${scaleLabel}  ·  LOB: ${activeLOB === 'all' ? 'All' : activeLOB}`
          : `FY ${fy}  ·  Region: ${activeRegion === 'all' ? 'All Regions' : activeRegion}  ·  LOB: ${activeLOB === 'all' ? 'All' : activeLOB}`;
      pdf.text(sub, margin, 22);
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
        let yOff = 0;
        while (yOff < imgH) {
          if (yOff > 0) {
            pdf.addPage();
            pdf.setFillColor(26, 58, 92);
            pdf.rect(0, 0, pageW, startY - 2, 'F');
            pdf.setFont('helvetica', 'bold');
            pdf.setFontSize(11);
            pdf.setTextColor(255, 255, 255);
            pdf.text('Profit & Loss Report  ·  continued', margin, 14);
            pdf.setFont('helvetica', 'normal');
            pdf.setFontSize(7.5);
            pdf.text(sub, margin, 21);
            pdf.setTextColor(200, 200, 200);
            pdf.text(
              `Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
              pageW - margin, 21, { align: 'right' }
            );
          }
          const slicePx = (availH / imgH) * canvas.height;
          const offPx   = (yOff  / imgH) * canvas.height;
          const sc = document.createElement('canvas');
          sc.width  = canvas.width;
          sc.height = Math.min(slicePx, canvas.height - offPx);
          const ctx = sc.getContext('2d');
          if (ctx) ctx.drawImage(canvas, 0, offPx, canvas.width, sc.height, 0, 0, canvas.width, sc.height);
          const sh = (sc.height / canvas.height) * imgH;
          pdf.addImage(sc.toDataURL('image/png'), 'PNG', margin, startY, availW, sh);
          yOff += availH;
        }
      }

      const totalPages = pdf.getNumberOfPages();
      for (let p = 1; p <= totalPages; p++) {
        pdf.setPage(p);
        pdf.setFontSize(7);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(160, 160, 160);
        pdf.text(
          `Page ${p} of ${totalPages}  ·  Ducont Digital Platform  ·  Confidential`,
          pageW / 2, pageH - 4, { align: 'center' }
        );
      }

      const pdfSlug = isFinanceExecutive
        ? `PnL_${(activeCompanyName ?? 'Company').replace(/\s+/g, '_')}_FY${fy}`
        : `PnL_${activeRegion === 'all' ? 'AllRegions' : activeRegion}_FY${fy}`;
      pdf.save(`${pdfSlug}.pdf`);
      toast({ title: "PDF exported successfully" });
    } catch {
      toast({ title: "PDF export failed", variant: "destructive" });
    }
  };

  // ── Send Email ──────────────────────────────────────────────
  const handleSendEmail = async () => {
    if (recipientIds.length === 0) {
      toast({ title: "Please select at least one recipient", variant: "destructive" });
      return;
    }
    setSending(true);
    try {
      const { jsPDF } = await import('jspdf');
      const { default: autoTable } = await import('jspdf-autotable');

      const pdf    = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW  = pdf.internal.pageSize.getWidth();
      const pageH  = pdf.internal.pageSize.getHeight();
      const mg     = 10;
      const colW   = pageW - mg * 2;

      const regionLabel = activeRegion || 'All Regions';
      const subLine = `FY ${fy}  ·  Region: ${regionLabel}  ·  ${currencyCode}${scaleLabel !== 'Actuals' ? ' · ' + scaleLabel : ''}`;
      const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

      const drawHeader = (title: string) => {
        pdf.setFillColor(26, 58, 92);
        pdf.rect(0, 0, pageW, 26, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(14);
        pdf.setTextColor(255, 255, 255);
        pdf.text(title, mg, 11);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(9);
        pdf.setTextColor(190, 215, 240);
        pdf.text(subLine, mg, 20);
        pdf.text(`Generated: ${dateStr}`, pageW - mg, 20, { align: 'right' });
      };

      const drawFooter = () => {
        pdf.setFontSize(8);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(150, 150, 150);
        pdf.text(`Ducont Digital Platform  ·  Confidential`, pageW / 2, pageH - 3, { align: 'center' });
      };

      // ── Compute P&L Detail data ──
      const incomeRows  = lineItems.filter(d => d.type === 'income');
      const expenseRows = lineItems.filter(d => d.type === 'expense');
      const incomeCodes  = [...new Set(incomeRows.map(d => d.code))].sort();
      const expenseCodes = [...new Set(expenseRows.map(d => d.code))].sort();

      const getAmt = (rows: typeof lineItems, code: string, mon: number) => {
        const yr = mon >= 4 ? fyYear : fyYear + 1;
        return rows.filter(d => d.code === code && Number(d.yr) === yr && Number(d.mon) === mon)
                   .reduce((s, d) => s + Number(d.amount), 0);
      };

      const monthTotals = MONTH_NUMS.map(mon => {
        const income  = incomeCodes.reduce((s, c)  => s + getAmt(incomeRows, c, mon),  0);
        const expense = expenseCodes.reduce((s, c) => s + getAmt(expenseRows, c, mon), 0);
        return { income, expense, gp: income - expense };
      });
      const totIncome  = monthTotals.reduce((s, m) => s + m.income,  0);
      const totExpense = monthTotals.reduce((s, m) => s + m.expense, 0);
      const totGP      = totIncome - totExpense;
      const pct = (nm: number, inc: number) => inc ? `${Math.round((nm / inc) * 100)}%` : '–';

      const pnlHead = [['Description', ...MONTH_NUMS.map(m => monthLabel(m, fyYear)), 'Total']];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const pnlBody: any[][] = [];

      const sectionHdr = (label: string, fill: [number,number,number], color: [number,number,number]) =>
        [{ content: label, colSpan: 14, styles: { fillColor: fill, textColor: color, fontStyle: 'bold', fontSize: 9 } }];

      const dataRow = (label: string, vals: number[], totalVal: number) =>
        [label, ...vals.map(v => fmt(v)), fmt(totalVal)];

      const summaryRow = (label: string, vals: number[], totalVal: number,
                          fill: [number,number,number], color: [number,number,number],
                          totalFill?: [number,number,number]) => [
        { content: label, styles: { fontStyle: 'bold', fillColor: fill, textColor: color } },
        ...vals.map(v => ({ content: fmt(v), styles: { fontStyle: 'bold', fillColor: fill, textColor: color } })),
        { content: fmt(totalVal), styles: { fontStyle: 'bold', fillColor: totalFill ?? fill, textColor: color } },
      ];

      pnlBody.push(sectionHdr('INCOME', [239, 246, 255], [30, 64, 175]));
      for (const code of incomeCodes) {
        pnlBody.push(dataRow(code, MONTH_NUMS.map(m => getAmt(incomeRows, code, m)),
          MONTH_NUMS.reduce((s, m) => s + getAmt(incomeRows, code, m), 0)));
      }
      pnlBody.push(summaryRow('Total Income', monthTotals.map(m => m.income), totIncome,
        [219, 234, 254], [30, 64, 175], [191, 219, 254]));

      pnlBody.push(sectionHdr('EXPENSES', [255, 241, 242], [185, 28, 28]));
      for (const code of expenseCodes) {
        pnlBody.push(dataRow(code, MONTH_NUMS.map(m => getAmt(expenseRows, code, m)),
          MONTH_NUMS.reduce((s, m) => s + getAmt(expenseRows, code, m), 0)));
      }
      pnlBody.push(summaryRow('Total Expense', monthTotals.map(m => m.expense), totExpense,
        [254, 226, 226], [185, 28, 28], [252, 165, 165]));

      const gpColor = (v: number): [number,number,number] => v < 0 ? [185, 28, 28] : [6, 78, 59];
      pnlBody.push([
        { content: 'Gross Profit', styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: gpColor(totGP) } },
        ...monthTotals.map(m => ({ content: fmt(m.gp), styles: { fontStyle: 'bold', fillColor: [236, 253, 245], textColor: gpColor(m.gp) } })),
        { content: fmt(totGP), styles: { fontStyle: 'bold', fillColor: [209, 250, 229], textColor: gpColor(totGP) } },
      ]);

      const nmColor = (v: number): [number,number,number] => v < 0 ? [220, 38, 38] : [134, 239, 172];
      pnlBody.push([
        { content: 'Net Margin', styles: { fontStyle: 'bold', fillColor: [26, 58, 92], textColor: [255, 255, 255] } },
        ...monthTotals.map(m => ({ content: fmt(m.gp), styles: { fillColor: [26, 58, 92], textColor: nmColor(m.gp) } })),
        { content: fmt(totGP), styles: { fontStyle: 'bold', fillColor: [20, 48, 80], textColor: nmColor(totGP) } },
      ]);
      pnlBody.push([
        { content: 'Net Margin %', styles: { fontStyle: 'italic', fillColor: [26, 58, 92], textColor: [180, 200, 220] } },
        ...monthTotals.map(m => ({ content: pct(m.gp, m.income), styles: { fontStyle: 'italic', fillColor: [26, 58, 92], textColor: nmColor(m.gp) } })),
        { content: pct(totGP, totIncome), styles: { fontStyle: 'bold', fillColor: [20, 48, 80], textColor: nmColor(totGP) } },
      ]);

      const descW   = 58;
      const totColW = 26;
      const monW    = Math.floor((colW - descW - totColW) / 12);

      autoTable(pdf, {
        head: pnlHead,
        body: pnlBody,
        startY: 28,
        margin: { left: mg, right: mg, top: 28 },
        tableWidth: colW,
        styles: { fontSize: 8.5, cellPadding: 1.3, overflow: 'ellipsize', minCellHeight: 0, textColor: [15, 15, 15] },
        headStyles: { fillColor: [26, 58, 92], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', fontSize: 9, cellPadding: 2 },
        alternateRowStyles: { fillColor: [247, 249, 252] },
        columnStyles: {
          0: { cellWidth: descW, halign: 'left', overflow: 'ellipsize', fontStyle: 'normal' },
          ...Object.fromEntries(MONTH_NUMS.map((_, i) => [i + 1, { cellWidth: monW, halign: 'right' }])),
          13: { cellWidth: totColW, halign: 'right', fontStyle: 'bold' },
        },
        willDrawPage: (data) => {
          drawHeader(data.pageNumber === 1 ? 'P&L Detail' : 'P&L Detail  ·  continued');
        },
        didDrawPage: () => { drawFooter(); },
      });

      // ── Compute Business Summary data ──
      pdf.addPage();

      const lobs       = [...new Set(summaryData.map(d => d.lob))].sort();
      const allSumRegions = [...new Set(summaryData.map(d => d.region))].sort();
      const sumRegions = activeRegion ? [activeRegion] : allSumRegions;

      const getSum = (lob: string, region: string) =>
        summaryData.find(d => d.lob === lob && d.region === region);

      const sumHead = [['LOB', ...sumRegions.flatMap(r => [`${r} Revenue`, `${r} Gross Profit`, `${r} Net Margin`])]];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const sumBody: any[][] = [];

      for (const lob of lobs) {
        const row: unknown[] = [lob];
        for (const r of sumRegions) {
          const d = getSum(lob, r);
          const rev = Number(d?.revenue ?? 0);
          const gp  = Number(d?.gross_profit ?? 0);
          const nm  = Number(d?.net_margin ?? 0);
          row.push(fmt(rev));
          row.push({ content: fmt(gp), styles: { textColor: gpColor(gp) } });
          row.push({ content: fmt(nm), styles: { textColor: gpColor(nm) } });
        }
        sumBody.push(row);
      }

      const regionTotals = sumRegions.map(r => ({
        rev: lobs.reduce((s, l) => s + Number(getSum(l, r)?.revenue ?? 0), 0),
        gp:  lobs.reduce((s, l) => s + Number(getSum(l, r)?.gross_profit ?? 0), 0),
        nm:  lobs.reduce((s, l) => s + Number(getSum(l, r)?.net_margin ?? 0), 0),
      }));
      const totalRow: unknown[] = [
        { content: 'Total', styles: { fontStyle: 'bold', fillColor: [31, 41, 55], textColor: [255, 255, 255] } },
      ];
      for (const t of regionTotals) {
        totalRow.push({ content: fmt(t.rev), styles: { fontStyle: 'bold', fillColor: [31, 41, 55], textColor: [255, 255, 255] } });
        totalRow.push({ content: fmt(t.gp), styles: { fontStyle: 'bold', fillColor: [31, 41, 55], textColor: t.gp < 0 ? [252, 165, 165] : [134, 239, 172] } });
        totalRow.push({ content: fmt(t.nm), styles: { fontStyle: 'bold', fillColor: [31, 41, 55], textColor: t.nm < 0 ? [252, 165, 165] : [134, 239, 172] } });
      }
      sumBody.push(totalRow);

      const lobW     = 48;
      const numDataCols = sumRegions.length * 3;
      const dataColW = Math.floor((colW - lobW) / numDataCols);

      autoTable(pdf, {
        head: sumHead,
        body: sumBody,
        startY: 28,
        margin: { left: mg, right: mg, top: 28 },
        tableWidth: colW,
        styles: { fontSize: 10, cellPadding: 2.5, overflow: 'linebreak', textColor: [15, 15, 15] },
        headStyles: { fillColor: [26, 58, 92], textColor: [255, 255, 255], fontStyle: 'bold', halign: 'center', fontSize: 10.5, cellPadding: 3 },
        alternateRowStyles: { fillColor: [247, 249, 252] },
        columnStyles: {
          0: { cellWidth: lobW, halign: 'left', fontStyle: 'bold' },
          ...Object.fromEntries(
            Array.from({ length: numDataCols }, (_, i) => [i + 1, { cellWidth: dataColW, halign: 'right' }])
          ),
        },
        willDrawPage: (data) => {
          drawHeader(data.pageNumber === 1 ? 'Business Summary' : 'Business Summary  ·  continued');
        },
        didDrawPage: () => { drawFooter(); },
      });

      // ── Convert to base64 ──
      const pdfArrayBuffer = pdf.output('arraybuffer');
      const pdfBytes = new Uint8Array(pdfArrayBuffer);
      let binary = '';
      const CHUNK = 8192;
      for (let i = 0; i < pdfBytes.byteLength; i += CHUNK) {
        binary += String.fromCharCode(...pdfBytes.subarray(i, i + CHUNK));
      }
      const pdfBase64 = btoa(binary);

      const recipients = emailUsers.filter(u => recipientIds.includes(u.id)).map(u => u.email).filter(Boolean);
      const pdfSlug = `PnL_${regionLabel.replace(/\s+/g, '_')}_FY${fy}`;

      await emailReportApi.send({
        pdf_base64: pdfBase64,
        recipients,
        subject: emailSubject,
        filename: `${pdfSlug}.pdf`,
        body_html: `<p>Please find attached the P&amp;L Report for FY ${fy} (${regionLabel}) in ${currencyCode}.</p>`,
      });

      toast({ title: `Email sent to ${recipients.length} recipient${recipients.length !== 1 ? 's' : ''}` });
      setEmailOpen(false);
      setRecipientIds([]);
    } catch (err) {
      toast({ title: "Failed to send email", description: String(err), variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  // ── Import ──────────────────────────────────────────────────
  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    try {
      const allRows = await parseExcelFile(file);
      const rows = allRows.filter(r => !String(r["Company Code"] ?? "").startsWith("("));
      let created = 0;
      const errors: string[] = [];
      for (const row of rows) {
        const codeVal = String(row["Company Code"] ?? "").trim();
        const co = (companies as Company[]).find(c => c.code.toLowerCase() === codeVal.toLowerCase());
        if (!co) { errors.push(`Company not found: "${codeVal}"`); continue; }
        try {
          await financialApi.create({
            company_id:    co.id,
            lob:           String(row["LOB"] ?? "").trim(),
            fy_year:       parseInt(String(row["FY Year"] ?? "2025")) || 2025,
            month:         parseInt(String(row["Month"] ?? "1")) || 1,
            revenue:       parseFloat(String(row["Revenue"] ?? "0")) || 0,
            cost_of_sales: parseFloat(String(row["Cost of Sales"] ?? "0")) || 0,
            gross_profit:  parseFloat(String(row["Gross Profit"] ?? "0")) || 0,
            sg_and_a:      parseFloat(String(row["SG&A"] ?? "0")) || 0,
            net_margin:    parseFloat(String(row["Net Margin"] ?? "0")) || 0,
            headcount:     parseInt(String(row["Headcount"] ?? "0")) || 0,
            currency:      String(row["Currency"] ?? "USD").trim(),
          });
          created++;
        } catch { errors.push(`Save failed for "${codeVal}"`); }
      }
      toast({
        title: "Import complete",
        description: errors.length ? `${created} created, ${errors.length} skipped — ${errors[0]}` : `${created} records created`,
        variant: errors.length && !created ? "destructive" : "default",
      });
      setImportOpen(false);
    } catch (err) {
      toast({ title: "Import failed", description: String(err), variant: "destructive" });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  // Guard: Finance Executive must have a company selected
  if (isFinanceExecutive && !activeCompanyId) {
    return (
      <div className="p-6 flex flex-col items-center justify-center min-h-[60vh] gap-4 text-center">
        <TrendingUp className="w-12 h-12 text-muted-foreground opacity-30" />
        <h2 className="text-lg font-semibold">No Company Selected</h2>
        <p className="text-sm text-muted-foreground max-w-sm">
          Please select your region and company before viewing the P&L report.
        </p>
        <Button onClick={() => navigate("/select-context")}>Select Company</Button>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      {/* ── Header ─────────────────────────────────────────────── */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">
            {isFinanceManager ? "Finance Manager P&L Report" : isFinanceExecutive ? "Finance Executive P&L Report" : "Profit & Loss Report"}
          </h1>
          <p className="text-muted-foreground text-sm">
            {isFinanceManager
              ? "Cross-region profit & loss — finance manager view"
              : isFinanceExecutive && activeCompanyName
                ? `${activeCompanyName} — profit & loss report`
                : "Monthly P&L from live invoices and expenses — amounts in USD"}
          </p>
        </div>
        <div className="flex gap-2 items-center flex-wrap">
          {loadingPnl && <span className="text-xs text-muted-foreground">Loading…</span>}

          {/* Region — Finance Manager only */}
          {isFinanceManager && (
            <Select value={activeRegion || "all"} onValueChange={v => setActiveRegion(v === "all" ? "" : v)}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                {REGIONS.map(r => <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>)}
              </SelectContent>
            </Select>
          )}

          {/* Currency — Finance Manager + Finance Executive */}
          {hasFullFeatures && (
            <Select value={currencyCode} onValueChange={v => setCurrencyCode(v as DisplayCurrency)}>
              <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
              <SelectContent>
                {DISPLAY_CURRENCIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
          )}

          {/* Scale — Finance Manager + Finance Executive */}
          {hasFullFeatures && (
            <Select value={scaleLabel} onValueChange={setScaleLabel}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                {SCALES.map(s => <SelectItem key={s.label} value={s.label}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          )}

          <Select value={fy} onValueChange={setFy}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2025-26">FY 2025-26</SelectItem>
              <SelectItem value="2024-25">FY 2024-25</SelectItem>
            </SelectContent>
          </Select>
          {activeRole !== "finance" && (
            <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="w-4 h-4 mr-2" />Import
            </Button>
          )}
          <ExportDropdown
            onExcel={handleExportExcel}
            onPDF={handleExportPDF}
            disabled={pnlData.length === 0}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEmailSubject(`P&L Report — FY ${fy} — ${activeRegion || 'All Regions'}`);
              setRecipientIds([]);
              setEmailOpen(true);
            }}
          >
            <Mail className="w-4 h-4 mr-2" />Send Email
          </Button>
        </div>
      </div>

      {/* ── Import Dialog ───────────────────────────────────────── */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Import Financial Data</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border p-4 space-y-2 bg-muted/30">
              <p className="text-sm font-medium">Step 1 — Download the template</p>
              <Button variant="outline" size="sm" onClick={() => downloadTemplate("pnl_template.xlsx", PNL_IMPORT_COLUMNS)}>
                <FileSpreadsheet className="w-4 h-4 mr-2" />Download Template
              </Button>
            </div>
            <div className="rounded-lg border p-4 space-y-2">
              <p className="text-sm font-medium">Step 2 — Upload filled template</p>
              <p className="text-xs text-muted-foreground">Accepted: .xlsx or .xls</p>
              <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleImportFile} />
              <Button variant="outline" size="sm" disabled={importing} onClick={() => fileRef.current?.click()}>
                <Upload className="w-4 h-4 mr-2" />{importing ? "Importing…" : "Choose File & Import"}
              </Button>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImportOpen(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Email Dialog ─────────────────────────────────────────── */}
      <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader><DialogTitle>Send P&L Report by Email</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1">
              <label className="text-sm font-medium">Subject</label>
              <input
                className="w-full border rounded px-3 py-2 text-sm"
                value={emailSubject}
                onChange={e => setEmailSubject(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <label className="text-sm font-medium">Recipients</label>
              {loadingEmailUsers ? (
                <p className="text-sm text-muted-foreground">Loading users…</p>
              ) : emailUsers.length === 0 ? (
                <p className="text-sm text-muted-foreground">No users found for this region.</p>
              ) : (
                <div className="border rounded max-h-48 overflow-y-auto divide-y">
                  {emailUsers.map(u => (
                    <label key={u.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-muted/30">
                      <input
                        type="checkbox"
                        checked={recipientIds.includes(u.id)}
                        onChange={e => {
                          setRecipientIds(prev =>
                            e.target.checked ? [...prev, u.id] : prev.filter(id => id !== u.id)
                          );
                        }}
                      />
                      <span className="font-medium">{u.full_name}</span>
                      <span className="text-muted-foreground text-xs ml-auto">{u.email}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Sends both P&L Detail and Business Summary as a combined PDF attachment.
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmailOpen(false)}>Cancel</Button>
            <Button onClick={handleSendEmail} disabled={sending || recipientIds.length === 0}>
              {sending
                ? <><Loader2 className="w-4 h-4 mr-2 animate-spin" />Sending…</>
                : <><Mail className="w-4 h-4 mr-2" />Send Email</>
              }
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
          activeRegion={isFinanceManager ? (activeRegion || null) : activeRegionId}
          fmt={fmt}
          currencyLabel={currencyLabel}
        />
      ) : (
        <div ref={pdfRef} className="space-y-4">
          {/* ── LOB + Region filters ──────────────────────────── */}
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
            {!isFinanceManager && availableRegions.length > 1 && (
              <>
                <span className="ml-4 text-sm font-medium text-muted-foreground">Region:</span>
                {availableRegions.map(r => (
                  <button key={r} onClick={() => setActiveRegion(r)}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${
                      activeRegion === r
                        ? "bg-slate-700 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}>
                    {r}
                  </button>
                ))}
              </>
            )}
            <div className="ml-auto flex gap-2">
              {activeLOB !== "all" && <Badge variant="secondary">{activeLOB}</Badge>}
              {isFinanceManager ? (
                <>
                  <Badge variant="outline">{REGIONS.find(r => r.value === (activeRegion || "all"))?.label ?? "All Regions"}</Badge>
                  <Badge variant="outline">{currencyCode} · {scaleLabel}</Badge>
                </>
              ) : isFinanceExecutive ? (
                <>
                  {activeCompanyName && <Badge variant="outline">{activeCompanyName}</Badge>}
                  <Badge variant="outline">{currencyCode} · {scaleLabel}</Badge>
                </>
              ) : (
                <Badge variant="outline">{activeRegion || "All Regions"}</Badge>
              )}
              <Badge variant="outline">FY {fy}</Badge>
            </div>
          </div>

          <DetailedPnLTable data={lineItems} activeLOB={activeLOB} fyYear={fyYear} fmt={fmt} currencyLabel={currencyLabel} />
        </div>
      )}
    </div>
  );
}
