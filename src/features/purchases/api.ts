import { getSupabaseClient } from '@/lib/supabase';
import type {
  DamageRow,
  Json,
  PurchaseItemRow,
  PurchaseOrderItemRow,
  PurchaseOrderRow,
  PurchaseOrderStatus,
  PurchaseReturnRow,
  PurchaseRow,
  ShopRow,
  StockBatchRow,
  StockCountItemRow,
  StockCountRow,
  StockTransferItemRow,
  StockTransferRow,
  SupplierPaymentRow,
  SupplierRow,
} from '@/lib/database.types';
import { getDhakaISODate } from '@/lib/format';
import type { ProductWithDetails } from '@/features/products/types';
import {
  buildSupplierStatementRows,
  parseSerialNumbersText,
  type DamageFormValues,
  type PurchaseFormValues,
  type PurchaseOrderFormValues,
  type PurchaseReturnFormValues,
  type StockTransferFormValues,
  type SupplierFormValues,
  type SupplierPaymentFormValues,
} from '@/features/purchases/schemas';
import type {
  DamageWithDetails,
  ExpiringBatchWithProduct,
  PurchaseOrderWithDetails,
  PurchaseReturnWithDetails,
  PurchaseWithDetails,
  StockCountWithDetails,
  StockTransferWithDetails,
  SupplierStatementData,
  VariantPickerOption,
} from '@/features/purchases/types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error('Supabase is not configured');
  }
  return client;
}

/**
 * Flattens Shop products into picker-ready variant options.
 */
export function buildVariantPickerOptions(products: ProductWithDetails[]): VariantPickerOption[] {
  const options: VariantPickerOption[] = [];
  for (const product of products) {
    const unitShort = product.unit?.short_name ?? 'pcs';
    for (const variant of product.variants) {
      const label =
        variant.variant_name === 'Default'
          ? product.name
          : `${product.name} (${variant.variant_name})`;
      options.push({
        variantId: variant.id,
        productId: product.id,
        productName: product.name,
        variantName: variant.variant_name,
        label,
        sku: variant.sku,
        barcode: variant.barcode,
        stockQty: Number(variant.stock_qty),
        lowStockAlert: Number(variant.low_stock_alert ?? product.low_stock_alert),
        buyingPrice: Number(variant.buying_price ?? 0),
        retailPrice: Number(variant.retail_price),
        unitShort,
        categoryId: product.category_id,
        brandId: product.brand_id,
        trackSerials: product.track_serials,
        trackExpiry: product.track_expiry,
      });
    }
  }
  return options;
}

function buildVariantLabelMap(
  options: VariantPickerOption[],
): Map<string, { label: string; unitShort: string }> {
  return new Map(options.map((o) => [o.variantId, { label: o.label, unitShort: o.unitShort }]));
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------

export async function fetchSuppliers(shopId: string): Promise<SupplierRow[]> {
  const { data, error } = await requireClient()
    .from('suppliers')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as SupplierRow[];
}

export async function createSupplier(
  shopId: string,
  values: SupplierFormValues,
): Promise<SupplierRow> {
  const { data, error } = await requireClient()
    .from('suppliers')
    .insert({
      shop_id: shopId,
      name: values.name.trim(),
      phone: values.phone ?? null,
      address: values.address ?? '',
      notes: values.notes ?? '',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as SupplierRow;
}

export async function updateSupplier(
  supplierId: string,
  values: SupplierFormValues,
): Promise<SupplierRow> {
  const { data, error } = await requireClient()
    .from('suppliers')
    .update({
      name: values.name.trim(),
      phone: values.phone ?? null,
      address: values.address ?? '',
      notes: values.notes ?? '',
    })
    .eq('id', supplierId)
    .select('*')
    .single();
  if (error) throw error;
  return data as SupplierRow;
}

export async function softDeleteSupplier(supplierId: string): Promise<void> {
  const { error } = await requireClient().rpc('soft_delete_supplier', {
    p_supplier_id: supplierId,
  });
  if (error) throw error;
}

export async function paySupplier(
  shopId: string,
  supplierId: string,
  values: SupplierPaymentFormValues,
  purchaseId?: string | null,
  allowNegativeOverride = false,
): Promise<string> {
  const { data, error } = await requireClient().rpc('pay_supplier', {
    p_shop_id: shopId,
    p_supplier_id: supplierId,
    p_amount: values.amount,
    p_payment_method: values.payment_method,
    p_payment_date: values.payment_date,
    p_purchase_id: purchaseId ?? null,
    p_reference_no: values.reference_no ?? '',
    p_note: values.note ?? '',
    p_allow_negative_override: allowNegativeOverride,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchSupplierStatement(
  shopId: string,
  supplier: SupplierRow,
): Promise<SupplierStatementData> {
  const [purchasesRes, paymentsRes, returnsRes] = await Promise.all([
    requireClient()
      .from('purchases')
      .select('*')
      .eq('shop_id', shopId)
      .eq('supplier_id', supplier.id)
      .is('deleted_at', null)
      .order('purchase_date', { ascending: false }),
    requireClient()
      .from('supplier_payments')
      .select('*')
      .eq('shop_id', shopId)
      .eq('supplier_id', supplier.id)
      .order('payment_date', { ascending: false }),
    requireClient()
      .from('purchase_returns')
      .select('*')
      .eq('shop_id', shopId)
      .eq('supplier_id', supplier.id)
      .order('return_date', { ascending: false }),
  ]);

  if (purchasesRes.error) throw purchasesRes.error;
  if (paymentsRes.error) throw paymentsRes.error;
  if (returnsRes.error) throw returnsRes.error;

  const purchases = (purchasesRes.data ?? []) as PurchaseRow[];
  const payments = (paymentsRes.data ?? []) as SupplierPaymentRow[];
  const returns = (returnsRes.data ?? []) as PurchaseReturnRow[];

  return {
    supplier,
    purchases,
    payments,
    returns,
    entries: buildSupplierStatementRows(purchases, payments, returns),
  };
}

// ---------------------------------------------------------------------------
// Purchases & Returns
// ---------------------------------------------------------------------------

export async function fetchPurchases(
  shopId: string,
  suppliers: SupplierRow[],
  variantOptions: VariantPickerOption[],
): Promise<PurchaseWithDetails[]> {
  const [purchasesRes, itemsRes] = await Promise.all([
    requireClient()
      .from('purchases')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('purchase_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(150),
    requireClient()
      .from('purchase_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);

  if (purchasesRes.error) throw purchasesRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const variantMap = buildVariantLabelMap(variantOptions);
  const itemsByPurchase = new Map<string, PurchaseItemRow[]>();
  for (const item of (itemsRes.data ?? []) as PurchaseItemRow[]) {
    const list = itemsByPurchase.get(item.purchase_id) ?? [];
    list.push(item);
    itemsByPurchase.set(item.purchase_id, list);
  }

  return ((purchasesRes.data ?? []) as PurchaseRow[]).map((p) => ({
    ...p,
    supplierName: supplierMap.get(p.supplier_id) ?? '—',
    items: (itemsByPurchase.get(p.id) ?? []).map((item) => {
      const meta = variantMap.get(item.variant_id);
      return {
        ...item,
        variantLabel: meta?.label ?? '—',
        unitShort: meta?.unitShort ?? 'pcs',
      };
    }),
  }));
}

export async function receivePurchase(
  shopId: string,
  values: PurchaseFormValues,
  allowNegativeOverride = false,
): Promise<string> {
  const payload = {
    shop_id: shopId,
    supplier_id: values.supplier_id,
    purchase_order_id: values.purchase_order_id ?? null,
    purchase_date: values.purchase_date,
    paid_amount: values.paid_amount,
    payment_method: values.payment_method,
    payment_reference: values.payment_reference ?? '',
    note: values.note ?? '',
    allow_negative_override: allowNegativeOverride,
    items: values.items.map((item) => ({
      variant_id: item.variant_id,
      quantity: item.quantity,
      unit_cost: item.unit_cost,
      expiry_date: item.expiry_date || null,
      batch_code: item.batch_code ?? '',
      serial_numbers: parseSerialNumbersText(item.serials_text ?? ''),
    })),
  };

  const { data, error } = await requireClient().rpc('receive_purchase', {
    p_payload: payload as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchPurchaseReturns(
  shopId: string,
  suppliers: SupplierRow[],
  variantOptions: VariantPickerOption[],
): Promise<PurchaseReturnWithDetails[]> {
  const { data, error } = await requireClient()
    .from('purchase_returns')
    .select('*')
    .eq('shop_id', shopId)
    .order('return_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;

  const supplierMap = new Map(suppliers.map((s) => [s.id, s.name]));
  const variantMap = buildVariantLabelMap(variantOptions);

  return ((data ?? []) as PurchaseReturnRow[]).map((r) => {
    const meta = variantMap.get(r.variant_id);
    return {
      ...r,
      supplierName: supplierMap.get(r.supplier_id) ?? '—',
      variantLabel: meta?.label ?? '—',
      unitShort: meta?.unitShort ?? 'pcs',
    };
  });
}

export async function returnPurchaseToSupplier(
  shopId: string,
  values: PurchaseReturnFormValues,
): Promise<string> {
  const { data, error } = await requireClient().rpc('return_purchase', {
    p_shop_id: shopId,
    p_supplier_id: values.supplier_id,
    p_variant_id: values.variant_id,
    p_quantity: values.quantity,
    p_reason: values.reason,
    p_return_date: values.return_date,
    p_purchase_id: values.purchase_id ? values.purchase_id : null,
  });
  if (error) throw error;
  return data as string;
}

// ---------------------------------------------------------------------------
// Purchase Orders
// ---------------------------------------------------------------------------

export async function fetchPurchaseOrders(
  shopId: string,
  suppliers: SupplierRow[],
  variantOptions: VariantPickerOption[],
): Promise<PurchaseOrderWithDetails[]> {
  const [ordersRes, itemsRes] = await Promise.all([
    requireClient()
      .from('purchase_orders')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('order_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(100),
    requireClient()
      .from('purchase_order_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);

  if (ordersRes.error) throw ordersRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const supplierMap = new Map(suppliers.map((s) => [s.id, s]));
  const variantMap = buildVariantLabelMap(variantOptions);
  const itemsByPo = new Map<string, PurchaseOrderItemRow[]>();
  for (const item of (itemsRes.data ?? []) as PurchaseOrderItemRow[]) {
    const list = itemsByPo.get(item.purchase_order_id) ?? [];
    list.push(item);
    itemsByPo.set(item.purchase_order_id, list);
  }

  return ((ordersRes.data ?? []) as PurchaseOrderRow[]).map((po) => {
    const supplier = supplierMap.get(po.supplier_id);
    return {
      ...po,
      supplierName: supplier?.name ?? '—',
      supplierPhone: supplier?.phone ?? null,
      items: (itemsByPo.get(po.id) ?? []).map((item) => {
        const meta = variantMap.get(item.variant_id);
        return {
          ...item,
          variantLabel: meta?.label ?? '—',
          unitShort: meta?.unitShort ?? 'pcs',
        };
      }),
    };
  });
}

export async function createPurchaseOrder(
  shopId: string,
  values: PurchaseOrderFormValues,
): Promise<string> {
  const payload = {
    shop_id: shopId,
    supplier_id: values.supplier_id,
    order_date: values.order_date,
    expected_date: values.expected_date || null,
    status: 'draft',
    note: values.note ?? '',
    items: values.items.map((item) => ({
      variant_id: item.variant_id,
      quantity: item.quantity,
      unit_cost: item.unit_cost,
    })),
  };

  const { data, error } = await requireClient().rpc('create_purchase_order', {
    p_payload: payload as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function updatePurchaseOrderStatus(
  poId: string,
  status: PurchaseOrderStatus,
): Promise<void> {
  const { error } = await requireClient().from('purchase_orders').update({ status }).eq('id', poId);
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Damages, Expiring Batches, Stock Counts, Stock Transfers
// ---------------------------------------------------------------------------

export async function fetchDamages(
  shopId: string,
  variantOptions: VariantPickerOption[],
): Promise<DamageWithDetails[]> {
  const { data, error } = await requireClient()
    .from('damages')
    .select('*')
    .eq('shop_id', shopId)
    .order('damage_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;

  const variantMap = buildVariantLabelMap(variantOptions);
  return ((data ?? []) as DamageRow[]).map((d) => {
    const meta = variantMap.get(d.variant_id);
    return {
      ...d,
      variantLabel: meta?.label ?? '—',
      unitShort: meta?.unitShort ?? 'pcs',
    };
  });
}

export async function recordDamage(shopId: string, values: DamageFormValues): Promise<string> {
  const { data, error } = await requireClient().rpc('record_damage', {
    p_shop_id: shopId,
    p_variant_id: values.variant_id,
    p_quantity: values.quantity,
    p_reason: values.reason,
    p_damage_date: values.damage_date,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchExpiringBatches(
  shopId: string,
  variantOptions: VariantPickerOption[],
  withinDays = 30,
): Promise<ExpiringBatchWithProduct[]> {
  const todayIso = getDhakaISODate();
  const cutoffIso = getDhakaISODate(Date.now() + withinDays * 24 * 60 * 60 * 1000);

  const { data, error } = await requireClient()
    .from('stock_batches')
    .select('*')
    .eq('shop_id', shopId)
    .gt('qty_remaining', 0)
    .lte('expiry_date', cutoffIso)
    .order('expiry_date', { ascending: true });
  if (error) throw error;

  const variantMap = buildVariantLabelMap(variantOptions);
  const todayMs = new Date(`${todayIso}T00:00:00Z`).getTime();

  return ((data ?? []) as StockBatchRow[]).map((b) => {
    const meta = variantMap.get(b.variant_id);
    const expMs = new Date(`${b.expiry_date}T00:00:00Z`).getTime();
    const daysLeft = Math.ceil((expMs - todayMs) / (24 * 60 * 60 * 1000));
    return {
      ...b,
      variantLabel: meta?.label ?? '—',
      unitShort: meta?.unitShort ?? 'pcs',
      daysLeft,
    };
  });
}

export async function fetchStockCounts(
  shopId: string,
  variantOptions: VariantPickerOption[],
): Promise<StockCountWithDetails[]> {
  const [countsRes, itemsRes] = await Promise.all([
    requireClient()
      .from('stock_counts')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: false })
      .limit(40),
    requireClient()
      .from('stock_count_items')
      .select('*')
      .eq('shop_id', shopId)
      .order('created_at', { ascending: true }),
  ]);

  if (countsRes.error) throw countsRes.error;
  if (itemsRes.error) throw itemsRes.error;

  const variantMap = buildVariantLabelMap(variantOptions);
  const itemsByCount = new Map<string, StockCountItemRow[]>();
  for (const item of (itemsRes.data ?? []) as StockCountItemRow[]) {
    const list = itemsByCount.get(item.stock_count_id) ?? [];
    list.push(item);
    itemsByCount.set(item.stock_count_id, list);
  }

  return ((countsRes.data ?? []) as StockCountRow[]).map((sc) => {
    const items = (itemsByCount.get(sc.id) ?? []).map((item) => {
      const meta = variantMap.get(item.variant_id);
      return {
        ...item,
        variantLabel: meta?.label ?? '—',
        unitShort: meta?.unitShort ?? 'pcs',
      };
    });
    return {
      ...sc,
      items,
      discrepancyCount: items.filter((i) => Number(i.difference) !== 0).length,
    };
  });
}

export async function applyStockCount(
  shopId: string,
  scopeLabel: string,
  note: string,
  items: { variant_id: string; counted_qty: number; reason?: string }[],
): Promise<string> {
  const payload = {
    shop_id: shopId,
    scope_label: scopeLabel,
    note,
    items,
  };
  const { data, error } = await requireClient().rpc('apply_stock_count', {
    p_payload: payload as unknown as Json,
  });
  if (error) throw error;
  return data as string;
}

export async function fetchShopVariantsLight(
  shopId: string,
): Promise<{ variantId: string; label: string; stockQty: number }[]> {
  const [productsRes, variantsRes] = await Promise.all([
    requireClient()
      .from('products')
      .select('id, name')
      .eq('shop_id', shopId)
      .is('deleted_at', null),
    requireClient()
      .from('product_variants')
      .select('id, product_id, variant_name, stock_qty')
      .eq('shop_id', shopId)
      .is('deleted_at', null),
  ]);
  if (productsRes.error) throw productsRes.error;
  if (variantsRes.error) throw variantsRes.error;

  const prodName = new Map(
    ((productsRes.data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]),
  );

  return (
    (variantsRes.data ?? []) as {
      id: string;
      product_id: string;
      variant_name: string;
      stock_qty: number;
    }[]
  )
    .map((v) => {
      const pName = prodName.get(v.product_id) ?? '—';
      const label = v.variant_name === 'Default' ? pName : `${pName} (${v.variant_name})`;
      return { variantId: v.id, label, stockQty: Number(v.stock_qty) };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

export async function fetchStockTransfers(shops: ShopRow[]): Promise<StockTransferWithDetails[]> {
  const [transfersRes, itemsRes, variantsRes, productsRes] = await Promise.all([
    requireClient()
      .from('stock_transfers')
      .select('*')
      .order('transfer_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(50),
    requireClient()
      .from('stock_transfer_items')
      .select('*')
      .order('created_at', { ascending: true }),
    requireClient().from('product_variants').select('id, product_id, variant_name'),
    requireClient().from('products').select('id, name'),
  ]);

  if (transfersRes.error) throw transfersRes.error;
  if (itemsRes.error) throw itemsRes.error;
  if (variantsRes.error) throw variantsRes.error;
  if (productsRes.error) throw productsRes.error;

  const shopName = new Map(shops.map((s) => [s.id, s.name]));
  const prodName = new Map(
    ((productsRes.data ?? []) as { id: string; name: string }[]).map((p) => [p.id, p.name]),
  );
  const variantLabel = new Map(
    ((variantsRes.data ?? []) as { id: string; product_id: string; variant_name: string }[]).map(
      (v) => {
        const p = prodName.get(v.product_id) ?? '—';
        return [v.id, v.variant_name === 'Default' ? p : `${p} (${v.variant_name})`];
      },
    ),
  );

  const itemsByTransfer = new Map<string, StockTransferItemRow[]>();
  for (const item of (itemsRes.data ?? []) as StockTransferItemRow[]) {
    const list = itemsByTransfer.get(item.transfer_id) ?? [];
    list.push(item);
    itemsByTransfer.set(item.transfer_id, list);
  }

  return ((transfersRes.data ?? []) as StockTransferRow[]).map((tr) => ({
    ...tr,
    fromShopName: shopName.get(tr.from_shop_id) ?? '—',
    toShopName: shopName.get(tr.to_shop_id) ?? '—',
    items: (itemsByTransfer.get(tr.id) ?? []).map((item) => ({
      ...item,
      fromVariantLabel: variantLabel.get(item.from_variant_id) ?? '—',
      toVariantLabel: variantLabel.get(item.to_variant_id) ?? '—',
    })),
  }));
}

export async function transferStockBetweenShops(values: StockTransferFormValues): Promise<string> {
  const { data, error } = await requireClient().rpc('transfer_stock', {
    p_from_shop_id: values.from_shop_id,
    p_to_shop_id: values.to_shop_id,
    p_items: [
      {
        from_variant_id: values.from_variant_id,
        to_variant_id: values.to_variant_id,
        quantity: values.quantity,
      },
    ] as unknown as Json,
    p_note: values.note ?? '',
    p_transfer_date: values.transfer_date,
  });
  if (error) throw error;
  return data as string;
}
