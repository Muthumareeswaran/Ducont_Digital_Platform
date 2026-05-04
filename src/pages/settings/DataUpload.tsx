import { useState, useRef, useCallback } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { toast } from "sonner";
import {
  Upload, FileSpreadsheet, CheckCircle, XCircle, AlertCircle, Download, X, Eye,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { uploadApi } from "@/lib/api";
import { useApp } from "@/contexts/AppContext";

type UploadModule =
  | "financial-data"
  | "revenue-register"
  | "cost-register"
  | "manpower-costs"
  | "invoice-data"
  | "employee"
  | "customer"
  | "revenue-expense"
  | "sales-contracts"
  | "resource-allocation";

// Month columns for horizontal-format templates (FY 2025-26)
const FY_MONTHS = ["Apr-25", "May-25", "Jun-25", "Jul-25", "Aug-25", "Sep-25", "Oct-25", "Nov-25", "Dec-25", "Jan-26", "Feb-26", "Mar-26"];

const UPLOAD_MODULES: {
  value: UploadModule;
  label: string;
  description: string;
  group: string;
  templateCols: string[];
  sampleRow: Record<string, string>;
}[] = [
  // ── Financial (horizontal monthly format — matches actual source files) ──
  {
    value: "revenue-register",
    label: "Revenue Register",
    description: "Sales register: client-wise monthly revenue — columns Apr-25 … Mar-26 (from ZOHO / Sales Register Excel)",
    group: "Financial",
    templateCols: ["Company", "LOB", "Category", "Description", ...FY_MONTHS, "Currency"],
    sampleRow: { Company: "FSM-ME", LOB: "FSM", Category: "Onsite", Description: "Emirates Airlines", "Apr-25": "85000", "May-25": "85000", "Jun-25": "85000", "Jul-25": "0", "Aug-25": "0", "Sep-25": "0", "Oct-25": "0", "Nov-25": "0", "Dec-25": "0", "Jan-26": "0", "Feb-26": "0", "Mar-26": "0", Currency: "USD" },
  },
  {
    value: "cost-register",
    label: "Cost Report",
    description: "Expense / cost report with monthly columns — Category = 'Cost of Sales' or 'SG&A'",
    group: "Financial",
    templateCols: ["Company", "LOB", "Category", "Description", ...FY_MONTHS, "Currency"],
    sampleRow: { Company: "FSM-ME", LOB: "FSM", Category: "SG&A", Description: "Marketing - PPC Campaign", "Apr-25": "5000", "May-25": "4500", "Jun-25": "4800", "Jul-25": "0", "Aug-25": "0", "Sep-25": "0", "Oct-25": "0", "Nov-25": "0", "Dec-25": "0", "Jan-26": "0", "Feb-26": "0", "Mar-26": "0", Currency: "USD" },
  },
  {
    value: "manpower-costs",
    label: "Manpower Costs",
    description: "Consolidated manpower cost sheet — Employee ID, Name, Dept, monthly cost columns, Currency",
    group: "Financial",
    templateCols: ["Company", "LOB", "EmployeeID", "Name", "Dept", ...FY_MONTHS, "Currency", "ExpenseType"],
    sampleRow: { Company: "FSM-ME", LOB: "FSM", EmployeeID: "EMP-001", Name: "Ravi Kumar", Dept: "Technology", "Apr-25": "8000", "May-25": "8000", "Jun-25": "8000", "Jul-25": "8000", "Aug-25": "8000", "Sep-25": "8000", "Oct-25": "8000", "Nov-25": "8000", "Dec-25": "8000", "Jan-26": "8000", "Feb-26": "8000", "Mar-26": "8000", Currency: "AED", ExpenseType: "Salary" },
  },
  {
    value: "financial-data",
    label: "Financial Data (P&L Aggregated)",
    description: "Aggregated P&L summary — one row per company / LOB / period (use Revenue Register for line-item detail)",
    group: "Financial",
    templateCols: ["Company", "LOB", "Period", "Revenue", "CostOfSales", "GrossProfit", "SGA", "NetMargin", "Headcount", "Currency"],
    sampleRow: { Company: "FSM-ME", LOB: "FSM", Period: "Apr 2025", Revenue: "150000", CostOfSales: "80000", GrossProfit: "70000", SGA: "20000", NetMargin: "50000", Headcount: "25", Currency: "AED" },
  },
  // ── Invoices ──────────────────────────────────────────────────
  {
    value: "invoice-data",
    label: "Invoice Details",
    description: "Invoice data from ERP / ZOHO — one row per invoice (Qatar, Elixir, India billing exports)",
    group: "Invoices",
    templateCols: ["InvoiceNo", "Customer", "InvoiceDate", "Currency", "InvoiceValue", "TaxAmount", "Description", "Company", "LOB", "Status"],
    sampleRow: { InvoiceNo: "DIS/25-26/EI/007", Customer: "Doha Bank", InvoiceDate: "2025-05-23", Currency: "USD", InvoiceValue: "5000", TaxAmount: "0", Description: "SMS System Service licenses - AMC", Company: "DCT-CON-IND", LOB: "FSM", Status: "sent" },
  },
  // ── Master Data ───────────────────────────────────────────────
  {
    value: "employee",
    label: "Employee Master",
    description: "Employee records — EmpCode, Name, Company, Department, Designation, CTC, Currency, JoinDate",
    group: "Masters",
    templateCols: ["EmpCode", "Name", "Company", "Department", "Designation", "CostPerMonth", "Currency", "JoinDate"],
    sampleRow: { EmpCode: "EMP-011", Name: "Jane Smith", Company: "FSM-ME", Department: "Technology", Designation: "Developer", CostPerMonth: "8000", Currency: "AED", JoinDate: "2025-04-01" },
  },
  {
    value: "customer",
    label: "Customer Master",
    description: "Customer / client records with region — Code, Name, Industry, Country, Region",
    group: "Masters",
    templateCols: ["Code", "Name", "Industry", "Country", "Region"],
    sampleRow: { Code: "CUST-011", Name: "New Customer Ltd", Industry: "Technology", Country: "UAE", Region: "ME" },
  },
  {
    value: "revenue-expense",
    label: "Revenue & Expense Codes",
    description: "P&L code hierarchy — Code, Description, Type (revenue/expense), Category, CostType",
    group: "Masters",
    templateCols: ["Code", "Description", "Type", "Category", "CostType"],
    sampleRow: { Code: "REV-NEW", Description: "New Revenue Stream", Type: "revenue", Category: "Revenue", CostType: "N/A" },
  },
  {
    value: "sales-contracts",
    label: "Sales Contracts",
    description: "AMC / license agreements — ContractNo, Company, Customer, Description, LOB, Value, Dates, Status",
    group: "Masters",
    templateCols: ["ContractNo", "Company", "Customer", "Description", "LOB", "ContractValue", "Currency", "StartDate", "EndDate", "Status"],
    sampleRow: { ContractNo: "CON-2025-011", Company: "FSM-ME", Customer: "CUST-001", Description: "FSM AMC Contract", LOB: "FSM", ContractValue: "50000", Currency: "USD", StartDate: "2025-04-01", EndDate: "2026-03-31", Status: "active" },
  },
  {
    value: "resource-allocation",
    label: "Resource Allocation",
    description: "Project resource allocations — EmployeeCode, ProjectCode, Role, AllocationPct, Dates",
    group: "Projects",
    templateCols: ["EmployeeCode", "ProjectCode", "Role", "AllocationPct", "StartDate", "EndDate", "Billable"],
    sampleRow: { EmployeeCode: "EMP-001", ProjectCode: "PRJ-001", Role: "Tech Lead", AllocationPct: "100", StartDate: "2025-04-01", EndDate: "2025-09-30", Billable: "1" },
  },
];

const COMPANIES = [
  "FSM-ME", "FSM-IND", "FSM-US", "FSM-APAC",
  "DCT-CON-ME", "DCT-CON-US", "DCT-CON-IND",
  "DCT-SVC-ME", "DCT-SVC-US",
  "DCT-PRD-ME", "DCT-PRD-IND",
];

const MODULE_GROUPS = ["Financial", "Invoices", "Masters", "Projects"];

const PERIODS = [
  "Apr 2025", "May 2025", "Jun 2025", "Jul 2025", "Aug 2025", "Sep 2025",
  "Oct 2025", "Nov 2025", "Dec 2025", "Jan 2026", "Feb 2026", "Mar 2026",
  "Full FY 2025-26",
];

function statusBadge(s: string) {
  const map: Record<string, string> = {
    Success: "bg-green-100 text-green-800",
    Failed:  "bg-red-100 text-red-800",
    Partial: "bg-yellow-100 text-yellow-800",
  };
  return map[s] ?? "bg-gray-100 text-gray-800";
}

function statusIcon(s: string) {
  if (s === "Success") return <CheckCircle className="w-4 h-4 text-green-600" />;
  if (s === "Failed")  return <XCircle className="w-4 h-4 text-red-600" />;
  return <AlertCircle className="w-4 h-4 text-yellow-600" />;
}

export default function DataUpload() {
  const { currentUser } = useApp();
  const qc = useQueryClient();

  const [selectedModule, setSelectedModule] = useState<UploadModule>("financial-data");
  const [selectedCompany, setSelectedCompany] = useState("");
  const [selectedPeriod, setSelectedPeriod] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const [parsedRows, setParsedRows] = useState<Record<string, string>[] | null>(null);
  const [fileName, setFileName] = useState("");
  const [parseError, setParseError] = useState("");
  const [uploadResult, setUploadResult] = useState<{ inserted: number; total: number; errors: string[]; status: string } | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const moduleConfig = UPLOAD_MODULES.find((m) => m.value === selectedModule)!;

  // Fetch upload history
  const { data: uploadLogs = [] } = useQuery({
    queryKey: ["upload-logs"],
    queryFn: () => uploadApi.logs(),
    refetchOnWindowFocus: false,
  });

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: uploadApi.upload,
    onSuccess: (result) => {
      setUploadResult(result);
      qc.invalidateQueries({ queryKey: ["upload-logs"] });
      // Invalidate relevant data queries so pages refresh automatically
      if (["financial-data", "revenue-register", "cost-register", "manpower-costs"].includes(selectedModule))
        qc.invalidateQueries({ queryKey: ["financial"] });
      if (selectedModule === "invoice-data")        qc.invalidateQueries({ queryKey: ["invoices"] });
      if (selectedModule === "employee")            qc.invalidateQueries({ queryKey: ["employees"] });
      if (selectedModule === "customer")            qc.invalidateQueries({ queryKey: ["customers"] });
      if (selectedModule === "revenue-expense")     qc.invalidateQueries({ queryKey: ["rev_codes"] });
      if (selectedModule === "sales-contracts")     qc.invalidateQueries({ queryKey: ["contracts"] });
      if (selectedModule === "resource-allocation") qc.invalidateQueries({ queryKey: ["allocations"] });
      toast.success(`${result.inserted} of ${result.total} records imported (${result.status})`);
    },
    onError: (err: Error) => {
      toast.error("Upload failed: " + err.message);
    },
  });

  // Auto-detect module from column headers
  const detectModule = useCallback((cols: string[]): UploadModule | null => {
    const lower = cols.map((c) => c.toLowerCase().replace(/[\s_]/g, ""));
    const has = (...keys: string[]) => keys.every((k) => lower.includes(k));
    const hasAny = (...keys: string[]) => keys.some((k) => lower.includes(k));
    const hasMonthlyCols = cols.some((c) => /^(apr|may|jun|jul|aug|sep|oct|nov|dec|jan|feb|mar)[-\s]\d{2}/i.test(c.trim()));

    if (hasAny("employeeid", "empid", "employeeid") && hasMonthlyCols) return "manpower-costs";
    if (hasAny("invoiceno", "invoicenumber", "invoice#"))               return "invoice-data";
    if (has("contractno"))                                               return "sales-contracts";
    if (has("allocationpct") || has("projectcode"))                     return "resource-allocation";
    if (has("costtype"))                                                 return "revenue-expense";
    if (has("empcode") && hasAny("joindate", "costpermonth"))           return "employee";
    if (has("code") && has("name") && hasAny("industry", "country"))   return "customer";
    if (hasMonthlyCols && has("category") && has("description"))        return "revenue-register";
    if (hasMonthlyCols && has("company") && has("lob"))                 return "manpower-costs";
    if (hasMonthlyCols)                                                  return "revenue-register";
    if (has("period") && has("revenue"))                                return "financial-data";
    return null;
  }, []);

  // Parse file with SheetJS
  const processFile = useCallback(async (file: File) => {
    setParseError("");
    setParsedRows(null);
    setUploadResult(null);

    const ext = file.name.split(".").pop()?.toLowerCase();
    if (!["xlsx", "xls", "csv"].includes(ext ?? "")) {
      setParseError("Unsupported file type. Please upload .xlsx, .xls or .csv");
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: "array", raw: false });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws, { raw: false, defval: "" });

      if (rows.length === 0) {
        setParseError("File is empty or has no data rows.");
        return;
      }

      // Auto-detect and switch module if columns don't match
      const cols = Object.keys(rows[0]);
      const detected = detectModule(cols);
      if (detected && detected !== selectedModule) {
        setSelectedModule(detected);
        const label = UPLOAD_MODULES.find((m) => m.value === detected)?.label ?? detected;
        toast.info(`Module auto-detected: switched to "${label}" based on file columns`);
      }

      setFileName(file.name);
      setParsedRows(rows);
    } catch {
      setParseError("Failed to parse file. Please check the format.");
    }
  }, [selectedModule, detectModule]);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) processFile(file);
  }, [processFile]);

  const handleFileInput = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
    e.target.value = "";
  };

  const clearFile = () => {
    setParsedRows(null);
    setFileName("");
    setParseError("");
    setUploadResult(null);
  };

  const handleUpload = () => {
    if (!parsedRows || parsedRows.length === 0) return;
    setUploadResult(null);
    uploadMutation.mutate({
      module: selectedModule,
      rows: parsedRows,
      company: selectedCompany,
      period: selectedPeriod,
      fileName,
      user: currentUser?.full_name ?? "System",
    });
  };

  const downloadTemplate = (mod: typeof UPLOAD_MODULES[number]) => {
    const ws = XLSX.utils.json_to_sheet([mod.sampleRow], { header: mod.templateCols });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Template");
    XLSX.writeFile(wb, `template_${mod.value}.xlsx`);
  };

  const canUpload = parsedRows && parsedRows.length > 0 && !uploadMutation.isPending;
  const needsCompany = ["financial-data", "revenue-register", "cost-register", "manpower-costs", "invoice-data", "employee", "sales-contracts"].includes(selectedModule);
  const needsPeriod  = ["financial-data"].includes(selectedModule);

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Data Upload & Import</h1>
        <p className="text-muted-foreground text-sm">
          Import financial data, master records and allocations from Excel or ZOHO Books exports
        </p>
      </div>

      <div className="grid grid-cols-3 gap-6">
        {/* ── Left: Upload Form ── */}
        <div className="col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Upload Configuration</CardTitle>
              <CardDescription>Select module, company and period before uploading</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Config selectors */}
              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label>Module</Label>
                  <Select value={selectedModule} onValueChange={(v) => { setSelectedModule(v as UploadModule); clearFile(); }}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {MODULE_GROUPS.map((grp) => (
                        <div key={grp}>
                          <div className="px-2 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wide">{grp}</div>
                          {UPLOAD_MODULES.filter((m) => m.group === grp).map((m) => (
                            <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>
                          ))}
                        </div>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Company {!needsCompany && <span className="text-muted-foreground text-xs">(optional)</span>}</Label>
                  <Select value={selectedCompany} onValueChange={setSelectedCompany}>
                    <SelectTrigger><SelectValue placeholder="Select company" /></SelectTrigger>
                    <SelectContent>{COMPANIES.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Period {!needsPeriod && <span className="text-muted-foreground text-xs">(optional)</span>}</Label>
                  <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
                    <SelectTrigger><SelectValue placeholder="Select period" /></SelectTrigger>
                    <SelectContent>{PERIODS.map((p) => <SelectItem key={p} value={p}>{p}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              {/* Module info */}
              <div className="text-sm bg-blue-50 border border-blue-200 rounded-lg p-3">
                <p className="font-medium text-blue-800 mb-1">{moduleConfig.label}</p>
                <p className="text-muted-foreground mb-2">{moduleConfig.description}</p>
                <div className="flex flex-wrap gap-1">
                  {moduleConfig.templateCols.map((col) => (
                    <Badge key={col} variant="secondary" className="text-xs">{col}</Badge>
                  ))}
                </div>
              </div>

              {/* Drop Zone or File Loaded state */}
              {!parsedRows ? (
                <div
                  className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors cursor-pointer ${dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:border-primary/50"}`}
                  onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={handleDrop}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <FileSpreadsheet className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
                  <p className="font-medium text-lg">Drop your Excel file here</p>
                  <p className="text-sm text-muted-foreground mt-1">or click to browse — .xlsx, .xls, .csv supported</p>
                  <Button className="mt-4" variant="outline" size="sm" type="button">
                    <Upload className="w-4 h-4 mr-2" />Choose File
                  </Button>
                  <input ref={fileInputRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleFileInput} />
                </div>
              ) : (
                <div className="border rounded-xl p-4 bg-muted/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-5 h-5 text-green-600" />
                      <span className="font-medium text-sm">{fileName}</span>
                      <Badge variant="outline">{parsedRows.length} rows</Badge>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setShowPreview(true)}>
                        <Eye className="w-4 h-4 mr-1" />Preview
                      </Button>
                      <Button variant="ghost" size="sm" onClick={clearFile}>
                        <X className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>

                  <Button
                    className="w-full"
                    onClick={handleUpload}
                    disabled={!canUpload}
                  >
                    {uploadMutation.isPending ? (
                      <>
                        <Upload className="w-4 h-4 mr-2 animate-spin" />
                        Uploading {parsedRows.length} records…
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4 mr-2" />
                        Upload {parsedRows.length} Records to Database
                      </>
                    )}
                  </Button>
                </div>
              )}

              {parseError && (
                <div className="flex items-center gap-3 p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700">
                  <XCircle className="w-4 h-4 shrink-0" />{parseError}
                </div>
              )}

              {/* Upload progress */}
              {uploadMutation.isPending && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">Processing and inserting records…</p>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div className="h-full bg-primary animate-[progress-indeterminate_1.5s_ease-in-out_infinite] w-1/3" />
                  </div>
                </div>
              )}

              {/* Upload result */}
              {uploadResult && (
                <div className={`p-4 rounded-lg border space-y-2 ${
                  uploadResult.status === "Success" ? "bg-green-50 border-green-200" :
                  uploadResult.status === "Partial" ? "bg-yellow-50 border-yellow-200" :
                  "bg-red-50 border-red-200"
                }`}>
                  <div className="flex items-center gap-2">
                    {statusIcon(uploadResult.status)}
                    <p className={`font-medium ${
                      uploadResult.status === "Success" ? "text-green-800" :
                      uploadResult.status === "Partial" ? "text-yellow-800" : "text-red-800"
                    }`}>
                      {uploadResult.status === "Success" && `All ${uploadResult.inserted} records imported successfully`}
                      {uploadResult.status === "Partial" && `${uploadResult.inserted} of ${uploadResult.total} records imported (${uploadResult.errors.length} errors)`}
                      {uploadResult.status === "Failed" && `Import failed — ${uploadResult.errors.length} errors`}
                    </p>
                  </div>
                  {uploadResult.errors.length > 0 && (
                    <ul className="text-xs space-y-0.5 text-red-700 ml-6 list-disc">
                      {uploadResult.errors.slice(0, 10).map((e, i) => <li key={i}>{e}</li>)}
                      {uploadResult.errors.length > 10 && <li>…and {uploadResult.errors.length - 10} more errors</li>}
                    </ul>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Right: Templates + Data Sources ── */}
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Download Template</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1">
              {UPLOAD_MODULES.map((m) => (
                <Button
                  key={m.value}
                  variant="ghost"
                  className="w-full justify-start text-sm h-9"
                  size="sm"
                  onClick={() => downloadTemplate(m)}
                >
                  <Download className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                  {m.label}
                </Button>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Data Sources</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {[
                { region: "ME",  sources: ["FSM ZOHO Books", "Ducont ZOHO Books", "Accounts ME"] },
                { region: "IND", sources: ["Accounts IND (Excel)", "HR IND (Excel)"] },
                { region: "USA", sources: ["Accounts USA (Excel)"] },
              ].map(({ region, sources }) => (
                <div key={region}>
                  <p className="font-semibold text-muted-foreground">{region}</p>
                  {sources.map((s) => <p key={s} className="text-xs text-muted-foreground pl-2">• {s}</p>)}
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* ── Upload History ── */}
      <Card>
        <CardHeader>
          <CardTitle>Upload History</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Module</TableHead>
                <TableHead>File Name</TableHead>
                <TableHead>Company</TableHead>
                <TableHead>Period</TableHead>
                <TableHead>Uploaded By</TableHead>
                <TableHead>Date & Time</TableHead>
                <TableHead className="text-right">Records</TableHead>
                <TableHead className="text-right">Errors</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {uploadLogs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center text-muted-foreground py-8 text-sm">
                    No uploads yet. Upload your first file above.
                  </TableCell>
                </TableRow>
              ) : (
                uploadLogs.map((log) => (
                  <TableRow key={log.id}>
                    <TableCell className="text-sm">{UPLOAD_MODULES.find(m => m.value === log.module)?.label ?? log.module}</TableCell>
                    <TableCell className="font-mono text-xs">{log.file_name}</TableCell>
                    <TableCell>{log.company ? <Badge variant="outline">{log.company}</Badge> : "—"}</TableCell>
                    <TableCell className="text-sm">{log.period || "—"}</TableCell>
                    <TableCell className="text-sm">{log.uploaded_by}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(log.uploaded_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-right">{log.records_inserted}/{log.records_total}</TableCell>
                    <TableCell className="text-right">
                      {log.errors_count > 0
                        ? <span className="text-red-600 font-medium">{log.errors_count}</span>
                        : <span className="text-green-600">0</span>}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {statusIcon(log.status)}
                        <Badge className={statusBadge(log.status)}>{log.status}</Badge>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* ── Preview Dialog ── */}
      <Dialog open={showPreview} onOpenChange={setShowPreview}>
        <DialogContent className="max-w-5xl max-h-[80vh] overflow-auto">
          <DialogHeader>
            <DialogTitle>Preview — {fileName} ({parsedRows?.length} rows)</DialogTitle>
          </DialogHeader>
          {parsedRows && parsedRows.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">#</TableHead>
                    {Object.keys(parsedRows[0]).map((col) => (
                      <TableHead key={col} className="text-xs whitespace-nowrap">{col}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {parsedRows.slice(0, 20).map((row, i) => (
                    <TableRow key={i}>
                      <TableCell className="text-xs text-muted-foreground">{i + 1}</TableCell>
                      {Object.values(row).map((val, j) => (
                        <TableCell key={j} className="text-xs whitespace-nowrap">{val}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {parsedRows.length > 20 && (
                <p className="text-xs text-muted-foreground text-center py-2">
                  Showing first 20 of {parsedRows.length} rows
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
