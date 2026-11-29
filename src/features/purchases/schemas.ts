import { z } from 'zod';
import type {
  PaymentMethod,
  PurchaseReturnRow,
  PurchaseRow,
  SupplierPaymentRow,
  SupplierRow,
} from '@/lib/database.types';
import { formatBDT, formatQty, normalizeBDPhone } from '@/lib/format';
import type { PurchaseOrderWithDetails, SupplierStatementEntry } from '@/features/purchases/types';

export const PAYMENT_METHODS: PaymentMethod[] = ['cash', 'bkash', 'nagad', 'card', 'bank'];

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

export const supplierFormSchema = z.object({
  name: z.string().trim().min(1, 'Supplier name is required').max(140),
  phone: optionalBDPhoneSchema,
  address: z.string().trim().max(300).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export type SupplierFormInput = z.input<typeof supplierFormSchema>;
export type SupplierFormValues = z.output<typeof supplierFormSchema>;

export const purchaseLineItemSchema = z.object({
  variant_id: z.string().uuid('Choose a product'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit_cost: z.coerce.number().min(0, 'Buying price cannot be negative'),
  expiry_date: z.string().trim().optional().default(''),
  batch_code: z.string().trim().max(64).optional().default(''),
  serials_text: z.string().optional().default(''),
});

export const purchaseFormSchema = z.object({
  supplier_id: z.string().uuid('Choose a supplier'),
  purchase_order_id: z.string().uuid().nullable().optional().default(null),
  purchase_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  paid_amount: z.coerce.number().min(0, 'Paid amount cannot be negative'),
  payment_method: z.enum(['cash', 'bkash', 'nagad', 'card', 'bank']).default('cash'),
  payment_reference: z.string().trim().max(120).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  items: z.array(purchaseLineItemSchema).min(1, 'Add at least one item'),
});

export type PurchaseFormInput = z.input<typeof purchaseFormSchema>;
export type PurchaseFormValues = z.output<typeof purchaseFormSchema>;

export const purchaseOrderLineSchema = z.object({
  variant_id: z.string().uuid('Choose a product'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  unit_cost: z.coerce.number().min(0, 'Buying price cannot be negative'),
});

export const purchaseOrderFormSchema = z.object({
  supplier_id: z.string().uuid('Choose a supplier'),
  order_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  expected_date: z.string().trim().optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
  items: z.array(purchaseOrderLineSchema).min(1, 'Add at least one item'),
});

export type PurchaseOrderFormInput = z.input<typeof purchaseOrderFormSchema>;
export type PurchaseOrderFormValues = z.output<typeof purchaseOrderFormSchema>;

export const supplierPaymentSchema = z.object({
  amount: z.coerce.number().positive('Amount must be greater than 0'),
  payment_method: z.enum(['cash', 'bkash', 'nagad', 'card', 'bank']).default('cash'),
  payment_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  reference_no: z.string().trim().max(120).optional().default(''),
  note: z.string().trim().max(500).optional().default(''),
});

export type SupplierPaymentFormInput = z.input<typeof supplierPaymentSchema>;
export type SupplierPaymentFormValues = z.output<typeof supplierPaymentSchema>;

export const purchaseReturnSchema = z.object({
  supplier_id: z.string().uuid('Choose a supplier'),
  purchase_id: z.string().trim().optional().default(''),
  variant_id: z.string().uuid('Choose a product'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  return_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  reason: z.string().trim().min(1, 'Reason is required').max(300),
});

export type PurchaseReturnFormInput = z.input<typeof purchaseReturnSchema>;
export type PurchaseReturnFormValues = z.output<typeof purchaseReturnSchema>;

export const damageFormSchema = z.object({
  variant_id: z.string().uuid('Choose a product'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  damage_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
  reason: z.string().trim().min(1, 'Reason is required').max(300),
});

export type DamageFormInput = z.input<typeof damageFormSchema>;
export type DamageFormValues = z.output<typeof damageFormSchema>;

export const stockTransferFormSchema = z
  .object({
    from_shop_id: z.string().uuid('Choose source shop'),
    to_shop_id: z.string().uuid('Choose destination shop'),
    from_variant_id: z.string().uuid('Choose source item'),
    to_variant_id: z.string().uuid('Choose destination item'),
    quantity: z.coerce.number().positive('Quantity must be greater than 0'),
    transfer_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
    note: z.string().trim().max(300).optional().default(''),
  })
  .refine((data) => data.from_shop_id !== data.to_shop_id, {
    message: 'Choose two different shops',
    path: ['to_shop_id'],
  });

export type StockTransferFormInput = z.input<typeof stockTransferFormSchema>;
export type StockTransferFormValues = z.output<typeof stockTransferFormSchema>;

/**
 * Parses comma or newline separated serial numbers into a clean unique-trimmed list.
 */
export function parseSerialNumbersText(text: string): string[] {
  return text
    .split(/[\r\n,]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/**
 * Computes line total rounded to 2 decimal places (display preview only; DB calculates authoritatively).
 */
export function computeLineTotal(quantity: number, unitCost: number): number {
  if (!Number.isFinite(quantity) || !Number.isFinite(unitCost)) return 0;
  return Math.round(quantity * unitCost * 100) / 100;
}

/**
 * Builds a chronological supplier statement ledger with running balance.
 */
export function buildSupplierStatementRows(
  purchases: PurchaseRow[],
  payments: SupplierPaymentRow[],
  returns: PurchaseReturnRow[],
): SupplierStatementEntry[] {
  const raw: Omit<SupplierStatementEntry, 'runningBalance'>[] = [];

  for (const p of purchases) {
    raw.push({
      id: `pur-${p.id}`,
      date: p.purchase_date,
      createdAt: p.created_at,
      type: 'purchase',
      reference: p.purchase_number,
      description: p.note || 'Purchase received',
      debit: Number(p.total_amount),
      credit: 0,
    });
  }

  for (const pay of payments) {
    const methodLabel = pay.payment_method.toUpperCase();
    raw.push({
      id: `pay-${pay.id}`,
      date: pay.payment_date,
      createdAt: pay.created_at,
      type: 'payment',
      reference: pay.reference_no || methodLabel,
      description: pay.note || `Payment (${methodLabel})`,
      debit: 0,
      credit: Number(pay.amount),
    });
  }

  for (const ret of returns) {
    raw.push({
      id: `ret-${ret.id}`,
      date: ret.return_date,
      createdAt: ret.created_at,
      type: 'return',
      reference: ret.return_number,
      description: ret.reason,
      debit: 0,
      credit: Number(ret.total_amount),
    });
  }

  raw.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return a.createdAt.localeCompare(b.createdAt);
  });

  let running = 0;
  return raw.map((entry) => {
    running = Math.round((running + entry.debit - entry.credit) * 100) / 100;
    return { ...entry, runningBalance: running };
  });
}

/**
 * Builds a safe WhatsApp click-to-chat URL (`https://wa.me/...`) for sending a Purchase Order.
 */
export function buildPurchaseOrderWhatsAppUrl(
  shopName: string,
  po: PurchaseOrderWithDetails,
): string {
  const lines = [
    `*Purchase Order: ${po.po_number}*`,
    `From: ${shopName}`,
    `To: ${po.supplierName}`,
    `Date: ${po.order_date}`,
    ...(po.expected_date ? [`Expected: ${po.expected_date}`] : []),
    '',
    '*Items:*',
    ...po.items.map(
      (item, idx) =>
        `${idx + 1}. ${item.variantLabel} — ${formatQty(item.quantity)} ${item.unitShort} x ${formatBDT(item.unit_cost)} = ${formatBDT(item.line_total)}`,
    ),
    '',
    `*Total: ${formatBDT(po.total_amount)}*`,
    ...(po.note ? [`Note: ${po.note}`] : []),
  ];

  const text = encodeURIComponent(lines.join('\n'));
  const phoneDigits = po.supplierPhone ? po.supplierPhone.replace(/[^0-9]/g, '') : '';
  return phoneDigits ? `https://wa.me/${phoneDigits}?text=${text}` : `https://wa.me/?text=${text}`;
}

/**
 * Builds a WhatsApp click-to-chat URL summarizing a supplier's current due balance.
 */
export function buildSupplierDueWhatsAppUrl(shopName: string, supplier: SupplierRow): string {
  const bal = Number(supplier.balance);
  const balanceLine =
    bal < 0
      ? `Supplier Credit (Owes Us): ${formatBDT(Math.abs(bal))}`
      : `Current Due Balance: ${formatBDT(bal)}`;
  const lines = [
    `*Supplier Account Summary*`,
    `Shop: ${shopName}`,
    `Supplier: ${supplier.name}`,
    balanceLine,
  ];
  const text = encodeURIComponent(lines.join('\n'));
  const phoneDigits = supplier.phone ? supplier.phone.replace(/[^0-9]/g, '') : '';
  return phoneDigits ? `https://wa.me/${phoneDigits}?text=${text}` : `https://wa.me/?text=${text}`;
}
