import type {
  BrandRow,
  CategoryRow,
  CustomFieldDefinitionRow,
  CustomFieldType,
  Json,
  StockSummaryRow,
  UnitRow,
  VariantCostRow,
} from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';
import {
  parseCommaList,
  type ProductFormValues,
  type StockAdjustmentValues,
} from '@/features/products/schemas';
import type {
  ExcelPreviewRow,
  ProductDetailData,
  ProductWithDetails,
  ShopCatalogMeta,
  VariantWithCost,
} from '@/features/products/types';

function requireClient() {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }
  return supabase;
}

export async function fetchShopCatalogMeta(shopId: string): Promise<ShopCatalogMeta> {
  const supabase = requireClient();

  const [catRes, brandRes, unitRes, fieldRes] = await Promise.all([
    supabase
      .from('categories')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('brands')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('units')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('custom_field_definitions')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true }),
  ]);

  if (catRes.error) throw catRes.error;
  if (brandRes.error) throw brandRes.error;
  if (unitRes.error) throw unitRes.error;
  if (fieldRes.error) throw fieldRes.error;

  return {
    categories: catRes.data ?? [],
    brands: brandRes.data ?? [],
    units: unitRes.data ?? [],
    customFields: fieldRes.data ?? [],
  };
}

export async function fetchProductsForShop(
  shopId: string,
  canSeeCosts: boolean,
  meta: ShopCatalogMeta,
): Promise<ProductWithDetails[]> {
  const supabase = requireClient();

  const [productsRes, variantsRes, combosRes, serialsRes, batchesRes, costsRes] = await Promise.all(
    [
      supabase
        .from('products')
        .select('*')
        .eq('shop_id', shopId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false }),
      supabase
        .from('product_variants')
        .select('*')
        .eq('shop_id', shopId)
        .is('deleted_at', null)
        .order('created_at', { ascending: true }),
      supabase.from('combo_items').select('*').eq('shop_id', shopId),
      supabase
        .from('serial_numbers')
        .select('variant_id, serial_number')
        .eq('shop_id', shopId)
        .eq('status', 'in_stock'),
      supabase
        .from('stock_batches')
        .select('variant_id, expiry_date')
        .eq('shop_id', shopId)
        .gt('qty_remaining', 0)
        .order('expiry_date', { ascending: true }),
      canSeeCosts
        ? supabase.from('variant_costs').select('*').eq('shop_id', shopId)
        : Promise.resolve({ data: [] as VariantCostRow[], error: null }),
    ],
  );

  if (productsRes.error) throw productsRes.error;
  if (variantsRes.error) throw variantsRes.error;
  if (combosRes.error) throw combosRes.error;
  if (serialsRes.error) throw serialsRes.error;
  if (batchesRes.error) throw batchesRes.error;
  if (costsRes.error) throw costsRes.error;

  const catMap = new Map(meta.categories.map((c) => [c.id, c]));
  const brandMap = new Map(meta.brands.map((b) => [b.id, b]));
  const unitMap = new Map(meta.units.map((u) => [u.id, u]));

  const costByVariant = new Map<string, number>();
  for (const row of costsRes.data ?? []) {
    costByVariant.set(row.variant_id, Number(row.buying_price));
  }

  const serialsByVariant = new Map<string, string[]>();
  for (const row of serialsRes.data ?? []) {
    const arr = serialsByVariant.get(row.variant_id) ?? [];
    arr.push(row.serial_number);
    serialsByVariant.set(row.variant_id, arr);
  }

  const nearestExpiryByVariant = new Map<string, string>();
  for (const row of batchesRes.data ?? []) {
    if (!nearestExpiryByVariant.has(row.variant_id)) {
      nearestExpiryByVariant.set(row.variant_id, row.expiry_date);
    }
  }

  const variantsByProduct = new Map<string, VariantWithCost[]>();
  for (const v of variantsRes.data ?? []) {
    const list = variantsByProduct.get(v.product_id) ?? [];
    list.push({
      ...v,
      retail_price: Number(v.retail_price),
      wholesale_price: Number(v.wholesale_price),
      stock_qty: Number(v.stock_qty),
      low_stock_alert: v.low_stock_alert !== null ? Number(v.low_stock_alert) : null,
      buying_price: canSeeCosts ? (costByVariant.get(v.id) ?? 0) : null,
    });
    variantsByProduct.set(v.product_id, list);
  }

  const combosByProduct = new Map<string, typeof combosRes.data>();
  for (const c of combosRes.data ?? []) {
    const list = combosByProduct.get(c.combo_product_id) ?? [];
    list.push(c);
    combosByProduct.set(c.combo_product_id, list);
  }

  return (productsRes.data ?? []).map((p) => {
    const variants = variantsByProduct.get(p.id) ?? [];
    const totalStock = variants.reduce((sum, v) => sum + v.stock_qty, 0);
    const prices = variants.map((v) => v.retail_price);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    const alertLevel = Number(p.low_stock_alert);

    const isLow = variants.some((v) => {
      const threshold = v.low_stock_alert ?? alertLevel;
      return v.stock_qty > 0 && v.stock_qty <= threshold;
    });
    const isOut = variants.length > 0 && variants.every((v) => v.stock_qty <= 0);

    const allSerials: string[] = [];
    let nearestExpiry: string | null = null;
    for (const v of variants) {
      const sList = serialsByVariant.get(v.id);
      if (sList) allSerials.push(...sList);
      const exp = nearestExpiryByVariant.get(v.id);
      if (exp && (!nearestExpiry || exp < nearestExpiry)) {
        nearestExpiry = exp;
      }
    }

    return {
      ...p,
      low_stock_alert: alertLevel,
      category: p.category_id ? (catMap.get(p.category_id) ?? null) : null,
      brand: p.brand_id ? (brandMap.get(p.brand_id) ?? null) : null,
      unit: p.unit_id ? (unitMap.get(p.unit_id) ?? null) : null,
      variants,
      combo_items: combosByProduct.get(p.id) ?? [],
      total_stock: totalStock,
      min_retail_price: minPrice,
      max_retail_price: maxPrice,
      is_low_stock: isLow,
      is_out_of_stock: isOut,
      serial_numbers_in_stock: allSerials,
      nearest_expiry: nearestExpiry,
    };
  });
}

export async function fetchStockSummary(shopId: string | null): Promise<StockSummaryRow> {
  const supabase = requireClient();
  const { data, error } = await supabase.rpc('get_shop_stock_summary', {
    p_shop_id: shopId,
  });
  if (error) throw error;
  const row = data?.[0];
  if (!row) {
    return {
      total_products: 0,
      total_variants: 0,
      total_stock_units: 0,
      low_stock_variants: 0,
      out_of_stock_variants: 0,
      total_retail_value: 0,
      total_cost_value: null,
    };
  }
  return {
    total_products: Number(row.total_products),
    total_variants: Number(row.total_variants),
    total_stock_units: Number(row.total_stock_units),
    low_stock_variants: Number(row.low_stock_variants),
    out_of_stock_variants: Number(row.out_of_stock_variants),
    total_retail_value: Number(row.total_retail_value),
    total_cost_value: row.total_cost_value !== null ? Number(row.total_cost_value) : null,
  };
}

export async function saveProductWithVariants(
  shopId: string,
  values: ProductFormValues,
): Promise<string> {
  const supabase = requireClient();

  const payload = {
    id: values.id ?? null,
    shop_id: shopId,
    category_id: values.category_id ?? null,
    brand_id: values.brand_id ?? null,
    unit_id: values.unit_id ?? null,
    name: values.name,
    description: values.description ?? '',
    notes: values.notes ?? '',
    product_type: values.product_type,
    track_serials: values.track_serials,
    track_expiry: values.track_expiry,
    part_number: values.part_number || null,
    compatible_models: parseCommaList(values.compatible_models_text ?? ''),
    warranty_months: values.warranty_months === '' ? null : values.warranty_months,
    photo_urls: values.photo_urls ?? [],
    custom_fields: values.custom_fields ?? {},
    low_stock_alert: values.low_stock_alert,
    is_active: values.is_active,
    variants: values.variants.map((v) => ({
      id: v.id ?? null,
      variant_name: v.variant_name,
      sku: v.sku || null,
      barcode: v.barcode || null,
      attributes: v.attributes ?? {},
      buying_price: v.buying_price,
      retail_price: v.retail_price,
      wholesale_price: v.wholesale_price,
      opening_stock: v.opening_stock,
      low_stock_alert: v.low_stock_alert ?? null,
      expiry_date: v.expiry_date || null,
      batch_code: v.batch_code || '',
      serial_numbers: v.serial_numbers ?? [],
    })),
    combo_items: values.combo_items ?? [],
  };

  const { data, error } = await supabase.rpc('save_product_with_variants', {
    p_payload: payload as unknown as Json,
  });

  if (error) {
    if (error.message.includes('product_variants_unique_barcode_idx')) {
      throw new Error('That barcode is already used by another item in this shop.');
    }
    if (error.message.includes('product_variants_unique_sku_idx')) {
      throw new Error('That SKU is already used by another item in this shop.');
    }
    throw new Error('Could not save product. Please check all fields and try again.');
  }
  return data;
}

export async function adjustVariantStock(
  shopId: string,
  values: StockAdjustmentValues,
): Promise<number> {
  const supabase = requireClient();
  const signedQty =
    values.direction === 'out' ? -Math.abs(values.quantity) : Math.abs(values.quantity);
  const serials = values.serials_text
    ? values.serials_text
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean)
    : null;

  const { data, error } = await supabase.rpc('adjust_stock', {
    p_shop_id: shopId,
    p_variant_id: values.variant_id,
    p_qty_change: signedQty,
    p_movement_type: values.movement_type,
    p_note: values.note,
    p_expiry_date: values.expiry_date || null,
    p_batch_code: values.batch_code || '',
    p_serials: serials && serials.length > 0 ? serials : null,
  });

  if (error) {
    throw new Error('Could not update stock. Please verify permissions and inputs.');
  }
  return Number(data);
}

export async function bulkImportProductsRpc(
  shopId: string,
  rows: ExcelPreviewRow[],
): Promise<number> {
  const supabase = requireClient();
  const payload = rows.map((r) => r.data);
  const { data, error } = await supabase.rpc('bulk_import_products', {
    p_shop_id: shopId,
    p_items: payload as unknown as Json,
  });
  if (error) {
    if (error.message.includes('product_variants_unique_barcode_idx')) {
      throw new Error('Import cancelled: one or more barcodes already exist in this shop.');
    }
    if (error.message.includes('product_variants_unique_sku_idx')) {
      throw new Error('Import cancelled: one or more SKUs already exist in this shop.');
    }
    throw new Error('Import cancelled: please verify all rows and try again.');
  }
  return Number(data);
}

export async function softDeleteProductRpc(productId: string): Promise<void> {
  const supabase = requireClient();
  const { error } = await supabase.rpc('soft_delete_product', { p_product_id: productId });
  if (error) {
    throw new Error('Only the owner can delete products.');
  }
}

export async function fetchProductDetailData(variantIds: string[]): Promise<ProductDetailData> {
  if (variantIds.length === 0) {
    return { priceHistory: [], stockMovements: [], batches: [], serials: [] };
  }
  const supabase = requireClient();

  const [priceRes, moveRes, batchRes, serialRes] = await Promise.all([
    supabase
      .from('price_history')
      .select('*')
      .in('variant_id', variantIds)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('stock_movements')
      .select('*')
      .in('variant_id', variantIds)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('stock_batches')
      .select('*')
      .in('variant_id', variantIds)
      .gt('qty_remaining', 0)
      .order('expiry_date', { ascending: true }),
    supabase
      .from('serial_numbers')
      .select('*')
      .in('variant_id', variantIds)
      .order('created_at', { ascending: false })
      .limit(100),
  ]);

  if (priceRes.error) throw priceRes.error;
  if (moveRes.error) throw moveRes.error;
  if (batchRes.error) throw batchRes.error;
  if (serialRes.error) throw serialRes.error;

  return {
    priceHistory: priceRes.data ?? [],
    stockMovements: moveRes.data ?? [],
    batches: batchRes.data ?? [],
    serials: serialRes.data ?? [],
  };
}

export async function createCategory(
  shopId: string,
  name: string,
  parentId: string | null = null,
): Promise<CategoryRow> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('categories')
    .insert({ shop_id: shopId, name: name.trim(), parent_id: parentId })
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not create category (it may already exist).');
  return data;
}

export async function createBrand(shopId: string, name: string): Promise<BrandRow> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('brands')
    .insert({ shop_id: shopId, name: name.trim() })
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not create brand (it may already exist).');
  return data;
}

export async function createUnit(
  shopId: string,
  name: string,
  shortName: string,
  allowDecimal: boolean,
): Promise<UnitRow> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('units')
    .insert({
      shop_id: shopId,
      name: name.trim(),
      short_name: shortName.trim(),
      allow_decimal: allowDecimal,
    })
    .select('*')
    .single();
  if (error || !data) throw new Error('Could not create unit.');
  return data;
}

export async function createCustomFieldDefinition(
  shopId: string,
  payload: {
    field_key: string;
    label: string;
    field_type: CustomFieldType;
    options: string[];
    is_required: boolean;
  },
): Promise<CustomFieldDefinitionRow> {
  const supabase = requireClient();
  const { data, error } = await supabase
    .from('custom_field_definitions')
    .insert({
      shop_id: shopId,
      field_key: payload.field_key,
      label: payload.label,
      field_type: payload.field_type,
      options: payload.options as unknown as Json,
      is_required: payload.is_required,
    })
    .select('*')
    .single();
  if (error || !data) {
    throw new Error('Could not create custom field (owner access required, key must be unique).');
  }
  return data;
}
