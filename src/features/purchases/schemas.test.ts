import { describe, expect, it } from 'vitest';
import {
  buildPurchaseOrderWhatsAppUrl,
  buildSupplierStatementRows,
  computeLineTotal,
  parseSerialNumbersText,
  stockTransferFormSchema,
  supplierFormSchema,
} from '@/features/purchases/schemas';
import type { PurchaseOrderWithDetails } from '@/features/purchases/types';
import type { PurchaseReturnRow, PurchaseRow, SupplierPaymentRow } from '@/lib/database.types';

describe('Stage 3 purchases schemas and helpers', () => {
  it('validates and normalizes supplier BD phone numbers', () => {
    const valid = supplierFormSchema.parse({
      name: 'Dhaka Auto Traders',
      phone: '01712345678',
      address: 'Bangshal',
      notes: '',
    });
    expect(valid.phone).toBe('+8801712345678');

    const noPhone = supplierFormSchema.parse({
      name: 'Mirpur Garments',
      phone: '',
    });
    expect(noPhone.phone).toBeNull();

    const invalid = supplierFormSchema.safeParse({
      name: 'Bad Phone Supplier',
      phone: '01100000000',
    });
    expect(invalid.success).toBe(false);
  });

  it('rejects stock transfer between the same shop', () => {
    const shopId = '11111111-1111-4111-8111-111111111111';
    const res = stockTransferFormSchema.safeParse({
      from_shop_id: shopId,
      to_shop_id: shopId,
      from_variant_id: '22222222-2222-4222-8222-222222222222',
      to_variant_id: '33333333-3333-4333-8333-333333333333',
      quantity: 2,
      transfer_date: '2026-11-30',
    });
    expect(res.success).toBe(false);
  });

  it('parses serial numbers cleanly and rounds line totals to 2 decimals', () => {
    expect(parseSerialNumbersText('SN-1, SN-2\n SN-3 ,')).toEqual(['SN-1', 'SN-2', 'SN-3']);
    expect(computeLineTotal(3, 199.333)).toBe(598);
  });

  it('builds chronological supplier statement running balances accurately', () => {
    const purchases: PurchaseRow[] = [
      {
        id: 'p1',
        shop_id: 's1',
        supplier_id: 'sup1',
        purchase_order_id: null,
        purchase_number: 'PUR-BK-0001',
        purchase_date: '2026-11-28',
        total_amount: 10000,
        paid_amount: 4000,
        due_amount: 6000,
        payment_method: 'cash',
        payment_reference: '',
        note: 'Initial batch',
        deleted_at: null,
        deleted_by: null,
        created_at: '2026-11-28T06:00:00Z',
        updated_at: '2026-11-28T06:00:00Z',
        created_by: null,
      },
    ];
    const payments: SupplierPaymentRow[] = [
      {
        id: 'pay1',
        shop_id: 's1',
        supplier_id: 'sup1',
        purchase_id: 'p1',
        payment_date: '2026-11-28',
        amount: 4000,
        payment_method: 'cash',
        reference_no: '',
        note: 'Paid on receipt',
        created_at: '2026-11-28T06:01:00Z',
        updated_at: '2026-11-28T06:01:00Z',
        created_by: null,
      },
      {
        id: 'pay2',
        shop_id: 's1',
        supplier_id: 'sup1',
        purchase_id: null,
        payment_date: '2026-11-29',
        amount: 2500,
        payment_method: 'bkash',
        reference_no: 'TRX123',
        note: 'Partial settlement',
        created_at: '2026-11-29T08:00:00Z',
        updated_at: '2026-11-29T08:00:00Z',
        created_by: null,
      },
    ];
    const returns: PurchaseReturnRow[] = [
      {
        id: 'ret1',
        shop_id: 's1',
        supplier_id: 'sup1',
        purchase_id: 'p1',
        return_number: 'PR-BK-0001',
        return_date: '2026-11-30',
        variant_id: 'v1',
        quantity: 1,
        unit_cost: 500,
        total_amount: 500,
        reason: 'Defective',
        created_at: '2026-11-30T05:00:00Z',
        updated_at: '2026-11-30T05:00:00Z',
        created_by: null,
      },
    ];

    const rows = buildSupplierStatementRows(purchases, payments, returns);
    expect(rows.map((r) => r.runningBalance)).toEqual([10000, 6000, 3500, 3000]);

    // When a return exceeds remaining due, running balance goes negative (supplier owes us credit)
    const firstPayment = payments[0];
    if (!firstPayment) throw new Error('expected test payment');
    const creditRows = buildSupplierStatementRows(
      purchases,
      [
        {
          ...firstPayment,
          amount: 10000,
        },
      ],
      returns,
    );
    expect(creditRows.map((r) => r.runningBalance)).toEqual([10000, 0, -500]);
  });

  it('builds a clean WhatsApp click-to-chat URL for purchase orders', () => {
    const po: PurchaseOrderWithDetails = {
      id: 'po1',
      shop_id: 's1',
      supplier_id: 'sup1',
      po_number: 'PO-BK-0001',
      order_date: '2026-11-30',
      expected_date: null,
      status: 'draft',
      total_amount: 5000,
      note: 'Urgent',
      converted_purchase_id: null,
      deleted_at: null,
      deleted_by: null,
      created_at: '2026-11-30T05:00:00Z',
      updated_at: '2026-11-30T05:00:00Z',
      created_by: null,
      supplierName: 'Dhaka Auto',
      supplierPhone: '+8801712345678',
      items: [
        {
          id: 'i1',
          shop_id: 's1',
          purchase_order_id: 'po1',
          variant_id: 'v1',
          quantity: 10,
          unit_cost: 500,
          line_total: 5000,
          created_at: '2026-11-30T05:00:00Z',
          updated_at: '2026-11-30T05:00:00Z',
          created_by: null,
          variantLabel: 'Brake Pad',
          unitShort: 'pcs',
        },
      ],
    };
    const url = buildPurchaseOrderWhatsAppUrl('Bike Parts & Accessories', po);
    expect(url.startsWith('https://wa.me/8801712345678?text=')).toBe(true);
    expect(decodeURIComponent(url)).toContain('PO-BK-0001');
    expect(decodeURIComponent(url)).toContain('Brake Pad');
  });
});
