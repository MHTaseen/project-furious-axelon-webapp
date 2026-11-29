import type { SaleItemRow, SalePaymentRow, SaleRow } from '@/lib/database.types';
import { APP_TIMEZONE } from '@/lib/format';

export interface DailySalesPoint {
  date: string;
  revenue: number;
  bills: number;
}

export interface BestSellerRow {
  variantId: string;
  productName: string;
  variantName: string;
  qtySold: number;
  revenue: number;
}

export interface PatternBucket {
  label: string;
  revenue: number;
  bills: number;
}

export interface PaymentBreakdownRow {
  method: string;
  amount: number;
  count: number;
}

export interface StaffDiscountRow {
  staffId: string;
  staffName: string;
  bills: number;
  salesTotal: number;
  discountGiven: number;
}

export interface DuesAgingBucket {
  bucket: '0-30' | '31-60' | '61-90' | '90+';
  amount: number;
  count: number;
}

export function buildDailySalesSeries(sales: SaleRow[]): DailySalesPoint[] {
  const map = new Map<string, { revenue: number; bills: number }>();
  for (const s of sales) {
    const prev = map.get(s.sale_date) ?? { revenue: 0, bills: 0 };
    map.set(s.sale_date, {
      revenue: Math.round((prev.revenue + Number(s.grand_total)) * 100) / 100,
      bills: prev.bills + 1,
    });
  }
  return Array.from(map.entries())
    .map(([date, v]) => ({ date, revenue: v.revenue, bills: v.bills }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function buildBestSellers(items: SaleItemRow[]): BestSellerRow[] {
  const map = new Map<string, BestSellerRow>();
  for (const item of items) {
    const existing = map.get(item.variant_id);
    if (existing) {
      existing.qtySold = Math.round((existing.qtySold + Number(item.quantity)) * 1000) / 1000;
      existing.revenue = Math.round((existing.revenue + Number(item.line_total)) * 100) / 100;
    } else {
      map.set(item.variant_id, {
        variantId: item.variant_id,
        productName: item.product_name_snapshot,
        variantName: item.variant_name_snapshot,
        qtySold: Number(item.quantity),
        revenue: Number(item.line_total),
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.revenue - a.revenue);
}

export function buildPaymentBreakdown(payments: SalePaymentRow[]): PaymentBreakdownRow[] {
  const map = new Map<string, { amount: number; count: number }>();
  for (const p of payments) {
    const prev = map.get(p.payment_method) ?? { amount: 0, count: 0 };
    map.set(p.payment_method, {
      amount: Math.round((prev.amount + Number(p.amount)) * 100) / 100,
      count: prev.count + 1,
    });
  }
  return Array.from(map.entries())
    .map(([method, v]) => ({ method, amount: v.amount, count: v.count }))
    .sort((a, b) => b.amount - a.amount);
}

export function buildHourlyPattern(sales: SaleRow[]): PatternBucket[] {
  const buckets = Array.from({ length: 24 }, (_, h) => ({
    label: `${String(h).padStart(2, '0')}:00`,
    revenue: 0,
    bills: 0,
  }));
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: APP_TIMEZONE,
    hour: '2-digit',
    hour12: false,
  });

  for (const s of sales) {
    const h = Number(fmt.format(new Date(s.created_at))) % 24;
    const slot = buckets[h];
    if (slot) {
      slot.revenue = Math.round((slot.revenue + Number(s.grand_total)) * 100) / 100;
      slot.bills += 1;
    }
  }
  return buckets;
}

export function buildWeekdayPattern(sales: SaleRow[]): PatternBucket[] {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const map = new Map<string, PatternBucket>(
    days.map((d) => [d, { label: d, revenue: 0, bills: 0 }]),
  );
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIMEZONE,
    weekday: 'short',
  });

  for (const s of sales) {
    const wd = fmt.format(new Date(s.created_at));
    const slot = map.get(wd);
    if (slot) {
      slot.revenue = Math.round((slot.revenue + Number(s.grand_total)) * 100) / 100;
      slot.bills += 1;
    }
  }
  return days.map((d) => map.get(d) ?? { label: d, revenue: 0, bills: 0 });
}

export function buildStaffDiscounts(
  sales: SaleRow[],
  staffNameMap: Map<string, string>,
): StaffDiscountRow[] {
  const map = new Map<string, StaffDiscountRow>();
  for (const s of sales) {
    const key = s.created_by ?? 'unknown';
    const disc = Number(s.line_discount_total) + Number(s.bill_discount_amount);
    const prev = map.get(key);
    if (prev) {
      prev.bills += 1;
      prev.salesTotal = Math.round((prev.salesTotal + Number(s.grand_total)) * 100) / 100;
      prev.discountGiven = Math.round((prev.discountGiven + disc) * 100) / 100;
    } else {
      map.set(key, {
        staffId: key,
        staffName: staffNameMap.get(key) ?? 'Staff',
        bills: 1,
        salesTotal: Number(s.grand_total),
        discountGiven: Math.round(disc * 100) / 100,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.salesTotal - a.salesTotal);
}

export function buildDuesAging(sales: SaleRow[], todayIso: string): DuesAgingBucket[] {
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  const buckets: DuesAgingBucket[] = [
    { bucket: '0-30', amount: 0, count: 0 },
    { bucket: '31-60', amount: 0, count: 0 },
    { bucket: '61-90', amount: 0, count: 0 },
    { bucket: '90+', amount: 0, count: 0 },
  ];

  for (const s of sales) {
    const due = Number(s.due_amount);
    if (due <= 0) continue;
    const saleMs = new Date(`${s.sale_date}T00:00:00Z`).getTime();
    const ageDays = Math.max(0, Math.floor((todayMs - saleMs) / (24 * 60 * 60 * 1000)));
    const idx = ageDays <= 30 ? 0 : ageDays <= 60 ? 1 : ageDays <= 90 ? 2 : 3;
    const slot = buckets[idx];
    if (slot) {
      slot.amount = Math.round((slot.amount + due) * 100) / 100;
      slot.count += 1;
    }
  }
  return buckets;
}
