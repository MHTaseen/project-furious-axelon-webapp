import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { sanitizePdfText } from '@/features/products/barcode';
import type { QuotationWithDetails, SaleWithDetails } from '@/features/sell/types';
import type { ShopRow } from '@/lib/database.types';
import {
  formatBDT,
  formatDhakaDate,
  formatDhakaDateTime,
  formatQty,
  getDhakaISODate,
} from '@/lib/format';

export type ReceiptPaperSize = '58mm' | '80mm' | 'a4';

function pdfBDT(amount: number | string): string {
  return `BDT ${formatBDT(amount).replace('৳', '')}`;
}

export function buildSaleReceiptDoc(
  shop: ShopRow,
  sale: SaleWithDetails,
  size: ReceiptPaperSize = '80mm',
): jsPDF {
  if (size === 'a4') {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    doc.setFontSize(16);
    doc.text(sanitizePdfText(shop.name) || 'Shop', 14, 18);
    doc.setFontSize(9);
    doc.setTextColor(90);
    if (shop.address) doc.text(sanitizePdfText(shop.address), 14, 24);
    if (shop.phone) doc.text(`Phone: ${sanitizePdfText(shop.phone)}`, 14, 29);

    doc.setTextColor(0);
    doc.setFontSize(14);
    doc.text('INVOICE', 196, 18, { align: 'right' });
    doc.setFontSize(9);
    doc.text(`Invoice #: ${sanitizePdfText(sale.invoice_number)}`, 196, 24, { align: 'right' });
    doc.text(`Date: ${formatDhakaDateTime(sale.created_at, 'en')}`, 196, 29, { align: 'right' });

    if (sale.customerName) {
      doc.text(`Customer: ${sanitizePdfText(sale.customerName)}`, 14, 38);
      if (sale.customerPhone) doc.text(`Phone: ${sanitizePdfText(sale.customerPhone)}`, 14, 43);
    }

    autoTable(doc, {
      startY: 50,
      head: [['#', 'Item', 'Qty', 'Price', 'Disc', 'Total']],
      body: sale.items.map((item, idx) => [
        String(idx + 1),
        sanitizePdfText(
          item.variant_name_snapshot === 'Default'
            ? item.product_name_snapshot
            : `${item.product_name_snapshot} (${item.variant_name_snapshot})`,
        ),
        formatQty(item.quantity),
        pdfBDT(item.unit_price),
        pdfBDT(Number(item.offer_discount) + Number(item.discount_amount)),
        pdfBDT(item.line_total),
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [30, 64, 175] },
    });

    const y =
      ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100) +
      8;
    doc.setFontSize(10);
    doc.text(`Subtotal: ${pdfBDT(sale.subtotal)}`, 196, y, { align: 'right' });
    const totalDisc =
      Number(sale.offer_discount_total) +
      Number(sale.line_discount_total) +
      Number(sale.bill_discount_amount);
    let currY = y + 5;
    if (totalDisc > 0) {
      doc.text(`Discount: -${pdfBDT(totalDisc)}`, 196, currY, { align: 'right' });
      currY += 5;
    }
    if (Number(sale.vat_amount) > 0) {
      doc.text(`VAT (${sale.vat_percent}%): ${pdfBDT(sale.vat_amount)}`, 196, currY, {
        align: 'right',
      });
      currY += 5;
    }
    doc.setFontSize(12);
    doc.text(`Grand Total: ${pdfBDT(sale.grand_total)}`, 196, currY + 2, { align: 'right' });
    doc.setFontSize(10);
    doc.text(`Paid: ${pdfBDT(sale.paid_amount)}`, 196, currY + 8, { align: 'right' });
    if (Number(sale.due_amount) > 0) {
      doc.text(`Due: ${pdfBDT(sale.due_amount)}`, 196, currY + 13, { align: 'right' });
    }
    if (shop.receipt_footer) {
      doc.setFontSize(9);
      doc.setTextColor(90);
      doc.text(sanitizePdfText(shop.receipt_footer), 105, currY + 24, { align: 'center' });
    }
    return doc;
  }

  // Thermal 58mm or 80mm receipt
  const widthMm = size === '58mm' ? 58 : 80;
  const estHeight = Math.max(95, 62 + sale.items.length * 10 + sale.payments.length * 5);
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [widthMm, estHeight] });
  const center = widthMm / 2;
  const margin = 3;

  let y = 7;
  doc.setFontSize(size === '58mm' ? 9 : 11);
  doc.text(sanitizePdfText(shop.name) || 'Shop', center, y, { align: 'center' });
  y += 4;
  doc.setFontSize(7);
  if (shop.address) {
    doc.text(sanitizePdfText(shop.address).slice(0, 38), center, y, { align: 'center' });
    y += 3.5;
  }
  if (shop.phone) {
    doc.text(sanitizePdfText(shop.phone), center, y, { align: 'center' });
    y += 3.5;
  }
  doc.text(`Inv: ${sanitizePdfText(sale.invoice_number)}`, margin, y + 2);
  y += 5.5;
  doc.text(formatDhakaDateTime(sale.created_at, 'en'), margin, y);
  y += 3.5;
  if (sale.customerName) {
    doc.text(`Cust: ${sanitizePdfText(sale.customerName).slice(0, 28)}`, margin, y);
    y += 3.5;
  }
  doc.line(margin, y, widthMm - margin, y);
  y += 4;

  for (const item of sale.items) {
    const label = sanitizePdfText(
      item.variant_name_snapshot === 'Default'
        ? item.product_name_snapshot
        : `${item.product_name_snapshot} (${item.variant_name_snapshot})`,
    ).slice(0, size === '58mm' ? 28 : 40);
    doc.text(label, margin, y);
    y += 3.5;
    doc.text(`${formatQty(item.quantity)} x ${pdfBDT(item.unit_price)}`, margin + 1, y);
    doc.text(pdfBDT(item.line_total), widthMm - margin, y, { align: 'right' });
    y += 4.2;
  }

  doc.line(margin, y, widthMm - margin, y);
  y += 4;
  doc.setFontSize(8);
  doc.text('Total:', margin, y);
  doc.text(pdfBDT(sale.grand_total), widthMm - margin, y, { align: 'right' });
  y += 4;
  doc.setFontSize(7);
  doc.text('Paid:', margin, y);
  doc.text(pdfBDT(sale.paid_amount), widthMm - margin, y, { align: 'right' });
  y += 3.5;
  if (Number(sale.due_amount) > 0) {
    doc.text('Due:', margin, y);
    doc.text(pdfBDT(sale.due_amount), widthMm - margin, y, { align: 'right' });
    y += 3.5;
  }
  if (shop.receipt_footer) {
    y += 3;
    doc.text(sanitizePdfText(shop.receipt_footer).slice(0, 42), center, y, { align: 'center' });
  }
  return doc;
}

export function downloadSaleReceiptPdf(
  shop: ShopRow,
  sale: SaleWithDetails,
  size: ReceiptPaperSize = '80mm',
): void {
  const doc = buildSaleReceiptDoc(shop, sale, size);
  const safeNum = sanitizePdfText(sale.invoice_number).replace(/[^A-Za-z0-9_-]/g, '_');
  doc.save(`${safeNum}-${size}.pdf`);
}

export function printSaleReceipt(
  shop: ShopRow,
  sale: SaleWithDetails,
  size: ReceiptPaperSize = '80mm',
): void {
  const doc = buildSaleReceiptDoc(shop, sale, size);
  doc.autoPrint();
  const blobUrl = doc.output('bloburl');
  window.open(String(blobUrl), '_blank', 'noopener,noreferrer');
}

export async function shareSaleReceiptPdf(shop: ShopRow, sale: SaleWithDetails): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.share) return false;
  const doc = buildSaleReceiptDoc(shop, sale, 'a4');
  const blob = doc.output('blob');
  const file = new File([blob], `${sale.invoice_number}.pdf`, { type: 'application/pdf' });
  if (navigator.canShare && !navigator.canShare({ files: [file] })) {
    return false;
  }
  await navigator.share({
    title: `${shop.name} — ${sale.invoice_number}`,
    text: `Invoice ${sale.invoice_number} (${formatBDT(sale.grand_total)})`,
    files: [file],
  });
  return true;
}

export function downloadQuotationPdf(shop: ShopRow, quote: QuotationWithDetails): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  doc.setFontSize(16);
  doc.text(sanitizePdfText(shop.name) || 'Shop', 14, 18);
  doc.setFontSize(14);
  doc.text('QUOTATION', 196, 18, { align: 'right' });
  doc.setFontSize(9);
  doc.text(`Quote #: ${sanitizePdfText(quote.quotation_number)}`, 196, 24, { align: 'right' });
  doc.text(`Date: ${formatDhakaDate(`${quote.quote_date}T00:00:00+06:00`, 'en')}`, 196, 29, {
    align: 'right',
  });
  if (quote.valid_until) {
    doc.text(
      `Valid Until: ${formatDhakaDate(`${quote.valid_until}T00:00:00+06:00`, 'en')}`,
      196,
      34,
      {
        align: 'right',
      },
    );
  }
  if (quote.customerName) {
    doc.text(`Customer: ${sanitizePdfText(quote.customerName)}`, 14, 34);
  }

  autoTable(doc, {
    startY: 44,
    head: [['#', 'Item', 'Qty', 'Unit Price', 'Line Total']],
    body: quote.items.map((item, idx) => [
      String(idx + 1),
      sanitizePdfText(
        item.variant_name_snapshot === 'Default'
          ? item.product_name_snapshot
          : `${item.product_name_snapshot} (${item.variant_name_snapshot})`,
      ),
      formatQty(item.quantity),
      pdfBDT(item.unit_price),
      pdfBDT(item.line_total),
    ]),
    foot: [['', '', '', 'Total', pdfBDT(quote.total_amount)]],
    styles: { fontSize: 9 },
    headStyles: { fillColor: [30, 64, 175] },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
  });

  doc.save(`${sanitizePdfText(quote.quotation_number)}_${getDhakaISODate()}.pdf`);
}
