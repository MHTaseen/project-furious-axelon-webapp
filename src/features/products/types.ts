import type {
  BrandRow,
  CategoryRow,
  ComboItemRow,
  CustomFieldDefinitionRow,
  PriceHistoryRow,
  ProductRow,
  ProductVariantRow,
  SerialNumberRow,
  StockBatchRow,
  StockMovementRow,
  UnitRow,
} from '@/lib/database.types';

export interface VariantWithCost extends ProductVariantRow {
  buying_price: number | null; // Always null for cashiers
}

export interface ProductWithDetails extends ProductRow {
  category: CategoryRow | null;
  brand: BrandRow | null;
  unit: UnitRow | null;
  variants: VariantWithCost[];
  combo_items: ComboItemRow[];
  total_stock: number;
  min_retail_price: number;
  max_retail_price: number;
  is_low_stock: boolean;
  is_out_of_stock: boolean;
  serial_numbers_in_stock: string[];
  nearest_expiry: string | null;
}

export interface ShopCatalogMeta {
  categories: CategoryRow[];
  brands: BrandRow[];
  units: UnitRow[];
  customFields: CustomFieldDefinitionRow[];
}

export interface ProductDetailData {
  priceHistory: PriceHistoryRow[];
  stockMovements: StockMovementRow[];
  batches: StockBatchRow[];
  serials: SerialNumberRow[];
}

export type StockStatusFilter = 'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'expiring';
export type ProductSortOption =
  'newest' | 'name_asc' | 'stock_asc' | 'stock_desc' | 'price_asc' | 'price_desc';
export type ProductViewTab = 'all' | 'low_stock' | 'dead_stock' | 'reorder';

export interface ProductFilterState {
  search: string;
  categoryId: string;
  brandId: string;
  stockStatus: StockStatusFilter;
  productType: 'all' | 'standard' | 'combo';
  customFieldKey: string;
  customFieldValue: string;
  sortBy: ProductSortOption;
  deadStockDays: 30 | 60 | 90;
}

export interface ExcelPreviewRow {
  rowNumber: number;
  data: {
    name: string;
    variant_name: string;
    category_name: string;
    brand_name: string;
    unit_name: string;
    sku: string;
    barcode: string;
    buying_price: number;
    retail_price: number;
    wholesale_price: number;
    opening_stock: number;
    low_stock_alert: number;
    part_number: string;
    compatible_models: string[];
    warranty_months: number | null;
    description: string;
    notes: string;
    attributes: Record<string, string>;
    custom_fields: Record<string, string | number | boolean>;
  };
  errors: string[];
}
