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

export async function exportToPDF(
  filename: string,
  title: string,
  rows: Record<string, unknown>[],
  subtitle?: string,
): Promise<void> {
  if (rows.length === 0) return;
  const { jsPDF } = await import('jspdf');

  const headers = Object.keys(rows[0]);
  const bodyData = rows.map(r => headers.map(h => String(r[h] ?? '')));

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();   // 297 mm
  const pageH = doc.internal.pageSize.getHeight();  // 210 mm
  const margin = 12;
  const tableW = pageW - margin * 2;
  const H_PAD  = 2.5;  // horizontal cell padding (each side)
  const FONT_H = 7.5;  // header font size
  const FONT_B = 7;    // body font size
  const LINE_H = 4.0;  // mm per wrapped text line
  const V_PAD  = 1.6;  // vertical cell padding (each side)
  const COL_HDR_H = 7.5; // column-header row height
  const MIN_W  = 14;   // mm minimum column width
  const MAX_W  = 72;   // mm maximum column width

  // ── Smart column widths: measure text, then scale to fill tableW ────────
  doc.setFontSize(FONT_H);
  doc.setFont('helvetica', 'bold');
  const hWidths = headers.map(h => doc.getTextWidth(h) + H_PAD * 2);

  doc.setFontSize(FONT_B);
  doc.setFont('helvetica', 'normal');
  const sample = bodyData.slice(0, 60);
  const bWidths = headers.map((_, ci) =>
    sample.reduce((mx, row) => Math.max(mx, doc.getTextWidth(row[ci]) + H_PAD * 2), MIN_W)
  );

  const natural = headers.map((h, i) => {
    const isWide = /desc|name|title|remark|customer|company|product|address/i.test(h.toLowerCase());
    const base   = Math.min(MAX_W, Math.max(hWidths[i], bWidths[i]));
    return isWide ? Math.min(MAX_W, base * 1.3) : base;
  });
  const naturalSum = natural.reduce((s, w) => s + w, 0);
  const colWidths  = natural.map(w => (w / naturalSum) * tableW);

  // ── Page title & subtitle ───────────────────────────────────────────────
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(26, 58, 92);
  doc.text(title, margin, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 120, 120);
  if (subtitle) doc.text(subtitle, margin, 19);
  doc.text(
    `Generated: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`,
    pageW - margin, subtitle ? 19 : 13,
    { align: 'right' },
  );
  doc.setDrawColor(200, 215, 230);
  doc.line(margin, subtitle ? 22 : 17, pageW - margin, subtitle ? 22 : 17);

  // ── Column header row ───────────────────────────────────────────────────
  const drawTableHeader = (y: number) => {
    doc.setFillColor(26, 58, 92);
    doc.rect(margin, y, tableW, COL_HDR_H, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(FONT_H);
    doc.setTextColor(255, 255, 255);
    let x = margin;
    headers.forEach((h, i) => {
      doc.text(h, x + H_PAD, y + COL_HDR_H - 2.2);
      // Column separator
      if (i < headers.length - 1) {
        doc.setDrawColor(255, 255, 255, 0.25);
        doc.line(x + colWidths[i], y + 1, x + colWidths[i], y + COL_HDR_H - 1);
      }
      x += colWidths[i];
    });
    return y + COL_HDR_H;
  };

  let y = subtitle ? 25 : 21;
  y = drawTableHeader(y);

  // ── Body rows ────────────────────────────────────────────────────────────
  doc.setFontSize(FONT_B);
  doc.setFont('helvetica', 'normal');

  bodyData.forEach((row, ri) => {
    // Wrap each cell to determine dynamic row height
    const wrapped = row.map((cell, ci) => {
      const lines = doc.splitTextToSize(cell, colWidths[ci] - H_PAD * 2);
      return Array.isArray(lines) ? lines as string[] : [String(lines)];
    });
    const maxLines = Math.max(1, ...wrapped.map(l => l.length));
    const rowH = maxLines * LINE_H + V_PAD * 2;

    // Page break — redraw header on new page
    if (y + rowH > pageH - margin) {
      doc.addPage();
      y = margin;
      y = drawTableHeader(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(FONT_B);
    }

    // Alternating row fill
    if (ri % 2 === 0) {
      doc.setFillColor(247, 250, 252);
      doc.rect(margin, y, tableW, rowH, 'F');
    }

    // Cell text + vertical column separators
    doc.setTextColor(40, 40, 40);
    let x = margin;
    wrapped.forEach((lines, ci) => {
      lines.forEach((line, li) => {
        doc.text(line, x + H_PAD, y + V_PAD + (li + 1) * LINE_H - 0.5);
      });
      if (ci < wrapped.length - 1) {
        doc.setDrawColor(226, 232, 240);
        doc.line(x + colWidths[ci], y, x + colWidths[ci], y + rowH);
      }
      x += colWidths[ci];
    });

    // Row bottom border
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowH, pageW - margin, y + rowH);
    y += rowH;
  });

  // ── Page numbers ─────────────────────────────────────────────────────────
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(160, 160, 160);
    doc.text(
      `Page ${p} of ${totalPages}  ·  Ducont Digital Platform  ·  Confidential`,
      pageW / 2, pageH - 4,
      { align: 'center' },
    );
  }

  doc.save(filename);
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
