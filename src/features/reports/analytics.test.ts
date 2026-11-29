import { describe, expect, it } from 'vitest';
import {
  buildBestSellers,
  buildDailySalesSeries,
  buildDuesAging,
  buildPaymentBreakdown,
  buildStaffDiscounts,
} from '@/features/reports/analytics';
import type { SaleItemRow, SalePaymentRow, SaleRow } from '@/lib/database.types';

describe('Stage 7 reports analytics', () => {
  it('computes daily series, best sellers, payment breakdown, staff discounts and dues aging', () => {
    const sales = [
      {
        id: 's1',
        sale_date: '2026-11-30',
        grand_total: 1000,
        due_amount: 200,
        line_discount_total: 50,
        bill_discount_amount: 0,
        created_by: 'u1',
        created_at: '2026-11-30T06:00:00Z',
      },
      {
        id: 's2',
        sale_date: '2026-10-15',
        grand_total: 2000,
        due_amount: 500,
        line_discount_total: 0,
        bill_discount_amount: 100,
        created_by: 'u1',
        created_at: '2026-10-15T08:00:00Z',
      },
    ] as SaleRow[];

    expect(buildDailySalesSeries(sales)).toEqual([
      { date: '2026-10-15', revenue: 2000, bills: 1 },
      { date: '2026-11-30', revenue: 1000, bills: 1 },
    ]);

    const aging = buildDuesAging(sales, '2026-11-30');
    expect(aging[0]).toEqual({ bucket: '0-30', amount: 200, count: 1 });
    expect(aging[1]).toEqual({ bucket: '31-60', amount: 500, count: 1 });

    const staff = buildStaffDiscounts(sales, new Map([['u1', 'Rahim']]));
    expect(staff[0]).toEqual({
      staffId: 'u1',
      staffName: 'Rahim',
      bills: 2,
      salesTotal: 3000,
      discountGiven: 150,
    });

    const items = [
      {
        variant_id: 'v1',
        product_name_snapshot: 'Helmet',
        variant_name_snapshot: 'L',
        quantity: 2,
        line_total: 2000,
      },
      {
        variant_id: 'v1',
        product_name_snapshot: 'Helmet',
        variant_name_snapshot: 'L',
        quantity: 1,
        line_total: 1000,
      },
    ] as SaleItemRow[];
    expect(buildBestSellers(items)[0]?.qtySold).toBe(3);

    const pays = [
      { payment_method: 'cash', amount: 800 },
      { payment_method: 'bkash', amount: 1500 },
    ] as SalePaymentRow[];
    expect(buildPaymentBreakdown(pays)[0]?.method).toBe('bkash');
  });
});
