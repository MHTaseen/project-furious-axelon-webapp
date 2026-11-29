import ExcelJS from 'exceljs';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanitizePdfText } from '@/features/products/barcode';
import { getDhakaISODate } from '@/lib/format';

export async function exportReportExcel(
  title: string,
  headers: string[],
  rows: (string | number)[][],
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(title.slice(0, 31));
  ws.addRow(headers);
  ws.getRow(1).font = { bold: true };
  for (const row of rows) {
    ws.addRow(row);
  }
  ws.columns.forEach((col) => {
    col.width = 20;
  });

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  a.download = `${slug}-${getDhakaISODate()}.xlsx`;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportReportPdf(
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(15);
  doc.text(sanitizePdfText(title) || 'Report', 14, 18);
  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(sanitizePdfText(subtitle), 14, 24);
  doc.text(`Generated (Dhaka): ${getDhakaISODate()}`, 196, 24, { align: 'right' });

  autoTable(doc, {
    startY: 30,
    head: [headers.map((h) => sanitizePdfText(h))],
    body: rows.map((r) => r.map((cell) => sanitizePdfText(String(cell)))),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 64, 175] },
  });

  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 40);
  doc.save(`${slug}-${getDhakaISODate()}.pdf`);
}
