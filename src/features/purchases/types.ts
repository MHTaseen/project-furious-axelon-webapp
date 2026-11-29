import type {
  DamageRow,
  PurchaseItemRow,
  PurchaseOrderItemRow,
  PurchaseOrderRow,
  PurchaseReturnRow,
  PurchaseRow,
  StockBatchRow,
  StockCountItemRow,
  StockCountRow,
  StockTransferItemRow,
  StockTransferRow,
  SupplierPaymentRow,
  SupplierRow,
} from '@/lib/database.types';

export type PurchasesHubTab = 'purchases' | 'suppliers' | 'orders' | 'stock_control';

export interface VariantPickerOption {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  label: string;
  sku: string | null;
  barcode: string | null;
  stockQty: number;
  lowStockAlert: number;
  buyingPrice: number;
  retailPrice: number;
  unitShort: string;
  categoryId: string | null;
  brandId: string | null;
  trackSerials: boolean;
  trackExpiry: boolean;
}

export interface PurchaseItemWithName extends PurchaseItemRow {
  variantLabel: string;
  unitShort: string;
}

export interface PurchaseWithDetails extends PurchaseRow {
  supplierName: string;
  items: PurchaseItemWithName[];
}

export interface PurchaseOrderItemWithName extends PurchaseOrderItemRow {
  variantLabel: string;
  unitShort: string;
}

export interface PurchaseOrderWithDetails extends PurchaseOrderRow {
  supplierName: string;
  supplierPhone: string | null;
  items: PurchaseOrderItemWithName[];
}

export interface PurchaseReturnWithDetails extends PurchaseReturnRow {
  supplierName: string;
  variantLabel: string;
  unitShort: string;
}

export interface DamageWithDetails extends DamageRow {
  variantLabel: string;
  unitShort: string;
}

export interface StockCountItemWithName extends StockCountItemRow {
  variantLabel: string;
  unitShort: string;
}

export interface StockCountWithDetails extends StockCountRow {
  items: StockCountItemWithName[];
  discrepancyCount: number;
}

export interface StockTransferItemWithName extends StockTransferItemRow {
  fromVariantLabel: string;
  toVariantLabel: string;
}

export interface StockTransferWithDetails extends StockTransferRow {
  fromShopName: string;
  toShopName: string;
  items: StockTransferItemWithName[];
}

export interface ExpiringBatchWithProduct extends StockBatchRow {
  variantLabel: string;
  unitShort: string;
  daysLeft: number;
}

export type SupplierStatementEntryType = 'purchase' | 'payment' | 'return';

export interface SupplierStatementEntry {
  id: string;
  date: string;
  createdAt: string;
  type: SupplierStatementEntryType;
  reference: string;
  description: string;
  debit: number; // increases due (purchase)
  credit: number; // reduces due (payment / return)
  runningBalance: number;
}

export interface SupplierStatementData {
  supplier: SupplierRow;
  purchases: PurchaseRow[];
  payments: SupplierPaymentRow[];
  returns: PurchaseReturnRow[];
  entries: SupplierStatementEntry[];
}
