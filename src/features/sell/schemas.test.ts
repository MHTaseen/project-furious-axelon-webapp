import { describe, expect, it } from 'vitest';
import {
  buildSaleWhatsAppUrl,
  computeCartTotals,
  offerFormSchema,
  quickCustomerSchema,
  voucherFormSchema,
} from '@/features/sell/schemas';
import type { PosCartItem, SaleWithDetails } from '@/features/sell/types';
import type { OfferRow, ShopRow } from '@/lib/database.types';

describe('Stage 4 POS schemas and cart math', () => {
  it('computes retail/wholesale prices, active seasonal offers, line/bill discounts and VAT', () => {
    const now = new Date('2026-11-30T10:00:00Z').getTime();
    const items: PosCartItem[] = [
      {
        variantId: 'v1',
        productId: 'p1',
        productName: 'Helmet',
        variantName: 'L',
        unitShort: 'pcs',
        retailPrice: 1000,
        wholesalePrice: 800,
        categoryId: 'cat1',
        brandId: 'br1',
        quantity: 2,
        discountType: 'fixed',
        discountValue: 100,
        trackSerials: false,
        serialsText: '',
      },
    ];
    const offers: OfferRow[] = [
      {
        id: 'o1',
        shop_id: 's1',
        name: 'Eid 10%',
        discount_type: 'percent',
        discount_value: 10,
        scope_type: 'product',
        scope_id: 'p1',
        starts_at: '2026-11-29T00:00:00Z',
        ends_at: '2026-12-05T00:00:00Z',
        is_active: true,
        deleted_at: null,
        deleted_by: null,
        created_at: '2026-11-29T00:00:00Z',
        updated_at: '2026-11-29T00:00:00Z',
        created_by: null,
      },
    ];

    // 2 * 1000 = 2000; 10% offer = 200; line fixed = 100 -> 1700; 10% bill disc = 170 -> 1530; 5% VAT = 76.5 -> 1606.5
    const totals = computeCartTotals(items, 'retail', offers, 'percent', 10, 5, now);
    expect(totals.subtotal).toBe(2000);
    expect(totals.offerDiscountTotal).toBe(200);
    expect(totals.lineDiscountTotal).toBe(100);
    expect(totals.billDiscountAmount).toBe(170);
    expect(totals.vatAmount).toBe(76.5);
    expect(totals.grandTotal).toBe(1606.5);
  });

  it('validates quick customer phone, offers window, and uppercase voucher codes', () => {
    const cust = quickCustomerSchema.parse({
      name: 'Karim',
      phone: '01812345678',
      customer_type: 'wholesale',
    });
    expect(cust.phone).toBe('+8801812345678');

    const badOffer = offerFormSchema.safeParse({
      name: 'Invalid',
      discount_type: 'percent',
      discount_value: 150,
      scope_type: 'all',
      starts_at: '2026-11-30T10:00',
      ends_at: '2026-12-01T10:00',
    });
    expect(badOffer.success).toBe(false);

    const voucher = voucherFormSchema.parse({ code: ' eid500 ', initial_amount: 500 });
    expect(voucher.code).toBe('EID500');
  });

  it('builds a clean WhatsApp receipt URL', () => {
    const shop = {
      name: 'Bike Parts',
      receipt_footer: 'Thank you!',
    } as ShopRow;
    const sale = {
      invoice_number: 'INV-BK-0001',
      sale_date: '2026-11-30',
      customerName: 'Karim',
      customerPhone: '+8801812345678',
      grand_total: 1000,
      paid_amount: 1000,
      due_amount: 0,
      items: [
        {
          product_name_snapshot: 'Helmet',
          variant_name_snapshot: 'Default',
          quantity: 1,
          line_total: 1000,
        },
      ],
    } as unknown as SaleWithDetails;

    const url = buildSaleWhatsAppUrl(shop, sale);
    expect(url.startsWith('https://wa.me/8801812345678?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('INV-BK-0001');
  });
});
