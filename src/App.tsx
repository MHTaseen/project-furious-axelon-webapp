import { FormEvent, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Bell,
  BellOff,
  Check,
  ClipboardList,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileText,
  Filter,
  Globe,
  History,
  Layers,
  LogOut,
  Menu,
  Moon,
  Package,
  Palette,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Ruler,
  Search,
  Settings,
  ShoppingBag,
  ShoppingCart,
  Sun,
  Trash2,
  TrendingDown,
  TrendingUp,
  Truck,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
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

interface Client {
  id: string;
  clientName: string;
  phoneNumber: string;
  email: string;
  extraFields: CustomField[];
  createdAt: string;
}

interface DuePaymentEntry {
  id: string;
  amount: string;
  date: string;
}

interface SaleRecord {
  id: string;
  invoiceNumber: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientExtraFields: CustomField[];
  productId: string;
  productName: string;
  size: string;
  color: string;
  sellingPrice: string;
  quantity: string;
  date: string;
  discountValue: string;
  discountMode: 'taka' | 'percent';
  totalPrice: string;
  priceAfterDiscount: string;
  paidAmount?: string;
  dueAmount?: string;
  duePayments?: DuePaymentEntry[];
  groupId?: string;
  lineIndex?: number;
  extraFields: CustomField[];
  createdAt: string;
}

interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'primary' | 'danger';
  onConfirm: () => void;
}

interface StockPurchaseEntry {
  invoiceNumber: string;
  date: string;
  dealerName: string;
  dealerCompany: string;
  size: string;
  color: string;
  purchasePrice: string;
  quantity: number;
  rawQuantity: string;
  totalCost: string;
  extraFields: CustomField[];
}

interface StockSellEntry {
  invoiceNumber: string;
  date: string;
  clientName: string;
  clientPhone: string;
  size: string;
  color: string;
  sellingPrice: string;
  quantity: number;
  rawQuantity: string;
  totalPrice: string;
  discountLabel: string;
  priceAfterDiscount: string;
  extraFields: CustomField[];
}

interface StockSummaryItem {
  key: string;
  productName: string;
  purchasedQty: number;
  soldQty: number;
  currentQty: number;
  purchaseEntries: StockPurchaseEntry[];
  sellEntries: StockSellEntry[];
}

interface ExpenseRecord {
  id: string;
  category: 'electricity-bill' | 'staff-salary' | 'others';
  date: string;
  detailLabel: string;
  amount: string;
  createdAt: string;
}

interface InvoiceProductItem {
  productId?: string;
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
const SIZES_STORAGE_KEY = 'furious_sizes';
const COLORS_STORAGE_KEY = 'furious_colors';
const CLIENTS_STORAGE_KEY = 'furious_clients';
const SALES_STORAGE_KEY = 'furious_sales';
const EXPENSES_STORAGE_KEY = 'furious_expenses';

const STOCK_WARNING_STORAGE_KEY = 'furious_stock_warning_prefs';
const LOW_STOCK_THRESHOLD = 3;
const STOCK_WARNING_REMIND_HOURS = 15;

interface StockWarningPref {
  off?: boolean;
  snoozeUntil?: string;
}

type HistoryFilterField =
  | 'all'
  | 'clientName'
  | 'productName'
  | 'date'
  | 'quantity'
  | 'color'
  | 'size'
  | 'price'
  | 'invoiceNumber';

function loadStockWarningPrefs(): Record<string, StockWarningPref> {
  try {
    const saved = localStorage.getItem(STOCK_WARNING_STORAGE_KEY);
    if (!saved) return {};
    const parsed = JSON.parse(saved) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed as Record<string, StockWarningPref>;
  } catch {
    return {};
  }
}

function loadExpenses(): ExpenseRecord[] {
  try {
    const raw = localStorage.getItem(EXPENSES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<ExpenseRecord>[]).map((exp, idx) => ({
      id: typeof exp.id === 'string' ? exp.id : `${Date.now()}-${idx}`,
      category:
        exp.category === 'electricity-bill' ||
        exp.category === 'staff-salary' ||
        exp.category === 'others'
          ? exp.category
          : 'others',
      date: typeof exp.date === 'string' && exp.date.trim() ? exp.date : getTodayDateString(),
      detailLabel: typeof exp.detailLabel === 'string' ? exp.detailLabel : '',
      amount: typeof exp.amount === 'string' ? exp.amount : '',
      createdAt: typeof exp.createdAt === 'string' ? exp.createdAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function getExpenseDisplayName(expense: ExpenseRecord): string {
  const detail = expense.detailLabel.trim();
  if (expense.category === 'electricity-bill') {
    return detail ? `Electricity Bill (${detail})` : 'Electricity Bill';
  }
  if (expense.category === 'staff-salary') {
    return detail ? `Staff Salary (${detail})` : 'Staff Salary';
  }
  return detail ? `Others (${detail})` : 'Others';
}

function getExpenseCategoryLabel(category: ExpenseRecord['category']): string {
  if (category === 'electricity-bill') return 'Electricity Bill';
  if (category === 'staff-salary') return 'Staff Salary';
  return 'Others';
}

function loadStringList(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string' && item.trim() !== '')
      : [];
  } catch {
    return [];
  }
}

function loadClients(): Client[] {
  try {
    const raw = localStorage.getItem(CLIENTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Client[]) : [];
  } catch {
    return [];
  }
}

function loadSales(): SaleRecord[] {
  try {
    const raw = localStorage.getItem(SALES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return (parsed as Partial<SaleRecord>[]).map((sale, idx) => ({
      id: typeof sale.id === 'string' ? sale.id : `${Date.now()}-${idx}`,
      invoiceNumber:
        typeof sale.invoiceNumber === 'string' && sale.invoiceNumber.trim()
          ? sale.invoiceNumber
          : `SINV-${String(parsed.length - idx).padStart(4, '0')}`,
      clientId: typeof sale.clientId === 'string' ? sale.clientId : '',
      clientName: typeof sale.clientName === 'string' ? sale.clientName : '',
      clientPhone: typeof sale.clientPhone === 'string' ? sale.clientPhone : '',
      clientEmail: typeof sale.clientEmail === 'string' ? sale.clientEmail : '',
      clientExtraFields: Array.isArray(sale.clientExtraFields) ? sale.clientExtraFields : [],
      productId: typeof sale.productId === 'string' ? sale.productId : '',
      productName: typeof sale.productName === 'string' ? sale.productName : '',
      size: typeof sale.size === 'string' ? sale.size : '',
      color: typeof sale.color === 'string' ? sale.color : '',
      sellingPrice: typeof sale.sellingPrice === 'string' ? sale.sellingPrice : '',
      quantity: typeof sale.quantity === 'string' ? sale.quantity : '',
      date: typeof sale.date === 'string' ? sale.date : '',
      discountValue: typeof sale.discountValue === 'string' ? sale.discountValue : '0',
      discountMode: sale.discountMode === 'percent' ? 'percent' : 'taka',
      totalPrice: typeof sale.totalPrice === 'string' ? sale.totalPrice : '',
      priceAfterDiscount:
        typeof sale.priceAfterDiscount === 'string' ? sale.priceAfterDiscount : '',
      extraFields: Array.isArray(sale.extraFields) ? sale.extraFields : [],
      createdAt: typeof sale.createdAt === 'string' ? sale.createdAt : new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

function parseMultiTokens(value: string): string[] {
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (trimmed === '-') return ['-'];
  return trimmed
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
}

function joinMultiTokens(tokens: string[]): string {
  return tokens.join(', ');
}

function createEmptyField(): CustomField {
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    name: '',
    value: '',
  };
}

interface PurchaseInvoiceDraftItem {
  key: string;
  origIndex: number;
  productName: string;
  size: string;
  color: string;
  purchasePrice: string;
  purchaseQuantity: string;
}

interface PurchaseInvoiceDraft {
  invoiceId: string;
  date: string;
  dealerName: string;
  dealerPhone: string;
  dealerCompany: string;
  discountPercent: string;
  items: PurchaseInvoiceDraftItem[];
}

interface SellFormEntry {
  entryId: string;
  productId: string;
  search: string;
  productName: string;
  size: string;
  color: string;
  sellingPrice: string;
  quantity: string;
  discount: string;
  discountMode: 'taka' | 'percent';
}

function createEmptySellEntry(): SellFormEntry {
  return {
    entryId: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    productId: '',
    search: '',
    productName: '',
    size: '',
    color: '',
    sellingPrice: '',
    quantity: '1',
    discount: '0',
    discountMode: 'taka',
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

function getPurchaseProductIdentityKey(item: {
  productName: string;
  size: string;
  color: string;
}): string | null {
  const name = item.productName.trim().toLowerCase();
  const size = item.size.trim().toLowerCase();
  const color = item.color.trim().toLowerCase();
  if (!name || !size || !color) return null;
  return `${name}|||${size}|||${color}`;
}

function isSamePurchaseProductEntry(
  a: {
    productId?: string;
    requiredProductId?: string;
    productName: string;
    size: string;
    color: string;
  },
  b: {
    productId?: string;
    requiredProductId?: string;
    productName: string;
    size: string;
    color: string;
  }
): boolean {
  if (a.productId && b.productId && a.productId === b.productId) return true;
  if (a.requiredProductId && b.requiredProductId && a.requiredProductId === b.requiredProductId) {
    return true;
  }
  const keyA = getPurchaseProductIdentityKey(a);
  const keyB = getPurchaseProductIdentityKey(b);
  return keyA !== null && keyB !== null && keyA === keyB;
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

function formatSellDiscountLabel(sale: SaleRecord): string {
  const val = sale.discountValue.trim();
  if (!val || val === '-') return '-';
  return sale.discountMode === 'percent' ? `${val}%` : `৳ ${val}`;
}

function getSaleGroupKey(sale: SaleRecord): string {
  return sale.groupId || sale.id;
}

interface SellInvoiceGroup {
  key: string;
  invoiceNumber: string;
  date: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  clientExtraFields: CustomField[];
  lines: SaleRecord[];
  totalQty: number;
  total: number;
  final: number;
  discount: number;
  paid: number;
  due: number;
  createdAt: string;
}

function parseMoney(value: string | undefined): number {
  const n = Number((value ?? '').trim());
  return Number.isFinite(n) ? n : 0;
}

function getSaleLineFinal(sale: SaleRecord): number {
  const raw =
    sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
      ? sale.priceAfterDiscount
      : sale.totalPrice && sale.totalPrice !== '-'
        ? sale.totalPrice
        : computeTotalCost(sale.sellingPrice, sale.quantity);
  return parseMoney(raw);
}

// Sale lines that were sold together share a groupId (one invoice). Older sales are their own group.
function buildSellInvoiceGroups(salesList: SaleRecord[]): SellInvoiceGroup[] {
  const map = new Map<string, SellInvoiceGroup>();
  const order: string[] = [];
  for (const sale of salesList) {
    const key = getSaleGroupKey(sale);
    let group = map.get(key);
    if (!group) {
      group = {
        key,
        invoiceNumber: sale.invoiceNumber,
        date: sale.date,
        clientId: sale.clientId,
        clientName: sale.clientName,
        clientPhone: sale.clientPhone,
        clientEmail: sale.clientEmail,
        clientExtraFields: sale.clientExtraFields ?? [],
        lines: [],
        totalQty: 0,
        total: 0,
        final: 0,
        discount: 0,
        paid: 0,
        due: 0,
        createdAt: sale.createdAt,
      };
      map.set(key, group);
      order.push(key);
    }
    group.lines.push(sale);
  }
  return order.map((key) => {
    const group = map.get(key)!;
    group.lines.sort((a, b) => (a.lineIndex ?? 0) - (b.lineIndex ?? 0));
    for (const line of group.lines) {
      const q = Number(line.quantity.trim());
      if (Number.isFinite(q) && q > 0) group.totalQty += q;
      const total = parseMoney(line.totalPrice || computeTotalCost(line.sellingPrice, line.quantity));
      const final = getSaleLineFinal(line);
      group.total += total;
      group.final += final;
      const due = parseMoney(line.dueAmount ?? '0');
      group.due += due > 0 ? due : 0;
      group.paid += line.paidAmount !== undefined ? parseMoney(line.paidAmount) : final;
    }
    group.total = Math.round(group.total * 100) / 100;
    group.final = Math.round(group.final * 100) / 100;
    group.discount = Math.round((group.total - group.final) * 100) / 100;
    group.paid = Math.round(group.paid * 100) / 100;
    group.due = Math.round(group.due * 100) / 100;
    return group;
  });
}

function getNextSellInvoiceNumber(salesList: SaleRecord[]): string {
  let max = 0;
  for (const sale of salesList) {
    const m = /^SINV-(\d+)$/.exec(sale.invoiceNumber.trim());
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `SINV-${String(max + 1).padStart(4, '0')}`;
}

function buildSellInvoiceDocumentHtml(group: SellInvoiceGroup): string {
  const clientExtrasHtml = group.clientExtraFields
    .filter((f) => f.name.trim() || f.value.trim())
    .map(
      (f) =>
        `<div><span class="label">${escapeHtml(f.name || 'Detail')}:</span> ${escapeHtml(
          f.value || '-'
        )}</div>`
    )
    .join('');

  const rowsHtml = group.lines
    .map((sale, idx) => {
      const productExtras = sale.extraFields
        .filter((f) => f.name.trim() || f.value.trim())
        .map((f) => `${escapeHtml(f.name || 'Extra')}: ${escapeHtml(f.value || '-')}`)
        .join(' | ');
      return `<tr>
          <td class="num">${idx + 1}</td>
          <td>
            <strong>${escapeHtml(sale.productName)}</strong>
            ${productExtras ? `<div class="sub">${productExtras}</div>` : ''}
          </td>
          <td>${escapeHtml(formatExcelCell(sale.size))}</td>
          <td>${escapeHtml(formatExcelCell(sale.color))}</td>
          <td>${escapeHtml(formatTakaCell(sale.sellingPrice))}</td>
          <td>${escapeHtml(formatExcelCell(sale.quantity))}</td>
          <td>${escapeHtml(formatSellDiscountLabel(sale))}</td>
          <td class="right"><strong>${escapeHtml(
            formatTakaCell(sale.priceAfterDiscount || sale.totalPrice)
          )}</strong></td>
        </tr>`;
    })
    .join('');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Sell Invoice ${escapeHtml(group.invoiceNumber)} - Axelon</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color: #0f172a; padding: 32px; background: #ffffff; }
    .invoice { max-width: 820px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 20px; border-bottom: 2px solid #0f172a; margin-bottom: 20px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand-box { width: 34px; height: 34px; border-radius: 8px; background: linear-gradient(135deg, #0c234b 0%, #1d4ed8 55%, #38bdf8 100%); color: #fff; font-weight: 800; font-size: 18px; display: flex; align-items: center; justify-content: center; }
    .brand-name { font-size: 24px; font-weight: 800; letter-spacing: -0.03em; }
    .meta { text-align: right; font-size: 13px; color: #475569; line-height: 1.6; }
    .meta strong { color: #0f172a; font-size: 15px; }
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 22px; }
    .info-box { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; font-size: 13px; line-height: 1.65; background: #f8fafc; }
    .info-box h3 { font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 6px; }
    .label { color: #475569; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 13px; }
    th, td { border: 1px solid #e2e8f0; padding: 10px 12px; text-align: left; vertical-align: top; }
    th { background: #f1f5f9; font-weight: 700; }
    .num { width: 40px; text-align: center; }
    .right { text-align: right; }
    .sub { font-size: 11.5px; color: #64748b; margin-top: 3px; }
    .totals { margin-left: auto; max-width: 320px; font-size: 13.5px; }
    .total-row { display: flex; justify-content: space-between; padding: 6px 0; border-bottom: 1px solid #e2e8f0; }
    .total-row.final { border-bottom: none; border-top: 2px solid #0f172a; padding-top: 10px; margin-top: 4px; font-size: 15px; font-weight: 700; }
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
        <div><strong>SELL INVOICE</strong></div>
        <div>Invoice No: <strong>${escapeHtml(group.invoiceNumber)}</strong></div>
        <div>Date: ${escapeHtml(formatExcelCell(group.date))}</div>
      </div>
    </div>

    <div class="info-grid">
      <div class="info-box">
        <h3>Client Information</h3>
        <div><span class="label">Client Name:</span> ${escapeHtml(formatExcelCell(group.clientName))}</div>
        <div><span class="label">Phone:</span> ${escapeHtml(formatExcelCell(group.clientPhone))}</div>
        <div><span class="label">Email:</span> ${escapeHtml(formatExcelCell(group.clientEmail))}</div>
        ${clientExtrasHtml}
      </div>
      <div class="info-box">
        <h3>Sale Details</h3>
        <div><span class="label">Sale Date:</span> ${escapeHtml(formatExcelCell(group.date))}</div>
        <div><span class="label">Products:</span> ${group.lines.length}</div>
        <div><span class="label">Total Quantity:</span> ${group.totalQty}</div>
      </div>
    </div>

    <table>
      <thead>
        <tr>
          <th class="num">#</th>
          <th>Product</th>
          <th>Size</th>
          <th>Color</th>
          <th>Selling Price</th>
          <th>Qty</th>
          <th>Discount</th>
          <th class="right">Final Price</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="totals">
      <div class="total-row"><span>Total Price</span><span>${escapeHtml(formatTakaCell(roundTwo(group.total)))}</span></div>
      <div class="total-row"><span>Discount</span><span>${escapeHtml(formatTakaCell(roundTwo(group.discount)))}</span></div>
      <div class="total-row final"><span>Grand Total</span><span>${escapeHtml(formatTakaCell(roundTwo(group.final)))}</span></div>
      <div class="total-row"><span>Paid</span><span>${escapeHtml(formatTakaCell(roundTwo(group.paid)))}</span></div>
      <div class="total-row"><span>Due</span><span>${escapeHtml(formatTakaCell(roundTwo(group.due)))}</span></div>
    </div>
  </div>
</body>
</html>`;
}

function printSellInvoiceDocument(group: SellInvoiceGroup): void {
  const html = buildSellInvoiceDocumentHtml(group);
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

function downloadSellInvoiceDocument(group: SellInvoiceGroup): void {
  const html = buildSellInvoiceDocumentHtml(group);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${group.invoiceNumber}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function downloadExcelTable(
  filenameBase: string,
  sheetName: string,
  headers: string[],
  rows: string[][]
): void {
  const headerCells = headers
    .map(
      (h) =>
        `<th style="background:#1b3b6f;color:#ffffff;font-weight:700;border:1px solid #cbd5e1;padding:8px 10px;text-align:left;">${escapeHtml(
          h
        )}</th>`
    )
    .join('');

  const bodyRows = rows
    .map(
      (row) =>
        `<tr>${row
          .map(
            (cell) =>
              `<td style="border:1px solid #cbd5e1;padding:7px 10px;mso-number-format:'\\@';">${escapeHtml(
                cell
              )}</td>`
          )
          .join('')}</tr>`
    )
    .join('');

  const html = `\uFEFF<!doctype html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${escapeHtml(
    sheetName
  )}</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body>
  <table border="1" style="border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
  </table>
</body>
</html>`;

  const blob = new Blob([html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${filenameBase}_${getTodayDateString()}.xls`;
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
  const [sizes, setSizes] = useState<string[]>(() => loadStringList(SIZES_STORAGE_KEY));
  const [colors, setColors] = useState<string[]>(() => loadStringList(COLORS_STORAGE_KEY));
  const [clients, setClients] = useState<Client[]>(loadClients);
  const [sales, setSales] = useState<SaleRecord[]>(loadSales);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(loadExpenses);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [toBePurchasedItems, setToBePurchasedItems] = useState<ToBePurchasedItem[]>(
    loadToBePurchased
  );
  const [invoices, setInvoices] = useState<PurchaseInvoice[]>(loadInvoices);
  const [invoicesAction, setInvoicesAction] = useState<'delete' | null>(null);
  const [congratsInvoice, setCongratsInvoice] = useState<PurchaseInvoice | null>(null);
  const [activeInvoicePopup, setActiveInvoicePopup] = useState<PurchaseInvoice | null>(null);
  const [purchaseInvoiceDraft, setPurchaseInvoiceDraft] = useState<PurchaseInvoiceDraft | null>(null);
  const [purchaseInvoiceEditError, setPurchaseInvoiceEditError] = useState('');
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
    | 'home'
    | 'analytics'
    | 'products'
    | 'purchase'
    | 'sell'
    | 'stock'
    | 'expenses'
    | 'warning'
    | 'client-history'
    | 'staff'
    | 'settings'
  >('home');
  // Low stock warning state
  const [stockWarningPrefs, setStockWarningPrefs] =
    useState<Record<string, StockWarningPref>>(loadStockWarningPrefs);
  const [warningNow, setWarningNow] = useState<number>(() => Date.now());
  const [warningMessage, setWarningMessage] = useState('');

  // Client History state
  const [activeHistoryTab, setActiveHistoryTab] = useState<
    'all-history' | 'search-filter' | 'customer-value'
  >('all-history');
  const [historySearchInput, setHistorySearchInput] = useState('');
  const [historySearchQuery, setHistorySearchQuery] = useState('');
  const [historyFilterField, setHistoryFilterField] = useState<HistoryFilterField>('all');
  const [historyFilterInput, setHistoryFilterInput] = useState('');
  const [historyFilterQuery, setHistoryFilterQuery] = useState('');
  const [historyFilterFrom, setHistoryFilterFrom] = useState('');
  const [historyFilterTo, setHistoryFilterTo] = useState('');
  const [activeCustomerPopupId, setActiveCustomerPopupId] = useState<string | null>(null);

  // Analytics — Selling Analysis card filter
  const [sellingAnalysisMode, setSellingAnalysisMode] = useState<
    'customer-net-worth' | 'customer-product' | 'product'
  >('customer-net-worth');
  const [activePurchaseTab, setActivePurchaseTab] = useState<
    'purchase-form' | 'dealer' | 'invoices' | 'size' | 'color' | null
  >(null);

  // Purchase — Size & Color management state
  const [sizeAction, setSizeAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [newSizeInput, setNewSizeInput] = useState('');
  const [editingSizeIndex, setEditingSizeIndex] = useState<number | null>(null);
  const [editingSizeValue, setEditingSizeValue] = useState('');
  const [sizeError, setSizeError] = useState('');
  const [sizeMessage, setSizeMessage] = useState('');

  const [colorAction, setColorAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [newColorInput, setNewColorInput] = useState('');
  const [editingColorIndex, setEditingColorIndex] = useState<number | null>(null);
  const [editingColorValue, setEditingColorValue] = useState('');
  const [colorError, setColorError] = useState('');
  const [colorMessage, setColorMessage] = useState('');

  // Purchase Form inline quick-add Size/Color inputs per entry
  const [quickSizeInputs, setQuickSizeInputs] = useState<Record<string, string>>({});
  const [quickColorInputs, setQuickColorInputs] = useState<Record<string, string>>({});

  // Sell page state
  const [activeSellTab, setActiveSellTab] = useState<
    'sell-product' | 'sell-invoices' | 'clients' | null
  >(null);
  const [sellInvoicesAction, setSellInvoicesAction] = useState<'delete' | null>(null);
  const [congratsSellInvoice, setCongratsSellInvoice] = useState<string | null>(null);
  const [activeSellInvoicePopup, setActiveSellInvoicePopup] = useState<string | null>(null);
  const [editingSellGroupKey, setEditingSellGroupKey] = useState<string | null>(null);

  // Clients tab management state
  const [clientAction, setClientAction] = useState<'add' | 'edit' | 'delete' | null>(null);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientEmail, setNewClientEmail] = useState('');
  const [newClientExtraFields, setNewClientExtraFields] = useState<CustomField[]>([]);
  const [clientTabError, setClientTabError] = useState('');
  const [clientTabMessage, setClientTabMessage] = useState('');
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [editClientName, setEditClientName] = useState('');
  const [editClientPhone, setEditClientPhone] = useState('');
  const [editClientEmail, setEditClientEmail] = useState('');
  const [editClientExtraFields, setEditClientExtraFields] = useState<CustomField[]>([]);
  const [editClientError, setEditClientError] = useState('');

  const [sellProductSearchInput, setSellProductSearchInput] = useState('');
  const [sellProductSearchQuery, setSellProductSearchQuery] = useState('');

  // Sell Product Form — Client Information state
  const [sellClientSearch, setSellClientSearch] = useState('');
  const [sellClientDropdownOpen, setSellClientDropdownOpen] = useState(false);
  const [quickAddClientOpen, setQuickAddClientOpen] = useState(false);
  const [quickClientName, setQuickClientName] = useState('');
  const [quickClientPhone, setQuickClientPhone] = useState('');
  const [quickClientEmail, setQuickClientEmail] = useState('');
  const [quickClientError, setQuickClientError] = useState('');
  const [sellClientId, setSellClientId] = useState('');
  const [sellClientName, setSellClientName] = useState('-');
  const [sellClientPhone, setSellClientPhone] = useState('-');
  const [sellClientEmail, setSellClientEmail] = useState('-');
  const [sellClientExtraFields, setSellClientExtraFields] = useState<CustomField[]>([]);
  const [sellClientError, setSellClientError] = useState('');

  // Sell Product Form — Product Information state
  const [sellDbProductSearch, setSellDbProductSearch] = useState('');
  const [sellProductDropdownOpen, setSellProductDropdownOpen] = useState(false);
  const [sellProductId, setSellProductId] = useState('');
  const [sellProductName, setSellProductName] = useState('');
  const [sellProductSize, setSellProductSize] = useState('');
  const [sellProductColor, setSellProductColor] = useState('');
  const [sellSellingPrice, setSellSellingPrice] = useState('');
  const [sellProductQuantity, setSellProductQuantity] = useState('');
  const [sellDate, setSellDate] = useState<string>(getTodayDateString);
  const [sellDiscount, setSellDiscount] = useState('');
  const [sellDiscountMode, setSellDiscountMode] = useState<'taka' | 'percent'>('taka');
  const [sellPaidNow, setSellPaidNow] = useState('');
  const [sellProductExtraFields, setSellProductExtraFields] = useState<CustomField[]>([]);
  const [sellFormError, setSellFormError] = useState('');
  const [sellEntries, setSellEntries] = useState<SellFormEntry[]>(() => [createEmptySellEntry()]);
  const [openSellEntryDropdownId, setOpenSellEntryDropdownId] = useState<string | null>(null);
  const [sellSubmitAttempted, setSellSubmitAttempted] = useState(false);
  const [sellFormMessage, setSellFormMessage] = useState('');
  const [clientDuePayInputs, setClientDuePayInputs] = useState<Record<string, string>>({});
  const [clientDuePayError, setClientDuePayError] = useState('');

  // Analytics page controls
  const [analyticsRange, setAnalyticsRange] = useState<
    'all' | 'today' | '7d' | '30d' | 'date' | 'month' | 'year'
  >('all');
  const [analyticsSpecificDate, setAnalyticsSpecificDate] = useState<string>(getTodayDateString);
  const [analyticsSpecificMonth, setAnalyticsSpecificMonth] = useState<string>(() =>
    getTodayDateString().slice(0, 7)
  );
  const [analyticsSpecificYear, setAnalyticsSpecificYear] = useState<string>(() =>
    getTodayDateString().slice(0, 4)
  );
  const [analyticsMetric, setAnalyticsMetric] = useState<'amount' | 'quantity'>('amount');
  const [selectedAnalyticsDate, setSelectedAnalyticsDate] = useState<string | null>(null);
  const [homeAnalyticsPopupOpen, setHomeAnalyticsPopupOpen] = useState(false);

  // Stock page state
  const [activeStockTab, setActiveStockTab] = useState<
    'in-stock' | 'stock-out' | 'current-stock' | null
  >(null);
  const [stockSearchInput, setStockSearchInput] = useState('');
  const [stockSearchQuery, setStockSearchQuery] = useState('');
  const [activeStockPopup, setActiveStockPopup] = useState<{
    mode: 'in-stock' | 'stock-out' | 'current-stock';
    item: StockSummaryItem;
  } | null>(null);

  // Expenses page state
  const [activeExpensesTab, setActiveExpensesTab] = useState<
    'electricity-bill' | 'staff-salary' | 'others' | 'total-expense' | null
  >(null);
  const [electricityMonth, setElectricityMonth] = useState<string>(() =>
    getTodayDateString().slice(0, 7)
  );
  const [electricityAmount, setElectricityAmount] = useState('');
  const [electricityError, setElectricityError] = useState('');
  const [electricityMessage, setElectricityMessage] = useState('');

  const [salaryStaffName, setSalaryStaffName] = useState('');
  const [salaryAmount, setSalaryAmount] = useState('');
  const [salaryError, setSalaryError] = useState('');
  const [salaryMessage, setSalaryMessage] = useState('');

  const [otherExpenseField, setOtherExpenseField] = useState('');
  const [otherExpenseAmount, setOtherExpenseAmount] = useState('');
  const [otherExpenseError, setOtherExpenseError] = useState('');
  const [otherExpenseMessage, setOtherExpenseMessage] = useState('');

  const [totalExpenseAction, setTotalExpenseAction] = useState<'edit' | 'delete' | null>(null);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [editExpenseDate, setEditExpenseDate] = useState('');
  const [editExpenseDetailLabel, setEditExpenseDetailLabel] = useState('');
  const [editExpenseAmount, setEditExpenseAmount] = useState('');
  const [editExpenseError, setEditExpenseError] = useState('');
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

  const requestConfirmation = (
    title: string,
    message: string,
    onConfirm: () => void,
    options?: { confirmLabel?: string; variant?: 'primary' | 'danger' }
  ) => {
    setConfirmDialog({
      title,
      message,
      confirmLabel: options?.confirmLabel ?? 'Confirm',
      variant: options?.variant ?? 'primary',
      onConfirm,
    });
  };

  useEffect(() => {
    if (
      !confirmDialog &&
      !editingDealerId &&
      !editingClientId &&
      !editingProductId &&
      !editingTbpId &&
      !congratsInvoice &&
      !activeInvoicePopup &&
      !congratsSellInvoice &&
      !activeSellInvoicePopup &&
      !activeStockPopup &&
      !editingExpenseId &&
      !homeAnalyticsPopupOpen &&
      !mobileNavOpen
    ) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (confirmDialog) {
          setConfirmDialog(null);
          return;
        }
        if (editingExpenseId) {
          setEditingExpenseId(null);
          setEditExpenseError('');
        }
        if (homeAnalyticsPopupOpen) {
          setHomeAnalyticsPopupOpen(false);
        }
        if (activeStockPopup) {
          setActiveStockPopup(null);
        }
        if (activeSellInvoicePopup) {
          setActiveSellInvoicePopup(null);
        }
        if (congratsSellInvoice) {
          setCongratsSellInvoice(null);
        }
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
        if (editingClientId) {
          setEditingClientId(null);
          setEditClientError('');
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
    confirmDialog,
    editingDealerId,
    editingClientId,
    editingProductId,
    editingTbpId,
    congratsInvoice,
    activeInvoicePopup,
    congratsSellInvoice,
    activeSellInvoicePopup,
    activeStockPopup,
    editingExpenseId,
    homeAnalyticsPopupOpen,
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
    setActiveSellTab(null);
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
    setActiveSellTab(null);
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
    setActiveSellTab(null);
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

  const handleOpenSell = () => {
    setActivePage('sell');
    setActiveSellTab('sell-product');
    setActiveStockTab(null);
    setActiveStockPopup(null);
    setSellProductSearchInput('');
    setSellProductSearchQuery('');
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingProductId(null);
    setEditingTbpId(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenStock = () => {
    setActivePage('stock');
    setActiveStockTab('in-stock');
    setActiveExpensesTab(null);
    setEditingExpenseId(null);
    setStockSearchInput('');
    setStockSearchQuery('');
    setActiveStockPopup(null);
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setActiveSellTab(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingClientId(null);
    setEditingProductId(null);
    setEditingTbpId(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenExpenses = () => {
    setActivePage('expenses');
    setActiveExpensesTab('electricity-bill');
    setElectricityError('');
    setElectricityMessage('');
    setSalaryError('');
    setSalaryMessage('');
    setOtherExpenseError('');
    setOtherExpenseMessage('');
    setTotalExpenseAction(null);
    setEditingExpenseId(null);
    setEditExpenseError('');
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setActiveSellTab(null);
    setActiveStockTab(null);
    setActiveStockPopup(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingClientId(null);
    setEditingProductId(null);
    setEditingTbpId(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleAddElectricityBill = (e: FormEvent) => {
    e.preventDefault();
    const cleanMonth = electricityMonth.trim();
    const cleanAmount = electricityAmount.trim();
    if (!cleanMonth || !cleanAmount) {
      setElectricityError('Month and Electric Bill are required.');
      setElectricityMessage('');
      return;
    }
    if (!isValidDecimalOrHyphen(cleanAmount)) {
      setElectricityError('Electric Bill must contain numbers only (or "-" if none).');
      setElectricityMessage('');
      return;
    }
    const newExpense: ExpenseRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      category: 'electricity-bill',
      date: getTodayDateString(),
      detailLabel: cleanMonth,
      amount: cleanAmount,
      createdAt: new Date().toISOString(),
    };
    requestConfirmation(
      'Confirm Add Electricity Bill',
      `Are you sure you want to save Electricity Bill for ${cleanMonth} (${formatTakaCell(
        cleanAmount
      )})?`,
      () => {
        const next = [...expenses, newExpense];
        setExpenses(next);
        localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
        setElectricityMonth(getTodayDateString().slice(0, 7));
        setElectricityAmount('');
        setElectricityError('');
        setElectricityMessage('Electricity bill saved to Total Expense.');
      },
      { confirmLabel: 'Save Expense' }
    );
  };

  const handleAddStaffSalary = (e: FormEvent) => {
    e.preventDefault();
    const cleanStaff = salaryStaffName.trim();
    const cleanAmount = salaryAmount.trim();
    if (!cleanStaff || !cleanAmount) {
      setSalaryError('Staff Name and Staff Salary are required.');
      setSalaryMessage('');
      return;
    }
    const matchedStaff = staffAccounts.find(
      (staff) => staff.name.trim().toLowerCase() === cleanStaff.toLowerCase()
    );
    if (!matchedStaff) {
      setSalaryError('Please select a staff member created in Staff Account.');
      setSalaryMessage('');
      return;
    }
    if (!isValidDecimalOrHyphen(cleanAmount)) {
      setSalaryError('Staff Salary must contain numbers only (or "-" if none).');
      setSalaryMessage('');
      return;
    }
    const newExpense: ExpenseRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      category: 'staff-salary',
      date: getTodayDateString(),
      detailLabel: cleanStaff,
      amount: cleanAmount,
      createdAt: new Date().toISOString(),
    };
    requestConfirmation(
      'Confirm Add Staff Salary',
      `Are you sure you want to save Staff Salary for "${cleanStaff}" (${formatTakaCell(
        cleanAmount
      )})?`,
      () => {
        const next = [...expenses, newExpense];
        setExpenses(next);
        localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
        setSalaryStaffName('');
        setSalaryAmount('');
        setSalaryError('');
        setSalaryMessage('Staff salary saved to Total Expense.');
      },
      { confirmLabel: 'Save Expense' }
    );
  };

  const handleAddOtherExpense = (e: FormEvent) => {
    e.preventDefault();
    const cleanField = otherExpenseField.trim();
    const cleanAmount = otherExpenseAmount.trim();
    if (!cleanField || !cleanAmount) {
      setOtherExpenseError('Expense Field and Amount are required.');
      setOtherExpenseMessage('');
      return;
    }
    if (!isValidDecimalOrHyphen(cleanAmount)) {
      setOtherExpenseError('Amount must contain numbers only (or "-" if none).');
      setOtherExpenseMessage('');
      return;
    }
    const newExpense: ExpenseRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      category: 'others',
      date: getTodayDateString(),
      detailLabel: cleanField,
      amount: cleanAmount,
      createdAt: new Date().toISOString(),
    };
    requestConfirmation(
      'Confirm Add Expense',
      `Are you sure you want to save expense "${cleanField}" (${formatTakaCell(cleanAmount)})?`,
      () => {
        const next = [...expenses, newExpense];
        setExpenses(next);
        localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
        setOtherExpenseField('');
        setOtherExpenseAmount('');
        setOtherExpenseError('');
        setOtherExpenseMessage('Expense saved to Total Expense.');
      },
      { confirmLabel: 'Save Expense' }
    );
  };

  const handleStartEditExpense = (expense: ExpenseRecord) => {
    setEditingExpenseId(expense.id);
    setEditExpenseDate(expense.date);
    setEditExpenseDetailLabel(expense.detailLabel);
    setEditExpenseAmount(expense.amount);
    setEditExpenseError('');
  };

  const handleCancelEditExpense = () => {
    setEditingExpenseId(null);
    setEditExpenseDate('');
    setEditExpenseDetailLabel('');
    setEditExpenseAmount('');
    setEditExpenseError('');
  };

  const handleSaveEditedExpense = (e: FormEvent, expenseId: string) => {
    e.preventDefault();
    const cleanDate = editExpenseDate.trim();
    const cleanDetail = editExpenseDetailLabel.trim();
    const cleanAmount = editExpenseAmount.trim();

    if (!cleanDate || !cleanDetail || !cleanAmount) {
      setEditExpenseError('Date, detail field, and amount are required.');
      return;
    }

    const editingExpenseRecord = expenses.find((exp) => exp.id === expenseId);
    if (
      editingExpenseRecord?.category === 'staff-salary' &&
      !staffAccounts.some((staff) => staff.name.trim().toLowerCase() === cleanDetail.toLowerCase())
    ) {
      setEditExpenseError('Please select a staff member created in Staff Account.');
      return;
    }

    if (!isValidDecimalOrHyphen(cleanAmount)) {
      setEditExpenseError('Amount must contain numbers only (or "-" if none).');
      return;
    }

    requestConfirmation(
      'Confirm Edit Expense',
      `Are you sure you want to update this expense to ${formatTakaCell(cleanAmount)}?`,
      () => {
        const next = expenses.map((exp) =>
          exp.id === expenseId
            ? {
                ...exp,
                date: cleanDate,
                detailLabel: cleanDetail,
                amount: cleanAmount,
              }
            : exp
        );
        setExpenses(next);
        localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
        handleCancelEditExpense();
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteExpense = (expenseId: string) => {
    const target = expenses.find((exp) => exp.id === expenseId);
    requestConfirmation(
      'Confirm Delete Expense',
      `Are you sure you want to delete "${
        target ? getExpenseDisplayName(target) : 'this expense'
      }"?`,
      () => {
        const next = expenses.filter((exp) => exp.id !== expenseId);
        setExpenses(next);
        localStorage.setItem(EXPENSES_STORAGE_KEY, JSON.stringify(next));
        if (editingExpenseId === expenseId) {
          handleCancelEditExpense();
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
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

  const validatePurchaseDealer = (): {
    dealer: Dealer;
    isUpdate: boolean;
    nextDealers: Dealer[];
  } | null => {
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
      return {
        dealer: updatedDealer,
        isUpdate: true,
        nextDealers: dealers.map((d) => (d.id === existing.id ? updatedDealer : d)),
      };
    }

    const newDealer: Dealer = {
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      dealerName: cleanName,
      phoneNumber: cleanPhone,
      company: cleanCompany,
      extraFields: cleanedExtraFields,
      createdAt: new Date().toISOString(),
    };
    return {
      dealer: newDealer,
      isUpdate: false,
      nextDealers: [...dealers, newDealer],
    };
  };

  // Purchase — Size & Color tab handlers + Purchase Form multi-select / quick-add helpers
  const handleOpenSizeTab = () => {
    setActivePurchaseTab('size');
    setSizeAction(null);
    setNewSizeInput('');
    setEditingSizeIndex(null);
    setEditingSizeValue('');
    setSizeError('');
    setSizeMessage('');
    setDealerAction(null);
    setEditingDealerId(null);
  };

  const handleOpenColorTab = () => {
    setActivePurchaseTab('color');
    setColorAction(null);
    setNewColorInput('');
    setEditingColorIndex(null);
    setEditingColorValue('');
    setColorError('');
    setColorMessage('');
    setDealerAction(null);
    setEditingDealerId(null);
  };

  const handleAddSize = (e: FormEvent) => {
    e.preventDefault();
    const clean = newSizeInput.trim();
    if (!clean) {
      setSizeError('Please enter a size.');
      setSizeMessage('');
      return;
    }
    if (sizes.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setSizeError('This size already exists.');
      setSizeMessage('');
      return;
    }
    requestConfirmation(
      'Confirm Add Size',
      `Are you sure you want to add size "${clean}"?`,
      () => {
        const next = [...sizes, clean];
        setSizes(next);
        localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
        setNewSizeInput('');
        setSizeError('');
        setSizeMessage(`Size "${clean}" added.`);
      },
      { confirmLabel: 'Add Size' }
    );
  };

  const handleSaveEditSize = (e: FormEvent, index: number) => {
    e.preventDefault();
    const clean = editingSizeValue.trim();
    if (!clean) {
      setSizeError('Please enter a size.');
      setSizeMessage('');
      return;
    }
    if (sizes.some((s, i) => i !== index && s.toLowerCase() === clean.toLowerCase())) {
      setSizeError('This size already exists.');
      setSizeMessage('');
      return;
    }
    const previous = sizes[index];
    requestConfirmation(
      'Confirm Edit Size',
      `Are you sure you want to update size "${previous}" to "${clean}"?`,
      () => {
        const next = sizes.map((s, i) => (i === index ? clean : s));
        setSizes(next);
        localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
        setEditingSizeIndex(null);
        setEditingSizeValue('');
        setSizeError('');
        setSizeMessage(`Size updated to "${clean}".`);
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteSize = (index: number) => {
    const target = sizes[index];
    requestConfirmation(
      'Confirm Delete Size',
      `Are you sure you want to delete size "${target}"?`,
      () => {
        const next = sizes.filter((_, i) => i !== index);
        setSizes(next);
        localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(next));
        if (editingSizeIndex === index) {
          setEditingSizeIndex(null);
          setEditingSizeValue('');
        }
        setSizeError('');
        setSizeMessage(`Size "${target}" deleted.`);
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  const handleAddColor = (e: FormEvent) => {
    e.preventDefault();
    const clean = newColorInput.trim();
    if (!clean) {
      setColorError('Please enter a color.');
      setColorMessage('');
      return;
    }
    if (colors.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setColorError('This color already exists.');
      setColorMessage('');
      return;
    }
    requestConfirmation(
      'Confirm Add Color',
      `Are you sure you want to add color "${clean}"?`,
      () => {
        const next = [...colors, clean];
        setColors(next);
        localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(next));
        setNewColorInput('');
        setColorError('');
        setColorMessage(`Color "${clean}" added.`);
      },
      { confirmLabel: 'Add Color' }
    );
  };

  const handleSaveEditColor = (e: FormEvent, index: number) => {
    e.preventDefault();
    const clean = editingColorValue.trim();
    if (!clean) {
      setColorError('Please enter a color.');
      setColorMessage('');
      return;
    }
    if (colors.some((c, i) => i !== index && c.toLowerCase() === clean.toLowerCase())) {
      setColorError('This color already exists.');
      setColorMessage('');
      return;
    }
    const previous = colors[index];
    requestConfirmation(
      'Confirm Edit Color',
      `Are you sure you want to update color "${previous}" to "${clean}"?`,
      () => {
        const next = colors.map((c, i) => (i === index ? clean : c));
        setColors(next);
        localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(next));
        setEditingColorIndex(null);
        setEditingColorValue('');
        setColorError('');
        setColorMessage(`Color updated to "${clean}".`);
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteColor = (index: number) => {
    const target = colors[index];
    requestConfirmation(
      'Confirm Delete Color',
      `Are you sure you want to delete color "${target}"?`,
      () => {
        const next = colors.filter((_, i) => i !== index);
        setColors(next);
        localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(next));
        if (editingColorIndex === index) {
          setEditingColorIndex(null);
          setEditingColorValue('');
        }
        setColorError('');
        setColorMessage(`Color "${target}" deleted.`);
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  const handleAddEntryToken = (entryId: string, field: 'size' | 'color', token: string) => {
    const clean = token.trim();
    if (!clean) return;
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        if (entry.entryId !== entryId) return entry;
        if (clean === '-') {
          return { ...entry, [field]: '-', error: '', message: '' };
        }
        const currentTokens = parseMultiTokens(entry[field]).filter((t) => t !== '-');
        if (currentTokens.some((t) => t.toLowerCase() === clean.toLowerCase())) {
          return entry;
        }
        return {
          ...entry,
          [field]: joinMultiTokens([...currentTokens, clean]),
          error: '',
          message: '',
        };
      })
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleRemoveEntryToken = (entryId: string, field: 'size' | 'color', token: string) => {
    setPurchaseProductEntries((prev) =>
      prev.map((entry) => {
        if (entry.entryId !== entryId) return entry;
        const nextTokens = parseMultiTokens(entry[field]).filter(
          (t) => t.toLowerCase() !== token.toLowerCase()
        );
        return { ...entry, [field]: joinMultiTokens(nextTokens), error: '', message: '' };
      })
    );
    setPurchaseFormError('');
    setPurchaseFormMessage('');
  };

  const handleQuickAddSizeFromPurchase = (entryId: string) => {
    const clean = (quickSizeInputs[entryId] ?? '').trim();
    if (!clean) return;
    const existsInMaster = sizes.some((s) => s.toLowerCase() === clean.toLowerCase());
    const masterValue =
      sizes.find((s) => s.toLowerCase() === clean.toLowerCase()) ?? clean;

    if (existsInMaster) {
      handleAddEntryToken(entryId, 'size', masterValue);
      setQuickSizeInputs((prev) => ({ ...prev, [entryId]: '' }));
      return;
    }

    requestConfirmation(
      'Confirm Add New Size',
      `Add new size "${clean}" to the Size chart and select it for this product?`,
      () => {
        const nextSizes = [...sizes, clean];
        setSizes(nextSizes);
        localStorage.setItem(SIZES_STORAGE_KEY, JSON.stringify(nextSizes));
        handleAddEntryToken(entryId, 'size', clean);
        setQuickSizeInputs((prev) => ({ ...prev, [entryId]: '' }));
      },
      { confirmLabel: 'Add Size' }
    );
  };

  const handleQuickAddColorFromPurchase = (entryId: string) => {
    const clean = (quickColorInputs[entryId] ?? '').trim();
    if (!clean) return;
    const existsInMaster = colors.some((c) => c.toLowerCase() === clean.toLowerCase());
    const masterValue =
      colors.find((c) => c.toLowerCase() === clean.toLowerCase()) ?? clean;

    if (existsInMaster) {
      handleAddEntryToken(entryId, 'color', masterValue);
      setQuickColorInputs((prev) => ({ ...prev, [entryId]: '' }));
      return;
    }

    requestConfirmation(
      'Confirm Add New Color',
      `Add new color "${clean}" to the Color chart and select it for this product?`,
      () => {
        const nextColors = [...colors, clean];
        setColors(nextColors);
        localStorage.setItem(COLORS_STORAGE_KEY, JSON.stringify(nextColors));
        handleAddEntryToken(entryId, 'color', clean);
        setQuickColorInputs((prev) => ({ ...prev, [entryId]: '' }));
      },
      { confirmLabel: 'Add Color' }
    );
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

    const duplicateIndex = purchaseProductEntries.findIndex(
      (entry) =>
        entry.entryId !== entryId &&
        isSamePurchaseProductEntry(entry, {
          productId: found.id,
          productName: found.productName,
          size: found.size,
          color: found.color,
        })
    );
    if (duplicateIndex !== -1) {
      setPurchaseProductEntries((prev) =>
        prev.map((entry) =>
          entry.entryId === entryId
            ? {
              ...entry,
              error: `This product is already added as Product ${duplicateIndex + 1} in this Purchase Form. Update its quantity instead.`,
              message: '',
            }
            : entry
        )
      );
      return;
    }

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

    const duplicateIndex = purchaseProductEntries.findIndex(
      (entry) =>
        entry.entryId !== entryId &&
        isSamePurchaseProductEntry(entry, {
          requiredProductId: found.id,
          productName: found.productName,
          size: found.size,
          color: found.color,
        })
    );
    if (duplicateIndex !== -1) {
      setPurchaseProductEntries((prev) =>
        prev.map((entry) =>
          entry.entryId === entryId
            ? {
              ...entry,
              error: `This product is already added as Product ${duplicateIndex + 1} in this Purchase Form. Update its quantity instead.`,
              message: '',
            }
            : entry
        )
      );
      return;
    }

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

    const duplicateIndex = purchaseProductEntries.findIndex(
      (other) => other.entryId !== entryId && isSamePurchaseProductEntry(other, entry)
    );
    if (duplicateIndex !== -1) {
      setPurchaseProductEntries((prev) =>
        prev.map((e) =>
          e.entryId === entryId
            ? {
              ...e,
              error: `Duplicate product: this product is already listed as Product ${duplicateIndex + 1} in this Purchase Form. Update its quantity instead.`,
              message: '',
            }
            : e
        )
      );
      return;
    }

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
    requestConfirmation(
      entry.productId ? 'Confirm Update Product' : 'Confirm Save Product',
      `Are you sure you want to save "${saved.productName}" to All Products?`,
      () => {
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
      },
      { confirmLabel: entry.productId ? 'Update Product' : 'Save Product' }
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

    const dealerResult = validatePurchaseDealer();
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
    const savedPurchaseProductIds: string[] = [];
    const updatedEntries = purchaseProductEntries.map((entry, idx) => {
      const earlierDuplicateIndex = purchaseProductEntries.findIndex(
        (other, otherIdx) => otherIdx < idx && isSamePurchaseProductEntry(other, entry)
      );
      if (earlierDuplicateIndex !== -1) {
        hasEntryError = true;
        return {
          ...entry,
          error: `Duplicate product: already added as Product ${earlierDuplicateIndex + 1} in this Purchase Form. Please remove this duplicate or increase the quantity on Product ${earlierDuplicateIndex + 1}.`,
          message: '',
        };
      }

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
      savedPurchaseProductIds[idx] = saved.id;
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

    const count = purchaseProductEntries.length;
    requestConfirmation(
      'Confirm Purchase',
      `Are you sure you want to complete this purchase of ${count} ${
        count === 1 ? 'product' : 'products'
      } from "${dealerResult.dealer.dealerName}"?`,
      () => {
        setDealers(dealerResult.nextDealers);
        localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(dealerResult.nextDealers));
        setPurchaseDealerId(dealerResult.dealer.id);
        setPurchaseDealerName(dealerResult.dealer.dealerName);
        setPurchaseDealerPhone(dealerResult.dealer.phoneNumber);
        setPurchaseDealerCompany(dealerResult.dealer.company);
        setPurchaseDealerExtraFields(dealerResult.dealer.extraFields.map((f) => ({ ...f })));
        setPurchaseDealerError('');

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
        const invoiceItems: InvoiceProductItem[] = purchaseProductEntries.map((entry, idx) => ({
          productId: savedPurchaseProductIds[idx],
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

        setPurchaseProductEntries([createEmptyPurchaseProductEntry()]);
        setQuickSizeInputs({});
        setQuickColorInputs({});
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
      },
      { confirmLabel: 'Complete Purchase' }
    );
  };

  const handleDeleteInvoice = (invoiceId: string) => {
    const target = invoices.find((inv) => inv.id === invoiceId);
    requestConfirmation(
      'Confirm Delete Invoice',
      `Are you sure you want to delete invoice ${target?.invoiceNumber ?? ''}?`,
      () => {
        const next = invoices.filter((inv) => inv.id !== invoiceId);
        setInvoices(next);
        localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(next));
        if (activeInvoicePopup?.id === invoiceId) {
          setActiveInvoicePopup(null);
        }
        if (purchaseInvoiceDraft?.invoiceId === invoiceId) {
          setPurchaseInvoiceDraft(null);
        }
        if (congratsInvoice?.id === invoiceId) {
          setCongratsInvoice(null);
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  // ===================== Edit Purchase Invoice =====================
  const normalizeText = (v: string | undefined) => (v ?? '').trim().toLowerCase();

  // Finds the product record (All Products) that was created for an invoice item
  const findLinkedProductIds = (inv: PurchaseInvoice): (string | null)[] => {
    const claimed = new Set<string>();
    return inv.items.map((item) => {
      if (item.productId && products.some((p) => p.id === item.productId)) {
        claimed.add(item.productId);
        return item.productId;
      }
      const match = products.find(
        (p) =>
          !claimed.has(p.id) &&
          normalizeText(p.productName) === normalizeText(item.productName) &&
          normalizeText(p.size) === normalizeText(item.size) &&
          normalizeText(p.color) === normalizeText(item.color) &&
          normalizeText(p.price) === normalizeText(item.purchasePrice) &&
          normalizeText(p.purchaseQuantity) === normalizeText(item.purchaseQuantity) &&
          normalizeText(p.date) === normalizeText(inv.date) &&
          (!p.dealerName || normalizeText(p.dealerName) === normalizeText(inv.dealer.dealerName))
      );
      if (match) {
        claimed.add(match.id);
        return match.id;
      }
      return null;
    });
  };

  const handleStartEditPurchaseInvoice = (inv: PurchaseInvoice) => {
    setPurchaseInvoiceEditError('');
    setPurchaseInvoiceDraft({
      invoiceId: inv.id,
      date: inv.date,
      dealerName: inv.dealer.dealerName,
      dealerPhone: inv.dealer.phoneNumber,
      dealerCompany: inv.dealer.company,
      discountPercent: inv.discountPercent ?? '',
      items: inv.items.map((item, idx) => ({
        key: `${inv.id}-${idx}-${Date.now()}`,
        origIndex: idx,
        productName: item.productName,
        size: item.size,
        color: item.color,
        purchasePrice: item.purchasePrice,
        purchaseQuantity: item.purchaseQuantity,
      })),
    });
  };

  const updatePurchaseDraftItem = (key: string, patch: Partial<PurchaseInvoiceDraftItem>) => {
    setPurchaseInvoiceDraft((prev) =>
      prev
        ? { ...prev, items: prev.items.map((it) => (it.key === key ? { ...it, ...patch } : it)) }
        : prev
    );
    setPurchaseInvoiceEditError('');
  };

  const removePurchaseDraftItem = (key: string) => {
    setPurchaseInvoiceDraft((prev) =>
      prev && prev.items.length > 1
        ? { ...prev, items: prev.items.filter((it) => it.key !== key) }
        : prev
    );
    setPurchaseInvoiceEditError('');
  };

  const purchaseDraftTotals = (() => {
    if (!purchaseInvoiceDraft) return { subtotal: 0, after: '', perUnit: '', units: 0 };
    let subtotal = 0;
    let units = 0;
    for (const it of purchaseInvoiceDraft.items) {
      const t = Number(computeTotalCost(it.purchasePrice, it.purchaseQuantity));
      if (Number.isFinite(t)) subtotal += t;
      const q = Number(it.purchaseQuantity.trim());
      if (Number.isFinite(q) && q > 0) units += q;
    }
    subtotal = Math.round(subtotal * 100) / 100;
    const d = purchaseInvoiceDraft.discountPercent.trim();
    const after = computePriceAfterDiscount(subtotal, d || '0') || roundTwo(subtotal);
    const dNum = Number(d);
    const perUnit =
      d && Number.isFinite(dNum) && units > 0 ? roundTwo((subtotal * dNum) / 100 / units) : '';
    return { subtotal, after, perUnit, units };
  })();

  const handleSavePurchaseInvoiceEdit = () => {
    const draft = purchaseInvoiceDraft;
    if (!draft) return;
    const inv = invoices.find((i) => i.id === draft.invoiceId);
    if (!inv) return;

    const reasons: string[] = [];
    if (!draft.date.trim()) reasons.push('Date is required.');
    if (!draft.dealerName.trim()) reasons.push('Dealer Name is required (use "-" if none).');
    const dStr = draft.discountPercent.trim();
    if (dStr && dStr !== '-') {
      const d = Number(dStr);
      if (!Number.isFinite(d) || d < 0 || d > 100) reasons.push('Discount must be between 0 and 100%.');
    }
    draft.items.forEach((it, idx) => {
      const label = `Product ${idx + 1}${it.productName.trim() ? ` (${it.productName.trim()})` : ''}`;
      if (!it.productName.trim()) reasons.push(`${label}: Product Name is required.`);
      if (!it.size.trim()) reasons.push(`${label}: Size is required (use "-" if none).`);
      if (!it.color.trim()) reasons.push(`${label}: Color is required (use "-" if none).`);
      const price = Number(it.purchasePrice.trim());
      if (!it.purchasePrice.trim() || !Number.isFinite(price) || price < 0)
        reasons.push(`${label}: Purchase Price must be a valid number.`);
      const q = Number(it.purchaseQuantity.trim());
      if (!Number.isFinite(q) || q <= 0 || !Number.isInteger(q))
        reasons.push(`${label}: Quantity must be a whole number greater than 0.`);
    });
    if (reasons.length > 0) {
      setPurchaseInvoiceEditError(`Changes can't be saved — reasons:\n• ${reasons.join('\n• ')}`);
      return;
    }

    const linkedIds = findLinkedProductIds(inv);
    const keptOrigIndexes = new Set(draft.items.map((it) => it.origIndex));
    const removedProductIds = new Set(
      linkedIds.filter((id, idx): id is string => !!id && !keptOrigIndexes.has(idx))
    );
    const discount = dStr && dStr !== '-' ? dStr : '0';
    const updatesById = new Map<string, PurchaseInvoiceDraftItem>();
    draft.items.forEach((it) => {
      const id = linkedIds[it.origIndex];
      if (id) updatesById.set(id, it);
    });

    const nextProducts: Product[] = [];
    for (const p of products) {
      if (removedProductIds.has(p.id)) continue;
      const it = updatesById.get(p.id);
      if (!it) {
        nextProducts.push(p);
        continue;
      }
      const price = it.purchasePrice.trim();
      const qty = it.purchaseQuantity.trim();
      const totalCost = computeTotalCost(price, qty);
      const pricing = computePricingFromSellingPrice(price, p.sellingPrice, qty, discount);
      const pNum = Number(price);
      const dNum = Number(discount);
      nextProducts.push({
        ...p,
        productName: it.productName.trim(),
        size: it.size.trim(),
        color: it.color.trim(),
        price,
        purchaseQuantity: qty,
        totalCost,
        discountPercent: dStr && dStr !== '-' ? dStr : p.discountPercent,
        discountPerUnit:
          Number.isFinite(pNum) && Number.isFinite(dNum) ? roundTwo((pNum * dNum) / 100) : p.discountPerUnit,
        priceAfterDiscount:
          computePriceAfterDiscount(Number(totalCost), discount) || p.priceAfterDiscount,
        profit: pricing.profitAmount || p.profit,
        profitPercent: pricing.profitPercent || p.profitPercent,
        profitPerUnit: pricing.profitPerUnitAmount || p.profitPerUnit,
        date: draft.date.trim(),
        dealerName: draft.dealerName.trim(),
        dealerPhone: draft.dealerPhone.trim(),
        dealerCompany: draft.dealerCompany.trim(),
      });
    }

    // Stock check: never let purchased quantity drop below what has already been sold
    const names = new Set<string>();
    inv.items.forEach((it) => names.add(normalizeText(it.productName)));
    draft.items.forEach((it) => names.add(normalizeText(it.productName)));
    const stockProblems: string[] = [];
    for (const name of names) {
      if (!name) continue;
      const purchased = nextProducts.reduce((sum, p) => {
        if (normalizeText(p.productName) !== name) return sum;
        const q = Number((p.purchaseQuantity ?? '').trim());
        return Number.isFinite(q) && q > 0 ? sum + q : sum;
      }, 0);
      const sold = sales.reduce((sum, s) => {
        if (normalizeText(s.productName) !== name) return sum;
        const q = Number((s.quantity ?? '').trim());
        return Number.isFinite(q) && q > 0 ? sum + q : sum;
      }, 0);
      if (sold > purchased) {
        const display =
          products.find((p) => normalizeText(p.productName) === name)?.productName ?? name;
        stockProblems.push(
          `${display}: ${sold} units are already sold, but after this change only ${purchased} would be purchased.`
        );
      }
    }
    if (stockProblems.length > 0) {
      setPurchaseInvoiceEditError(
        `Changes can't be saved — reasons:\n• ${stockProblems.join('\n• ')}`
      );
      return;
    }

    const nextItems: InvoiceProductItem[] = draft.items.map((it) => {
      const original = inv.items[it.origIndex];
      return {
        productId: linkedIds[it.origIndex] ?? original?.productId,
        productName: it.productName.trim(),
        size: it.size.trim(),
        color: it.color.trim(),
        purchasePrice: it.purchasePrice.trim(),
        purchaseQuantity: it.purchaseQuantity.trim(),
        totalCost: computeTotalCost(it.purchasePrice, it.purchaseQuantity),
        extraFields: original?.extraFields ?? [],
      };
    });
    const updatedInvoice: PurchaseInvoice = {
      ...inv,
      date: draft.date.trim(),
      dealer: {
        ...inv.dealer,
        dealerName: draft.dealerName.trim(),
        phoneNumber: draft.dealerPhone.trim(),
        company: draft.dealerCompany.trim(),
      },
      items: nextItems,
      totalPrice: roundTwo(purchaseDraftTotals.subtotal),
      discountPercent: dStr,
      discountPerUnit: purchaseDraftTotals.perUnit,
      priceAfterDiscount: purchaseDraftTotals.after,
    };

    const linkedCount = updatesById.size + removedProductIds.size;
    requestConfirmation(
      'Confirm Invoice Changes',
      `Save changes to purchase invoice ${inv.invoiceNumber}? ${
        linkedCount > 0
          ? `${linkedCount} matching ${linkedCount === 1 ? 'product' : 'products'} in All Products will be updated${
              removedProductIds.size > 0 ? ' (removed lines are deleted from All Products)' : ''
            } so stock stays correct.`
          : 'No matching products were found in All Products, so only the invoice will change.'
      }`,
      () => {
        const nextInvoices = invoices.map((i) => (i.id === inv.id ? updatedInvoice : i));
        setInvoices(nextInvoices);
        localStorage.setItem(INVOICES_STORAGE_KEY, JSON.stringify(nextInvoices));
        setProducts(nextProducts);
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(nextProducts));
        setActiveInvoicePopup(updatedInvoice);
        setPurchaseInvoiceDraft(null);
        setPurchaseInvoiceEditError('');
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleCancelPurchaseInvoiceEdit = () => {
    requestConfirmation(
      'Cancel Editing',
      'Discard your changes to this purchase invoice?',
      () => {
        setPurchaseInvoiceDraft(null);
        setPurchaseInvoiceEditError('');
      },
      { confirmLabel: 'Discard Changes', variant: 'danger' }
    );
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

    requestConfirmation(
      'Confirm Add Dealer',
      `Are you sure you want to add dealer "${cleanName}"?`,
      () => {
        const next = [...dealers, newDealer];
        setDealers(next);
        localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
        setDealerName('');
        setDealerPhone('');
        setDealerCompany('');
        setDealerExtraFields([]);
        setDealerError('');
        setDealerMessage('Dealer added.');
      },
      { confirmLabel: 'Add Dealer' }
    );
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

    requestConfirmation(
      'Confirm Edit Dealer',
      `Are you sure you want to save changes to dealer "${cleanName}"?`,
      () => {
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
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteDealer = (dealerId: string) => {
    const target = dealers.find((d) => d.id === dealerId);
    requestConfirmation(
      'Confirm Delete Dealer',
      `Are you sure you want to delete dealer "${target?.dealerName ?? ''}"?`,
      () => {
        const next = dealers.filter((d) => d.id !== dealerId);
        setDealers(next);
        localStorage.setItem(DEALERS_STORAGE_KEY, JSON.stringify(next));
        if (editingDealerId === dealerId) {
          handleCancelEditDealer();
        }
        if (purchaseDealerId === dealerId) {
          setPurchaseDealerId('');
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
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

    requestConfirmation(
      'Confirm Edit Product',
      `Are you sure you want to save changes to product "${cleanName}"?`,
      () => {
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
      },
      { confirmLabel: 'Save Changes' }
    );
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

    requestConfirmation(
      'Confirm Add Product',
      `Are you sure you want to add "${cleanName}" to the To be Purchased List?`,
      () => {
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
      },
      { confirmLabel: 'Add Product' }
    );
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

    requestConfirmation(
      'Confirm Edit Product',
      `Are you sure you want to save changes to "${cleanName}" in To be Purchased List?`,
      () => {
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
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteTbp = (itemId: string) => {
    const target = toBePurchasedItems.find((item) => item.id === itemId);
    requestConfirmation(
      'Confirm Delete Product',
      `Are you sure you want to delete "${target?.productName ?? ''}" from To be Purchased List?`,
      () => {
        const next = toBePurchasedItems.filter((item) => item.id !== itemId);
        setToBePurchasedItems(next);
        localStorage.setItem(TO_BE_PURCHASED_STORAGE_KEY, JSON.stringify(next));
        if (editingTbpId === itemId) {
          handleCancelEditTbp();
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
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
    const target = products.find((p) => p.id === productId);
    requestConfirmation(
      'Confirm Delete Product',
      `Are you sure you want to delete product "${target?.productName ?? ''}"?`,
      () => {
        const next = products.filter((p) => p.id !== productId);
        setProducts(next);
        localStorage.setItem(PRODUCTS_STORAGE_KEY, JSON.stringify(next));
        if (editingProductId === productId) {
          handleCancelEditProduct();
        }
        setPurchaseProductEntries((prev) =>
          prev.map((entry) => (entry.productId === productId ? { ...entry, productId: '' } : entry))
        );
        if (sellProductId === productId) {
          setSellProductId('');
          setSellProductName('');
        }
        setSellEntries((prev) =>
          prev.map((entry) =>
            entry.productId === productId
              ? { ...createEmptySellEntry(), entryId: entry.entryId }
              : entry
          )
        );
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  // Sell Page — Search & Sell Product Form handlers
  const handleSellSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setSellProductSearchQuery(sellProductSearchInput.trim());
  };

  const normalizedSellSearch = sellProductSearchQuery.trim().toLowerCase();
  const sellSearchedProducts = normalizedSellSearch
    ? products.filter((product) => {
        const searchable = [
          product.productName,
          product.size,
          product.color,
          product.price,
          product.purchaseQuantity,
          product.totalCost,
          product.discountPercent,
          product.sellingPrice,
          product.date,
          product.dealerName ?? '',
          product.dealerPhone ?? '',
          product.dealerCompany ?? '',
          ...product.extraFields.flatMap((f) => [f.name, f.value]),
        ]
          .join(' ')
          .toLowerCase();
        return normalizedSellSearch.split(/\s+/).every((term) => searchable.includes(term));
      })
    : [];

  const filteredClientsForSell = (() => {
    const q = sellClientSearch.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter((client) => {
      const searchable = [
        client.phoneNumber,
        client.clientName,
        client.email,
        ...client.extraFields.flatMap((f) => [f.name, f.value]),
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((term) => searchable.includes(term));
    });
  })();

  const filteredDbProductsForSell = (() => {
    const q = sellDbProductSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter((product) => {
      const searchable = [
        product.productName,
        product.size,
        product.color,
        product.price,
        product.sellingPrice,
        product.dealerName ?? '',
        ...product.extraFields.flatMap((f) => [f.name, f.value]),
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((term) => searchable.includes(term));
    });
  })();

  const selectedSellDbProduct = sellProductId
    ? products.find((p) => p.id === sellProductId) ?? null
    : null;

  const sellAvailableSizes = (() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    const addToken = (val: string) => {
      const clean = val.trim();
      if (!clean || clean === '-') return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    };
    if (selectedSellDbProduct) {
      parseMultiTokens(selectedSellDbProduct.size).forEach(addToken);
    }
    sizes.forEach(addToken);
    return merged;
  })();

  const sellAvailableColors = (() => {
    const merged: string[] = [];
    const seen = new Set<string>();
    const addToken = (val: string) => {
      const clean = val.trim();
      if (!clean || clean === '-') return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(clean);
      }
    };
    if (selectedSellDbProduct) {
      parseMultiTokens(selectedSellDbProduct.color).forEach(addToken);
    }
    colors.forEach(addToken);
    return merged;
  })();

  const storedSellingPricesForSelected = (() => {
    if (!selectedSellDbProduct) return [];
    const seen = new Set<string>();
    const list: string[] = [];
    const addPrice = (p: string) => {
      const clean = p.trim();
      if (!clean || clean === '-') return;
      if (!seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    };
    addPrice(selectedSellDbProduct.sellingPrice);
    products
      .filter(
        (p) =>
          p.productName.trim().toLowerCase() ===
          selectedSellDbProduct.productName.trim().toLowerCase()
      )
      .forEach((p) => addPrice(p.sellingPrice));
    return list;
  })();

  const computedSellTotalPrice = computeTotalCost(sellSellingPrice, sellProductQuantity);

  const computedSellPriceAfterDiscount = (() => {
    if (!computedSellTotalPrice || computedSellTotalPrice === '-') return '';
    const total = Number(computedSellTotalPrice);
    if (!Number.isFinite(total)) return '';
    const dStr = sellDiscount.trim();
    if (!dStr || dStr === '-') return roundTwo(total);
    const d = Number(dStr);
    if (!Number.isFinite(d) || d < 0) return '';
    if (sellDiscountMode === 'percent') {
      if (d > 100) return '';
      return roundTwo(total * (1 - d / 100));
    }
    return roundTwo(Math.max(0, total - d));
  })();

  const handleSelectSellClient = (selectedId: string) => {
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
    if (!selectedId) {
      setSellClientId('');
      setSellClientName('-');
      setSellClientPhone('-');
      setSellClientEmail('-');
      setSellClientExtraFields([]);
      return;
    }
    const found = clients.find((c) => c.id === selectedId);
    if (!found) return;
    setSellClientId(found.id);
    setSellClientName(found.clientName);
    setSellClientPhone(found.phoneNumber);
    setSellClientEmail(found.email);
    setSellClientExtraFields(found.extraFields.map((f) => ({ ...f })));
  };

  const handleOpenQuickAddClient = () => {
    const query = sellClientSearch.trim();
    const isPhoneQuery = /^[0-9+\-\s]{5,}$/.test(query) && /[0-9]/.test(query);
    const isEmailQuery = query.includes('@');

    setQuickClientName(
      sellClientName.trim() || (!isPhoneQuery && !isEmailQuery ? query : '')
    );
    setQuickClientPhone(
      sellClientPhone.trim() || (isPhoneQuery ? sanitizeNumericOrHyphen(query) : '')
    );
    setQuickClientEmail(sellClientEmail.trim() || (isEmailQuery ? query : ''));
    setQuickClientError('');
    setSellClientDropdownOpen(false);
    setQuickAddClientOpen(true);
  };

  const handleConfirmQuickAddClient = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = quickClientName.trim();
    const cleanPhone = quickClientPhone.trim();
    const cleanEmail = quickClientEmail.trim();

    if (!cleanName || !cleanPhone || !cleanEmail) {
      setQuickClientError('Client Name, Phone Number, and Email are required (use "-" if none).');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setQuickClientError('Phone Number must contain numbers only (or "-" if none).');
      return;
    }

    const duplicate = clients.some(
      (c) =>
        c.clientName.trim().toLowerCase() === cleanName.toLowerCase() &&
        c.phoneNumber.trim().toLowerCase() === cleanPhone.toLowerCase() &&
        c.email.trim().toLowerCase() === cleanEmail.toLowerCase()
    );
    if (duplicate) {
      setQuickClientError('Warning: A client with the exact same details already exists.');
      return;
    }

    const newClient: Client = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      clientName: cleanName,
      phoneNumber: cleanPhone,
      email: cleanEmail,
      extraFields: sellClientExtraFields
        .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
        .filter((f) => f.name !== '' || f.value !== ''),
      createdAt: new Date().toISOString(),
    };

    requestConfirmation(
      'Confirm Add Client',
      `Add "${cleanName}" (${cleanPhone}) to your Clients list?`,
      () => {
        const nextClients = [...clients, newClient];
        setClients(nextClients);
        localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(nextClients));

        setSellClientId(newClient.id);
        setSellClientName(newClient.clientName);
        setSellClientPhone(newClient.phoneNumber);
        setSellClientEmail(newClient.email);
        setSellClientExtraFields(newClient.extraFields.map((f) => ({ ...f })));
        setSellClientSearch(`${newClient.phoneNumber} — ${newClient.clientName}`);
        setSellClientError('');
        setSellFormError('');
        setSellFormMessage('Client added to Clients list and selected.');
        setQuickAddClientOpen(false);
        setQuickClientError('');
      },
      { confirmLabel: 'Add Client' }
    );
  };

  const handleAddSellClientExtraField = () => {
    setSellClientExtraFields((prev) => [...prev, createEmptyField()]);
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
  };

  const handleRemoveSellClientExtraField = (id: string) => {
    setSellClientExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSellClientExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setSellClientExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
  };

  const handleSelectSellProduct = (selectedId: string) => {
    setSellFormError('');
    setSellFormMessage('');
    if (!selectedId) {
      setSellProductId('');
      setSellProductName('');
      setSellProductSize('');
      setSellProductColor('');
      setSellSellingPrice('');
      setSellProductQuantity('');
      return;
    }
    const found = products.find((p) => p.id === selectedId);
    if (!found) return;
    // Only auto-fill Product Name; Size, Color, Selling Price, and Quantity are chosen/entered by admin
    setSellProductId(found.id);
    setSellProductName(found.productName);
    setSellProductSize('');
    setSellProductColor('');
    setSellSellingPrice('');
    setSellProductQuantity('');
  };

  const handleAddSellProductExtraField = () => {
    setSellProductExtraFields((prev) => [...prev, createEmptyField()]);
    setSellFormError('');
    setSellFormMessage('');
  };

  const handleRemoveSellProductExtraField = (id: string) => {
    setSellProductExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSellProductExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setSellProductExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setSellFormError('');
    setSellFormMessage('');
  };

  const getAvailableStockForProduct = (productName: string): number => {
    const key = productName.trim().toLowerCase();
    if (!key) return 0;
    const totalPurchased = products.reduce((sum, p) => {
      if (p.productName.trim().toLowerCase() !== key) return sum;
      const q = Number((p.purchaseQuantity ?? '').trim());
      return Number.isFinite(q) && q > 0 ? sum + q : sum;
    }, 0);
    const totalSold = sales.reduce((sum, s) => {
      if (s.productName.trim().toLowerCase() !== key) return sum;
      const q = Number((s.quantity ?? '').trim());
      return Number.isFinite(q) && q > 0 ? sum + q : sum;
    }, 0);
    return Math.max(0, totalPurchased - totalSold);
  };

  // ===================== Sell invoices (one invoice per sale) =====================
  const sellInvoiceGroups = buildSellInvoiceGroups(sales);
  const editingSellGroup = editingSellGroupKey
    ? sellInvoiceGroups.find((g) => g.key === editingSellGroupKey) ?? null
    : null;
  const activeSellInvoice = activeSellInvoicePopup
    ? sellInvoiceGroups.find((g) => g.key === activeSellInvoicePopup) ?? null
    : null;
  const congratsSellGroup = congratsSellInvoice
    ? sellInvoiceGroups.find((g) => g.key === congratsSellInvoice) ?? null
    : null;

  // Stock that can be sold on the form. While editing an invoice, its own quantities count as available.
  const getSellableStock = (productName: string): number => {
    const base = getAvailableStockForProduct(productName);
    if (!editingSellGroup) return base;
    const key = productName.trim().toLowerCase();
    const returned = editingSellGroup.lines.reduce((sum, line) => {
      if (line.productName.trim().toLowerCase() !== key) return sum;
      const q = Number(line.quantity.trim());
      return Number.isFinite(q) && q > 0 ? sum + q : sum;
    }, 0);
    return base + returned;
  };

  // ===================== Multi-product Sell Form =====================
  const normalizeToken = (v: string) => v.trim().toLowerCase();

  const getProductRecordsByName = (name: string): Product[] => {
    const key = normalizeToken(name);
    if (!key) return [];
    return products.filter((p) => normalizeToken(p.productName) === key);
  };

  const getTokens = (value: string): string[] =>
    parseMultiTokens(value || '')
      .map((t) => t.trim())
      .filter((t) => t && t !== '-');

  const getSellVariantOptions = (name: string) => {
    const records = getProductRecordsByName(name);
    const sizesOut: string[] = [];
    const colorsOut: string[] = [];
    for (const r of records) {
      for (const s of getTokens(r.size)) {
        if (!sizesOut.some((x) => normalizeToken(x) === normalizeToken(s))) sizesOut.push(s);
      }
      for (const c of getTokens(r.color)) {
        if (!colorsOut.some((x) => normalizeToken(x) === normalizeToken(c))) colorsOut.push(c);
      }
    }
    return { records, sizes: sizesOut, colors: colorsOut };
  };

  const recordHasToken = (value: string, token: string): boolean => {
    const t = normalizeToken(token);
    const tokens = getTokens(value).map(normalizeToken);
    if (!t || t === '-') return tokens.length === 0;
    return tokens.includes(t);
  };

  // The purchased product record that matches this line's name + size + color
  const findMatchingSellRecord = (entry: SellFormEntry): Product | null => {
    const records = getProductRecordsByName(entry.productName);
    const exact = records.find(
      (r) => recordHasToken(r.size, entry.size) && recordHasToken(r.color, entry.color)
    );
    if (exact) return exact;
    return products.find((p) => p.id === entry.productId) ?? null;
  };

  const computeSellEntryAmounts = (entry: SellFormEntry) => {
    const total = computeTotalCost(entry.sellingPrice, entry.quantity);
    const totalNum = Number(total);
    if (!total || total === '-' || !Number.isFinite(totalNum)) {
      return { total: '', final: '', totalNum: NaN, finalNum: NaN };
    }
    const dStr = entry.discount.trim();
    let finalNum = totalNum;
    if (dStr && dStr !== '-') {
      const d = Number(dStr);
      if (!Number.isFinite(d) || d < 0) return { total, final: '', totalNum, finalNum: NaN };
      if (entry.discountMode === 'percent') {
        if (d > 100) return { total, final: '', totalNum, finalNum: NaN };
        finalNum = totalNum * (1 - d / 100);
      } else {
        finalNum = Math.max(0, totalNum - d);
      }
    }
    finalNum = Math.round(finalNum * 100) / 100;
    return { total, final: roundTwo(finalNum), totalNum, finalNum };
  };

  const sellEntryKey = (entry: SellFormEntry) =>
    `${normalizeToken(entry.productName)}|${normalizeToken(entry.size)}|${normalizeToken(entry.color)}`;

  // Returns every reason this line cannot be sold. Empty list = OK to sell.
  const getSellEntryProblems = (
    entry: SellFormEntry,
    index: number,
    all: SellFormEntry[]
  ): string[] => {
    const problems: string[] = [];
    const dbProduct = entry.productId ? products.find((p) => p.id === entry.productId) : undefined;
    if (!dbProduct) {
      problems.push(
        entry.productId
          ? 'Product not found in database (it may have been deleted). Please select it again.'
          : 'No product selected — choose a product from the database list.'
      );
      return problems;
    }

    const { records, sizes: validSizes, colors: validColors } = getSellVariantOptions(
      entry.productName
    );
    if (records.length === 0) {
      problems.push(`"${entry.productName}" is not in the database.`);
      return problems;
    }

    const size = entry.size.trim();
    const color = entry.color.trim();
    const sizeOk = !size
      ? false
      : size === '-'
        ? validSizes.length === 0
        : validSizes.some((s) => normalizeToken(s) === normalizeToken(size));
    const colorOk = !color
      ? false
      : color === '-'
        ? validColors.length === 0
        : validColors.some((c) => normalizeToken(c) === normalizeToken(color));

    if (!size) problems.push('Size is required.');
    else if (!sizeOk)
      problems.push(
        `Size "${size}" is not available for ${entry.productName}${
          validSizes.length ? ` (available: ${validSizes.join(', ')})` : ' (this product has no size — use "-")'
        }.`
      );
    if (!color) problems.push('Color is required.');
    else if (!colorOk)
      problems.push(
        `Color "${color}" is not available for ${entry.productName}${
          validColors.length ? ` (available: ${validColors.join(', ')})` : ' (this product has no color — use "-")'
        }.`
      );
    if (sizeOk && colorOk) {
      const comboExists = records.some(
        (r) => recordHasToken(r.size, size) && recordHasToken(r.color, color)
      );
      if (!comboExists) {
        problems.push(
          `${entry.productName} was never purchased in size "${size}" with color "${color}".`
        );
      }
    }

    const qtyStr = entry.quantity.trim();
    const qty = Number(qtyStr);
    if (!qtyStr) problems.push('Quantity is required.');
    else if (!Number.isFinite(qty) || qty <= 0 || !Number.isInteger(qty))
      problems.push('Quantity must be a whole number greater than 0.');
    else {
      const available = getSellableStock(entry.productName);
      const usedByEarlierLines = all.reduce((sum, other, otherIdx) => {
        if (otherIdx >= index) return sum;
        if (normalizeToken(other.productName) !== normalizeToken(entry.productName)) return sum;
        const q = Number(other.quantity.trim());
        return Number.isFinite(q) && q > 0 ? sum + q : sum;
      }, 0);
      const remaining = Math.max(0, available - usedByEarlierLines);
      if (remaining <= 0) {
        problems.push(
          usedByEarlierLines > 0
            ? `Out of stock — the earlier line(s) of ${entry.productName} already use all ${available} units.`
            : `${entry.productName} is out of stock (0 units available).`
        );
      } else if (qty > remaining) {
        problems.push(
          `Only ${remaining} ${remaining === 1 ? 'unit' : 'units'} of ${entry.productName} available in stock${
            usedByEarlierLines > 0 ? ' after the earlier line(s)' : ''
          } — you entered ${qty}.`
        );
      }
    }

    const priceStr = entry.sellingPrice.trim();
    const priceNum = Number(priceStr);
    if (!priceStr || priceStr === '-') problems.push('Selling Price is required.');
    else if (!Number.isFinite(priceNum) || priceNum <= 0)
      problems.push('Selling Price must be a number greater than 0.');

    const dStr = entry.discount.trim();
    if (dStr && dStr !== '-') {
      const d = Number(dStr);
      if (!Number.isFinite(d) || d < 0) problems.push('Discount must be a valid number.');
      else if (entry.discountMode === 'percent' && d > 100)
        problems.push('Percentage discount cannot be more than 100%.');
    }

    const amounts = computeSellEntryAmounts(entry);
    if (
      entry.discountMode === 'taka' &&
      dStr &&
      dStr !== '-' &&
      Number.isFinite(amounts.totalNum) &&
      Number(dStr) > amounts.totalNum
    ) {
      problems.push('Discount cannot be more than the Total Price.');
    }

    // Loss check — effective selling price per unit vs effective purchase price per unit
    const matched = findMatchingSellRecord(entry);
    const effUnitPurchase = matched
      ? getEffectiveUnitPrice(matched.price, matched.discountPercent || '0')
      : null;
    if (
      effUnitPurchase !== null &&
      Number.isFinite(amounts.finalNum) &&
      Number.isFinite(qty) &&
      qty > 0
    ) {
      const effUnitSell = amounts.finalNum / qty;
      if (effUnitSell < effUnitPurchase) {
        problems.push(
          `Loss: you would sell at ${formatTakaCell(roundTwo(effUnitSell))}/unit but bought at ${formatTakaCell(
            roundTwo(effUnitPurchase)
          )}/unit (loss of ${formatTakaCell(
            roundTwo((effUnitPurchase - effUnitSell) * qty)
          )}).`
        );
      }
    }

    const dupIndex = all.findIndex(
      (other, otherIdx) =>
        otherIdx < index && other.productId && sellEntryKey(other) === sellEntryKey(entry)
    );
    if (dupIndex !== -1) {
      problems.push(
        `Duplicate of Product ${dupIndex + 1} (same product, size and color) — remove this line and increase the quantity on Product ${dupIndex + 1}.`
      );
    }

    return problems;
  };

  const sellEntryProblems = sellEntries.map((entry, idx) =>
    getSellEntryProblems(entry, idx, sellEntries)
  );
  const sellEntryAmounts = sellEntries.map((entry) => computeSellEntryAmounts(entry));
  const sellOrderSubtotal =
    Math.round(
      sellEntryAmounts.reduce((s, a) => s + (Number.isFinite(a.totalNum) ? a.totalNum : 0), 0) *
        100
    ) / 100;
  const sellOrderGrandTotal =
    Math.round(
      sellEntryAmounts.reduce((s, a) => s + (Number.isFinite(a.finalNum) ? a.finalNum : 0), 0) *
        100
    ) / 100;
  const sellOrderDiscount = Math.round((sellOrderSubtotal - sellOrderGrandTotal) * 100) / 100;
  const sellOrderPaidNum = (() => {
    const p = sellPaidNow.trim();
    if (!p || p === '-') return sellOrderGrandTotal;
    const n = Number(p);
    return Number.isFinite(n) ? n : NaN;
  })();
  const sellOrderDue = Number.isFinite(sellOrderPaidNum)
    ? Math.round(Math.max(0, sellOrderGrandTotal - sellOrderPaidNum) * 100) / 100
    : NaN;

  const getFilteredProductsForEntry = (query: string): Product[] => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter((product) => {
      const searchable = [
        product.productName,
        product.size,
        product.color,
        product.price,
        product.sellingPrice,
        product.dealerName ?? '',
        ...product.extraFields.flatMap((f) => [f.name, f.value]),
      ]
        .join(' ')
        .toLowerCase();
      return q.split(/\s+/).every((term) => searchable.includes(term));
    });
  };

  const updateSellEntry = (entryId: string, patch: Partial<SellFormEntry>) => {
    setSellEntries((prev) => prev.map((e) => (e.entryId === entryId ? { ...e, ...patch } : e)));
    setSellFormError('');
    setSellFormMessage('');
  };

  // Choosing a product auto-fills every field from the purchased product record
  const buildSellEntryAutofill = (found: Product): Partial<SellFormEntry> => {
    const priceCandidate =
      found.sellingPrice && found.sellingPrice !== '-'
        ? found.sellingPrice
        : getProductRecordsByName(found.productName)
            .map((p) => p.sellingPrice)
            .find((p) => p && p !== '-') ?? '';
    return {
      productId: found.id,
      productName: found.productName,
      search: `${found.productName}${
        found.size || found.color
          ? ` — ${[found.size, found.color].filter((v) => v && v !== '-').join(' / ')}`
          : ''
      }`,
      size: getTokens(found.size)[0] ?? '-',
      color: getTokens(found.color)[0] ?? '-',
      sellingPrice: priceCandidate,
      quantity: '1',
      discount: '0',
      discountMode: 'taka',
    };
  };

  const handleSelectSellEntryProduct = (entryId: string, productId: string) => {
    if (!productId) {
      updateSellEntry(entryId, { ...createEmptySellEntry(), entryId });
      return;
    }
    const found = products.find((p) => p.id === productId);
    if (!found) return;
    updateSellEntry(entryId, buildSellEntryAutofill(found));
  };

  // Used by the product search list on the Sell page: fills the first empty line or adds a new one
  const handleAddProductToSellForm = (productId: string) => {
    const found = products.find((p) => p.id === productId);
    if (!found) return;
    const fill = buildSellEntryAutofill(found);
    setSellEntries((prev) => {
      const emptyIdx = prev.findIndex((e) => !e.productId);
      if (emptyIdx !== -1) {
        return prev.map((e, i) => (i === emptyIdx ? { ...e, ...fill } : e));
      }
      return [...prev, { ...createEmptySellEntry(), ...fill }];
    });
    setSellFormError('');
    setSellFormMessage('');
  };

  const handleAddSellEntry = () => {
    setSellEntries((prev) => [...prev, createEmptySellEntry()]);
    setSellFormError('');
    setSellFormMessage('');
  };

  const handleRemoveSellEntry = (entryId: string) => {
    setSellEntries((prev) =>
      prev.length > 1 ? prev.filter((e) => e.entryId !== entryId) : prev
    );
    setSellFormError('');
    setSellFormMessage('');
  };

  const resetSellForm = () => {
    setSellClientSearch('');
    setSellClientId('');
    setSellClientName('-');
    setSellClientPhone('-');
    setSellClientEmail('-');
    setSellClientExtraFields([]);
    setSellEntries([createEmptySellEntry()]);
    setOpenSellEntryDropdownId(null);
    setSellSubmitAttempted(false);
    setSellDate(getTodayDateString());
    setSellPaidNow('');
    setSellProductExtraFields([]);
    setSellClientError('');
    setSellFormError('');
    setEditingSellGroupKey(null);
  };

  const handleCancelEditSellInvoice = () => {
    requestConfirmation(
      'Cancel Editing',
      `Discard your changes to invoice ${editingSellGroup?.invoiceNumber ?? ''}? The invoice will stay as it was.`,
      () => {
        resetSellForm();
        setSellFormMessage('');
      },
      { confirmLabel: 'Discard Changes', variant: 'danger' }
    );
  };

  // Load an existing sell invoice into the Sell Product form so it can be edited
  const handleStartEditSellInvoice = (group: SellInvoiceGroup) => {
    const client =
      clients.find((c) => c.id === group.clientId) ??
      clients.find(
        (c) => group.clientPhone !== '-' && c.phoneNumber.trim() === group.clientPhone.trim()
      );
    setEditingSellGroupKey(group.key);
    setSellClientId(client?.id ?? '');
    setSellClientSearch(
      client
        ? client.clientName && client.clientName !== '-'
          ? `${client.phoneNumber} — ${client.clientName}`
          : client.phoneNumber !== '-'
            ? client.phoneNumber
            : ''
        : ''
    );
    setSellClientName(group.clientName || '-');
    setSellClientPhone(group.clientPhone || '-');
    setSellClientEmail(group.clientEmail || '-');
    setSellClientExtraFields(group.clientExtraFields.map((f) => ({ ...f })));
    setSellEntries(
      group.lines.map((line) => {
        const product =
          products.find((p) => p.id === line.productId) ??
          products.find((p) => normalizeToken(p.productName) === normalizeToken(line.productName));
        return {
          ...createEmptySellEntry(),
          productId: product?.id ?? '',
          productName: product?.productName ?? line.productName,
          search: line.productName,
          size: line.size,
          color: line.color,
          sellingPrice: line.sellingPrice,
          quantity: line.quantity,
          discount: line.discountValue || '0',
          discountMode: line.discountMode,
        };
      })
    );
    setSellDate(group.date || getTodayDateString());
    setSellPaidNow(roundTwo(group.paid));
    setSellProductExtraFields((group.lines[0]?.extraFields ?? []).map((f) => ({ ...f })));
    setSellSubmitAttempted(true);
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
    setActiveSellInvoicePopup(null);
    setActivePage('sell');
    setActiveSellTab('sell-product');
  };

  const handleSubmitSellForm = (e: FormEvent) => {
    e.preventDefault();
    setSellClientError('');
    setSellFormError('');
    setSellFormMessage('');
    setSellSubmitAttempted(true);

    const cleanClientName = sellClientName.trim() || '-';
    const cleanClientPhone = sellClientPhone.trim() || '-';
    const cleanClientEmail = sellClientEmail.trim() || '-';

    if (!isValidNumericOrHyphen(cleanClientPhone)) {
      setSellClientError('Phone Number must contain numbers only (or "-" if none).');
      setSellFormError("Sale can't be confirmed — reason: client Phone Number is not valid.");
      return;
    }

    const reasons: string[] = [];
    sellEntries.forEach((entry, idx) => {
      for (const problem of sellEntryProblems[idx]) {
        reasons.push(
          `Product ${idx + 1}${entry.productName ? ` (${entry.productName})` : ''}: ${problem}`
        );
      }
    });

    const cleanPaidNow = sellPaidNow.trim();
    if (cleanPaidNow && cleanPaidNow !== '-') {
      const paidNum = Number(cleanPaidNow);
      if (!Number.isFinite(paidNum) || paidNum < 0) {
        reasons.push('Paid amount must be a valid non-negative number.');
      } else if (paidNum > sellOrderGrandTotal) {
        reasons.push(
          `Paid amount (${formatTakaCell(cleanPaidNow)}) cannot be more than the Grand Total (${formatTakaCell(
            roundTwo(sellOrderGrandTotal)
          )}).`
        );
      }
    }
    if (!sellDate.trim()) reasons.push('Date is required.');

    if (reasons.length > 0) {
      setSellFormError(
        `${editingSellGroup ? "Changes can't be saved" : "Sale can't be confirmed"} — reason${
          reasons.length > 1 ? 's' : ''
        }:\n• ${reasons.join('\n• ')}`
      );
      return;
    }

    const editingGroup = editingSellGroup;
    const clientDisplayLabel =
      cleanClientName !== '-'
        ? cleanClientName
        : cleanClientPhone !== '-'
          ? cleanClientPhone
          : 'walk-in client';
    const productSummary = sellEntries
      .map((entry) => `${entry.productName} ×${entry.quantity.trim()}`)
      .join(', ');
    const paidForConfirm =
      cleanPaidNow && cleanPaidNow !== '-' ? Number(cleanPaidNow) : sellOrderGrandTotal;
    const dueForConfirm = Math.max(0, sellOrderGrandTotal - paidForConfirm);

    const doSave = () => {
      const cleanDate = sellDate.trim();
      const cleanedClientExtras = sellClientExtraFields
        .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
        .filter((f) => f.name !== '' || f.value !== '');
      const cleanedProductExtras = sellProductExtraFields
        .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
        .filter((f) => f.name !== '' || f.value !== '');

      // Save / update the client
      const existingClient = sellClientId
        ? clients.find((c) => c.id === sellClientId)
        : clients.find(
            (c) => cleanClientPhone !== '-' && c.phoneNumber.trim() === cleanClientPhone
          );
      let savedClient: Client;
      let nextClients: Client[];
      if (existingClient) {
        savedClient = {
          ...existingClient,
          clientName:
            cleanClientName !== '-' ? cleanClientName : existingClient.clientName || '-',
          phoneNumber: cleanClientPhone,
          email: cleanClientEmail,
          extraFields: cleanedClientExtras,
        };
        nextClients = clients.map((c) => (c.id === existingClient.id ? savedClient : c));
      } else {
        savedClient = {
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
          clientName: cleanClientName,
          phoneNumber: cleanClientPhone,
          email: cleanClientEmail,
          extraFields: cleanedClientExtras,
          createdAt: new Date().toISOString(),
        };
        nextClients = [...clients, savedClient];
      }
      setClients(nextClients);
      localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(nextClients));

      // One invoice for the whole sale: every product line shares the invoice number and groupId
      const groupId = editingGroup
        ? editingGroup.key
        : crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      const invoiceNumber = editingGroup
        ? editingGroup.invoiceNumber
        : getNextSellInvoiceNumber(sales);
      const createdAt = editingGroup ? editingGroup.createdAt : new Date().toISOString();

      // Payment is applied to the products in order; any due stays on the last ones
      let paidRemaining =
        cleanPaidNow && cleanPaidNow !== '-' ? Number(cleanPaidNow) : sellOrderGrandTotal;
      const newLines: SaleRecord[] = sellEntries.map((entry, idx) => {
        const dbProduct = products.find((p) => p.id === entry.productId)!;
        const matched = findMatchingSellRecord(entry) ?? dbProduct;
        const amounts = sellEntryAmounts[idx];
        const lineFinal = Number.isFinite(amounts.finalNum) ? amounts.finalNum : 0;
        const linePaid =
          Math.round(Math.min(lineFinal, Math.max(0, paidRemaining)) * 100) / 100;
        paidRemaining = Math.round((paidRemaining - linePaid) * 100) / 100;
        const lineDue = Math.round(Math.max(0, lineFinal - linePaid) * 100) / 100;
        return {
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}-${idx}`,
          groupId,
          lineIndex: idx,
          invoiceNumber,
          clientId: savedClient.id,
          clientName: savedClient.clientName,
          clientPhone: savedClient.phoneNumber,
          clientEmail: savedClient.email,
          clientExtraFields: cleanedClientExtras,
          productId: matched.id,
          productName: dbProduct.productName,
          size: entry.size.trim(),
          color: entry.color.trim(),
          sellingPrice: entry.sellingPrice.trim(),
          quantity: entry.quantity.trim(),
          date: cleanDate,
          discountValue: entry.discount.trim() || '0',
          discountMode: entry.discountMode,
          totalPrice: amounts.total,
          priceAfterDiscount: amounts.final,
          paidAmount: roundTwo(linePaid),
          dueAmount: roundTwo(lineDue),
          duePayments:
            linePaid > 0
              ? [
                  {
                    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-pay-${idx}`,
                    amount: roundTwo(linePaid),
                    date: cleanDate,
                  },
                ]
              : [],
          extraFields: cleanedProductExtras,
          createdAt,
        };
      });

      let nextSales: SaleRecord[];
      if (editingGroup) {
        nextSales = [];
        let inserted = false;
        for (const s of sales) {
          if (getSaleGroupKey(s) === editingGroup.key) {
            if (!inserted) {
              nextSales.push(...newLines);
              inserted = true;
            }
            continue;
          }
          nextSales.push(s);
        }
        if (!inserted) nextSales = [...newLines, ...nextSales];
      } else {
        nextSales = [...newLines, ...sales];
      }
      setSales(nextSales);
      localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(nextSales));

      resetSellForm();
      if (editingGroup) {
        setSellFormMessage(`Invoice ${invoiceNumber} updated.`);
        setActiveSellInvoicePopup(groupId);
      } else {
        setSellFormMessage(
          `Sale completed! Invoice ${invoiceNumber} created for ${clientDisplayLabel} (${newLines.length} ${
            newLines.length === 1 ? 'product' : 'products'
          }).`
        );
        setCongratsSellInvoice(groupId);
      }
    };

    requestConfirmation(
      editingGroup ? 'Confirm Invoice Changes' : 'Confirm Sale',
      editingGroup
        ? `Save changes to invoice ${editingGroup.invoiceNumber}? Products: ${productSummary}. New Grand Total: ${formatTakaCell(
            roundTwo(sellOrderGrandTotal)
          )}${dueForConfirm > 0 ? `, Due: ${formatTakaCell(roundTwo(dueForConfirm))}` : ''}.`
        : `Sell ${sellEntries.length} ${
            sellEntries.length === 1 ? 'product' : 'products'
          } to "${clientDisplayLabel}"? Products: ${productSummary}. Grand Total: ${formatTakaCell(
            roundTwo(sellOrderGrandTotal)
          )}${dueForConfirm > 0 ? `, Due: ${formatTakaCell(roundTwo(dueForConfirm))}` : ''}.`,
      doSave,
      { confirmLabel: editingGroup ? 'Save Changes' : 'Complete Sale' }
    );
  };

  const handleDeleteSale = (groupKey: string) => {
    const target = sellInvoiceGroups.find((g) => g.key === groupKey);
    if (!target) return;
    requestConfirmation(
      'Confirm Delete Sell Invoice',
      `Are you sure you want to delete sell invoice ${target.invoiceNumber}${
        target.lines.length > 1 ? ` (${target.lines.length} products)` : ''
      }? The sold quantities will go back into stock.`,
      () => {
        const next = sales.filter((s) => getSaleGroupKey(s) !== groupKey);
        setSales(next);
        localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(next));
        if (activeSellInvoicePopup === groupKey) {
          setActiveSellInvoicePopup(null);
        }
        if (congratsSellInvoice === groupKey) {
          setCongratsSellInvoice(null);
        }
        if (editingSellGroupKey === groupKey) {
          resetSellForm();
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  const handleAddClientExtraField = () => {
    setNewClientExtraFields((prev) => [...prev, createEmptyField()]);
    setClientTabError('');
    setClientTabMessage('');
  };

  const handleRemoveClientExtraField = (id: string) => {
    setNewClientExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleClientExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setNewClientExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setClientTabError('');
    setClientTabMessage('');
  };

  const handleAddClient = (e: FormEvent) => {
    e.preventDefault();
    const cleanName = newClientName.trim();
    const cleanPhone = newClientPhone.trim();
    const cleanEmail = newClientEmail.trim();

    if (!cleanName || !cleanPhone || !cleanEmail) {
      setClientTabError('Client Name, Phone Number, and Email are required.');
      setClientTabMessage('');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setClientTabError('Phone Number must contain numbers only (or "-" if none).');
      setClientTabMessage('');
      return;
    }

    const cleanedExtras = newClientExtraFields
      .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
      .filter((f) => f.name !== '' || f.value !== '');

    const newClient: Client = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      clientName: cleanName,
      phoneNumber: cleanPhone,
      email: cleanEmail,
      extraFields: cleanedExtras,
      createdAt: new Date().toISOString(),
    };

    requestConfirmation(
      'Confirm Add Client',
      `Are you sure you want to add client "${cleanName}"?`,
      () => {
        const next = [...clients, newClient];
        setClients(next);
        localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(next));
        setNewClientName('');
        setNewClientPhone('');
        setNewClientEmail('');
        setNewClientExtraFields([]);
        setClientTabError('');
        setClientTabMessage('Client added.');
      },
      { confirmLabel: 'Add Client' }
    );
  };

  const handleStartEditClient = (client: Client) => {
    setEditingClientId(client.id);
    setEditClientName(client.clientName);
    setEditClientPhone(client.phoneNumber);
    setEditClientEmail(client.email);
    setEditClientExtraFields(client.extraFields.map((f) => ({ ...f })));
    setEditClientError('');
  };

  const handleCancelEditClient = () => {
    setEditingClientId(null);
    setEditClientName('');
    setEditClientPhone('');
    setEditClientEmail('');
    setEditClientExtraFields([]);
    setEditClientError('');
  };

  const handleAddEditClientExtraField = () => {
    setEditClientExtraFields((prev) => [...prev, createEmptyField()]);
    setEditClientError('');
  };

  const handleRemoveEditClientExtraField = (id: string) => {
    setEditClientExtraFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleEditClientExtraFieldChange = (id: string, key: 'name' | 'value', val: string) => {
    setEditClientExtraFields((prev) =>
      prev.map((f) => (f.id === id ? { ...f, [key]: val } : f))
    );
    setEditClientError('');
  };

  const handleSaveEditedClient = (e: FormEvent, clientId: string) => {
    e.preventDefault();
    const cleanName = editClientName.trim();
    const cleanPhone = editClientPhone.trim();
    const cleanEmail = editClientEmail.trim();

    if (!cleanName || !cleanPhone || !cleanEmail) {
      setEditClientError('Client Name, Phone Number, and Email are required.');
      return;
    }

    if (!isValidNumericOrHyphen(cleanPhone)) {
      setEditClientError('Phone Number must contain numbers only (or "-" if none).');
      return;
    }

    const cleanedExtras = editClientExtraFields
      .map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() }))
      .filter((f) => f.name !== '' || f.value !== '');

    requestConfirmation(
      'Confirm Edit Client',
      `Are you sure you want to save changes to client "${cleanName}"?`,
      () => {
        const next = clients.map((c) =>
          c.id === clientId
            ? {
                ...c,
                clientName: cleanName,
                phoneNumber: cleanPhone,
                email: cleanEmail,
                extraFields: cleanedExtras,
              }
            : c
        );
        setClients(next);
        localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(next));
        if (sellClientId === clientId) {
          setSellClientName(cleanName);
          setSellClientPhone(cleanPhone);
          setSellClientEmail(cleanEmail);
          setSellClientExtraFields(cleanedExtras.map((f) => ({ ...f })));
        }
        handleCancelEditClient();
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const handleDeleteClient = (clientId: string) => {
    const target = clients.find((c) => c.id === clientId);
    requestConfirmation(
      'Confirm Delete Client',
      `Are you sure you want to delete client "${target?.clientName ?? ''}"?`,
      () => {
        const next = clients.filter((c) => c.id !== clientId);
        setClients(next);
        localStorage.setItem(CLIENTS_STORAGE_KEY, JSON.stringify(next));
        if (editingClientId === clientId) {
          handleCancelEditClient();
        }
        if (sellClientId === clientId) {
          setSellClientId('');
        }
      },
      { confirmLabel: 'Delete', variant: 'danger' }
    );
  };

  const clientExtraColumns: { key: string; label: string }[] = [];
  const seenClientExtraKeys = new Set<string>();
  let hasUnnamedClientExtra = false;

  for (const client of clients) {
    for (const field of client.extraFields) {
      const cleanFieldName = field.name.trim();
      if (!cleanFieldName) {
        if (field.value.trim()) {
          hasUnnamedClientExtra = true;
        }
        continue;
      }
      const lowerKey = cleanFieldName.toLowerCase();
      if (!seenClientExtraKeys.has(lowerKey)) {
        seenClientExtraKeys.add(lowerKey);
        clientExtraColumns.push({ key: lowerKey, label: cleanFieldName });
      }
    }
  }

  const getClientExtraCellValue = (client: Client, colKey: string): string => {
    return client.extraFields
      .filter((f) => f.name.trim().toLowerCase() === colKey)
      .map((f) => f.value.trim())
      .filter(Boolean)
      .join(', ');
  };

  const getClientUnnamedExtraValue = (client: Client): string => {
    return client.extraFields
      .filter((f) => !f.name.trim() && f.value.trim())
      .map((f) => f.value.trim())
      .join(', ');
  };

  const getClientDueSummary = (client: Client) => {
    const matchedSales = sales.filter(
      (sale) =>
        sale.clientId === client.id ||
        (sale.clientPhone.trim() !== '-' &&
          sale.clientPhone.trim() === client.phoneNumber.trim() &&
          sale.clientName.trim().toLowerCase() === client.clientName.trim().toLowerCase())
    );
    const totalDue = matchedSales.reduce((sum, sale) => {
      const d = Number((sale.dueAmount ?? '0').trim());
      return Number.isFinite(d) && d > 0 ? Math.round((sum + d) * 100) / 100 : sum;
    }, 0);
    return {
      sales: matchedSales,
      totalDue,
      hasDue: totalDue > 0,
      hasPaidAll: totalDue === 0 && matchedSales.length > 0,
    };
  };

  const handleDeductClientDue = (sale: SaleRecord) => {
    setClientDuePayError('');
    const rawPay = (clientDuePayInputs[sale.id] ?? '').trim();
    const payNum = Number(rawPay);
    const currentDue = Number((sale.dueAmount ?? '0').trim());

    if (!rawPay || !Number.isFinite(payNum) || payNum <= 0) {
      setClientDuePayError('Enter a valid payment amount greater than 0.');
      return;
    }

    if (!Number.isFinite(currentDue) || currentDue <= 0) {
      setClientDuePayError('This product has no remaining due.');
      return;
    }

    if (payNum > currentDue) {
      setClientDuePayError(
        `Payment (${formatTakaCell(rawPay)}) cannot exceed remaining due (${formatTakaCell(
          roundTwo(currentDue)
        )}).`
      );
      return;
    }

    const existingPaid = Number(
      (sale.paidAmount ?? sale.priceAfterDiscount ?? sale.totalPrice ?? '0').trim()
    );
    const safeExistingPaid = Number.isFinite(existingPaid) ? existingPaid : 0;
    const nextPaid = roundTwo(safeExistingPaid + payNum);
    const nextDue = roundTwo(Math.max(0, currentDue - payNum));
    const paymentEntry: DuePaymentEntry = {
      id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
      amount: roundTwo(payNum),
      date: getTodayDateString(),
    };

    requestConfirmation(
      'Confirm Payment',
      `Record a payment of ${formatTakaCell(roundTwo(payNum))} for ${sale.productName} (invoice ${sale.invoiceNumber})? Remaining due will be ${formatTakaCell(nextDue)}.`,
      () => {
        const nextSales = sales.map((s) =>
          s.id === sale.id
            ? {
                ...s,
                paidAmount: nextPaid,
                dueAmount: nextDue,
                duePayments: [...(s.duePayments ?? []), paymentEntry],
              }
            : s
        );
        setSales(nextSales);
        localStorage.setItem(SALES_STORAGE_KEY, JSON.stringify(nextSales));
        setClientDuePayInputs((prev) => ({ ...prev, [sale.id]: '' }));
        setClientDuePayError('');
      },
      { confirmLabel: 'Record Payment' }
    );
  };

  const activePopupClientIndex = editingClientId
    ? clients.findIndex((c) => c.id === editingClientId)
    : -1;
  const activePopupClient = activePopupClientIndex >= 0 ? clients[activePopupClientIndex] : null;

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

    requestConfirmation(
      'Confirm Create Staff',
      `Are you sure you want to create staff account for "${newStaff.name}"?`,
      () => {
        const next = [...staffAccounts, newStaff];
        setStaffAccounts(next);
        localStorage.setItem(STAFF_STORAGE_KEY, JSON.stringify(next));

        setStaffName('');
        setStaffPhone('');
        setStaffEmail('');
        setStaffPassword('');
        setStaffError('');
        setStaffMessage('Staff account created.');
      },
      { confirmLabel: 'Create Staff' }
    );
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

    requestConfirmation(
      'Confirm Save Account',
      'Are you sure you want to update your admin account details?',
      () => {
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
      },
      { confirmLabel: 'Save Changes' }
    );
  };

  const totalPurchasedCost = products.reduce((sum, product) => {
    const raw =
      (product.priceAfterDiscount && product.priceAfterDiscount !== '-'
        ? product.priceAfterDiscount
        : product.totalCost && product.totalCost !== '-'
          ? product.totalCost
          : computeTotalCost(product.price, product.purchaseQuantity)) || '';
    const num = Number(raw);
    return Number.isFinite(num) ? sum + num : sum;
  }, 0);

  const totalSoldCost = sales.reduce((sum, sale) => {
    const raw =
      (sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
        ? sale.priceAfterDiscount
        : sale.totalPrice && sale.totalPrice !== '-'
          ? sale.totalPrice
          : computeTotalCost(sale.sellingPrice, sale.quantity)) || '';
    const num = Number(raw);
    return Number.isFinite(num) ? sum + num : sum;
  }, 0);

  const totalExpenseCost = expenses.reduce((sum, expense) => {
    const raw = expense.amount.trim();
    if (!raw || raw === '-') return sum;
    const num = Number(raw);
    return Number.isFinite(num) ? Math.round((sum + num) * 100) / 100 : sum;
  }, 0);

  const totalExpenditure = Math.round((totalPurchasedCost + totalExpenseCost) * 100) / 100;

  // Company Profit / Loss = Total Cost of Products Sold - Total Expenditure
  const companyNetProfitOrLoss = Math.round((totalSoldCost - totalExpenditure) * 100) / 100;
  const companyFinancialStatus: 'profit' | 'loss' | 'even' =
    companyNetProfitOrLoss > 0 ? 'profit' : companyNetProfitOrLoss < 0 ? 'loss' : 'even';

  const companyRecoveryPercent = (() => {
    if (totalExpenditure <= 0) {
      return totalSoldCost > 0 ? 100 : 0;
    }
    return Math.round((totalSoldCost / totalExpenditure) * 100);
  })();
  const hudGaugePercent = Math.max(0, Math.min(100, companyRecoveryPercent));
  const hudGaugeRadius = 56;
  const hudGaugeCircumference = 2 * Math.PI * hudGaugeRadius;
  const hudGaugeOffset = hudGaugeCircumference * (1 - hudGaugePercent / 100);

  const formatAnalyticsCurrency = (amount: number): string => {
    const rounded = Math.round(amount * 100) / 100;
    return `৳ ${rounded.toLocaleString('en-US', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`;
  };

  interface DailyAnalyticsRecord {
    date: string;
    purchasedCost: number;
    purchasedQty: number;
    soldCost: number;
    soldQty: number;
    netDiff: number;
    purchaseItems: {
      id: string;
      productName: string;
      size: string;
      color: string;
      quantity: number;
      cost: number;
      dealerName: string;
    }[];
    sellItems: {
      id: string;
      invoiceNumber: string;
      productName: string;
      size: string;
      color: string;
      quantity: number;
      amount: number;
      clientName: string;
    }[];
  }

  const allDailyAnalytics: DailyAnalyticsRecord[] = (() => {
    const map = new Map<string, DailyAnalyticsRecord>();

    const getOrCreateDay = (rawDate: string, fallbackIso: string): DailyAnalyticsRecord => {
      const cleanDate = rawDate.trim();
      const dayKey =
        cleanDate && cleanDate !== '-' ? cleanDate : (fallbackIso || '').slice(0, 10) || 'Unknown';
      let record = map.get(dayKey);
      if (!record) {
        record = {
          date: dayKey,
          purchasedCost: 0,
          purchasedQty: 0,
          soldCost: 0,
          soldQty: 0,
          netDiff: 0,
          purchaseItems: [],
          sellItems: [],
        };
        map.set(dayKey, record);
      }
      return record;
    };

    for (const product of products) {
      const day = getOrCreateDay(product.date, product.createdAt);
      const rawCost =
        (product.priceAfterDiscount && product.priceAfterDiscount !== '-'
          ? product.priceAfterDiscount
          : product.totalCost && product.totalCost !== '-'
            ? product.totalCost
            : computeTotalCost(product.price, product.purchaseQuantity)) || '';
      const costNum = Number(rawCost);
      const safeCost = Number.isFinite(costNum) ? costNum : 0;
      const qtyNum = Number(product.purchaseQuantity.trim());
      const safeQty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;

      day.purchasedCost += safeCost;
      day.purchasedQty += safeQty;
      day.purchaseItems.push({
        id: product.id,
        productName: product.productName,
        size: product.size,
        color: product.color,
        quantity: safeQty,
        cost: safeCost,
        dealerName: product.dealerName || '-',
      });
    }

    for (const sale of sales) {
      const day = getOrCreateDay(sale.date, sale.createdAt);
      const rawAmount =
        (sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
          ? sale.priceAfterDiscount
          : sale.totalPrice && sale.totalPrice !== '-'
            ? sale.totalPrice
            : computeTotalCost(sale.sellingPrice, sale.quantity)) || '';
      const amountNum = Number(rawAmount);
      const safeAmount = Number.isFinite(amountNum) ? amountNum : 0;
      const qtyNum = Number(sale.quantity.trim());
      const safeQty = Number.isFinite(qtyNum) && qtyNum > 0 ? qtyNum : 0;

      day.soldCost += safeAmount;
      day.soldQty += safeQty;
      day.sellItems.push({
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        productName: sale.productName,
        size: sale.size,
        color: sale.color,
        quantity: safeQty,
        amount: safeAmount,
        clientName: sale.clientName || '-',
      });
    }

    const list = Array.from(map.values()).map((d) => ({
      ...d,
      netDiff: d.soldCost - d.purchasedCost,
    }));
    list.sort((a, b) => b.date.localeCompare(a.date));
    return list;
  })();

  const matchesAnalyticsPeriod = (rawDate: string | undefined): boolean => {
    if (analyticsRange === 'all') return true;
    const d = (rawDate ?? '').trim().slice(0, 10);
    if (!d) return false;
    if (analyticsRange === 'today') {
      return d === getTodayDateString();
    }
    if (analyticsRange === 'date') {
      const target = analyticsSpecificDate.trim();
      return target ? d === target : true;
    }
    if (analyticsRange === 'month') {
      const targetMonth = analyticsSpecificMonth.trim();
      return targetMonth ? d.startsWith(`${targetMonth}-`) : true;
    }
    if (analyticsRange === 'year') {
      const targetYear = analyticsSpecificYear.trim();
      return targetYear ? d.startsWith(`${targetYear}-`) : true;
    }
    const daysLimit = analyticsRange === '7d' ? 7 : 30;
    const today = new Date();
    today.setHours(23, 59, 59, 999);
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() - (daysLimit - 1));
    cutoff.setHours(0, 0, 0, 0);
    const parsed = new Date(`${d}T00:00:00`);
    if (Number.isNaN(parsed.getTime())) return false;
    return parsed >= cutoff && parsed <= today;
  };

  const analyticsFilteredProducts = products.filter((p) =>
    matchesAnalyticsPeriod(p.date || p.createdAt.slice(0, 10))
  );
  const analyticsFilteredSales = sales.filter((s) =>
    matchesAnalyticsPeriod(s.date || s.createdAt.slice(0, 10))
  );
  const analyticsFilteredExpenses = expenses.filter((e) =>
    matchesAnalyticsPeriod(e.date || e.createdAt.slice(0, 10))
  );

  const analyticsPurchasedCost = analyticsFilteredProducts.reduce((sum, product) => {
    const raw =
      (product.priceAfterDiscount && product.priceAfterDiscount !== '-'
        ? product.priceAfterDiscount
        : product.totalCost && product.totalCost !== '-'
          ? product.totalCost
          : computeTotalCost(product.price, product.purchaseQuantity)) || '';
    const num = Number(raw);
    return Number.isFinite(num) ? Math.round((sum + num) * 100) / 100 : sum;
  }, 0);

  const analyticsSoldCost = analyticsFilteredSales.reduce((sum, sale) => {
    const raw =
      (sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
        ? sale.priceAfterDiscount
        : sale.totalPrice && sale.totalPrice !== '-'
          ? sale.totalPrice
          : computeTotalCost(sale.sellingPrice, sale.quantity)) || '';
    const num = Number(raw);
    return Number.isFinite(num) ? Math.round((sum + num) * 100) / 100 : sum;
  }, 0);

  const analyticsExpenseCost = analyticsFilteredExpenses.reduce((sum, expense) => {
    const raw = expense.amount.trim();
    if (!raw || raw === '-') return sum;
    const num = Number(raw);
    return Number.isFinite(num) ? Math.round((sum + num) * 100) / 100 : sum;
  }, 0);

  const analyticsExpenditure = Math.round((analyticsPurchasedCost + analyticsExpenseCost) * 100) / 100;

  // Gross Profit = Sold Price (actual selling revenue) - Effective Purchase Price (after discount if any) * sold qty
  const analyticsGrossProfit = analyticsFilteredSales.reduce((sum, sale) => {
    const rawSaleTotal =
      (sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
        ? sale.priceAfterDiscount
        : sale.totalPrice && sale.totalPrice !== '-'
          ? sale.totalPrice
          : computeTotalCost(sale.sellingPrice, sale.quantity)) || '';
    const saleRevenue = Number(rawSaleTotal);
    if (!Number.isFinite(saleRevenue)) return sum;

    const matchedProduct =
      products.find((p) => p.id === sale.productId) ??
      products.find(
        (p) => p.productName.trim().toLowerCase() === sale.productName.trim().toLowerCase()
      );
    const effUnitPurchase = matchedProduct
      ? getEffectiveUnitPrice(matchedProduct.price, matchedProduct.discountPercent || '0')
      : null;
    const soldQtyNum = Number(sale.quantity.trim());
    const safeQty = Number.isFinite(soldQtyNum) && soldQtyNum > 0 ? soldQtyNum : 1;
    const purchaseCostForSold = effUnitPurchase !== null ? effUnitPurchase * safeQty : 0;

    return Math.round((sum + (saleRevenue - purchaseCostForSold)) * 100) / 100;
  }, 0);

  const analyticsGrossProfitStatus: 'profit' | 'loss' | 'even' =
    analyticsGrossProfit > 0 ? 'profit' : analyticsGrossProfit < 0 ? 'loss' : 'even';

  const analyticsNetProfitOrLoss = Math.round((analyticsSoldCost - analyticsExpenditure) * 100) / 100;
  const analyticsFinancialStatus: 'profit' | 'loss' | 'even' =
    analyticsNetProfitOrLoss > 0 ? 'profit' : analyticsNetProfitOrLoss < 0 ? 'loss' : 'even';

  const filteredDailyAnalytics = allDailyAnalytics.filter((day) =>
    matchesAnalyticsPeriod(day.date)
  );

  const availableAnalyticsYears = (() => {
    const yearSet = new Set<string>([getTodayDateString().slice(0, 4)]);
    for (const day of allDailyAnalytics) {
      const yr = day.date.slice(0, 4);
      if (/^\d{4}$/.test(yr)) yearSet.add(yr);
    }
    if (/^\d{4}$/.test(analyticsSpecificYear)) {
      yearSet.add(analyticsSpecificYear);
    }
    return Array.from(yearSet).sort((a, b) => b.localeCompare(a));
  })();

  const filteredPeriodPurchasedCost = filteredDailyAnalytics.reduce(
    (sum, d) => sum + d.purchasedCost,
    0
  );
  const filteredPeriodPurchasedQty = filteredDailyAnalytics.reduce(
    (sum, d) => sum + d.purchasedQty,
    0
  );
  const filteredPeriodSoldCost = filteredDailyAnalytics.reduce((sum, d) => sum + d.soldCost, 0);
  const filteredPeriodSoldQty = filteredDailyAnalytics.reduce((sum, d) => sum + d.soldQty, 0);

  const chartDailyAnalytics = [...filteredDailyAnalytics].reverse();

  const maxDailyChartValue = (() => {
    let maxVal = 0;
    for (const day of chartDailyAnalytics) {
      const pVal = analyticsMetric === 'amount' ? day.purchasedCost : day.purchasedQty;
      const sVal = analyticsMetric === 'amount' ? day.soldCost : day.soldQty;
      if (pVal > maxVal) maxVal = pVal;
      if (sVal > maxVal) maxVal = sVal;
    }
    return maxVal > 0 ? maxVal : 1;
  })();

  const activeAnalyticsDayRecord = selectedAnalyticsDate
    ? filteredDailyAnalytics.find((d) => d.date === selectedAnalyticsDate) ?? null
    : null;

  const formatShortDayLabel = (isoDate: string): string => {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const mIdx = Number(parts[1]) - 1;
    const dayNum = Number(parts[2]);
    if (mIdx >= 0 && mIdx < 12 && Number.isFinite(dayNum)) {
      return `${monthNames[mIdx]} ${dayNum}`;
    }
    return isoDate;
  };

  // Stock aggregation directly from Purchase Invoices & Sell Invoices (matched by Product Name)
  const stockSummaryList: StockSummaryItem[] = (() => {
    const map = new Map<string, StockSummaryItem>();

    const getOrCreate = (rawName: string): StockSummaryItem | null => {
      const cleanName = rawName.trim();
      if (!cleanName) return null;
      const key = cleanName.toLowerCase();
      let record = map.get(key);
      if (!record) {
        record = {
          key,
          productName: cleanName,
          purchasedQty: 0,
          soldQty: 0,
          currentQty: 0,
          purchaseEntries: [],
          sellEntries: [],
        };
        map.set(key, record);
      }
      return record;
    };

    for (const inv of invoices) {
      for (const item of inv.items) {
        const record = getOrCreate(item.productName);
        if (!record) continue;
        const parsedQty = Number(item.purchaseQuantity.trim());
        const numericQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
        record.purchasedQty += numericQty;
        record.purchaseEntries.push({
          invoiceNumber: inv.invoiceNumber,
          date: inv.date,
          dealerName: inv.dealer.dealerName,
          dealerCompany: inv.dealer.company,
          size: item.size,
          color: item.color,
          purchasePrice: item.purchasePrice,
          quantity: numericQty,
          rawQuantity: item.purchaseQuantity,
          totalCost: item.totalCost,
          extraFields: item.extraFields,
        });
      }
    }

    for (const sale of sales) {
      const record = getOrCreate(sale.productName);
      if (!record) continue;
      const parsedQty = Number(sale.quantity.trim());
      const numericQty = Number.isFinite(parsedQty) && parsedQty > 0 ? parsedQty : 0;
      record.soldQty += numericQty;
      record.sellEntries.push({
        invoiceNumber: sale.invoiceNumber,
        date: sale.date,
        clientName: sale.clientName,
        clientPhone: sale.clientPhone,
        size: sale.size,
        color: sale.color,
        sellingPrice: sale.sellingPrice,
        quantity: numericQty,
        rawQuantity: sale.quantity,
        totalPrice: sale.totalPrice,
        discountLabel: formatSellDiscountLabel(sale),
        priceAfterDiscount: sale.priceAfterDiscount || sale.totalPrice,
        extraFields: sale.extraFields,
      });
    }

    const result: StockSummaryItem[] = [];
    for (const item of map.values()) {
      item.currentQty = item.purchasedQty - item.soldQty;
      result.push(item);
    }
    return result;
  })();

  const matchesStockSearch = (
    item: StockSummaryItem,
    mode: 'in-stock' | 'stock-out' | 'current-stock'
  ): boolean => {
    const q = stockSearchQuery.trim().toLowerCase();
    if (!q) return true;
    const parts: string[] = [
      item.productName,
      String(item.purchasedQty),
      String(item.soldQty),
      String(item.currentQty),
    ];
    if (mode === 'in-stock' || mode === 'current-stock') {
      for (const entry of item.purchaseEntries) {
        parts.push(
          entry.invoiceNumber,
          entry.date,
          entry.dealerName,
          entry.dealerCompany,
          entry.size,
          entry.color,
          entry.purchasePrice,
          entry.rawQuantity,
          entry.totalCost,
          ...entry.extraFields.flatMap((f) => [f.name, f.value])
        );
      }
    }
    if (mode === 'stock-out' || mode === 'current-stock') {
      for (const entry of item.sellEntries) {
        parts.push(
          entry.invoiceNumber,
          entry.date,
          entry.clientName,
          entry.clientPhone,
          entry.size,
          entry.color,
          entry.sellingPrice,
          entry.rawQuantity,
          entry.totalPrice,
          entry.discountLabel,
          entry.priceAfterDiscount,
          ...entry.extraFields.flatMap((f) => [f.name, f.value])
        );
      }
    }
    const searchable = parts.join(' ').toLowerCase();
    return q.split(/\s+/).every((term) => searchable.includes(term));
  };

  const inStockItems = stockSummaryList.filter(
    (item) => item.purchaseEntries.length > 0 && matchesStockSearch(item, 'in-stock')
  );
  const stockOutItems = stockSummaryList.filter(
    (item) => item.sellEntries.length > 0 && matchesStockSearch(item, 'stock-out')
  );
  const currentStockItems = stockSummaryList.filter((item) =>
    matchesStockSearch(item, 'current-stock')
  );

  const handleStockSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setStockSearchQuery(stockSearchInput.trim());
  };

  // ===================== Low Stock Warning =====================
  type LowStockItem = {
    key: string;
    productName: string;
    qty: number;
    sizes: string[];
    colors: string[];
    lastPurchaseDate: string;
  };

  const lowStockItems: LowStockItem[] = (() => {
    const map = new Map<string, LowStockItem>();
    for (const p of products) {
      const name = p.productName.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      let rec = map.get(key);
      if (!rec) {
        rec = { key, productName: name, qty: 0, sizes: [], colors: [], lastPurchaseDate: '' };
        map.set(key, rec);
      }
      for (const s of parseMultiTokens(p.size || '')) {
        if (s && s !== '-' && !rec.sizes.includes(s)) rec.sizes.push(s);
      }
      for (const c of parseMultiTokens(p.color || '')) {
        if (c && c !== '-' && !rec.colors.includes(c)) rec.colors.push(c);
      }
      const d = (p.date || p.createdAt || '').slice(0, 10);
      if (d > rec.lastPurchaseDate) rec.lastPurchaseDate = d;
    }
    const result: LowStockItem[] = [];
    for (const rec of map.values()) {
      rec.qty = getAvailableStockForProduct(rec.productName);
      if (rec.qty < LOW_STOCK_THRESHOLD) result.push(rec);
    }
    result.sort((a, b) => a.qty - b.qty || a.productName.localeCompare(b.productName));
    return result;
  })();

  const isWarningSnoozed = (key: string): boolean => {
    const until = stockWarningPrefs[key]?.snoozeUntil;
    if (!until) return false;
    const t = new Date(until).getTime();
    return Number.isFinite(t) && t > warningNow;
  };

  const activeWarningItems = lowStockItems.filter(
    (item) => !stockWarningPrefs[item.key]?.off && !isWarningSnoozed(item.key)
  );
  const snoozedWarningItems = lowStockItems.filter(
    (item) => !stockWarningPrefs[item.key]?.off && isWarningSnoozed(item.key)
  );
  const turnedOffWarningItems = lowStockItems.filter((item) => stockWarningPrefs[item.key]?.off);
  const hasActiveStockWarning = activeWarningItems.length > 0;

  const saveStockWarningPrefs = (next: Record<string, StockWarningPref>) => {
    setStockWarningPrefs(next);
    localStorage.setItem(STOCK_WARNING_STORAGE_KEY, JSON.stringify(next));
  };

  // Re-check every minute so a 15-hour reminder re-appears on time
  useEffect(() => {
    const timer = window.setInterval(() => setWarningNow(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Clean up: once a product is restocked (qty >= 3) its reminder is cleared;
  // once a product is removed from the database all its warning settings are cleared.
  const lowStockKeySignature = lowStockItems.map((i) => i.key).join('|');
  const productKeySignature = products.map((p) => p.productName.trim().toLowerCase()).join('|');
  useEffect(() => {
    const lowKeys = new Set(lowStockItems.map((i) => i.key));
    const productKeys = new Set(products.map((p) => p.productName.trim().toLowerCase()));
    let changed = false;
    const next: Record<string, StockWarningPref> = {};
    for (const [key, pref] of Object.entries(stockWarningPrefs)) {
      if (!productKeys.has(key)) {
        changed = true;
        continue;
      }
      if (!lowKeys.has(key) && pref.snoozeUntil) {
        changed = true;
        if (pref.off) next[key] = { off: true };
        continue;
      }
      next[key] = pref;
    }
    if (changed) saveStockWarningPrefs(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lowStockKeySignature, productKeySignature]);

  const handleRemindStockWarning = (item: LowStockItem) => {
    requestConfirmation(
      'Set Reminder',
      `Hide the warning for "${item.productName}" for ${STOCK_WARNING_REMIND_HOURS} hours? It will come back after that if the product is still low on stock.`,
      () => {
        const until = new Date(
          Date.now() + STOCK_WARNING_REMIND_HOURS * 60 * 60 * 1000
        ).toISOString();
        saveStockWarningPrefs({
          ...stockWarningPrefs,
          [item.key]: { ...stockWarningPrefs[item.key], snoozeUntil: until },
        });
        setWarningNow(Date.now());
        setWarningMessage(
          `Reminder set — the warning for "${item.productName}" will come back in ${STOCK_WARNING_REMIND_HOURS} hours if it is still low on stock.`
        );
      },
      { confirmLabel: 'Set Reminder' }
    );
  };

  const handleTurnOffStockWarning = (item: LowStockItem) => {
    requestConfirmation(
      'Turn Off Warning',
      `Turn off the low-stock warning for "${item.productName}"? You will not be warned about this product again unless you turn it back on.`,
      () => {
        saveStockWarningPrefs({ ...stockWarningPrefs, [item.key]: { off: true } });
        setWarningMessage(`Warning turned off for "${item.productName}".`);
      },
      { confirmLabel: 'Turn Off Warning', variant: 'danger' }
    );
  };

  const handleRestoreStockWarning = (item: LowStockItem) => {
    requestConfirmation(
      'Turn Warning On',
      `Show the low-stock warning for "${item.productName}" again now?`,
      () => {
        const next = { ...stockWarningPrefs };
        delete next[item.key];
        saveStockWarningPrefs(next);
        setWarningNow(Date.now());
        setWarningMessage(`Warning for "${item.productName}" is active again.`);
      },
      { confirmLabel: 'Turn On' }
    );
  };

  const formatReminderTime = (iso: string | undefined): string => {
    if (!iso) return '-';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '-';
    return d.toLocaleString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  };

  const resetOtherPageTabs = () => {
    setActiveProductsTab(null);
    setActivePurchaseTab(null);
    setActiveSellTab(null);
    setActiveStockTab(null);
    setActiveStockPopup(null);
    setActiveExpensesTab(null);
    setDealerAction(null);
    setEditingDealerId(null);
    setEditingClientId(null);
    setEditingProductId(null);
    setEditingTbpId(null);
    setActiveSettingsTab(null);
    setActiveStaffTab(null);
  };

  const handleOpenWarning = () => {
    setActivePage('warning');
    setWarningMessage('');
    setWarningNow(Date.now());
    resetOtherPageTabs();
  };

  // ===================== Client History =====================
  type HistoryRow = {
    id: string;
    invoiceNumber: string;
    clientId: string;
    clientName: string;
    clientPhone: string;
    clientEmail: string;
    productName: string;
    date: string;
    quantity: string;
    color: string;
    size: string;
    unitPrice: string;
    discountLabel: string;
    finalPrice: string;
    paidAmount: string;
    dueAmount: string;
    profit: number;
    searchText: string;
  };

  const getSaleFinalAmount = (sale: SaleRecord): number => {
    const raw =
      (sale.priceAfterDiscount && sale.priceAfterDiscount !== '-'
        ? sale.priceAfterDiscount
        : sale.totalPrice && sale.totalPrice !== '-'
          ? sale.totalPrice
          : computeTotalCost(sale.sellingPrice, sale.quantity)) || '';
    const num = Number(raw);
    return Number.isFinite(num) ? num : 0;
  };

  const getSaleQty = (sale: SaleRecord): number => {
    const q = Number((sale.quantity ?? '').trim());
    return Number.isFinite(q) && q > 0 ? q : 0;
  };

  const getSaleProfit = (sale: SaleRecord): number => {
    const revenue = getSaleFinalAmount(sale);
    const matchedProduct =
      products.find((p) => p.id === sale.productId) ??
      products.find(
        (p) => p.productName.trim().toLowerCase() === sale.productName.trim().toLowerCase()
      );
    const effUnitPurchase = matchedProduct
      ? getEffectiveUnitPrice(matchedProduct.price, matchedProduct.discountPercent || '0')
      : null;
    const qty = getSaleQty(sale) || 1;
    const cost = effUnitPurchase !== null ? effUnitPurchase * qty : 0;
    return Math.round((revenue - cost) * 100) / 100;
  };

  const clientHistoryRows: HistoryRow[] = [...sales]
    .sort((a, b) => {
      const da = a.date || a.createdAt.slice(0, 10);
      const db = b.date || b.createdAt.slice(0, 10);
      return db.localeCompare(da) || b.createdAt.localeCompare(a.createdAt);
    })
    .map((sale) => {
      const finalPrice = sale.priceAfterDiscount || sale.totalPrice || '-';
      const row: HistoryRow = {
        id: sale.id,
        invoiceNumber: sale.invoiceNumber,
        clientId: sale.clientId,
        clientName: sale.clientName || '-',
        clientPhone: sale.clientPhone || '-',
        clientEmail: sale.clientEmail || '-',
        productName: sale.productName,
        date: sale.date || sale.createdAt.slice(0, 10),
        quantity: sale.quantity,
        color: sale.color,
        size: sale.size,
        unitPrice: sale.sellingPrice,
        discountLabel: formatSellDiscountLabel(sale),
        finalPrice,
        paidAmount: sale.paidAmount ?? finalPrice,
        dueAmount: sale.dueAmount ?? '0',
        profit: getSaleProfit(sale),
        searchText: '',
      };
      row.searchText = [
        row.invoiceNumber,
        row.clientName,
        row.clientPhone,
        row.clientEmail,
        row.productName,
        row.date,
        row.quantity,
        row.color,
        row.size,
        row.unitPrice,
        row.discountLabel,
        row.finalPrice,
        ...sale.extraFields.flatMap((f) => [f.name, f.value]),
      ]
        .join(' ')
        .toLowerCase();
      return row;
    });

  const matchesTerms = (text: string, query: string): boolean => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return q.split(/\s+/).every((term) => text.includes(term));
  };

  // Global search (top of the page) — applies to every tab
  const globalHistoryRows = clientHistoryRows.filter((row) =>
    matchesTerms(row.searchText, historySearchQuery)
  );

  // "Search by Filtering" tab
  const historyFilterFieldOptions: { value: HistoryFilterField; label: string }[] = [
    { value: 'all', label: 'All Fields' },
    { value: 'clientName', label: 'Client Name' },
    { value: 'productName', label: 'Product Name' },
    { value: 'date', label: 'Date' },
    { value: 'quantity', label: 'Quantity' },
    { value: 'color', label: 'Color' },
    { value: 'size', label: 'Size' },
    { value: 'price', label: 'Price' },
    { value: 'invoiceNumber', label: 'Invoice No' },
  ];

  const filteredHistoryRows = globalHistoryRows.filter((row) => {
    if (historyFilterFrom && row.date < historyFilterFrom) return false;
    if (historyFilterTo && row.date > historyFilterTo) return false;
    const q = historyFilterQuery.trim().toLowerCase();
    if (!q) return true;
    let fieldText = row.searchText;
    switch (historyFilterField) {
      case 'clientName':
        fieldText = row.clientName.toLowerCase();
        break;
      case 'productName':
        fieldText = row.productName.toLowerCase();
        break;
      case 'date':
        fieldText = row.date.toLowerCase();
        break;
      case 'quantity':
        return row.quantity.trim() === q;
      case 'color':
        fieldText = row.color.toLowerCase();
        break;
      case 'size':
        fieldText = row.size.toLowerCase();
        break;
      case 'price':
        fieldText = `${row.unitPrice} ${row.finalPrice}`.toLowerCase();
        break;
      case 'invoiceNumber':
        fieldText = row.invoiceNumber.toLowerCase();
        break;
      default:
        break;
    }
    return matchesTerms(fieldText, q);
  });

  const filteredHistoryTotals = filteredHistoryRows.reduce(
    (acc, row) => {
      const q = Number(row.quantity);
      const f = Number(row.finalPrice);
      return {
        qty: acc.qty + (Number.isFinite(q) && q > 0 ? q : 0),
        amount: Math.round((acc.amount + (Number.isFinite(f) ? f : 0)) * 100) / 100,
      };
    },
    { qty: 0, amount: 0 }
  );

  // "Customer Value" tab
  type CustomerValueRow = {
    client: Client;
    rows: HistoryRow[];
    orders: number;
    totalQty: number;
    totalSpent: number;
    totalDue: number;
    totalProfit: number;
    lastPurchase: string;
  };

  const getClientHistoryRows = (client: Client): HistoryRow[] => {
    const phone = client.phoneNumber.trim();
    return clientHistoryRows.filter(
      (row) =>
        row.clientId === client.id ||
        (!row.clientId && phone && phone !== '-' && row.clientPhone.trim() === phone)
    );
  };

  const customerValueRows: CustomerValueRow[] = clients
    .map((client) => {
      const rows = getClientHistoryRows(client);
      let totalQty = 0;
      let totalSpent = 0;
      let totalDue = 0;
      let totalProfit = 0;
      let lastPurchase = '';
      for (const row of rows) {
        const q = Number(row.quantity);
        if (Number.isFinite(q) && q > 0) totalQty += q;
        const f = Number(row.finalPrice);
        if (Number.isFinite(f)) totalSpent += f;
        const d = Number(row.dueAmount);
        if (Number.isFinite(d) && d > 0) totalDue += d;
        totalProfit += row.profit;
        if (row.date > lastPurchase) lastPurchase = row.date;
      }
      return {
        client,
        rows,
        orders: rows.length,
        totalQty,
        totalSpent: Math.round(totalSpent * 100) / 100,
        totalDue: Math.round(totalDue * 100) / 100,
        totalProfit: Math.round(totalProfit * 100) / 100,
        lastPurchase,
      };
    })
    .filter((cv) => {
      const q = historySearchQuery.trim();
      if (!q) return true;
      const text = [
        cv.client.clientName,
        cv.client.phoneNumber,
        cv.client.email,
        ...cv.client.extraFields.flatMap((f) => [f.name, f.value]),
        ...cv.rows.map((r) => r.searchText),
      ]
        .join(' ')
        .toLowerCase();
      return matchesTerms(text, q);
    })
    .sort((a, b) => b.totalSpent - a.totalSpent);

  const activeCustomerValue = activeCustomerPopupId
    ? (() => {
        const client = clients.find((c) => c.id === activeCustomerPopupId);
        if (!client) return null;
        const rows = getClientHistoryRows(client);
        const all = customerValueRows.find((cv) => cv.client.id === client.id);
        if (all) return all;
        // Popup can still open when the client is hidden by the search box
        let totalQty = 0;
        let totalSpent = 0;
        let totalDue = 0;
        let totalProfit = 0;
        let lastPurchase = '';
        for (const row of rows) {
          const q = Number(row.quantity);
          if (Number.isFinite(q) && q > 0) totalQty += q;
          const f = Number(row.finalPrice);
          if (Number.isFinite(f)) totalSpent += f;
          const d = Number(row.dueAmount);
          if (Number.isFinite(d) && d > 0) totalDue += d;
          totalProfit += row.profit;
          if (row.date > lastPurchase) lastPurchase = row.date;
        }
        return {
          client,
          rows,
          orders: rows.length,
          totalQty,
          totalSpent: Math.round(totalSpent * 100) / 100,
          totalDue: Math.round(totalDue * 100) / 100,
          totalProfit: Math.round(totalProfit * 100) / 100,
          lastPurchase,
        } as CustomerValueRow;
      })()
    : null;

  const historyRowsToExcel = (rows: HistoryRow[]): string[][] =>
    rows.map((row, idx) => [
      String(idx + 1),
      row.invoiceNumber,
      formatExcelCell(row.clientName),
      formatExcelCell(row.productName),
      formatExcelCell(row.date),
      formatExcelCell(row.quantity),
      formatExcelCell(row.color),
      formatExcelCell(row.size),
      formatTakaCell(row.unitPrice),
      row.discountLabel,
      formatTakaCell(row.finalPrice),
    ]);

  const historyExcelHeaders = [
    '#',
    'Invoice No',
    'Client Name',
    'Product Name',
    'Date',
    'Quantity',
    'Color',
    'Size',
    'Unit Price',
    'Discount',
    'Final Price',
  ];

  const handleDownloadCustomerSheet = (cv: CustomerValueRow) => {
    const safeName = (cv.client.clientName || 'client').replace(/[^A-Za-z0-9_-]+/g, '_');
    downloadExcelTable(
      `Purchase_Records_${safeName}`,
      'Purchase Records',
      [...historyExcelHeaders, 'Paid', 'Due'],
      historyRowsToExcel(cv.rows).map((cells, idx) => [
        ...cells,
        formatTakaCell(cv.rows[idx].paidAmount),
        formatTakaCell(cv.rows[idx].dueAmount),
      ])
    );
  };

  const handleOpenClientHistory = () => {
    setActivePage('client-history');
    setActiveHistoryTab('all-history');
    setActiveCustomerPopupId(null);
    resetOtherPageTabs();
  };

  const handleHistorySearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setHistorySearchQuery(historySearchInput.trim());
  };

  const handleHistoryFilterSubmit = (e: FormEvent) => {
    e.preventDefault();
    setHistoryFilterQuery(historyFilterInput.trim());
  };

  // ===================== Selling Analysis (Analytics card) =====================
  const sellingAnalysisRanking: { label: string; sub: string; value: number }[] = (() => {
    const map = new Map<string, { label: string; sub: string; value: number }>();
    for (const sale of analyticsFilteredSales) {
      if (sellingAnalysisMode === 'product') {
        const name = sale.productName.trim();
        if (!name) continue;
        const key = name.toLowerCase();
        const rec = map.get(key) ?? { label: name, sub: '', value: 0 };
        rec.value += getSaleQty(sale);
        map.set(key, rec);
      } else {
        const key =
          sale.clientId ||
          (sale.clientPhone && sale.clientPhone !== '-' ? `phone:${sale.clientPhone}` : '') ||
          `name:${(sale.clientName || '-').toLowerCase()}`;
        const client = sale.clientId ? clients.find((c) => c.id === sale.clientId) : undefined;
        const label = client?.clientName || sale.clientName || '-';
        const sub = client?.phoneNumber || sale.clientPhone || '';
        const rec = map.get(key) ?? { label, sub: sub === '-' ? '' : sub, value: 0 };
        rec.value +=
          sellingAnalysisMode === 'customer-net-worth' ? getSaleProfit(sale) : getSaleQty(sale);
        rec.value = Math.round(rec.value * 100) / 100;
        map.set(key, rec);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.value - a.value);
  })();

  const sellingAnalysisTop = sellingAnalysisRanking[0] ?? null;
  const sellingAnalysisMax = sellingAnalysisRanking.reduce(
    (m, r) => (Math.abs(r.value) > m ? Math.abs(r.value) : m),
    0
  );
  const formatSellingAnalysisValue = (value: number): string =>
    sellingAnalysisMode === 'customer-net-worth'
      ? `${value < 0 ? '-' : ''}${formatAnalyticsCurrency(Math.abs(value))} profit`
      : `${value} ${value === 1 ? 'unit' : 'units'}`;

  const analyticsPeriodLabel = (() => {
    switch (analyticsRange) {
      case 'all':
        return 'All Time';
      case 'today':
        return 'Today';
      case '7d':
        return 'Last 7 Days';
      case '30d':
        return 'Last 30 Days';
      case 'date':
        return analyticsSpecificDate || 'Selected Date';
      case 'month':
        return analyticsSpecificMonth || 'Selected Month';
      case 'year':
        return analyticsSpecificYear || 'Selected Year';
      default:
        return '';
    }
  })();

  const renderHistoryTable = (rows: HistoryRow[]) => (
    <div className="excel-table-wrap">
      <table className="excel-table">
        <thead>
          <tr>
            <th className="excel-col-num">#</th>
            <th>Client Name</th>
            <th>Product Name</th>
            <th>Date of Selling</th>
            <th>Quantity</th>
            <th>Color</th>
            <th>Size</th>
            <th>Unit Price</th>
            <th>Final Price</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={row.id}>
              <td className="excel-col-num">{idx + 1}</td>
              <td>
                <strong>{formatExcelCell(row.clientName)}</strong>
              </td>
              <td>{formatExcelCell(row.productName)}</td>
              <td>{formatExcelCell(row.date)}</td>
              <td>{formatExcelCell(row.quantity)}</td>
              <td>{formatExcelCell(row.color)}</td>
              <td>{formatExcelCell(row.size)}</td>
              <td>{formatTakaCell(row.unitPrice)}</td>
              <td className="analytics-sold-cell">
                <strong>{formatTakaCell(row.finalPrice)}</strong>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const handleDownloadAllProductsExcel = () => {
    const headers = [
      '#',
      'Product Name',
      'Size',
      'Color',
      'Purchase Price',
      'Purchase Quantity',
      'Total Cost',
      'Discount (%)',
      'Discount Per Unit',
      'Price After Discount',
      'Selling Price',
      'Profit',
      'Profit (%)',
      'Profit Per Unit',
      'Date',
      'Dealer Name',
      'Dealer Phone',
      'Dealer Company',
      ...productExtraColumns.map((col) => col.label),
      ...(hasUnnamedProductExtra ? ['Extra'] : []),
    ];

    const rows = products.map((product, index) => {
      const totalCostStr =
        product.totalCost || computeTotalCost(product.price, product.purchaseQuantity);
      const derived = computePricingFromSellingPrice(
        product.price,
        product.sellingPrice,
        product.purchaseQuantity,
        product.discountPercent || '0'
      );
      const profitVal =
        product.profit || derived.profitAmount || computeProfit(product.sellingPrice, product.price);
      const profitPctVal = product.profitPercent || derived.profitPercent;
      const profitPerUnitVal = product.profitPerUnit || derived.profitPerUnitAmount;

      return [
        String(index + 1),
        formatExcelCell(product.productName),
        formatExcelCell(product.size),
        formatExcelCell(product.color),
        formatTakaCell(product.price),
        formatExcelCell(product.purchaseQuantity),
        formatTakaCell(totalCostStr),
        formatPercentCell(product.discountPercent),
        formatTakaCell(product.discountPerUnit),
        formatTakaCell(product.priceAfterDiscount),
        formatTakaCell(product.sellingPrice),
        formatTakaCell(profitVal),
        formatPercentCell(profitPctVal),
        formatTakaCell(profitPerUnitVal),
        formatExcelCell(product.date),
        formatExcelCell(product.dealerName),
        formatExcelCell(product.dealerPhone),
        formatExcelCell(product.dealerCompany),
        ...productExtraColumns.map((col) =>
          formatExcelCell(getProductExtraCellValue(product, col.key))
        ),
        ...(hasUnnamedProductExtra
          ? [formatExcelCell(getProductUnnamedExtraValue(product))]
          : []),
      ];
    });

    downloadExcelTable('All_Products', 'All Products', headers, rows);
  };

  const handleDownloadPurchaseInvoicesExcel = () => {
    const headers = [
      '#',
      'Invoice No',
      'Date',
      'Dealer Name',
      'Dealer Phone',
      'Company',
      'Items',
      'Products Details',
      'Total Price',
      'Discount',
      'Discount Per Unit',
      'Price After Discount',
    ];

    const rows = invoices.map((inv, index) => {
      const productsSummary = inv.items
        .map(
          (item) =>
            `${item.productName} (${formatExcelCell(item.size)}/${formatExcelCell(item.color)}) x ${formatExcelCell(item.purchaseQuantity)} @ ${formatTakaCell(item.purchasePrice)}`
        )
        .join('; ');

      return [
        String(index + 1),
        inv.invoiceNumber,
        formatExcelCell(inv.date),
        formatExcelCell(inv.dealer.dealerName),
        formatExcelCell(inv.dealer.phoneNumber),
        formatExcelCell(inv.dealer.company),
        String(inv.items.length),
        productsSummary || '-',
        formatTakaCell(inv.totalPrice),
        inv.discountPercent ? `${inv.discountPercent}%` : '-',
        formatTakaCell(inv.discountPerUnit),
        formatTakaCell(inv.priceAfterDiscount),
      ];
    });

    downloadExcelTable('Purchase_Invoices', 'Purchase Invoices', headers, rows);
  };

  const handleDownloadSellInvoicesExcel = () => {
    const headers = [
      '#',
      'Invoice No',
      'Date',
      'Client Name',
      'Phone',
      'Email',
      'Product',
      'Size',
      'Color',
      'Selling Price',
      'Qty',
      'Total Price',
      'Discount',
      'Price After Discount',
    ];

    const rows = sales.map((sale, index) => [
      String(index + 1),
      sale.invoiceNumber,
      formatExcelCell(sale.date),
      formatExcelCell(sale.clientName),
      formatExcelCell(sale.clientPhone),
      formatExcelCell(sale.clientEmail),
      formatExcelCell(sale.productName),
      formatExcelCell(sale.size),
      formatExcelCell(sale.color),
      formatTakaCell(sale.sellingPrice),
      formatExcelCell(sale.quantity),
      formatTakaCell(sale.totalPrice),
      formatSellDiscountLabel(sale),
      formatTakaCell(sale.priceAfterDiscount || sale.totalPrice),
    ]);

    downloadExcelTable('Sell_Invoices', 'Sell Invoices', headers, rows);
  };

  // Running cumulative total expense rows & Excel export
  const expenseTableRows = (() => {
    let runningTotal = 0;
    return expenses.map((expense) => {
      const raw = expense.amount.trim();
      const num = raw && raw !== '-' ? Number(raw) : 0;
      const safeNum = Number.isFinite(num) ? num : 0;
      runningTotal = Math.round((runningTotal + safeNum) * 100) / 100;
      return {
        expense,
        displayName: getExpenseDisplayName(expense),
        runningTotalStr: String(runningTotal),
      };
    });
  })();

  const grandTotalExpense = expenseTableRows.reduce((sum, row) => {
    const num = Number(row.expense.amount.trim());
    return Number.isFinite(num) ? Math.round((sum + num) * 100) / 100 : sum;
  }, 0);

  const activePopupExpenseIndex = editingExpenseId
    ? expenses.findIndex((exp) => exp.id === editingExpenseId)
    : -1;
  const activePopupExpense =
    activePopupExpenseIndex >= 0 ? expenses[activePopupExpenseIndex] : null;

  const handleDownloadTotalExpensesExcel = () => {
    const headers = ['#', 'Date', 'Expense Name', 'Expense Per Field', 'Total Expense'];
    const rows = expenseTableRows.map((row, index) => [
      String(index + 1),
      formatExcelCell(row.expense.date),
      row.displayName,
      formatTakaCell(row.expense.amount),
      formatTakaCell(row.runningTotalStr),
    ]);
    rows.push(['', '', 'Grand Total', '', formatTakaCell(String(grandTotalExpense))]);
    downloadExcelTable('Total_Expenses', 'Total Expense', headers, rows);
  };

  const renderAnalyticsContent = () => (
    <>
      <div className="analytics-top-filter-bar">
        <div className="analytics-pill-group" role="group" aria-label="Analytics period filter">
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === 'all' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('all');
              setSelectedAnalyticsDate(null);
            }}
          >
            All
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === 'today' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('today');
              setSelectedAnalyticsDate(getTodayDateString());
            }}
          >
            Today
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === '7d' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('7d');
              setSelectedAnalyticsDate(null);
            }}
          >
            7D
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === '30d' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('30d');
              setSelectedAnalyticsDate(null);
            }}
          >
            30D
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === 'date' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('date');
              setSelectedAnalyticsDate(analyticsSpecificDate);
            }}
          >
            Date
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === 'month' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('month');
              setSelectedAnalyticsDate(null);
            }}
          >
            Month
          </button>
          <button
            type="button"
            className={`analytics-pill-btn ${analyticsRange === 'year' ? 'active' : ''}`}
            onClick={() => {
              setAnalyticsRange('year');
              setSelectedAnalyticsDate(null);
            }}
          >
            Year
          </button>
        </div>

        {(analyticsRange === 'date' || analyticsRange === 'month' || analyticsRange === 'year') && (
          <div className="analytics-inline-picker">
            {analyticsRange === 'date' && (
              <input
                type="date"
                className="analytics-picker-input"
                value={analyticsSpecificDate}
                onChange={(e) => {
                  setAnalyticsSpecificDate(e.target.value);
                  setSelectedAnalyticsDate(e.target.value || null);
                }}
                aria-label="Select date"
              />
            )}
            {analyticsRange === 'month' && (
              <input
                type="month"
                className="analytics-picker-input"
                value={analyticsSpecificMonth}
                onChange={(e) => {
                  setAnalyticsSpecificMonth(e.target.value);
                  setSelectedAnalyticsDate(null);
                }}
                aria-label="Select month"
              />
            )}
            {analyticsRange === 'year' && (
              <div className="analytics-year-controls">
                <select
                  className="analytics-picker-input"
                  value={analyticsSpecificYear}
                  onChange={(e) => {
                    setAnalyticsSpecificYear(e.target.value);
                    setSelectedAnalyticsDate(null);
                  }}
                  aria-label="Select year"
                >
                  {availableAnalyticsYears.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  className="analytics-picker-input analytics-year-input"
                  value={analyticsSpecificYear}
                  onChange={(e) => {
                    const cleaned = e.target.value.replace(/[^0-9]/g, '').slice(0, 4);
                    setAnalyticsSpecificYear(cleaned);
                    setSelectedAnalyticsDate(null);
                  }}
                  placeholder="YYYY"
                  aria-label="Type year"
                />
              </div>
            )}
          </div>
        )}
      </div>

      <div className="analytics-cards-grid">
        <article className="analytics-metric-card analytics-card-purchased">
          <div className="analytics-card-top">
            <span className="analytics-card-label">Total Cost of Products Purchased</span>
            <div className="analytics-card-icon" aria-hidden="true">
              <ShoppingCart />
            </div>
          </div>
          <div className="analytics-card-value">
            {formatAnalyticsCurrency(analyticsPurchasedCost)}
          </div>
          <div className="analytics-card-bar" aria-hidden="true" />
        </article>

        <article className="analytics-metric-card analytics-card-sold">
          <div className="analytics-card-top">
            <span className="analytics-card-label">Price of Products Sold</span>
            <div className="analytics-card-icon" aria-hidden="true">
              <ShoppingBag />
            </div>
          </div>
          <div className="analytics-card-value">{formatAnalyticsCurrency(analyticsSoldCost)}</div>
          <div className="analytics-card-bar" aria-hidden="true" />
        </article>

        <article className="analytics-metric-card analytics-card-expense">
          <div className="analytics-card-top">
            <span className="analytics-card-label">Expense</span>
            <div className="analytics-card-icon" aria-hidden="true">
              <Wallet />
            </div>
          </div>
          <div className="analytics-card-value">
            {formatAnalyticsCurrency(analyticsExpenseCost)}
          </div>
          <div className="analytics-status-caption">Electricity Bill, Staff Salary &amp; Others</div>
        </article>

        <article className="analytics-metric-card analytics-card-expenditure">
          <div className="analytics-card-top">
            <span className="analytics-card-label">Total Expenditure</span>
            <div className="analytics-card-icon" aria-hidden="true">
              <Receipt />
            </div>
          </div>
          <div className="analytics-card-value">
            {formatAnalyticsCurrency(analyticsExpenditure)}
          </div>
          <div className="analytics-status-caption">Products Purchased + Total Expense</div>
        </article>

        <article
          className={`analytics-metric-card analytics-card-gross analytics-status-${analyticsGrossProfitStatus}`}
        >
          <div className="analytics-card-top">
            <div className="analytics-status-heading">
              <span className="analytics-card-label">Gross Profit</span>
              <span
                className={`analytics-status-badge analytics-badge-${analyticsGrossProfitStatus}`}
              >
                {analyticsGrossProfitStatus === 'profit'
                  ? 'Profit'
                  : analyticsGrossProfitStatus === 'loss'
                    ? 'Loss'
                    : 'Break-Even'}
              </span>
            </div>
            <div
              className={`analytics-card-icon analytics-icon-${analyticsGrossProfitStatus}`}
              aria-hidden="true"
            >
              {analyticsGrossProfitStatus === 'loss' ? <TrendingDown /> : <TrendingUp />}
            </div>
          </div>
          <div className={`analytics-card-value analytics-value-${analyticsGrossProfitStatus}`}>
            {analyticsGrossProfitStatus === 'profit'
              ? `+${formatAnalyticsCurrency(analyticsGrossProfit)}`
              : analyticsGrossProfitStatus === 'loss'
                ? `-${formatAnalyticsCurrency(Math.abs(analyticsGrossProfit))}`
                : formatAnalyticsCurrency(0)}
          </div>
          <div className="analytics-status-caption">
            Selling Price − Purchase Price (after discount)
          </div>
        </article>

        <article
          className={`analytics-metric-card analytics-card-status analytics-status-${analyticsFinancialStatus}`}
        >
          <div className="analytics-card-top">
            <div className="analytics-status-heading">
              <span className="analytics-card-label">Company Profit / Loss</span>
              <span
                className={`analytics-status-badge analytics-badge-${analyticsFinancialStatus}`}
              >
                {analyticsFinancialStatus === 'profit'
                  ? 'In Profit'
                  : analyticsFinancialStatus === 'loss'
                    ? 'In Loss'
                    : 'Break-Even'}
              </span>
            </div>
            <div
              className={`analytics-card-icon analytics-icon-${analyticsFinancialStatus}`}
              aria-hidden="true"
            >
              {analyticsFinancialStatus === 'loss' ? <TrendingDown /> : <TrendingUp />}
            </div>
          </div>
          <div className={`analytics-card-value analytics-value-${analyticsFinancialStatus}`}>
            {analyticsFinancialStatus === 'profit'
              ? `+${formatAnalyticsCurrency(analyticsNetProfitOrLoss)}`
              : analyticsFinancialStatus === 'loss'
                ? `-${formatAnalyticsCurrency(Math.abs(analyticsNetProfitOrLoss))}`
                : formatAnalyticsCurrency(0)}
          </div>
          <div className="analytics-status-caption">
            {analyticsFinancialStatus === 'profit'
              ? 'Currently in Profit (Sold exceeds Total Expenditure)'
              : analyticsFinancialStatus === 'loss'
                ? 'Currently in Loss (Total Expenditure exceeds Sold)'
                : 'Currently at Break-Even (Sold equals Total Expenditure)'}
          </div>
        </article>
      </div>

      <section className="analytics-daily-panel selling-analysis-panel">
        <div className="analytics-daily-header">
          <div>
            <h2 className="analytics-daily-title">Selling Analysis</h2>
            <p className="analytics-daily-subtitle">
              Period: <strong>{analyticsPeriodLabel}</strong> — uses the date / time filter above.
            </p>
          </div>
          <div className="analytics-pill-group" role="group" aria-label="Selling analysis filter">
            <button
              type="button"
              className={`analytics-pill-btn ${
                sellingAnalysisMode === 'customer-net-worth' ? 'active' : ''
              }`}
              onClick={() => setSellingAnalysisMode('customer-net-worth')}
            >
              Customer Net Worth
            </button>
            <button
              type="button"
              className={`analytics-pill-btn ${
                sellingAnalysisMode === 'customer-product' ? 'active' : ''
              }`}
              onClick={() => setSellingAnalysisMode('customer-product')}
            >
              Customer Product
            </button>
            <button
              type="button"
              className={`analytics-pill-btn ${sellingAnalysisMode === 'product' ? 'active' : ''}`}
              onClick={() => setSellingAnalysisMode('product')}
            >
              Product
            </button>
          </div>
        </div>

        {!sellingAnalysisTop ? (
          <div className="analytics-empty-state">No sales found for the selected period.</div>
        ) : (
          <div className="selling-analysis-body">
            <div className="selling-analysis-winner">
              <div className="analytics-card-icon" aria-hidden="true">
                <Award />
              </div>
              <div className="selling-analysis-winner-text">
                <span className="selling-analysis-eyebrow">
                  {sellingAnalysisMode === 'customer-net-worth'
                    ? 'Customer who brought the most profit'
                    : sellingAnalysisMode === 'customer-product'
                      ? 'Customer who bought the most products'
                      : 'Most sold product'}
                </span>
                <strong className="selling-analysis-name">{sellingAnalysisTop.label}</strong>
                {sellingAnalysisTop.sub && (
                  <span className="selling-analysis-sub">{sellingAnalysisTop.sub}</span>
                )}
              </div>
              <div className="selling-analysis-value">
                {formatSellingAnalysisValue(sellingAnalysisTop.value)}
              </div>
            </div>

            {sellingAnalysisRanking.length > 1 && (
              <ol className="selling-analysis-list">
                {sellingAnalysisRanking.slice(0, 5).map((entry, idx) => (
                  <li key={`${entry.label}-${idx}`} className="selling-analysis-item">
                    <span className="selling-analysis-rank">{idx + 1}</span>
                    <div className="selling-analysis-item-main">
                      <div className="selling-analysis-item-top">
                        <span>
                          {entry.label}
                          {entry.sub ? <em> · {entry.sub}</em> : null}
                        </span>
                        <strong>{formatSellingAnalysisValue(entry.value)}</strong>
                      </div>
                      <div className="selling-analysis-track" aria-hidden="true">
                        <div
                          className={`selling-analysis-fill ${entry.value < 0 ? 'negative' : ''}`}
                          style={{
                            width: `${
                              sellingAnalysisMax > 0
                                ? Math.max(4, (Math.abs(entry.value) / sellingAnalysisMax) * 100)
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}
      </section>

      <section className="analytics-daily-panel">
        <div className="analytics-daily-header">
          <div>
            <h2 className="analytics-daily-title">Everyday Purchase &amp; Selling Analysis</h2>
            <p className="analytics-daily-subtitle">
              Compare daily purchases and sales — click any day to inspect its products.
            </p>
          </div>

          <div className="analytics-controls-group">
            <div className="analytics-pill-group" role="group" aria-label="Chart metric">
              <button
                type="button"
                className={`analytics-pill-btn ${analyticsMetric === 'amount' ? 'active' : ''}`}
                onClick={() => setAnalyticsMetric('amount')}
              >
                Amount (৳)
              </button>
              <button
                type="button"
                className={`analytics-pill-btn ${analyticsMetric === 'quantity' ? 'active' : ''}`}
                onClick={() => setAnalyticsMetric('quantity')}
              >
                Quantity
              </button>
            </div>
          </div>
        </div>

        {(analyticsRange === 'today' ||
          analyticsRange === 'date' ||
          analyticsRange === 'month' ||
          analyticsRange === 'year') && (
          <div className="analytics-picker-row">
            <div className="analytics-period-summary">
              <div>
                <span>Period Purchased:</span>{' '}
                <strong>
                  {formatAnalyticsCurrency(filteredPeriodPurchasedCost)} (
                  {filteredPeriodPurchasedQty} units)
                </strong>
              </div>
              <div>
                <span>Period Sold:</span>{' '}
                <strong className="analytics-sold-cell">
                  {formatAnalyticsCurrency(filteredPeriodSoldCost)} ({filteredPeriodSoldQty} units)
                </strong>
              </div>
            </div>
          </div>
        )}

        {filteredDailyAnalytics.length === 0 ? (
          <div className="analytics-empty-state">
            No purchase or selling records found for the selected period.
          </div>
        ) : (
          <>
            <div className="analytics-legend">
              <div className="analytics-legend-item">
                <span
                  className="analytics-legend-swatch analytics-swatch-purchased"
                  aria-hidden="true"
                />
                <span>Purchased</span>
              </div>
              <div className="analytics-legend-item">
                <span
                  className="analytics-legend-swatch analytics-swatch-sold"
                  aria-hidden="true"
                />
                <span>Sold</span>
              </div>
            </div>

            <div className="analytics-chart-scroll">
              <div className="analytics-bar-chart">
                {chartDailyAnalytics.map((day) => {
                  const pVal = analyticsMetric === 'amount' ? day.purchasedCost : day.purchasedQty;
                  const sVal = analyticsMetric === 'amount' ? day.soldCost : day.soldQty;
                  const pPct = pVal > 0 ? Math.max(6, (pVal / maxDailyChartValue) * 100) : 0;
                  const sPct = sVal > 0 ? Math.max(6, (sVal / maxDailyChartValue) * 100) : 0;
                  const isSelected = selectedAnalyticsDate === day.date;
                  const pLabel =
                    analyticsMetric === 'amount'
                      ? formatAnalyticsCurrency(day.purchasedCost)
                      : `${day.purchasedQty} units`;
                  const sLabel =
                    analyticsMetric === 'amount'
                      ? formatAnalyticsCurrency(day.soldCost)
                      : `${day.soldQty} units`;

                  return (
                    <button
                      key={day.date}
                      type="button"
                      className={`analytics-bar-col ${isSelected ? 'selected' : ''}`}
                      onClick={() =>
                        setSelectedAnalyticsDate((prev) => (prev === day.date ? null : day.date))
                      }
                      title={`${day.date} — Purchased: ${pLabel} | Sold: ${sLabel}`}
                    >
                      <div className="analytics-bar-track">
                        <div className="analytics-bar-pair">
                          <div
                            className="analytics-bar analytics-bar-purchased"
                            style={{ height: `${pPct}%` }}
                          />
                          <div
                            className="analytics-bar analytics-bar-sold"
                            style={{ height: `${sPct}%` }}
                          />
                        </div>
                      </div>
                      <span className="analytics-bar-label">{formatShortDayLabel(day.date)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="analytics-table-wrap">
              <table className="analytics-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Purchased Qty</th>
                    <th>Purchased Cost</th>
                    <th>Sold Qty</th>
                    <th>Sold Cost</th>
                    <th>Net (Sold − Purchased)</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredDailyAnalytics.map((day) => {
                    const isSelected = selectedAnalyticsDate === day.date;
                    const netSign = day.netDiff > 0 ? '+' : day.netDiff < 0 ? '-' : '';
                    return (
                      <tr
                        key={day.date}
                        className={`analytics-table-row ${isSelected ? 'selected' : ''}`}
                        tabIndex={0}
                        onClick={() =>
                          setSelectedAnalyticsDate((prev) => (prev === day.date ? null : day.date))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedAnalyticsDate((prev) =>
                              prev === day.date ? null : day.date
                            );
                          }
                        }}
                      >
                        <td>
                          <strong>{day.date}</strong>
                        </td>
                        <td>{day.purchasedQty}</td>
                        <td>{formatAnalyticsCurrency(day.purchasedCost)}</td>
                        <td>{day.soldQty}</td>
                        <td className="analytics-sold-cell">
                          {formatAnalyticsCurrency(day.soldCost)}
                        </td>
                        <td
                          className={
                            day.netDiff >= 0 ? 'analytics-net-positive' : 'analytics-net-negative'
                          }
                        >
                          {netSign}
                          {formatAnalyticsCurrency(Math.abs(day.netDiff))}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {activeAnalyticsDayRecord && (
              <div className="analytics-day-detail">
                <div className="analytics-day-detail-header">
                  <h3>Activity on {activeAnalyticsDayRecord.date}</h3>
                  <button
                    type="button"
                    className="analytics-detail-close"
                    onClick={() => setSelectedAnalyticsDate(null)}
                    aria-label="Close day breakdown"
                  >
                    <X />
                  </button>
                </div>

                <div className="analytics-day-detail-grid">
                  <div className="analytics-day-box">
                    <h4>
                      Purchased ({activeAnalyticsDayRecord.purchaseItems.length}{' '}
                      {activeAnalyticsDayRecord.purchaseItems.length === 1 ? 'entry' : 'entries'})
                    </h4>
                    {activeAnalyticsDayRecord.purchaseItems.length === 0 ? (
                      <div className="analytics-day-empty">No purchases on this date.</div>
                    ) : (
                      <ul className="analytics-day-list">
                        {activeAnalyticsDayRecord.purchaseItems.map((item) => (
                          <li key={item.id} className="analytics-day-list-item">
                            <div>
                              <strong>{item.productName}</strong>
                              <span>
                                {item.size !== '-' || item.color !== '-'
                                  ? ` (${[item.size, item.color]
                                      .filter((v) => v && v !== '-')
                                      .join(' / ')})`
                                  : ''}
                                {' · '}Dealer: {item.dealerName}
                              </span>
                            </div>
                            <div className="analytics-day-list-val">
                              <span>Qty {item.quantity}</span>
                              <strong>{formatAnalyticsCurrency(item.cost)}</strong>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="analytics-day-box">
                    <h4>
                      Sold ({activeAnalyticsDayRecord.sellItems.length}{' '}
                      {activeAnalyticsDayRecord.sellItems.length === 1 ? 'entry' : 'entries'})
                    </h4>
                    {activeAnalyticsDayRecord.sellItems.length === 0 ? (
                      <div className="analytics-day-empty">No sales on this date.</div>
                    ) : (
                      <ul className="analytics-day-list">
                        {activeAnalyticsDayRecord.sellItems.map((item) => (
                          <li key={item.id} className="analytics-day-list-item">
                            <div>
                              <strong>{item.productName}</strong>
                              <span>
                                {' '}
                                ({item.invoiceNumber}) · Client: {item.clientName}
                              </span>
                            </div>
                            <div className="analytics-day-list-val analytics-sold-cell">
                              <span>Qty {item.quantity}</span>
                              <strong>{formatAnalyticsCurrency(item.amount)}</strong>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </section>
    </>
  );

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
          {!mobileNavOpen && hasActiveStockWarning && (
            <span className="nav-warning-dot mobile-warning-dot" aria-hidden="true" />
          )}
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

          <button
            type="button"
            className={`nav-btn ${activePage === 'sell' ? 'active' : ''}`}
            onClick={() => {
              handleOpenSell();
              setMobileNavOpen(false);
            }}
          >
            <ShoppingBag />
            <span>Sell</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'stock' ? 'active' : ''}`}
            onClick={() => {
              handleOpenStock();
              setMobileNavOpen(false);
            }}
          >
            <Layers />
            <span>Stock</span>
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'expenses' ? 'active' : ''}`}
            onClick={() => {
              handleOpenExpenses();
              setMobileNavOpen(false);
            }}
          >
            <Wallet />
            <span>Expenses</span>
          </button>

          <button
            type="button"
            className={`nav-btn nav-btn-warning ${activePage === 'warning' ? 'active' : ''}`}
            onClick={() => {
              handleOpenWarning();
              setMobileNavOpen(false);
            }}
            aria-label={
              hasActiveStockWarning
                ? `Warning — ${activeWarningItems.length} low stock ${
                    activeWarningItems.length === 1 ? 'product' : 'products'
                  }`
                : 'Warning'
            }
          >
            <AlertTriangle />
            <span>Warning</span>
            {hasActiveStockWarning && (
              <span className="nav-warning-dot" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            className={`nav-btn ${activePage === 'client-history' ? 'active' : ''}`}
            onClick={() => {
              handleOpenClientHistory();
              setMobileNavOpen(false);
            }}
          >
            <History />
            <span>Client History</span>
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
            className={`footer-btn ${activePage === 'settings' ? 'active' : ''}`}
            onClick={() => {
              handleOpenSettings();
              setMobileNavOpen(false);
            }}
          >
            <Settings />
            <span>Settings</span>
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
            className="footer-btn signout-btn"
            onClick={() => {
              setMobileNavOpen(false);
              handleSignOut();
            }}
          >
            <LogOut />
            <span>Sign Out</span>
          </button>
        </div>
      </nav>

      <main className="main-content">
        {activePage === 'home' && (
          <div className="home-hud-page">
            <div
              className={`home-hud-card hud-status-${companyFinancialStatus}`}
              role="button"
              tabIndex={0}
              onClick={() => setHomeAnalyticsPopupOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setHomeAnalyticsPopupOpen(true);
                }
              }}
              aria-label="Open full Company Profit and Loss analytics"
            >
              <span className="hud-corner hud-corner-tl" aria-hidden="true" />
              <span className="hud-corner hud-corner-tr" aria-hidden="true" />
              <span className="hud-corner hud-corner-bl" aria-hidden="true" />
              <span className="hud-corner hud-corner-br" aria-hidden="true" />
              <div className="home-hud-grid-bg" aria-hidden="true" />
              <div className="home-hud-glow" aria-hidden="true" />

              <div className="home-hud-topbar">
                <div className="home-hud-telemetry">
                  <span className="home-hud-pulse-dot" aria-hidden="true" />
                  <span>AXELON FINANCIAL CORE // LIVE</span>
                </div>
                <span className={`home-hud-status-pill hud-pill-${companyFinancialStatus}`}>
                  {companyFinancialStatus === 'profit'
                    ? 'IN PROFIT'
                    : companyFinancialStatus === 'loss'
                      ? 'IN LOSS'
                      : 'BREAK-EVEN'}
                </span>
              </div>

              <div className="home-hud-body">
                <div className="home-hud-primary">
                  <span className="home-hud-eyebrow">Company Profit / Loss</span>
                  <div className={`home-hud-amount hud-amount-${companyFinancialStatus}`}>
                    {companyFinancialStatus === 'profit'
                      ? `+${formatAnalyticsCurrency(companyNetProfitOrLoss)}`
                      : companyFinancialStatus === 'loss'
                        ? `-${formatAnalyticsCurrency(Math.abs(companyNetProfitOrLoss))}`
                        : formatAnalyticsCurrency(0)}
                  </div>
                  <p className="home-hud-caption">
                    {companyFinancialStatus === 'profit'
                      ? 'Sales revenue has surpassed total expenditure — your business is operating in profit.'
                      : companyFinancialStatus === 'loss'
                        ? 'Total expenditure currently exceeds sales revenue — operating in net deficit.'
                        : 'Total sales revenue and total expenditure are evenly balanced.'}
                  </p>
                </div>

                <div className="home-hud-gauge" aria-hidden="true">
                  <svg viewBox="0 0 140 140" className="hud-ring-svg">
                    <defs>
                      <linearGradient id="hudRingProfit" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#3cb371" />
                        <stop offset="100%" stopColor="#38bdf8" />
                      </linearGradient>
                      <linearGradient id="hudRingLoss" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#ef4444" />
                        <stop offset="100%" stopColor="#b91c3c" />
                      </linearGradient>
                      <linearGradient id="hudRingEven" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#60a5fa" />
                        <stop offset="100%" stopColor="#3cb371" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="70"
                      cy="70"
                      r={hudGaugeRadius}
                      className="hud-ring-track"
                    />
                    <circle
                      cx="70"
                      cy="70"
                      r={hudGaugeRadius}
                      className="hud-ring-progress"
                      stroke={
                        companyFinancialStatus === 'profit'
                          ? 'url(#hudRingProfit)'
                          : companyFinancialStatus === 'loss'
                            ? 'url(#hudRingLoss)'
                            : 'url(#hudRingEven)'
                      }
                      strokeDasharray={hudGaugeCircumference}
                      strokeDashoffset={hudGaugeOffset}
                    />
                  </svg>
                  <div className="hud-ring-center">
                    <span className="hud-ring-percent">{companyRecoveryPercent}%</span>
                    <span className="hud-ring-sub">Recovered</span>
                  </div>
                </div>
              </div>

              <div className="home-hud-metrics-strip">
                <div className="home-hud-chip">
                  <span>Total Purchased</span>
                  <strong>{formatAnalyticsCurrency(totalPurchasedCost)}</strong>
                </div>
                <div className="home-hud-chip">
                  <span>Total Sold</span>
                  <strong className="analytics-sold-cell">
                    {formatAnalyticsCurrency(totalSoldCost)}
                  </strong>
                </div>
                <div className="home-hud-chip">
                  <span>Active Days</span>
                  <strong>{allDailyAnalytics.length}</strong>
                </div>
              </div>

              <div className="home-hud-footer">
                <span className="home-hud-cta">
                  <BarChart3 />
                  <span>Click to inspect full analytics breakdown</span>
                </span>
                <span className="home-hud-cta-badge">OPEN ANALYTICS ↗</span>
              </div>
            </div>
          </div>
        )}

        {activePage === 'analytics' && (
          <div className="analytics-page">
            <div className="analytics-shell">
              <div className="analytics-header">
                <div className="analytics-title-wrap">
                  <span className="analytics-accent-dot" aria-hidden="true" />
                  <h1 className="analytics-heading">Analytics</h1>
                </div>
              </div>
              {renderAnalyticsContent()}
            </div>
          </div>
        )}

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
                      <div className="excel-table-hint excel-table-hint-row">
                        <span>Click any product row to add, edit, or delete values.</span>
                        <button
                          type="button"
                          className="excel-download-btn"
                          onClick={handleDownloadAllProductsExcel}
                        >
                          <Download />
                          <span>Download Excel</span>
                        </button>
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
                <span>Purchase Invoices</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'size' ? 'active' : ''}`}
                onClick={handleOpenSizeTab}
              >
                <Ruler />
                <span>Size</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activePurchaseTab === 'color' ? 'active' : ''}`}
                onClick={handleOpenColorTab}
              >
                <Palette />
                <span>Color</span>
              </button>
            </div>

            {activePurchaseTab === 'purchase-form' && (
              <section className="account-card compact-form-shell">
                <form className="compact-form" onSubmit={handleSubmitPurchaseForm}>
                  <div className="compact-form-header">
                    <h2 className="account-title compact-form-title">Purchase Form</h2>
                    <div className="compact-form-header-actions">
                      <button
                        type="button"
                        className="product-action-btn"
                        onClick={handleAddPurchaseProductEntry}
                      >
                        <Plus />
                        <span>Add Product</span>
                      </button>
                      <button type="submit" className="product-save-btn compact-submit-btn">
                        Save Purchase
                      </button>
                    </div>
                  </div>

                  {purchaseFormError && <div className="auth-error">{purchaseFormError}</div>}
                  {purchaseFormMessage && <div className="save-success">{purchaseFormMessage}</div>}

                  <div className="purchase-bento-grid">
                    {/* Column 1: Dealer Information + Purchase Date & Details */}
                    <div className="bento-col">
                      <div className="bento-panel">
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

                        {purchaseDealerError && (
                          <div className="auth-error">{purchaseDealerError}</div>
                        )}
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
                                ? 'Create new (or select saved dealer)'
                                : 'No saved dealers yet'}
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

                        <div className="compact-grid-2">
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
                              placeholder='Numbers or "-"'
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
                              placeholder="Company name"
                              required
                            />
                          </label>
                        </div>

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
                                  placeholder={`Field ${index + 1} name`}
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
                          className="add-field-btn compact-add-btn"
                          onClick={handleAddPurchaseDealerExtraField}
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>
                      </div>

                      <div className="bento-panel">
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
                                  placeholder={`Field ${index + 1} name`}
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
                          className="add-field-btn compact-add-btn"
                          onClick={() =>
                            setPurchaseDateExtraFields((prev) => [...prev, createEmptyField()])
                          }
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>
                      </div>
                    </div>

                    {/* Column 2: Product Information */}
                    <div className="bento-col">
                      <div className="bento-panel bento-panel-products">
                        <div className="purchase-subsection-header">
                          <h3 className="purchase-subsection-title">Product Information</h3>
                          <button
                            type="button"
                            className="product-action-btn"
                            onClick={handleAddPurchaseProductEntry}
                          >
                            <Plus />
                            <span>Add Another Product</span>
                          </button>
                        </div>

                        <div className="bento-products-scroll">
                          {purchaseProductEntries.map((entry, entryIndex) => {
                            const earlierDuplicateIndex = purchaseProductEntries.findIndex(
                              (other, otherIdx) =>
                                otherIdx < entryIndex && isSamePurchaseProductEntry(other, entry)
                            );
                            const liveDuplicateWarning =
                              earlierDuplicateIndex !== -1
                                ? `Duplicate product: already added as Product ${earlierDuplicateIndex + 1} in this Purchase Form. Remove this duplicate or increase the quantity on Product ${earlierDuplicateIndex + 1}.`
                                : '';

                            return (
                              <div key={entry.entryId} className="purchase-product-block compact-product-block">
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
                                      <span>
                                        {entry.productId ? 'Update Product' : 'Save Product'}
                                      </span>
                                    </button>
                                    {entry.productId && (
                                      <button
                                        type="button"
                                        className="product-action-btn"
                                        onClick={() =>
                                          handleSelectPurchaseProduct(entry.entryId, '')
                                        }
                                      >
                                        <Plus />
                                        <span>New</span>
                                      </button>
                                    )}
                                    {purchaseProductEntries.length > 1 && (
                                      <button
                                        type="button"
                                        className="product-action-btn product-delete-btn"
                                        onClick={() =>
                                          handleRemovePurchaseProductEntry(entry.entryId)
                                        }
                                      >
                                        <Trash2 />
                                        <span>Remove</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {(entry.error || liveDuplicateWarning) && (
                                  <div className="auth-error">
                                    {entry.error || liveDuplicateWarning}
                                  </div>
                                )}
                                {entry.message && (
                                  <div className="save-success">{entry.message}</div>
                                )}

                                <div className="compact-grid-2">
                                  <label className="auth-field">
                                    <span>Select Existing Product</span>
                                    <select
                                      className="auth-select"
                                      value={entry.productId}
                                      onChange={(e) =>
                                        handleSelectPurchaseProduct(entry.entryId, e.target.value)
                                      }
                                    >
                                      <option value="">
                                        {products.length > 0
                                          ? 'Enter new (or select saved)'
                                          : 'No saved products yet'}
                                      </option>
                                      {products.map((product) => {
                                        const alreadyAdded = purchaseProductEntries.some(
                                          (other) =>
                                            other.entryId !== entry.entryId &&
                                            isSamePurchaseProductEntry(other, {
                                              productId: product.id,
                                              productName: product.productName,
                                              size: product.size,
                                              color: product.color,
                                            })
                                        );
                                        return (
                                          <option
                                            key={product.id}
                                            value={product.id}
                                            disabled={alreadyAdded}
                                          >
                                            {product.productName}
                                            {product.size || product.color
                                              ? ` — ${[product.size, product.color].filter(Boolean).join(' / ')}`
                                              : ''}
                                            {alreadyAdded ? ' (Already added)' : ''}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </label>

                                  <label className="auth-field">
                                    <span>Required Product</span>
                                    <select
                                      className="auth-select"
                                      value={entry.requiredProductId}
                                      onChange={(e) =>
                                        handleSelectRequiredProduct(entry.entryId, e.target.value)
                                      }
                                    >
                                      <option value="">
                                        {toBePurchasedItems.length > 0
                                          ? 'Select from To be Purchased'
                                          : 'No required products yet'}
                                      </option>
                                      {toBePurchasedItems.map((item) => {
                                        const alreadyAdded = purchaseProductEntries.some(
                                          (other) =>
                                            other.entryId !== entry.entryId &&
                                            isSamePurchaseProductEntry(other, {
                                              requiredProductId: item.id,
                                              productName: item.productName,
                                              size: item.size,
                                              color: item.color,
                                            })
                                        );
                                        return (
                                          <option
                                            key={item.id}
                                            value={item.id}
                                            disabled={alreadyAdded}
                                          >
                                            {item.productName}
                                            {item.size || item.color
                                              ? ` — ${[item.size, item.color].filter(Boolean).join(' / ')}`
                                              : ''}
                                            {item.status === 'purchased' ? ' (Purchased)' : ''}
                                            {alreadyAdded ? ' (Already added)' : ''}
                                          </option>
                                        );
                                      })}
                                    </select>
                                  </label>
                                </div>

                                <div className="compact-grid-3">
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
                                      placeholder="Product name"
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
                                        placeholder="Price"
                                        required
                                      />
                                    </div>
                                  </label>

                                  <label className="auth-field">
                                    <span>Purchase Qty *</span>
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
                                      placeholder="Qty"
                                      required
                                    />
                                  </label>
                                </div>

                                <div className="compact-grid-2">
                                  <div className="auth-field">
                                    <span>Size *</span>
                                    <div className="multi-select-box compact-multi-box">
                                      <div className="multi-chips-row">
                                        {parseMultiTokens(entry.size).length === 0 ? (
                                          <span className="multi-chips-empty">No size selected</span>
                                        ) : (
                                          parseMultiTokens(entry.size).map((token) => (
                                            <span key={token} className="multi-chip">
                                              <span>{token}</span>
                                              <button
                                                type="button"
                                                className="multi-chip-remove"
                                                onClick={() =>
                                                  handleRemoveEntryToken(
                                                    entry.entryId,
                                                    'size',
                                                    token
                                                  )
                                                }
                                                aria-label={`Remove size ${token}`}
                                              >
                                                <X />
                                              </button>
                                            </span>
                                          ))
                                        )}
                                      </div>
                                      <div className="multi-controls-row">
                                        <select
                                          className="auth-select"
                                          value=""
                                          onChange={(e) => {
                                            if (e.target.value) {
                                              handleAddEntryToken(
                                                entry.entryId,
                                                'size',
                                                e.target.value
                                              );
                                            }
                                          }}
                                          aria-label="Select size"
                                        >
                                          <option value="">
                                            {sizes.length > 0 ? 'Select size' : 'No saved sizes'}
                                          </option>
                                          {sizes.map((sizeOpt) => {
                                            const alreadyPicked = parseMultiTokens(entry.size).some(
                                              (t) => t.toLowerCase() === sizeOpt.toLowerCase()
                                            );
                                            return (
                                              <option
                                                key={sizeOpt}
                                                value={sizeOpt}
                                                disabled={alreadyPicked}
                                              >
                                                {sizeOpt}
                                                {alreadyPicked ? ' (Selected)' : ''}
                                              </option>
                                            );
                                          })}
                                          <option value="-">- (No size)</option>
                                        </select>
                                        <div className="multi-quick-add">
                                          <input
                                            type="text"
                                            className="field-input"
                                            value={quickSizeInputs[entry.entryId] ?? ''}
                                            onChange={(e) =>
                                              setQuickSizeInputs((prev) => ({
                                                ...prev,
                                                [entry.entryId]: e.target.value,
                                              }))
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleQuickAddSizeFromPurchase(entry.entryId);
                                              }
                                            }}
                                            placeholder="New size..."
                                            aria-label="Add new size"
                                          />
                                          <button
                                            type="button"
                                            className="product-action-btn"
                                            onClick={() =>
                                              handleQuickAddSizeFromPurchase(entry.entryId)
                                            }
                                          >
                                            <Plus />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  <div className="auth-field">
                                    <span>Color *</span>
                                    <div className="multi-select-box compact-multi-box">
                                      <div className="multi-chips-row">
                                        {parseMultiTokens(entry.color).length === 0 ? (
                                          <span className="multi-chips-empty">
                                            No color selected
                                          </span>
                                        ) : (
                                          parseMultiTokens(entry.color).map((token) => (
                                            <span key={token} className="multi-chip">
                                              <span>{token}</span>
                                              <button
                                                type="button"
                                                className="multi-chip-remove"
                                                onClick={() =>
                                                  handleRemoveEntryToken(
                                                    entry.entryId,
                                                    'color',
                                                    token
                                                  )
                                                }
                                                aria-label={`Remove color ${token}`}
                                              >
                                                <X />
                                              </button>
                                            </span>
                                          ))
                                        )}
                                      </div>
                                      <div className="multi-controls-row">
                                        <select
                                          className="auth-select"
                                          value=""
                                          onChange={(e) => {
                                            if (e.target.value) {
                                              handleAddEntryToken(
                                                entry.entryId,
                                                'color',
                                                e.target.value
                                              );
                                            }
                                          }}
                                          aria-label="Select color"
                                        >
                                          <option value="">
                                            {colors.length > 0
                                              ? 'Select color'
                                              : 'No saved colors'}
                                          </option>
                                          {colors.map((colorOpt) => {
                                            const alreadyPicked = parseMultiTokens(
                                              entry.color
                                            ).some(
                                              (t) => t.toLowerCase() === colorOpt.toLowerCase()
                                            );
                                            return (
                                              <option
                                                key={colorOpt}
                                                value={colorOpt}
                                                disabled={alreadyPicked}
                                              >
                                                {colorOpt}
                                                {alreadyPicked ? ' (Selected)' : ''}
                                              </option>
                                            );
                                          })}
                                          <option value="-">- (No color)</option>
                                        </select>
                                        <div className="multi-quick-add">
                                          <input
                                            type="text"
                                            className="field-input"
                                            value={quickColorInputs[entry.entryId] ?? ''}
                                            onChange={(e) =>
                                              setQuickColorInputs((prev) => ({
                                                ...prev,
                                                [entry.entryId]: e.target.value,
                                              }))
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                handleQuickAddColorFromPurchase(entry.entryId);
                                              }
                                            }}
                                            placeholder="New color..."
                                            aria-label="Add new color"
                                          />
                                          <button
                                            type="button"
                                            className="product-action-btn"
                                            onClick={() =>
                                              handleQuickAddColorFromPurchase(entry.entryId)
                                            }
                                          >
                                            <Plus />
                                          </button>
                                        </div>
                                      </div>
                                    </div>
                                  </div>
                                </div>

                                <div className="compact-total-and-add">
                                  <label className="auth-field compact-total-field">
                                    <span>Total Cost *</span>
                                    <div className="currency-input-wrap">
                                      <span className="currency-symbol" aria-hidden="true">
                                        ৳
                                      </span>
                                      <input
                                        type="text"
                                        className="readonly-input"
                                        value={computeTotalCost(
                                          entry.price,
                                          entry.purchaseQuantity
                                        )}
                                        placeholder="Auto-calculated"
                                        readOnly
                                        required
                                      />
                                    </div>
                                  </label>

                                  <button
                                    type="button"
                                    className="add-field-btn compact-add-btn"
                                    onClick={() =>
                                      handleAddPurchaseProductExtraField(entry.entryId)
                                    }
                                  >
                                    <Plus />
                                    <span>Add Field</span>
                                  </button>
                                </div>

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
                                          placeholder={`Field ${fieldIndex + 1} name`}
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
                                            handleRemovePurchaseProductExtraField(
                                              entry.entryId,
                                              field.id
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
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* Column 3: Pricing & Profit + Discount & Total */}
                    <div className="bento-col">
                      <div className="bento-panel">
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
                            <div
                              key={`pricing-${entry.entryId}`}
                              className="purchase-pricing-block"
                            >
                              {purchaseProductEntries.length > 1 && (
                                <div className="purchase-product-badge">
                                  Product {entryIndex + 1}
                                  {entry.productName.trim() ? ` — ${entry.productName.trim()}` : ''}
                                </div>
                              )}

                              <div className="auth-field">
                                <div className="field-label-row">
                                  <span>Selling Price *</span>
                                  <div
                                    className="unit-switch"
                                    role="group"
                                    aria-label="Selling Price unit"
                                  >
                                    <button
                                      type="button"
                                      className={`unit-switch-btn ${
                                        entry.sellingPriceMode === 'taka' ? 'active' : ''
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
                                      className={`unit-switch-btn ${
                                        entry.sellingPriceMode === 'percent' ? 'active' : ''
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
                                      placeholder="Selling price in ৳"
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
                                        handleUpdateSellingPricePercent(
                                          entry.entryId,
                                          e.target.value
                                        )
                                      }
                                      placeholder="e.g. 120"
                                      required
                                    />
                                    <span className="percent-symbol" aria-hidden="true">
                                      %
                                    </span>
                                  </div>
                                )}
                              </div>

                              <div className="compact-grid-2">
                                <div className="auth-field">
                                  <div className="field-label-row">
                                    <span>Profit *</span>
                                    <div className="unit-switch" role="group" aria-label="Profit unit">
                                      <button
                                        type="button"
                                        className={`unit-switch-btn ${
                                          entry.profitMode === 'taka' ? 'active' : ''
                                        }`}
                                        onClick={() =>
                                          handleToggleEntryUnitMode(
                                            entry.entryId,
                                            'profitMode',
                                            'taka'
                                          )
                                        }
                                      >
                                        ৳
                                      </button>
                                      <button
                                        type="button"
                                        className={`unit-switch-btn ${
                                          entry.profitMode === 'percent' ? 'active' : ''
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
                                        placeholder="Auto"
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
                                        placeholder="Auto"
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
                                    <span>Profit / Unit</span>
                                    <div
                                      className="unit-switch"
                                      role="group"
                                      aria-label="Profit Per Unit unit"
                                    >
                                      <button
                                        type="button"
                                        className={`unit-switch-btn ${
                                          entry.profitPerUnitMode === 'taka' ? 'active' : ''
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
                                        className={`unit-switch-btn ${
                                          entry.profitPerUnitMode === 'percent' ? 'active' : ''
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
                                        placeholder="Auto"
                                        readOnly
                                      />
                                    </div>
                                  ) : (
                                    <div className="percent-input-wrap">
                                      <input
                                        type="text"
                                        className="readonly-input"
                                        value={computed.profitPerUnitPercent}
                                        placeholder="Auto"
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
                                  placeholder={`Field ${index + 1} name`}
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
                          className="add-field-btn compact-add-btn"
                          onClick={() =>
                            setPurchasePricingExtraFields((prev) => [...prev, createEmptyField()])
                          }
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>
                      </div>

                      <div className="bento-panel">
                        <div className="purchase-subsection-header">
                          <h3 className="purchase-subsection-title">Discount &amp; Total</h3>
                        </div>

                        {purchaseDiscountError && (
                          <div className="auth-error">{purchaseDiscountError}</div>
                        )}

                        <div className="compact-grid-2">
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
                                placeholder="Auto"
                                readOnly
                              />
                            </div>
                          </label>

                          <label className="auth-field">
                            <span>Discount *</span>
                            <div className="percent-input-wrap">
                              <input
                                type="text"
                                inputMode="decimal"
                                value={purchaseDiscount}
                                onChange={(e) => handleUpdatePurchaseDiscount(e.target.value)}
                                placeholder="e.g. 0, 10"
                                required
                              />
                              <span className="percent-symbol" aria-hidden="true">
                                %
                              </span>
                            </div>
                          </label>
                        </div>

                        <div className="compact-grid-2">
                          <label className="auth-field">
                            <span>Discount / Unit</span>
                            <div className="currency-input-wrap">
                              <span className="currency-symbol" aria-hidden="true">
                                ৳
                              </span>
                              <input
                                type="text"
                                className="readonly-input"
                                value={computedDiscountPerUnit}
                                placeholder="Auto"
                                readOnly
                              />
                            </div>
                          </label>

                          <label className="auth-field">
                            <span>After Discount *</span>
                            <div className="currency-input-wrap">
                              <span className="currency-symbol" aria-hidden="true">
                                ৳
                              </span>
                              <input
                                type="text"
                                className="readonly-input"
                                value={computedPriceAfterDiscount}
                                placeholder="Auto"
                                readOnly
                                required
                              />
                            </div>
                          </label>
                        </div>

                        <button type="submit" className="auth-submit compact-submit-full">
                          Save Purchase
                        </button>
                      </div>
                    </div>
                  </div>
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
                    <div className="search-empty">No purchase invoices saved yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint excel-table-hint-row">
                        <span>Click any invoice row to view, print, download, or delete.</span>
                        <button
                          type="button"
                          className="excel-download-btn"
                          onClick={handleDownloadPurchaseInvoicesExcel}
                        >
                          <Download />
                          <span>Download Excel</span>
                        </button>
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

            {activePurchaseTab === 'size' && (
              <div className="chart-manage-container">
                <div className="horizontal-actions-row">
                  <button
                    type="button"
                    className={`manage-action-btn ${sizeAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setSizeAction((prev) => (prev === 'add' ? null : 'add'));
                      setEditingSizeIndex(null);
                      setSizeError('');
                      setSizeMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${sizeAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setSizeAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingSizeIndex(null);
                      setSizeError('');
                      setSizeMessage('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      sizeAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setSizeAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingSizeIndex(null);
                      setSizeError('');
                      setSizeMessage('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                {sizeError && <div className="auth-error">{sizeError}</div>}
                {sizeMessage && <div className="save-success">{sizeMessage}</div>}

                {sizeAction === 'add' && (
                  <form className="manage-add-form" onSubmit={handleAddSize}>
                    <input
                      type="text"
                      className="field-input"
                      value={newSizeInput}
                      onChange={(e) => {
                        setNewSizeInput(e.target.value);
                        setSizeError('');
                        setSizeMessage('');
                      }}
                      placeholder="Enter size (e.g. S, M, L, XL, 1mm, 42)"
                      required
                    />
                    <button type="submit" className="product-save-btn">
                      Add Size
                    </button>
                  </form>
                )}

                {sizes.length === 0 ? (
                  <div className="search-empty">No sizes added yet.</div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">Size Chart ({sizes.length} saved)</div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Size</th>
                            {(sizeAction === 'edit' || sizeAction === 'delete') && (
                              <th className="excel-col-action">Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {sizes.map((size, index) => (
                            <tr key={`${size}-${index}`}>
                              <td className="excel-col-num">{index + 1}</td>
                              <td>
                                {sizeAction === 'edit' && editingSizeIndex === index ? (
                                  <form
                                    className="manage-inline-edit"
                                    onSubmit={(e) => handleSaveEditSize(e, index)}
                                  >
                                    <input
                                      type="text"
                                      className="field-input"
                                      value={editingSizeValue}
                                      onChange={(e) => {
                                        setEditingSizeValue(e.target.value);
                                        setSizeError('');
                                      }}
                                      required
                                    />
                                    <button type="submit" className="product-save-btn">
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      className="product-cancel-btn"
                                      onClick={() => {
                                        setEditingSizeIndex(null);
                                        setEditingSizeValue('');
                                        setSizeError('');
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : (
                                  size
                                )}
                              </td>
                              {sizeAction === 'edit' && (
                                <td className="excel-col-action">
                                  {editingSizeIndex !== index && (
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => {
                                        setEditingSizeIndex(index);
                                        setEditingSizeValue(size);
                                        setSizeError('');
                                        setSizeMessage('');
                                      }}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                </td>
                              )}
                              {sizeAction === 'delete' && (
                                <td className="excel-col-action">
                                  <button
                                    type="button"
                                    className="product-action-btn product-delete-btn"
                                    onClick={() => handleDeleteSize(index)}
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
            )}

            {activePurchaseTab === 'color' && (
              <div className="chart-manage-container">
                <div className="horizontal-actions-row">
                  <button
                    type="button"
                    className={`manage-action-btn ${colorAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setColorAction((prev) => (prev === 'add' ? null : 'add'));
                      setEditingColorIndex(null);
                      setColorError('');
                      setColorMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${colorAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setColorAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingColorIndex(null);
                      setColorError('');
                      setColorMessage('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      colorAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setColorAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingColorIndex(null);
                      setColorError('');
                      setColorMessage('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                {colorError && <div className="auth-error">{colorError}</div>}
                {colorMessage && <div className="save-success">{colorMessage}</div>}

                {colorAction === 'add' && (
                  <form className="manage-add-form" onSubmit={handleAddColor}>
                    <input
                      type="text"
                      className="field-input"
                      value={newColorInput}
                      onChange={(e) => {
                        setNewColorInput(e.target.value);
                        setColorError('');
                        setColorMessage('');
                      }}
                      placeholder="Enter color (e.g. Red, Black, Navy Blue)"
                      required
                    />
                    <button type="submit" className="product-save-btn">
                      Add Color
                    </button>
                  </form>
                )}

                {colors.length === 0 ? (
                  <div className="search-empty">No colors added yet.</div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">Color Chart ({colors.length} saved)</div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Color</th>
                            {(colorAction === 'edit' || colorAction === 'delete') && (
                              <th className="excel-col-action">Action</th>
                            )}
                          </tr>
                        </thead>
                        <tbody>
                          {colors.map((color, index) => (
                            <tr key={`${color}-${index}`}>
                              <td className="excel-col-num">{index + 1}</td>
                              <td>
                                {colorAction === 'edit' && editingColorIndex === index ? (
                                  <form
                                    className="manage-inline-edit"
                                    onSubmit={(e) => handleSaveEditColor(e, index)}
                                  >
                                    <input
                                      type="text"
                                      className="field-input"
                                      value={editingColorValue}
                                      onChange={(e) => {
                                        setEditingColorValue(e.target.value);
                                        setColorError('');
                                      }}
                                      required
                                    />
                                    <button type="submit" className="product-save-btn">
                                      Save
                                    </button>
                                    <button
                                      type="button"
                                      className="product-cancel-btn"
                                      onClick={() => {
                                        setEditingColorIndex(null);
                                        setEditingColorValue('');
                                        setColorError('');
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  </form>
                                ) : (
                                  color
                                )}
                              </td>
                              {colorAction === 'edit' && (
                                <td className="excel-col-action">
                                  {editingColorIndex !== index && (
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => {
                                        setEditingColorIndex(index);
                                        setEditingColorValue(color);
                                        setColorError('');
                                        setColorMessage('');
                                      }}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  )}
                                </td>
                              )}
                              {colorAction === 'delete' && (
                                <td className="excel-col-action">
                                  <button
                                    type="button"
                                    className="product-action-btn product-delete-btn"
                                    onClick={() => handleDeleteColor(index)}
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

        {activePage === 'sell' && (
          <div className="settings-page">
            <div className="sell-topbar">
              <div className="settings-tabs">
                <button
                  type="button"
                  className={`settings-tab ${activeSellTab === 'sell-product' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSellTab('sell-product');
                    setSellInvoicesAction(null);
                    setClientAction(null);
                    setEditingClientId(null);
                    setSellFormError('');
                    setSellFormMessage('');
                  }}
                >
                  <ShoppingBag />
                  <span>Sell Product</span>
                </button>

                <button
                  type="button"
                  className={`settings-tab ${activeSellTab === 'sell-invoices' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSellTab('sell-invoices');
                    setSellInvoicesAction(null);
                    setClientAction(null);
                    setEditingClientId(null);
                  }}
                >
                  <Receipt />
                  <span>Sell Invoices</span>
                </button>

                <button
                  type="button"
                  className={`settings-tab ${activeSellTab === 'clients' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveSellTab('clients');
                    setSellInvoicesAction(null);
                    setClientAction(null);
                    setEditingClientId(null);
                    setClientTabError('');
                    setClientTabMessage('');
                  }}
                >
                  <Users />
                  <span>Clients</span>
                </button>
              </div>

              <form className="sell-search-row" onSubmit={handleSellSearchSubmit}>
                <input
                  type="text"
                  className="search-input"
                  value={sellProductSearchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSellProductSearchInput(val);
                    setSellProductSearchQuery(val.trim());
                  }}
                  placeholder="Search purchased products by any detail..."
                  aria-label="Search purchased products"
                />
                {sellProductSearchInput && (
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => {
                      setSellProductSearchInput('');
                      setSellProductSearchQuery('');
                    }}
                    aria-label="Clear search"
                  >
                    <X />
                  </button>
                )}
                <button type="submit" className="search-btn">
                  <Search />
                  <span>Search</span>
                </button>
              </form>
            </div>

            {normalizedSellSearch && (
              <div className="manage-list-col manage-list-col-full">
                {sellSearchedProducts.length === 0 ? (
                  <div className="search-empty">
                    No purchased products found for &ldquo;{sellProductSearchQuery}&rdquo;.
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">
                      Search results ({sellSearchedProducts.length}) — click any row to load into
                      Sell Product form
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
                            <th>Selling Price</th>
                            <th>Qty</th>
                            <th>Date</th>
                            <th>Dealer</th>
                            {productExtraColumns.map((col) => (
                              <th key={col.key}>{col.label}</th>
                            ))}
                            <th className="excel-col-action">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sellSearchedProducts.map((product, index) => (
                            <tr
                              key={product.id}
                              className="excel-row"
                              onClick={() => {
                                setActiveSellTab('sell-product');
                                handleAddProductToSellForm(product.id);
                              }}
                            >
                              <td className="excel-col-num">{index + 1}</td>
                              <td>{formatExcelCell(product.productName)}</td>
                              <td>{formatExcelCell(product.size)}</td>
                              <td>{formatExcelCell(product.color)}</td>
                              <td>{formatTakaCell(product.price)}</td>
                              <td>{formatTakaCell(product.sellingPrice)}</td>
                              <td>{formatExcelCell(product.purchaseQuantity)}</td>
                              <td>{formatExcelCell(product.date)}</td>
                              <td>{formatExcelCell(product.dealerName)}</td>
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
                              <td className="excel-col-action">
                                <button
                                  type="button"
                                  className="product-action-btn"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setActiveSellTab('sell-product');
                                    handleAddProductToSellForm(product.id);
                                  }}
                                >
                                  <ShoppingBag />
                                  <span>Select</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeSellTab === 'sell-product' && (
              <section className="account-card compact-form-shell">
                <form className="compact-form" onSubmit={handleSubmitSellForm}>
                  <div className="compact-form-header">
                    <h2 className="account-title compact-form-title">Sell Product</h2>
                    <div className="compact-form-header-actions">
                      <button type="submit" className="product-save-btn compact-submit-btn">
                        {editingSellGroup ? 'Save Changes' : 'Save Sell'}
                      </button>
                    </div>
                  </div>

                  {sellFormError && (
                    <div className="auth-error sell-form-error-box">{sellFormError}</div>
                  )}
                  {sellFormMessage && <div className="save-success">{sellFormMessage}</div>}

                  {editingSellGroup && (
                    <div className="sell-edit-banner">
                      <Pencil />
                      <span>
                        Editing invoice <strong>{editingSellGroup.invoiceNumber}</strong> — change
                        anything below, then click Save Changes.
                      </span>
                      <button
                        type="button"
                        className="product-cancel-btn"
                        onClick={handleCancelEditSellInvoice}
                      >
                        Cancel Edit
                      </button>
                    </div>
                  )}

                  <div className="sell-bento-grid">
                    {/* Left Column: Client Information */}
                    <div className="bento-col">
                      <div className="bento-panel">
                        <div className="purchase-subsection-header">
                          <h3 className="purchase-subsection-title">Client Information</h3>
                          {sellClientId && (
                            <div className="purchase-subsection-actions">
                              <button
                                type="button"
                                className="product-action-btn"
                                onClick={() => {
                                  handleSelectSellClient('');
                                  setSellClientSearch('');
                                }}
                              >
                                <Plus />
                                <span>New</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {sellClientError && <div className="auth-error">{sellClientError}</div>}

                        <div className="auth-field">
                          <span>Select Existing Client (optional)</span>
                          <div className="combobox-with-action">
                            <div className="combobox-wrap">
                              <Search className="combobox-icon" aria-hidden="true" />
                              <input
                                type="text"
                                className="combobox-input"
                                value={sellClientSearch}
                                onFocus={() => setSellClientDropdownOpen(true)}
                                onBlur={() => setSellClientDropdownOpen(false)}
                                onChange={(e) => {
                                  setSellClientSearch(e.target.value);
                                  setSellClientDropdownOpen(true);
                                  if (sellClientId) {
                                    handleSelectSellClient('');
                                  }
                                }}
                                onKeyDown={(e) => {
                                  if (
                                    e.key === 'Enter' &&
                                    sellClientDropdownOpen &&
                                    filteredClientsForSell.length > 0
                                  ) {
                                    e.preventDefault();
                                    const match = filteredClientsForSell[0];
                                    handleSelectSellClient(match.id);
                                    setSellClientSearch(
                                      match.clientName && match.clientName !== '-'
                                        ? `${match.phoneNumber} — ${match.clientName}`
                                        : match.phoneNumber
                                    );
                                    setSellClientDropdownOpen(false);
                                  }
                                }}
                                placeholder={
                                  clients.length > 0
                                    ? 'Search existing client by phone, name, or email...'
                                    : 'No saved clients yet — click + to add'
                                }
                                aria-label="Search existing client"
                                autoComplete="off"
                              />
                              {(sellClientSearch || sellClientId) && (
                                <button
                                  type="button"
                                  className="combobox-clear-btn"
                                  onMouseDown={(e) => e.preventDefault()}
                                  onClick={() => {
                                    handleSelectSellClient('');
                                    setSellClientSearch('');
                                    setSellClientDropdownOpen(false);
                                  }}
                                  aria-label="Clear selected client"
                                >
                                  <X />
                                </button>
                              )}
                              {sellClientDropdownOpen && clients.length > 0 && (
                                <div className="combobox-menu" role="listbox">
                                  {filteredClientsForSell.length === 0 ? (
                                    <div className="combobox-empty">
                                      No matching clients found — click + to add
                                    </div>
                                  ) : (
                                    filteredClientsForSell.map((client) => (
                                      <button
                                        key={client.id}
                                        type="button"
                                        className={`combobox-option ${
                                          sellClientId === client.id ? 'active' : ''
                                        }`}
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                          handleSelectSellClient(client.id);
                                          setSellClientSearch(
                                            client.clientName && client.clientName !== '-'
                                              ? `${client.phoneNumber} — ${client.clientName}`
                                              : client.phoneNumber
                                          );
                                          setSellClientDropdownOpen(false);
                                        }}
                                      >
                                        <strong>
                                          {client.clientName && client.clientName !== '-'
                                            ? client.clientName
                                            : client.phoneNumber}
                                        </strong>
                                        <span>
                                          {client.phoneNumber}
                                          {client.email && client.email !== '-'
                                            ? ` • ${client.email}`
                                            : ''}
                                        </span>
                                      </button>
                                    ))
                                  )}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              className="combobox-plus-btn"
                              onClick={handleOpenQuickAddClient}
                              title="Add new client to Clients list"
                              aria-label="Add new client"
                            >
                              <Plus />
                            </button>
                          </div>
                        </div>

                        <label className="auth-field">
                          <span>Client Name</span>
                          <input
                            type="text"
                            value={sellClientName}
                            onChange={(e) => {
                              setSellClientName(e.target.value);
                              setSellClientError('');
                              setSellFormError('');
                              setSellFormMessage('');
                            }}
                            onBlur={() => {
                              if (!sellClientName.trim()) setSellClientName('-');
                            }}
                            placeholder='Client name (or "-")'
                          />
                        </label>

                        <div className="compact-grid-2">
                          <label className="auth-field">
                            <span>Phone Number</span>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={sellClientPhone}
                              onChange={(e) => {
                                setSellClientPhone(sanitizeNumericOrHyphen(e.target.value));
                                setSellClientError('');
                                setSellFormError('');
                                setSellFormMessage('');
                              }}
                              placeholder='Numbers or "-"'
                            />
                          </label>

                          <label className="auth-field">
                            <span>Email</span>
                            <input
                              type="text"
                              value={sellClientEmail}
                              onChange={(e) => {
                                setSellClientEmail(e.target.value);
                                setSellClientError('');
                                setSellFormError('');
                                setSellFormMessage('');
                              }}
                              placeholder='Email (or "-")'
                            />
                          </label>
                        </div>

                        {sellClientExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {sellClientExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleSellClientExtraFieldChange(
                                      field.id,
                                      'name',
                                      e.target.value
                                    )
                                  }
                                  placeholder={`Field ${index + 1} name`}
                                  aria-label={`Client extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleSellClientExtraFieldChange(
                                      field.id,
                                      'value',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Value"
                                  aria-label={`Client extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() => handleRemoveSellClientExtraField(field.id)}
                                  aria-label="Remove client extra field"
                                >
                                  <Trash2 />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          className="add-field-btn compact-add-btn"
                          onClick={handleAddSellClientExtraField}
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>
                      </div>
                    </div>

                    {/* Right Column: Products & Checkout */}
                    <div className="bento-col">
                      <div className="bento-panel bento-panel-products">
                        <div className="purchase-subsection-header">
                          <h3 className="purchase-subsection-title">
                            Products ({sellEntries.length})
                          </h3>
                          <button
                            type="button"
                            className="product-action-btn"
                            onClick={handleAddSellEntry}
                          >
                            <Plus />
                            <span>Add Another Product</span>
                          </button>
                        </div>

                        <div className="sell-entries-list">
                          {sellEntries.map((entry, entryIndex) => {
                            const problems = sellEntryProblems[entryIndex];
                            const amounts = sellEntryAmounts[entryIndex];
                            const showProblems =
                              problems.length > 0 && (entry.productId !== '' || sellSubmitAttempted);
                            const variantOptions = getSellVariantOptions(entry.productName);
                            const matched = entry.productId ? findMatchingSellRecord(entry) : null;
                            const effUnitPurchase = matched
                              ? getEffectiveUnitPrice(matched.price, matched.discountPercent || '0')
                              : null;
                            const stock = entry.productName
                              ? getSellableStock(entry.productName)
                              : null;
                            const dropdownOpen = openSellEntryDropdownId === entry.entryId;
                            const entryProducts = getFilteredProductsForEntry(
                              entry.productId ? '' : entry.search
                            );
                            return (
                              <div
                                key={entry.entryId}
                                className={`purchase-product-block compact-product-block sell-entry-block ${
                                  showProblems ? 'sell-entry-invalid' : entry.productId ? 'sell-entry-ok' : ''
                                }`}
                              >
                                <div className="purchase-subsection-header">
                                  <span className="purchase-product-badge">
                                    Product {entryIndex + 1}
                                  </span>
                                  <div className="purchase-subsection-actions">
                                    {entry.productId && problems.length === 0 && (
                                      <span className="sell-entry-ready">
                                        <Check />
                                        Ready
                                      </span>
                                    )}
                                    {sellEntries.length > 1 && (
                                      <button
                                        type="button"
                                        className="product-action-btn product-delete-btn"
                                        onClick={() => handleRemoveSellEntry(entry.entryId)}
                                      >
                                        <Trash2 />
                                        <span>Remove</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {showProblems && (
                                  <div className="auth-error sell-entry-problems">
                                    <strong>This product can&apos;t be sold:</strong>
                                    <ul>
                                      {problems.map((p) => (
                                        <li key={p}>{p}</li>
                                      ))}
                                    </ul>
                                  </div>
                                )}

                                <div className="auth-field">
                                  <span>Select Product from Database *</span>
                                  <div className="combobox-wrap">
                                    <Search className="combobox-icon" aria-hidden="true" />
                                    <input
                                      type="text"
                                      className="combobox-input"
                                      value={entry.search}
                                      onFocus={() => setOpenSellEntryDropdownId(entry.entryId)}
                                      onClick={() => setOpenSellEntryDropdownId(entry.entryId)}
                                      onBlur={() => setOpenSellEntryDropdownId(null)}
                                      onChange={(e) => {
                                        const val = e.target.value;
                                        setOpenSellEntryDropdownId(entry.entryId);
                                        if (entry.productId) {
                                          updateSellEntry(entry.entryId, {
                                            ...createEmptySellEntry(),
                                            entryId: entry.entryId,
                                            search: val,
                                          });
                                        } else {
                                          updateSellEntry(entry.entryId, { search: val });
                                        }
                                      }}
                                      onKeyDown={(e) => {
                                        if (
                                          e.key === 'Enter' &&
                                          dropdownOpen &&
                                          entryProducts.length > 0
                                        ) {
                                          e.preventDefault();
                                          handleSelectSellEntryProduct(
                                            entry.entryId,
                                            entryProducts[0].id
                                          );
                                          setOpenSellEntryDropdownId(null);
                                        }
                                      }}
                                      placeholder={
                                        products.length > 0
                                          ? 'Click to choose a product (or type to search)...'
                                          : 'No purchased products in database yet'
                                      }
                                      aria-label={`Select product ${entryIndex + 1}`}
                                      autoComplete="off"
                                    />
                                    {(entry.search || entry.productId) && (
                                      <button
                                        type="button"
                                        className="combobox-clear-btn"
                                        onMouseDown={(e) => e.preventDefault()}
                                        onClick={() => {
                                          handleSelectSellEntryProduct(entry.entryId, '');
                                          setOpenSellEntryDropdownId(null);
                                        }}
                                        aria-label="Clear selected product"
                                      >
                                        <X />
                                      </button>
                                    )}
                                    {dropdownOpen && products.length > 0 && (
                                      <div className="combobox-menu" role="listbox">
                                        {entryProducts.length === 0 ? (
                                          <div className="combobox-empty">
                                            No matching products in database
                                          </div>
                                        ) : (
                                          entryProducts.map((product) => {
                                            const avail = getAvailableStockForProduct(
                                              product.productName
                                            );
                                            return (
                                              <button
                                                key={product.id}
                                                type="button"
                                                className={`combobox-option ${
                                                  entry.productId === product.id ? 'active' : ''
                                                }`}
                                                onMouseDown={(e) => e.preventDefault()}
                                                onClick={() => {
                                                  handleSelectSellEntryProduct(
                                                    entry.entryId,
                                                    product.id
                                                  );
                                                  setOpenSellEntryDropdownId(null);
                                                }}
                                              >
                                                <strong>{product.productName}</strong>
                                                <span>
                                                  {[product.size, product.color]
                                                    .filter((v) => v && v !== '-')
                                                    .join(' / ')}
                                                  {product.sellingPrice &&
                                                  product.sellingPrice !== '-'
                                                    ? ` • ৳ ${product.sellingPrice}`
                                                    : ''}
                                                  {` • Stock: ${avail}`}
                                                </span>
                                              </button>
                                            );
                                          })
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {entry.productId && (
                                  <>
                                    <div className="sell-entry-info">
                                      <span>
                                        Stock: <strong>{stock ?? '-'}</strong>
                                      </span>
                                      {effUnitPurchase !== null && (
                                        <span>
                                          Purchase price:{' '}
                                          <strong>
                                            {formatTakaCell(roundTwo(effUnitPurchase))}/unit
                                          </strong>
                                        </span>
                                      )}
                                    </div>

                                    <div className="compact-grid-3">
                                      <label className="auth-field">
                                        <span>Product Name</span>
                                        <input
                                          type="text"
                                          className="readonly-input"
                                          value={entry.productName}
                                          readOnly
                                        />
                                      </label>

                                      <label className="auth-field">
                                        <span>Size</span>
                                        <input
                                          type="text"
                                          list={`sell-sizes-${entry.entryId}`}
                                          value={entry.size}
                                          onChange={(e) =>
                                            updateSellEntry(entry.entryId, { size: e.target.value })
                                          }
                                          placeholder={variantOptions.sizes.length ? 'Size' : '-'}
                                        />
                                        <datalist id={`sell-sizes-${entry.entryId}`}>
                                          {(variantOptions.sizes.length
                                            ? variantOptions.sizes
                                            : ['-']
                                          ).map((s) => (
                                            <option key={s} value={s} />
                                          ))}
                                        </datalist>
                                      </label>

                                      <label className="auth-field">
                                        <span>Color</span>
                                        <input
                                          type="text"
                                          list={`sell-colors-${entry.entryId}`}
                                          value={entry.color}
                                          onChange={(e) =>
                                            updateSellEntry(entry.entryId, {
                                              color: e.target.value,
                                            })
                                          }
                                          placeholder={variantOptions.colors.length ? 'Color' : '-'}
                                        />
                                        <datalist id={`sell-colors-${entry.entryId}`}>
                                          {(variantOptions.colors.length
                                            ? variantOptions.colors
                                            : ['-']
                                          ).map((c) => (
                                            <option key={c} value={c} />
                                          ))}
                                        </datalist>
                                      </label>
                                    </div>

                                    <div className="compact-grid-3">
                                      <label className="auth-field">
                                        <span>Selling Price (per unit)</span>
                                        <div className="currency-input-wrap">
                                          <span className="currency-symbol" aria-hidden="true">
                                            ৳
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            value={entry.sellingPrice}
                                            onChange={(e) =>
                                              updateSellEntry(entry.entryId, {
                                                sellingPrice: sanitizeDecimalOrHyphen(
                                                  e.target.value
                                                ),
                                              })
                                            }
                                            placeholder="Price"
                                          />
                                        </div>
                                      </label>

                                      <label className="auth-field">
                                        <span>Quantity</span>
                                        <input
                                          type="text"
                                          inputMode="numeric"
                                          value={entry.quantity}
                                          onChange={(e) =>
                                            updateSellEntry(entry.entryId, {
                                              quantity: sanitizeNumericOrHyphen(e.target.value),
                                            })
                                          }
                                          placeholder="1"
                                        />
                                      </label>

                                      <div className="auth-field">
                                        <div className="field-label-row">
                                          <span>Discount</span>
                                          <div
                                            className="unit-toggle"
                                            role="group"
                                            aria-label="Discount unit"
                                          >
                                            <button
                                              type="button"
                                              className={`unit-toggle-btn ${
                                                entry.discountMode === 'taka' ? 'active' : ''
                                              }`}
                                              onClick={() =>
                                                updateSellEntry(entry.entryId, {
                                                  discountMode: 'taka',
                                                })
                                              }
                                            >
                                              ৳
                                            </button>
                                            <button
                                              type="button"
                                              className={`unit-toggle-btn ${
                                                entry.discountMode === 'percent' ? 'active' : ''
                                              }`}
                                              onClick={() =>
                                                updateSellEntry(entry.entryId, {
                                                  discountMode: 'percent',
                                                })
                                              }
                                            >
                                              %
                                            </button>
                                          </div>
                                        </div>
                                        <div className="currency-input-wrap">
                                          <span className="currency-symbol" aria-hidden="true">
                                            {entry.discountMode === 'taka' ? '৳' : '%'}
                                          </span>
                                          <input
                                            type="text"
                                            inputMode="decimal"
                                            value={entry.discount}
                                            onChange={(e) =>
                                              updateSellEntry(entry.entryId, {
                                                discount:
                                                  entry.discountMode === 'percent'
                                                    ? sanitizePercentage(e.target.value)
                                                    : sanitizeDecimalOrHyphen(e.target.value),
                                              })
                                            }
                                            placeholder="0"
                                          />
                                        </div>
                                      </div>
                                    </div>

                                    <div className="sell-entry-totals">
                                      <span>
                                        Total: <strong>{formatTakaCell(amounts.total || '-')}</strong>
                                      </span>
                                      <span>
                                        After discount:{' '}
                                        <strong className="analytics-sold-cell">
                                          {formatTakaCell(amounts.final || '-')}
                                        </strong>
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        <div className="sell-due-box">
                          <div className="purchase-subsection-header">
                            <h4 className="sell-due-title">Checkout</h4>
                          </div>
                          <div className="compact-grid-3">
                            <label className="auth-field">
                              <span>Date</span>
                              <input
                                type="date"
                                value={sellDate}
                                onChange={(e) => {
                                  setSellDate(e.target.value);
                                  setSellFormError('');
                                  setSellFormMessage('');
                                }}
                              />
                            </label>

                            <label className="auth-field">
                              <span>Paid Now (optional)</span>
                              <div className="currency-input-wrap">
                                <span className="currency-symbol" aria-hidden="true">
                                  ৳
                                </span>
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  value={sellPaidNow}
                                  onChange={(e) => {
                                    setSellPaidNow(sanitizeDecimalOrHyphen(e.target.value));
                                    setSellFormError('');
                                    setSellFormMessage('');
                                  }}
                                  placeholder="Full if blank"
                                />
                              </div>
                            </label>

                            <label className="auth-field">
                              <span>Due Amount</span>
                              <div className="currency-input-wrap">
                                <span className="currency-symbol" aria-hidden="true">
                                  ৳
                                </span>
                                <input
                                  type="text"
                                  className={`readonly-input ${
                                    Number.isFinite(sellOrderDue) && sellOrderDue > 0
                                      ? 'due-alert-input'
                                      : 'paid-ok-input'
                                  }`}
                                  value={Number.isFinite(sellOrderDue) ? roundTwo(sellOrderDue) : ''}
                                  readOnly
                                />
                              </div>
                            </label>
                          </div>

                          <div className="sell-order-summary">
                            <div>
                              <span>Subtotal</span>
                              <strong>{formatTakaCell(roundTwo(sellOrderSubtotal))}</strong>
                            </div>
                            <div>
                              <span>Discount</span>
                              <strong>{formatTakaCell(roundTwo(sellOrderDiscount))}</strong>
                            </div>
                            <div className="sell-order-grand">
                              <span>Grand Total</span>
                              <strong>{formatTakaCell(roundTwo(sellOrderGrandTotal))}</strong>
                            </div>
                          </div>
                        </div>

                        {sellProductExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {sellProductExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleSellProductExtraFieldChange(
                                      field.id,
                                      'name',
                                      e.target.value
                                    )
                                  }
                                  placeholder={`Field ${index + 1} name`}
                                  aria-label={`Product extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleSellProductExtraFieldChange(
                                      field.id,
                                      'value',
                                      e.target.value
                                    )
                                  }
                                  placeholder="Value"
                                  aria-label={`Product extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() => handleRemoveSellProductExtraField(field.id)}
                                  aria-label="Remove product extra field"
                                >
                                  <Trash2 />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="compact-sell-footer">
                          <button
                            type="button"
                            className="add-field-btn compact-add-btn"
                            onClick={handleAddSellProductExtraField}
                          >
                            <Plus />
                            <span>Add Field</span>
                          </button>

                          <button type="submit" className="auth-submit compact-submit-full">
                            {editingSellGroup ? 'Save Changes' : 'Save Sell'}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </form>
              </section>
            )}

            {activeSellTab === 'sell-invoices' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      sellInvoicesAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() =>
                      setSellInvoicesAction((prev) => (prev === 'delete' ? null : 'delete'))
                    }
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {sellInvoiceGroups.length === 0 ? (
                    <div className="search-empty">No sell invoices saved yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint excel-table-hint-row">
                        <span>
                          Click any sell invoice row to view, edit, print, download, or delete.
                        </span>
                        <button
                          type="button"
                          className="excel-download-btn"
                          onClick={handleDownloadSellInvoicesExcel}
                        >
                          <Download />
                          <span>Download Excel</span>
                        </button>
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Invoice No</th>
                              <th>Date</th>
                              <th>Client Name</th>
                              <th>Phone</th>
                              <th>Products</th>
                              <th>Qty</th>
                              <th>Total Price</th>
                              <th>Discount</th>
                              <th>Grand Total</th>
                              <th>Due</th>
                              {sellInvoicesAction === 'delete' && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {sellInvoiceGroups.map((group, index) => (
                              <tr
                                key={group.key}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => setActiveSellInvoicePopup(group.key)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    setActiveSellInvoicePopup(group.key);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td>{group.invoiceNumber}</td>
                                <td>{formatExcelCell(group.date)}</td>
                                <td>{formatExcelCell(group.clientName)}</td>
                                <td>{formatExcelCell(group.clientPhone)}</td>
                                <td>
                                  {group.lines.map((l) => l.productName).join(', ')}
                                  {group.lines.length > 1 && (
                                    <span className="sell-invoice-count">
                                      {' '}
                                      ({group.lines.length} products)
                                    </span>
                                  )}
                                </td>
                                <td>{group.totalQty}</td>
                                <td>{formatTakaCell(roundTwo(group.total))}</td>
                                <td>{formatTakaCell(roundTwo(group.discount))}</td>
                                <td>
                                  <strong>{formatTakaCell(roundTwo(group.final))}</strong>
                                </td>
                                <td className={group.due > 0 ? 'analytics-net-negative' : ''}>
                                  {group.due > 0 ? formatTakaCell(roundTwo(group.due)) : '-'}
                                </td>
                                {sellInvoicesAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteSale(group.key)}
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

            {activeSellTab === 'clients' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${clientAction === 'add' ? 'active' : ''}`}
                    onClick={() => {
                      setClientAction((prev) => (prev === 'add' ? null : 'add'));
                      setEditingClientId(null);
                      setClientTabError('');
                      setClientTabMessage('');
                    }}
                  >
                    <Plus />
                    <span>Add</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn ${clientAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setClientAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingClientId(null);
                      setClientTabError('');
                      setClientTabMessage('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      clientAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setClientAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingClientId(null);
                      setClientTabError('');
                      setClientTabMessage('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {clientAction === 'add' && (
                    <section className="account-card product-form-card">
                      <h2 className="account-title">Add Client</h2>

                      <form className="auth-form" onSubmit={handleAddClient}>
                        {clientTabError && <div className="auth-error">{clientTabError}</div>}
                        {clientTabMessage && <div className="save-success">{clientTabMessage}</div>}

                        <label className="auth-field">
                          <span>Client Name *</span>
                          <input
                            type="text"
                            value={newClientName}
                            onChange={(e) => {
                              setNewClientName(e.target.value);
                              setClientTabError('');
                              setClientTabMessage('');
                            }}
                            placeholder='Enter client name (or "-" if none)'
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Phone Number *</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            value={newClientPhone}
                            onChange={(e) => {
                              setNewClientPhone(sanitizeNumericOrHyphen(e.target.value));
                              setClientTabError('');
                              setClientTabMessage('');
                            }}
                            placeholder='Enter phone number (numbers only, or "-" if none)'
                            required
                          />
                        </label>

                        <label className="auth-field">
                          <span>Email *</span>
                          <input
                            type="text"
                            value={newClientEmail}
                            onChange={(e) => {
                              setNewClientEmail(e.target.value);
                              setClientTabError('');
                              setClientTabMessage('');
                            }}
                            placeholder='Enter email (or "-" if none)'
                            required
                          />
                        </label>

                        {newClientExtraFields.length > 0 && (
                          <div className="dynamic-fields">
                            {newClientExtraFields.map((field, index) => (
                              <div key={field.id} className="dynamic-field-row">
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.name}
                                  onChange={(e) =>
                                    handleClientExtraFieldChange(field.id, 'name', e.target.value)
                                  }
                                  placeholder={`Extra field ${index + 1} name`}
                                  aria-label={`Extra field ${index + 1} name`}
                                />
                                <input
                                  type="text"
                                  className="field-input"
                                  value={field.value}
                                  onChange={(e) =>
                                    handleClientExtraFieldChange(field.id, 'value', e.target.value)
                                  }
                                  placeholder="Value"
                                  aria-label={`Extra field ${index + 1} value`}
                                />
                                <button
                                  type="button"
                                  className="remove-field-btn"
                                  onClick={() => handleRemoveClientExtraField(field.id)}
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
                          onClick={handleAddClientExtraField}
                        >
                          <Plus />
                          <span>Add Field</span>
                        </button>

                        <button type="submit" className="auth-submit">
                          Add Client
                        </button>
                      </form>
                    </section>
                  )}

                  {clients.length === 0 ? (
                    <div className="search-empty">No clients saved yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint">
                        Click any client row to add, edit, or delete values.
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Client Name</th>
                              <th>Phone Number</th>
                              <th>Email</th>
                              <th>Due Amount</th>
                              <th>Payment Status</th>
                              {clientExtraColumns.map((col) => (
                                <th key={col.key}>{col.label}</th>
                              ))}
                              {hasUnnamedClientExtra && <th>Extra</th>}
                              {(clientAction === 'edit' || clientAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {clients.map((client, index) => {
                              const dueSummary = getClientDueSummary(client);
                              const rowStatusClass = dueSummary.hasDue
                                ? 'excel-row-due'
                                : dueSummary.hasPaidAll
                                  ? 'excel-row-purchased'
                                  : '';
                              return (
                                <tr
                                  key={client.id}
                                  className={`excel-row ${rowStatusClass}`}
                                  tabIndex={0}
                                  onClick={() => {
                                    setClientDuePayError('');
                                    setClientDuePayInputs({});
                                    handleStartEditClient(client);
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      setClientDuePayError('');
                                      setClientDuePayInputs({});
                                      handleStartEditClient(client);
                                    }
                                  }}
                                >
                                  <td className="excel-col-num">{index + 1}</td>
                                  <td
                                    className={
                                      formatExcelCell(client.clientName) === '-'
                                        ? 'excel-cell-empty'
                                        : ''
                                    }
                                  >
                                    {formatExcelCell(client.clientName)}
                                  </td>
                                  <td
                                    className={
                                      formatExcelCell(client.phoneNumber) === '-'
                                        ? 'excel-cell-empty'
                                        : ''
                                    }
                                  >
                                    {formatExcelCell(client.phoneNumber)}
                                  </td>
                                  <td
                                    className={
                                      formatExcelCell(client.email) === '-' ? 'excel-cell-empty' : ''
                                    }
                                  >
                                    {formatExcelCell(client.email)}
                                  </td>
                                  <td
                                    className={
                                      dueSummary.hasDue
                                        ? 'due-cell-danger'
                                        : dueSummary.hasPaidAll
                                          ? 'due-cell-paid'
                                          : 'excel-cell-empty'
                                    }
                                  >
                                    {dueSummary.sales.length === 0
                                      ? '-'
                                      : formatTakaCell(roundTwo(dueSummary.totalDue))}
                                  </td>
                                  <td>
                                    {dueSummary.hasDue ? (
                                      <span className="client-due-pill client-due-pill-red">
                                        Due
                                      </span>
                                    ) : dueSummary.hasPaidAll ? (
                                      <span className="client-due-pill client-due-pill-green">
                                        Paid
                                      </span>
                                    ) : (
                                      <span className="excel-cell-empty">-</span>
                                    )}
                                  </td>
                                  {clientExtraColumns.map((col) => {
                                    const displayVal = formatExcelCell(
                                      getClientExtraCellValue(client, col.key)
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
                                  {hasUnnamedClientExtra && (() => {
                                    const displayVal = formatExcelCell(
                                      getClientUnnamedExtraValue(client)
                                    );
                                    return (
                                      <td className={displayVal === '-' ? 'excel-cell-empty' : ''}>
                                        {displayVal}
                                      </td>
                                    );
                                  })()}
                                  {clientAction === 'edit' && (
                                    <td
                                      className="excel-col-action"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        className="product-action-btn"
                                        onClick={() => {
                                          setClientDuePayError('');
                                          setClientDuePayInputs({});
                                          handleStartEditClient(client);
                                        }}
                                      >
                                        <Pencil />
                                        <span>Edit</span>
                                      </button>
                                    </td>
                                  )}
                                  {clientAction === 'delete' && (
                                    <td
                                      className="excel-col-action"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        className="product-action-btn product-delete-btn"
                                        onClick={() => handleDeleteClient(client.id)}
                                      >
                                        <Trash2 />
                                        <span>Delete</span>
                                      </button>
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopupClient && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="client-modal-title"
                onClick={handleCancelEditClient}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupClientIndex + 1}</span>
                      <h2 id="client-modal-title" className="modal-title">
                        Client Details
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditClient}
                      aria-label="Close popup"
                    >
                      <X />
                    </button>
                  </div>

                  {(() => {
                    const summary = getClientDueSummary(activePopupClient);
                    return (
                      <div className="client-due-section">
                        <div
                          className={`client-due-banner ${
                            summary.hasDue
                              ? 'client-due-banner-red'
                              : summary.hasPaidAll
                                ? 'client-due-banner-green'
                                : ''
                          }`}
                        >
                          <span>
                            {summary.hasDue
                              ? 'Total Remaining Due'
                              : summary.hasPaidAll
                                ? 'All Payments Completed'
                                : 'No Sales Recorded Yet'}
                          </span>
                          <strong>
                            {summary.sales.length === 0
                              ? '৳ 0'
                              : formatTakaCell(roundTwo(summary.totalDue))}
                          </strong>
                        </div>

                        {clientDuePayError && (
                          <div className="auth-error">{clientDuePayError}</div>
                        )}

                        {summary.sales.length > 0 && (
                          <div className="client-due-sales-list">
                            {summary.sales.map((sale) => {
                              const saleDueNum = Number((sale.dueAmount ?? '0').trim());
                              const hasSaleDue = Number.isFinite(saleDueNum) && saleDueNum > 0;
                              const saleFinal = sale.priceAfterDiscount || sale.totalPrice;
                              const salePaid = sale.paidAmount ?? saleFinal;
                              return (
                                <div
                                  key={sale.id}
                                  className={`client-due-sale-card ${
                                    hasSaleDue ? 'has-due' : 'is-paid'
                                  }`}
                                >
                                  <div className="client-due-sale-top">
                                    <div>
                                      <strong>{sale.productName}</strong>
                                      <div className="client-due-sale-meta">
                                        {sale.invoiceNumber} • {formatExcelCell(sale.date)} • Qty:{' '}
                                        {sale.quantity}
                                      </div>
                                    </div>
                                    <span
                                      className={`client-due-pill ${
                                        hasSaleDue
                                          ? 'client-due-pill-red'
                                          : 'client-due-pill-green'
                                      }`}
                                    >
                                      {hasSaleDue
                                        ? `Due: ${formatTakaCell(roundTwo(saleDueNum))}`
                                        : 'Paid'}
                                    </span>
                                  </div>

                                  <div className="client-due-sale-amounts">
                                    <span>Total: {formatTakaCell(saleFinal)}</span>
                                    <span>Paid: {formatTakaCell(salePaid)}</span>
                                    <span>
                                      Due: {formatTakaCell(hasSaleDue ? roundTwo(saleDueNum) : '0')}
                                    </span>
                                  </div>

                                  {hasSaleDue && (
                                    <div className="client-due-deduct-row">
                                      <div className="currency-input-wrap client-due-deduct-input">
                                        <span className="currency-symbol" aria-hidden="true">
                                          ৳
                                        </span>
                                        <input
                                          type="text"
                                          inputMode="decimal"
                                          value={clientDuePayInputs[sale.id] ?? ''}
                                          onChange={(e) => {
                                            setClientDuePayInputs((prev) => ({
                                              ...prev,
                                              [sale.id]: sanitizeDecimalOrHyphen(e.target.value),
                                            }));
                                            setClientDuePayError('');
                                          }}
                                          placeholder={`Pay up to ${roundTwo(saleDueNum)}`}
                                          aria-label={`Payment amount for ${sale.productName}`}
                                        />
                                      </div>
                                      <button
                                        type="button"
                                        className="product-save-btn"
                                        onClick={() => handleDeductClientDue(sale)}
                                      >
                                        Deduct Payment
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedClient(e, activePopupClient.id)}
                  >
                    {editClientError && <div className="auth-error">{editClientError}</div>}

                    <label className="auth-field">
                      <span>Client Name *</span>
                      <input
                        type="text"
                        value={editClientName}
                        onChange={(e) => {
                          setEditClientName(e.target.value);
                          setEditClientError('');
                        }}
                        placeholder='Enter client name (or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Phone Number *</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editClientPhone}
                        onChange={(e) => {
                          setEditClientPhone(sanitizeNumericOrHyphen(e.target.value));
                          setEditClientError('');
                        }}
                        placeholder='Enter phone number (numbers only, or "-" if none)'
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>Email *</span>
                      <input
                        type="text"
                        value={editClientEmail}
                        onChange={(e) => {
                          setEditClientEmail(e.target.value);
                          setEditClientError('');
                        }}
                        placeholder='Enter email (or "-" if none)'
                        required
                      />
                    </label>

                    {editClientExtraFields.length > 0 && (
                      <div className="dynamic-fields">
                        {editClientExtraFields.map((field, fieldIndex) => (
                          <div key={field.id} className="dynamic-field-row">
                            <input
                              type="text"
                              className="field-input"
                              value={field.name}
                              onChange={(e) =>
                                handleEditClientExtraFieldChange(field.id, 'name', e.target.value)
                              }
                              placeholder={`Extra field ${fieldIndex + 1} name`}
                              aria-label={`Extra field ${fieldIndex + 1} name`}
                            />
                            <input
                              type="text"
                              className="field-input"
                              value={field.value}
                              onChange={(e) =>
                                handleEditClientExtraFieldChange(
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
                              onClick={() => handleRemoveEditClientExtraField(field.id)}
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
                      onClick={handleAddEditClientExtraField}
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
                          onClick={handleCancelEditClient}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteClient(activePopupClient.id)}
                      >
                        <Trash2 />
                        <span>Delete Client</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'stock' && (
          <div className="settings-page">
            <div className="sell-topbar">
              <div className="settings-tabs">
                <button
                  type="button"
                  className={`settings-tab ${activeStockTab === 'in-stock' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveStockTab('in-stock');
                    setActiveStockPopup(null);
                  }}
                >
                  <Package />
                  <span>In Stock</span>
                </button>

                <button
                  type="button"
                  className={`settings-tab ${activeStockTab === 'stock-out' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveStockTab('stock-out');
                    setActiveStockPopup(null);
                  }}
                >
                  <ShoppingBag />
                  <span>Stock Out</span>
                </button>

                <button
                  type="button"
                  className={`settings-tab ${activeStockTab === 'current-stock' ? 'active' : ''}`}
                  onClick={() => {
                    setActiveStockTab('current-stock');
                    setActiveStockPopup(null);
                  }}
                >
                  <Layers />
                  <span>Current Stock</span>
                </button>
              </div>

              <form className="sell-search-row" onSubmit={handleStockSearchSubmit}>
                <input
                  type="text"
                  className="search-input"
                  value={stockSearchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setStockSearchInput(val);
                    setStockSearchQuery(val.trim());
                  }}
                  placeholder="Search stock by any detail..."
                  aria-label="Search stock"
                />
                {stockSearchInput && (
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => {
                      setStockSearchInput('');
                      setStockSearchQuery('');
                    }}
                    aria-label="Clear stock search"
                  >
                    <X />
                  </button>
                )}
                <button type="submit" className="search-btn">
                  <Search />
                  <span>Search</span>
                </button>
              </form>
            </div>

            {activeStockTab === 'in-stock' && (
              <div className="manage-list-col manage-list-col-full">
                {inStockItems.length === 0 ? (
                  <div className="search-empty">
                    {stockSearchQuery
                      ? `No in-stock products found for "${stockSearchQuery}".`
                      : 'No purchased products in Purchase Invoices yet.'}
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">
                      In Stock — auto-calculated from Purchase Invoices. Click any row to view
                      details.
                    </div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Product Name</th>
                            <th>Product Quantity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {inStockItems.map((item, index) => (
                            <tr
                              key={item.key}
                              className="excel-row"
                              tabIndex={0}
                              onClick={() => setActiveStockPopup({ mode: 'in-stock', item })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveStockPopup({ mode: 'in-stock', item });
                                }
                              }}
                            >
                              <td className="excel-col-num">{index + 1}</td>
                              <td>{item.productName}</td>
                              <td>
                                <strong>{item.purchasedQty}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeStockTab === 'stock-out' && (
              <div className="manage-list-col manage-list-col-full">
                {stockOutItems.length === 0 ? (
                  <div className="search-empty">
                    {stockSearchQuery
                      ? `No sold products found for "${stockSearchQuery}".`
                      : 'No sold products in Sell Invoices yet.'}
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">
                      Stock Out — auto-calculated from Sell Invoices. Click any row to view details.
                    </div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Product Name</th>
                            <th>Product Quantity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stockOutItems.map((item, index) => (
                            <tr
                              key={item.key}
                              className="excel-row"
                              tabIndex={0}
                              onClick={() => setActiveStockPopup({ mode: 'stock-out', item })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveStockPopup({ mode: 'stock-out', item });
                                }
                              }}
                            >
                              <td className="excel-col-num">{index + 1}</td>
                              <td>{item.productName}</td>
                              <td>
                                <strong>{item.soldQty}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeStockTab === 'current-stock' && (
              <div className="manage-list-col manage-list-col-full">
                {currentStockItems.length === 0 ? (
                  <div className="search-empty">
                    {stockSearchQuery
                      ? `No stock items found for "${stockSearchQuery}".`
                      : 'No stock records available yet.'}
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">
                      Current Stock — remaining quantity (Purchased − Sold). Click any row to view
                      full breakdown.
                    </div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Product Name</th>
                            <th>Product Quantity</th>
                          </tr>
                        </thead>
                        <tbody>
                          {currentStockItems.map((item, index) => (
                            <tr
                              key={item.key}
                              className="excel-row"
                              tabIndex={0}
                              onClick={() => setActiveStockPopup({ mode: 'current-stock', item })}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveStockPopup({ mode: 'current-stock', item });
                                }
                              }}
                            >
                              <td className="excel-col-num">{index + 1}</td>
                              <td>{item.productName}</td>
                              <td>
                                <strong>{item.currentQty}</strong>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activePage === 'expenses' && (
          <div className="settings-page">
            <div className="settings-tabs">
              <button
                type="button"
                className={`settings-tab ${
                  activeExpensesTab === 'electricity-bill' ? 'active' : ''
                }`}
                onClick={() => {
                  setActiveExpensesTab('electricity-bill');
                  setElectricityError('');
                  setElectricityMessage('');
                  setTotalExpenseAction(null);
                  setEditingExpenseId(null);
                }}
              >
                <Zap />
                <span>Electricity Bill</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeExpensesTab === 'staff-salary' ? 'active' : ''}`}
                onClick={() => {
                  setActiveExpensesTab('staff-salary');
                  setSalaryError('');
                  setSalaryMessage('');
                  setTotalExpenseAction(null);
                  setEditingExpenseId(null);
                }}
              >
                <Users />
                <span>Staff Salary</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeExpensesTab === 'others' ? 'active' : ''}`}
                onClick={() => {
                  setActiveExpensesTab('others');
                  setOtherExpenseError('');
                  setOtherExpenseMessage('');
                  setTotalExpenseAction(null);
                  setEditingExpenseId(null);
                }}
              >
                <FileText />
                <span>Others</span>
              </button>

              <button
                type="button"
                className={`settings-tab ${activeExpensesTab === 'total-expense' ? 'active' : ''}`}
                onClick={() => {
                  setActiveExpensesTab('total-expense');
                  setTotalExpenseAction(null);
                  setEditingExpenseId(null);
                }}
              >
                <Receipt />
                <span>Total Expense</span>
              </button>
            </div>

            {activeExpensesTab === 'electricity-bill' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Electricity Bill</h2>

                <form className="auth-form" onSubmit={handleAddElectricityBill}>
                  {electricityError && <div className="auth-error">{electricityError}</div>}
                  {electricityMessage && <div className="save-success">{electricityMessage}</div>}

                  <label className="auth-field">
                    <span>Month *</span>
                    <input
                      type="month"
                      value={electricityMonth}
                      onChange={(e) => {
                        setElectricityMonth(e.target.value);
                        setElectricityError('');
                        setElectricityMessage('');
                      }}
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Electric Bill *</span>
                    <div className="currency-input-wrap">
                      <span className="currency-symbol" aria-hidden="true">
                        ৳
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={electricityAmount}
                        onChange={(e) => {
                          setElectricityAmount(sanitizeDecimalOrHyphen(e.target.value));
                          setElectricityError('');
                          setElectricityMessage('');
                        }}
                        placeholder='Enter electric bill amount (numbers only, or "-" if none)'
                        required
                      />
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Electricity Bill
                  </button>
                </form>
              </section>
            )}

            {activeExpensesTab === 'staff-salary' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Staff Salary</h2>

                <form className="auth-form" onSubmit={handleAddStaffSalary}>
                  {salaryError && <div className="auth-error">{salaryError}</div>}
                  {salaryMessage && <div className="save-success">{salaryMessage}</div>}

                  <label className="auth-field">
                    <span>Staff Name *</span>
                    <select
                      className="auth-select"
                      value={salaryStaffName}
                      onChange={(e) => {
                        setSalaryStaffName(e.target.value);
                        setSalaryError('');
                        setSalaryMessage('');
                      }}
                      disabled={staffAccounts.length === 0}
                      required
                    >
                      <option value="">
                        {staffAccounts.length > 0
                          ? 'Select staff member'
                          : 'No staff accounts created yet — create one in Staff Account'}
                      </option>
                      {staffAccounts.map((staff) => (
                        <option key={staff.id} value={staff.name}>
                          {staff.name} ({staff.email})
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="auth-field">
                    <span>Staff Salary *</span>
                    <div className="currency-input-wrap">
                      <span className="currency-symbol" aria-hidden="true">
                        ৳
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={salaryAmount}
                        onChange={(e) => {
                          setSalaryAmount(sanitizeDecimalOrHyphen(e.target.value));
                          setSalaryError('');
                          setSalaryMessage('');
                        }}
                        placeholder='Enter staff salary (numbers only, or "-" if none)'
                        required
                      />
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Staff Salary
                  </button>
                </form>
              </section>
            )}

            {activeExpensesTab === 'others' && (
              <section className="account-card product-form-card">
                <h2 className="account-title">Others</h2>

                <form className="auth-form" onSubmit={handleAddOtherExpense}>
                  {otherExpenseError && <div className="auth-error">{otherExpenseError}</div>}
                  {otherExpenseMessage && (
                    <div className="save-success">{otherExpenseMessage}</div>
                  )}

                  <label className="auth-field">
                    <span>Expense Field *</span>
                    <input
                      type="text"
                      value={otherExpenseField}
                      onChange={(e) => {
                        setOtherExpenseField(e.target.value);
                        setOtherExpenseError('');
                        setOtherExpenseMessage('');
                      }}
                      placeholder="Enter expense field (e.g. Shop Rent, Internet, Transport)"
                      required
                    />
                  </label>

                  <label className="auth-field">
                    <span>Amount *</span>
                    <div className="currency-input-wrap">
                      <span className="currency-symbol" aria-hidden="true">
                        ৳
                      </span>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={otherExpenseAmount}
                        onChange={(e) => {
                          setOtherExpenseAmount(sanitizeDecimalOrHyphen(e.target.value));
                          setOtherExpenseError('');
                          setOtherExpenseMessage('');
                        }}
                        placeholder='Enter amount (numbers only, or "-" if none)'
                        required
                      />
                    </div>
                  </label>

                  <button type="submit" className="auth-submit">
                    Save Expense
                  </button>
                </form>
              </section>
            )}

            {activeExpensesTab === 'total-expense' && (
              <div className="manage-split">
                <div className="manage-actions-col">
                  <button
                    type="button"
                    className={`manage-action-btn ${totalExpenseAction === 'edit' ? 'active' : ''}`}
                    onClick={() => {
                      setTotalExpenseAction((prev) => (prev === 'edit' ? null : 'edit'));
                      setEditingExpenseId(null);
                      setEditExpenseError('');
                    }}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                  <button
                    type="button"
                    className={`manage-action-btn manage-delete-btn ${
                      totalExpenseAction === 'delete' ? 'active' : ''
                    }`}
                    onClick={() => {
                      setTotalExpenseAction((prev) => (prev === 'delete' ? null : 'delete'));
                      setEditingExpenseId(null);
                      setEditExpenseError('');
                    }}
                  >
                    <Trash2 />
                    <span>Delete</span>
                  </button>
                </div>

                <div className="manage-list-col manage-list-col-full">
                  {expenseTableRows.length === 0 ? (
                    <div className="search-empty">No expenses recorded yet.</div>
                  ) : (
                    <div className="excel-table-card">
                      <div className="excel-table-hint excel-table-hint-row">
                        <span>Click any expense row to view, edit, or delete details.</span>
                        <button
                          type="button"
                          className="excel-download-btn"
                          onClick={handleDownloadTotalExpensesExcel}
                        >
                          <Download />
                          <span>Download Excel</span>
                        </button>
                      </div>
                      <div className="excel-table-wrap">
                        <table className="excel-table">
                          <thead>
                            <tr>
                              <th className="excel-col-num">#</th>
                              <th>Date</th>
                              <th>Expense Name</th>
                              <th>Expense Per Field</th>
                              <th>Total Expense</th>
                              {(totalExpenseAction === 'edit' ||
                                totalExpenseAction === 'delete') && (
                                <th className="excel-col-action">Action</th>
                              )}
                            </tr>
                          </thead>
                          <tbody>
                            {expenseTableRows.map((row, index) => (
                              <tr
                                key={row.expense.id}
                                className="excel-row"
                                tabIndex={0}
                                onClick={() => handleStartEditExpense(row.expense)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleStartEditExpense(row.expense);
                                  }
                                }}
                              >
                                <td className="excel-col-num">{index + 1}</td>
                                <td>{formatExcelCell(row.expense.date)}</td>
                                <td>{row.displayName}</td>
                                <td>{formatTakaCell(row.expense.amount)}</td>
                                <td>
                                  <strong>{formatTakaCell(row.runningTotalStr)}</strong>
                                </td>
                                {totalExpenseAction === 'edit' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn"
                                      onClick={() => handleStartEditExpense(row.expense)}
                                    >
                                      <Pencil />
                                      <span>Edit</span>
                                    </button>
                                  </td>
                                )}
                                {totalExpenseAction === 'delete' && (
                                  <td
                                    className="excel-col-action"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      type="button"
                                      className="product-action-btn product-delete-btn"
                                      onClick={() => handleDeleteExpense(row.expense.id)}
                                    >
                                      <Trash2 />
                                      <span>Delete</span>
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr>
                              <td colSpan={4}>
                                <strong>Grand Total Expense</strong>
                              </td>
                              <td>
                                <strong>{formatTakaCell(String(grandTotalExpense))}</strong>
                              </td>
                              {(totalExpenseAction === 'edit' ||
                                totalExpenseAction === 'delete') && <td />}
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {activePopupExpense && (
              <div
                className="modal-backdrop"
                role="dialog"
                aria-modal="true"
                aria-labelledby="expense-modal-title"
                onClick={handleCancelEditExpense}
              >
                <div className="modal-card" onClick={(e) => e.stopPropagation()}>
                  <div className="modal-header">
                    <div className="product-edit-header">
                      <span className="product-number">{activePopupExpenseIndex + 1}</span>
                      <h2 id="expense-modal-title" className="modal-title">
                        Expense Details — {getExpenseCategoryLabel(activePopupExpense.category)}
                      </h2>
                    </div>
                    <button
                      type="button"
                      className="modal-close-btn"
                      onClick={handleCancelEditExpense}
                      aria-label="Close expense popup"
                    >
                      <X />
                    </button>
                  </div>

                  <form
                    className="auth-form"
                    onSubmit={(e) => handleSaveEditedExpense(e, activePopupExpense.id)}
                  >
                    {editExpenseError && <div className="auth-error">{editExpenseError}</div>}

                    <label className="auth-field">
                      <span>Date *</span>
                      <input
                        type="date"
                        value={editExpenseDate}
                        onChange={(e) => {
                          setEditExpenseDate(e.target.value);
                          setEditExpenseError('');
                        }}
                        required
                      />
                    </label>

                    <label className="auth-field">
                      <span>
                        {activePopupExpense.category === 'electricity-bill'
                          ? 'Month *'
                          : activePopupExpense.category === 'staff-salary'
                            ? 'Staff Name *'
                            : 'Expense Field *'}
                      </span>
                      {activePopupExpense.category === 'staff-salary' ? (
                        <select
                          className="auth-select"
                          value={editExpenseDetailLabel}
                          onChange={(e) => {
                            setEditExpenseDetailLabel(e.target.value);
                            setEditExpenseError('');
                          }}
                          disabled={staffAccounts.length === 0}
                          required
                        >
                          <option value="">
                            {staffAccounts.length > 0
                              ? 'Select staff member'
                              : 'No staff accounts created yet'}
                          </option>
                          {staffAccounts.map((staff) => (
                            <option key={staff.id} value={staff.name}>
                              {staff.name} ({staff.email})
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          type={
                            activePopupExpense.category === 'electricity-bill' ? 'month' : 'text'
                          }
                          value={editExpenseDetailLabel}
                          onChange={(e) => {
                            setEditExpenseDetailLabel(e.target.value);
                            setEditExpenseError('');
                          }}
                          required
                        />
                      )}
                    </label>

                    <label className="auth-field">
                      <span>
                        {activePopupExpense.category === 'electricity-bill'
                          ? 'Electric Bill *'
                          : activePopupExpense.category === 'staff-salary'
                            ? 'Staff Salary *'
                            : 'Amount *'}
                      </span>
                      <div className="currency-input-wrap">
                        <span className="currency-symbol" aria-hidden="true">
                          ৳
                        </span>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={editExpenseAmount}
                          onChange={(e) => {
                            setEditExpenseAmount(sanitizeDecimalOrHyphen(e.target.value));
                            setEditExpenseError('');
                          }}
                          placeholder='Enter amount (numbers only, or "-" if none)'
                          required
                        />
                      </div>
                    </label>

                    <div className="modal-footer">
                      <div className="product-edit-actions">
                        <button type="submit" className="product-save-btn">
                          Save Changes
                        </button>
                        <button
                          type="button"
                          className="product-cancel-btn"
                          onClick={handleCancelEditExpense}
                        >
                          Cancel
                        </button>
                      </div>

                      <button
                        type="button"
                        className="product-action-btn product-delete-btn"
                        onClick={() => handleDeleteExpense(activePopupExpense.id)}
                      >
                        <Trash2 />
                        <span>Delete Expense</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {activePage === 'warning' && (
          <div className="settings-page">
            <div className="warning-page-header">
              <div className="warning-page-title">
                <AlertTriangle />
                <div>
                  <h1>Low Stock Warnings</h1>
                  <p>
                    Products with fewer than {LOW_STOCK_THRESHOLD} units left in stock. A warning
                    clears by itself once you buy more (stock reaches {LOW_STOCK_THRESHOLD}+) or
                    remove the product from the database.
                  </p>
                </div>
              </div>
              <div className="warning-page-actions">
                <button type="button" className="product-action-btn" onClick={handleOpenPurchase}>
                  <ShoppingCart />
                  <span>Go to Purchase</span>
                </button>
                <button type="button" className="product-action-btn" onClick={handleOpenProducts}>
                  <Package />
                  <span>Go to Products</span>
                </button>
              </div>
            </div>

            {warningMessage && <div className="save-success">{warningMessage}</div>}

            <div className="manage-list-col manage-list-col-full">
              <h3 className="purchase-subsection-title">
                Active Warnings ({activeWarningItems.length})
              </h3>
              {activeWarningItems.length === 0 ? (
                <div className="search-empty">
                  No active warnings — every product has {LOW_STOCK_THRESHOLD} or more units, or
                  its warning is on reminder / turned off.
                </div>
              ) : (
                <div className="excel-table-card">
                  <div className="excel-table-wrap">
                    <table className="excel-table">
                      <thead>
                        <tr>
                          <th className="excel-col-num">#</th>
                          <th>Product Name</th>
                          <th>Size</th>
                          <th>Color</th>
                          <th>Units Left</th>
                          <th>Last Purchased</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeWarningItems.map((item, idx) => (
                          <tr key={item.key} className="warning-row">
                            <td className="excel-col-num">{idx + 1}</td>
                            <td>
                              <span className="warning-row-dot" aria-hidden="true" />
                              <strong>{item.productName}</strong>
                            </td>
                            <td>{item.sizes.join(', ') || '-'}</td>
                            <td>{item.colors.join(', ') || '-'}</td>
                            <td>
                              <span
                                className={`warning-qty-badge ${item.qty <= 0 ? 'out' : ''}`}
                              >
                                {item.qty <= 0 ? 'Out of stock' : item.qty}
                              </span>
                            </td>
                            <td>{formatExcelCell(item.lastPurchaseDate)}</td>
                            <td>
                              <div className="warning-actions">
                                <button
                                  type="button"
                                  className="product-action-btn"
                                  onClick={() => handleRemindStockWarning(item)}
                                  title={`Hide this warning for ${STOCK_WARNING_REMIND_HOURS} hours`}
                                >
                                  <Clock />
                                  <span>Reminder ({STOCK_WARNING_REMIND_HOURS}h)</span>
                                </button>
                                <button
                                  type="button"
                                  className="product-action-btn product-delete-btn"
                                  onClick={() => handleTurnOffStockWarning(item)}
                                >
                                  <BellOff />
                                  <span>Turn Off Warning</span>
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {snoozedWarningItems.length > 0 && (
                <>
                  <h3 className="purchase-subsection-title warning-subsection">
                    On Reminder ({snoozedWarningItems.length})
                  </h3>
                  <div className="excel-table-card">
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Product Name</th>
                            <th>Units Left</th>
                            <th>Warning Returns At</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {snoozedWarningItems.map((item, idx) => (
                            <tr key={item.key}>
                              <td className="excel-col-num">{idx + 1}</td>
                              <td>{item.productName}</td>
                              <td>{item.qty <= 0 ? 'Out of stock' : item.qty}</td>
                              <td>
                                {formatReminderTime(stockWarningPrefs[item.key]?.snoozeUntil)}
                              </td>
                              <td>
                                <div className="warning-actions">
                                  <button
                                    type="button"
                                    className="product-action-btn"
                                    onClick={() => handleRestoreStockWarning(item)}
                                  >
                                    <Bell />
                                    <span>Show Now</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="product-action-btn product-delete-btn"
                                    onClick={() => handleTurnOffStockWarning(item)}
                                  >
                                    <BellOff />
                                    <span>Turn Off Warning</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}

              {turnedOffWarningItems.length > 0 && (
                <>
                  <h3 className="purchase-subsection-title warning-subsection">
                    Warnings Turned Off ({turnedOffWarningItems.length})
                  </h3>
                  <div className="excel-table-card">
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Product Name</th>
                            <th>Units Left</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {turnedOffWarningItems.map((item, idx) => (
                            <tr key={item.key}>
                              <td className="excel-col-num">{idx + 1}</td>
                              <td>{item.productName}</td>
                              <td>{item.qty <= 0 ? 'Out of stock' : item.qty}</td>
                              <td>
                                <button
                                  type="button"
                                  className="product-action-btn"
                                  onClick={() => handleRestoreStockWarning(item)}
                                >
                                  <Bell />
                                  <span>Turn Warning Back On</span>
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {activePage === 'client-history' && (
          <div className="settings-page">
            <div className="sell-topbar">
              <div className="settings-tabs">
                <button
                  type="button"
                  className={`settings-tab ${activeHistoryTab === 'all-history' ? 'active' : ''}`}
                  onClick={() => setActiveHistoryTab('all-history')}
                >
                  <ClipboardList />
                  <span>All History</span>
                </button>
                <button
                  type="button"
                  className={`settings-tab ${activeHistoryTab === 'search-filter' ? 'active' : ''}`}
                  onClick={() => setActiveHistoryTab('search-filter')}
                >
                  <Filter />
                  <span>Search by Filtering</span>
                </button>
                <button
                  type="button"
                  className={`settings-tab ${activeHistoryTab === 'customer-value' ? 'active' : ''}`}
                  onClick={() => setActiveHistoryTab('customer-value')}
                >
                  <Users />
                  <span>Customer Value</span>
                </button>
              </div>

              <form className="sell-search-row" onSubmit={handleHistorySearchSubmit}>
                <input
                  type="text"
                  className="search-input"
                  value={historySearchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHistorySearchInput(val);
                    setHistorySearchQuery(val.trim());
                  }}
                  placeholder="Search client history by any value..."
                  aria-label="Search client history"
                />
                {historySearchInput && (
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => {
                      setHistorySearchInput('');
                      setHistorySearchQuery('');
                    }}
                    aria-label="Clear client history search"
                  >
                    <X />
                  </button>
                )}
                <button type="submit" className="search-btn">
                  <Search />
                  <span>Search</span>
                </button>
              </form>
            </div>

            {activeHistoryTab === 'all-history' && (
              <div className="manage-list-col manage-list-col-full">
                {globalHistoryRows.length === 0 ? (
                  <div className="search-empty">
                    {historySearchQuery
                      ? `No selling records found for "${historySearchQuery}".`
                      : 'No selling records yet.'}
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint history-hint-row">
                      <span>
                        All History — every product sold, one row each ({globalHistoryRows.length}{' '}
                        {globalHistoryRows.length === 1 ? 'record' : 'records'}).
                      </span>
                      <button
                        type="button"
                        className="product-action-btn"
                        onClick={() =>
                          downloadExcelTable(
                            'Client_History',
                            'Client History',
                            historyExcelHeaders,
                            historyRowsToExcel(globalHistoryRows)
                          )
                        }
                      >
                        <Download />
                        <span>Download Excel</span>
                      </button>
                    </div>
                    {renderHistoryTable(globalHistoryRows)}
                  </div>
                )}
              </div>
            )}

            {activeHistoryTab === 'search-filter' && (
              <div className="manage-list-col manage-list-col-full">
                <form className="history-filter-card" onSubmit={handleHistoryFilterSubmit}>
                  <label className="history-filter-field">
                    <span>Search in</span>
                    <select
                      className="search-input"
                      value={historyFilterField}
                      onChange={(e) => setHistoryFilterField(e.target.value as HistoryFilterField)}
                    >
                      {historyFilterFieldOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="history-filter-field history-filter-grow">
                    <span>Search for</span>
                    <input
                      type="text"
                      className="search-input"
                      value={historyFilterInput}
                      onChange={(e) => setHistoryFilterInput(e.target.value)}
                      placeholder="Type anything — client, product, color, size, price..."
                    />
                  </label>
                  <label className="history-filter-field">
                    <span>From date</span>
                    <input
                      type="date"
                      className="search-input"
                      value={historyFilterFrom}
                      onChange={(e) => setHistoryFilterFrom(e.target.value)}
                    />
                  </label>
                  <label className="history-filter-field">
                    <span>To date</span>
                    <input
                      type="date"
                      className="search-input"
                      value={historyFilterTo}
                      onChange={(e) => setHistoryFilterTo(e.target.value)}
                    />
                  </label>
                  <div className="history-filter-buttons">
                    <button type="submit" className="search-btn">
                      <Search />
                      <span>Search</span>
                    </button>
                    <button
                      type="button"
                      className="product-cancel-btn"
                      onClick={() => {
                        setHistoryFilterField('all');
                        setHistoryFilterInput('');
                        setHistoryFilterQuery('');
                        setHistoryFilterFrom('');
                        setHistoryFilterTo('');
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </form>

                {filteredHistoryRows.length === 0 ? (
                  <div className="search-empty">No selling records match this search.</div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint history-hint-row">
                      <span>
                        {filteredHistoryRows.length}{' '}
                        {filteredHistoryRows.length === 1 ? 'result' : 'results'} · Total qty{' '}
                        <strong>{filteredHistoryTotals.qty}</strong> · Total sold{' '}
                        <strong>{formatAnalyticsCurrency(filteredHistoryTotals.amount)}</strong>
                      </span>
                      <button
                        type="button"
                        className="product-action-btn"
                        onClick={() =>
                          downloadExcelTable(
                            'Client_History_Search',
                            'Search Results',
                            historyExcelHeaders,
                            historyRowsToExcel(filteredHistoryRows)
                          )
                        }
                      >
                        <Download />
                        <span>Download Excel</span>
                      </button>
                    </div>
                    {renderHistoryTable(filteredHistoryRows)}
                  </div>
                )}
              </div>
            )}

            {activeHistoryTab === 'customer-value' && (
              <div className="manage-list-col manage-list-col-full">
                {customerValueRows.length === 0 ? (
                  <div className="search-empty">
                    {historySearchQuery
                      ? `No client accounts found for "${historySearchQuery}".`
                      : 'No client accounts yet.'}
                  </div>
                ) : (
                  <div className="excel-table-card">
                    <div className="excel-table-hint">
                      Customer Value — client accounts ranked by total purchase. Click any row to
                      see every purchase record of that client.
                    </div>
                    <div className="excel-table-wrap">
                      <table className="excel-table">
                        <thead>
                          <tr>
                            <th className="excel-col-num">#</th>
                            <th>Client Name</th>
                            <th>Phone</th>
                            <th>Email</th>
                            <th>Purchases</th>
                            <th>Total Qty</th>
                            <th>Total Spent</th>
                            <th>Due</th>
                            <th>Last Purchase</th>
                          </tr>
                        </thead>
                        <tbody>
                          {customerValueRows.map((cv, idx) => (
                            <tr
                              key={cv.client.id}
                              className="excel-row"
                              tabIndex={0}
                              onClick={() => setActiveCustomerPopupId(cv.client.id)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  setActiveCustomerPopupId(cv.client.id);
                                }
                              }}
                            >
                              <td className="excel-col-num">{idx + 1}</td>
                              <td>
                                <strong>{formatExcelCell(cv.client.clientName)}</strong>
                              </td>
                              <td>{formatExcelCell(cv.client.phoneNumber)}</td>
                              <td>{formatExcelCell(cv.client.email)}</td>
                              <td>{cv.orders}</td>
                              <td>{cv.totalQty}</td>
                              <td className="analytics-sold-cell">
                                <strong>{formatAnalyticsCurrency(cv.totalSpent)}</strong>
                              </td>
                              <td>{cv.totalDue > 0 ? formatAnalyticsCurrency(cv.totalDue) : '-'}</td>
                              <td>{cv.lastPurchase || '-'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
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
      {quickAddClientOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-add-client-title"
          onClick={() => setQuickAddClientOpen(false)}
        >
          <div className="modal-card confirm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="quick-add-client-title" className="modal-title">
                Add New Client
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setQuickAddClientOpen(false)}
                aria-label="Close popup"
              >
                <X />
              </button>
            </div>

            <form className="auth-form" onSubmit={handleConfirmQuickAddClient}>
              {quickClientError && <div className="auth-error">{quickClientError}</div>}

              <label className="auth-field">
                <span>Client Name *</span>
                <input
                  type="text"
                  value={quickClientName}
                  onChange={(e) => {
                    setQuickClientName(e.target.value);
                    setQuickClientError('');
                  }}
                  placeholder='Enter client name (or "-" if none)'
                  required
                />
              </label>

              <label className="auth-field">
                <span>Phone Number *</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={quickClientPhone}
                  onChange={(e) => {
                    setQuickClientPhone(sanitizeNumericOrHyphen(e.target.value));
                    setQuickClientError('');
                  }}
                  placeholder='Numbers only (or "-" if none)'
                  required
                />
              </label>

              <label className="auth-field">
                <span>Email *</span>
                <input
                  type="text"
                  value={quickClientEmail}
                  onChange={(e) => {
                    setQuickClientEmail(e.target.value);
                    setQuickClientError('');
                  }}
                  placeholder='Enter client email (or "-" if none)'
                  required
                />
              </label>

              <div className="confirm-actions">
                <button
                  type="button"
                  className="product-cancel-btn"
                  onClick={() => setQuickAddClientOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="product-save-btn">
                  Add Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
          onClick={() => {
            if (!purchaseInvoiceDraft) setActiveInvoicePopup(null);
          }}
        >
          <div className="modal-card invoice-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header invoice-modal-topbar">
              <div className="invoice-modal-title-group">
                <h2 id="invoice-modal-title" className="modal-title">
                  Purchase Invoice — {activeInvoicePopup.invoiceNumber}
                </h2>
              </div>
              <div className="invoice-modal-actions">
                {!purchaseInvoiceDraft && (
                  <button
                    type="button"
                    className="product-action-btn"
                    onClick={() => handleStartEditPurchaseInvoice(activeInvoicePopup)}
                  >
                    <Pencil />
                    <span>Edit</span>
                  </button>
                )}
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
                  onClick={() => {
                    if (purchaseInvoiceDraft) {
                      handleCancelPurchaseInvoiceEdit();
                    } else {
                      setActiveInvoicePopup(null);
                    }
                  }}
                  aria-label="Close invoice"
                >
                  <X />
                </button>
              </div>
            </div>

            {purchaseInvoiceDraft && purchaseInvoiceDraft.invoiceId === activeInvoicePopup.id ? (
              <div className="invoice-edit-form">
                <div className="sell-edit-banner">
                  <Pencil />
                  <span>
                    Editing purchase invoice <strong>{activeInvoicePopup.invoiceNumber}</strong>.
                    Matching products in All Products are updated too.
                  </span>
                </div>

                {purchaseInvoiceEditError && (
                  <div className="auth-error sell-form-error-box">{purchaseInvoiceEditError}</div>
                )}

                <div className="compact-grid-3">
                  <label className="auth-field">
                    <span>Date</span>
                    <input
                      type="date"
                      value={purchaseInvoiceDraft.date}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPurchaseInvoiceDraft((prev) => (prev ? { ...prev, date: v } : prev));
                        setPurchaseInvoiceEditError('');
                      }}
                    />
                  </label>
                  <label className="auth-field">
                    <span>Dealer Name</span>
                    <input
                      type="text"
                      value={purchaseInvoiceDraft.dealerName}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPurchaseInvoiceDraft((prev) => (prev ? { ...prev, dealerName: v } : prev));
                        setPurchaseInvoiceEditError('');
                      }}
                    />
                  </label>
                  <label className="auth-field">
                    <span>Dealer Phone</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={purchaseInvoiceDraft.dealerPhone}
                      onChange={(e) => {
                        const v = sanitizeNumericOrHyphen(e.target.value);
                        setPurchaseInvoiceDraft((prev) => (prev ? { ...prev, dealerPhone: v } : prev));
                        setPurchaseInvoiceEditError('');
                      }}
                    />
                  </label>
                  <label className="auth-field">
                    <span>Dealer Company</span>
                    <input
                      type="text"
                      value={purchaseInvoiceDraft.dealerCompany}
                      onChange={(e) => {
                        const v = e.target.value;
                        setPurchaseInvoiceDraft((prev) =>
                          prev ? { ...prev, dealerCompany: v } : prev
                        );
                        setPurchaseInvoiceEditError('');
                      }}
                    />
                  </label>
                  <label className="auth-field">
                    <span>Discount (%)</span>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={purchaseInvoiceDraft.discountPercent}
                      onChange={(e) => {
                        const v = sanitizePercentage(e.target.value);
                        setPurchaseInvoiceDraft((prev) =>
                          prev ? { ...prev, discountPercent: v } : prev
                        );
                        setPurchaseInvoiceEditError('');
                      }}
                      placeholder="0"
                    />
                  </label>
                </div>

                <div className="excel-table-wrap invoice-table-wrap">
                  <table className="excel-table invoice-edit-table">
                    <thead>
                      <tr>
                        <th className="excel-col-num">#</th>
                        <th>Product</th>
                        <th>Size</th>
                        <th>Color</th>
                        <th>Purchase Price</th>
                        <th>Qty</th>
                        <th>Total Cost</th>
                        <th className="excel-col-action">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchaseInvoiceDraft.items.map((it, idx) => (
                        <tr key={it.key}>
                          <td className="excel-col-num">{idx + 1}</td>
                          <td>
                            <input
                              type="text"
                              value={it.productName}
                              onChange={(e) =>
                                updatePurchaseDraftItem(it.key, { productName: e.target.value })
                              }
                              aria-label={`Product ${idx + 1} name`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={it.size}
                              onChange={(e) => updatePurchaseDraftItem(it.key, { size: e.target.value })}
                              aria-label={`Product ${idx + 1} size`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              value={it.color}
                              onChange={(e) =>
                                updatePurchaseDraftItem(it.key, { color: e.target.value })
                              }
                              aria-label={`Product ${idx + 1} color`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={it.purchasePrice}
                              onChange={(e) =>
                                updatePurchaseDraftItem(it.key, {
                                  purchasePrice: sanitizeDecimalOrHyphen(e.target.value),
                                })
                              }
                              aria-label={`Product ${idx + 1} purchase price`}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              inputMode="numeric"
                              value={it.purchaseQuantity}
                              onChange={(e) =>
                                updatePurchaseDraftItem(it.key, {
                                  purchaseQuantity: sanitizeNumericOrHyphen(e.target.value),
                                })
                              }
                              aria-label={`Product ${idx + 1} quantity`}
                            />
                          </td>
                          <td>
                            <strong>
                              {formatTakaCell(computeTotalCost(it.purchasePrice, it.purchaseQuantity))}
                            </strong>
                          </td>
                          <td className="excel-col-action">
                            {purchaseInvoiceDraft.items.length > 1 && (
                              <button
                                type="button"
                                className="product-action-btn product-delete-btn"
                                onClick={() => removePurchaseDraftItem(it.key)}
                              >
                                <Trash2 />
                                <span>Remove</span>
                              </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="invoice-totals">
                  <div className="invoice-total-row">
                    <span>Total Price</span>
                    <span>{formatTakaCell(roundTwo(purchaseDraftTotals.subtotal))}</span>
                  </div>
                  <div className="invoice-total-row">
                    <span>Discount Per Unit</span>
                    <span>{formatTakaCell(purchaseDraftTotals.perUnit || '0')}</span>
                  </div>
                  <div className="invoice-total-row invoice-total-final">
                    <span>Price After Discount</span>
                    <span>{formatTakaCell(purchaseDraftTotals.after)}</span>
                  </div>
                </div>

                <div className="confirm-actions">
                  <button
                    type="button"
                    className="product-cancel-btn"
                    onClick={handleCancelPurchaseInvoiceEdit}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="product-save-btn"
                    onClick={handleSavePurchaseInvoiceEdit}
                  >
                    Save Changes
                  </button>
                </div>
              </div>
            ) : (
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
            )}
          </div>
        </div>
      )}

      {congratsSellGroup && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="congrats-sell-title"
          onClick={() => setCongratsSellInvoice(null)}
        >
          <div className="modal-card congrats-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="congrats-icon">
              <Check />
            </div>
            <h2 id="congrats-sell-title" className="congrats-title">
              Sale Completed!
            </h2>
            <p className="congrats-text">
              Your sell invoice <strong>{congratsSellGroup.invoiceNumber}</strong> for{' '}
              <strong>
                {congratsSellGroup.lines.length === 1
                  ? congratsSellGroup.lines[0].productName
                  : `${congratsSellGroup.lines.length} products`}
              </strong>{' '}
              has been saved to <strong>Sell Invoices</strong>.
            </p>
            <div className="congrats-actions">
              <button
                type="button"
                className="product-save-btn invoice-gen-btn"
                onClick={() => {
                  const key = congratsSellGroup.key;
                  setCongratsSellInvoice(null);
                  setActiveSellInvoicePopup(key);
                }}
              >
                <Receipt />
                <span>Generate Invoice</span>
              </button>
              <button
                type="button"
                className="product-cancel-btn"
                onClick={() => setCongratsSellInvoice(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {activeSellInvoice && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sell-invoice-modal-title"
          onClick={() => setActiveSellInvoicePopup(null)}
        >
          <div className="modal-card invoice-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header invoice-modal-topbar">
              <div className="invoice-modal-title-group">
                <h2 id="sell-invoice-modal-title" className="modal-title">
                  Sell Invoice — {activeSellInvoice.invoiceNumber}
                </h2>
              </div>
              <div className="invoice-modal-actions">
                <button
                  type="button"
                  className="product-action-btn"
                  onClick={() => handleStartEditSellInvoice(activeSellInvoice)}
                >
                  <Pencil />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  className="product-action-btn"
                  onClick={() => printSellInvoiceDocument(activeSellInvoice)}
                >
                  <Printer />
                  <span>Print</span>
                </button>
                <button
                  type="button"
                  className="product-save-btn invoice-gen-btn"
                  onClick={() => downloadSellInvoiceDocument(activeSellInvoice)}
                >
                  <Download />
                  <span>Download</span>
                </button>
                <button
                  type="button"
                  className="product-action-btn product-delete-btn"
                  onClick={() => handleDeleteSale(activeSellInvoice.key)}
                >
                  <Trash2 />
                  <span>Delete</span>
                </button>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setActiveSellInvoicePopup(null)}
                  aria-label="Close sell invoice"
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
                  <div className="invoice-meta-label">SELL INVOICE</div>
                  <div>
                    Invoice No: <strong>{activeSellInvoice.invoiceNumber}</strong>
                  </div>
                  <div>Date: {formatExcelCell(activeSellInvoice.date)}</div>
                </div>
              </div>

              <div className="invoice-info-grid">
                <div className="invoice-info-box">
                  <h3>Client Information</h3>
                  <div>
                    <span>Client Name:</span>{' '}
                    <strong>{formatExcelCell(activeSellInvoice.clientName)}</strong>
                  </div>
                  <div>
                    <span>Phone:</span>{' '}
                    <strong>{formatExcelCell(activeSellInvoice.clientPhone)}</strong>
                  </div>
                  <div>
                    <span>Email:</span>{' '}
                    <strong>{formatExcelCell(activeSellInvoice.clientEmail)}</strong>
                  </div>
                  {activeSellInvoice.clientExtraFields.map((field) => (
                    <div key={field.id}>
                      <span>{field.name || 'Detail'}:</span>{' '}
                      <strong>{formatExcelCell(field.value)}</strong>
                    </div>
                  ))}
                </div>

                <div className="invoice-info-box">
                  <h3>Sale Details</h3>
                  <div>
                    <span>Sale Date:</span>{' '}
                    <strong>{formatExcelCell(activeSellInvoice.date)}</strong>
                  </div>
                  <div>
                    <span>Products:</span> <strong>{activeSellInvoice.lines.length}</strong>
                  </div>
                  <div>
                    <span>Total Quantity:</span> <strong>{activeSellInvoice.totalQty}</strong>
                  </div>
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
                      <th>Selling Price</th>
                      <th>Qty</th>
                      <th>Discount</th>
                      <th>Final Price</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeSellInvoice.lines.map((line, idx) => (
                      <tr key={line.id}>
                        <td className="excel-col-num">{idx + 1}</td>
                        <td>
                          <div className="invoice-item-name">{line.productName}</div>
                          {line.extraFields.length > 0 && (
                            <div className="invoice-item-extras">
                              {line.extraFields
                                .map((f) => `${f.name || 'Extra'}: ${f.value || '-'}`)
                                .join(' | ')}
                            </div>
                          )}
                        </td>
                        <td>{formatExcelCell(line.size)}</td>
                        <td>{formatExcelCell(line.color)}</td>
                        <td>{formatTakaCell(line.sellingPrice)}</td>
                        <td>{formatExcelCell(line.quantity)}</td>
                        <td>{formatSellDiscountLabel(line)}</td>
                        <td>
                          <strong>{formatTakaCell(line.priceAfterDiscount || line.totalPrice)}</strong>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="invoice-totals">
                <div className="invoice-total-row">
                  <span>Total Price</span>
                  <span>{formatTakaCell(roundTwo(activeSellInvoice.total))}</span>
                </div>
                <div className="invoice-total-row">
                  <span>Discount</span>
                  <span>{formatTakaCell(roundTwo(activeSellInvoice.discount))}</span>
                </div>
                <div className="invoice-total-row invoice-total-final">
                  <span>Grand Total</span>
                  <span>{formatTakaCell(roundTwo(activeSellInvoice.final))}</span>
                </div>
                <div className="invoice-total-row">
                  <span>Paid</span>
                  <span>{formatTakaCell(roundTwo(activeSellInvoice.paid))}</span>
                </div>
                <div className="invoice-total-row">
                  <span>Due</span>
                  <span>{formatTakaCell(roundTwo(activeSellInvoice.due))}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeStockPopup && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="stock-modal-title"
          onClick={() => setActiveStockPopup(null)}
        >
          <div className="modal-card invoice-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div>
                <h2 id="stock-modal-title" className="modal-title">
                  {activeStockPopup.item.productName}
                </h2>
                <div className="stock-modal-subtitle">
                  {activeStockPopup.mode === 'in-stock'
                    ? 'In Stock — Purchase History'
                    : activeStockPopup.mode === 'stock-out'
                      ? 'Stock Out — Sales History'
                      : 'Current Stock — Full Breakdown'}
                </div>
              </div>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setActiveStockPopup(null)}
                aria-label="Close stock details"
              >
                <X />
              </button>
            </div>

            <div className="stock-summary-strip">
              <div className="stock-summary-pill">
                <span>Total Purchased (In Stock)</span>
                <strong>{activeStockPopup.item.purchasedQty}</strong>
              </div>
              <div className="stock-summary-pill">
                <span>Total Sold (Stock Out)</span>
                <strong>{activeStockPopup.item.soldQty}</strong>
              </div>
              <div className="stock-summary-pill stock-summary-pill-accent">
                <span>Remaining (Current Stock)</span>
                <strong>{activeStockPopup.item.currentQty}</strong>
              </div>
            </div>

            {(activeStockPopup.mode === 'in-stock' ||
              activeStockPopup.mode === 'current-stock') && (
              <div className="stock-history-section">
                <h3 className="purchase-subsection-title">Purchase Invoices</h3>
                {activeStockPopup.item.purchaseEntries.length === 0 ? (
                  <div className="search-empty">No purchase invoice records for this product.</div>
                ) : (
                  <div className="excel-table-wrap">
                    <table className="excel-table">
                      <thead>
                        <tr>
                          <th className="excel-col-num">#</th>
                          <th>Invoice No</th>
                          <th>Date</th>
                          <th>Dealer</th>
                          <th>Size</th>
                          <th>Color</th>
                          <th>Purchase Price</th>
                          <th>Qty</th>
                          <th>Total Cost</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStockPopup.item.purchaseEntries.map((entry, idx) => (
                          <tr key={`${entry.invoiceNumber}-${idx}`}>
                            <td className="excel-col-num">{idx + 1}</td>
                            <td>{entry.invoiceNumber}</td>
                            <td>{formatExcelCell(entry.date)}</td>
                            <td>
                              {formatExcelCell(entry.dealerName)}
                              {entry.dealerCompany && entry.dealerCompany !== '-'
                                ? ` (${entry.dealerCompany})`
                                : ''}
                            </td>
                            <td>{formatExcelCell(entry.size)}</td>
                            <td>{formatExcelCell(entry.color)}</td>
                            <td>{formatTakaCell(entry.purchasePrice)}</td>
                            <td>
                              <strong>{formatExcelCell(entry.rawQuantity)}</strong>
                            </td>
                            <td>{formatTakaCell(entry.totalCost)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {(activeStockPopup.mode === 'stock-out' ||
              activeStockPopup.mode === 'current-stock') && (
              <div className="stock-history-section">
                <h3 className="purchase-subsection-title">Sell Invoices</h3>
                {activeStockPopup.item.sellEntries.length === 0 ? (
                  <div className="search-empty">No sell invoice records for this product.</div>
                ) : (
                  <div className="excel-table-wrap">
                    <table className="excel-table">
                      <thead>
                        <tr>
                          <th className="excel-col-num">#</th>
                          <th>Invoice No</th>
                          <th>Date</th>
                          <th>Client</th>
                          <th>Size</th>
                          <th>Color</th>
                          <th>Selling Price</th>
                          <th>Qty</th>
                          <th>Discount</th>
                          <th>Final Price</th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeStockPopup.item.sellEntries.map((entry, idx) => (
                          <tr key={`${entry.invoiceNumber}-${idx}`}>
                            <td className="excel-col-num">{idx + 1}</td>
                            <td>{entry.invoiceNumber}</td>
                            <td>{formatExcelCell(entry.date)}</td>
                            <td>
                              {formatExcelCell(entry.clientName)}
                              {entry.clientPhone && entry.clientPhone !== '-'
                                ? ` (${entry.clientPhone})`
                                : ''}
                            </td>
                            <td>{formatExcelCell(entry.size)}</td>
                            <td>{formatExcelCell(entry.color)}</td>
                            <td>{formatTakaCell(entry.sellingPrice)}</td>
                            <td>
                              <strong>{formatExcelCell(entry.rawQuantity)}</strong>
                            </td>
                            <td>{entry.discountLabel}</td>
                            <td>{formatTakaCell(entry.priceAfterDiscount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {homeAnalyticsPopupOpen && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="home-analytics-modal-title"
          onClick={() => setHomeAnalyticsPopupOpen(false)}
        >
          <div
            className="modal-card home-analytics-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="analytics-header home-analytics-modal-header">
              <div className="analytics-title-wrap">
                <span className="analytics-accent-dot" aria-hidden="true" />
                <h2 id="home-analytics-modal-title" className="analytics-heading">
                  Company Profit / Loss — Full Analytics
                </h2>
              </div>
              <div className="home-analytics-modal-actions">
                <button
                  type="button"
                  className="analytics-pill-btn active"
                  onClick={() => {
                    setHomeAnalyticsPopupOpen(false);
                    handleOpenAnalytics();
                  }}
                >
                  Open Analytics Page
                </button>
                <button
                  type="button"
                  className="analytics-detail-close"
                  onClick={() => setHomeAnalyticsPopupOpen(false)}
                  aria-label="Close analytics popup"
                >
                  <X />
                </button>
              </div>
            </div>
            {renderAnalyticsContent()}
          </div>
        </div>
      )}

      {activeCustomerValue && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customer-value-modal-title"
          onClick={() => setActiveCustomerPopupId(null)}
        >
          <div
            className="modal-card invoice-modal-card customer-value-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div>
                <h2 id="customer-value-modal-title" className="modal-title">
                  {formatExcelCell(activeCustomerValue.client.clientName)}
                </h2>
                <div className="stock-modal-subtitle">
                  {[activeCustomerValue.client.phoneNumber, activeCustomerValue.client.email]
                    .filter((v) => v && v !== '-')
                    .join(' · ') || 'Client account'}
                </div>
              </div>
              <div className="invoice-modal-actions">
                <button
                  type="button"
                  className="product-action-btn"
                  onClick={() => handleDownloadCustomerSheet(activeCustomerValue)}
                  disabled={activeCustomerValue.rows.length === 0}
                >
                  <Download />
                  <span>Download Sheet</span>
                </button>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => setActiveCustomerPopupId(null)}
                  aria-label="Close purchase records"
                >
                  <X />
                </button>
              </div>
            </div>

            <div className="stock-summary-strip customer-value-strip">
              <div className="stock-summary-pill">
                <span>Purchases</span>
                <strong>{activeCustomerValue.orders}</strong>
              </div>
              <div className="stock-summary-pill">
                <span>Total Quantity</span>
                <strong>{activeCustomerValue.totalQty}</strong>
              </div>
              <div className="stock-summary-pill stock-summary-pill-accent">
                <span>Total Spent</span>
                <strong>{formatAnalyticsCurrency(activeCustomerValue.totalSpent)}</strong>
              </div>
              <div className="stock-summary-pill">
                <span>Profit Earned</span>
                <strong>{formatAnalyticsCurrency(activeCustomerValue.totalProfit)}</strong>
              </div>
              <div className="stock-summary-pill">
                <span>Due</span>
                <strong>{formatAnalyticsCurrency(activeCustomerValue.totalDue)}</strong>
              </div>
            </div>

            <div className="stock-history-section">
              <h3 className="purchase-subsection-title">Purchase Record Sheet</h3>
              {activeCustomerValue.rows.length === 0 ? (
                <div className="search-empty">This client has no purchase records yet.</div>
              ) : (
                <div className="excel-table-wrap">
                  <table className="excel-table">
                    <thead>
                      <tr>
                        <th className="excel-col-num">#</th>
                        <th>Invoice No</th>
                        <th>Date</th>
                        <th>Product Name</th>
                        <th>Size</th>
                        <th>Color</th>
                        <th>Qty</th>
                        <th>Unit Price</th>
                        <th>Discount</th>
                        <th>Final Price</th>
                        <th>Paid</th>
                        <th>Due</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeCustomerValue.rows.map((row, idx) => (
                        <tr key={row.id}>
                          <td className="excel-col-num">{idx + 1}</td>
                          <td>{row.invoiceNumber}</td>
                          <td>{formatExcelCell(row.date)}</td>
                          <td>{formatExcelCell(row.productName)}</td>
                          <td>{formatExcelCell(row.size)}</td>
                          <td>{formatExcelCell(row.color)}</td>
                          <td>
                            <strong>{formatExcelCell(row.quantity)}</strong>
                          </td>
                          <td>{formatTakaCell(row.unitPrice)}</td>
                          <td>{row.discountLabel}</td>
                          <td className="analytics-sold-cell">
                            <strong>{formatTakaCell(row.finalPrice)}</strong>
                          </td>
                          <td>{formatTakaCell(row.paidAmount)}</td>
                          <td>{formatTakaCell(row.dueAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {confirmDialog && (
        <div
          className="modal-backdrop confirm-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-modal-title"
          onClick={() => setConfirmDialog(null)}
        >
          <div className="modal-card confirm-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2 id="confirm-modal-title" className="modal-title">
                {confirmDialog.title}
              </h2>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setConfirmDialog(null)}
                aria-label="Close confirmation"
              >
                <X />
              </button>
            </div>
            <p className="confirm-message">{confirmDialog.message}</p>
            <div className="confirm-actions">
              <button
                type="button"
                className="product-cancel-btn"
                onClick={() => setConfirmDialog(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className={
                  confirmDialog.variant === 'danger'
                    ? 'product-action-btn product-delete-btn confirm-danger-btn'
                    : 'product-save-btn'
                }
                onClick={() => {
                  const action = confirmDialog.onConfirm;
                  setConfirmDialog(null);
                  action();
                }}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
