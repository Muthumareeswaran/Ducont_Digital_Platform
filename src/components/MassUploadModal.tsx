import { useState, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import * as XLSX from "xlsx";
import { Upload, Download, X, AlertCircle, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { companiesApi, customersApi, employeesApi, projectsApi, revCodesApi, lookupApi } from "@/lib/api";

type Module = "companies" | "customers" | "employees" | "projects" | "rev_codes";

const TEMPLATES: Record<Module, { headers: string[]; sample: Record<string, string> }> = {
  companies: {
    headers: ["name", "lob", "country", "region", "transaction_currency", "reporting_currency"],
    sample:  { name: "Ducont India", lob: "Consulting", country: "India", region: "IND", transaction_currency: "INR", reporting_currency: "USD" },
  },
  customers: {
    headers: ["name", "company_id", "industry", "country", "region"],
    sample:  { name: "Sample Corp", company_id: "", industry: "IT", country: "UAE", region: "UAE" },
  },
  employees: {
    headers: ["name", "email", "company_id", "department", "designation", "role", "cost_per_month", "currency", "join_date"],
    sample:  { name: "John Doe", email: "john@example.com", company_id: "1", department: "Technology", designation: "Admin Executive", role: "admin", cost_per_month: "5000", currency: "USD", join_date: "2024-01-01" },
  },
  projects: {
    headers: ["name", "company_id", "customer_id", "lob", "budget", "currency", "start_date", "end_date", "status", "project_manager"],
    sample:  { name: "Project Alpha", company_id: "1", customer_id: "1", lob: "FSM", budget: "100000", currency: "USD", start_date: "2024-01-01", end_date: "2024-12-31", status: "active", project_manager: "Jane Smith" },
  },
  rev_codes: {
    headers: ["description", "type", "category", "cost_type", "emp_id", "com_id", "contract_period"],
    sample:  { description: "Consulting Revenue", type: "revenue", category: "Revenue", cost_type: "N/A", emp_id: "", com_id: "", contract_period: "" },
  },
};

const MODULE_LABELS: Record<Module, string> = {
  companies: "Company",
  customers: "Customer",
  employees: "Employee",
  projects:  "Project",
  rev_codes: "Revenue & Expense Code",
};

// Validation column map per module: { colIndex (0-based in template), listHeader in Lists sheet }
const MODULE_VALIDATIONS: Record<Module, { col: number; list: string }[]> = {
  companies: [
    { col: 1, list: "LOB" },
    { col: 2, list: "Country" },
    { col: 3, list: "Region" },
    { col: 4, list: "Currency" },
    { col: 5, list: "Currency" },
  ],
  customers: [
    { col: 1, list: "Company" },
    { col: 2, list: "Industry" },
    { col: 3, list: "Country" },
    { col: 4, list: "Region" },
  ],
  employees: [
    { col: 2, list: "Company" },
    { col: 3, list: "Department" },
    { col: 4, list: "Designation" },
    { col: 5, list: "Role" },
    { col: 7, list: "Currency" },
  ],
  projects: [
    { col: 1, list: "Company" },
    { col: 2, list: "Customer" },
    { col: 3, list: "LOB" },
    { col: 5, list: "Currency" },
    { col: 8, list: "Status" },
  ],
  rev_codes: [
    { col: 1, list: "Type" },
    { col: 2, list: "Category" },
    { col: 3, list: "CostType" },
    { col: 4, list: "Employee" },
    { col: 5, list: "Company" },
  ],
};

const ALL_CATEGORIES = ["Revenue", "Cost of Sales", "SG&A", "Functional Cost", "Manpower Cost", "Project Cost", "Other"];

const colLetter = (i: number) => String.fromCharCode(65 + i);

interface UploadError { row: number; message: string }
interface UploadResult { inserted: number; failed: number; errors: UploadError[] }
interface Props { module: Module; open: boolean; onClose: () => void; onSuccess: () => void }

export default function MassUploadModal({ module, open, onClose, onSuccess }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<"idle" | "preview" | "uploading" | "done">("idle");
  const [downloading, setDownloading] = useState(false);
  const [rows, setRows] = useState<Record<string, string>[]>([]);
  const [headerErrors, setHeaderErrors] = useState<string[]>([]);
  const [result, setResult] = useState<UploadResult | null>(null);

  const template = TEMPLATES[module];

  const { data: lookups } = useQuery({
    queryKey: ["lookups"],
    queryFn: lookupApi.get,
    staleTime: 5 * 60 * 1000,
    enabled: open,
  });

  const { data: companiesList = [] } = useQuery({
    queryKey: ["companies-ref"],
    queryFn: () => companiesApi.list("", "", 0),
    staleTime: 5 * 60 * 1000,
    enabled: open && (module === "employees" || module === "projects" || module === "rev_codes" || module === "customers"),
  });

  const { data: customersList = [] } = useQuery({
    queryKey: ["customers-ref"],
    queryFn: () => customersApi.list("", ""),
    staleTime: 5 * 60 * 1000,
    enabled: open && module === "projects",
  });

  const { data: employeesList = [] } = useQuery({
    queryKey: ["employees-ref"],
    queryFn: () => employeesApi.list("", "", 0),
    staleTime: 5 * 60 * 1000,
    enabled: open && module === "rev_codes",
  });

  const handleClose = () => {
    setStage("idle"); setRows([]); setHeaderErrors([]); setResult(null);
    onClose();
  };

  const downloadTemplate = async () => {
    setDownloading(true);
    try {
      // Lazy-load ExcelJS — only pulled in when user clicks Download
      const ExcelJS = (await import("exceljs")).default;
      const workbook = new ExcelJS.Workbook();

      // All option lists as columns for the hidden Lists sheet
      // A=0 LOB, B=1 Region, C=2 Country, D=3 Currency, E=4 Industry,
      // F=5 Department, G=6 Designation, H=7 Role, I=8 Status,
      // J=9 Company, K=10 Customer, L=11 Type, M=12 Category, N=13 CostType, O=14 Employee
      const listCols: { header: string; values: string[] }[] = [
        { header: "LOB",         values: lookups?.lobs ?? [] },
        { header: "Region",      values: lookups?.regions ?? [] },
        { header: "Country",     values: lookups?.countries ?? [] },
        { header: "Currency",    values: lookups?.currencies ?? [] },
        { header: "Industry",    values: lookups?.industries ?? [] },
        { header: "Department",  values: lookups?.departments ?? [] },
        { header: "Designation", values: lookups?.designations ?? [] },
        { header: "Role",        values: lookups?.roles ?? [] },
        { header: "Status",      values: ["active", "inactive", "on_hold", "completed"] },
        { header: "Company",     values: companiesList.map(c => `${c.id} - ${c.code} - ${c.name}`) },
        { header: "Customer",    values: customersList.map(c => `${c.id} - ${c.name}`) },
        { header: "Type",        values: ["revenue", "expense"] },
        { header: "Category",    values: ALL_CATEGORIES },
        { header: "CostType",    values: ["Direct", "Allocated", "N/A"] },
        { header: "Employee",    values: employeesList.map(e => `${e.id} - ${e.name}`) },
      ];

      // Hidden Lists sheet — holds all dropdown source ranges
      const listsSheet = workbook.addWorksheet("Lists", { state: "veryHidden" });
      listsSheet.addRow(listCols.map(c => c.header));
      const maxLen = Math.max(...listCols.map(c => c.values.length), 0);
      for (let i = 0; i < maxLen; i++) {
        listsSheet.addRow(listCols.map(c => c.values[i] ?? null));
      }

      // Template sheet
      const tplSheet = workbook.addWorksheet(MODULE_LABELS[module]);

      // Column widths
      template.headers.forEach((_, idx) => {
        tplSheet.getColumn(idx + 1).width = 22;
      });

      // Header row (styled)
      const headerRow = tplSheet.addRow(template.headers);
      headerRow.eachCell(cell => {
        cell.font = { bold: true };
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
        cell.border = { bottom: { style: "thin", color: { argb: "FF94A3B8" } } };
      });

      // Sample data row
      tplSheet.addRow(template.headers.map(h => template.sample[h] ?? ""));

      // Data validation dropdowns — sourced from hidden Lists sheet
      MODULE_VALIDATIONS[module].forEach(({ col, list }) => {
        const listIdx = listCols.findIndex(c => c.header === list);
        if (listIdx < 0) return;
        const count = listCols[listIdx].values.length;
        if (count === 0) return;
        const tplCol  = colLetter(col);
        const listCol = colLetter(listIdx);
        tplSheet.dataValidations.add(`${tplCol}2:${tplCol}1048576`, {
          type: "list",
          allowBlank: true,
          formulae: [`Lists!$${listCol}$2:$${listCol}$${count + 1}`],
          showErrorMessage: true,
          error: `Please select a value from the ${list} dropdown.`,
          errorTitle: "Invalid Value",
          showInputMessage: true,
          prompt: `Select from the ${list} list`,
          promptTitle: list,
        });
      });

      // Write and trigger browser download
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${module}_template.xlsx`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } finally {
      setDownloading(false);
    }
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const wb = XLSX.read(ev.target?.result, { type: "array" });
      // Skip the hidden Lists sheet — read the first non-Lists sheet
      const sheetName = wb.SheetNames.find(n => n !== "Lists") ?? wb.SheetNames[0];
      const ws = wb.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: "" });
      if (data.length === 0) {
        setHeaderErrors(["File is empty or has no data rows."]);
        setRows([]); setStage("preview"); return;
      }
      const fileHeaders = Object.keys(data[0]);
      const missing = template.headers.filter((h) => !fileHeaders.includes(h));
      const extra   = fileHeaders.filter((h) => !template.headers.includes(h));
      const errs: string[] = [];
      if (missing.length) errs.push(`Missing required columns: ${missing.join(", ")}`);
      if (extra.length)   errs.push(`Unknown columns (will be ignored): ${extra.join(", ")}`);
      setHeaderErrors(errs);
      setRows(data);
      setStage("preview");
    };
    reader.readAsArrayBuffer(file);
    e.target.value = "";
  };

  const hasFatalError = headerErrors.some((e) => e.startsWith("Missing"));

  const handleUpload = async () => {
    if (hasFatalError) return;
    setStage("uploading");
    let inserted = 0; let failed = 0; const errors: UploadError[] = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      const rowNumber = i + 2;
      try {
        if (module === "companies") {
          const { code } = await companiesApi.nextCode(r.name, r.lob, r.region);
          await companiesApi.create({ code, name: r.name, lob: r.lob, country: r.country, region: r.region, transaction_currency: r.transaction_currency, reporting_currency: r.reporting_currency, active: 1 });
        } else if (module === "customers") {
          const { code } = await customersApi.nextCode();
          const company_id = r.company_id ? parseInt(String(r.company_id)) || null : null;
          await customersApi.create({ code, name: r.name, company_id, industry: r.industry, country: r.country, region: r.region, active: 1 });
        } else if (module === "employees") {
          const { code: emp_code } = await employeesApi.nextCode();
          // parseInt handles both "1" and "1 - CODE - Name" formats from the dropdown
          await employeesApi.create({ emp_code, name: r.name, email: r.email, company_id: parseInt(String(r.company_id)) || 0, department: r.department, designation: r.designation, role: r.role, cost_per_month: +r.cost_per_month, currency: r.currency, join_date: r.join_date, active: 1 });
        } else if (module === "projects") {
          const { code: project_code } = await projectsApi.nextCode();
          await projectsApi.create({ project_code, name: r.name, company_id: parseInt(String(r.company_id)) || 0, customer_id: parseInt(String(r.customer_id)) || 0, lob: r.lob, contract_id: null, budget: +r.budget, currency: r.currency, start_date: r.start_date, end_date: r.end_date, duration: "", status: r.status, project_manager: r.project_manager });
        } else if (module === "rev_codes") {
          await revCodesApi.create({
            emp_id: r.emp_id ? parseInt(String(r.emp_id)) || null : null,
            com_id: r.com_id ? parseInt(String(r.com_id)) || null : null,
            description: r.description,
            type: r.type as "revenue" | "expense",
            category: r.category,
            contract_period: r.contract_period || null,
            cost_type: r.cost_type || "N/A",
            active: 1,
          });
        }
        inserted++;
      } catch (err) {
        failed++;
        errors.push({ row: rowNumber, message: err instanceof Error ? err.message : "Failed to insert" });
      }
    }
    setResult({ inserted, failed, errors });
    setStage("done");
    if (inserted > 0) onSuccess();
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Mass Upload — {MODULE_LABELS[module]}</DialogTitle>
        </DialogHeader>

        {stage === "idle" && (
          <div className="space-y-4 py-2">
            <p className="text-sm text-muted-foreground">
              Download the template, fill in your data, then upload the completed file.
              Dropdown columns have built-in validation lists.
            </p>
            <Button variant="outline" onClick={downloadTemplate} className="w-full" disabled={downloading}>
              <Download className="w-4 h-4 mr-2" />{downloading ? "Preparing…" : "Download Template (.xlsx)"}
            </Button>
            <div
              className="border-2 border-dashed border-border rounded-lg p-8 text-center cursor-pointer hover:border-primary/40 transition-colors"
              onClick={() => fileRef.current?.click()}
            >
              <Upload className="w-8 h-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm font-medium">Click to select your .xlsx file</p>
              <p className="text-xs text-muted-foreground mt-1">Excel files only (.xlsx, .xls)</p>
            </div>
            <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={handleFile} />
          </div>
        )}

        {stage === "preview" && (
          <div className="space-y-3 py-2">
            {headerErrors.length > 0 && (
              <div className="bg-destructive/10 border border-destructive/30 rounded-lg p-3 space-y-1">
                <p className="text-sm font-semibold text-destructive flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4" />Header Validation Errors
                </p>
                {headerErrors.map((e, i) => <p key={i} className="text-xs text-destructive">{e}</p>)}
              </div>
            )}
            {!hasFatalError && rows.length > 0 && (
              <div className="bg-muted/40 rounded-lg p-3">
                <p className="text-sm font-medium">{rows.length} row{rows.length !== 1 ? "s" : ""} ready to import</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  First row: {Object.values(rows[0]).slice(0, 3).join(", ")}…
                </p>
              </div>
            )}
            <Button variant="outline" size="sm" onClick={() => { setStage("idle"); setHeaderErrors([]); setRows([]); }}>
              <X className="w-3 h-3 mr-1" />Choose different file
            </Button>
          </div>
        )}

        {stage === "uploading" && (
          <div className="py-8 text-center">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">Uploading {rows.length} rows…</p>
          </div>
        )}

        {stage === "done" && result && (
          <div className="space-y-3 py-2">
            <div className="flex gap-3">
              <Badge className="bg-green-100 text-green-800 text-sm px-3 py-1">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1 inline" />{result.inserted} inserted
              </Badge>
              {result.failed > 0 && (
                <Badge className="bg-red-100 text-red-800 text-sm px-3 py-1">
                  <AlertCircle className="w-3.5 h-3.5 mr-1 inline" />{result.failed} failed
                </Badge>
              )}
            </div>
            {result.errors.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-2">
                {result.errors.map((err, i) => (
                  <div key={i} className="flex items-start gap-3 p-3 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-100 dark:border-red-800">
                    <div className="w-5 h-5 rounded-full bg-red-100 dark:bg-red-800 flex-shrink-0 flex items-center justify-center mt-0.5">
                      <span className="text-red-600 dark:text-red-300 text-xs font-bold">!</span>
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-red-700 dark:text-red-400">Row {err.row} — Skipped</p>
                      <p className="text-xs text-red-600 dark:text-red-300 mt-0.5">{err.message}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {stage === "preview" && !hasFatalError && rows.length > 0 && (
            <Button onClick={handleUpload}>Upload {rows.length} rows</Button>
          )}
          <Button variant="outline" onClick={handleClose}>{stage === "done" ? "Close" : "Cancel"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
