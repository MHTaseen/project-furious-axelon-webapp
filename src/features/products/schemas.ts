import { z } from 'zod';
import type { Json, UnitRow } from '@/lib/database.types';

const nonNegativeMoney = z.coerce
  .number()
  .finite('Enter a valid amount')
  .min(0, 'Cannot be negative');

const nonNegativeQty = z.coerce
  .number()
  .finite('Enter a valid quantity')
  .min(0, 'Cannot be negative');

export const variantInputSchema = z.object({
  id: z.string().uuid().optional(),
  variant_name: z.string().trim().min(1, 'Variant name is required').max(120),
  sku: z.string().trim().max(64).optional().default(''),
  barcode: z.string().trim().max(64).optional().default(''),
  attributes: z.record(z.string(), z.string()).optional().default({}),
  buying_price: nonNegativeMoney.default(0),
  retail_price: nonNegativeMoney.default(0),
  wholesale_price: nonNegativeMoney.default(0),
  opening_stock: nonNegativeQty.default(0),
  low_stock_alert: z.coerce.number().min(0).nullable().optional(),
  expiry_date: z.string().optional().default(''),
  batch_code: z.string().trim().max(64).optional().default(''),
  serial_numbers: z.array(z.string().trim().min(1)).optional().default([]),
});

export type VariantInputValues = z.infer<typeof variantInputSchema>;

export const comboComponentSchema = z.object({
  component_variant_id: z.string().uuid('Select a valid product variant'),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
});

export const productFormSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, 'Product name is required').max(160),
  category_id: z.string().uuid().nullable().optional().default(null),
  brand_id: z.string().uuid().nullable().optional().default(null),
  unit_id: z.string().uuid().nullable().optional().default(null),
  description: z.string().max(1000).optional().default(''),
  notes: z.string().max(1000).optional().default(''),
  product_type: z.enum(['standard', 'combo']).default('standard'),
  track_serials: z.boolean().default(false),
  track_expiry: z.boolean().default(false),
  part_number: z.string().trim().max(80).optional().default(''),
  compatible_models_text: z.string().optional().default(''),
  warranty_months: z
    .union([z.literal(''), z.coerce.number().int().min(0).max(240)])
    .optional()
    .default(''),
  photo_urls: z.array(z.string().url()).optional().default([]),
  custom_fields: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  low_stock_alert: nonNegativeQty.default(5),
  is_active: z.boolean().default(true),
  variants: z.array(variantInputSchema).min(1, 'Add at least one variant'),
  combo_items: z.array(comboComponentSchema).optional().default([]),
});

export type ProductFormInput = z.input<typeof productFormSchema>;
export type ProductFormValues = z.output<typeof productFormSchema>;

export const categoryFormSchema = z.object({
  name: z.string().trim().min(1, 'Category name is required').max(80),
  parent_id: z.string().uuid().nullable().optional().default(null),
});

export const brandFormSchema = z.object({
  name: z.string().trim().min(1, 'Brand name is required').max(80),
});

export const unitFormSchema = z.object({
  name: z.string().trim().min(1, 'Unit name is required').max(60),
  short_name: z.string().trim().min(1, 'Short name is required').max(16),
  allow_decimal: z.boolean().default(false),
});

export const customFieldFormSchema = z.object({
  label: z.string().trim().min(1, 'Label is required').max(60),
  field_key: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z][a-z0-9_]{1,40}$/, 'Use lowercase letters, numbers, and underscores'),
  field_type: z.enum(['text', 'alphanumeric', 'number', 'decimal', 'date', 'boolean', 'dropdown']),
  options_text: z.string().optional().default(''),
  is_required: z.boolean().default(false),
});

export const stockAdjustmentSchema = z.object({
  variant_id: z.string().uuid(),
  direction: z.enum(['in', 'out']),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  movement_type: z.enum(['adjustment', 'opening', 'damage', 'stock_count']),
  note: z.string().trim().min(1, 'Add a short reason/note').max(300),
  expiry_date: z.string().optional().default(''),
  batch_code: z.string().trim().max(64).optional().default(''),
  serials_text: z.string().optional().default(''),
});

export type StockAdjustmentInput = z.input<typeof stockAdjustmentSchema>;
export type StockAdjustmentValues = z.output<typeof stockAdjustmentSchema>;

/**
 * Generates Size × Color variants cleanly for the clothing shop grid.
 */
export function generateSizeColorVariants(params: {
  sizes: string[];
  colors: string[];
  fabric?: string;
  buyingPrice: number;
  retailPrice: number;
  wholesalePrice: number;
  openingStock?: number;
}): VariantInputValues[] {
  const cleanSizes = params.sizes.map((s) => s.trim()).filter(Boolean);
  const cleanColors = params.colors.map((c) => c.trim()).filter(Boolean);

  if (cleanSizes.length === 0 && cleanColors.length === 0) {
    return [];
  }

  const sizeList = cleanSizes.length > 0 ? cleanSizes : [''];
  const colorList = cleanColors.length > 0 ? cleanColors : [''];
  const results: VariantInputValues[] = [];

  for (const size of sizeList) {
    for (const color of colorList) {
      const nameParts = [size, color].filter(Boolean);
      const attributes: Record<string, string> = {};
      if (size) attributes.size = size;
      if (color) attributes.color = color;
      if (params.fabric?.trim()) attributes.fabric = params.fabric.trim();

      results.push({
        variant_name: nameParts.join(' / '),
        sku: '',
        barcode: '',
        attributes,
        buying_price: params.buyingPrice,
        retail_price: params.retailPrice,
        wholesale_price: params.wholesalePrice,
        opening_stock: params.openingStock ?? 0,
        low_stock_alert: null,
        expiry_date: '',
        batch_code: '',
        serial_numbers: [],
      });
    }
  }

  return results;
}

/**
 * Parses comma-separated compatible bike models into a deduplicated string array.
 */
export function parseCommaList(raw: string): string[] {
  const items = raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(items)];
}

/**
 * Always picks "Pieces" (pcs) as the default unit instead of alphabetical first ("Dozens").
 */
export function findDefaultUnitId(units: UnitRow[]): string | null {
  const pieces = units.find(
    (u) => u.name.trim().toLowerCase() === 'pieces' || u.short_name.trim().toLowerCase() === 'pcs',
  );
  return pieces?.id ?? units[0]?.id ?? null;
}

/**
 * Safely extracts dropdown options from jsonb `custom_field_definitions.options`.
 */
export function parseDropdownOptions(raw: Json): string[] {
  if (Array.isArray(raw)) {
    return raw.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof raw === 'string') {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }
  return [];
}
