import { useState } from "react";
import { Download, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";

const MONTHS = ["Apr'25", "May'25", "Jun'25", "Jul'25", "Aug'25", "Sep'25", "Oct'25", "Nov'25", "Dec'25", "Jan'26", "Feb'26", "Mar'26"];

type CostRow = {
  label: string;
  level: 1 | 2 | 3;
  company?: string;
  values: number[];
};

const gen = (base: number, v: number) => MONTHS.map(() => Math.round(base + (Math.random() - 0.5) * v));

const COSTING_DATA: CostRow[] = [
  { label: "REVENUE", level: 1, values: [] },
  { label: "Contract Value", level: 2, values: gen(18000, 3000) },
  { label: "Recognized Revenue", level: 2, values: gen(15000, 2000) },
  { label: "DIRECT COSTS", level: 1, values: [] },
  { label: "Offshore Resources", level: 2, values: gen(4000, 1000) },
  { label: "FSM-ME", level: 3, company: "FSM-ME", values: gen(2500, 500) },
  { label: "FSM-IND", level: 3, company: "FSM-IND", values: gen(1500, 400) },
  { label: "Onsite Resources", level: 2, values: gen(3000, 800) },
  { label: "Travel & Expenses", level: 2, values: gen(800, 300) },
  { label: "Software Licenses", level: 2, values: gen(500, 100) },
  { label: "ALLOCATED COSTS", level: 1, values: [] },
  { label: "Management Overhead", level: 2, values: gen(1200, 300) },
  { label: "Tech Resources", level: 2, values: gen(800, 200) },
  { label: "Admin & Legal", level: 2, values: gen(400, 100) },
  { label: "TOTAL COST", level: 1, values: [] },
  { label: "GROSS MARGIN", level: 1, values: [] },
  { label: "Margin %", level: 1, values: [] },
];

const fmt = (n: number) => `$${Math.abs(n).toLocaleString()}`;

const rowStyle = (row: CostRow) => {
  if (row.label === "REVENUE" || row.label === "DIRECT COSTS" || row.label === "ALLOCATED COSTS") return "bg-[#c00000] text-white font-bold";
  if (row.label === "TOTAL COST") return "bg-gray-700 text-white font-bold";
  if (row.label === "GROSS MARGIN") return "bg-green-700 text-white font-bold";
  if (row.label === "Margin %") return "bg-gray-800 text-white font-bold";
  if (row.level === 2 && !row.company) return "bg-blue-50 font-semibold";
  return "";
};

export default function ProjectCostingReport() {
  const [project, setProject] = useState("PRJ-001");
  const [company, setCompany] = useState("all");
  const [region, setRegion] = useState("all");
  const [lob, setLob] = useState("all");

  const revenueRows = COSTING_DATA.filter((r) => r.label === "Recognized Revenue");
  const directCostRows = COSTING_DATA.filter((r) => r.level >= 2 && r.values.length > 0 && !["Contract Value", "Recognized Revenue"].includes(r.label) && COSTING_DATA.findIndex((x) => x.label === r.label) < COSTING_DATA.findIndex((x) => x.label === "ALLOCATED COSTS"));
  const allocCostRows = COSTING_DATA.filter((r) => ["Management Overhead", "Tech Resources", "Admin & Legal"].includes(r.label));

  const revByMonth = MONTHS.map((_, i) => revenueRows.reduce((s, r) => s + (r.values[i] ?? 0), 0));
  const directByMonth = MONTHS.map((_, i) => directCostRows.reduce((s, r) => s + (r.values[i] ?? 0), 0));
  const allocByMonth = MONTHS.map((_, i) => allocCostRows.reduce((s, r) => s + (r.values[i] ?? 0), 0));
  const totalCostByMonth = MONTHS.map((_, i) => directByMonth[i] + allocByMonth[i]);
  const marginByMonth = MONTHS.map((_, i) => revByMonth[i] - totalCostByMonth[i]);
  const marginPct = MONTHS.map((_, i) => revByMonth[i] ? Math.round((marginByMonth[i] / revByMonth[i]) * 100) : 0);

  const grandRev = revByMonth.reduce((s, v) => s + v, 0);
  const grandCost = totalCostByMonth.reduce((s, v) => s + v, 0);
  const grandMargin = grandRev - grandCost;

  const renderCell = (row: CostRow, mi: number, isTotal = false) => {
    const idx = isTotal ? -1 : mi;
    const sum = (arr: number[]) => isTotal ? arr.reduce((s, v) => s + v, 0) : arr[mi] ?? 0;

    if (row.label === "REVENUE" || row.label === "DIRECT COSTS" || row.label === "ALLOCATED COSTS") return "—";
    if (row.label === "GROSS MARGIN") return fmt(isTotal ? grandMargin : marginByMonth[mi]);
    if (row.label === "TOTAL COST") return fmt(isTotal ? grandCost : totalCostByMonth[mi]);
    if (row.label === "Margin %") return <span className={(isTotal ? grandMargin : marginByMonth[mi]) < 0 ? "text-red-300" : "text-green-300"}>{isTotal ? Math.round((grandMargin / grandRev) * 100) : marginPct[mi]}%</span>;
    if (!row.values.length) return "—";
    return fmt(sum(row.values));
  };

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Project Costing Report</h1>
          <p className="text-muted-foreground text-sm">Company, region and LOB wise project cost view — numbers in USD</p>
        </div>
        <Button variant="outline" size="sm"><Download className="w-4 h-4 mr-2" />Export</Button>
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-3 flex-wrap">
            <Filter className="w-4 h-4 text-muted-foreground" />
            <Select value={project} onValueChange={setProject}>
              <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
              <SelectContent>
                {[["PRJ-001", "FSM — Emirates"], ["PRJ-002", "ERP — Accenture"], ["PRJ-003", "License — Infosys"], ["PRJ-004", "Staff Aug — Tech Corp"]].map(([v, l]) => (
                  <SelectItem key={v} value={v}>{l}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={company} onValueChange={setCompany}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Companies</SelectItem>
                {["FSM-ME", "DCT-ME", "FSM-IND", "FSM-US", "FSM-APAC"].map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={region} onValueChange={setRegion}>
              <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Regions</SelectItem>
                {["ME", "IND", "USA", "APAC"].map((r) => <SelectItem key={r} value={r}>{r}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={lob} onValueChange={setLob}>
              <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All LOBs</SelectItem>
                {["FSM", "Product", "Services", "Consulting"].map((l) => <SelectItem key={l} value={l}>{l}</SelectItem>)}
              </SelectContent>
            </Select>
            <div className="ml-auto flex gap-2">
              <Badge className="bg-green-100 text-green-800">Revenue: {fmt(grandRev)}</Badge>
              <Badge className="bg-red-100 text-red-800">Cost: {fmt(grandCost)}</Badge>
              <Badge className={grandMargin >= 0 ? "bg-green-100 text-green-800" : "bg-red-100 text-red-800"}>
                Margin: {fmt(grandMargin)} ({Math.round((grandMargin / grandRev) * 100)}%)
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="rounded-lg border overflow-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="bg-[#c00000] text-white">
              <th className="text-left px-3 py-2 font-semibold sticky left-0 bg-[#c00000] min-w-[200px]">Cost Category</th>
              {MONTHS.map((m) => <th key={m} className="text-right px-2 py-2 font-semibold whitespace-nowrap min-w-[80px]">{m}</th>)}
              <th className="text-right px-2 py-2 font-semibold bg-[#a00000] min-w-[90px]">Total</th>
            </tr>
          </thead>
          <tbody>
            {COSTING_DATA.map((row, ri) => (
              <tr key={ri} className={`border-b ${rowStyle(row)} hover:opacity-90`}>
                <td className={`px-3 py-1.5 sticky left-0 ${rowStyle(row) || "bg-white"}`} style={{ paddingLeft: `${8 + (row.level - 1) * 12}px` }}>
                  <div className="flex items-center gap-2">
                    {row.label}
                    {row.company && <Badge variant="outline" className="text-xs py-0">{row.company}</Badge>}
                  </div>
                </td>
                {MONTHS.map((_, mi) => (
                  <td key={mi} className="text-right px-2 py-1.5 tabular-nums">{renderCell(row, mi)}</td>
                ))}
                <td className={`text-right px-2 py-1.5 tabular-nums font-semibold ${["REVENUE", "DIRECT COSTS", "ALLOCATED COSTS"].includes(row.label) ? "bg-[#a00000]" : ["TOTAL COST", "GROSS MARGIN", "Margin %"].includes(row.label) ? "bg-opacity-80" : "bg-gray-50"}`}>
                  {renderCell(row, 0, true)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
