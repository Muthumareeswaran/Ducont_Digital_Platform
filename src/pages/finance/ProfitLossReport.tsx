import { useState, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Filter, TrendingUp, Upload, FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { financialApi, companiesApi, FinancialRow, BusinessSummaryRow } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";
import { exportToExcel, downloadTemplate, parseExcelFile } from "@/lib/exportUtils";
import { useToast } from "@/hooks/use-toast";

// ─── Types ────────────────────────────────────────────────────

type RowKind = "header" | "subheader" | "detail" | "subtotal" | "gross_profit" | "gross_pct" | "net_margin" | "net_pct";

type PnLRowDef = {
  label: string;
  kind: RowKind;
  costType?: "Direct" | "Allocated" | "";
  indent?: number;
  id: string;
  section?: "revenue" | "cos" | "sga";
};

type LOBConfig = {
  key: string;
  label: string;
  headerColor: string;
  subtotalBg: string;
  grossBg: string;
  netBg: string;
  totalColBg: string;
  regions: string[];
  rows: PnLRowDef[];
};

// ─── Month config ─────────────────────────────────────────────
const MONTHS = ["Apr'25", "May'25", "Jun'25", "Jul'25", "Aug'25", "Sep'25", "Oct'25", "Nov'25", "Dec'25", "Jan'26", "Feb'26", "Mar'26"];
const MONTH_NUMS = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3]; // fiscal order Apr→Mar

// ─── LOB Row Definitions ──────────────────────────────────────

const CONSULTING_ROWS: PnLRowDef[] = [
  { id: "income_hdr",    label: "Income",                            kind: "header" },
  { id: "income",        label: "Income",                            kind: "detail", indent: 1, section: "revenue" },
  { id: "total_income",  label: "TOTAL INCOME",                      kind: "subheader" },
  { id: "cos_hdr",       label: "Cost of Sales",                     kind: "header" },
  { id: "manpower",      label: "Manpower Expenses",                  kind: "detail", indent: 1, section: "cos", costType: "Direct" },
  { id: "proj_exp_hdr",  label: "Project Expenses",                   kind: "detail", indent: 1, section: "cos" },
  { id: "consultancy_direct", label: "Consultancy Charges - Direct",  kind: "detail", costType: "Direct", indent: 2, section: "cos" },
  { id: "consultancy_alloc",  label: "Consultancy Charges - Alloc",   kind: "detail", costType: "Allocated", indent: 2, section: "cos" },
  { id: "total_cos",     label: "Total Cost of Sales",                kind: "subtotal" },
  { id: "gross_profit",  label: "GROSS PROFIT",                      kind: "gross_profit" },
  { id: "gross_pct",     label: "Gross Margin %",                    kind: "gross_pct" },
  { id: "exp_hdr",       label: "Expenses",                          kind: "header" },
  { id: "comm_exp",      label: "Total Communication Expenses",       kind: "detail", indent: 2, section: "sga" },
  { id: "mkt_exp",       label: "Total Marketing Expenses",           kind: "detail", indent: 2, section: "sga" },
  { id: "prof_fees",     label: "Total Professional Fees",            kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "admin_chg",     label: "Total Admin Charges",                kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "rental_exp",    label: "Total Rental Expenses",              kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "travel_exp",    label: "Total Travel Expense",               kind: "detail", indent: 2, section: "sga" },
  { id: "total_sga",     label: "Total SG&A",                        kind: "subtotal" },
  { id: "total_exp",     label: "TOTAL EXPENSES",                    kind: "subheader" },
  { id: "net_margin",    label: "NET MARGIN",                        kind: "net_margin" },
  { id: "net_pct",       label: "NET Profit Margin %",               kind: "net_pct" },
];

const SERVICES_ROWS: PnLRowDef[] = [
  { id: "income_hdr",    label: "Income",                            kind: "header" },
  { id: "asp",           label: "ASP",                               kind: "detail", indent: 1, section: "revenue" },
  { id: "services_rev",  label: "Services",                          kind: "detail", indent: 1, section: "revenue" },
  { id: "total_income",  label: "TOTAL INCOME",                      kind: "subheader" },
  { id: "cos_hdr",       label: "Cost of Sales",                     kind: "header" },
  { id: "manpower",      label: "Total Manpower Expenses",            kind: "detail", costType: "Allocated", indent: 1, section: "cos" },
  { id: "proj_exp",      label: "Project Expenses",                   kind: "detail", costType: "Direct", indent: 1, section: "cos" },
  { id: "total_cos",     label: "Total Cost of Sales",                kind: "subtotal" },
  { id: "gross_profit",  label: "GROSS PROFIT",                      kind: "gross_profit" },
  { id: "gross_pct",     label: "Gross Profit Margin %",             kind: "gross_pct" },
  { id: "exp_hdr",       label: "Expenses",                          kind: "header" },
  { id: "comm_exp",      label: "Total Communication Exp",            kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "fin_chg",       label: "Total Finance Charges",              kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "mkt_exp",       label: "Total Marketing Exp",                kind: "detail", costType: "Direct", indent: 2, section: "sga" },
  { id: "admin_chg",     label: "Total Admin Charges",                kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "travel_exp",    label: "Total Travel Expense",               kind: "detail", indent: 2, section: "sga" },
  { id: "total_sga",     label: "Total SG&A",                        kind: "subtotal" },
  { id: "total_exp",     label: "TOTAL EXPENSES",                    kind: "subheader" },
  { id: "net_margin",    label: "NET MARGIN",                        kind: "net_margin" },
  { id: "net_pct",       label: "Net Profit Margin %",               kind: "net_pct" },
];

const PRODUCTS_ROWS: PnLRowDef[] = [
  { id: "income_hdr",    label: "Income",                            kind: "header" },
  { id: "license",       label: "License",                           kind: "detail", indent: 1, section: "revenue" },
  { id: "service_rev",   label: "Service",                           kind: "detail", indent: 1, section: "revenue" },
  { id: "amc",           label: "AMC",                               kind: "detail", indent: 1, section: "revenue" },
  { id: "total_income",  label: "REVENUE",                           kind: "subheader" },
  { id: "cos_hdr",       label: "Cost of Sales",                     kind: "header" },
  { id: "manpower",      label: "Total Manpower Exp",                 kind: "detail", costType: "Allocated", indent: 1, section: "cos" },
  { id: "proj_exp",      label: "Total Project Expenses",             kind: "detail", costType: "Direct", indent: 1, section: "cos" },
  { id: "third_party",   label: "Third Party Expense",                kind: "detail", indent: 1, section: "cos" },
  { id: "total_cos",     label: "Total Cost of Sales",                kind: "subtotal" },
  { id: "gross_profit",  label: "GROSS PROFIT",                      kind: "gross_profit" },
  { id: "gross_pct",     label: "Gross Profit Margin %",             kind: "gross_pct" },
  { id: "exp_hdr",       label: "Expenses",                          kind: "header" },
  { id: "mkt_exp",       label: "Total Marketing Expenses",           kind: "detail", costType: "Direct", indent: 2, section: "sga" },
  { id: "admin_chg",     label: "Total Admin Charges",                kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "travel_exp",    label: "Total Travel Expense",               kind: "detail", indent: 2, section: "sga" },
  { id: "total_sga",     label: "Total SG&A",                        kind: "subtotal" },
  { id: "net_margin",    label: "NET MARGIN",                        kind: "net_margin" },
  { id: "net_pct",       label: "Net Profit Margin %",               kind: "net_pct" },
];

const FSM_ROWS: PnLRowDef[] = [
  { id: "income_hdr",    label: "Income",                            kind: "header" },
  { id: "license",       label: "License",                           kind: "detail", indent: 1, section: "revenue" },
  { id: "service_rev",   label: "Service",                           kind: "detail", indent: 1, section: "revenue" },
  { id: "amc",           label: "AMC",                               kind: "detail", indent: 1, section: "revenue" },
  { id: "total_income",  label: "TOTAL INCOME",                      kind: "subheader" },
  { id: "cos_hdr",       label: "Cost of Sales",                     kind: "header" },
  { id: "manpower",      label: "Total Manpower Exp",                 kind: "detail", costType: "Allocated", indent: 1, section: "cos" },
  { id: "proj_exp",      label: "Total Project Expenses",             kind: "detail", costType: "Direct", indent: 1, section: "cos" },
  { id: "third_party",   label: "Third Party Expense",                kind: "detail", indent: 1, section: "cos" },
  { id: "total_cos",     label: "Total Cost of Sales",                kind: "subtotal" },
  { id: "gross_profit",  label: "GROSS PROFIT",                      kind: "gross_profit" },
  { id: "gross_pct",     label: "Gross Profit Margin %",             kind: "gross_pct" },
  { id: "exp_hdr",       label: "Expenses",                          kind: "header" },
  { id: "comm_exp",      label: "Total Communication Exp",            kind: "detail", indent: 2, section: "sga" },
  { id: "mkt_exp",       label: "Total Marketing Expenses",           kind: "detail", costType: "Direct", indent: 2, section: "sga" },
  { id: "admin_chg",     label: "Total Admin Charges",                kind: "detail", costType: "Allocated", indent: 2, section: "sga" },
  { id: "travel_exp",    label: "Total Travel Expense",               kind: "detail", indent: 2, section: "sga" },
  { id: "total_sga",     label: "Total SG&A",                        kind: "subtotal" },
  { id: "total_exp",     label: "TOTAL EXPENSES",                    kind: "subheader" },
  { id: "net_margin",    label: "NET MARGIN",                        kind: "net_margin" },
  { id: "net_pct",       label: "NET Profit Margin %",               kind: "net_pct" },
];

const LOB_CONFIGS: LOBConfig[] = [
  { key: "Consulting", label: "Consulting", headerColor: "#1a3a5c", subtotalBg: "#d0e4f7", grossBg: "#b8d4f0", netBg: "#1a3a5c", totalColBg: "#143050", regions: ["ME", "USA", "IND"], rows: CONSULTING_ROWS },
  { key: "Services",   label: "Services",   headerColor: "#2d6a2d", subtotalBg: "#d4edda", grossBg: "#b8dfc0", netBg: "#2d6a2d", totalColBg: "#245524", regions: ["ME", "USA"],        rows: SERVICES_ROWS },
  { key: "Products",   label: "Products",   headerColor: "#8b3a0f", subtotalBg: "#fde8d8", grossBg: "#f9cdb0", netBg: "#8b3a0f", totalColBg: "#722e0a", regions: ["ME", "IND"],        rows: PRODUCTS_ROWS },
  { key: "FSM",        label: "FSM",        headerColor: "#c00000", subtotalBg: "#dce9f7", grossBg: "#b8d4f0", netBg: "#1f1f1f", totalColBg: "#a00000", regions: ["ME", "USA", "IND", "APAC"], rows: FSM_ROWS },
];

// ─── Distribute a monthly total array evenly across detail row IDs ─────────
function distribute(totalByMonth: number[], rowIds: string[]): Record<string, number[]> {
  if (rowIds.length === 0) return {};
  const result: Record<string, number[]> = {};
  // Fixed distribution ratios (index-based, stable)
  const ratios = rowIds.map((_, i) => 1 / (i + 1));
  const ratioSum = ratios.reduce((s, r) => s + r, 0);
  const normalised = ratios.map((r) => r / ratioSum);
  rowIds.forEach((id, i) => {
    result[id] = totalByMonth.map((total) => Math.round(total * normalised[i]));
  });
  return result;
}

// ─── P&L Table ────────────────────────────────────────────────

function PnLTable({ lob, region, fyYear, apiData }: {
  lob: LOBConfig;
  region: string;
  fyYear: number;
  apiData: FinancialRow[];
}) {
  const { headerColor, subtotalBg, grossBg, netBg, totalColBg } = lob;
  const regionLabel = { ME: "Total ME", USA: "Total US", IND: "Total IND", APAC: "Total APAC" }[region] ?? "Total";

  // ── Aggregate real API data by month ──
  const realData = useMemo(() => {
    const filtered = apiData.filter((d) =>
      d.lob === lob.key &&
      (region === "ALL" || d.region === region)
    );

    const sum = (field: keyof FinancialRow) =>
      MONTH_NUMS.map((mon) => {
        const y = mon >= 4 ? fyYear : fyYear + 1;
        return filtered
          .filter((d) => Number(d.fy_year) === y && Number(d.month) === mon)
          .reduce((s, d) => s + Number(d[field] || 0), 0);
      });

    return {
      rev: sum("revenue"),
      cos: sum("cost_of_sales"),
      gp:  sum("gross_profit"),
      sga: sum("sg_and_a"),
      nm:  sum("net_margin"),
      hasData: filtered.length > 0,
    };
  }, [apiData, lob, region, fyYear]);

  // ── Build row detail data from real totals ──
  const rowData = useMemo(() => {
    const revRows = lob.rows.filter((r) => r.kind === "detail" && r.section === "revenue").map((r) => r.id);
    const cosRows = lob.rows.filter((r) => r.kind === "detail" && r.section === "cos").map((r) => r.id);
    const sgaRows = lob.rows.filter((r) => r.kind === "detail" && r.section === "sga").map((r) => r.id);

    return {
      ...distribute(realData.rev, revRows),
      ...distribute(realData.cos, cosRows),
      ...distribute(realData.sga, sgaRows),
    };
  }, [realData, lob]);

  const fmt = (n: number) => n === 0 ? "$ -" : `$ ${Math.abs(n).toLocaleString()}`;
  const fmtPct = (n: number, total: number) => {
    if (!total) return "-";
    const pct = Math.round((n / total) * 100);
    return `${pct}%`;
  };

  const getVal = (row: PnLRowDef, mi: number): React.ReactNode => {
    const isTotal = mi === -1;
    const pick = (arr: number[]) => isTotal ? arr.reduce((s, v) => s + v, 0) : arr[mi] ?? 0;

    switch (row.kind) {
      case "header":     return "";
      case "subheader":  return fmt(pick(realData.rev));
      case "subtotal":
        if (row.id === "total_cos") return fmt(pick(realData.cos));
        if (row.id === "total_sga") return fmt(pick(realData.sga));
        return fmt(pick(realData.rev));
      case "gross_profit": return fmt(pick(realData.gp));
      case "gross_pct":    return fmtPct(pick(realData.gp), pick(realData.rev));
      case "net_margin":   return fmt(pick(realData.nm));
      case "net_pct": {
        const n = pick(realData.nm);
        const r = pick(realData.rev);
        const pct = r ? Math.round((n / r) * 100) : 0;
        return <span className={pct < 0 ? "text-red-300 font-bold" : "text-green-300 font-bold"}>{pct}%</span>;
      }
      case "detail": {
        const vals = rowData[row.id];
        if (!vals) return "$ -";
        return fmt(isTotal ? vals.reduce((s, v) => s + v, 0) : vals[mi] ?? 0);
      }
      default: return "";
    }
  };

  const getRowStyle = (row: PnLRowDef): React.CSSProperties => {
    switch (row.kind) {
      case "header":      return { backgroundColor: "#f0f4f8", fontWeight: 600 };
      case "subheader":   return { backgroundColor: headerColor, color: "white", fontWeight: 700 };
      case "subtotal":    return { backgroundColor: subtotalBg, fontWeight: 600 };
      case "gross_profit": return { backgroundColor: grossBg, fontWeight: 700 };
      case "gross_pct":   return { backgroundColor: grossBg, fontWeight: 600, fontStyle: "italic" };
      case "net_margin":  return { backgroundColor: netBg, color: "white", fontWeight: 700 };
      case "net_pct":     return { backgroundColor: netBg, color: "white", fontWeight: 600, fontStyle: "italic" };
      default:            return {};
    }
  };

  const getTotalColStyle = (row: PnLRowDef): React.CSSProperties => {
    const base = getRowStyle(row);
    if (["subheader", "net_margin", "net_pct"].includes(row.kind)) return { ...base, backgroundColor: totalColBg };
    if (["subtotal", "gross_profit", "gross_pct"].includes(row.kind)) return { ...base, filter: "brightness(0.92)" };
    return { ...base, backgroundColor: "#f5f5f5" };
  };

  if (!realData.hasData) {
    return (
      <div className="rounded-lg border p-12 text-center text-muted-foreground">
        <TrendingUp className="w-10 h-10 mx-auto mb-3 opacity-30" />
        <p className="font-medium">No data for {lob.label} — {region}</p>
        <p className="text-sm mt-1">Upload a Revenue Register or Financial Data file from the Data Upload page to populate this report.</p>
      </div>
    );
  }

  return (
    <div className="overflow-auto rounded-lg border">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr style={{ backgroundColor: headerColor, color: "white" }}>
            <th className="text-left px-3 py-2 font-semibold min-w-[110px] sticky left-0" style={{ backgroundColor: headerColor }}>Type of Cost</th>
            <th className="text-left px-3 py-2 font-semibold min-w-[220px] sticky left-[110px]" style={{ backgroundColor: headerColor }}>P&L</th>
            {MONTHS.map((m) => (
              <th key={m} className="text-right px-2 py-2 font-semibold whitespace-nowrap min-w-[82px]">{m}</th>
            ))}
            <th className="text-right px-2 py-2 font-semibold min-w-[90px]" style={{ backgroundColor: totalColBg }}>{regionLabel}</th>
          </tr>
        </thead>
        <tbody>
          {lob.rows.map((row, ri) => (
            <tr key={ri} className="border-b hover:opacity-90">
              <td className="px-3 py-1.5 text-xs font-medium sticky left-0 whitespace-nowrap"
                  style={{ ...getRowStyle(row), minWidth: 110 }}>
                {row.costType ?? ""}
              </td>
              <td className="px-3 py-1.5 sticky left-[110px] whitespace-nowrap"
                  style={{ ...getRowStyle(row), paddingLeft: `${12 + (row.indent ?? 0) * 12}px`, minWidth: 220 }}>
                {row.label}
              </td>
              {MONTHS.map((_, mi) => (
                <td key={mi} className="text-right px-2 py-1.5 tabular-nums" style={getRowStyle(row)}>
                  {getVal(row, mi)}
                </td>
              ))}
              <td className="text-right px-2 py-1.5 tabular-nums font-semibold" style={getTotalColStyle(row)}>
                {getVal(row, -1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── Business Summary ─────────────────────────────────────────

function BusinessSummary({ summaryData, fyYear }: { summaryData: BusinessSummaryRow[]; fyYear: number }) {
  const lobs   = ["FSM", "Consulting", "Services", "Products"];
  const regions = ["ME", "USA", "IND", "APAC"];
  const regionColors: Record<string, string> = { ME: "#1a3a5c", USA: "#8b3a0f", IND: "#2d6a2d", APAC: "#6b46c1" };

  const get = (lob: string, region: string) =>
    summaryData.find((d) => d.lob === lob && d.region === region);

  const fmt = (n: number) => n ? `$ ${Math.round(n).toLocaleString()}` : "$ -";

  const totals = regions.map((r) => ({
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
          <p className="text-sm text-muted-foreground">Amounts in USD</p>
        </CardContent>
      </Card>

      <div className="rounded-lg border overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr>
              <th className="border px-4 py-2 bg-white min-w-[120px]">LOB</th>
              {regions.map((r) => (
                <th key={r} colSpan={3} className="border px-4 py-2 text-white font-bold text-center"
                    style={{ backgroundColor: regionColors[r] }}>{r}</th>
              ))}
            </tr>
            <tr>
              <th className="border px-4 py-2 bg-gray-100"></th>
              {regions.map((r) =>
                ["Revenue", "Gross Profit", "Net Margin"].map((col) => (
                  <th key={`${r}-${col}`} className="border px-3 py-1.5 text-white text-center text-xs font-semibold min-w-[90px]"
                      style={{ backgroundColor: regionColors[r], opacity: 0.85 }}>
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
                {regions.map((r) => {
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
                  <td key={`tot-${i}-r`} className="border border-gray-600 px-3 py-1.5 text-right tabular-nums">{fmt(t.rev)}</td>
                  <td key={`tot-${i}-g`} className={`border border-gray-600 px-3 py-1.5 text-right tabular-nums ${t.gp < 0 ? "text-red-300" : "text-green-300"}`}>{fmt(t.gp)}</td>
                  <td key={`tot-${i}-n`} className={`border border-gray-600 px-3 py-1.5 text-right tabular-nums ${t.nm < 0 ? "text-red-300" : "text-green-300"}`}>{fmt(t.nm)}</td>
                </>
              ))}
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total Revenue",  value: overallRev, color: "text-blue-700" },
          { label: "Total Gross Profit", value: overallGp, color: overallGp >= 0 ? "text-green-700" : "text-red-600" },
          { label: "Total Net Margin",   value: overallNm, color: overallNm >= 0 ? "text-green-700" : "text-red-700" },
        ].map((item) => (
          <Card key={item.label}>
            <CardContent className="p-4">
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className={`text-2xl font-bold mt-1 ${item.color}`}>$ {Math.round(item.value).toLocaleString()}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}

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
  const { activeRegionId, activeCompanyId } = useApp();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);

  const [fy, setFy]           = useState("2025-26");
  const [activeLOB, setActiveLOB]   = useState("FSM");
  const [activeRegion, setActiveRegion] = useState(activeRegionId ?? "ME");
  const [importOpen, setImportOpen] = useState(false);
  const [importing, setImporting]   = useState(false);

  const fyYear = parseInt(fy.split("-")[0]);

  const companyId = activeCompanyId ?? 0;

  const { data: pnlData = [], isLoading: loadingPnl } = useQuery({
    queryKey: ["financial", "pnl", fyYear, activeRegionId, companyId],
    queryFn: () => financialApi.pnl({ fy_year: fyYear, region: activeRegion, company_id: companyId }),
    staleTime: 60_000,
  });

  const { data: summaryData = [] } = useQuery({
    queryKey: ["financial", "summary", fyYear, activeRegionId, companyId],
    queryFn: () => financialApi.summary(fyYear, activeRegion !== "ALL" ? activeRegion : undefined),
    staleTime: 60_000,
  });

  const { data: companies = [] } = useQuery({ queryKey: ["companies", activeRegionId], queryFn: () => companiesApi.list('', activeRegionId ?? '') });

  // ── Export ─────────────────────────────────────────────────────
  const handleExport = () => {
    if (activeLOB === "overall") {
      // Overall Summary tab → export the full business summary matrix
      if (!summaryData.length) {
        toast({ title: "No data to export", variant: "destructive" }); return;
      }
      const rows = summaryData.map(r => ({
        "LOB":          r.lob,
        "Region":       r.region,
        "Revenue":      r.revenue,
        "Gross Profit": r.gross_profit,
        "Net Margin":   r.net_margin,
      }));
      exportToExcel(`pnl_overall_${fy}.xlsx`, rows);
    } else {
      // LOB tab → export the monthly detail rows for the active LOB + region
      const filtered = pnlData.filter(d =>
        d.lob === activeLOB && (activeRegion === "ALL" || d.region === activeRegion)
      );
      if (!filtered.length) {
        toast({ title: "No data to export for the selected view", variant: "destructive" }); return;
      }
      const rows = filtered.map(r => ({
        "LOB":           r.lob,
        "Region":        r.region,
        "FY Year":       r.fy_year,
        "Month":         r.month,
        "Revenue":       r.revenue,
        "Cost of Sales": r.cost_of_sales,
        "Gross Profit":  r.gross_profit,
        "SG&A":          r.sg_and_a,
        "Net Margin":    r.net_margin,
        "Headcount":     r.headcount,
        "Currency":      r.currency,
      }));
      exportToExcel(`pnl_${activeLOB}_${activeRegion}_${fy}.xlsx`, rows);
    }
  };

  // ── Import ────────────────────────────────────────────────────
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
        const co = companies.find(c => c.code.toLowerCase() === codeVal.toLowerCase());
        if (!co) { errors.push(`Company code not found: "${codeVal}"`); continue; }
        try {
          await financialApi.create({
            company_id:    co.id,
            lob:           String(row["LOB"] ?? "").trim(),
            fy_year:       parseInt(String(row["FY Year"] ?? "2025").trim()) || 2025,
            month:         parseInt(String(row["Month"] ?? "1").trim()) || 1,
            revenue:       parseFloat(String(row["Revenue"] ?? "0").trim()) || 0,
            cost_of_sales: parseFloat(String(row["Cost of Sales"] ?? "0").trim()) || 0,
            gross_profit:  parseFloat(String(row["Gross Profit"] ?? "0").trim()) || 0,
            sg_and_a:      parseFloat(String(row["SG&A"] ?? "0").trim()) || 0,
            net_margin:    parseFloat(String(row["Net Margin"] ?? "0").trim()) || 0,
            headcount:     parseInt(String(row["Headcount"] ?? "0").trim()) || 0,
            currency:      String(row["Currency"] ?? "USD").trim(),
          });
          created++;
        } catch {
          errors.push(`Save failed for company code "${codeVal}"`);
        }
      }

      const desc = errors.length
        ? `${created} created, ${errors.length} skipped — ${errors[0]}`
        : `${created} records created`;
      toast({ title: "Import complete", description: desc, variant: errors.length && !created ? "destructive" : "default" });
      if (errors.length) console.warn("P&L import errors:", errors);
      setImportOpen(false);
    } catch (err) {
      toast({ title: "Import failed", description: String(err), variant: "destructive" });
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Profit & Loss Report</h1>
          <p className="text-muted-foreground text-sm">Monthly P&L by LOB and region — amounts in USD</p>
        </div>
        <div className="flex gap-2 items-center">
          {loadingPnl && <span className="text-xs text-muted-foreground">Loading…</span>}
          <Select value={fy} onValueChange={setFy}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="2025-26">FY 2025-26</SelectItem>
              <SelectItem value="2024-25">FY 2024-25</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="w-4 h-4 mr-2" />Import
          </Button>
          <Button variant="outline" size="sm" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />Export
          </Button>
        </div>
      </div>

      {/* ── Import Dialog ──────────────────────────────────────── */}
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Import Financial Data</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border p-4 space-y-2 bg-muted/30">
              <p className="text-sm font-medium">Step 1 — Download the template</p>
              <p className="text-xs text-muted-foreground">
                Use the exact Company Code from the Company Master. Month is a number 1–12.
              </p>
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

      <Tabs value={activeLOB} onValueChange={(v) => { setActiveLOB(v); setActiveRegion(LOB_CONFIGS.find((l) => l.key === v)?.regions[0] ?? "ME"); }}>
        <TabsList>
          {LOB_CONFIGS.map((l) => (
            <TabsTrigger key={l.key} value={l.key}>
              <span className="w-2 h-2 rounded-full mr-2 inline-block" style={{ backgroundColor: l.headerColor }} />
              {l.label}
            </TabsTrigger>
          ))}
          <TabsTrigger value="overall">Overall Summary</TabsTrigger>
        </TabsList>

        {LOB_CONFIGS.map((l) => (
          <TabsContent key={l.key} value={l.key} className="space-y-4">
            <div className="flex items-center gap-3">
              <Filter className="w-4 h-4 text-muted-foreground" />
              <span className="text-sm font-medium">Region:</span>
              <div className="flex gap-1">
                {l.regions.map((r) => (
                  <button key={r} onClick={() => setActiveRegion(r)}
                    className={`px-3 py-1 rounded text-sm font-medium transition-colors ${activeRegion === r ? "text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}
                    style={activeRegion === r ? { backgroundColor: l.headerColor } : {}}>
                    {r}
                  </button>
                ))}
                <button onClick={() => setActiveRegion("ALL")}
                  className={`px-3 py-1 rounded text-sm font-medium transition-colors ${activeRegion === "ALL" ? "text-white bg-gray-800" : "bg-gray-100 text-gray-600 hover:bg-gray-200"}`}>
                  All
                </button>
              </div>
              <div className="ml-auto flex items-center gap-2">
                <Badge style={{ backgroundColor: l.headerColor, color: "white" }}>{l.label}</Badge>
                <Badge variant="outline">{activeRegion === "ALL" ? "All Regions" : activeRegion}</Badge>
                <Badge variant="outline">FY {fy}</Badge>
              </div>
            </div>

            <PnLTable lob={l} region={activeRegion} fyYear={fyYear} apiData={pnlData} />
          </TabsContent>
        ))}

        <TabsContent value="overall">
          <BusinessSummary summaryData={summaryData} fyYear={fyYear} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
