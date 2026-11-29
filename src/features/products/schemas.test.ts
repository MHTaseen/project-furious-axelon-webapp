import { describe, expect, it } from 'vitest';
import { generateCode128Value, sanitizePdfText } from '@/features/products/barcode';
import {
  findDefaultUnitId,
  generateSizeColorVariants,
  parseCommaList,
  parseDropdownOptions,
  productFormSchema,
  stockAdjustmentSchema,
} from '@/features/products/schemas';
import type { UnitRow } from '@/lib/database.types';

describe('Stage 2 Product Schemas & Variant Grid', () => {
  it('generates all Size × Color combinations with fabric attribute', () => {
    const variants = generateSizeColorVariants({
      sizes: ['S', 'M', 'L'],
      colors: ['Black', 'Navy'],
      fabric: 'Cotton',
      buyingPrice: 400,
      retailPrice: 800,
      wholesalePrice: 650,
      openingStock: 5,
    });

    expect(variants).toHaveLength(6);
    expect(variants[0]?.variant_name).toBe('S / Black');
    expect(variants[0]?.attributes).toEqual({ size: 'S', color: 'Black', fabric: 'Cotton' });
    expect(variants[5]?.variant_name).toBe('L / Navy');
    expect(variants[5]?.opening_stock).toBe(5);
  });

  it('parses and deduplicates comma-separated bike models', () => {
    expect(parseCommaList('Yamaha FZ, Bajaj Pulsar 150, Yamaha FZ, ')).toEqual([
      'Yamaha FZ',
      'Bajaj Pulsar 150',
    ]);
  });

  it('rejects negative prices and empty variants', () => {
    const badPrice = productFormSchema.safeParse({
      name: 'Brake Pad',
      variants: [{ variant_name: 'Default', retail_price: -10 }],
    });
    expect(badPrice.success).toBe(false);

    const noVariants = productFormSchema.safeParse({
      name: 'Brake Pad',
      variants: [],
    });
    expect(noVariants.success).toBe(false);

    const valid = productFormSchema.safeParse({
      name: 'Brake Pad',
      part_number: 'BP-100',
      variants: [
        {
          variant_name: 'Front',
          buying_price: 250,
          retail_price: 450,
          wholesale_price: 380,
          opening_stock: 10,
        },
      ],
    });
    expect(valid.success).toBe(true);
  });

  it('validates stock adjustment quantity > 0 and required note', () => {
    const validId = '11111111-1111-4111-8111-111111111111';
    expect(
      stockAdjustmentSchema.safeParse({
        variant_id: validId,
        direction: 'in',
        quantity: 0,
        movement_type: 'adjustment',
        note: 'count',
      }).success,
    ).toBe(false);

    expect(
      stockAdjustmentSchema.safeParse({
        variant_id: validId,
        direction: 'out',
        quantity: 2.5,
        movement_type: 'damage',
        note: 'broken cover',
      }).success,
    ).toBe(true);
  });

  it('generates valid Code128 values and sanitizes PDF text', () => {
    const code = generateCode128Value('BK-');
    expect(code).toMatch(/^BK\d{11}$/);
    expect(sanitizePdfText('Brake\nPad\t#1')).toBe('Brake Pad #1');
  });

  it('picks Pieces as the default unit even when Dozens appears first alphabetically', () => {
    const units: UnitRow[] = [
      {
        id: 'u-dozens',
        shop_id: 's1',
        name: 'Dozens',
        short_name: 'dz',
        allow_decimal: false,
        is_active: true,
        deleted_at: null,
        deleted_by: null,
        created_at: '',
        updated_at: '',
        created_by: null,
      },
      {
        id: 'u-pieces',
        shop_id: 's1',
        name: 'Pieces',
        short_name: 'pcs',
        allow_decimal: false,
        is_active: true,
        deleted_at: null,
        deleted_by: null,
        created_at: '',
        updated_at: '',
        created_by: null,
      },
    ];
    expect(findDefaultUnitId(units)).toBe('u-pieces');
  });

  it('parses dropdown custom field options from both JSON arrays and JSON strings', () => {
    expect(parseDropdownOptions(['Cotton', 'Denim'])).toEqual(['Cotton', 'Denim']);
    expect(parseDropdownOptions('["OEM","Aftermarket"]')).toEqual(['OEM', 'Aftermarket']);
  });
});
