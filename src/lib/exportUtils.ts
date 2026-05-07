import * as XLSX from 'xlsx';

export interface TemplateColumn {
  key: string;
  label: string;
}

export function exportToExcel(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, filename);
}

export function downloadTemplate(filename: string, columns: TemplateColumn[]) {
  // Row 1: machine keys (used by the importer as column names)
  // Row 2: human descriptions (shown as a hint row — not imported)
  const ws = XLSX.utils.aoa_to_sheet([
    columns.map(c => c.key),
    columns.map(c => c.label !== c.key ? `(${c.label})` : ''),
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, filename);
}

export function parseExcelFile(file: File): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        resolve(XLSX.utils.sheet_to_json<Record<string, string>>(ws, { defval: '' }));
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}
