import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanitizePdfText } from '@/features/products/barcode';
import type { PurchaseOrderWithDetails, SupplierStatementData } from '@/features/purchases/types';
import type { ShopRow } from '@/lib/database.types';
import { formatBDT, formatDhakaDate, formatQty, getDhakaISODate } from '@/lib/format';

function pdfBDT(amount: number | string): string {
  return `BDT ${formatBDT(amount).replace('৳', '')}`;
}

/**
 * Generates and downloads a clean Purchase Order PDF (A4, Asia/Dhaka date, BDT totals).
 */
export function downloadPurchaseOrderPdf(shop: ShopRow, po: PurchaseOrderWithDetails): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.text(sanitizePdfText(shop.name) || 'Shop', 14, 18);

  doc.setFontSize(9);
  doc.setTextColor(90);
  if (shop.address) {
    doc.text(sanitizePdfText(shop.address), 14, 24);
  }
  if (shop.phone) {
    doc.text(`Phone: ${sanitizePdfText(shop.phone)}`, 14, 29);
  }

  doc.setTextColor(0);
  doc.setFontSize(14);
  doc.text('PURCHASE ORDER', 196, 18, { align: 'right' });
  doc.setFontSize(10);
  doc.text(`PO #: ${sanitizePdfText(po.po_number)}`, 196, 25, { align: 'right' });
  doc.text(`Date: ${formatDhakaDate(`${po.order_date}T00:00:00+06:00`, 'en')}`, 196, 30, {
    align: 'right',
  });
  if (po.expected_date) {
    doc.text(`Expected: ${formatDhakaDate(`${po.expected_date}T00:00:00+06:00`, 'en')}`, 196, 35, {
      align: 'right',
    });
  }

  doc.setFontSize(10);
  doc.text(`Supplier: ${sanitizePdfText(po.supplierName)}`, 14, 42);
  if (po.supplierPhone) {
    doc.text(`Phone: ${sanitizePdfText(po.supplierPhone)}`, 14, 47);
  }

  autoTable(doc, {
    startY: 54,
    head: [['#', 'Item', 'Qty', 'Unit Price', 'Line Total']],
    body: po.items.map((item, idx) => [
      String(idx + 1),
      sanitizePdfText(item.variantLabel) || 'Item',
      `${formatQty(item.quantity)} ${sanitizePdfText(item.unitShort)}`,
      pdfBDT(item.unit_cost),
      pdfBDT(item.line_total),
    ]),
    foot: [['', '', '', 'Total', pdfBDT(po.total_amount)]],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 64, 175] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  if (po.note) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY;
    doc.setFontSize(9);
    doc.setTextColor(90);
    doc.text(`Note: ${sanitizePdfText(po.note)}`, 14, (finalY ?? 100) + 10);
  }

  const safeNum = sanitizePdfText(po.po_number).replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`${safeNum}_${getDhakaISODate()}.pdf`);
}

/**
 * Generates and downloads a Supplier Account Statement PDF (purchases, payments, returns, running balance).
 */
export function downloadSupplierStatementPdf(
  shop: ShopRow,
  statement: SupplierStatementData,
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFontSize(16);
  doc.text(sanitizePdfText(shop.name) || 'Shop', 14, 18);

  doc.setFontSize(13);
  doc.text('SUPPLIER STATEMENT', 196, 18, { align: 'right' });

  doc.setFontSize(9);
  doc.setTextColor(90);
  doc.text(`Generated: ${formatDhakaDate(new Date(), 'en')}`, 196, 24, { align: 'right' });

  doc.setTextColor(0);
  doc.setFontSize(10);
  doc.text(`Supplier: ${sanitizePdfText(statement.supplier.name)}`, 14, 32);
  if (statement.supplier.phone) {
    doc.text(`Phone: ${sanitizePdfText(statement.supplier.phone)}`, 14, 37);
  }
  doc.setFontSize(11);
  const currentBal = Number(statement.supplier.balance);
  const balanceHeader =
    currentBal < 0
      ? `Supplier Owes Us (Credit): ${pdfBDT(Math.abs(currentBal))}`
      : `Current Due Balance: ${pdfBDT(currentBal)}`;
  doc.text(balanceHeader, 196, 37, {
    align: 'right',
  });

  autoTable(doc, {
    startY: 45,
    head: [['Date', 'Type', 'Ref', 'Details', 'Purchase (+)', 'Paid/Return (-)', 'Balance']],
    body: statement.entries.map((row) => [
      formatDhakaDate(`${row.date}T00:00:00+06:00`, 'en'),
      row.type === 'purchase' ? 'Purchase' : row.type === 'payment' ? 'Payment' : 'Return',
      sanitizePdfText(row.reference),
      sanitizePdfText(row.description).slice(0, 42),
      row.debit > 0 ? pdfBDT(row.debit) : '-',
      row.credit > 0 ? pdfBDT(row.credit) : '-',
      row.runningBalance < 0
        ? `Credit ${pdfBDT(Math.abs(row.runningBalance))}`
        : pdfBDT(row.runningBalance),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [30, 64, 175] },
  });

  const safeSupplier = sanitizePdfText(statement.supplier.name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 32);
  doc.save(`supplier-statement-${safeSupplier || 'account'}-${getDhakaISODate()}.pdf`);
}
