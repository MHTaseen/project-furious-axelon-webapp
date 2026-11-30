import { z } from 'zod';
import type {
  CustomerPaymentRow,
  SaleReturnRow,
  SaleRow,
  WhatsappTemplateRow,
} from '@/lib/database.types';
import { getDhakaISODate, normalizeBDPhone } from '@/lib/format';
import type { CustomerWithDue } from '@/features/sell/types';

const optionalBDPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((val, ctx) => {
    if (!val) return null;
    const normalized = normalizeBDPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid Bangladeshi phone number (e.g. 017XXXXXXXX)',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const customerFormSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(140),
  phone: optionalBDPhoneSchema,
  email: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v : null)),
  address: z.string().trim().max(300).optional().default(''),
  birthday: z.string().trim().optional().default(''),
  customer_type: z.enum(['retail', 'wholesale']).default('retail'),
  credit_limit: z.coerce.number().min(0, 'Credit limit cannot be negative').default(0),
  notes: z.string().trim().max(500).optional().default(''),
});

export type CustomerFormInput = z.input<typeof customerFormSchema>;
export type CustomerFormValues = z.output<typeof customerFormSchema>;

export const collectPaymentSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  payment_method: z.enum(['cash', 'bkash', 'nagad', 'card', 'bank']).default('cash'),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  sale_id: z.string().trim().optional().default(''),
  reference_no: z.string().trim().max(120).optional().default(''),
  note: z.string().trim().max(300).optional().default(''),
});

export type CollectPaymentInput = z.input<typeof collectPaymentSchema>;
export type CollectPaymentValues = z.output<typeof collectPaymentSchema>;

export const emiPlanSchema = z
  .object({
    customer_id: z.string().uuid('Choose a customer'),
    total_amount: z.coerce.number().positive('Total must be greater than 0'),
    down_payment: z.coerce.number().min(0, 'Down payment cannot be negative').default(0),
    num_installments: z.coerce.number().int().min(1).max(60),
    frequency: z.enum(['weekly', 'monthly']).default('monthly'),
    start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
    note: z.string().trim().max(300).optional().default(''),
  })
  .refine((d) => d.down_payment < d.total_amount, {
    message: 'Down payment must be less than total amount',
    path: ['down_payment'],
  });

export type EmiPlanInput = z.input<typeof emiPlanSchema>;
export type EmiPlanValues = z.output<typeof emiPlanSchema>;

export interface CustomerStatementEntry {
  id: string;
  date: string;
  createdAt: string;
  type: 'sale' | 'payment' | 'return';
  reference: string;
  description: string;
  debit: number;
  credit: number;
  runningBalance: number;
}

export function buildCustomerStatementRows(
  sales: SaleRow[],
  payments: CustomerPaymentRow[],
  returns: SaleReturnRow[],
): CustomerStatementEntry[] {
  const raw: Omit<CustomerStatementEntry, 'runningBalance'>[] = [];

  for (const s of sales) {
    raw.push({
      id: `sale-${s.id}`,
      date: s.sale_date,
      createdAt: s.created_at,
      type: 'sale',
      reference: s.invoice_number,
      description: s.note || 'Sale invoice',
      debit: Number(s.grand_total),
      credit: Number(s.paid_amount),
    });
  }

  for (const p of payments) {
    raw.push({
      id: `pay-${p.id}`,
      date: p.payment_date,
      createdAt: p.created_at,
      type: 'payment',
      reference: p.receipt_number,
      description: p.note || `Due collection (${p.payment_method.toUpperCase()})`,
      debit: 0,
      credit: Number(p.amount),
    });
  }

  for (const r of returns) {
    if (r.refund_method === 'credit') {
      raw.push({
        id: `ret-${r.id}`,
        date: r.return_date,
        createdAt: r.created_at,
        type: 'return',
        reference: r.return_number,
        description: r.reason,
        debit: 0,
        credit: Number(r.refund_amount),
      });
    }
  }

  raw.sort((a, b) =>
    a.date !== b.date ? a.date.localeCompare(b.date) : a.createdAt.localeCompare(b.createdAt),
  );

  let running = 0;
  return raw.map((e) => {
    running = Math.round((running + e.debit - e.credit) * 100) / 100;
    return { ...e, runningBalance: running };
  });
}

/**
 * Renders a WhatsApp template with `{{variable}}` placeholders cleanly.
 */
export function renderWhatsAppTemplate(
  template: WhatsappTemplateRow | undefined,
  locale: 'en' | 'bn',
  vars: Record<string, string>,
  fallback: string,
): string {
  const base =
    template && template.is_active !== false
      ? locale === 'bn'
        ? template.body_bn
        : template.body_en
      : fallback;
  return base.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? '');
}

/**
 * Builds a properly URL-encoded `https://wa.me/...` click-to-chat URL.
 */
export function buildWhatsAppLink(phone: string | null | undefined, message: string): string {
  const digits = phone ? phone.replace(/[^0-9]/g, '') : '';
  const encoded = encodeURIComponent(message);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export interface UpcomingBirthdayItem {
  customer: CustomerWithDue;
  daysUntil: number;
  isToday: boolean;
}

/**
 * Returns customers whose birthday is today or within the next `windowDays` (Asia/Dhaka date).
 */
export function getUpcomingBirthdays(
  customers: CustomerWithDue[],
  windowDays = 30,
  todayIso = getDhakaISODate(),
): UpcomingBirthdayItem[] {
  const [yStr, mStr, dStr] = todayIso.split('-');
  const todayYear = Number(yStr ?? 2026);
  const todayMs = Date.UTC(todayYear, Number(mStr ?? 1) - 1, Number(dStr ?? 1));

  const matches: UpcomingBirthdayItem[] = [];
  for (const c of customers) {
    if (!c.birthday) continue;
    const parts = c.birthday.split('-');
    const bMonth = Number(parts[1] ?? 0);
    const bDay = Number(parts[2] ?? 0);
    if (!bMonth || !bDay) continue;

    let nextMs = Date.UTC(todayYear, bMonth - 1, bDay);
    if (nextMs < todayMs) {
      nextMs = Date.UTC(todayYear + 1, bMonth - 1, bDay);
    }
    const daysUntil = Math.round((nextMs - todayMs) / (24 * 60 * 60 * 1000));
    if (daysUntil >= 0 && daysUntil <= windowDays) {
      matches.push({ customer: c, daysUntil, isToday: daysUntil === 0 });
    }
  }
  return matches.sort((a, b) => a.daysUntil - b.daysUntil);
}
