import { z } from 'zod';
import type { DiscountType, OfferRow, PriceTier, ShopRow } from '@/lib/database.types';
import { formatBDT, formatQty, normalizeBDPhone } from '@/lib/format';
import type { PosCartItem, QuotationWithDetails, SaleWithDetails } from '@/features/sell/types';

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

export const quickCustomerSchema = z.object({
  name: z.string().trim().min(1, 'Customer name is required').max(140),
  phone: optionalBDPhoneSchema,
  customer_type: z.enum(['retail', 'wholesale']).default('retail'),
  address: z.string().trim().max(300).optional().default(''),
});

export type QuickCustomerInput = z.input<typeof quickCustomerSchema>;
export type QuickCustomerValues = z.output<typeof quickCustomerSchema>;

export const offerFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Offer name is required').max(140),
    discount_type: z.enum(['percent', 'fixed']),
    discount_value: z.coerce.number().positive('Discount value must be greater than 0'),
    scope_type: z.enum(['all', 'category', 'brand', 'product']).default('all'),
    scope_id: z.string().trim().optional().default(''),
    starts_at: z.string().min(1, 'Start date/time is required'),
    ends_at: z.string().min(1, 'End date/time is required'),
  })
  .refine((d) => d.discount_type !== 'percent' || d.discount_value <= 100, {
    message: 'Percent discount cannot exceed 100%',
    path: ['discount_value'],
  })
  .refine((d) => new Date(d.ends_at).getTime() > new Date(d.starts_at).getTime(), {
    message: 'End date/time must be after start date/time',
    path: ['ends_at'],
  });

export type OfferFormInput = z.input<typeof offerFormSchema>;
export type OfferFormValues = z.output<typeof offerFormSchema>;

export const voucherFormSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3, 'Code must be at least 3 characters')
    .max(32)
    .transform((v) => v.toUpperCase()),
  initial_amount: z.coerce.number().positive('Amount must be greater than 0'),
  expires_at: z.string().trim().optional().default(''),
  notes: z.string().trim().max(300).optional().default(''),
});

export type VoucherFormInput = z.input<typeof voucherFormSchema>;
export type VoucherFormValues = z.output<typeof voucherFormSchema>;

export interface LineCalcPreview {
  unitPrice: number;
  lineGross: number;
  offerName: string | null;
  offerDiscount: number;
  lineDiscount: number;
  lineTotal: number;
}

export interface CartTotalsPreview {
  lines: LineCalcPreview[];
  subtotal: number;
  offerDiscountTotal: number;
  lineDiscountTotal: number;
  billDiscountAmount: number;
  vatAmount: number;
  grandTotal: number;
}

/**
 * Finds the best active seasonal offer for a cart item at `nowMs`.
 */
export function findBestOfferForItem(
  item: PosCartItem,
  lineGross: number,
  activeOffers: OfferRow[],
  nowMs: number,
): { offer: OfferRow | null; discount: number } {
  let bestOffer: OfferRow | null = null;
  let bestDisc = 0;

  for (const offer of activeOffers) {
    if (!offer.is_active) continue;
    const startMs = new Date(offer.starts_at).getTime();
    const endMs = new Date(offer.ends_at).getTime();
    if (nowMs < startMs || nowMs > endMs) continue;

    const matches =
      offer.scope_type === 'all' ||
      (offer.scope_type === 'category' && offer.scope_id === item.categoryId) ||
      (offer.scope_type === 'brand' && offer.scope_id === item.brandId) ||
      (offer.scope_type === 'product' && offer.scope_id === item.productId);

    if (!matches) continue;

    const disc =
      offer.discount_type === 'percent'
        ? Math.round(((lineGross * Number(offer.discount_value)) / 100) * 100) / 100
        : Math.min(lineGross, Math.round(Number(offer.discount_value) * item.quantity * 100) / 100);

    if (disc > bestDisc) {
      bestDisc = disc;
      bestOffer = offer;
    }
  }

  return { offer: bestOffer, discount: bestDisc };
}

/**
 * Computes live POS totals (UI display preview — PostgreSQL `create_sale` recalculates authoritatively).
 */
export function computeCartTotals(
  items: PosCartItem[],
  priceTier: PriceTier,
  activeOffers: OfferRow[],
  billDiscountType: DiscountType,
  billDiscountValue: number,
  vatPercent: number,
  nowMs: number,
): CartTotalsPreview {
  const lines: LineCalcPreview[] = [];
  let subtotal = 0;
  let offerDiscountTotal = 0;
  let lineDiscountTotal = 0;

  for (const item of items) {
    const unitPrice =
      priceTier === 'wholesale' && item.wholesalePrice > 0 ? item.wholesalePrice : item.retailPrice;
    const lineGross = Math.round(item.quantity * unitPrice * 100) / 100;
    const { offer, discount: offerDisc } = findBestOfferForItem(
      item,
      lineGross,
      activeOffers,
      nowMs,
    );

    let lineDisc = 0;
    if (item.discountType === 'percent' && item.discountValue > 0) {
      lineDisc =
        Math.round((((lineGross - offerDisc) * Math.min(100, item.discountValue)) / 100) * 100) /
        100;
    } else if (item.discountType === 'fixed' && item.discountValue > 0) {
      lineDisc = Math.min(lineGross - offerDisc, Math.round(item.discountValue * 100) / 100);
    }

    const lineTotal = Math.max(0, Math.round((lineGross - offerDisc - lineDisc) * 100) / 100);

    lines.push({
      unitPrice,
      lineGross,
      offerName: offer?.name ?? null,
      offerDiscount: offerDisc,
      lineDiscount: lineDisc,
      lineTotal,
    });

    subtotal += lineGross;
    offerDiscountTotal += offerDisc;
    lineDiscountTotal += lineDisc;
  }

  subtotal = Math.round(subtotal * 100) / 100;
  offerDiscountTotal = Math.round(offerDiscountTotal * 100) / 100;
  lineDiscountTotal = Math.round(lineDiscountTotal * 100) / 100;

  const afterLine = Math.max(
    0,
    Math.round((subtotal - offerDiscountTotal - lineDiscountTotal) * 100) / 100,
  );

  let billDiscountAmount = 0;
  if (billDiscountType === 'percent' && billDiscountValue > 0) {
    billDiscountAmount =
      Math.round(((afterLine * Math.min(100, billDiscountValue)) / 100) * 100) / 100;
  } else if (billDiscountType === 'fixed' && billDiscountValue > 0) {
    billDiscountAmount = Math.min(afterLine, Math.round(billDiscountValue * 100) / 100);
  }

  const taxable = Math.max(0, Math.round((afterLine - billDiscountAmount) * 100) / 100);
  const vatAmount = Math.round(((taxable * Math.max(0, vatPercent)) / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + vatAmount) * 100) / 100;

  return {
    lines,
    subtotal,
    offerDiscountTotal,
    lineDiscountTotal,
    billDiscountAmount,
    vatAmount,
    grandTotal,
  };
}

/**
 * Builds a clean WhatsApp click-to-chat receipt message URL.
 */
export function buildSaleWhatsAppUrl(shop: ShopRow, sale: SaleWithDetails): string {
  const lines = [
    `*${shop.name}*`,
    `Invoice: ${sale.invoice_number}`,
    `Date: ${sale.sale_date}`,
    ...(sale.customerName ? [`Customer: ${sale.customerName}`] : []),
    '',
    ...sale.items.map(
      (i, idx) =>
        `${idx + 1}. ${i.product_name_snapshot}${i.variant_name_snapshot !== 'Default' ? ` (${i.variant_name_snapshot})` : ''} × ${formatQty(i.quantity)} = ${formatBDT(i.line_total)}`,
    ),
    '',
    `*Total: ${formatBDT(sale.grand_total)}*`,
    `Paid: ${formatBDT(sale.paid_amount)}`,
    ...(Number(sale.due_amount) > 0 ? [`*Due: ${formatBDT(sale.due_amount)}*`] : []),
    ...(shop.receipt_footer ? ['', shop.receipt_footer] : []),
  ];

  const text = encodeURIComponent(lines.join('\n'));
  const phoneDigits = sale.customerPhone ? sale.customerPhone.replace(/[^0-9]/g, '') : '';
  return phoneDigits ? `https://wa.me/${phoneDigits}?text=${text}` : `https://wa.me/?text=${text}`;
}

/**
 * Builds a WhatsApp click-to-chat message URL for a quotation.
 */
export function buildQuotationWhatsAppUrl(shop: ShopRow, quote: QuotationWithDetails): string {
  const lines = [
    `*Quotation: ${quote.quotation_number}*`,
    `From: ${shop.name}`,
    ...(quote.customerName ? [`To: ${quote.customerName}`] : []),
    `Date: ${quote.quote_date}`,
    ...(quote.valid_until ? [`Valid until: ${quote.valid_until}`] : []),
    '',
    ...quote.items.map(
      (i, idx) =>
        `${idx + 1}. ${i.product_name_snapshot}${i.variant_name_snapshot !== 'Default' ? ` (${i.variant_name_snapshot})` : ''} × ${formatQty(i.quantity)} @ ${formatBDT(i.unit_price)} = ${formatBDT(i.line_total)}`,
    ),
    '',
    `*Total: ${formatBDT(quote.total_amount)}*`,
    ...(quote.note ? [`Note: ${quote.note}`] : []),
  ];

  const text = encodeURIComponent(lines.join('\n'));
  const phoneDigits = quote.customerPhone ? quote.customerPhone.replace(/[^0-9]/g, '') : '';
  return phoneDigits ? `https://wa.me/${phoneDigits}?text=${text}` : `https://wa.me/?text=${text}`;
}
