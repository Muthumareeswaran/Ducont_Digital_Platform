import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, ChevronDown, FileSpreadsheet, FileText } from "lucide-react";

interface ExportDropdownProps {
  onExcel: () => void;
  onPDF: () => void;
  disabled?: boolean;
  size?: "sm" | "default";
}

export function ExportDropdown({ onExcel, onPDF, disabled, size = "sm" }: ExportDropdownProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    if (open) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <Button
        size={size}
        variant="outline"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5"
      >
        <Download className="w-4 h-4" />
        Export
        <ChevronDown className="w-3 h-3 ml-0.5" />
      </Button>

      {open && (
        <div className="absolute right-0 top-full mt-1 z-50 bg-white dark:bg-slate-800 border border-border rounded-lg shadow-lg overflow-hidden min-w-[160px]">
          <button
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm hover:bg-muted/60 text-left transition-colors"
            onClick={() => { onExcel(); setOpen(false); }}
          >
            <FileSpreadsheet className="w-4 h-4 text-green-600 shrink-0" />
            Export Excel
          </button>
          <button
            className="w-full flex items-center gap-2.5 px-3 py-2.5 text-sm hover:bg-muted/60 text-left transition-colors"
            onClick={() => { onPDF(); setOpen(false); }}
          >
            <FileText className="w-4 h-4 text-red-500 shrink-0" />
            Export PDF
          </button>
        </div>
      )}
    </div>
  );
}
