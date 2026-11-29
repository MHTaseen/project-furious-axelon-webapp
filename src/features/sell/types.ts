import type {
  CustomerRow,
  DiscountType,
  GiftVoucherRow,
  HeldBillRow,
  OfferRow,
  PriceTier,
  QuotationItemRow,
  QuotationRow,
  SaleItemRow,
  SalePaymentMethod,
  SalePaymentRow,
  SaleRow,
} from '@/lib/database.types';

export type SellHubTab = 'pos' | 'sales' | 'quotations' | 'offers';

export interface PosProductOption {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  label: string;
  partNumber: string | null;
  categoryId: string | null;
  brandId: string | null;
  categoryName: string;
  brandName: string;
  sku: string | null;
  barcode: string | null;
  retailPrice: number;
  wholesalePrice: number;
  stockQty: number;
  unitShort: string;
  productType: 'standard' | 'combo';
  trackSerials: boolean;
  photoUrl: string | null;
  compatibleModels: string[];
}

export interface PosCartItem {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  unitShort: string;
  retailPrice: number;
  wholesalePrice: number;
  categoryId: string | null;
  brandId: string | null;
  quantity: number;
  discountType: DiscountType;
  discountValue: number;
  trackSerials: boolean;
  serialsText: string;
}

export interface PosPaymentLine {
  id: string;
  method: SalePaymentMethod;
  amount: number;
  referenceNo: string;
  voucherCode: string;
  pointsRedeemed: number;
}

export interface CustomerWithDue extends CustomerRow {
  shopDue: number;
  totalDue: number;
}

export interface SaleWithDetails extends SaleRow {
  customerName: string | null;
  customerPhone: string | null;
  items: SaleItemRow[];
  payments: SalePaymentRow[];
}

export interface QuotationWithDetails extends QuotationRow {
  customerName: string | null;
  customerPhone: string | null;
  items: QuotationItemRow[];
}

export interface CreateSaleResult {
  sale_id: string;
  invoice_number: string;
  grand_total: number;
  paid_amount: number;
  due_amount: number;
  idempotent_hit: boolean;
}

export interface ExchangeSaleResult {
  exchange_id: string;
  return_id: string;
  new_sale_id: string;
  new_invoice_number: string;
  return_amount: number;
  new_total: number;
  price_difference: number;
}

export interface HeldBillPayload {
  priceTier: PriceTier;
  billDiscountType: DiscountType;
  billDiscountValue: number;
  note: string;
  items: PosCartItem[];
}

export type { GiftVoucherRow, HeldBillRow, OfferRow };
