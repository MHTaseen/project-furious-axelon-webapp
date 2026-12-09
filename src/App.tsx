import { FormEvent, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardList,
  Download,
  Eye,
  EyeOff,
  FileText,
  Globe,
  LogOut,
  Menu,
  Moon,
  Package,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Settings,
  ShoppingCart,
  Sun,
  Trash2,
  Truck,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';

interface AdminAccount {
  name: string;
  email: string;
  phone: string;
  password: string;
  role: 'admin';
}

interface StaffAccount {
  id: string;
  name: string;
  phone: string;
  email: string;
  password: string;
  createdAt: string;
}

interface CustomField {
  id: string;
  name: string;
  value: string;
}

interface Product {
  id: string;
  productName: string;
  size: string;
  color: string;
  price: string; // Purchase Price
  purchaseQuantity: string;
  totalCost: string;
  discountPercent: string;
  discountPerUnit: string;
  priceAfterDiscount: string;
  sellingPrice: string;
  profit: string;
  profitPercent: string;
  profitPerUnit: string;
  date: string;
  extraFields: CustomField[];
  dealerId?: string;
  dealerName?: string;
  dealerPhone?: string;
  dealerCompany?: string;
  createdAt: string;
}

interface ToBePurchasedItem {
  id: string;
  productName: string;
  size: string;
  color: string;
  date: string;
  status: 'pending' | 'purchased';
  extraFields: CustomField[];
  createdAt: string;
}

interface Dealer {
  id: string;
  dealerName: string;
  phoneNumber: string;
  company: string;
  extraFields: CustomField[];
  createdAt: string;
}

interface InvoiceProductItem {
  productName: string;
  size: string;
  color: string;
  purchasePrice: string;
  purchaseQuantity: string;
  totalCost: string;
  extraFields: CustomField[];
}

interface PurchaseInvoice {
  id: string;
  invoiceNumber: string;
  date: string;
  dateExtraFields: CustomField[];
  dealer: {
    dealerName: string;
    phoneNumber: string;
    company: string;
    extraFields: CustomField[];
  };
  items: InvoiceProductItem[];
  totalPrice: string;
  discountPercent: string;
  discountPerUnit: string;
  priceAfterDiscount: string;
  createdAt: string;
}

interface PurchaseProductEntry {
  entryId: string;
  productId: string;
  requiredProductId: string;
  productName: string;
  size: string;
  color: string;
  price: string;
  purchaseQuantity: string;
  sellingPrice: string;
  sellingPricePercent: string;
  sellingPriceMode: 'taka' | 'percent';
  profitAmount: string;
  profitPercent: string;
  profitMode: 'taka' | 'percent';
  profitPerUnitMode: 'taka' | 'percent';
  extraFields: CustomField[];
  error: string;
  message: string;
}

const DEFAULT_ADMIN_ACCOUNT: AdminAccount = {
  name: 'Mahmudul Hassan Taseen',
  email: 'aajmhtaseen@gmail.com',
  phone: '',
  password: 'Abc@1234',
  role: 'admin',
};

const ACCOUNT_STORAGE_KEY = 'furious_admin_account';
const AUTH_STORAGE_KEY = 'furious_admin_session';
const STAFF_STORAGE_KEY = 'furious_staff_accounts';
const PRODUCTS_STORAGE_KEY = 'furious_products';
const DEALERS_STORAGE_KEY = 'furious_dealers';
const TO_BE_PURCHASED_STORAGE_KEY = 'furious_to_be_purchased';
const INVOICES_STORAGE_KEY = 'furious_invoices';

function createEmptyField(): CustomField {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: '',
    value: '',
  };
}

function createEmptyPurchaseProductEntry(): PurchaseProductEntry {
  return {
    entryId: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    productId: '',
    requiredProductId: '',
    productName: '',
    size: '',
    color: '',
    price: '',
    purchaseQuantity: '',
    sellingPrice: '',
    sellingPricePercent: '',
    sellingPriceMode: 'taka',
    profitAmount: '',
    profitPercent: '',
    profitMode: 'taka',
    profitPerUnitMode: 'taka',
    extraFields: [],
    error: '',
    message: '',
  };
}

function roundTwo(value: number): string {
  return String(Math.round(value * 100) / 100);
}

function sanitizeSignedDecimal(value: string): string {
  const cleaned = value.replace(/[^0-9.-]/g, '');
  const isNegative = cleaned.startsWith('-');
  const unsigned = cleaned.replace(/-/g, '');
  const firstDot = unsigned.indexOf('.');
  const normalized =
    firstDot === -1
      ? unsigned
      : unsigned.slice(0, firstDot + 1) + unsigned.slice(firstDot + 1).replace(/\./g, '');
  return (isNegative ? '-' : '') + normalized;
}

function getEffectiveUnitPrice(purchasePrice: string, discountPercent: string): number | null {
  const pStr = purchasePrice.trim();
  if (!pStr || pStr === '-') return null;
  const p = Number(pStr);
  if (!Number.isFinite(p)) return null;
  const dStr = discountPercent.trim();
  const d = dStr ? Number(dStr) : 0;
  const validDiscount = Number.isFinite(d) && d >= 0 && d <= 100 ? d : 0;
  return p * (1 - validDiscount / 100);
}

function getNumericQty(purchaseQuantity: string): number {
  const qStr = purchaseQuantity.trim();
  if (!qStr || qStr === '-') return 1;
  const q = Number(qStr);
  return Number.isFinite(q) && q > 0 ? q : 1;
}

function computePricingFromSellingPrice(
  purchasePrice: string,
  sellingPrice: string,
  purchaseQuantity = '1',
  discountPercent = '0'
): {
  sellingPricePercent: string;
  profitAmount: string;
  profitPercent: string;
  profitPerUnitAmount: string;
  profitPerUnitPercent: string;
} {
  const effUnit = getEffectiveUnitPrice(purchasePrice, discountPercent);
  const sStr = sellingPrice.trim();
  if (effUnit === null || !sStr || sStr === '-') {
    return {
      sellingPricePercent: '',
      profitAmount: '',
      profitPercent: '',
      profitPerUnitAmount: '',
      profitPerUnitPercent: '',
    };
  }
  const s = Number(sStr);
  if (!Number.isFinite(s)) {
    return {
      sellingPricePercent: '',
      profitAmount: '',
      profitPercent: '',
      profitPerUnitAmount: '',
      profitPerUnitPercent: '',
    };
  }
  const qty = getNumericQty(purchaseQuantity);
  const profitPerUnit = s - effUnit;
  const totalProfit = profitPerUnit * qty;
  const pct = effUnit > 0 ? roundTwo((profitPerUnit / effUnit) * 100) : '';
  return {
    sellingPricePercent: effUnit > 0 ? roundTwo((s / effUnit) * 100) : '',
    profitAmount: roundTwo(totalProfit),
    profitPercent: pct,
    profitPerUnitAmount: roundTwo(profitPerUnit),
    profitPerUnitPercent: pct,
  };
}

function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function computeProfit(sellingPrice: string, purchasePrice: string): string {
  const s = sellingPrice.trim();
  const p = purchasePrice.trim();
  if (!s || !p) return '';
  if (s === '-' || p === '-') return '-';
  const sellNum = Number(s);
  const buyNum = Number(p);
  if (!Number.isFinite(sellNum) || !Number.isFinite(buyNum)) return '';
  const diff = Math.round((sellNum - buyNum) * 100) / 100;
  return String(diff);
}

function sanitizePercentage(value: string): string {
  const cleaned = value.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  const normalized =
    firstDot === -1
      ? cleaned
      : cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
  if (!normalized) return '';
  const num = Number(normalized);
  if (Number.isFinite(num) && num > 100) return '100';
  return normalized;
}

function computePriceAfterDiscount(totalBeforeDiscount: number, discountPercent: string): string {
  const trimmed = discountPercent.trim();
  if (!trimmed) return '';
  const pct = Number(trimmed);
  if (!Number.isFinite(pct) || pct < 0 || pct > 100) return '';
  const after = Math.round(totalBeforeDiscount * (1 - pct / 100) * 100) / 100;
  return String(after);
}

function sanitizeNumericOrHyphen(value: string): string {
  const trimmed = value.trim();
  if (/^-+$/.test(trimmed)) return '-';
  return value.replace(/[^0-9]/g, '');
}

function isValidNumericOrHyphen(value: string): boolean {
  return value === '-' || /^[0-9]+$/.test(value);
}

function sanitizeDecimalOrHyphen(value: string): string {
  const trimmed = value.trim();
  if (/^-+$/.test(trimmed)) return '-';
  const cleaned = value.replace(/[^0-9.]/g, '');
  const firstDot = cleaned.indexOf('.');
  if (firstDot === -1) return cleaned;
  return cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
}

function isValidDecimalOrHyphen(value: string): boolean {
  return value === '-' || /^[0-9]+(\.[0-9]+)?$/.test(value);
}

function computeTotalCost(unitPrice: string, purchaseQuantity: string): string {
  const p = unitPrice.trim();
  const q = purchaseQuantity.trim();
  if (!p || !q) return '';
  if (p === '-' || q === '-') return '-';
  const priceNum = Number(p);
  const qtyNum = Number(q);
  if (!Number.isFinite(priceNum) || !Number.isFinite(qtyNum)) return '';
  const total = Math.round(priceNum * qtyNum * 100) / 100;
  return String(total);
}

function formatExcelCell(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  return trimmed ? trimmed : '-';
}

function formatPercentCell(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || trimmed === '-') return '-';
  return trimmed.endsWith('%') ? trimmed : `${trimmed}%`;
}

function formatTakaCell(value: string | undefined): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed || trimmed === '-') return '-';
  return trimmed.startsWith('৳') ? trimmed : `৳ ${trimmed}`;
}

function normalizeExtraFieldsSignature(fields: CustomField[]): string {
  return fields
    .map((f) => `${f.name.trim().toLowerCase()}=${f.value.trim().toLowerCase()}`)
    .filter((entry) => entry !== '=')
    .sort()
    .join('|');
}

function isSameDealerDetails(
  a: { dealerName: string; phoneNumber: string; company: string; extraFields: CustomField[] },
  b: { dealerName: string; phoneNumber: string; company: string; extraFields: CustomField[] }
): boolean {
  return (
    a.dealerName.trim().toLowerCase() === b.dealerName.trim().toLowerCase() &&
    a.phoneNumber.trim().toLowerCase() === b.phoneNumber.trim().toLowerCase() &&
    a.company.trim().toLowerCase() === b.company.trim().toLowerCase() &&
    normalizeExtraFieldsSignature(a.extraFields) === normalizeExtraFieldsSignature(b.extraFields)
  );
}

function isSameProductDetails(
  a: {
    productName: string;
    size: string;
    color: string;
    price: string;
    purchaseQuantity: string;
    sellingPrice: string;
    date: string;
    extraFields: CustomField[];
  },
  b: {
    productName: string;
    size: string;
    color: string;
    price: string;
    purchaseQuantity: string;
    sellingPrice: string;
    date: string;
    extraFields: CustomField[];
  }
): boolean {
  return (
    a.productName.trim().toLowerCase() === b.productName.trim().toLowerCase() &&
    a.size.trim().toLowerCase() === b.size.trim().toLowerCase() &&
    a.color.trim().toLowerCase() === b.color.trim().toLowerCase() &&
    a.price.trim().toLowerCase() === b.price.trim().toLowerCase() &&
    a.purchaseQuantity.trim().toLowerCase() === b.purchaseQuantity.trim().toLowerCase() &&
    a.sellingPrice.trim().toLowerCase() === b.sellingPrice.trim().toLowerCase() &&
    a.date.trim().toLowerCase() === b.date.trim().toLowerCase() &&
    normalizeExtraFieldsSignature(a.extraFields) === normalizeExtraFieldsSignature(b.extraFields)
  );
}

function isSameToBePurchasedDetails(
  a: {
    productName: string;
    size: string;
    color: string;
    date: string;
    extraFields: CustomField[];
  },
  b: {
    productName: string;
    size: string;
    color: string;
    date: string;
    extraFields: CustomField[];
  }
): boolean {
  return (
    a.productName.trim().toLowerCase() === b.productName.trim().toLowerCase() &&
    a.size.trim().toLowerCase() === b.size.trim().toLowerCase() &&
    a.color.trim().toLowerCase() === b.color.trim().toLowerCase() &&
    a.date.trim().toLowerCase() === b.date.trim().toLowerCase() &&
    normalizeExtraFieldsSignature(a.extraFields) === normalizeExtraFieldsSignature(b.extraFields)
  );
}

function loadProducts(): Product[] {
  try {
    const raw = localStorage.getItem(PRODUCTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const migrated: Product[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const record = item as Record<string, unknown>;
      if (typeof record.productName === 'string') {
        const loadedPrice = typeof record.price === 'string' ? record.price : '';
        const loadedPurchaseQty =
          typeof record.purchaseQuantity === 'string' && record.purchaseQuantity.trim()
            ? record.purchaseQuantity
            : typeof record.quantity === 'string'
              ? record.quantity
              : '';
        const loadedTotalCost =
          typeof record.totalCost === 'string'
            ? record.totalCost
            : computeTotalCost(loadedPrice, loadedPurchaseQty);
        const loadedDiscountPercent =
          typeof record.discountPercent === 'string' ? record.discountPercent : '';
        const loadedSellingPrice =
          typeof record.sellingPrice === 'string' ? record.sellingPrice : '';
        const derived = computePricingFromSellingPrice(
          loadedPrice,
          loadedSellingPrice,
          loadedPurchaseQty,
          loadedDiscountPercent || '0'
        );
        const loadedProfit =
          typeof record.profit === 'string' && record.profit.trim()
            ? record.profit
            : derived.profitAmount || computeProfit(loadedSellingPrice, loadedPrice);
        const loadedProfitPercent =
          typeof record.profitPercent === 'string' && record.profitPercent.trim()
            ? record.profitPercent
            : derived.profitPercent;
        const loadedProfitPerUnit =
          typeof record.profitPerUnit === 'string' && record.profitPerUnit.trim()
            ? record.profitPerUnit
            : derived.profitPerUnitAmount;
        const pNum = Number(loadedPrice.trim());
        const dNum = Number(loadedDiscountPercent.trim());
        const totalNum = Number(loadedTotalCost.trim());
        const loadedDiscountPerUnit =
          typeof record.discountPerUnit === 'string' && record.discountPerUnit.trim()
            ? record.discountPerUnit
            : loadedDiscountPercent.trim() && Number.isFinite(pNum) && Number.isFinite(dNum)
              ? roundTwo((pNum * dNum) / 100)
              : '';
        const loadedPriceAfterDiscount =
          typeof record.priceAfterDiscount === 'string' && record.priceAfterDiscount.trim()
            ? record.priceAfterDiscount
            : loadedDiscountPercent.trim() && Number.isFinite(totalNum) && Number.isFinite(dNum)
              ? computePriceAfterDiscount(totalNum, loadedDiscountPercent)
              : '';
        const loadedDate = typeof record.date === 'string' ? record.date : '';
        migrated.push({
          id: typeof record.id === 'string' ? record.id : String(Date.now()),
          productName: record.productName,
          size: typeof record.size === 'string' ? record.size : '',
          color: typeof record.color === 'string' ? record.color : '',
          price: loadedPrice,
          purchaseQuantity: loadedPurchaseQty,
          totalCost: loadedTotalCost,
          discountPercent: loadedDiscountPercent,
          discountPerUnit: loadedDiscountPerUnit,
          priceAfterDiscount: loadedPriceAfterDiscount,
          sellingPrice: loadedSellingPrice,
          profit: loadedProfit,
          profitPercent: loadedProfitPercent,
          profitPerUnit: loadedProfitPerUnit,
          date: loadedDate,
          extraFields: Array.isArray(record.extraFields)
            ? (record.extraFields as CustomField[])
            : [],
          dealerId: typeof record.dealerId === 'string' ? record.dealerId : undefined,
          dealerName: typeof record.dealerName === 'string' ? record.dealerName : undefined,
          dealerPhone: typeof record.dealerPhone === 'string' ? record.dealerPhone : undefined,
          dealerCompany:
            typeof record.dealerCompany === 'string' ? record.dealerCompany : undefined,
          createdAt:
            typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
        });
      } else if (Array.isArray(record.fields)) {
        const legacyFields = record.fields as CustomField[];
        const getLegacy = (key: string) =>
          legacyFields.find((f) => f.name.trim().toLowerCase() === key)?.value ?? '';
        const reserved = new Set([
          'name',
          'product name',
          'in stock',
          'quantity',
          'size',
          'color',
          'price',
          'unit price',
          'purchase price',
          'purchase quantity',
          'total cost',
          'selling price',
          'profit',
          'date',
        ]);
        const extras = legacyFields.filter(
          (f) => !reserved.has(f.name.trim().toLowerCase())
        );
        const legacyPrice =
          getLegacy('purchase price') || getLegacy('unit price') || getLegacy('price');
        const legacyPurchaseQty = sanitizeNumericOrHyphen(
          getLegacy('purchase quantity') || getLegacy('quantity') || getLegacy('in stock')
        );
        const legacySellingPrice = getLegacy('selling price');
        const legacyDerived = computePricingFromSellingPrice(
          legacyPrice,
          legacySellingPrice,
          legacyPurchaseQty,
          '0'
        );
        migrated.push({
          id: typeof record.id === 'string' ? record.id : String(Date.now()),
          productName: getLegacy('product name') || getLegacy('name'),
          size: getLegacy('size'),
          color: getLegacy('color'),
          price: legacyPrice,
          purchaseQuantity: legacyPurchaseQty,
          totalCost:
            getLegacy('total cost') || computeTotalCost(legacyPrice, legacyPurchaseQty),
          discountPercent: '',
          discountPerUnit: '',
          priceAfterDiscount: '',
          sellingPrice: legacySellingPrice,
          profit: getLegacy('profit') || legacyDerived.profitAmount,
          profitPercent: legacyDerived.profitPercent,
          profitPerUnit: legacyDerived.profitPerUnitAmount,
          date: getLegacy('date'),
          extraFields: extras,
          createdAt:
            typeof record.createdAt === 'string' ? record.createdAt : new Date().toISOString(),
        });
      }
    }
    return migrated;
  } catch {
    return [];
  }
}

function loadToBePurchased(): ToBePurchasedItem[] {
  try {
    const raw = localStorage.getItem(TO_BE_PURCHASED_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map((item) => ({
        id: typeof item.id === 'string' ? item.id : String(Date.now()),
        productName: typeof item.productName === 'string' ? item.productName : '',
        size: typeof item.size === 'string' ? item.size : '',
        color: typeof item.color === 'string' ? item.color : '',
        date: typeof item.date === 'string' ? item.date : '',
        status: item.status === 'purchased' ? 'purchased' : 'pending',
        extraFields: Array.isArray(item.extraFields) ? (item.extraFields as CustomField[]) : [],
        createdAt:
          typeof item.createdAt === 'string' ? item.createdAt : new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

function loadInvoices(): PurchaseInvoice[] {
  try {
    const raw = localStorage.getItem(INVOICES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PurchaseInvoice[]) : [];
  } catch {
    return [];
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildInvoiceDocumentHtml(invoice: PurchaseInvoice): string {
  const dealerExtrasHtml = invoice.dealer.extraFields
    .filter((f) => f.name.trim() || f.value.trim())
    .map(
      (f) =>
        `<div><span class="label">${escapeHtml(f.name || 'Detail')}:</span> ${escapeHtml(
          f.value || '-'
        )}</div>`
    )
    .join('');

  const dateExtrasHtml = invoice.dateExtraFields
    .filter((f) => f.name.trim() || f.value.trim())
    .map(
      (f) =>
        `<div><span class="label">${escapeHtml(f.name || 'Detail')}:</span> ${escapeHtml(
          f.value || '-'
        )}</div>`
    )
    .join('');

  const rowsHtml = invoice.items
    .map((item, idx) => {
      const extras = item.extraFields
        .filter((f) => f.name.trim() || f.value.trim())
        .map((f) => `${escapeHtml(f.name || 'Extra')}: ${escapeHtml(f.value || '-')}`)
        .join(' | ');
      return `<tr>
        <td class="num">${idx + 1}</td>
        <td>
          <strong>${escapeHtml(item.productName)}</strong>
          ${extras ? `<div class="sub">${extras}</div>` : ''}
        </td>
        <td>${escapeHtml(formatExcelCell(item.size))}</td>
        <td>${escapeHtml(formatExcelCell(item.color))}</td>
        <td>${escapeHtml(formatTakaCell(item.purchasePrice))}</td>
        <td>${escapeHtml(formatExcelCell(item.purchaseQuantity))}</td>
        <td class="right"><strong>${escapeHtml(formatTakaCell(item.totalCost))}</strong></td>
      </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Invoice ${escapeHtml(invoice.invoiceNumber)} - Axelon</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; padding: 32px; background: #ffffff; }
    .invoice { max-width: 780px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0f172a; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-box { width: 34px; height: 34px; border-radius: 8px; background: linear-gradient(135deg, #0c234b, #1d4ed8, #38bdf8); color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; }
    .brand-name { font-size: 24px; font-weight: 800; letter-spacing: -0.03em; }
    .meta { text-align: right; font-size: 13px; color: #475569; line-height: 1.6; }
    .meta strong { color: #0f172a; font-size: 15px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 22px; font-size: 13px; line-height: 1.6; }
    .box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; }
    .box h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 8px; }
    .label { color: #64748b; font-weight: 500; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; font-size: 13px; }
    th, td { padding: 10px 12px; border: 1px solid #e2e8f0; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    td.num, th.num { text-align: center; width: 42px; }
    td.right, th.right { text-align: right; }
    .sub { font-size: 11px; color: #64748b; margin-top: 3px; }
    .totals { margin-left: auto; width: 290px; font-size: 14px; }
    .total-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
    .total-row.final { border-bottom: none; border-top: 2px solid #0f172a; margin-top: 6px; padding-top: 10px; font-size: 16px; font-weight: 700; }
    @media print { body { padding: 0; } .invoice { border: none; } }
  </style>
</head>
<body>
  <div class="invoice">
    <div class="header">
      <div class="brand">
        <div class="brand-box">A</div>
        <div class="brand-name">Axelon</div>
      </div>
      <div class="meta">
        <div><strong>PURCHASE INVOICE</strong></div>
        <div>Invoice No: <strong>${escapeHtml(invoice.invoiceNumber)}</strong></div>
        <div>Date: ${escapeHtml(formatExcelCell(invoice.date))}</div>
      </div>
    </div>

    <div class="grid">
      <div class="box">
        <h3>Dealer Information</h3>
        <div><span class="label">Dealer Name:</span> ${escapeHtml(formatExcelCell(invoice.dealer.dealerName))}</div>
        <div><span class="label">Phone:</span> ${escapeHtml(formatExcelCell(invoice.dealer.phoneNumber))}</div>
        <div><span class="label">Company:</span> ${escapeHtml(formatExcelCell(invoice.dealer.company))}</div>
        ${dealerExtrasHtml}
      </div>
      <div class="box">
        <h3>Purchase Details</h3>
        <div><span class="label">Purchase Date:</span> ${escapeHtml(formatExcelCell(invoice.date))}</div>
        <div><span class="label">Total Items:</span> ${invoice.items.length}</div>
        ${dateExtrasHtml}
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Product</th>
          <th>Size</th>
          <th>Color</th>
          <th>Purchase Price</th>
          <th>Qty</th>
          <th class="right">Total Cost</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
    </table>

    <div class="totals">
      <div class="total-row"><span>Total Price</span><span>${escapeHtml(formatTakaCell(invoice.totalPrice))}</span></div>
      <div class="total-row"><span>Discount</span><span>${escapeHtml(invoice.discountPercent)}%</span></div>
      <div class="total-row"><span>Discount Per Unit</span><span>${escapeHtml(formatTakaCell(invoice.discountPerUnit))}</span></div>
      <div class="total-row final"><span>Price After Discount</span><span>${escapeHtml(formatTakaCell(invoice.priceAfterDiscount))}</span></div>
    </div>
  </div>
</body>
</html>`;
}

function printInvoiceDocument(invoice: PurchaseInvoice): void {
  const html = buildInvoiceDocumentHtml(invoice);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 1000);
  }, 150);
}

function downloadInvoiceDocument(invoice: PurchaseInvoice): void {
  const html = buildInvoiceDocumentHtml(invoice);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${invoice.invoiceNumber}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function loadDealers(): Dealer[] {
  try {
    const raw = localStorage.getItem(DEALERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Dealer[]) : [];
  } catch {
    return [];
  }
}

function loadAdminAccount(): AdminAccount {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return DEFAULT_ADMIN_ACCOUNT;
    const parsed = JSON.parse(raw) as Partial<AdminAccount>;
    return {
      name: typeof parsed.name === 'string' ? parsed.name : DEFAULT_ADMIN_ACCOUNT.name,
      email: typeof parsed.email === 'string' ? parsed.email : DEFAULT_ADMIN_ACCOUNT.email,
      phone: typeof parsed.phone === 'string' ? parsed.phone : DEFAULT_ADMIN_ACCOUNT.phone,
      password:
        typeof parsed.password === 'string' ? parsed.password : DEFAULT_ADMIN_ACCOUNT.password,
      role: 'admin',
    };
  } catch {
    return DEFAULT_ADMIN_ACCOUNT;
  }
}

function loadStaffAccounts(): StaffAccount[] {
  try {
    const raw = localStorage.getItem(STAFF_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StaffAccount[]) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [language, setLanguage] = useState<'EN' | 'BN'>('EN');
  const [darkMode, setDarkMode] = useState(false);
  const [adminAccount, setAdminAccount] = useState<AdminAccount>(loadAdminAccount);
  const [staffAccounts, setStaffAccounts] = useState<StaffAccount[]>(loadStaffAccounts);
  const [products, setProducts] = useState<Product[]>(loadProducts);
  const [dealers, setDealers] = useState<Dealer[]>(loadDealers);
  const [toBePurchasedItems, setToBePurchasedItems] = useState<ToBePurchasedItem[]>(
    loadToBePurchased
  );
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>(loadInvoices);
  const [invoicesAction, setInvoicesAction] = useState<'delete' | null>(null);
  const [congratsInvoice, setCongratsInvoice] = useState<PurchaseInvoice | null>(null);
  const [activeInvoicePopup, setActiveInvoicePopup] = useState<PurchaseInvoice | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTH_STORAGE_KEY);
      if (!saved) return false;
      const parsed = JSON.parse(saved) as { role?: string };
      return parsed.role === 'admin';
    } catch {
      return false;
    }
  });

  // Navigation state
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activePage, setActivePage] = useState<
    'home' | 'analytics' | 'products' | 'purchase' | 'staff' | 'settings'
  >('home');
  const [activePurchaseTab, setActivePurchaseTab] = useState<
    'purchase-form' | 'dealer' | 'invoices' | null
  >(null);
  const [dealerAction, setDealerAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [dealerName, setDealerName] = useState('');
  const [dealerPhone, setDealerPhone] = useState('');
  const [dealerCompany, setDealerCompany] = useState('');
  const [dealerExtraFields, setDealerExtraFields] = useState<CustomField[]>([]);
  const [dealerError, setDealerError] = useState('');
  const [dealerMessage, setDealerMessage] = useState('');
  const [editingDealerId, setEditingDealerId] = useState<string | null>(null);
  const [editDealerName, setEditDealerName] = useState('');
  const [editDealerPhone, setEditDealerPhone] = useState('');
  const [editDealerCompany, setEditDealerCompany] = useState('');
  const [editDealerExtraFields, setEditDealerExtraFields] = useState<CustomField[]>([]);
  const [editDealerError, setEditDealerError] = useState('');

  // Purchase Form — Section 1 (Dealer) state
  const [purchaseDealerId, setPurchaseDealerId] = useState('');
  const [purchaseDealerName, setPurchaseDealerName] = useState('');
  const [purchaseDealerPhone, setPurchaseDealerPhone] = useState('');
  const [purchaseDealerCompany, setPurchaseDealerCompany] = useState('');
  const [purchaseDealerExtraFields, setPurchaseDealerExtraFields] = useState<CustomField[]>([]);
  const [purchaseDealerError, setPurchaseDealerError] = useState('');
  const [purchaseDealerMessage, setPurchaseDealerMessage] = useState('');

  // Purchase Form — Section 2 (Multiple Products), Section 3 (Pricing & Profit), Section 4 (Date), Section 5 (Discount)
  const [purchaseProductEntries, setPurchaseProductEntries] = useState<PurchaseProductEntry[]>(() => [
    createEmptyPurchaseProductEntry(),
  ]);
  const [purchasePricingExtraFields, setPurchasePricingExtraFields] = useState<CustomField[]>([]);
  const [purchaseDate, setPurchaseDate] = useState<string>(getTodayDateString);
  const [purchaseDateExtraFields, setPurchaseDateExtraFields] = useState<CustomField[]>([]);
  const [purchaseDateError, setPurchaseDateError] = useState('');
  const [purchaseDiscount, setPurchaseDiscount] = useState('');
  const [purchaseDiscountError, setPurchaseDiscountError] = useState('');
  const [purchaseFormError, setPurchaseFormError] = useState('');
  const [purchaseFormMessage, setPurchaseFormMessage] = useState('');

  // Products page state
  const [activeProductsTab, setActiveProductsTab] = useState<
    'all-products' | 'to-be-purchased' | 'to-be-purchased-list' | null
  >(null);
  const [allProductsAction, setAllProductsAction] = useState<'edit' | 'delete' | null>(null);
  const [toBePurchasedAction, setToBePurchasedAction] = useState<'add' | 'edit' | 'delete' | null>(
    null
  );
  const [toBePurchasedListAction, setToBePurchasedListAction] = useState<'edit' | 'delete' | null>(
    null
  );
  const [tbpName, setTbpName] = useState('');
  const [tbpSize, setTbpSize] = useState('');
  const [tbpColor, setTbpColor] = useState('');
  const [tbpDate, setTbpDate] = useState<string>(getTodayDateString);
  const [tbpExtraFields, setTbpExtraFields] = useState<CustomField[]>([]);
  const [tbpError, setTbpError] = useState('');
  const [tbpMessage, setTbpMessage] = useState('');
  const [editingTbpId, setEditingTbpId] = useState<string | null>(null);
  const [editTbpName, setEditTbpName] = useState('');
  const [editTbpSize, setEditTbpSize] = useState('');
  const [editTbpColor, setEditTbpColor] = useState('');
  const [editTbpDate, setEditTbpDate] = useState('');
  const [editTbpExtraFields, setEditTbpExtraFields] = useState<CustomField[]>([]);
  const [editTbpError, setEditTbpError] = useState('');

  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editProductName, setEditProductName] = useState('');
  const [editProductSize, setEditProductSize] = useState('');
  const [editProductColor, setEditProductColor] = useState('');
  const [editProductPrice, setEditProductPrice] = useState('');
  const [editProductPurchaseQty, setEditProductPurchaseQty] = useState('');
  const [editProductDiscount, setEditProductDiscount] = useState('');
  const [editProductSellingPrice, setEditProductSellingPrice] = useState('');
  const [editProductDate, setEditProductDate] = useState('');
  const [editProductExtraFields, setEditProductExtraFields] = useState<CustomField[]>([]);
  const [editProductError, setEditProductError] = useState('');
  const [activeSettingsTab, setActiveSettingsTab] = useState<'my-account' | null>(null);
  const [activeStaffTab, setActiveStaffTab] = useState<'create-staff' | null>(null);

  // Sign-in & recovery form state
  const [authMode, setAuthMode] = useState<'signin' | 'forgot'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [authNotice, setAuthNotice] = useState('');

  const [recoveryIdentifier, setRecoveryIdentifier] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);

  // My Account edit form state
  const [editName, setEditName] = useState(adminAccount.name);
  const [editEmail, setEditEmail] = useState(adminAccount.email);
  const [editPhone, setEditPhone] = useState(adminAccount.phone);
  const [editPassword, setEditPassword] = useState(adminAccount.password);
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');

  // Create Staff form state
  const [staffName, setStaffName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [showStaffPassword, setShowStaffPassword] = useState(false);
  const [staffError, setStaffError] = useState('');
  const [staffMessage, setStaffMessage] = useState('');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', darkMode ? 'dark' : 'light');
  }, [darkMode]);

  useEffect(() => {
    if (
      !editingDealerId &&
      !editingProductId &&
      !editingTbpId &&
      !congratsInvoice &&
      !activeInvoicePopup &&
      !mobileNavOpen
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (activeInvoicePopup) {
          setActiveInvoicePopup(null);
        }
        if (congratsInvoice) {
          setCongratsInvoice(null);
        }
        if (editingDealerId) {
          setEditingDealerId(null);
          setEditDealerError('');
        }
        if (editingProductId) {
          setEditingProductId(null);
          setEditProductError('');
        }
        if (editingTbpId) {
          setEditingTbpId(null);
          setEditTbpError('');
        }
        if (mobileNavOpen) {
          setMobileNavOpen(false);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    editingDealerId,
    editingProductId,
    editingTbpId,
    congratsInvoice,
    activeInvoicePopup,
    mobileNavOpen,
  ]);

  const handleSignIn = (e: FormEvent) => {
    e.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (
      normalizedEmail === adminAccount.email.trim().toLowerCase() &&
      password === adminAccount.password
    ) {
      localStorage.setItem(
        AUTH_STORAGE_KEY,
        JSON.stringify({
          name: adminAccount.name,
          email: adminAccount.email,
          role: adminAccount.role,
        })
      );
      setIsAuthenticated(true);
      setActivePage('home');
      setActivePurchaseTab(null);
      setDealerAction(null);
      setActiveSettingsTab(null);
      setActiveStaffTab(null);
      setError('');
      setAuthNotice('');
      setPassword('');
    } else {
      setError('Invalid email or password. Admin access only.');
      setAuthNotice('');
    }
  };

  const handleOpenForgot = () => {
    setAuthMode('forgot');
    setError('');
    setAuthNotice('');
    setRecoveryIdentifier('');
    setNewEmail('');
    setNewPassword('');
    setConfirmPassword('');
    setShowNewPassword(false);
  };

  const handleResetCredentials = (e: FormEvent) => {
    e.preventDefault();
    const input = recoveryIdentifier.trim().toLowerCase();
    const matchesName = input === adminAccount.name.trim().toLowerCase();
    const matchesEmail = input === adminAccount.email.trim().toLowerCase();
    const matchesPhone =
      adminAccount.phone.trim() !== '' && input === adminAccount.phone.trim().toLowerCase();

    if (!matchesName && !matchesEmail && !matchesPhone) {
      setError('Could not verify admin identity. Enter your admin Name, Email, or Phone Number.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const updated: AdminAccount = {
      ...adminAccount,
      email: newEmail.trim() ? newEmail.trim() : adminAccount.email,
      password: newPassword,
    };

    setAdminAccount(updated);
    localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updated));
    setEmail(updated.email);
    setPassword('');
    setError('');
    setAuthMode('signin');
    setAuthNotice('Password updated. You can now sign in.');
  };

  const handleSignOut = () => {
    localStorage.removeItem(AUTH_STORAGE_KEY);
    setIsAuthenticated(false);
    setActivePage('home');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setAuthMode('signin');
    setEmail('');
    setPassword('');
    setError('');
    setAuthNotice('');
  };

  const handleGoHome = () => {
    setActivePage('home');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setSaveMessage('');
    setStaffError('');
    setStaffMessage('');
  };

  const handleOpenAnalytics = () => {
    setActivePage('analytics');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenProducts = () => {
    setActivePage('products');
    setActiveProductsTab(null);
    setAllProductsAction(null);
    setToBePurchasedAction(null);
    setToBePurchasedListAction(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingProductId(null);
    setEditProductError('');
    setEditingTbpId(null);
    setEditTbpError('');
    setTbpError('');
    setTbpMessage('');
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenPurchase = () => {
    setActivePage('purchase');
    setActivePurchaseTab(null);
    setDealerAction(null);
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('');
    setEditingDealerId(null);
    setEditDealerError('');
    setEditingProductId(null);
    setEditProductError('');
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseProductEntries((prev) => prev.map((entry) => ({ ...entry, error: '', message: '' })));
    setPurchaseDiscountError('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    setActiveProductsTab(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenPurchaseFormTab = () => {
    setActivePurchaseTab('purchase-form');
    setDealerAction(null);
    setEditingDealerId(null);
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseDiscountError('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (purchaseDealerId) {
      const latestDealer = dealers.find((d) => d.id === purchaseDealerId);
      if (latestDealer) {
        setPurchaseDealerName(latestDealer.dealerName);
        setPurchaseDealerPhone(latestDealer.phoneNumber);
        setPurchaseDealerCompany(latestDealer.company);
        setPurchaseDealerExtraFields(latestDealer.extraFields.map((f) => ({ ...f })));
      } else {
        setPurchaseDealerId('');
      }
    }
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        if (!entry.productId) return { ...entry, error: '', message: '' };
        const latestProduct = products.find((p) => p.id === entry.productId);
        if (!latestProduct) return { ...entry, productId: '', error: '', message: '' };
        return {
          ...entry,
          productName: latestProduct.productName,
          size: latestProduct.size,
          color: latestProduct.color,
          price: latestProduct.price,
          purchaseQuantity: latestProduct.purchaseQuantity,
          sellingPrice: latestProduct.sellingPrice,
          extraFields: latestProduct.extraFields.map((f) => ({ ...f })),
          error: '',
          message: '',
        };
      })
    );
    setPurchaseDateError('');
  };

  const handleSelectPurchaseDealer = (selectedId: string) => {
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (!selectedId) {
      setPurchaseDealerId('');
      setPurchaseDealerName('');
      setPurchaseDealerPhone('');
      setPurchaseDealerCompany('');
      setPurchaseDealerExtraFields([]);
      return;
    }

    const found = dealers.find((d) => d.id === selectedId);
    if (!found) return;
    setPurchaseDealerId(found.id);
    setPurchaseDealerName(found.dealerName);
    setPurchaseDealerPhone(found.phoneNumber);
    setPurchaseDealerCompany(found.company);
    setPurchaseDealerExtraFields(found.extraFields.map((f) => ({ ...f })));
  };

  const handleAddPurchaseDealerExtraField = () => {
    setPurchaseDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemovePurchaseDealerExtraField = (id: string) => {
    setPurchaseDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handlePurchaseDealerExtraFieldChange = (
    id: string,
    key: 'name' | 'value',
    val: string
  ) => {
    setPurchaseDealerExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setPurchaseDealerError('');
    setPurchaseDealerMessage('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const upsertPurchaseDealer = (): { dealer: Dealer; isUpdate: boolean } | null => {
    const cleanName = purchaseDealerName.trim();
    const cleanPhone = purchaseDealerPhone.trim();
    const cleanCompany = purchaseDealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setPurchaseDealerError('Dealer Name, Phone Number, and Company Name are required.');
      setPurchaseDealerMessage('');
      return null;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setPurchaseDealerError('Phone Number must contain numbers only (or "-" if none).');
      setPurchaseDealerMessage('');
      return null;
    }

    const cleanedExtraFields = purchaseDealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const existing = purchaseDealerId ? dealers.find((d) => d.id === purchaseDealerId) : undefined;

    const duplicateDealer = dealers.some(
      (d) =>
        d.id !== existing?.id &&
        isSameDealerDetails(d, {
          dealerName: cleanName,
          phoneNumber: cleanPhone,
          company: cleanCompany,
          extraFields: cleanedExtraFields,
        })
    );
    if (duplicateDealer) {
      setPurchaseDealerError('Warning: A dealer with the exact same details already exists.');
      setPurchaseDealerMessage('');
      return null;
    }

    if (existing) {
      const updatedDealer: Dealer = {
        ...existing,
        dealerName: cleanName,
        phoneNumber: cleanPhone,
        company: cleanCompany,
        extraFields: cleanedExtraFields,
      };
      const next = dealers.map((d) => (d.id === existing.id ? updatedDealer : d));
      setDealers(next);
      localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
      setPurchaseDealerName(cleanName);
      setPurchaseDealerPhone(cleanPhone);
      setPurchaseDealerCompany(cleanCompany);
      setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
      setPurchaseDealerError('');
      return { dealer: updatedDealer, isUpdate: true };
    }

    const newDealer: Dealer = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      dealerName: cleanName,
      phoneNumber: cleanPhone,
      company: cleanCompany,
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };
    const next = [...dealers, newDealer];
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    setPurchaseDealerId(newDealer.id);
    setPurchaseDealerName(cleanName);
    setPurchaseDealerPhone(cleanPhone);
    setPurchaseDealerCompany(cleanCompany);
    setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    setPurchaseDealerError('');
    return { dealer: newDealer, isUpdate: false };
  };

  // Purchase Form — Section 2 (Multiple Products) handlers
  const handleAddPurchaseProductEntry = () => {
    setPurchaseProductEntries((prev) => [...prev, createEmptyPurchaseProductEntry()]);
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemovePurchaseProductEntry = (entryId: string) => {
    setPurchaseProductEntries((prev) =>
      prev.length > 1 ? prev.filter((e) => e.entryId !== entryId) : prev
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleSelectPurchaseProduct = (entryId: string, selectedId: string) => {
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (!selectedId) {
      setPurchaseProductEntries((prev) =>
        prev.map((entry) =>
          entry.entryId === entryId
            ? {
              ...entry,
              productId: '',
              requiredProductId: '',
              productName: '',
              size: '',
              color: '',
              price: '',
              purchaseQuantity: '',
              sellingPrice: '',
              sellingPricePercent: '',
              profitAmount: '',
              profitPercent: '',
              extraFields: [],
              error: '',
              message: '',
            }
            : entry
        )
      );
      return;
    }

    const found = products.find((p) => p.id === selectedId);
    if (!found) return;
    const derived = computePricingFromSellingPrice(
      found.price,
      found.sellingPrice,
      found.purchaseQuantity,
      purchaseDiscount
    );
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.entryId === entryId
          ? {
            ...entry,
            productId: found.id,
            requiredProductId: '',
            productName: found.productName,
            size: found.size,
            color: found.color,
            price: found.price,
            purchaseQuantity: found.purchaseQuantity,
            sellingPrice: found.sellingPrice,
            sellingPricePercent: derived.sellingPricePercent,
            profitAmount: derived.profitAmount,
            profitPercent: derived.profitPercent,
            extraFields: found.extraFields.map((f) => ({ ...f })),
            error: '',
            message: '',
          }
          : entry
      )
    );
  };

  const handleSelectRequiredProduct = (entryId: string, selectedId: string) => {
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    if (!selectedId) {
      setPurchaseProductEntries((prev) =>
        prev.map((entry) =>
          entry.entryId === entryId
            ? {
              ...entry,
              requiredProductId: '',
              productName: '',
              size: '',
              color: '',
              extraFields: [],
              error: '',
              message: '',
            }
            : entry
        )
      );
      return;
    }

    const found = toBePurchasedItems.find((item) => item.id === selectedId);
    if (!found) return;
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.entryId === entryId
          ? {
            ...entry,
            productId: '',
            requiredProductId: found.id,
            productName: found.productName,
            size: found.size,
            color: found.color,
            extraFields: found.extraFields.map((f) => ({ ...f })),
            error: '',
            message: '',
          }
          : entry
      )
    );
  };

  const handleUpdatePurchaseProductField = (
    entryId: string,
    field: 'productName' | 'size' | 'color' | 'price' | 'purchaseQuantity' | 'sellingPrice',
    val: string
  ) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        if (entry.entryId !== entryId) return entry;
        if (field === 'price') {
          const derived = computePricingFromSellingPrice(
            val,
            entry.sellingPrice,
            entry.purchaseQuantity,
            purchaseDiscount
          );
          return {
            ...entry,
            price: val,
            sellingPricePercent: derived.sellingPricePercent,
            profitAmount: derived.profitAmount,
            profitPercent: derived.profitPercent,
            error: '',
            message: '',
          };
        }
        if (field === 'purchaseQuantity') {
          const derived = computePricingFromSellingPrice(
            entry.price,
            entry.sellingPrice,
            val,
            purchaseDiscount
          );
          return {
            ...entry,
            purchaseQuantity: val,
            sellingPricePercent: derived.sellingPricePercent,
            profitAmount: derived.profitAmount,
            profitPercent: derived.profitPercent,
            error: '',
            message: '',
          };
        }
        if (field === 'sellingPrice') {
          const derived = computePricingFromSellingPrice(
            entry.price,
            val,
            entry.purchaseQuantity,
            purchaseDiscount
          );
          return {
            ...entry,
            sellingPrice: val,
            sellingPricePercent: derived.sellingPricePercent,
            profitAmount: derived.profitAmount,
            profitPercent: derived.profitPercent,
            error: '',
            message: '',
          };
        }
        return { ...entry, [field]: val, error: '', message: '' };
      })
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleUpdateSellingPricePercent = (entryId: string, rawVal: string) => {
    const cleaned = sanitizeDecimalOrHyphen(rawVal);
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        if (entry.entryId !== entryId) return entry;
        const effUnit = getEffectiveUnitPrice(entry.price, purchaseDiscount);
        const pct = Number(cleaned);
        if (!cleaned || cleaned === '-' || !Number.isFinite(pct) || effUnit === null || effUnit <= 0) {
          return { ...entry, sellingPricePercent: cleaned, error: '', message: '' };
        }
        const qty = getNumericQty(entry.purchaseQuantity);
        const sell = (effUnit * pct) / 100;
        const profitPerUnit = sell - effUnit;
        const totalProfit = profitPerUnit * qty;
        return {
          ...entry,
          sellingPricePercent: cleaned,
          sellingPrice: roundTwo(sell),
          profitAmount: roundTwo(totalProfit),
          profitPercent: roundTwo((profitPerUnit / effUnit) * 100),
          error: '',
          message: '',
        };
      })
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleToggleEntryUnitMode = (
    entryId: string,
    modeKey: 'sellingPriceMode' | 'profitMode' | 'profitPerUnitMode',
    nextMode: 'taka' | 'percent'
  ) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => (entry.entryId === entryId ? { ...entry, [modeKey]: nextMode } : entry))
    );
  };

  const handleUpdatePurchaseDiscount = (rawVal: string) => {
    const cleaned = sanitizePercentage(rawVal);
    setPurchaseDiscount(cleaned);
    setPurchaseDiscountError('');
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        const derived = computePricingFromSellingPrice(
          entry.price,
          entry.sellingPrice,
          entry.purchaseQuantity,
          cleaned
        );
        return {
          ...entry,
          sellingPricePercent: derived.sellingPricePercent,
          profitAmount: derived.profitAmount,
          profitPercent: derived.profitPercent,
        };
      })
    );
  };

  const handleAddPurchaseProductExtraField = (entryId: string) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.entryId === entryId
          ? { ...entry, extraFields: [...entry.extraFields, createEmptyField()], error: '', message: '' }
          : entry
      )
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemovePurchaseProductExtraField = (entryId: string, fieldId: string) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.entryId === entryId
          ? {
            ...entry,
            extraFields: entry.extraFields.filter((f) => f.id !== fieldId),
            error: '',
            message: '',
          }
          : entry
      )
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handlePurchaseProductExtraFieldChange = (
    entryId: string,
    fieldId: string,
    key: 'name' | 'value',
    val: string
  ) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.entryId === entryId
          ? {
            ...entry,
            extraFields: entry.extraFields.map((f) =>
              f.id === fieldId ? { ...f, [key]: val } : f
            ),
            error: '',
            message: '',
          }
          : entry
      )
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const validateAndBuildProduct = (
    entry: PurchaseProductEntry,
    currentList: Product[],
    options?: {
      linkedDealer?: {
        id: string;
        dealerName: string;
        phoneNumber: string;
        company: string;
      };
      requireSellingPrice?: boolean;
      sharedDate?: string;
      sharedDiscount?: string;
      sharedExtraFields?: CustomField[];
      alwaysCreateNew?: boolean;
    }
  ): { error?: string; product?: Product; isUpdate?: boolean } => {
    const cleanName = entry.productName.trim();
    const cleanSize = entry.size.trim();
    const cleanColor = entry.color.trim();
    const cleanPrice = entry.price.trim();
    const cleanPurchaseQty = entry.purchaseQuantity.trim();
    const cleanSellingPrice = entry.sellingPrice.trim();
    const cleanDate = (options?.sharedDate ?? purchaseDate).trim();
    const cleanDiscount = (options?.sharedDiscount ?? purchaseDiscount).trim();
    const computedTotal = computeTotalCost(cleanPrice, cleanPurchaseQty);
    const derivedPricing = computePricingFromSellingPrice(
      cleanPrice,
      cleanSellingPrice,
      cleanPurchaseQty,
      cleanDiscount
    );
    const computedProfit =
      derivedPricing.profitAmount || computeProfit(cleanSellingPrice, cleanPrice);
    const priceNum = Number(cleanPrice);
    const totalNum = Number(computedTotal);
    const discNum = Number(cleanDiscount);
    const computedDiscPerUnit =
      cleanDiscount && Number.isFinite(priceNum) && Number.isFinite(discNum)
        ? roundTwo((priceNum * discNum) / 100)
        : '';
    const computedAfterDisc =
      cleanDiscount && Number.isFinite(totalNum) && Number.isFinite(discNum)
        ? computePriceAfterDiscount(totalNum, cleanDiscount)
        : '';

    if (
      !cleanName ||
      !cleanSize ||
      !cleanColor ||
      !cleanPrice ||
      !cleanPurchaseQty ||
      !computedTotal
    ) {
      return {
        error:
          'Product Name, Size, Color, Purchase Price, Purchase Quantity, and Total Cost are required.',
      };
    }

    if (!isValidDecimalOrHyphen(cleanPrice)) {
      return { error: 'Purchase Price must contain numbers only (or "-" if none).' };
    }

    if (!isValidNumericOrHyphen(cleanPurchaseQty)) {
      return { error: 'Purchase Quantity must contain numbers only (or "-" if none).' };
    }

    if (options?.requireSellingPrice) {
      if (!cleanSellingPrice) {
        return { error: 'Selling Price is required.' };
      }
      if (!isValidDecimalOrHyphen(cleanSellingPrice)) {
        return { error: 'Selling Price must contain numbers only (or "-" if none).' };
      }
    } else if (cleanSellingPrice && !isValidDecimalOrHyphen(cleanSellingPrice)) {
      return { error: 'Selling Price must contain numbers only (or "-" if none).' };
    }

    const mergedExtraFields = [
      ...entry.extraFields,
      ...(options?.sharedExtraFields ?? []),
    ]
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const existing =
      !options?.alwaysCreateNew && entry.productId
        ? currentList.find((p) => p.id === entry.productId)
        : undefined;

    const duplicateProduct = currentList.some(
      (p) =>
        p.id !== existing?.id &&
        isSameProductDetails(p, {
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          price: cleanPrice,
          purchaseQuantity: cleanPurchaseQty,
          sellingPrice: cleanSellingPrice,
          date: cleanDate,
          extraFields: mergedExtraFields,
        })
    );
    if (duplicateProduct) {
      return { error: 'Warning: A product with the exact same details already exists.' };
    }

    const linkedDealer = options?.linkedDealer;

    if (existing) {
      return {
        isUpdate: true,
        product: {
          ...existing,
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          price: cleanPrice,
          purchaseQuantity: cleanPurchaseQty,
          totalCost: computedTotal,
          discountPercent: cleanDiscount,
          discountPerUnit: computedDiscPerUnit,
          priceAfterDiscount: computedAfterDisc,
          sellingPrice: cleanSellingPrice,
          profit: computedProfit,
          profitPercent: derivedPricing.profitPercent,
          profitPerUnit: derivedPricing.profitPerUnitAmount,
          date: cleanDate,
          extraFields: mergedExtraFields,
          dealerId: linkedDealer ? linkedDealer.id : existing.dealerId,
          dealerName: linkedDealer ? linkedDealer.dealerName : existing.dealerName,
          dealerPhone: linkedDealer ? linkedDealer.phoneNumber : existing.dealerPhone,
          dealerCompany: linkedDealer ? linkedDealer.company : existing.dealerCompany,
        },
      };
    }

    return {
      isUpdate: false,
      product: {
        id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
        productName: cleanName,
        size: cleanSize,
        color: cleanColor,
        price: cleanPrice,
        purchaseQuantity: cleanPurchaseQty,
        totalCost: computedTotal,
        discountPercent: cleanDiscount,
        discountPerUnit: computedDiscPerUnit,
        priceAfterDiscount: computedAfterDisc,
        sellingPrice: cleanSellingPrice,
        profit: computedProfit,
        profitPercent: derivedPricing.profitPercent,
        profitPerUnit: derivedPricing.profitPerUnitAmount,
        date: cleanDate,
        extraFields: mergedExtraFields,
        dealerId: linkedDealer?.id,
        dealerName: linkedDealer?.dealerName,
        dealerPhone: linkedDealer?.phoneNumber,
        dealerCompany: linkedDealer?.company,
        createdAt: new Date().toISOString(),
      },
    };
  };

  const handleSavePurchaseProductEntry = (entryId: string) => {
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    const entry = purchaseProductEntries.find((e) => e.entryId === entryId);
    if (!entry) return;
    const currentDealer = purchaseDealerId
      ? dealers.find((d) => d.id === purchaseDealerId)
      : undefined;

    const result = validateAndBuildProduct(entry, products, {
      linkedDealer: currentDealer
        ? {
            id: currentDealer.id,
            dealerName: currentDealer.dealerName,
            phoneNumber: currentDealer.phoneNumber,
            company: currentDealer.company,
          }
        : undefined,
      requireSellingPrice: false,
      sharedDate: purchaseDate,
      sharedDiscount: purchaseDiscount,
      sharedExtraFields: [...purchasePricingExtraFields, ...purchaseDateExtraFields],
      alwaysCreateNew: true,
    });

    if (result.error || !result.product) {
      setPurchaseProductEntries((prev) =>
        prev.map((e) =>
          e.entryId === entryId
            ? { ...e, error: result.error ?? 'Invalid product details.', message: '' }
            : e
        )
      );
      return;
    }

    const saved = result.product;
    const nextProducts = [...products, saved];
    setProducts(nextProducts);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(nextProducts));

    if (entry.requiredProductId) {
      const nextTbp = toBePurchasedItems.map((item) =>
        item.id === entry.requiredProductId ? { ...item, status: 'purchased' as const } : item
      );
      setToBePurchasedItems(nextTbp);
      localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(nextTbp));
    }

    const derived = computePricingFromSellingPrice(saved.price, saved.sellingPrice);
    setPurchaseProductEntries((prev) =>
      prev.map((e) =>
        e.entryId === entryId
          ? {
            ...e,
            productId: saved.id,
            productName: saved.productName,
            size: saved.size,
            color: saved.color,
            price: saved.price,
            purchaseQuantity: saved.purchaseQuantity,
            sellingPrice: saved.sellingPrice,
            sellingPricePercent: derived.sellingPricePercent,
            profitAmount: derived.profitAmount,
            profitPercent: derived.profitPercent,
            extraFields: saved.extraFields.map((f) => ({ ...f })),
            error: '',
            message: 'Product added as a new purchase in All Products.',
          }
          : e
      )
    );
  };

  // Computed combined Total Price & Price After Discount across all product entries
  const purchaseSubtotal = purchaseProductEntries.reduce((sum, entry) => {
    const costStr = computeTotalCost(entry.price, entry.purchaseQuantity);
    if (!costStr || costStr === '-') return sum;
    const num = Number(costStr);
    return Number.isFinite(num) ? sum + num : sum;
  }, 0);

  const hasAnyNumericProductCost = purchaseProductEntries.some((entry) => {
    const costStr = computeTotalCost(entry.price, entry.purchaseQuantity);
    return costStr !== '' && costStr !== '-' && Number.isFinite(Number(costStr));
  });

  const formattedPurchaseTotalBeforeDiscount = hasAnyNumericProductCost
    ? String(Math.round(purchaseSubtotal * 100) / 100)
    : '';

  const computedPriceAfterDiscount = hasAnyNumericProductCost
    ? computePriceAfterDiscount(purchaseSubtotal, purchaseDiscount)
    : '';

  const totalPurchaseUnits = purchaseProductEntries.reduce((sum, entry) => {
    const qStr = entry.purchaseQuantity.trim();
    if (!qStr || qStr === '-') return sum;
    const q = Number(qStr);
    return Number.isFinite(q) && q > 0 ? sum + q : sum;
  }, 0);

  const computedDiscountPerUnit = (() => {
    if (!hasAnyNumericProductCost || totalPurchaseUnits <= 0) return '';
    const dStr = purchaseDiscount.trim();
    if (!dStr) return '';
    const d = Number(dStr);
    if (!Number.isFinite(d) || d < 0 || d > 100) return '';
    const totalDiscountAmount = (purchaseSubtotal * d) / 100;
    return roundTwo(totalDiscountAmount / totalPurchaseUnits);
  })();

  const handleSubmitPurchaseForm = (e: FormEvent) => {
    e.preventDefault();
    setPurchaseFormError('');
    setPurchaseFormMessage('');
    setPurchaseDealerMessage('');
    setPurchaseDateError('');
    setPurchaseDiscountError('');

    const dealerResult = upsertPurchaseDealer();
    if (!dealerResult) {
      setPurchaseFormError(
        'Cannot save purchase: please check Section 1 (Dealer Information) for errors or duplicate details.'
      );
      return;
    }

    if (!purchaseDate.trim()) {
      setPurchaseDateError('Date is required.');
      setPurchaseFormError('Cannot save purchase: Date is required.');
      return;
    }

    const cleanDiscount = purchaseDiscount.trim();
    const discountNum = Number(cleanDiscount);
    if (!cleanDiscount || !Number.isFinite(discountNum) || discountNum < 0 || discountNum > 100) {
      setPurchaseDiscountError('Discount percentage is required (0 to 100).');
      setPurchaseFormError('Cannot save purchase: please enter a valid Discount percentage.');
      return;
    }

    const sharedExtraFields = [...purchasePricingExtraFields, ...purchaseDateExtraFields];
    let workingProducts = [...products];
    let hasEntryError = false;
    const purchasedRequiredIds = new Set<string>();
    const updatedEntries = purchaseProductEntries.map((entry) => {
      const result = validateAndBuildProduct(entry, workingProducts, {
        linkedDealer: {
          id: dealerResult.dealer.id,
          dealerName: dealerResult.dealer.dealerName,
          phoneNumber: dealerResult.dealer.phoneNumber,
          company: dealerResult.dealer.company,
        },
        requireSellingPrice: true,
        sharedDate: purchaseDate,
        sharedDiscount: cleanDiscount,
        sharedExtraFields,
        alwaysCreateNew: true,
      });
      if (result.error || !result.product) {
        hasEntryError = true;
        return { ...entry, error: result.error ?? 'Invalid product details.', message: '' };
      }
      const saved = result.product;
      workingProducts = [...workingProducts, saved];
      if (entry.requiredProductId) {
        purchasedRequiredIds.add(entry.requiredProductId);
      }
      return { ...entry, error: '', message: '' };
    });

    if (hasEntryError) {
      setPurchaseProductEntries(updatedEntries);
      setPurchaseFormError(
        'Cannot save purchase: please check Product Information and Pricing & Profit for errors or duplicate details.'
      );
      return;
    }

    setProducts(workingProducts);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(workingProducts));

    if (purchasedRequiredIds.size > 0) {
      const nextTbp = toBePurchasedItems.map((item) =>
        purchasedRequiredIds.has(item.id) ? { ...item, status: 'purchased' as const } : item
      );
      setToBePurchasedItems(nextTbp);
      localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(nextTbp));
    }

    // Automatically create & save Purchase Invoice (excluding selling price & profit details)
    const invoiceItems: InvoiceProductItem[] = purchaseProductEntries.map((entry) => ({
      productName: entry.productName.trim(),
      size: entry.size.trim(),
      color: entry.color.trim(),
      purchasePrice: entry.price.trim(),
      purchaseQuantity: entry.purchaseQuantity.trim(),
      totalCost: computeTotalCost(entry.price, entry.purchaseQuantity),
      extraFields: entry.extraFields
        .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
        .filter((f) => f.name !== '' || f.value !== ''),
    }));

    const nextInvoiceNumber = `INV-${String(invoices.length + 1).padStart(4, '0')}`;
    const newInvoice: PurchaseInvoice = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      invoiceNumber: nextInvoiceNumber,
      date: purchaseDate.trim(),
      dateExtraFields: purchaseDateExtraFields
        .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
        .filter((f) => f.name !== '' || f.value !== ''),
      dealer: {
        dealerName: dealerResult.dealer.dealerName,
        phoneNumber: dealerResult.dealer.phoneNumber,
        company: dealerResult.dealer.company,
        extraFields: dealerResult.dealer.extraFields.map((f) => ({ ...f })),
      },
      items: invoiceItems,
      totalPrice: formattedPurchaseTotalBeforeDiscount,
      discountPercent: cleanDiscount,
      discountPerUnit: computedDiscountPerUnit,
      priceAfterDiscount: computedPriceAfterDiscount,
      createdAt: new Date().toISOString(),
    };

    const nextInvoices = [newInvoice, ...invoices];
    setInvoices(nextInvoices);
    localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(nextInvoices));

    const count = purchaseProductEntries.length;
    setPurchaseProductEntries([createEmptyPurchaseProductEntry()]);
    setPurchasePricingExtraFields([]);
    setPurchaseDate(getTodayDateString());
    setPurchaseDateExtraFields([]);
    setPurchaseDiscount('');
    setPurchaseDateError('');
    setPurchaseDiscountError('');
    setPurchaseFormError('');
    setPurchaseFormMessage(
      `Purchase saved! ${count} new ${count === 1 ? 'purchase' : 'purchases'} added to All Products.`
    );
    setCongratsInvoice(newInvoice);
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    const next = invoices.filter((inv) => inv.id !== invoiceId);
    setInvoices(next);
    localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
    if (activeInvoicePopup?.id === invoiceId) {
      setActiveInvoicePopup(null);
    }
    if (congratsInvoice?.id === invoiceId) {
      setCongratsInvoice(null);
    }
  };

  const handleOpenDealerTab = () => {
    setActivePurchaseTab('dealer');
    setDealerAction(null);
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('');
    setEditingDealerId(null);
    setEditDealerError('');
  };

  const handleAddDealerExtraField = () => {
    setDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setDealerError('');
    setDealerMessage('');
  };

  const handleRemoveDealerExtraField = (id: string) => {
    setDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleDealerExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setDealerExtraFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)));
    setDealerError('');
    setDealerMessage('');
  };

  const handleAddDealer = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = dealerName.trim();
    const cleanPhone = dealerPhone.trim();
    const cleanCompany = dealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setDealerError('Dealer Name, Phone Number, and Company Name are required.');
      setDealerMessage('');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setDealerError('Phone Number must contain numbers only (or "-" if none).');
      setDealerMessage('');
      return;
    }

    const cleanedExtraFields = dealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const duplicateDealer = dealers.some((d) =>
      isSameDealerDetails(d, {
        dealerName: cleanName,
        phoneNumber: cleanPhone,
        company: cleanCompany,
        extraFields: cleanedExtraFields,
      })
    );
    if (duplicateDealer) {
      setDealerError('Warning: A dealer with the exact same details already exists.');
      setDealerMessage('');
      return;
    }

    const newDealer: Dealer = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      dealerName: cleanName,
      phoneNumber: cleanPhone,
      company: cleanCompany,
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };

    const next = [...dealers, newDealer];
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    setDealerName('');
    setDealerPhone('');
    setDealerCompany('');
    setDealerExtraFields([]);
    setDealerError('');
    setDealerMessage('Dealer added.');
  };

  const handleStartEditDealer = (dealer: Dealer) => {
    setEditingDealerId(dealer.id);
    setEditDealerName(dealer.dealerName);
    setEditDealerPhone(dealer.phoneNumber);
    setEditDealerCompany(dealer.company);
    setEditDealerExtraFields(dealer.extraFields.map((f) => ({ ...f })));
    setEditDealerError('');
  };

  const handleCancelEditDealer = () => {
    setEditingDealerId(null);
    setEditDealerName('');
    setEditDealerPhone('');
    setEditDealerCompany('');
    setEditDealerExtraFields([]);
    setEditDealerError('');
  };

  const handleAddEditDealerExtraField = () => {
    setEditDealerExtraFields((prev) => [...prev, createEmptyField()]);
    setEditDealerError('');
  };

  const handleRemoveEditDealerExtraField = (id: string) => {
    setEditDealerExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleEditDealerExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditDealerExtraFields((prev) => prev.map((f) => (f.id === id ? { ...f, [key]: val } : f)));
    setEditDealerError('');
  };

  const handleSaveEditedDealer = (e: FormEvent, dealerId: string) => {
    e.preventDefault();
    const cleanName = editDealerName.trim();
    const cleanPhone = editDealerPhone.trim();
    const cleanCompany = editDealerCompany.trim();

    if (!cleanName || !cleanPhone || !cleanCompany) {
      setEditDealerError('Dealer Name, Phone Number, and Company Name are required.');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setEditDealerError('Phone Number must contain numbers only (or "-" if none).');
      return;
    }

    const cleanedExtraFields = editDealerExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const duplicateDealer = dealers.some(
      (d) =>
        d.id !== dealerId &&
        isSameDealerDetails(d, {
          dealerName: cleanName,
          phoneNumber: cleanPhone,
          company: cleanCompany,
          extraFields: cleanedExtraFields,
        })
    );
    if (duplicateDealer) {
      setEditDealerError('Warning: Another dealer with the exact same details already exists.');
      return;
    }

    const next = dealers.map((d) =>
      d.id === dealerId
        ? {
          ...d,
          dealerName: cleanName,
          phoneNumber: cleanPhone,
          company: cleanCompany,
          extraFields: cleanedExtraFields,
        }
        : d
    );
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    if (purchaseDealerId === dealerId) {
      setPurchaseDealerName(cleanName);
      setPurchaseDealerPhone(cleanPhone);
      setPurchaseDealerCompany(cleanCompany);
      setPurchaseDealerExtraFields(cleanedExtraFields.map((f) => ({ ...f })));
    }
    handleCancelEditDealer();
  };

  const handleDeleteDealer = (dealerId: string) => {
    const next = dealers.filter((d) => d.id !== dealerId);
    setDealers(next);
    localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
    if (editingDealerId === dealerId) {
      handleCancelEditDealer();
    }
    if (purchaseDealerId === dealerId) {
      setPurchaseDealerId('');
    }
  };

  // Compute dynamic Excel-sheet columns for Dealers table
  const dealerExtraColumns: { key: string; label: string }[] = [];
  const seenDealerExtraKeys = new Set<string>();
  let hasUnnamedDealerExtra = false;

  for (const dealer of dealers) {
    for (const field of dealer.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedDealerExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenDealerExtraKeys.has(lowerKey)) {
        seenDealerExtraKeys.add(lowerKey);
        dealerExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getDealerExtraCellValue = (dealer: Dealer, colKey: string): string => {
    const matches = dealer.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean);
    return matches.join(', ');
  };

  const getDealerUnnamedExtraValue = (dealer: Dealer): string => {
    return dealer.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const activePopupDealerIndex = editingDealerId
    ? dealers.findIndex((d) => d.id === editingDealerId)
    : -1;
  const activePopupDealer = activePopupDealerIndex >= 0 ? dealers[activePopupDealerIndex] : null;

  // Products popup modal & Excel-sheet table helpers
  const handleStartEditProduct = (product: Product) => {
    setEditingProductId(product.id);
    setEditProductName(product.productName);
    setEditProductSize(product.size);
    setEditProductColor(product.color);
    setEditProductPrice(product.price);
    setEditProductPurchaseQty(product.purchaseQuantity);
    setEditProductDiscount(product.discountPercent);
    setEditProductSellingPrice(product.sellingPrice);
    setEditProductDate(product.date);
    setEditProductExtraFields(product.extraFields.map((f) => ({ ...f })));
    setEditProductError('');
  };

  const handleCancelEditProduct = () => {
    setEditingProductId(null);
    setEditProductName('');
    setEditProductSize('');
    setEditProductColor('');
    setEditProductPrice('');
    setEditProductPurchaseQty('');
    setEditProductDiscount('');
    setEditProductSellingPrice('');
    setEditProductDate('');
    setEditProductExtraFields([]);
    setEditProductError('');
  };

  const handleAddEditProductExtraField = () => {
    setEditProductExtraFields((prev) => [...prev, createEmptyField()]);
    setEditProductError('');
  };

  const handleRemoveEditProductExtraField = (id: string) => {
    setEditProductExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleEditProductExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditProductExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setEditProductError('');
  };

  const handleSaveEditedProduct = (e: FormEvent, productId: string) => {
    e.preventDefault();
    const cleanName = editProductName.trim();
    const cleanSize = editProductSize.trim();
    const cleanColor = editProductColor.trim();
    const cleanPrice = editProductPrice.trim();
    const cleanPurchaseQty = editProductPurchaseQty.trim();
    const cleanDiscount = editProductDiscount.trim();
    const cleanSellingPrice = editProductSellingPrice.trim();
    const cleanDate = editProductDate.trim();
    const computedTotal = computeTotalCost(cleanPrice, cleanPurchaseQty);
    const derivedPricing = computePricingFromSellingPrice(
      cleanPrice,
      cleanSellingPrice,
      cleanPurchaseQty,
      cleanDiscount || '0'
    );
    const computedProfit =
      derivedPricing.profitAmount || computeProfit(cleanSellingPrice, cleanPrice);
    const pNum = Number(cleanPrice);
    const totalNum = Number(computedTotal);
    const dNum = Number(cleanDiscount);
    const computedDiscPerUnit =
      cleanDiscount && Number.isFinite(pNum) && Number.isFinite(dNum)
        ? roundTwo((pNum * dNum) / 100)
        : '';
    const computedAfterDisc =
      cleanDiscount && Number.isFinite(totalNum) && Number.isFinite(dNum)
        ? computePriceAfterDiscount(totalNum, cleanDiscount)
        : '';

    if (
      !cleanName ||
      !cleanSize ||
      !cleanColor ||
      !cleanPrice ||
      !cleanPurchaseQty ||
      !computedTotal ||
      !cleanSellingPrice ||
      !cleanDate
    ) {
      setEditProductError(
        'Product Name, Size, Color, Purchase Price, Purchase Quantity, Selling Price, and Date are required.'
      );
      return;
    }

    if (!isValidDecimalOrHyphen(cleanPrice)) {
      setEditProductError('Purchase Price must contain numbers only (or "-" if none).');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPurchaseQty)) {
      setEditProductError('Purchase Quantity must contain numbers only (or "-" if none).');
      return;
    }

    if (!isValidDecimalOrHyphen(cleanSellingPrice)) {
      setEditProductError('Selling Price must contain numbers only (or "-" if none).');
      return;
    }

    const cleanedExtraFields = editProductExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const duplicateProduct = products.some(
      (p) =>
        p.id !== productId &&
        isSameProductDetails(p, {
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          price: cleanPrice,
          purchaseQuantity: cleanPurchaseQty,
          sellingPrice: cleanSellingPrice,
          date: cleanDate,
          extraFields: cleanedExtraFields,
        })
    );
    if (duplicateProduct) {
      setEditProductError('Warning: Another product with the exact same details already exists.');
      return;
    }

    const next = products.map((p) =>
      p.id === productId
        ? {
          ...p,
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          price: cleanPrice,
          purchaseQuantity: cleanPurchaseQty,
          totalCost: computedTotal,
          discountPercent: cleanDiscount,
          discountPerUnit: computedDiscPerUnit,
          priceAfterDiscount: computedAfterDisc,
          sellingPrice: cleanSellingPrice,
          profit: computedProfit,
          profitPercent: derivedPricing.profitPercent,
          profitPerUnit: derivedPricing.profitPerUnitAmount,
          date: cleanDate,
          extraFields: cleanedExtraFields,
        }
        : p
    );
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    setPurchaseProductEntries((prev) =>
      prev.map((entry) =>
        entry.productId === productId
          ? {
            ...entry,
            productName: cleanName,
            size: cleanSize,
            color: cleanColor,
            price: cleanPrice,
            purchaseQuantity: cleanPurchaseQty,
            sellingPrice: cleanSellingPrice,
            extraFields: cleanedExtraFields.map((f) => ({ ...f })),
          }
          : entry
      )
    );
    handleCancelEditProduct();
  };

  // To be Purchased handlers & Excel-sheet helpers
  const handleAddToBePurchased = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = tbpName.trim();
    const cleanSize = tbpSize.trim();
    const cleanColor = tbpColor.trim();
    const cleanDate = tbpDate.trim();

    if (!cleanName || !cleanSize || !cleanColor || !cleanDate) {
      setTbpError('Product Name, Size, Color, and Date are required.');
      setTbpMessage('');
      return;
    }

    const cleanedExtraFields = tbpExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const duplicate = toBePurchasedItems.some((item) =>
      isSameToBePurchasedDetails(item, {
        productName: cleanName,
        size: cleanSize,
        color: cleanColor,
        date: cleanDate,
        extraFields: cleanedExtraFields,
      })
    );
    if (duplicate) {
      setTbpError('Warning: A product with the exact same details already exists in To be Purchased List.');
      setTbpMessage('');
      return;
    }

    const newItem: ToBePurchasedItem = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      productName: cleanName,
      size: cleanSize,
      color: cleanColor,
      date: cleanDate,
      status: 'pending',
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };

    const next = [...toBePurchasedItems, newItem];
    setToBePurchasedItems(next);
    localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(next));
    setTbpName('');
    setTbpSize('');
    setTbpColor('');
    setTbpDate(getTodayDateString());
    setTbpExtraFields([]);
    setTbpError('');
    setTbpMessage('Product added to To be Purchased List.');
  };

  const handleStartEditTbp = (item: ToBePurchasedItem) => {
    setEditingTbpId(item.id);
    setEditTbpName(item.productName);
    setEditTbpSize(item.size);
    setEditTbpColor(item.color);
    setEditTbpDate(item.date);
    setEditTbpExtraFields(item.extraFields.map((f) => ({ ...f })));
    setEditTbpError('');
  };

  const handleCancelEditTbp = () => {
    setEditingTbpId(null);
    setEditTbpName('');
    setEditTbpSize('');
    setEditTbpColor('');
    setEditTbpDate('');
    setEditTbpExtraFields([]);
    setEditTbpError('');
  };

  const handleSaveEditedTbp = (e: FormEvent, itemId: string) => {
    e.preventDefault();
    const cleanName = editTbpName.trim();
    const cleanSize = editTbpSize.trim();
    const cleanColor = editTbpColor.trim();
    const cleanDate = editTbpDate.trim();

    if (!cleanName || !cleanSize || !cleanColor || !cleanDate) {
      setEditTbpError('Product Name, Size, Color, and Date are required.');
      return;
    }

    const cleanedExtraFields = editTbpExtraFields
      .map((f) => ({
        ...f,
        name: f.name.trim(),
        value: f.value.trim(),
      }))
      .filter((f) => f.name !== '' || f.value !== '');

    const duplicate = toBePurchasedItems.some(
      (item) =>
        item.id !== itemId &&
        isSameToBePurchasedDetails(item, {
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          date: cleanDate,
          extraFields: cleanedExtraFields,
        })
    );
    if (duplicate) {
      setEditTbpError('Warning: Another item with the exact same details already exists.');
      return;
    }

    const next = toBePurchasedItems.map((item) =>
      item.id === itemId
        ? {
          ...item,
          productName: cleanName,
          size: cleanSize,
          color: cleanColor,
          date: cleanDate,
          extraFields: cleanedExtraFields,
        }
        : item
    );
    setToBePurchasedItems(next);
    localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(next));
    handleCancelEditTbp();
  };

  const handleDeleteTbp = (itemId: string) => {
    const next = toBePurchasedItems.filter((item) => item.id !== itemId);
    setToBePurchasedItems(next);
    localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(next));
    if (editingTbpId === itemId) {
      handleCancelEditTbp();
    }
  };

  const tbpExtraColumns: { key: string; label: string }[] = [];
  const seenTbpExtraKeys = new Set<string>();
  let hasUnnamedTbpExtra = false;

  for (const item of toBePurchasedItems) {
    for (const field of item.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedTbpExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenTbpExtraKeys.has(lowerKey)) {
        seenTbpExtraKeys.add(lowerKey);
        tbpExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getTbpExtraCellValue = (item: ToBePurchasedItem, colKey: string): string => {
    return item.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean)
      .join(', ');
  };

  const getTbpUnnamedExtraValue = (item: ToBePurchasedItem): string => {
    return item.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const activePopupTbpIndex = editingTbpId
    ? toBePurchasedItems.findIndex((item) => item.id === editingTbpId)
    : -1;
  const activePopupTbp = activePopupTbpIndex >= 0 ? toBePurchasedItems[activePopupTbpIndex] : null;

  const handleDeleteProduct = (productId: string) => {
    const next = products.filter((p) => p.id !== productId);
    setProducts(next);
    localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
    if (editingProductId === productId) {
      handleCancelEditProduct();
    }
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => (entry.productId === productId ? { ...entry, productId: '' } : entry))
    );
  };

  const productExtraColumns: { key: string; label: string }[] = [];
  const seenProductExtraKeys = new Set<string>();
  let hasUnnamedProductExtra = false;

  for (const product of products) {
    for (const field of product.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedProductExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenProductExtraKeys.has(lowerKey)) {
        seenProductExtraKeys.add(lowerKey);
        productExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getProductExtraCellValue = (product: Product, colKey: string): string => {
    const matches = product.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean);
    return matches.join(', ');
  };

  const getProductUnnamedExtraValue = (product: Product): string => {
    return product.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const activePopupProductIndex = editingProductId
    ? products.findIndex((p) => p.id === editingProductId)
    : -1;
  const activePopupProduct = activePopupProductIndex >= 0 ? products[activePopupProductIndex] : null;

  const handleOpenStaff = () => {
    setActivePage('staff');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setStaffError('');
    setStaffMessage('');
  };

  const handleOpenCreateStaffTab = () => {
    setStaffName('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setShowStaffPassword(false);
    setStaffError('');
    setStaffMessage('');
    setActiveStaffTab('create-staff');
  };

  const handleCreateStaff = (e: FormEvent) => {
    e.preventDefault();
    const normalizedEmail = staffEmail.trim().toLowerCase();

    if (normalizedEmail === adminAccount.email.trim().toLowerCase()) {
      setStaffError('This email belongs to the admin account.');
      setStaffMessage('');
      return;
    }

    const exists = staffAccounts.some(
      (staff) => staff.email.trim().toLowerCase() === normalizedEmail
    );
    if (exists) {
      setStaffError('A staff account with this email already exists.');
      setStaffMessage('');
      return;
    }

    const newStaff: StaffAccount = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      name: staffName.trim(),
      phone: staffPhone.trim(),
      email: staffEmail.trim(),
      password: staffPassword,
      createdAt: new Date().toISOString(),
    };

    const next = [...staffAccounts, newStaff];
    setStaffAccounts(next);
    localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(next));

    setStaffName('');
    setStaffPhone('');
    setStaffEmail('');
    setStaffPassword('');
    setStaffError('');
    setStaffMessage('Staff account created.');
  };

  const handleOpenSettings = () => {
    setActivePage('settings');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
    setSaveMessage('');
  };

  const handleOpenMyAccountTab = () => {
    setEditName(adminAccount.name);
    setEditEmail(adminAccount.email);
    setEditPhone(adminAccount.phone);
    setEditPassword(adminAccount.password);
    setShowEditPassword(false);
    setSaveMessage('');
    setActiveSettingsTab('my-account');
  };

  const handleSaveAccount = (e: FormEvent) => {
    e.preventDefault();
    const updated: AdminAccount = {
      name: editName.trim(),
      email: editEmail.trim(),
      phone: editPhone.trim(),
      password: editPassword,
      role: 'admin',
    };

    setAdminAccount(updated);
    localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(updated));
    localStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        name: updated.name,
        email: updated.email,
        role: updated.role,
      })
    );
    setSaveMessage('Account details saved.');
  };

  if (!isAuthenticated) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <div className="brand auth-brand">
            <div className="brand-box" aria-hidden="true">
              A
            </div>
            <div className="brand-name">Axelon</div>
          </div>

          {authMode === 'signin' ? (
            <>
              <h1 className="auth-title">Admin Sign In</h1>

              <form className="auth-form" onSubmit={handleSignIn}>
                {error && <div className="auth-error">{error}</div>}
                {authNotice && <div className="save-success">{authNotice}</div>}

                <label className="auth-field">
                  <span>Email</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter admin email"
                    autoComplete="email"
                    required
                  />
                </label>

                <label className="auth-field">
                  <div className="field-label-row">
                    <span>Password</span>
                    <button type="button" className="auth-link" onClick={handleOpenForgot}>
                      Forgot email or password?
                    </button>
                  </div>
                  <div className="password-wrap">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>

                <button type="submit" className="auth-submit">
                  Sign In
                </button>
              </form>
            </>
          ) : (
            <>
              <h1 className="auth-title">Reset Admin Password</h1>

              <form className="auth-form" onSubmit={handleResetCredentials}>
                {error && <div className="auth-error">{error}</div>}

                <label className="auth-field">
                  <span>Admin Name, Email, or Phone</span>
                  <input
                    type="text"
                    value={recoveryIdentifier}
                    onChange={(e) => setRecoveryIdentifier(e.target.value)}
                    placeholder="Verify with name, email, or phone"
                    required
                  />
                </label>

                <label className="auth-field">
                  <span>New Email (optional)</span>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="Leave blank to keep current email"
                  />
                </label>

                <label className="auth-field">
                  <span>New Password</span>
                  <div className="password-wrap">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      required
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowNewPassword((prev) => !prev)}
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>

                <label className="auth-field">
                  <span>Confirm New Password</span>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    required
                  />
                </label>

                <button type="submit" className="auth-submit">
                  Reset Password
                </button>

                <button
                  type="button"
                  className="auth-back"
                  onClick={() => {
                    setAuthMode('signin');
                    setError('');
                  }}
                >
                  Back to Sign In
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="mobile-topbar">
        <button
          type="button"
          className="mobile-menu-btn"
          onClick={() => setMobileNavOpen((prev) => !prev)}
          aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileNavOpen}
        >
          {mobileNavOpen ? <X /> : <Menu />}
        </button>
        <button
          type="button"
          className="mobile-brand-btn"
          onClick={() => {
            handleGoHome();
            setMobileNavOpen(false);
          }}
        >
          <div className="brand-box" aria-hidden="true">
            A
          </div>
          <div className="brand-name">Axelon</div>
        </button>
      </header>

      {mobileNavOpen && (
        <div
          className="sidebar-backdrop"
          aria-hidden="true"
          onClick={() => setMobileNavOpen(false)}
        />
      )}

      <nav className={`sidebar ${mobileNavOpen ? 'open' : ''}`} aria-label="Main navigation">
        <button
          type="button"
          className="brand brand-btn"
          onClick={() => {
            handleGoHome();
            setMobileNavOpen(false);
          }}
        >
          <div className="brand-box" aria-hidden="true">
            A
          </div>
          <div className="brand-name">Axelon</div>
        </button>

        <div className="nav-scroll">
          <button
            type="button"
            className={`nav-btn ${activePage === 'analytics' ? 'active' : ''}`}
            onClick={() => {
              handleOpenAnalytics();
              setMobileNavOpen(false);
            }}
          >
            <BarChart3 />
            <span>Analytics</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'products' ? 'active' : ''}`}
            onClick={() => {
              handleOpenProducts();
              setMobileNavOpen(false);
            }}
          >
            <Package />
            <span>Products</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'purchase' ? 'active' : ''}`}
            onClick={() => {
              handleOpenPurchase();
              setMobileNavOpen(false);
            }}
          >
            <ShoppingCart />
            <span>Purchase</span>
          </button>
        </div>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`footer-btn ${activePage === 'staff' ? 'active' : ''}`}
            onClick={() => {
              handleOpenStaff();
              setMobileNavOpen(false);
            }}
          >
            <Users />
            <span>Staff Account</span>
          </button>

          <button
            type="button"
            className="footer-btn signout-btn"
            onClick={() => {
              setMobileNavOpen(false);
              handleSignOut();
            }}
          >
            <LogOut />
            <span>Sign Out</span>
          </button>

          <div className="toggle-row">
            <button
              type="button"
              className="toggle-btn"
              onClick={() => setLanguage((prev) => (prev === 'EN' ? 'BN' : 'EN'))}
              aria-label="Toggle language"
            >
              <Globe />
              <span>{language}</span>
            </button>

            <button
              type="button"
              className="toggle-btn"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {darkMode ? <Sun /> : <Moon />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>

          <button
            type="button"
            className={`footer-btn ${activePage === 'settings' ? 'active' : ''}`}
            onClick={() => {
              handleOpenSettings();
              setMobileNavOpen(false);
            }}
          >
            <Settings />
            <span>Settings</span>
          </button>
        </div>
      </nav>

      <main className="main-content">
        {activePage === 'products' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'all-products' ? 'active' : ''}`}
                onClick={() => {
                  setActiveProductsTab('all-products');
                  setAllProductsAction(null);
                  setToBePurchasedAction(null);
                  setEditingProductId(null);
                  setEditProductError('');
                }}
              >
                <Package />
                <span>All Products</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'to-be-purchased' ? 'active' : ''
                  }`}
                onClick={() => {
                  setActiveProductsTab('to-be-purchased');
                  setAllProductsAction(null);
                  setToBePurchasedAction(null);
                  setToBePurchasedListAction(null);
                  setEditingProductId(null);
                  setEditProductError('');
                  setEditingTbpId(null);
                  setEditTbpError('');
                  setTbpError('');
                  setTbpMessage('');
                }}
              >
                <ClipboardList />
                <span>To be Purchased</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeProductsTab === 'to-be-purchased-list' ? 'active' : ''
                  }`}
                onClick={() => {
                  setActiveProductsTab('to-be-purchased-list');
                  setAllProductsAction(null);
                  setToBePurchasedAction(null);
                  setToBePurchasedListAction(null);
                  setEditingProductId(null);
                  setEditProductError('');
                  setEditingTbpId(null);
                  setEditTbpError('');
                }}
              >
                <ClipboardList />
                <span>To be Purchased List</span>
              </button>
            </div>

            {activeProductsTab === 'all-products' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${allProductsAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setAllProductsAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingProductId(null);
                      setEditProductError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${allProductsAction === 'delete' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setAllProductsAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingProductId(null);
                      setEditProductError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {products.length === 0 ? (
                    <div className="search-empty">No products purchased yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any product row to add, edit, or delete values.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Product Name</th>
                              <th>Size</th>
                              <th>Color</th>
                              <th>Purchase Price</th>
                              <th>Purchase Quantity</th>
                              <th>Total Cost</th>
                              <th>Discount (%)</th>
                              <th>Discount Per Unit</th>
                              <th>Price After Discount</th>
                              <th>Selling Price</th>
                              <th>Profit</th>
                              <th>Profit (%)</th>
                              <th>Profit Per Unit</th>
                              <th>Date</th>
                              <th>Dealer Name</th>
                              <th>Dealer Phone</th>
                              <th>Dealer Company</th>
                              {productExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedProductExtra && <th>Extra</th>}
                              {(allProductsAction === 'edit' || allProductsAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {products.map((product, index) => (
                              <tr
                                key={product.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => handleStartEditProduct(product)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditProduct(product);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td
                                  className={
                                    formatExcelCell(product.productName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.productName)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.size) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.size)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.color) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.color)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(product.price) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatTakaCell(product.price)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.purchaseQuantity) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.purchaseQuantity)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(
                                      product.totalCost ||
                                      computeTotalCost(product.price, product.purchaseQuantity)
                                    ) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(
                                    product.totalCost ||
                                    computeTotalCost(product.price, product.purchaseQuantity)
                                  )}
                                </td>
                                <td
                                  className={
                                    formatPercentCell(product.discountPercent) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatPercentCell(product.discountPercent)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(product.discountPerUnit) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(product.discountPerUnit)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(product.priceAfterDiscount) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(product.priceAfterDiscount)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(product.sellingPrice) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(product.sellingPrice)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(
                                      product.profit ||
                                      computeProfit(product.sellingPrice, product.price)
                                    ) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(
                                    product.profit ||
                                    computeProfit(product.sellingPrice, product.price)
                                  )}
                                </td>
                                <td
                                  className={
                                    formatPercentCell(product.profitPercent) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatPercentCell(product.profitPercent)}
                                </td>
                                <td
                                  className={
                                    formatTakaCell(product.profitPerUnit) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatTakaCell(product.profitPerUnit)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.date) === '-' ? 'excel-cell-empty' : ''
                                  }
                                >
                                  {formatExcelCell(product.date)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.dealerName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.dealerName)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.dealerPhone) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.dealerPhone)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(product.dealerCompany) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(product.dealerCompany)}
                                </td>
                                {productExtraColumns.map((col) => {
                                  const displayVal = formatExcelCell(
                                    getProductExtraCellValue(product, col.key)
                                  );
                                  return (
                                    <td
                                      key={col.key}
                                      className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                    >
                                      {displayVal}
                                    </td>
                                  );
                                })}
                                {hasUnnamedProductExtra && (() => {
                                  const displayVal = formatExcelCell(
                                    getProductUnnamedExtraValue(product)
                                  );
                                  return (
                                    <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                      {displayVal}
                                    </td>
                                  );
                                })()}
                                {allProductsAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditProduct(product)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {allProductsAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteProduct(product.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeProductsTab === 'to-be-purchased' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${toBePurchasedAction === 'add' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setToBePurchasedAction((prev) => (prev === 'add' ? null : 'add'));
                      setEditingTbpId(null);
                      setEditTbpError('');
                      setTbpError('');
                      setTbpMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${toBePurchasedAction === 'edit' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setToBePurchasedAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingTbpId(null);
                      setEditTbpError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${toBePurchasedAction === 'delete' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setToBePurchasedAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingTbpId(null);
                      setEditTbpError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {toBePurchasedAction === 'add' && (
                    <section className="account-card product-form-card">
                      <h2 className="account-title">Add Product to Purchase</h2>

                      <form className="auth-form" onSubmit={handleAddToBePurchased}>
                        {tbpError && <div className="auth-error">{tbpError}</div>}
                        {tbpMessage && <div className="save-success">{tbpMessage}</div>}

                        <label className="auth-field">
                          <span>Product Name *</span>
                          <input
                            type="text"
                            value={tbpName}
                            onChange={(e) => {
                              setTbpName(e.target.value);
                              setTbpError('');
                              setTbpMessage('');
                            }}
                            placeholder="Enter product name"
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Size *</span>
                          <input
                            type="text"
                            value={tbpSize}
                            onChange={(e) => {
                              setTbpSize(e.target.value);
                              setTbpError('');
                              setTbpMessage('');
                            }}
                            placeholder="Enter size"
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Color *</span>
                          <input
                            type="text"
                            value={tbpColor}
                            onChange={(e) => {
                              setTbpColor(e.target.value);
                              setTbpError('');
                              setTbpMessage('');
                            }}
                            placeholder="Enter color"
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Date *</span>
                          <input
                            type="date"
                            value={tbpDate}
                            onChange={(e) => {
                              setTbpDate(e.target.value);
                              setTbpError('');
                              setTbpMessage('');
                            }}
                            required
                          />
                        </label>

                        {tbpExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {tbpExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    setTbpExtraFields((prev) =>
                                      prev.map((f) =>
                                        f.id === field.id ? { ...f, name: e.target.value } : f
                                      )
                                    )
                                  }
                                  placeholder={`Extra field ${index + 1} name`}
                                  aria-label={`Extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    setTbpExtraFields((prev) =>
                                      prev.map((f) =>
                                        f.id === field.id ? { ...f, value: e.target.value } : f
                                      )
                                    )
                                  }
                                  placeholder="Value"
                                  aria-label={`Extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() =>
                                    setTbpExtraFields((prev) =>
                                      prev.filter((f) => f.id !== field.id)
                                    )
                                  }
                                  aria-label="Remove field"
                                >
                                  <Trash2 />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          className="add-field-btn"
                          onClick={() =>
                            setTbpExtraFields((prev) => [...prev, createEmptyField()])
                          }
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>

                        <button type="submit" className="auth-submit">
                          Add to Purchase List
                        </button>
                      </form>
                    </section>
                  )}

                  {(toBePurchasedAction === 'edit' || toBePurchasedAction === 'delete') &&
                    (toBePurchasedItems.length === 0 ? (
                      <div className="search-empty">No items to be purchased yet.</div>
                    ) : (
                      <div className="excel-table-card">
                        <div className="excel-table-hint">
                          Click any row to edit or delete details.
                        </div>
                        <div className="excel-table-wrap">
                          <table className="excel-table">
                            <thead>
                              <tr>
                                <th className="excel-col-num">#</th>
                                <th>Product Name</th>
                                <th>Size</th>
                                <th>Color</th>
                                <th>Date</th>
                                <th className="excel-col-status">Status</th>
                                {tbpExtraColumns.map((col) => (
                                  <th key={col.key}>{col.label}</th>
                                ))}
                                {hasUnnamedTbpExtra && <th>Extra</th>}
                                <th className="excel-col-action">Action</th>
                              </tr>
                            </thead>
                            <tbody>
                              {toBePurchasedItems.map((item, index) => (
                                <tr
                                  key={item.id}
                                  className={`excel-row ${item.status === 'purchased' ? 'excel-row-purchased' : ''
                                    }`}
                                  tabIndex={0}
                                  onClick={() => handleStartEditTbp(item)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      handleStartEditTbp(item);
                                    }
                                  }}
                                >
                                  <td className="excel-col-num">{index + 1}</td>
                                  <td>{formatExcelCell(item.productName)}</td>
                                  <td>{formatExcelCell(item.size)}</td>
                                  <td>{formatExcelCell(item.color)}</td>
                                  <td>{formatExcelCell(item.date)}</td>
                                  <td className="excel-col-status">
                                    {item.status === 'purchased' ? (
                                      <span
                                        className="status-badge status-badge-purchased"
                                        title="Purchased"
                                        aria-label="Purchased"
                                      >
                                        <Check />
                                      </span>
                                    ) : (
                                      <span
                                        className="status-badge status-badge-pending"
                                        title="Yet to be purchased"
                                        aria-label="Yet to be purchased"
                                      >
                                        <X />
                                      </span>
                                    )}
                                  </td>
                                  {tbpExtraColumns.map((col) => {
                                    const displayVal = formatExcelCell(
                                      getTbpExtraCellValue(item, col.key)
                                    );
                                    return (
                                      <td
                                        key={col.key}
                                        className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                      >
                                        {displayVal}
                                      </td>
                                    );
                                  })}
                                  {hasUnnamedTbpExtra && (() => {
                                    const displayVal = formatExcelCell(
                                      getTbpUnnamedExtraValue(item)
                                    );
                                    return (
                                      <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                        {displayVal}
                                      </td>
                                    );
                                  })()}
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {toBePurchasedAction === 'edit' ? (
                                      <button
                                        type="button"
                                        className="product-action-btn"
                                        onClick={() => handleStartEditTbp(item)}
                                      >
                                        <Pencil />
                                        <span>Edit</span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        className="product-action-btn product-delete-btn"
                                        onClick={() => handleDeleteTbp(item.id)}
                                      >
                                        <Trash2 />
                                        <span>Delete</span>
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeProductsTab === 'to-be-purchased-list' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${toBePurchasedListAction === 'edit' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setToBePurchasedListAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingTbpId(null);
                      setEditTbpError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${toBePurchasedListAction === 'delete' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setToBePurchasedListAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingTbpId(null);
                      setEditTbpError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {toBePurchasedItems.length === 0 ? (
                    <div className="search-empty">No items to be purchased yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any row to edit or delete that product.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Product Name</th>
                              <th>Size</th>
                              <th>Color</th>
                              <th>Date</th>
                              <th className="excel-col-status">Status</th>
                              {tbpExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedTbpExtra && <th>Extra</th>}
                              {(toBePurchasedListAction === 'edit' ||
                                toBePurchasedListAction === 'delete') && (
                                  <th className="excel-col-action">Action</th>
                                )}
                            </tr>
                          </thead>
                          <tbody>
                            {toBePurchasedItems.map((item, index) => (
                              <tr
                                key={item.id}
                                className={`excel-row ${item.status === 'purchased' ? 'excel-row-purchased' : ''
                                  }`}
                                tabIndex={0}
                                onClick={() => handleStartEditTbp(item)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditTbp(item);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td>{formatExcelCell(item.productName)}</td>
                                <td>{formatExcelCell(item.size)}</td>
                                <td>{formatExcelCell(item.color)}</td>
                                <td>{formatExcelCell(item.date)}</td>
                                <td className="excel-col-status">
                                  {item.status === 'purchased' ? (
                                    <span
                                      className="status-badge status-badge-purchased"
                                      title="Purchased"
                                      aria-label="Purchased"
                                    >
                                      <Check />
                                    </span>
                                  ) : (
                                    <span
                                      className="status-badge status-badge-pending"
                                      title="Yet to be purchased"
                                      aria-label="Yet to be purchased"
                                    >
                                      <X />
                                    </span>
                                  )}
                                </td>
                                {tbpExtraColumns.map((col) => {
                                  const displayVal = formatExcelCell(
                                    getTbpExtraCellValue(item, col.key)
                                  );
                                  return (
                                    <td
                                      key={col.key}
                                      className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                    >
                                      {displayVal}
                                    </td>
                                  );
                                })}
                                {hasUnnamedTbpExtra && (() => {
                                  const displayVal = formatExcelCell(
                                    getTbpUnnamedExtraValue(item)
                                  );
                                  return (
                                    <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                      {displayVal}
                                    </td>
                                  );
                                })()}
                                {toBePurchasedListAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditTbp(item)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {toBePurchasedListAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteTbp(item.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopupProduct && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="product-modal-title"
                onClick={handleCancelEditProduct}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupProductIndex + 1}</span>
                      <h2 id="product-modal-title" className="modal-title">
                        Product Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditProduct}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedProduct(e, activePopupProduct.id)}
                  >
                    {editProductError && <div className="auth-error">{editProductError}</div>}

                    <label className="auth-field">
                      <span>Product Name *</span>
                      <input
                        type="text"
                        value={editProductName}
                        onChange={(e) => {
                          setEditProductName(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter product name"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Size *</span>
                      <input
                        type="text"
                        value={editProductSize}
                        onChange={(e) => {
                          setEditProductSize(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter size"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Color *</span>
                      <input
                        type="text"
                        value={editProductColor}
                        onChange={(e) => {
                          setEditProductColor(e.target.value);
                          setEditProductError('');
                        }}
                        placeholder="Enter color"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Purchase Price *</span>
                      <div className="currency-input-wrap">
                        <span className="currency-symbol" aria-hidden="true">
                          ৳
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editProductPrice}
                          onChange={(e) => {
                            setEditProductPrice(sanitizeDecimalOrHyphen(e.target.value));
                            setEditProductError('');
                          }}
                          placeholder='Enter purchase price (numbers only, or "-" if none)'
                          required
                        />
                      </div>
                    </label>

                    <label className="auth-field">
                      <span>Purchase Quantity *</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editProductPurchaseQty}
                        onChange={(e) => {
                          setEditProductPurchaseQty(sanitizeNumericOrHyphen(e.target.value));
                          setEditProductError('');
                        }}
                        placeholder='Enter purchase quantity (numbers only, or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Total Cost *</span>
                      <div className="currency-input-wrap">
                        <span className="currency-symbol" aria-hidden="true">
                          ৳
                        </span>
                        <input
                          type="text"
                          className="readonly-input"
                          value={computeTotalCost(editProductPrice, editProductPurchaseQty)}
                          placeholder="Auto-calculated (Purchase Price × Purchase Quantity)"
                          readOnly
                          required
                        />
                      </div>
                    </label>

                    <div className="discount-row">
                      <label className="auth-field">
                        <span>Discount (%)</span>
                        <div className="percent-input-wrap">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editProductDiscount}
                            onChange={(e) => {
                              setEditProductDiscount(sanitizePercentage(e.target.value));
                              setEditProductError('');
                            }}
                            placeholder="e.g. 0, 10"
                          />
                          <span className="percent-symbol" aria-hidden="true">
                            %
                          </span>
                        </div>
                      </label>

                      <label className="auth-field">
                        <span>Price After Discount</span>
                        <div className="currency-input-wrap">
                          <span className="currency-symbol" aria-hidden="true">
                            ৳
                          </span>
                          <input
                            type="text"
                            className="readonly-input"
                            value={(() => {
                              const tot = Number(
                                computeTotalCost(editProductPrice, editProductPurchaseQty)
                              );
                              return editProductDiscount.trim() && Number.isFinite(tot)
                                ? computePriceAfterDiscount(tot, editProductDiscount)
                                : '';
                            })()}
                            placeholder="Auto-calculated"
                            readOnly
                          />
                        </div>
                      </label>
                    </div>

                    <div className="discount-row">
                      <label className="auth-field">
                        <span>Selling Price *</span>
                        <div className="currency-input-wrap">
                          <span className="currency-symbol" aria-hidden="true">
                            ৳
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={editProductSellingPrice}
                            onChange={(e) => {
                              setEditProductSellingPrice(sanitizeDecimalOrHyphen(e.target.value));
                              setEditProductError('');
                            }}
                            placeholder="Enter selling price"
                            required
                          />
                        </div>
                      </label>

                      <label className="auth-field">
                        <span>Profit *</span>
                        <div className="currency-input-wrap">
                          <span className="currency-symbol" aria-hidden="true">
                            ৳
                          </span>
                          <input
                            type="text"
                            className="readonly-input"
                            value={
                              computePricingFromSellingPrice(
                                editProductPrice,
                                editProductSellingPrice,
                                editProductPurchaseQty,
                                editProductDiscount || '0'
                              ).profitAmount
                            }
                            placeholder="Auto-calculated"
                            readOnly
                            required
                          />
                        </div>
                      </label>
                    </div>

                    <label className="auth-field">
                      <span>Date *</span>
                      <input
                        type="date"
                        value={editProductDate}
                        onChange={(e) => {
                          setEditProductDate(e.target.value);
                          setEditProductError('');
                        }}
                        required
                      />
                    </label>

                    {editProductExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editProductExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                handleEditProductExtraFieldChange(
                                  field.id,
                                  'name',
                                  e.target.value
                                )
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                handleEditProductExtraFieldChange(
                                  field.id,
                                  'value',
                                  e.target.value
                                )
                              }
                              placeholder="Value"
                              aria-label={`Extra field ${fieldIndex + 1} value`}
                            />
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleRemoveEditProductExtraField(field.id)}
                              aria-label="Delete field"
                            >
                              <Trash2 />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="add-field-btn"
                      onClick={handleAddEditProductExtraField}
                    >
                      <Plus />
                      <span>Add Field</span>
                    </button>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditProduct}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteProduct(activePopupProduct.id)}
                      >
                        <Trash2 />
                        <span>Delete Product</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {activePopupTbp && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="tbp-modal-title"
                onClick={handleCancelEditTbp}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupTbpIndex + 1}</span>
                      <h2 id="tbp-modal-title" className="modal-title">
                        To be Purchased Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditTbp}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedTbp(e, activePopupTbp.id)}
                  >
                    {editTbpError && <div className="auth-error">{editTbpError}</div>}

                    <label className="auth-field">
                      <span>Product Name *</span>
                      <input
                        type="text"
                        value={editTbpName}
                        onChange={(e) => {
                          setEditTbpName(e.target.value);
                          setEditTbpError('');
                        }}
                        placeholder="Enter product name"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Size *</span>
                      <input
                        type="text"
                        value={editTbpSize}
                        onChange={(e) => {
                          setEditTbpSize(e.target.value);
                          setEditTbpError('');
                        }}
                        placeholder="Enter size"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Color *</span>
                      <input
                        type="text"
                        value={editTbpColor}
                        onChange={(e) => {
                          setEditTbpColor(e.target.value);
                          setEditTbpError('');
                        }}
                        placeholder="Enter color"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Date *</span>
                      <input
                        type="date"
                        value={editTbpDate}
                        onChange={(e) => {
                          setEditTbpDate(e.target.value);
                          setEditTbpError('');
                        }}
                        required
                      />
                    </label>

                    {editTbpExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editTbpExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                setEditTbpExtraFields((prev) =>
                                  prev.map((f) =>
                                    f.id === field.id ? { ...f, name: e.target.value } : f
                                  )
                                )
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                setEditTbpExtraFields((prev) =>
                                  prev.map((f) =>
                                    f.id === field.id ? { ...f, value: e.target.value } : f
                                  )
                                )
                              }
                              placeholder="Value"
                              aria-label={`Extra field ${fieldIndex + 1} value`}
                            />
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() =>
                                setEditTbpExtraFields((prev) =>
                                  prev.filter((f) => f.id !== field.id)
                                )
                              }
                              aria-label="Delete field"
                            >
                              <Trash2 />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="add-field-btn"
                      onClick={() =>
                        setEditTbpExtraFields((prev) => [...prev, createEmptyField()])
                      }
                    >
                      <Plus />
                      <span>Add Field</span>
                    </button>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditTbp}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteTbp(activePopupTbp.id)}
                      >
                        <Trash2 />
                        <span>Delete Row</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'purchase' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'purchase-form' ? 'active' : ''}`}
                onClick={handleOpenPurchaseFormTab}
              >
                <FileText />
                <span>Purchase Form</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'dealer' ? 'active' : ''}`}
                onClick={handleOpenDealerTab}
              >
                <Truck />
                <span>Dealer</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'invoices' ? 'active' : ''}`}
                onClick={() => {
                  setActivePurchaseTab('invoices');
                  setInvoicesAction(null);
                  setDealerAction(null);
                  setEditingDealerId(null);
                }}
              >
                <Receipt />
                <span>Invoices</span>
              </button>
            </div>

            {activePurchaseTab === 'purchase-form' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Purchase Form</h2>

                <form className="auth-form" onSubmit={handleSubmitPurchaseForm}>
                  {purchaseFormError && <div className="auth-error">{purchaseFormError}</div>}
                  {purchaseFormMessage && <div className="save-success">{purchaseFormMessage}</div>}

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Dealer Information</h3>
                    {purchaseDealerId && (
                      <div className="purchase-subsection-actions">
                        <button
                          type="button"
                          className="product-action-btn"
                          onClick={() => handleSelectPurchaseDealer('')}
                        >
                          <Plus />
                          <span>New</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {purchaseDealerError && <div className="auth-error">{purchaseDealerError}</div>}
                  {purchaseDealerMessage && (
                    <div className="save-success">{purchaseDealerMessage}</div>
                  )}

                  <label className="auth-field">
                    <span>Select Existing Dealer (optional)</span>
                    <select
                      className="auth-select"
                      value={purchaseDealerId}
                      onChange={(e) => handleSelectPurchaseDealer(e.target.value)}
                    >
                      <option value="">
                        {dealers.length > 0
                          ? 'Create a new dealer (or select saved dealer)'
                          : 'No saved dealers yet — enter details below'}
                      </option>
                      {dealers.map((dealer) => (
                        <option key={dealer.id} value={dealer.id}>
                          {dealer.dealerName} — {dealer.company}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>Dealer Name *</span>
                    <input
                      type="text"
                      value={purchaseDealerName}
                      onChange={(e) => {
                        setPurchaseDealerName(e.target.value);
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter dealer name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number *</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={purchaseDealerPhone}
                      onChange={(e) => {
                        setPurchaseDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder='Enter phone number (numbers only, or "-" if none)'
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Company Name *</span>
                    <input
                      type="text"
                      value={purchaseDealerCompany}
                      onChange={(e) => {
                        setPurchaseDealerCompany(e.target.value);
                        setPurchaseDealerError('');
                        setPurchaseDealerMessage('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      placeholder="Enter company name"
                      required
                    />
                  </label>

                  {purchaseDealerExtraFields.length > 0 && (
                    <div className="dynamic-fields">
                      {purchaseDealerExtraFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) =>
                              handlePurchaseDealerExtraFieldChange(
                                field.id,
                                'name',
                                e.target.value
                              )
                            }
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) =>
                              handlePurchaseDealerExtraFieldChange(
                                field.id,
                                'value',
                                e.target.value
                              )
                            }
                            placeholder="Value"
                            aria-label={`Extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() => handleRemovePurchaseDealerExtraField(field.id)}
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="add-field-btn"
                    onClick={handleAddPurchaseDealerExtraField}
                  >
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <hr className="purchase-section-divider" />

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Product Information</h3>
                  </div>

                  {purchaseProductEntries.map((entry, entryIndex) => (
                    <div key={entry.entryId} className="purchase-product-block">
                      <div className="purchase-subsection-header">
                        <span className="purchase-product-badge">
                          Product {entryIndex + 1}
                        </span>
                        <div className="purchase-subsection-actions">
                          <button
                            type="button"
                            className="product-action-btn"
                            onClick={() => handleSavePurchaseProductEntry(entry.entryId)}
                          >
                            <span>{entry.productId ? 'Update Product' : 'Save Product'}</span>
                          </button>
                          {entry.productId && (
                            <button
                              type="button"
                              className="product-action-btn"
                              onClick={() => handleSelectPurchaseProduct(entry.entryId, '')}
                            >
                              <Plus />
                              <span>New</span>
                            </button>
                          )}
                          {purchaseProductEntries.length > 1 && (
                            <button
                              type="button"
                              className="product-action-btn product-delete-btn"
                              onClick={() => handleRemovePurchaseProductEntry(entry.entryId)}
                            >
                              <Trash2 />
                              <span>Remove</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {entry.error && <div className="auth-error">{entry.error}</div>}
                      {entry.message && <div className="save-success">{entry.message}</div>}

                      <div className="discount-row">
                        <label className="auth-field">
                          <span>Select Existing Product (optional)</span>
                          <select
                            className="auth-select"
                            value={entry.productId}
                            onChange={(e) =>
                              handleSelectPurchaseProduct(entry.entryId, e.target.value)
                            }
                          >
                            <option value="">
                              {products.length > 0
                                ? 'Enter new (or select saved product)'
                                : 'No saved products yet'}
                            </option>
                            {products.map((product) => (
                              <option key={product.id} value={product.id}>
                                {product.productName}
                                {product.size || product.color
                                  ? ` — ${[product.size, product.color].filter(Boolean).join(' / ')}`
                                  : ''}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="auth-field">
                          <span>Required Product (optional)</span>
                          <select
                            className="auth-select"
                            value={entry.requiredProductId}
                            onChange={(e) =>
                              handleSelectRequiredProduct(entry.entryId, e.target.value)
                            }
                          >
                            <option value="">
                              {toBePurchasedItems.length > 0
                                ? 'Select from To be Purchased List'
                                : 'No required products yet'}
                            </option>
                            {toBePurchasedItems.map((item) => (
                              <option key={item.id} value={item.id}>
                                {item.productName}
                                {item.size || item.color
                                  ? ` — ${[item.size, item.color].filter(Boolean).join(' / ')}`
                                  : ''}
                                {item.status === 'purchased' ? ' (Purchased)' : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>

                      <label className="auth-field">
                        <span>Product Name *</span>
                        <input
                          type="text"
                          value={entry.productName}
                          onChange={(e) =>
                            handleUpdatePurchaseProductField(
                              entry.entryId,
                              'productName',
                              e.target.value
                            )
                          }
                          placeholder="Enter product name"
                          required
                        />
                      </label>

                      <label className="auth-field">
                        <span>Size *</span>
                        <input
                          type="text"
                          value={entry.size}
                          onChange={(e) =>
                            handleUpdatePurchaseProductField(entry.entryId, 'size', e.target.value)
                          }
                          placeholder="Enter size"
                          required
                        />
                      </label>

                      <label className="auth-field">
                        <span>Color *</span>
                        <input
                          type="text"
                          value={entry.color}
                          onChange={(e) =>
                            handleUpdatePurchaseProductField(entry.entryId, 'color', e.target.value)
                          }
                          placeholder="Enter color"
                          required
                        />
                      </label>

                      <label className="auth-field">
                        <span>Purchase Price *</span>
                        <div className="currency-input-wrap">
                          <span className="currency-symbol" aria-hidden="true">
                            ৳
                          </span>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={entry.price}
                            onChange={(e) =>
                              handleUpdatePurchaseProductField(
                                entry.entryId,
                                'price',
                                sanitizeDecimalOrHyphen(e.target.value)
                              )
                            }
                            placeholder='Enter purchase price (numbers only, or "-" if none)'
                            required
                          />
                        </div>
                      </label>

                      <label className="auth-field">
                        <span>Purchase Quantity *</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={entry.purchaseQuantity}
                          onChange={(e) =>
                            handleUpdatePurchaseProductField(
                              entry.entryId,
                              'purchaseQuantity',
                              sanitizeNumericOrHyphen(e.target.value)
                            )
                          }
                          placeholder='Enter purchase quantity (numbers only, or "-" if none)'
                          required
                        />
                      </label>

                      <label className="auth-field">
                        <span>Total Cost *</span>
                        <div className="currency-input-wrap">
                          <span className="currency-symbol" aria-hidden="true">
                            ৳
                          </span>
                          <input
                            type="text"
                            className="readonly-input"
                            value={computeTotalCost(entry.price, entry.purchaseQuantity)}
                            placeholder="Auto-calculated (Purchase Price × Purchase Quantity)"
                            readOnly
                            required
                          />
                        </div>
                      </label>

                      {entry.extraFields.length > 0 && (
                        <div className="dynamic-fields">
                          {entry.extraFields.map((field, fieldIndex) => (
                            <div key={field.id} className="dynamic-field-row">
                              <input
                                type="text"
                                className="field-input"
                                value={field.name}
                                onChange={(e) =>
                                  handlePurchaseProductExtraFieldChange(
                                    entry.entryId,
                                    field.id,
                                    'name',
                                    e.target.value
                                  )
                                }
                                placeholder={`Extra field ${fieldIndex + 1} name`}
                                aria-label={`Extra field ${fieldIndex + 1} name`}
                              />
                              <input
                                type="text"
                                className="field-input"
                                value={field.value}
                                onChange={(e) =>
                                  handlePurchaseProductExtraFieldChange(
                                    entry.entryId,
                                    field.id,
                                    'value',
                                    e.target.value
                                  )
                                }
                                placeholder="Value"
                                aria-label={`Extra field ${fieldIndex + 1} value`}
                              />
                              <button
                                type="button"
                                className="remove-field-btn"
                                onClick={() =>
                                  handleRemovePurchaseProductExtraField(entry.entryId, field.id)
                                }
                                aria-label="Remove field"
                              >
                                <Trash2 />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        className="add-field-btn"
                        onClick={() => handleAddPurchaseProductExtraField(entry.entryId)}
                      >
                        <Plus />
                        <span>Add Field</span>
                      </button>
                    </div>
                  ))}

                  <button
                    type="button"
                    className="add-field-btn add-product-entry-btn"
                    onClick={handleAddPurchaseProductEntry}
                  >
                    <Plus />
                    <span>Add Another Product</span>
                  </button>

                  <hr className="purchase-section-divider" />

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Pricing &amp; Profit</h3>
                  </div>

                  {purchaseProductEntries.map((entry, entryIndex) => {
                    const computed = computePricingFromSellingPrice(
                      entry.price,
                      entry.sellingPrice,
                      entry.purchaseQuantity,
                      purchaseDiscount
                    );
                    return (
                      <div key={`pricing-${entry.entryId}`} className="purchase-pricing-block">
                        {purchaseProductEntries.length > 1 && (
                          <div className="purchase-product-badge">
                            Product {entryIndex + 1}
                            {entry.productName.trim() ? ` — ${entry.productName.trim()}` : ''}
                          </div>
                        )}

                        <div className="auth-field">
                          <div className="field-label-row">
                            <span>Selling Price *</span>
                            <div className="unit-switch" role="group" aria-label="Selling Price unit">
                              <button
                                type="button"
                                className={`unit-switch-btn ${entry.sellingPriceMode === 'taka' ? 'active' : ''
                                  }`}
                                onClick={() =>
                                  handleToggleEntryUnitMode(
                                    entry.entryId,
                                    'sellingPriceMode',
                                    'taka'
                                  )
                                }
                              >
                                ৳
                              </button>
                              <button
                                type="button"
                                className={`unit-switch-btn ${entry.sellingPriceMode === 'percent' ? 'active' : ''
                                  }`}
                                onClick={() =>
                                  handleToggleEntryUnitMode(
                                    entry.entryId,
                                    'sellingPriceMode',
                                    'percent'
                                  )
                                }
                              >
                                %
                              </button>
                            </div>
                          </div>

                          {entry.sellingPriceMode === 'taka' ? (
                            <div className="currency-input-wrap">
                              <span className="currency-symbol" aria-hidden="true">
                                ৳
                              </span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={entry.sellingPrice}
                                onChange={(e) =>
                                  handleUpdatePurchaseProductField(
                                    entry.entryId,
                                    'sellingPrice',
                                    sanitizeDecimalOrHyphen(e.target.value)
                                  )
                                }
                                placeholder="Enter selling price in ৳"
                                required
                              />
                            </div>
                          ) : (
                            <div className="percent-input-wrap">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={entry.sellingPricePercent}
                                onChange={(e) =>
                                  handleUpdateSellingPricePercent(entry.entryId, e.target.value)
                                }
                                placeholder="Enter selling price % (e.g. 120)"
                                required
                              />
                              <span className="percent-symbol" aria-hidden="true">
                                %
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="discount-row">
                          <div className="auth-field">
                            <div className="field-label-row">
                              <span>Profit *</span>
                              <div className="unit-switch" role="group" aria-label="Profit unit">
                                <button
                                  type="button"
                                  className={`unit-switch-btn ${entry.profitMode === 'taka' ? 'active' : ''
                                    }`}
                                  onClick={() =>
                                    handleToggleEntryUnitMode(entry.entryId, 'profitMode', 'taka')
                                  }
                                >
                                  ৳
                                </button>
                                <button
                                  type="button"
                                  className={`unit-switch-btn ${entry.profitMode === 'percent' ? 'active' : ''
                                    }`}
                                  onClick={() =>
                                    handleToggleEntryUnitMode(
                                      entry.entryId,
                                      'profitMode',
                                      'percent'
                                    )
                                  }
                                >
                                  %
                                </button>
                              </div>
                            </div>

                            {entry.profitMode === 'taka' ? (
                              <div className="currency-input-wrap">
                                <span className="currency-symbol" aria-hidden="true">
                                  ৳
                                </span>
                                <input
                                  type="text"
                                  className="readonly-input"
                                  value={computed.profitAmount}
                                  placeholder="Auto-calculated"
                                  readOnly
                                  required
                                />
                              </div>
                            ) : (
                              <div className="percent-input-wrap">
                                <input
                                  type="text"
                                  className="readonly-input"
                                  value={computed.profitPercent}
                                  placeholder="Auto-calculated"
                                  readOnly
                                  required
                                />
                                <span className="percent-symbol" aria-hidden="true">
                                  %
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="auth-field">
                            <div className="field-label-row">
                              <span>Profit Per Unit</span>
                              <div
                                className="unit-switch"
                                role="group"
                                aria-label="Profit Per Unit unit"
                              >
                                <button
                                  type="button"
                                  className={`unit-switch-btn ${entry.profitPerUnitMode === 'taka' ? 'active' : ''
                                    }`}
                                  onClick={() =>
                                    handleToggleEntryUnitMode(
                                      entry.entryId,
                                      'profitPerUnitMode',
                                      'taka'
                                    )
                                  }
                                >
                                  ৳
                                </button>
                                <button
                                  type="button"
                                  className={`unit-switch-btn ${entry.profitPerUnitMode === 'percent' ? 'active' : ''
                                    }`}
                                  onClick={() =>
                                    handleToggleEntryUnitMode(
                                      entry.entryId,
                                      'profitPerUnitMode',
                                      'percent'
                                    )
                                  }
                                >
                                  %
                                </button>
                              </div>
                            </div>

                            {entry.profitPerUnitMode === 'taka' ? (
                              <div className="currency-input-wrap">
                                <span className="currency-symbol" aria-hidden="true">
                                  ৳
                                </span>
                                <input
                                  type="text"
                                  className="readonly-input"
                                  value={computed.profitPerUnitAmount}
                                  placeholder="Auto-calculated"
                                  readOnly
                                />
                              </div>
                            ) : (
                              <div className="percent-input-wrap">
                                <input
                                  type="text"
                                  className="readonly-input"
                                  value={computed.profitPerUnitPercent}
                                  placeholder="Auto-calculated"
                                  readOnly
                                />
                                <span className="percent-symbol" aria-hidden="true">
                                  %
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {purchasePricingExtraFields.length > 0 && (
                    <div className="dynamic-fields">
                      {purchasePricingExtraFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) =>
                              setPurchasePricingExtraFields((prev) =>
                                prev.map((f) =>
                                  f.id === field.id ? { ...f, name: e.target.value } : f
                                )
                              )
                            }
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Pricing extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) =>
                              setPurchasePricingExtraFields((prev) =>
                                prev.map((f) =>
                                  f.id === field.id ? { ...f, value: e.target.value } : f
                                )
                              )
                            }
                            placeholder="Value"
                            aria-label={`Pricing extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() =>
                              setPurchasePricingExtraFields((prev) =>
                                prev.filter((f) => f.id !== field.id)
                              )
                            }
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="add-field-btn"
                    onClick={() =>
                      setPurchasePricingExtraFields((prev) => [...prev, createEmptyField()])
                    }
                  >
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <hr className="purchase-section-divider" />

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Purchase Date &amp; Details</h3>
                  </div>

                  {purchaseDateError && <div className="auth-error">{purchaseDateError}</div>}

                  <label className="auth-field">
                    <span>Date *</span>
                    <input
                      type="date"
                      value={purchaseDate}
                      onChange={(e) => {
                        setPurchaseDate(e.target.value);
                        setPurchaseDateError('');
                        setPurchaseFormError('');
                        setPurchaseFormMessage('');
                      }}
                      required
                    />
                  </label>

                  {purchaseDateExtraFields.length > 0 && (
                    <div className="dynamic-fields">
                      {purchaseDateExtraFields.map((field, index) => (
                        <div key={field.id} className="dynamic-field-row">
                          <input
                            type="text"
                            className="field-input"
                            value={field.name}
                            onChange={(e) =>
                              setPurchaseDateExtraFields((prev) =>
                                prev.map((f) =>
                                  f.id === field.id ? { ...f, name: e.target.value } : f
                                )
                              )
                            }
                            placeholder={`Extra field ${index + 1} name`}
                            aria-label={`Date extra field ${index + 1} name`}
                          />
                          <input
                            type="text"
                            className="field-input"
                            value={field.value}
                            onChange={(e) =>
                              setPurchaseDateExtraFields((prev) =>
                                prev.map((f) =>
                                  f.id === field.id ? { ...f, value: e.target.value } : f
                                )
                              )
                            }
                            placeholder="Value"
                            aria-label={`Date extra field ${index + 1} value`}
                          />
                          <button
                            type="button"
                            className="remove-field-btn"
                            onClick={() =>
                              setPurchaseDateExtraFields((prev) =>
                                prev.filter((f) => f.id !== field.id)
                              )
                            }
                            aria-label="Remove field"
                          >
                            <Trash2 />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    type="button"
                    className="add-field-btn"
                    onClick={() =>
                      setPurchaseDateExtraFields((prev) => [...prev, createEmptyField()])
                    }
                  >
                    <Plus />
                    <span>Add Field</span>
                  </button>

                  <hr className="purchase-section-divider" />

                  <div className="purchase-subsection-header">
                    <h3 className="purchase-subsection-title">Discount &amp; Total</h3>
                  </div>

                  {purchaseDiscountError && (
                    <div className="auth-error">{purchaseDiscountError}</div>
                  )}

                  <label className="auth-field">
                    <span>Total Price</span>
                    <div className="currency-input-wrap">
                      <span className="currency-symbol" aria-hidden="true">
                        ৳
                      </span>
                      <input
                        type="text"
                        className="readonly-input"
                        value={formattedPurchaseTotalBeforeDiscount}
                        placeholder="Auto-calculated sum of all products"
                        readOnly
                      />
                    </div>
                  </label>

                  <div className="discount-row">
                    <label className="auth-field">
                      <span>Discount *</span>
                      <div className="percent-input-wrap">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={purchaseDiscount}
                          onChange={(e) => handleUpdatePurchaseDiscount(e.target.value)}
                          placeholder="Enter discount % (e.g. 0, 10)"
                          required
                        />
                        <span className="percent-symbol" aria-hidden="true">
                          %
                        </span>
                      </div>
                    </label>

                    <label className="auth-field">
                      <span>Price After Discount *</span>
                      <div className="currency-input-wrap">
                        <span className="currency-symbol" aria-hidden="true">
                          ৳
                        </span>
                        <input
                          type="text"
                          className="readonly-input"
                          value={computedPriceAfterDiscount}
                          placeholder="Auto-calculated"
                          readOnly
                          required
                        />
                      </div>
                    </label>
                  </div>

                  <label className="auth-field">
                    <span>Discount Per Unit</span>
                    <div className="currency-input-wrap">
                      <span className="currency-symbol" aria-hidden="true">
                        ৳
                      </span>
                      <input
                        type="text"
                        className="readonly-input"
                        value={computedDiscountPerUnit}
                        placeholder="Auto-calculated"
                        readOnly
                      />
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Purchase
                  </button>
                </form>
              </section>
            )}

            {activePurchaseTab === 'dealer' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${dealerAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setDealerAction('add');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${dealerAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setDealerAction('edit');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${dealerAction === 'delete' ? 'active' : ''
                      }`}
                    onClick={() => {
                      setDealerAction('delete');
                      setEditingDealerId(null);
                      setDealerError('');
                      setDealerMessage('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {dealerAction === 'add' && (
                    <section className="account-card product-form-card">
                      <h2 className="account-title">Add Dealer</h2>

                      <form className="auth-form" onSubmit={handleAddDealer}>
                        {dealerError && <div className="auth-error">{dealerError}</div>}
                        {dealerMessage && <div className="save-success">{dealerMessage}</div>}

                        <label className="auth-field">
                          <span>Dealer Name *</span>
                          <input
                            type="text"
                            value={dealerName}
                            onChange={(e) => {
                              setDealerName(e.target.value);
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder="Enter dealer name"
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Phone Number *</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={dealerPhone}
                            onChange={(e) => {
                              setDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder='Enter phone number (numbers only, or "-" if none)'
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Company Name *</span>
                          <input
                            type="text"
                            value={dealerCompany}
                            onChange={(e) => {
                              setDealerCompany(e.target.value);
                              setDealerError('');
                              setDealerMessage('');
                            }}
                            placeholder="Enter company name"
                            required
                          />
                        </label>

                        {dealerExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {dealerExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleDealerExtraFieldChange(field.id, 'name', e.target.value)
                                  }
                                  placeholder={`Extra field ${index + 1} name`}
                                  aria-label={`Extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleDealerExtraFieldChange(field.id, 'value', e.target.value)
                                  }
                                  placeholder="Value"
                                  aria-label={`Extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() => handleRemoveDealerExtraField(field.id)}
                                  aria-label="Remove field"
                                >
                                  <Trash2 />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          className="add-field-btn"
                          onClick={handleAddDealerExtraField}
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>

                        <button type="submit" className="auth-submit">
                          Add Dealer
                        </button>
                      </form>
                    </section>
                  )}

                  {dealers.length === 0 ? (
                    <div className="search-empty">No dealers added yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any dealer row to add, edit, or delete values.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Dealer Name</th>
                              <th>Phone Number</th>
                              <th>Company Name</th>
                              {dealerExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedDealerExtra && <th>Extra</th>}
                              {(dealerAction === 'edit' || dealerAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {dealers.map((dealer, index) => (
                              <tr
                                key={dealer.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => handleStartEditDealer(dealer)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditDealer(dealer);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td
                                  className={
                                    formatExcelCell(dealer.dealerName) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.dealerName)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(dealer.phoneNumber) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.phoneNumber)}
                                </td>
                                <td
                                  className={
                                    formatExcelCell(dealer.company) === '-'
                                      ? 'excel-cell-empty'
                                      : ''
                                  }
                                >
                                  {formatExcelCell(dealer.company)}
                                </td>
                                {dealerExtraColumns.map((col) => {
                                  const displayVal = formatExcelCell(
                                    getDealerExtraCellValue(dealer, col.key)
                                  );
                                  return (
                                    <td
                                      key={col.key}
                                      className={displayVal === '-' ? 'excel-cell-empty' : ''}
                                    >
                                      {displayVal}
                                    </td>
                                  );
                                })}
                                {hasUnnamedDealerExtra && (() => {
                                  const displayVal = formatExcelCell(
                                    getDealerUnnamedExtraValue(dealer)
                                  );
                                  return (
                                    <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                      {displayVal}
                                    </td>
                                  );
                                })()}
                                {dealerAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditDealer(dealer)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {dealerAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteDealer(dealer.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePurchaseTab === 'invoices' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      invoicesAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setInvoicesAction((prev) => (prev === 'delete' ? null : 'delete'))
                    }
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {invoices.length === 0 ? (
                    <div className="search-empty">No invoices saved yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any invoice row to view, print, download, or delete.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Invoice No</th>
                              <th>Date</th>
                              <th>Dealer Name</th>
                              <th>Company</th>
                              <th>Items</th>
                              <th>Total Price</th>
                              <th>Discount</th>
                              <th>Price After Discount</th>
                              {invoicesAction === 'delete' && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {invoices.map((inv, index) => (
                              <tr
                                key={inv.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => setActiveInvoicePopup(inv)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveInvoicePopup(inv);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td>{inv.invoiceNumber}</td>
                                <td>{formatExcelCell(inv.date)}</td>
                                <td>{formatExcelCell(inv.dealer.dealerName)}</td>
                                <td>{formatExcelCell(inv.dealer.company)}</td>
                                <td>{inv.items.length}</td>
                                <td>{formatTakaCell(inv.totalPrice)}</td>
                                <td>{inv.discountPercent ? `${inv.discountPercent}%` : '-'}</td>
                                <td>{formatTakaCell(inv.priceAfterDiscount)}</td>
                                {invoicesAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteInvoice(inv.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopupDealer && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="dealer-modal-title"
                onClick={handleCancelEditDealer}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupDealerIndex + 1}</span>
                      <h2 id="dealer-modal-title" className="modal-title">
                        Dealer Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditDealer}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedDealer(e, activePopupDealer.id)}
                  >
                    {editDealerError && <div className="auth-error">{editDealerError}</div>}

                    <label className="auth-field">
                      <span>Dealer Name *</span>
                      <input
                        type="text"
                        value={editDealerName}
                        onChange={(e) => {
                          setEditDealerName(e.target.value);
                          setEditDealerError('');
                        }}
                        placeholder="Enter dealer name"
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Phone Number *</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editDealerPhone}
                        onChange={(e) => {
                          setEditDealerPhone(sanitizeNumericOrHyphen(e.target.value));
                          setEditDealerError('');
                        }}
                        placeholder='Enter phone number (numbers only, or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Company Name *</span>
                      <input
                        type="text"
                        value={editDealerCompany}
                        onChange={(e) => {
                          setEditDealerCompany(e.target.value);
                          setEditDealerError('');
                        }}
                        placeholder="Enter company name"
                        required
                      />
                    </label>

                    {editDealerExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editDealerExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                handleEditDealerExtraFieldChange(field.id, 'name', e.target.value)
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                handleEditDealerExtraFieldChange(field.id, 'value', e.target.value)
                              }
                              placeholder="Value"
                              aria-label={`Extra field ${fieldIndex + 1} value`}
                            />
                            <button
                              type="button"
                              className="remove-field-btn"
                              onClick={() => handleRemoveEditDealerExtraField(field.id)}
                              aria-label="Delete field"
                            >
                              <Trash2 />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <button
                      type="button"
                      className="add-field-btn"
                      onClick={handleAddEditDealerExtraField}
                    >
                      <Plus />
                      <span>Add Field</span>
                    </button>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditDealer}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteDealer(activePopupDealer.id)}
                      >
                        <Trash2 />
                        <span>Delete Dealer</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'staff' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeStaffTab === 'create-staff' ? 'active' : ''}`}
                onClick={handleOpenCreateStaffTab}
              >
                <UserPlus />
                <span>Create Staff</span>
              </button>
            </div>

            {activeStaffTab === 'create-staff' && (
              <section className="account-card">
                <h2 className="account-title">Create Staff</h2>

                <form className="auth-form" onSubmit={handleCreateStaff}>
                  {staffError && <div className="auth-error">{staffError}</div>}
                  {staffMessage && <div className="save-success">{staffMessage}</div>}

                  <label className="auth-field">
                    <span>Name</span>
                    <input
                      type="text"
                      value={staffName}
                      onChange={(e) => {
                        setStaffName(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter staff name"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number</span>
                    <input
                      type="tel"
                      value={staffPhone}
                      onChange={(e) => {
                        setStaffPhone(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter phone number"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Email</span>
                    <input
                      type="email"
                      value={staffEmail}
                      onChange={(e) => {
                        setStaffEmail(e.target.value);
                        setStaffError('');
                        setStaffMessage('');
                      }}
                      placeholder="Enter staff email"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Password</span>
                    <div className="password-wrap">
                      <input
                        type={showStaffPassword ? 'text' : 'password'}
                        value={staffPassword}
                        onChange={(e) => {
                          setStaffPassword(e.target.value);
                          setStaffError('');
                          setStaffMessage('');
                        }}
                        placeholder="Enter password"
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowStaffPassword((prev) => !prev)}
                        aria-label={showStaffPassword ? 'Hide password' : 'Show password'}
                      >
                        {showStaffPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Create Staff
                  </button>
                </form>
              </section>
            )}
          </div>
        )}

        {activePage === 'settings' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${activeSettingsTab === 'my-account' ? 'active' : ''}`}
                onClick={handleOpenMyAccountTab}
              >
                <User />
                <span>My Account</span>
              </button>
            </div>

            {activeSettingsTab === 'my-account' && (
              <section className="account-card">
                <h2 className="account-title">My Account</h2>

                <form className="auth-form" onSubmit={handleSaveAccount}>
                  {saveMessage && <div className="save-success">{saveMessage}</div>}

                  <label className="auth-field">
                    <span>Name</span>
                    <input
                      type="text"
                      value={editName}
                      onChange={(e) => {
                        setEditName(e.target.value);
                        setSaveMessage('');
                      }}
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Email</span>
                    <input
                      type="email"
                      value={editEmail}
                      onChange={(e) => {
                        setEditEmail(e.target.value);
                        setSaveMessage('');
                      }}
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Phone Number</span>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => {
                        setEditPhone(e.target.value);
                        setSaveMessage('');
                      }}
                      placeholder="Enter phone number"
                    />
                  </label>

                  <label className="auth-field">
                    <span>Password</span>
                    <div className="password-wrap">
                      <input
                        type={showEditPassword ? 'text' : 'password'}
                        value={editPassword}
                        onChange={(e) => {
                          setEditPassword(e.target.value);
                          setSaveMessage('');
                        }}
                        required
                      />
                      <button
                        type="button"
                        className="password-toggle"
                        onClick={() => setShowEditPassword((prev) => !prev)}
                        aria-label={showEditPassword ? 'Hide password' : 'Show password'}
                      >
                        {showEditPassword ? <EyeOff /> : <Eye />}
                      </button>
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Changes
                  </button>
                </form>
              </section>
            )}
          </div>
        )}
      </main>
      {congratsInvoice && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="congrats-modal-title"
          onClick={() => setCongratsInvoice(null)}
        >
          <div className="modal-card congrats-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="congrats-icon">
              <Check />
            </div>
            <h2 id="congrats-modal-title" className="congrats-title">
              Congratulations!!! Product successfully purchased.
            </h2>
            <p className="congrats-sub">
              Invoice <strong>{congratsInvoice.invoiceNumber}</strong> has been saved automatically
              to the Invoices tab.
            </p>
            <div className="congrats-actions">
              <button
                type="button"
                className="product-save-btn invoice-gen-btn"
                onClick={() => {
                  const inv = congratsInvoice;
                  setCongratsInvoice(null);
                  setActiveInvoicePopup(inv);
                }}
              >
                <Receipt />
                <span>Generate Invoice</span>
              </button>
              <button
                type="button"
                className="product-cancel-btn"
                onClick={() => setCongratsInvoice(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {activeInvoicePopup && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
          onClick={() => setActiveInvoicePopup(null)}
        >
          <div className="modal-card invoice-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header invoice-modal-topbar">
              <div className="invoice-modal-title-group">
                <h2 id="invoice-modal-title" className="modal-title">
                  Purchase Invoice — {activeInvoicePopup.invoiceNumber}
                </h2>
              </div>
              <div className="invoice-modal-actions">
                <button
                  type="button"
                  className="product-action-btn"
                  onClick={() => printInvoiceDocument(activeInvoicePopup)}
                >
                  <Printer />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  className="product-save-btn invoice-gen-btn"
                  onClick={() => downloadInvoiceDocument(activeInvoicePopup)}
                >
                  <Download />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  className="product-action-btn product-delete-btn"
                  onClick={() => handleDeleteInvoice(activeInvoicePopup.id)}
                >
                  <Trash2 />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setActiveInvoicePopup(null)}
                  aria-label="Close invoice"
                >
                  <X />
                </button>
              </div>
            </div>

            <div className="invoice-sheet">
              <div className="invoice-sheet-header">
                <div className="brand invoice-brand">
                  <div className="brand-box" aria-hidden="true">
                    A
                  </div>
                  <div className="brand-name">Axelon</div>
                </div>
                <div className="invoice-meta">
                  <div className="invoice-meta-label">PURCHASE INVOICE</div>
                  <div>
                    Invoice No: <strong>{activeInvoicePopup.invoiceNumber}</strong>
                  </div>
                  <div>Date: {formatExcelCell(activeInvoicePopup.date)}</div>
                </div>
              </div>

              <div className="invoice-info-grid">
                <div className="invoice-info-box">
                  <h3>Dealer Information</h3>
                  <div>
                    <span>Dealer Name:</span>{' '}
                    <strong>{formatExcelCell(activeInvoicePopup.dealer.dealerName)}</strong>
                  </div>
                  <div>
                    <span>Phone:</span>{' '}
                    <strong>{formatExcelCell(activeInvoicePopup.dealer.phoneNumber)}</strong>
                  </div>
                  <div>
                    <span>Company:</span>{' '}
                    <strong>{formatExcelCell(activeInvoicePopup.dealer.company)}</strong>
                  </div>
                  {activeInvoicePopup.dealer.extraFields.map((field) => (
                    <div key={field.id}>
                      <span>{field.name || 'Detail'}:</span>{' '}
                      <strong>{formatExcelCell(field.value)}</strong>
                    </div>
                  ))}
                </div>

                <div className="invoice-info-box">
                  <h3>Purchase Details</h3>
                  <div>
                    <span>Purchase Date:</span>{' '}
                    <strong>{formatExcelCell(activeInvoicePopup.date)}</strong>
                  </div>
                  <div>
                    <span>Total Items:</span> <strong>{activeInvoicePopup.items.length}</strong>
                  </div>
                  {activeInvoicePopup.dateExtraFields.map((field) => (
                    <div key={field.id}>
                      <span>{field.name || 'Detail'}:</span>{' '}
                      <strong>{formatExcelCell(field.value)}</strong>
                    </div>
                  ))}
                </div>
              </div>

              <div className="excel-table-wrap invoice-table-wrap">
                <table className="excel-table">
                  <thead>
                    <tr>
                      <th className="excel-col-num">#</th>
                      <th>Product</th>
                      <th>Size</th>
                      <th>Color</th>
                      <th>Purchase Price</th>
                      <th>Qty</th>
                      <th>Total Cost</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeInvoicePopup.items.map((item, idx) => (
                      <tr key={`${activeInvoicePopup.id}-item-${idx}`}>
                        <td className="excel-col-num">{idx + 1}</td>
                        <td>
                          <div className="invoice-item-name">{item.productName}</div>
                          {item.extraFields.length > 0 && (
                            <div className="invoice-item-extras">
                              {item.extraFields
                                .map((f) => `${f.name || 'Extra'}: ${f.value || '-'}`)
                                .join(' | ')}
                            </div>
                          )}
                        </td>
                        <td>{formatExcelCell(item.size)}</td>
                        <td>{formatExcelCell(item.color)}</td>
                        <td>{formatTakaCell(item.purchasePrice)}</td>
                        <td>{formatExcelCell(item.purchaseQuantity)}</td>
                        <td>
                          <strong>{formatTakaCell(item.totalCost)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="invoice-totals">
                <div className="invoice-total-row">
                  <span>Total Price</span>
                  <span>{formatTakaCell(activeInvoicePopup.totalPrice)}</span>
                </div>
                <div className="invoice-total-row">
                  <span>Discount</span>
                  <span>{activeInvoicePopup.discountPercent}%</span>
                </div>
                <div className="invoice-total-row">
                  <span>Discount Per Unit</span>
                  <span>{formatTakaCell(activeInvoicePopup.discountPerUnit)}</span>
                </div>
                <div className="invoice-total-row invoice-total-final">
                  <span>Price After Discount</span>
                  <span>{formatTakaCell(activeInvoicePopup.priceAfterDiscount)}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
