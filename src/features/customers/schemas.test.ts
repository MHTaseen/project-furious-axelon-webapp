import { describe, expect, it } from 'vitest';
import {
  buildCustomerStatementRows,
  buildWhatsAppLink,
  getUpcomingBirthdays,
  renderWhatsAppTemplate,
} from '@/features/customers/schemas';
import type { CustomerWithDue } from '@/features/sell/types';
import type { CustomerPaymentRow, SaleRow, WhatsappTemplateRow } from '@/lib/database.types';

describe('Stage 5 customers, birthdays and WhatsApp helpers', () => {
  it('computes customer statement running balance accurately', () => {
    const sales = [
      {
        id: 's1',
        sale_date: '2026-11-28',
        created_at: '2026-11-28T06:00:00Z',
        invoice_number: 'INV-BK-0001',
        grand_total: 1500,
        paid_amount: 500,
        note: '',
      },
    ] as SaleRow[];
    const payments = [
      {
        id: 'p1',
        payment_date: '2026-11-29',
        created_at: '2026-11-29T06:00:00Z',
        receipt_number: 'RCP-BK-0001',
        amount: 600,
        payment_method: 'bkash',
        note: '',
      },
    ] as CustomerPaymentRow[];

    const rows = buildCustomerStatementRows(sales, payments, []);
    expect(rows.map((r) => r.runningBalance)).toEqual([1000, 400]);
  });

  it('finds today and upcoming birthdays within 30 days', () => {
    const customers = [
      { id: 'c1', name: 'Today Person', birthday: '1995-11-30' },
      { id: 'c2', name: 'Next Week', birthday: '1990-12-05' },
      { id: 'c3', name: 'Far Away', birthday: '1990-06-15' },
    ] as CustomerWithDue[];

    const res = getUpcomingBirthdays(customers, 30, '2026-11-30');
    expect(res.map((r) => ({ id: r.customer.id, days: r.daysUntil, today: r.isToday }))).toEqual([
      { id: 'c1', days: 0, today: true },
      { id: 'c2', days: 5, today: false },
    ]);
  });

  it('renders bilingual WhatsApp templates and encodes wa.me links', () => {
    const tpl = {
      body_en: 'Hi {{customer_name}}, due {{amount}} at {{shop_name}}.',
      body_bn: 'হ্যালো {{customer_name}}, বকেয়া {{amount}}।',
    } as WhatsappTemplateRow;

    const msg = renderWhatsAppTemplate(
      tpl,
      'en',
      { customer_name: 'Karim', amount: '৳500.00', shop_name: 'Bike Parts' },
      '',
    );
    expect(msg).toBe('Hi Karim, due ৳500.00 at Bike Parts.');
    expect(
      buildWhatsAppLink('+8801712345678', msg).startsWith('https://wa.me/8801712345678?text='),
    ).toBe(true);
  });
});
