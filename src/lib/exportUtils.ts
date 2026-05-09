import * as XLSX from 'xlsx';

export interface TemplateColumn {
  key: string;
  label: string;
}

export interface TemplateColumnDef {
  key: string;
  label?: string;      // human hint shown in row 2; omit if same as key
  dropdown?: string[]; // if non-empty, an Excel dropdown validation is added
}

const colLetter = (i: number) => String.fromCharCode(65 + i);

export function exportToExcel(filename: string, rows: Record<string, unknown>[]) {
  if (rows.length === 0) return;
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Data');
  XLSX.writeFile(wb, filename);
}

export function downloadTemplate(filename: string, columns: TemplateColumn[]) {
  const ws = XLSX.utils.aoa_to_sheet([
    columns.map(c => c.key),
    columns.map(c => c.label !== c.key ? `(${c.label})` : ''),
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Template');
  XLSX.writeFile(wb, filename);
}

export async function downloadTemplateWithDropdowns(
  filename: string,
  sheetName: string,
  columns: TemplateColumnDef[],
): Promise<void> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();

  // Columns that carry dropdown data
  const dropdownCols = columns
    .map((col, tplColIdx) => ({ col, tplColIdx }))
    .filter(({ col }) => col.dropdown && col.dropdown.length > 0);

  // Hidden Lists sheet — one column per dropdown
  if (dropdownCols.length > 0) {
    const listsSheet = wb.addWorksheet('Lists', { state: 'veryHidden' });
    listsSheet.addRow(dropdownCols.map(({ col }) => col.key));
    const maxLen = Math.max(...dropdownCols.map(({ col }) => col.dropdown!.length));
    for (let i = 0; i < maxLen; i++) {
      listsSheet.addRow(dropdownCols.map(({ col }) => col.dropdown![i] ?? null));
    }
  }

  // Template data sheet
  const tplSheet = wb.addWorksheet(sheetName);
  columns.forEach((_, idx) => { tplSheet.getColumn(idx + 1).width = 26; });

  // Header row (bold + shaded)
  const headerRow = tplSheet.addRow(columns.map(c => c.key));
  headerRow.eachCell(cell => {
    cell.font = { bold: true };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF94A3B8' } } };
  });

  // Hint row (italic labels for columns with notes)
  const hintRow = tplSheet.addRow(columns.map(c => c.label && c.label !== c.key ? `(${c.label})` : ''));
  hintRow.eachCell(cell => {
    cell.font = { italic: true, size: 9, color: { argb: 'FF94A3B8' } };
  });

  // Data validations for dropdown columns
  dropdownCols.forEach(({ col, tplColIdx }, listColIdx) => {
    const tplCol  = colLetter(tplColIdx);
    const listCol = colLetter(listColIdx);
    const count   = col.dropdown!.length;
    tplSheet.dataValidations.add(`${tplCol}2:${tplCol}1048576`, {
      type: 'list',
      allowBlank: true,
      formulae: [`Lists!$${listCol}$2:$${listCol}$${count + 1}`],
      showErrorMessage: true,
      error: `Please select a value from the ${col.key} dropdown.`,
      errorTitle: 'Invalid Value',
    });
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function parseExcelFile(file: File): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target!.result as ArrayBuffer);
        // cellDates: true makes SheetJS return date cells as JS Date objects instead of serial numbers
        const wb = XLSX.read(data, { type: 'array', cellDates: true });
        // Skip the hidden Lists sheet if present (added by downloadTemplateWithDropdowns)
        const sheetName = wb.SheetNames.find(n => n !== 'Lists') ?? wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        // Normalise each cell: Date objects → "YYYY-MM-DD", everything else → string
        const rows = raw.map(row => {
          const out: Record<string, string> = {};
          for (const [k, v] of Object.entries(row)) {
            if (v instanceof Date) {
              out[k] = `${v.getFullYear()}-${String(v.getMonth() + 1).padStart(2, '0')}-${String(v.getDate()).padStart(2, '0')}`;
            } else {
              out[k] = String(v);
            }
          }
          return out;
        });
        resolve(rows);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}
