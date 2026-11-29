import * as React from 'react';
import JsBarcode from 'jsbarcode';
import { jsPDF } from 'jspdf';
import { formatBDT } from '@/lib/format';

export type BarcodeLabelSize = '50x25' | '38x25' | 'a4_3x8';

export interface PrintableBarcodeItem {
  productName: string;
  variantName: string;
  barcode: string;
  retailPrice: number;
  copies: number;
}

/**
 * Generates a unique, scanner-friendly Code128 value with shop invoice prefix
 * (e.g. `BK26112948291`).
 */
export function generateCode128Value(prefix = 'FA'): string {
  const cleanPrefix =
    prefix
      .replace(/[^A-Z0-9]/gi, '')
      .toUpperCase()
      .slice(0, 3) || 'FA';
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const randBuf = new Uint32Array(1);
  crypto.getRandomValues(randBuf);
  const rand = String((randBuf[0] ?? 0) % 100000).padStart(5, '0');
  return `${cleanPrefix}${yy}${mm}${dd}${rand}`;
}

/**
 * Sanitizes text placed inside PDFs (Section 5.3 rule 4).
 */
export function sanitizePdfText(value: string): string {
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[^\x20-\x7E৳]/g, '')
    .trim();
}

/**
 * Renders a Code128 barcode into a PNG data URL using an offscreen canvas.
 */
export function renderBarcodeDataUrl(value: string): string {
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, value, {
    format: 'CODE128',
    displayValue: true,
    fontSize: 12,
    height: 44,
    width: 1.6,
    margin: 4,
    background: '#ffffff',
    lineColor: '#000000',
  });
  return canvas.toDataURL('image/png');
}

/**
 * Generates and downloads a printable PDF of barcode labels (Code128 + name + BDT price).
 */
export function downloadBarcodeLabelsPdf(
  items: PrintableBarcodeItem[],
  size: BarcodeLabelSize,
): void {
  const expanded: Omit<PrintableBarcodeItem, 'copies'>[] = [];
  for (const item of items) {
    const count = Math.max(0, Math.min(200, Math.floor(item.copies)));
    for (let i = 0; i < count; i += 1) {
      expanded.push({
        productName: item.productName,
        variantName: item.variantName,
        barcode: item.barcode,
        retailPrice: item.retailPrice,
      });
    }
  }
  if (expanded.length === 0) return;

  const barcodeCache = new Map<string, string>();
  const getImg = (code: string) => {
    const existing = barcodeCache.get(code);
    if (existing) return existing;
    const img = renderBarcodeDataUrl(code);
    barcodeCache.set(code, img);
    return img;
  };

  if (size === '50x25' || size === '38x25') {
    const widthMm = size === '50x25' ? 50 : 38;
    const heightMm = 25;
    const doc = new jsPDF({
      orientation: 'landscape',
      unit: 'mm',
      format: [widthMm, heightMm],
    });

    expanded.forEach((label, idx) => {
      if (idx > 0) doc.addPage([widthMm, heightMm], 'landscape');
      const title = sanitizePdfText(
        label.variantName && label.variantName !== 'Default'
          ? `${label.productName} (${label.variantName})`
          : label.productName,
      ).slice(0, 32);
      const priceText = `BDT ${formatBDT(label.retailPrice).replace('৳', '')}`;

      doc.setFontSize(7);
      doc.text(title || label.barcode, widthMm / 2, 4, { align: 'center' });
      doc.addImage(getImg(label.barcode), 'PNG', 2, 5.5, widthMm - 4, 13);
      doc.setFontSize(8);
      doc.text(priceText, widthMm / 2, 22.5, { align: 'center' });
    });

    doc.save(`barcode-labels-${size}.pdf`);
    return;
  }

  // A4 3x8 sticker grid (24 labels per page)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cols = 3;
  const rows = 8;
  const marginX = 8;
  const marginY = 10;
  const cellW = (210 - marginX * 2) / cols;
  const cellH = (297 - marginY * 2) / rows;

  expanded.forEach((label, idx) => {
    const posInPage = idx % (cols * rows);
    if (idx > 0 && posInPage === 0) {
      doc.addPage();
    }
    const col = posInPage % cols;
    const row = Math.floor(posInPage / cols);
    const x = marginX + col * cellW;
    const y = marginY + row * cellH;

    doc.setDrawColor(220);
    doc.rect(x + 1, y + 1, cellW - 2, cellH - 2);

    const title = sanitizePdfText(
      label.variantName && label.variantName !== 'Default'
        ? `${label.productName} - ${label.variantName}`
        : label.productName,
    ).slice(0, 34);
    const priceText = `BDT ${formatBDT(label.retailPrice).replace('৳', '')}`;

    doc.setFontSize(8);
    doc.text(title || label.barcode, x + cellW / 2, y + 6.5, { align: 'center' });
    doc.addImage(getImg(label.barcode), 'PNG', x + 4, y + 8.5, cellW - 8, 17);
    doc.setFontSize(9);
    doc.text(priceText, x + cellW / 2, y + cellH - 3.5, { align: 'center' });
  });

  doc.save('barcode-labels-a4.pdf');
}

/**
 * Detects USB / Bluetooth hardware barcode scanners that emulate rapid keyboard typing
 * ending in Enter. Calls `onScan(barcode)` whenever a fast burst (>= 4 chars, < 65ms avg/char)
 * finishes with Enter.
 */
export function useKeyboardBarcodeScanner(onScan: (barcode: string) => void, enabled = true): void {
  const onScanRef = React.useRef(onScan);
  React.useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  React.useEffect(() => {
    if (!enabled) return;

    let buffer = '';
    let firstCharTime = 0;
    let lastCharTime = 0;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) return;

      const now = Date.now();
      if (event.key === 'Enter') {
        const elapsed = now - firstCharTime;
        const avgDelay = buffer.length > 1 ? elapsed / (buffer.length - 1) : 999;
        if (buffer.length >= 4 && avgDelay < 65) {
          event.preventDefault();
          onScanRef.current(buffer.trim());
        }
        buffer = '';
        firstCharTime = 0;
        return;
      }

      if (event.key.length === 1) {
        if (now - lastCharTime > 120) {
          buffer = '';
          firstCharTime = now;
        }
        if (buffer.length === 0) {
          firstCharTime = now;
        }
        buffer += event.key;
        lastCharTime = now;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
