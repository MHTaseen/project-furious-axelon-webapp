import ExcelJS from 'exceljs';
import type { CustomFieldDefinitionRow } from '@/lib/database.types';
import { getDhakaISODate } from '@/lib/format';
import { parseCommaList } from '@/features/products/schemas';
import type { ExcelPreviewRow, ProductWithDetails } from '@/features/products/types';

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return '';
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (val instanceof Date) return getDhakaISODate(val);
  if (typeof val === 'object') {
    if ('text' in val && typeof val.text === 'string') return val.text.trim();
    if ('result' in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => r.text)
        .join('')
        .trim();
    }
  }
  return '';
}

function downloadWorkbook(buffer: ArrayBuffer, filename: string): void {
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Generates and downloads a clean Excel template (.xlsx) for bulk product import,
 * including the active shop's custom fields.
 */
export async function downloadImportTemplate(
  shopName: string,
  shopType: string,
  customFields: CustomFieldDefinitionRow[],
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products');

  const columns: Partial<ExcelJS.Column>[] = [
    { header: 'Product Name*', key: 'name', width: 26 },
    { header: 'Variant Name', key: 'variant_name', width: 18 },
    { header: 'Category', key: 'category_name', width: 18 },
    { header: 'Brand', key: 'brand_name', width: 16 },
    { header: 'Unit', key: 'unit_name', width: 12 },
    { header: 'SKU', key: 'sku', width: 16 },
    { header: 'Barcode (optional)', key: 'barcode', width: 18 },
    { header: 'Buying Price', key: 'buying_price', width: 14 },
    { header: 'Retail Price*', key: 'retail_price', width: 14 },
    { header: 'Wholesale Price', key: 'wholesale_price', width: 16 },
    { header: 'Opening Stock', key: 'opening_stock', width: 14 },
    { header: 'Low Stock Alert', key: 'low_stock_alert', width: 15 },
    { header: 'Size', key: 'size', width: 12 },
    { header: 'Color', key: 'color', width: 12 },
    { header: 'Part Number', key: 'part_number', width: 16 },
    { header: 'Compatible Bikes (comma separated)', key: 'compatible_models', width: 30 },
    { header: 'Warranty Months', key: 'warranty_months', width: 16 },
    { header: 'Description', key: 'description', width: 26 },
    { header: 'Notes', key: 'notes', width: 22 },
  ];

  for (const cf of customFields) {
    columns.push({
      header: `CF:${cf.field_key} (${cf.label}${cf.is_required ? '*' : ''})`,
      key: `cf_${cf.field_key}`,
      width: 20,
    });
  }

  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true };

  // Add one helpful example row matching the shop type
  if (shopType === 'clothing') {
    sheet.addRow({
      name: 'Cotton Polo Shirt',
      variant_name: 'L / Navy',
      category_name: 'T-Shirts',
      brand_name: 'House Brand',
      unit_name: 'Pieces',
      sku: 'POLO-L-NVY',
      barcode: '',
      buying_price: 450,
      retail_price: 850,
      wholesale_price: 680,
      opening_stock: 15,
      low_stock_alert: 5,
      size: 'L',
      color: 'Navy',
      part_number: '',
      compatible_models: '',
      warranty_months: '',
      description: '100% combed cotton polo',
      notes: '',
    });
  } else {
    sheet.addRow({
      name: 'Front Brake Pad',
      variant_name: 'Default',
      category_name: 'Brakes',
      brand_name: 'Yamaha Genuine',
      unit_name: 'Pairs',
      sku: 'BP-FZ-001',
      barcode: '',
      buying_price: 320,
      retail_price: 550,
      wholesale_price: 450,
      opening_stock: 20,
      low_stock_alert: 5,
      size: '',
      color: '',
      part_number: '2GS-F5805-00',
      compatible_models: 'Yamaha FZ-S V2, Yamaha FZ-S V3',
      warranty_months: 6,
      description: 'Original front disc brake pad',
      notes: '',
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const safeSlug = shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadWorkbook(buffer as ArrayBuffer, `products-template-${safeSlug}.xlsx`);
}

/**
 * Parses an uploaded `.xlsx` file using ExcelJS and validates every row cleanly
 * (no partial imports on error).
 */
export async function parseAndValidateExcelFile(
  file: File,
  customFields: CustomFieldDefinitionRow[],
): Promise<ExcelPreviewRow[]> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const sheet = workbook.worksheets[0];
  if (!sheet) {
    throw new Error('The Excel file has no worksheets.');
  }

  // Read header row to map custom fields dynamically
  const headerRow = sheet.getRow(1);
  const customColMap = new Map<number, CustomFieldDefinitionRow>();
  headerRow.eachCell((cell, colNumber) => {
    const text = cellToString(cell.value);
    if (text.startsWith('CF:')) {
      const key = text.slice(3).split(/\s|\(/)[0]?.trim() ?? '';
      const def = customFields.find((cf) => cf.field_key === key);
      if (def) customColMap.set(colNumber, def);
    }
  });

  const seenBarcodes = new Set<string>();
  const seenSkus = new Set<string>();
  const previewRows: ExcelPreviewRow[] = [];

  for (let rowNum = 2; rowNum <= sheet.rowCount; rowNum += 1) {
    const row = sheet.getRow(rowNum);
    const name = cellToString(row.getCell(1).value);
    const variantName = cellToString(row.getCell(2).value) || 'Default';
    const categoryName = cellToString(row.getCell(3).value);
    const brandName = cellToString(row.getCell(4).value);
    const unitName = cellToString(row.getCell(5).value) || 'Pieces';
    const sku = cellToString(row.getCell(6).value);
    const barcode = cellToString(row.getCell(7).value);
    const buyingRaw = cellToString(row.getCell(8).value);
    const retailRaw = cellToString(row.getCell(9).value);
    const wholesaleRaw = cellToString(row.getCell(10).value);
    const stockRaw = cellToString(row.getCell(11).value);
    const lowAlertRaw = cellToString(row.getCell(12).value);
    const size = cellToString(row.getCell(13).value);
    const color = cellToString(row.getCell(14).value);
    const partNumber = cellToString(row.getCell(15).value);
    const compatibleRaw = cellToString(row.getCell(16).value);
    const warrantyRaw = cellToString(row.getCell(17).value);
    const description = cellToString(row.getCell(18).value);
    const notes = cellToString(row.getCell(19).value);

    // Skip completely empty trailing rows
    if (!name && !sku && !barcode && !retailRaw) {
      continue;
    }

    const errors: string[] = [];
    if (!name) errors.push('Product Name is required');

    const buyingPrice = buyingRaw === '' ? 0 : Number(buyingRaw);
    const retailPrice = retailRaw === '' ? Number.NaN : Number(retailRaw);
    const wholesalePrice = wholesaleRaw === '' ? 0 : Number(wholesaleRaw);
    const openingStock = stockRaw === '' ? 0 : Number(stockRaw);
    const lowStockAlert = lowAlertRaw === '' ? 5 : Number(lowAlertRaw);
    const warrantyMonths = warrantyRaw === '' ? null : Number(warrantyRaw);

    if (!Number.isFinite(buyingPrice) || buyingPrice < 0) {
      errors.push('Buying Price must be 0 or greater');
    }
    if (!Number.isFinite(retailPrice) || retailPrice < 0) {
      errors.push('Retail Price is required and must be 0 or greater');
    }
    if (!Number.isFinite(wholesalePrice) || wholesalePrice < 0) {
      errors.push('Wholesale Price must be 0 or greater');
    }
    if (!Number.isFinite(openingStock) || openingStock < 0) {
      errors.push('Opening Stock must be 0 or greater');
    }
    if (!Number.isFinite(lowStockAlert) || lowStockAlert < 0) {
      errors.push('Low Stock Alert must be 0 or greater');
    }
    if (warrantyMonths !== null && (!Number.isInteger(warrantyMonths) || warrantyMonths < 0)) {
      errors.push('Warranty Months must be a whole number >= 0');
    }

    if (barcode) {
      const bKey = barcode.toLowerCase();
      if (seenBarcodes.has(bKey)) {
        errors.push(`Duplicate barcode "${barcode}" inside file`);
      }
      seenBarcodes.add(bKey);
    }
    if (sku) {
      const sKey = sku.toLowerCase();
      if (seenSkus.has(sKey)) {
        errors.push(`Duplicate SKU "${sku}" inside file`);
      }
      seenSkus.add(sKey);
    }

    const attributes: Record<string, string> = {};
    if (size) attributes.size = size;
    if (color) attributes.color = color;

    const customValues: Record<string, string | number | boolean> = {};
    for (const [colIdx, def] of customColMap.entries()) {
      const rawVal = cellToString(row.getCell(colIdx).value);
      if (!rawVal) {
        if (def.is_required) {
          errors.push(`Custom field "${def.label}" is required`);
        }
        continue;
      }
      if (def.field_type === 'number' || def.field_type === 'decimal') {
        const num = Number(rawVal);
        if (!Number.isFinite(num)) {
          errors.push(`Custom field "${def.label}" must be a number`);
        } else {
          customValues[def.field_key] = num;
        }
      } else if (def.field_type === 'boolean') {
        customValues[def.field_key] = ['yes', 'true', '1'].includes(rawVal.toLowerCase());
      } else {
        customValues[def.field_key] = rawVal;
      }
    }

    previewRows.push({
      rowNumber: rowNum,
      data: {
        name,
        variant_name: variantName,
        category_name: categoryName,
        brand_name: brandName,
        unit_name: unitName,
        sku,
        barcode,
        buying_price: Number.isFinite(buyingPrice) ? buyingPrice : 0,
        retail_price: Number.isFinite(retailPrice) ? retailPrice : 0,
        wholesale_price: Number.isFinite(wholesalePrice) ? wholesalePrice : 0,
        opening_stock: Number.isFinite(openingStock) ? openingStock : 0,
        low_stock_alert: Number.isFinite(lowStockAlert) ? lowStockAlert : 5,
        part_number: partNumber,
        compatible_models: parseCommaList(compatibleRaw),
        warranty_months: warrantyMonths,
        description,
        notes,
        attributes,
        custom_fields: customValues,
      },
      errors,
    });
  }

  return previewRows;
}

/**
 * Exports products + variants to Excel (.xlsx) via ExcelJS.
 * Buying price column is included ONLY when `canSeeCosts === true` (owner/manager).
 */
export async function exportProductsToExcel(
  shopName: string,
  products: ProductWithDetails[],
  customFields: CustomFieldDefinitionRow[],
  canSeeCosts: boolean,
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Products');

  const columns: Partial<ExcelJS.Column>[] = [
    { header: 'Product Name', key: 'name', width: 26 },
    { header: 'Variant', key: 'variant_name', width: 18 },
    { header: 'Category', key: 'category', width: 18 },
    { header: 'Brand', key: 'brand', width: 16 },
    { header: 'Unit', key: 'unit', width: 12 },
    { header: 'SKU', key: 'sku', width: 16 },
    { header: 'Barcode', key: 'barcode', width: 18 },
    ...(canSeeCosts ? [{ header: 'Buying Price (BDT)', key: 'buying_price', width: 18 }] : []),
    { header: 'Retail Price (BDT)', key: 'retail_price', width: 18 },
    { header: 'Wholesale Price (BDT)', key: 'wholesale_price', width: 20 },
    { header: 'Stock Qty', key: 'stock_qty', width: 12 },
    { header: 'Low Stock Alert', key: 'low_stock_alert', width: 15 },
    { header: 'Part Number', key: 'part_number', width: 16 },
    { header: 'Compatible Bikes', key: 'compatible_models', width: 28 },
    { header: 'Warranty (Months)', key: 'warranty_months', width: 16 },
    ...customFields.map((cf) => ({
      header: cf.label,
      key: `cf_${cf.field_key}`,
      width: 18,
    })),
  ];

  sheet.columns = columns;
  sheet.getRow(1).font = { bold: true };

  for (const product of products) {
    const cfObj =
      product.custom_fields &&
      typeof product.custom_fields === 'object' &&
      !Array.isArray(product.custom_fields)
        ? (product.custom_fields as Record<string, unknown>)
        : {};

    for (const variant of product.variants) {
      const rowData: Record<string, string | number> = {
        name: product.name,
        variant_name: variant.variant_name,
        category: product.category?.name ?? '',
        brand: product.brand?.name ?? '',
        unit: product.unit?.short_name ?? '',
        sku: variant.sku ?? '',
        barcode: variant.barcode ?? '',
        retail_price: variant.retail_price,
        wholesale_price: variant.wholesale_price,
        stock_qty: variant.stock_qty,
        low_stock_alert: variant.low_stock_alert ?? product.low_stock_alert,
        part_number: product.part_number ?? '',
        compatible_models: product.compatible_models.join(', '),
        warranty_months: product.warranty_months ?? '',
      };

      if (canSeeCosts) {
        rowData.buying_price = variant.buying_price ?? 0;
      }

      for (const cf of customFields) {
        const val = cfObj[cf.field_key];
        rowData[`cf_${cf.field_key}`] = val !== undefined && val !== null ? String(val) : '';
      }

      sheet.addRow(rowData);
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const safeSlug = shopName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const dateStr = getDhakaISODate(new Date());
  downloadWorkbook(buffer as ArrayBuffer, `products-${safeSlug}-${dateStr}.xlsx`);
}
