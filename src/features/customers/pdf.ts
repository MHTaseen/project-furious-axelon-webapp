import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { CustomerStatementData } from '@/features/customers/api';
import { sanitizePdfText } from '@/features/products/barcode';
import type { ShopRow } from '@/lib/database.types';
import { formatBDT, formatDhakaDate, getDhakaISODate } from '@/lib/format';

function pdfBDT(amount: number | string): string {
  return `BDT ${formatBDT(amount).replace('৳', '')}`;
}

export function downloadCustomerStatementPdf(
  shop: ShopRow,
  statement: CustomerStatementData,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text(sanitizePdfText(shop.name) || 'Shop', 14, 18);
  doc.setFontSize(13);
  doc.text('CUSTOMER STATEMENT', 196, 18, { align: 'right' });

  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Generated: ${formatDhakaDate(new Date(), 'en')}`, 196, 24, { align: 'right' });

  doc.setTextColor(0);
  doc.setFontSize(10);
  doc.text(`Customer: ${sanitizePdfText(statement.customer.name)}`, 14, 32);
  if (statement.customer.phone) {
    doc.text(`Phone: ${sanitizePdfText(statement.customer.phone)}`, 14, 37);
  }
  doc.setFontSize(11);
  doc.text(`Shop Due Balance: ${pdfBDT(statement.customer.shopDue)}`, 196, 37, { align: 'right' });

  autoTable(doc, {
    startY: 45,
    head: [['Date', 'Type', 'Ref', 'Details', 'Bill (+)', 'Paid/Credit (-)', 'Balance']],
    body: statement.entries.map((row) => [
      formatDhakaDate(`${row.date}T00:00:00+06:00`, 'en'),
      row.type === 'sale' ? 'Sale' : row.type === 'payment' ? 'Payment' : 'Return',
      sanitizePdfText(row.reference),
      sanitizePdfText(row.description).slice(0, 40),
      row.debit > 0 ? pdfBDT(row.debit) : '-',
      row.credit > 0 ? pdfBDT(row.credit) : '-',
      pdfBDT(row.runningBalance),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 64, 175] },
  });

  const safeName = sanitizePdfText(statement.customer.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 32);
  doc.save(`customer-statement-${safeName || 'account'}-${getDhakaISODate()}.pdf`);
}
