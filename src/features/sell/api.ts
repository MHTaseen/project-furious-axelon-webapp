import { getSupabaseClient } from '@/lib/supabase';
import type {
  AppSettingsRow,
  CustomerRow,
  CustomerShopBalanceRow,
  DiscountType,
  GiftVoucherRow,
  HeldBillRow,
  Json,
  OfferRow,
  PriceTier,
  QuotationItemRow,
  QuotationRow,
  QuotationStatus,
  RefundMethod,
  SaleItemRow,
  SalePaymentRow,
  SaleRow,
} from '@/lib/database.types';
import { parseSerialNumbersText } from '@/features/purchases/schemas';
import type { ProductWithDetails } from '@/features/products/types';
import type {
  OfferFormValues,
  QuickCustomerValues,
  VoucherFormValues,
} from '@/features/sell/schemas';
import type {
  CreateSaleResult,
  CustomerWithDue,
  ExchangeSaleResult,
  HeldBillPayload,
  PosCartItem,
  PosPaymentLine,
  PosProductOption,
  QuotationWithDetails,
  SaleWithDetails,
} from '@/features/sell/types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export function buildPosProductOptions(products: ProductWithDetails[]): PosProductOption[] {
  const list: PosProductOption[] = [];
  for (const p of products) {
    if (!p.is_active) continue;
    const unitShort = p.unit?.short_name ?? 'pcs';
    for (const v of p.variants) {
      if (!v.is_active) continue;
      list.push({
        variantId: v.id,
        productId: p.id,
        productName: p.name,
        variantName: v.variant_name,
        label: v.variant_name === 'Default' ? p.name : `${p.name} (${v.variant_name})`,
        partNumber: p.part_number,
        categoryId: p.category_id,
        brandId: p.brand_id,
        categoryName: p.category?.name ?? '',
        brandName: p.brand?.name ?? '',
        sku: v.sku,
        barcode: v.barcode,
        retailPrice: Number(v.retail_price),
        wholesalePrice: Number(v.wholesale_price),
        stockQty: Number(v.stock_qty),
        unitShort,
        productType: p.product_type,
        trackSerials: p.track_serials,
        photoUrl: p.photo_urls[0] ?? null,
        compatibleModels: p.compatible_models,
      });
    }
  }
  return list;
}

export async function fetchAppSettingsForPos(): Promise<AppSettingsRow | null> {
  const { data, error } = await requireClient()
    .from('app_settings')
    .select('*')
    .eq('singleton', true)
    .maybeSingle();
  if (error) return null;
  return (data as AppSettingsRow | null) ?? null;
}

export async function fetchCustomersWithDues(shopId: string): Promise<CustomerWithDue[]> {
  const [custRes, balRes] = await Promise.all([
    requireClient()
      .from('customers')
      .select('*')
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    requireClient().from('customer_shop_balances').select('*'),
  ]);
  if (custRes.error) throw custRes.error;
  if (balRes.error) throw balRes.error;

  const balances = (balRes.data ?? []) as CustomerShopBalanceRow[];
  const shopBalMap = new Map<string, number>();
  const totalBalMap = new Map<string, number>();

  for (const b of balances) {
    const val = Number(b.balance);
    totalBalMap.set(b.customer_id, (totalBalMap.get(b.customer_id) ?? 0) + val);
    if (b.shop_id === shopId) {
      shopBalMap.set(b.customer_id, val);
    }
  }

  return ((custRes.data ?? []) as CustomerRow[]).map((c) => ({
    ...c,
    shopDue: Math.round((shopBalMap.get(c.id) ?? 0) * 100) / 100,
    totalDue: Math.round((totalBalMap.get(c.id) ?? 0) * 100) / 100,
  }));
}

export async function quickCreateCustomer(values: QuickCustomerValues): Promise<CustomerRow> {
  const { data, error } = await requireClient()
    .from('customers')
    .insert({
      name: values.name.trim(),
      phone: values.phone ?? null,
      customer_type: values.customer_type,
      address: values.address ?? '',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as CustomerRow;
}

export async function fetchShopOffers(shopId: string): Promise<OfferRow[]> {
  const { data, error } = await requireClient()
    .from('offers')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('starts_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as OfferRow[];
}

export async function createOffer(shopId: string, values: OfferFormValues): Promise<OfferRow> {
  const { data, error } = await requireClient()
    .from('offers')
    .insert({
      shop_id: shopId,
      name: values.name.trim(),
      discount_type: values.discount_type,
      discount_value: values.discount_value,
      scope_type: values.scope_type,
      scope_id: values.scope_type === 'all' ? null : values.scope_id || null,
      starts_at: new Date(values.starts_at).toISOString(),
      ends_at: new Date(values.ends_at).toISOString(),
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as OfferRow;
}

export async function toggleOfferActive(offerId: string, isActive: boolean): Promise<void> {
  const { error } = await requireClient()
    .from('offers')
    .update({ is_active: isActive })
    .eq('id', offerId);
  if (error) throw error;
}

export async function fetchGiftVouchers(shopId: string): Promise<GiftVoucherRow[]> {
  const { data, error } = await requireClient()
    .from('gift_vouchers')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as GiftVoucherRow[];
}

export async function createGiftVoucher(
  shopId: string,
  values: VoucherFormValues,
): Promise<string> {
  const { data, error } = await requireClient().rpc('create_gift_voucher', {
    p_payload: {
      shop_id: shopId,
      code: values.code,
      initial_amount: values.initial_amount,
      expires_at: values.expires_at || null,
      notes: values.notes ?? '',
    } as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function toggleVoucherActive(voucherId: string, isActive: boolean): Promise<void> {
  const { error } = await requireClient()
    .from('gift_vouchers')
    .update({ is_active: isActive })
    .eq('id', voucherId);
  if (error) throw error;
}

export async function fetchHeldBills(shopId: string): Promise<HeldBillRow[]> {
  const { data, error } = await requireClient()
    .from('held_bills')
    .select('*')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as HeldBillRow[];
}

export async function saveHeldBill(
  shopId: string,
  customerId: string | null,
  label: string,
  payload: HeldBillPayload,
): Promise<HeldBillRow> {
  const { data, error } = await requireClient()
    .from('held_bills')
    .insert({
      shop_id: shopId,
      customer_id: customerId,
      label: label.trim() || 'Walk-in',
      cart_json: payload as unknown as Json,
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as HeldBillRow;
}

export async function deleteHeldBill(heldBillId: string): Promise<void> {
  const { error } = await requireClient().from('held_bills').delete().eq('id', heldBillId);
  if (error) throw error;
}

export async function createSaleRpc(params: {
  shopId: string;
  customerId: string | null;
  clientUuid: string;
  priceTier: PriceTier;
  billDiscountType: DiscountType;
  billDiscountValue: number;
  note: string;
  ownerOverride: boolean;
  quotationId?: string | null;
  isOfflineSync?: boolean;
  offlineCreatedAt?: string | null;
  saleDate?: string | null;
  items: PosCartItem[];
  payments: PosPaymentLine[];
}): Promise<CreateSaleResult> {
  const payload = {
    shop_id: params.shopId,
    customer_id: params.customerId,
    client_uuid: params.clientUuid,
    quotation_id: params.quotationId ?? null,
    price_tier: params.priceTier,
    bill_discount_type: params.billDiscountType,
    bill_discount_value: params.billDiscountValue,
    note: params.note,
    owner_override: params.ownerOverride,
    is_offline_sync: Boolean(params.isOfflineSync),
    offline_created_at: params.offlineCreatedAt ?? null,
    sale_date: params.saleDate ?? null,
    items: params.items.map((item) => ({
      variant_id: item.variantId,
      quantity: item.quantity,
      discount_type: item.discountType,
      discount_value: item.discountValue,
      serial_numbers: parseSerialNumbersText(item.serialsText),
    })),
    payments: params.payments
      .filter((p) => p.amount > 0 || p.pointsRedeemed > 0)
      .map((p) => ({
        payment_method: p.method,
        amount: p.amount,
        reference_no: p.referenceNo,
        voucher_code: p.voucherCode,
        points_redeemed: p.pointsRedeemed,
      })),
  };

  const { data, error } = await requireClient().rpc('create_sale', {
    p_payload: payload as unknown as Json,
  });
  if (error) throw error;
  return data as unknown as CreateSaleResult;
}

export async function fetchSalesWithDetails(
  shopId: string,
  customers: CustomerWithDue[],
): Promise<SaleWithDetails[]> {
  const [salesRes, itemsRes, payRes] = await Promise.all([
    requireClient()
      .from('sales')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(120),
    requireClient()
      .from('sale_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
    requireClient()
      .from('sale_payments')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);

  if (salesRes.error) throw salesRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (payRes.error) throw payRes.error;

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const itemsBySale = new Map<string, SaleItemRow[]>();
  for (const item of (itemsRes.data ?? []) as SaleItemRow[]) {
    const arr = itemsBySale.get(item.sale_id) ?? [];
    arr.push(item);
    itemsBySale.set(item.sale_id, arr);
  }
  const paysBySale = new Map<string, SalePaymentRow[]>();
  for (const pay of (payRes.data ?? []) as SalePaymentRow[]) {
    const arr = paysBySale.get(pay.sale_id) ?? [];
    arr.push(pay);
    paysBySale.set(pay.sale_id, arr);
  }

  return ((salesRes.data ?? []) as SaleRow[]).map((s) => {
    const cust = s.customer_id ? custMap.get(s.customer_id) : undefined;
    return {
      ...s,
      customerName: cust?.name ?? null,
      customerPhone: cust?.phone ?? null,
      items: itemsBySale.get(s.id) ?? [],
      payments: paysBySale.get(s.id) ?? [],
    };
  });
}

export async function fetchSaleById(
  shopId: string,
  saleId: string,
  customers: CustomerWithDue[],
): Promise<SaleWithDetails | null> {
  const [saleRes, itemsRes, payRes] = await Promise.all([
    requireClient().from('sales').select('*').eq('shop_id', shopId).eq('id', saleId).maybeSingle(),
    requireClient().from('sale_items').select('*').eq('sale_id', saleId),
    requireClient().from('sale_payments').select('*').eq('sale_id', saleId),
  ]);
  if (saleRes.error) throw saleRes.error;
  if (!saleRes.data) return null;
  const s = saleRes.data as SaleRow;
  const cust = s.customer_id ? customers.find((c) => c.id === s.customer_id) : undefined;
  return {
    ...s,
    customerName: cust?.name ?? null,
    customerPhone: cust?.phone ?? null,
    items: (itemsRes.data ?? []) as SaleItemRow[],
    payments: (payRes.data ?? []) as SalePaymentRow[],
  };
}

export async function returnSaleRpc(params: {
  shopId: string;
  saleId: string;
  refundMethod: RefundMethod;
  restockCondition: 'restock' | 'damaged';
  reason: string;
  allowNegativeOverride?: boolean;
  items: { sale_item_id: string; quantity: number }[];
}): Promise<string> {
  const { data, error } = await requireClient().rpc('return_sale', {
    p_payload: {
      shop_id: params.shopId,
      sale_id: params.saleId,
      refund_method: params.refundMethod,
      restock_condition: params.restockCondition,
      reason: params.reason,
      allow_negative_override: Boolean(params.allowNegativeOverride),
      items: params.items,
    } as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function exchangeSaleRpc(params: {
  shopId: string;
  originalSaleId: string;
  paymentMethod: RefundMethod;
  restockCondition: 'restock' | 'damaged';
  reason: string;
  allowNegativeOverride?: boolean;
  returnItems: { sale_item_id: string; quantity: number }[];
  newItems: { variant_id: string; quantity: number }[];
}): Promise<ExchangeSaleResult> {
  const { data, error } = await requireClient().rpc('exchange_sale', {
    p_payload: {
      shop_id: params.shopId,
      original_sale_id: params.originalSaleId,
      payment_method: params.paymentMethod,
      restock_condition: params.restockCondition,
      reason: params.reason,
      allow_negative_override: Boolean(params.allowNegativeOverride),
      return_items: params.returnItems,
      new_items: params.newItems,
    } as unknown as Json,
  });
  if (error) throw error;
  return data as unknown as ExchangeSaleResult;
}

export async function fetchQuotations(
  shopId: string,
  customers: CustomerWithDue[],
): Promise<QuotationWithDetails[]> {
  const [quotesRes, itemsRes] = await Promise.all([
    requireClient()
      .from('quotations')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
    requireClient()
      .from('quotation_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);
  if (quotesRes.error) throw quotesRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const custMap = new Map(customers.map((c) => [c.id, c]));
  const itemsByQuote = new Map<string, QuotationItemRow[]>();
  for (const item of (itemsRes.data ?? []) as QuotationItemRow[]) {
    const arr = itemsByQuote.get(item.quotation_id) ?? [];
    arr.push(item);
    itemsByQuote.set(item.quotation_id, arr);
  }

  return ((quotesRes.data ?? []) as QuotationRow[]).map((q) => {
    const cust = q.customer_id ? custMap.get(q.customer_id) : undefined;
    return {
      ...q,
      customerName: cust?.name ?? null,
      customerPhone: cust?.phone ?? null,
      items: itemsByQuote.get(q.id) ?? [],
    };
  });
}

export async function createQuotationRpc(params: {
  shopId: string;
  customerId: string | null;
  priceTier: PriceTier;
  validUntil: string;
  note: string;
  items: { variant_id: string; quantity: number }[];
}): Promise<string> {
  const { data, error } = await requireClient().rpc('create_quotation', {
    p_payload: {
      shop_id: params.shopId,
      customer_id: params.customerId,
      price_tier: params.priceTier,
      valid_until: params.validUntil || null,
      note: params.note,
      items: params.items,
    } as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function updateQuotationStatus(
  quotationId: string,
  status: QuotationStatus,
): Promise<void> {
  const { error } = await requireClient()
    .from('quotations')
    .update({ status })
    .eq('id', quotationId);
  if (error) throw error;
}

export async function fetchNeedsReviewSales(shopId: string): Promise<SaleRow[]> {
  const { data, error } = await requireClient()
    .from('sales')
    .select('*')
    .eq('shop_id', shopId)
    .eq('needs_review', true)
    .is('deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return (data ?? []) as SaleRow[];
}

export async function markSaleReviewedRpc(saleId: string): Promise<void> {
  const { error } = await requireClient().rpc('mark_sale_reviewed', { p_sale_id: saleId });
  if (error) throw error;
}
