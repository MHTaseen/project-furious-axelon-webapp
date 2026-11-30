/**
 * Database types matching migrations 0001 through 0005.
 * Uses `type` aliases (matching `supabase gen types typescript`) so Supabase's
 * GenericSchema constraints infer every table and RPC cleanly without `any`.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'owner' | 'manager' | 'cashier';
export type ProductType = 'standard' | 'combo';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'card' | 'bank';
export type SalePaymentMethod = PaymentMethod | 'voucher' | 'loyalty';
export type RefundMethod = PaymentMethod | 'credit';
export type PriceTier = 'retail' | 'wholesale';
export type DiscountType = 'none' | 'percent' | 'fixed';
export type OfferScopeType = 'all' | 'category' | 'brand' | 'product';
export type SaleStatus = 'completed' | 'partial_return' | 'returned' | 'voided';
export type QuotationStatus = 'draft' | 'sent' | 'converted' | 'cancelled';
export type PurchaseOrderStatus = 'draft' | 'sent' | 'received' | 'cancelled';
export type StockCountStatus = 'draft' | 'approved' | 'cancelled';
export type CustomFieldType =
  'text' | 'alphanumeric' | 'number' | 'decimal' | 'date' | 'boolean' | 'dropdown';
export type StockMovementType =
  | 'opening'
  | 'purchase'
  | 'sale'
  | 'sale_return'
  | 'purchase_return'
  | 'adjustment'
  | 'damage'
  | 'transfer_in'
  | 'transfer_out'
  | 'stock_count'
  | 'repair_part';
export type PriceType = 'buying' | 'retail' | 'wholesale';
export type SerialStatus = 'in_stock' | 'sold' | 'returned' | 'damaged' | 'warranty';

export type ProfileRow = {
  id: string;
  username: string;
  full_name: string;
  phone: string | null;
  role: UserRole;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ShopRow = {
  id: string;
  name: string;
  slug: string;
  shop_type: string;
  address: string;
  phone: string | null;
  logo_url: string | null;
  accent_color: string;
  invoice_prefix: string;
  default_vat_percent: number;
  receipt_footer: string;
  catalog_enabled: boolean;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ShopMemberRow = {
  id: string;
  shop_id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type AppSettingsRow = {
  id: string;
  singleton: boolean;
  manager_max_discount_percent: number;
  cashier_max_discount_percent: number;
  default_low_stock_level: number;
  expiry_alert_days: number;
  auto_lock_minutes: number;
  default_language: 'en' | 'bn';
  loyalty_enabled: boolean;
  loyalty_earn_per_100: number;
  loyalty_point_value: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type AuditLogRow = {
  id: string;
  table_name: string;
  record_id: string | null;
  action: 'INSERT' | 'UPDATE' | 'DELETE';
  actor_id: string | null;
  shop_id: string | null;
  old_data: Json | null;
  new_data: Json | null;
  created_at: string;
};

export type CategoryRow = {
  id: string;
  shop_id: string;
  parent_id: string | null;
  name: string;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type BrandRow = {
  id: string;
  shop_id: string;
  name: string;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type UnitRow = {
  id: string;
  shop_id: string;
  name: string;
  short_name: string;
  allow_decimal: boolean;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type CustomFieldDefinitionRow = {
  id: string;
  shop_id: string;
  field_key: string;
  label: string;
  field_type: CustomFieldType;
  options: Json;
  is_required: boolean;
  sort_order: number;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ProductRow = {
  id: string;
  shop_id: string;
  category_id: string | null;
  brand_id: string | null;
  unit_id: string | null;
  name: string;
  description: string;
  notes: string;
  product_type: ProductType;
  track_serials: boolean;
  track_expiry: boolean;
  part_number: string | null;
  compatible_models: string[];
  warranty_months: number | null;
  photo_urls: string[];
  custom_fields: Json;
  low_stock_alert: number;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ProductVariantRow = {
  id: string;
  shop_id: string;
  product_id: string;
  variant_name: string;
  sku: string | null;
  barcode: string | null;
  attributes: Json;
  retail_price: number;
  wholesale_price: number;
  stock_qty: number;
  low_stock_alert: number | null;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type VariantCostRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  buying_price: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ComboItemRow = {
  id: string;
  shop_id: string;
  combo_product_id: string;
  component_variant_id: string;
  quantity: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockBatchRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  batch_code: string;
  expiry_date: string;
  qty_remaining: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SerialNumberRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  serial_number: string;
  status: SerialStatus;
  notes: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockMovementRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  movement_type: StockMovementType;
  qty_change: number;
  qty_after: number;
  reference_type: string | null;
  reference_id: string | null;
  note: string;
  created_at: string;
  created_by: string | null;
};

export type PriceHistoryRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  price_type: PriceType;
  old_price: number | null;
  new_price: number;
  created_at: string;
  created_by: string | null;
};

export type StockSummaryRow = {
  total_products: number;
  total_variants: number;
  total_stock_units: number;
  low_stock_variants: number;
  out_of_stock_variants: number;
  total_retail_value: number;
  total_cost_value: number | null;
};

export type SupplierRow = {
  id: string;
  shop_id: string;
  name: string;
  phone: string | null;
  address: string;
  notes: string;
  balance: number;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type PurchaseOrderRow = {
  id: string;
  shop_id: string;
  supplier_id: string;
  po_number: string;
  order_date: string;
  expected_date: string | null;
  status: PurchaseOrderStatus;
  total_amount: number;
  note: string;
  converted_purchase_id: string | null;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type PurchaseOrderItemRow = {
  id: string;
  shop_id: string;
  purchase_order_id: string;
  variant_id: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type PurchaseRow = {
  id: string;
  shop_id: string;
  supplier_id: string;
  purchase_order_id: string | null;
  purchase_number: string;
  purchase_date: string;
  total_amount: number;
  paid_amount: number;
  due_amount: number;
  payment_method: PaymentMethod;
  payment_reference: string;
  note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type PurchaseItemRow = {
  id: string;
  shop_id: string;
  purchase_id: string;
  variant_id: string;
  quantity: number;
  unit_cost: number;
  line_total: number;
  expiry_date: string | null;
  batch_code: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type PurchaseReturnRow = {
  id: string;
  shop_id: string;
  supplier_id: string;
  purchase_id: string | null;
  return_number: string;
  return_date: string;
  variant_id: string;
  quantity: number;
  unit_cost: number;
  total_amount: number;
  reason: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SupplierPaymentRow = {
  id: string;
  shop_id: string;
  supplier_id: string;
  purchase_id: string | null;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_no: string;
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type DamageRow = {
  id: string;
  shop_id: string;
  variant_id: string;
  quantity: number;
  unit_cost: number;
  total_cost: number;
  reason: string;
  damage_date: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockCountRow = {
  id: string;
  shop_id: string;
  count_number: string;
  scope_label: string;
  status: StockCountStatus;
  note: string;
  approved_at: string | null;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockCountItemRow = {
  id: string;
  shop_id: string;
  stock_count_id: string;
  variant_id: string;
  expected_qty: number;
  counted_qty: number;
  difference: number;
  reason: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockTransferRow = {
  id: string;
  from_shop_id: string;
  to_shop_id: string;
  transfer_number: string;
  transfer_date: string;
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type StockTransferItemRow = {
  id: string;
  transfer_id: string;
  from_shop_id: string;
  to_shop_id: string;
  from_variant_id: string;
  to_variant_id: string;
  quantity: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type CustomerRow = {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string;
  birthday: string | null;
  customer_type: PriceTier;
  credit_limit: number;
  loyalty_points: number;
  notes: string;
  custom_fields: Json;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type CustomerShopBalanceRow = {
  customer_id: string;
  shop_id: string;
  balance: number;
  updated_at: string;
};

export type OfferRow = {
  id: string;
  shop_id: string;
  name: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  scope_type: OfferScopeType;
  scope_id: string | null;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type GiftVoucherRow = {
  id: string;
  shop_id: string;
  code: string;
  initial_amount: number;
  remaining_amount: number;
  expires_at: string | null;
  is_active: boolean;
  notes: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SaleRow = {
  id: string;
  shop_id: string;
  customer_id: string | null;
  invoice_number: string;
  client_uuid: string;
  sale_date: string;
  price_tier: PriceTier;
  subtotal: number;
  offer_discount_total: number;
  line_discount_total: number;
  bill_discount_type: DiscountType;
  bill_discount_value: number;
  bill_discount_amount: number;
  vat_percent: number;
  vat_amount: number;
  grand_total: number;
  paid_amount: number;
  due_amount: number;
  loyalty_points_earned: number;
  status: SaleStatus;
  needs_review: boolean;
  review_note: string;
  note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SaleItemRow = {
  id: string;
  shop_id: string;
  sale_id: string;
  variant_id: string;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  quantity: number;
  unit_price: number;
  offer_id: string | null;
  offer_discount: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  line_total: number;
  serial_numbers: string[];
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SaleItemCostRow = {
  id: string;
  shop_id: string;
  sale_id: string;
  sale_item_id: string;
  unit_cost: number;
  total_cost: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SalePaymentRow = {
  id: string;
  shop_id: string;
  sale_id: string;
  payment_method: SalePaymentMethod;
  amount: number;
  reference_no: string;
  voucher_id: string | null;
  points_redeemed: number;
  payment_date: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type HeldBillRow = {
  id: string;
  shop_id: string;
  customer_id: string | null;
  label: string;
  cart_json: Json;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SaleReturnRow = {
  id: string;
  shop_id: string;
  sale_id: string;
  customer_id: string | null;
  return_number: string;
  return_date: string;
  refund_amount: number;
  refund_method: RefundMethod;
  restock_condition: 'restock' | 'damaged';
  reason: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type SaleReturnItemRow = {
  id: string;
  shop_id: string;
  sale_return_id: string;
  sale_item_id: string;
  variant_id: string;
  quantity: number;
  unit_refund: number;
  line_refund: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ExchangeRow = {
  id: string;
  shop_id: string;
  original_sale_id: string;
  sale_return_id: string;
  new_sale_id: string;
  price_difference: number;
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type QuotationRow = {
  id: string;
  shop_id: string;
  customer_id: string | null;
  quotation_number: string;
  quote_date: string;
  valid_until: string | null;
  price_tier: PriceTier;
  subtotal: number;
  vat_percent: number;
  vat_amount: number;
  total_amount: number;
  status: QuotationStatus;
  converted_sale_id: string | null;
  note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type QuotationItemRow = {
  id: string;
  shop_id: string;
  quotation_id: string;
  variant_id: string;
  product_name_snapshot: string;
  variant_name_snapshot: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type CustomerPaymentRow = {
  id: string;
  shop_id: string;
  customer_id: string;
  sale_id: string | null;
  receipt_number: string;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_no: string;
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type LoyaltyTransactionRow = {
  id: string;
  shop_id: string | null;
  customer_id: string;
  sale_id: string | null;
  points_change: number;
  points_after: number;
  reason: string;
  created_at: string;
  created_by: string | null;
};

export type InstallmentPlanRow = {
  id: string;
  shop_id: string;
  customer_id: string;
  sale_id: string | null;
  plan_number: string;
  total_amount: number;
  down_payment: number;
  financed_amount: number;
  num_installments: number;
  installment_amount: number;
  frequency: 'weekly' | 'monthly';
  start_date: string;
  status: 'active' | 'completed' | 'cancelled';
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type InstallmentRow = {
  id: string;
  shop_id: string;
  plan_id: string;
  installment_no: number;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  paid_date: string | null;
  payment_method: PaymentMethod | null;
  reference_no: string;
  status: 'pending' | 'partial' | 'paid';
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type BuiltinWhatsappTemplateKey =
  | 'invoice'
  | 'due_reminder'
  | 'installment_reminder'
  | 'offer_broadcast'
  | 'birthday_wish'
  | 'quotation'
  | 'purchase_order'
  | 'customer_statement';

export type WhatsappTemplateKey = BuiltinWhatsappTemplateKey | (string & {});

export type WhatsappTemplateRow = {
  id: string;
  template_key: WhatsappTemplateKey;
  title: string;
  body_en: string;
  body_bn: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ExpenseCategoryRow = {
  id: string;
  shop_id: string;
  name: string;
  is_active: boolean;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ExpenseRow = {
  id: string;
  shop_id: string;
  category_id: string;
  amount: number;
  payment_method: PaymentMethod;
  expense_date: string;
  note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type CashAccountRow = {
  id: string;
  shop_id: string;
  account_type: 'cash' | 'bank' | 'bkash' | 'nagad';
  name: string;
  balance: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type CashTransactionRow = {
  id: string;
  shop_id: string;
  account_id: string;
  direction: 'in' | 'out';
  tx_type: string;
  amount: number;
  balance_after: number;
  reference_type: string | null;
  reference_id: string | null;
  tx_date: string;
  note: string;
  created_at: string;
  created_by: string | null;
};

export type OwnerWithdrawalRow = {
  id: string;
  shop_id: string;
  amount: number;
  payment_method: 'cash' | 'bkash' | 'nagad' | 'bank';
  withdrawal_date: string;
  note: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type DailyClosingRow = {
  id: string;
  shop_id: string;
  closing_date: string;
  expected_cash: number;
  counted_cash: number;
  difference: number;
  status: 'closed' | 'reopened';
  note: string;
  closed_by: string | null;
  reopened_by: string | null;
  reopened_at: string | null;
  reopen_reason: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type ProfitSummaryRow = {
  total_sales: number;
  total_returns: number;
  net_sales: number;
  total_cogs: number;
  gross_profit: number;
  total_expenses: number;
  net_profit: number;
  owner_withdrawals: number | null;
};

export type RepairJobStatus = 'received' | 'in_progress' | 'ready' | 'delivered';

export type RepairJobRow = {
  id: string;
  shop_id: string;
  job_number: string;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  bike_model: string;
  registration_no: string;
  problem: string;
  mechanic_name: string;
  labor_charge: number;
  parts_total: number;
  total_amount: number;
  status: RepairJobStatus;
  linked_sale_id: string | null;
  note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type RepairJobPartRow = {
  id: string;
  shop_id: string;
  repair_job_id: string;
  variant_id: string;
  item_name: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  created_at: string;
  created_by: string | null;
};

export type WarrantyClaimStatus =
  'received' | 'sent_to_supplier' | 'replaced' | 'repaired' | 'rejected' | 'returned_to_customer';

export type WarrantyClaimRow = {
  id: string;
  shop_id: string;
  claim_number: string;
  sale_id: string | null;
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  variant_id: string;
  item_name: string;
  serial_number: string;
  issue: string;
  status: WarrantyClaimStatus;
  resolution_note: string;
  deleted_at: string | null;
  deleted_by: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
};

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: {
          id: string;
          username: string;
          full_name: string;
          phone?: string | null;
          role: UserRole;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          full_name?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      shops: {
        Row: ShopRow;
        Insert: {
          id?: string;
          name: string;
          slug: string;
          shop_type: string;
          address?: string;
          phone?: string | null;
          logo_url?: string | null;
          accent_color?: string;
          invoice_prefix: string;
          default_vat_percent?: number;
          receipt_footer?: string;
          catalog_enabled?: boolean;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          address?: string;
          phone?: string | null;
          logo_url?: string | null;
          accent_color?: string;
          invoice_prefix?: string;
          default_vat_percent?: number;
          receipt_footer?: string;
          catalog_enabled?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      shop_members: {
        Row: ShopMemberRow;
        Insert: {
          id?: string;
          shop_id: string;
          user_id: string;
          created_by?: string | null;
        };
        Update: {
          shop_id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      app_settings: {
        Row: AppSettingsRow;
        Insert: {
          id?: string;
          singleton?: boolean;
        };
        Update: {
          manager_max_discount_percent?: number;
          cashier_max_discount_percent?: number;
          default_low_stock_level?: number;
          expiry_alert_days?: number;
          auto_lock_minutes?: number;
          default_language?: 'en' | 'bn';
          loyalty_enabled?: boolean;
          loyalty_earn_per_100?: number;
          loyalty_point_value?: number;
        };
        Relationships: [];
      };
      audit_log: {
        Row: AuditLogRow;
        Insert: {
          id?: string;
          table_name: string;
          action: 'INSERT' | 'UPDATE' | 'DELETE';
        };
        Update: {
          table_name?: string;
        };
        Relationships: [];
      };
      categories: {
        Row: CategoryRow;
        Insert: {
          id?: string;
          shop_id: string;
          parent_id?: string | null;
          name: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          parent_id?: string | null;
          name?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      brands: {
        Row: BrandRow;
        Insert: {
          id?: string;
          shop_id: string;
          name: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          is_active?: boolean;
        };
        Relationships: [];
      };
      units: {
        Row: UnitRow;
        Insert: {
          id?: string;
          shop_id: string;
          name: string;
          short_name: string;
          allow_decimal?: boolean;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          short_name?: string;
          allow_decimal?: boolean;
          is_active?: boolean;
        };
        Relationships: [];
      };
      custom_field_definitions: {
        Row: CustomFieldDefinitionRow;
        Insert: {
          id?: string;
          shop_id: string;
          field_key: string;
          label: string;
          field_type: CustomFieldType;
          options?: Json;
          is_required?: boolean;
          sort_order?: number;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          label?: string;
          field_type?: CustomFieldType;
          options?: Json;
          is_required?: boolean;
          sort_order?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      products: {
        Row: ProductRow;
        Insert: {
          id?: string;
          shop_id: string;
          category_id?: string | null;
          brand_id?: string | null;
          unit_id?: string | null;
          name: string;
          description?: string;
          notes?: string;
          product_type?: ProductType;
          track_serials?: boolean;
          track_expiry?: boolean;
          part_number?: string | null;
          compatible_models?: string[];
          warranty_months?: number | null;
          photo_urls?: string[];
          custom_fields?: Json;
          low_stock_alert?: number;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          category_id?: string | null;
          brand_id?: string | null;
          unit_id?: string | null;
          name?: string;
          description?: string;
          notes?: string;
          product_type?: ProductType;
          track_serials?: boolean;
          track_expiry?: boolean;
          part_number?: string | null;
          compatible_models?: string[];
          warranty_months?: number | null;
          photo_urls?: string[];
          custom_fields?: Json;
          low_stock_alert?: number;
          is_active?: boolean;
        };
        Relationships: [];
      };
      product_variants: {
        Row: ProductVariantRow;
        Insert: {
          id?: string;
          shop_id: string;
          product_id: string;
          variant_name?: string;
          sku?: string | null;
          barcode?: string | null;
          attributes?: Json;
          retail_price?: number;
          wholesale_price?: number;
          low_stock_alert?: number | null;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          variant_name?: string;
          sku?: string | null;
          barcode?: string | null;
          attributes?: Json;
          retail_price?: number;
          wholesale_price?: number;
          low_stock_alert?: number | null;
          is_active?: boolean;
        };
        Relationships: [];
      };
      variant_costs: {
        Row: VariantCostRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          buying_price: number;
          created_by?: string | null;
        };
        Update: {
          buying_price?: number;
        };
        Relationships: [];
      };
      combo_items: {
        Row: ComboItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          combo_product_id: string;
          component_variant_id: string;
          quantity: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      stock_batches: {
        Row: StockBatchRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          batch_code?: string;
          expiry_date: string;
          qty_remaining: number;
          created_by?: string | null;
        };
        Update: {
          batch_code?: string;
          expiry_date?: string;
          qty_remaining?: number;
        };
        Relationships: [];
      };
      serial_numbers: {
        Row: SerialNumberRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          serial_number: string;
          status?: SerialStatus;
          notes?: string;
          created_by?: string | null;
        };
        Update: {
          status?: SerialStatus;
          notes?: string;
        };
        Relationships: [];
      };
      stock_movements: {
        Row: StockMovementRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          movement_type: StockMovementType;
          qty_change: number;
          note?: string;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      price_history: {
        Row: PriceHistoryRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          price_type: PriceType;
          old_price?: number | null;
          new_price: number;
          created_by?: string | null;
        };
        Update: {
          new_price?: number;
        };
        Relationships: [];
      };
      suppliers: {
        Row: SupplierRow;
        Insert: {
          id?: string;
          shop_id: string;
          name: string;
          phone?: string | null;
          address?: string;
          notes?: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          phone?: string | null;
          address?: string;
          notes?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_orders: {
        Row: PurchaseOrderRow;
        Insert: {
          id?: string;
          shop_id: string;
          supplier_id: string;
          po_number: string;
          order_date?: string;
          expected_date?: string | null;
          status?: PurchaseOrderStatus;
          total_amount?: number;
          note?: string;
          created_by?: string | null;
        };
        Update: {
          status?: PurchaseOrderStatus;
          note?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      purchase_order_items: {
        Row: PurchaseOrderItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          purchase_order_id: string;
          variant_id: string;
          quantity: number;
          unit_cost: number;
          line_total: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      purchases: {
        Row: PurchaseRow;
        Insert: {
          id?: string;
          shop_id: string;
          supplier_id: string;
          purchase_number: string;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      purchase_items: {
        Row: PurchaseItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          purchase_id: string;
          variant_id: string;
          quantity: number;
          unit_cost: number;
          line_total: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      purchase_returns: {
        Row: PurchaseReturnRow;
        Insert: {
          id?: string;
          shop_id: string;
          supplier_id: string;
          return_number: string;
          variant_id: string;
          quantity: number;
          unit_cost: number;
          total_amount: number;
          reason: string;
          created_by?: string | null;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      supplier_payments: {
        Row: SupplierPaymentRow;
        Insert: {
          id?: string;
          shop_id: string;
          supplier_id: string;
          amount: number;
          payment_method?: PaymentMethod;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      damages: {
        Row: DamageRow;
        Insert: {
          id?: string;
          shop_id: string;
          variant_id: string;
          quantity: number;
          reason: string;
          created_by?: string | null;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      stock_counts: {
        Row: StockCountRow;
        Insert: {
          id?: string;
          shop_id: string;
          count_number: string;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      stock_count_items: {
        Row: StockCountItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          stock_count_id: string;
          variant_id: string;
          expected_qty: number;
          counted_qty: number;
          difference: number;
          created_by?: string | null;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      stock_transfers: {
        Row: StockTransferRow;
        Insert: {
          id?: string;
          from_shop_id: string;
          to_shop_id: string;
          transfer_number: string;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      stock_transfer_items: {
        Row: StockTransferItemRow;
        Insert: {
          id?: string;
          transfer_id: string;
          from_shop_id: string;
          to_shop_id: string;
          from_variant_id: string;
          to_variant_id: string;
          quantity: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      customers: {
        Row: CustomerRow;
        Insert: {
          id?: string;
          name: string;
          phone?: string | null;
          email?: string | null;
          address?: string;
          birthday?: string | null;
          customer_type?: PriceTier;
          credit_limit?: number;
          notes?: string;
          custom_fields?: Json;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          phone?: string | null;
          email?: string | null;
          address?: string;
          birthday?: string | null;
          customer_type?: PriceTier;
          credit_limit?: number;
          notes?: string;
          custom_fields?: Json;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      customer_shop_balances: {
        Row: CustomerShopBalanceRow;
        Insert: {
          customer_id: string;
          shop_id: string;
          balance?: number;
        };
        Update: {
          balance?: number;
        };
        Relationships: [];
      };
      offers: {
        Row: OfferRow;
        Insert: {
          id?: string;
          shop_id: string;
          name: string;
          discount_type: 'percent' | 'fixed';
          discount_value: number;
          scope_type?: OfferScopeType;
          scope_id?: string | null;
          starts_at: string;
          ends_at: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          discount_type?: 'percent' | 'fixed';
          discount_value?: number;
          scope_type?: OfferScopeType;
          scope_id?: string | null;
          starts_at?: string;
          ends_at?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      gift_vouchers: {
        Row: GiftVoucherRow;
        Insert: {
          id?: string;
          shop_id: string;
          code: string;
          initial_amount: number;
          remaining_amount: number;
          expires_at?: string | null;
          is_active?: boolean;
          notes?: string;
          created_by?: string | null;
        };
        Update: {
          is_active?: boolean;
          expires_at?: string | null;
          notes?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      sales: {
        Row: SaleRow;
        Insert: {
          id?: string;
          shop_id: string;
          invoice_number: string;
          client_uuid: string;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      sale_items: {
        Row: SaleItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          sale_id: string;
          variant_id: string;
          product_name_snapshot: string;
          quantity: number;
          unit_price: number;
          line_total: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      sale_item_costs: {
        Row: SaleItemCostRow;
        Insert: {
          id?: string;
          shop_id: string;
          sale_id: string;
          sale_item_id: string;
          unit_cost: number;
          total_cost: number;
          created_by?: string | null;
        };
        Update: {
          unit_cost?: number;
        };
        Relationships: [];
      };
      sale_payments: {
        Row: SalePaymentRow;
        Insert: {
          id?: string;
          shop_id: string;
          sale_id: string;
          payment_method: SalePaymentMethod;
          amount: number;
          created_by?: string | null;
        };
        Update: {
          reference_no?: string;
        };
        Relationships: [];
      };
      held_bills: {
        Row: HeldBillRow;
        Insert: {
          id?: string;
          shop_id: string;
          customer_id?: string | null;
          label?: string;
          cart_json: Json;
          created_by?: string | null;
        };
        Update: {
          label?: string;
          cart_json?: Json;
        };
        Relationships: [];
      };
      sale_returns: {
        Row: SaleReturnRow;
        Insert: {
          id?: string;
          shop_id: string;
          sale_id: string;
          return_number: string;
          refund_amount: number;
          reason: string;
          created_by?: string | null;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      sale_return_items: {
        Row: SaleReturnItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          sale_return_id: string;
          sale_item_id: string;
          variant_id: string;
          quantity: number;
          unit_refund: number;
          line_refund: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      exchanges: {
        Row: ExchangeRow;
        Insert: {
          id?: string;
          shop_id: string;
          original_sale_id: string;
          sale_return_id: string;
          new_sale_id: string;
          price_difference: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      quotations: {
        Row: QuotationRow;
        Insert: {
          id?: string;
          shop_id: string;
          quotation_number: string;
          created_by?: string | null;
        };
        Update: {
          status?: QuotationStatus;
          note?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      quotation_items: {
        Row: QuotationItemRow;
        Insert: {
          id?: string;
          shop_id: string;
          quotation_id: string;
          variant_id: string;
          product_name_snapshot: string;
          quantity: number;
          unit_price: number;
          line_total: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      customer_payments: {
        Row: CustomerPaymentRow;
        Insert: {
          id?: string;
          shop_id: string;
          customer_id: string;
          receipt_number: string;
          amount: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      loyalty_transactions: {
        Row: LoyaltyTransactionRow;
        Insert: {
          id?: string;
          customer_id: string;
          points_change: number;
          points_after: number;
          created_by?: string | null;
        };
        Update: {
          reason?: string;
        };
        Relationships: [];
      };
      installment_plans: {
        Row: InstallmentPlanRow;
        Insert: {
          id?: string;
          shop_id: string;
          customer_id: string;
          plan_number: string;
          total_amount: number;
          financed_amount: number;
          num_installments: number;
          installment_amount: number;
          created_by?: string | null;
        };
        Update: {
          status?: 'active' | 'completed' | 'cancelled';
        };
        Relationships: [];
      };
      installments: {
        Row: InstallmentRow;
        Insert: {
          id?: string;
          shop_id: string;
          plan_id: string;
          installment_no: number;
          due_date: string;
          amount_due: number;
          created_by?: string | null;
        };
        Update: {
          status?: 'pending' | 'partial' | 'paid';
        };
        Relationships: [];
      };
      whatsapp_templates: {
        Row: WhatsappTemplateRow;
        Insert: {
          id?: string;
          template_key: WhatsappTemplateKey;
          title: string;
          body_en: string;
          body_bn: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          title?: string;
          body_en?: string;
          body_bn?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      expense_categories: {
        Row: ExpenseCategoryRow;
        Insert: {
          id?: string;
          shop_id: string;
          name: string;
          is_active?: boolean;
          created_by?: string | null;
        };
        Update: {
          name?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      expenses: {
        Row: ExpenseRow;
        Insert: {
          id?: string;
          shop_id: string;
          category_id: string;
          amount: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      cash_accounts: {
        Row: CashAccountRow;
        Insert: {
          id?: string;
          shop_id: string;
          account_type: 'cash' | 'bank' | 'bkash' | 'nagad';
          name: string;
        };
        Update: {
          name?: string;
        };
        Relationships: [];
      };
      cash_transactions: {
        Row: CashTransactionRow;
        Insert: {
          id?: string;
          shop_id: string;
          account_id: string;
          direction: 'in' | 'out';
          tx_type: string;
          amount: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      owner_withdrawals: {
        Row: OwnerWithdrawalRow;
        Insert: {
          id?: string;
          shop_id: string;
          amount: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      daily_closings: {
        Row: DailyClosingRow;
        Insert: {
          id?: string;
          shop_id: string;
          closing_date: string;
          counted_cash: number;
          created_by?: string | null;
        };
        Update: {
          note?: string;
        };
        Relationships: [];
      };
      repair_jobs: {
        Row: RepairJobRow;
        Insert: {
          id?: string;
          shop_id: string;
          job_number: string;
          problem: string;
          created_by?: string | null;
        };
        Update: {
          status?: RepairJobStatus;
        };
        Relationships: [];
      };
      repair_job_parts: {
        Row: RepairJobPartRow;
        Insert: {
          id?: string;
          shop_id: string;
          repair_job_id: string;
          variant_id: string;
          item_name: string;
          quantity: number;
          unit_price: number;
          line_total: number;
          created_by?: string | null;
        };
        Update: {
          quantity?: number;
        };
        Relationships: [];
      };
      warranty_claims: {
        Row: WarrantyClaimRow;
        Insert: {
          id?: string;
          shop_id: string;
          claim_number: string;
          variant_id: string;
          item_name: string;
          issue: string;
          created_by?: string | null;
        };
        Update: {
          status?: WarrantyClaimStatus;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      is_owner_aal2: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      set_app_pin: {
        Args: { p_pin: string };
        Returns: undefined;
      };
      verify_app_pin: {
        Args: { p_pin: string };
        Returns: boolean;
      };
      has_app_pin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      soft_delete_shop: {
        Args: { p_shop_id: string };
        Returns: undefined;
      };
      restore_shop: {
        Args: { p_shop_id: string };
        Returns: undefined;
      };
      save_product_with_variants: {
        Args: { p_payload: Json };
        Returns: string;
      };
      adjust_stock: {
        Args: {
          p_shop_id: string;
          p_variant_id: string;
          p_qty_change: number;
          p_movement_type?: string;
          p_note?: string;
          p_expiry_date?: string | null;
          p_batch_code?: string;
          p_serials?: string[] | null;
        };
        Returns: number;
      };
      bulk_import_products: {
        Args: { p_shop_id: string; p_items: Json };
        Returns: number;
      };
      soft_delete_product: {
        Args: { p_product_id: string };
        Returns: undefined;
      };
      restore_product: {
        Args: { p_product_id: string };
        Returns: undefined;
      };
      get_shop_stock_summary: {
        Args: { p_shop_id?: string | null };
        Returns: StockSummaryRow[];
      };
      create_purchase_order: {
        Args: { p_payload: Json };
        Returns: string;
      };
      receive_purchase: {
        Args: { p_payload: Json };
        Returns: string;
      };
      pay_supplier: {
        Args: {
          p_shop_id: string;
          p_supplier_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_payment_date?: string | null;
          p_purchase_id?: string | null;
          p_reference_no?: string;
          p_note?: string;
          p_allow_negative_override?: boolean;
        };
        Returns: string;
      };
      return_purchase: {
        Args: {
          p_shop_id: string;
          p_supplier_id: string;
          p_variant_id: string;
          p_quantity: number;
          p_reason: string;
          p_return_date?: string | null;
          p_purchase_id?: string | null;
        };
        Returns: string;
      };
      record_damage: {
        Args: {
          p_shop_id: string;
          p_variant_id: string;
          p_quantity: number;
          p_reason: string;
          p_damage_date?: string | null;
        };
        Returns: string;
      };
      apply_stock_count: {
        Args: { p_payload: Json };
        Returns: string;
      };
      transfer_stock: {
        Args: {
          p_from_shop_id: string;
          p_to_shop_id: string;
          p_items: Json;
          p_note?: string;
          p_transfer_date?: string | null;
        };
        Returns: string;
      };
      soft_delete_supplier: {
        Args: { p_supplier_id: string };
        Returns: undefined;
      };
      create_sale: {
        Args: { p_payload: Json };
        Returns: Json;
      };
      return_sale: {
        Args: { p_payload: Json };
        Returns: string;
      };
      exchange_sale: {
        Args: { p_payload: Json };
        Returns: Json;
      };
      create_quotation: {
        Args: { p_payload: Json };
        Returns: string;
      };
      create_gift_voucher: {
        Args: { p_payload: Json };
        Returns: string;
      };
      mark_sale_reviewed: {
        Args: { p_sale_id: string };
        Returns: undefined;
      };
      collect_customer_payment: {
        Args: {
          p_shop_id: string;
          p_customer_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_payment_date?: string | null;
          p_sale_id?: string | null;
          p_reference_no?: string;
          p_note?: string;
        };
        Returns: string;
      };
      create_installment_plan: {
        Args: { p_payload: Json };
        Returns: string;
      };
      pay_installment: {
        Args: {
          p_shop_id: string;
          p_installment_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_payment_date?: string | null;
          p_reference_no?: string;
        };
        Returns: string;
      };
      soft_delete_customer: {
        Args: { p_customer_id: string };
        Returns: undefined;
      };
      record_expense: {
        Args: {
          p_shop_id: string;
          p_category_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_expense_date?: string | null;
          p_note?: string;
          p_allow_negative_override?: boolean;
        };
        Returns: string;
      };
      record_owner_withdrawal: {
        Args: {
          p_shop_id: string;
          p_amount: number;
          p_payment_method?: string;
          p_withdrawal_date?: string | null;
          p_note?: string;
          p_allow_negative_override?: boolean;
        };
        Returns: string;
      };
      transfer_cash_between_accounts: {
        Args: {
          p_shop_id: string;
          p_from_account_id: string;
          p_to_account_id: string;
          p_amount: number;
          p_note?: string;
          p_allow_negative_override?: boolean;
        };
        Returns: undefined;
      };
      set_account_opening_balance: {
        Args: {
          p_shop_id: string;
          p_account_id: string;
          p_amount: number;
          p_note?: string;
        };
        Returns: string;
      };
      close_daily_cash: {
        Args: {
          p_shop_id: string;
          p_closing_date: string;
          p_counted_cash: number;
          p_note?: string;
        };
        Returns: string;
      };
      reopen_daily_closing: {
        Args: {
          p_closing_id: string;
          p_reason: string;
        };
        Returns: undefined;
      };
      get_profit_summary: {
        Args: {
          p_shop_id?: string | null;
          p_start_date?: string | null;
          p_end_date?: string | null;
        };
        Returns: ProfitSummaryRow[];
      };
      create_repair_job: {
        Args: { p_payload: Json };
        Returns: Json;
      };
      add_repair_job_part: {
        Args: {
          p_shop_id: string;
          p_job_id: string;
          p_variant_id: string;
          p_quantity: number;
        };
        Returns: Json;
      };
      update_repair_job: {
        Args: {
          p_job_id: string;
          p_status: string;
          p_labor_charge?: number | null;
          p_mechanic_name?: string | null;
          p_note?: string | null;
        };
        Returns: Json;
      };
      create_warranty_claim: {
        Args: { p_payload: Json };
        Returns: Json;
      };
      update_warranty_claim: {
        Args: {
          p_claim_id: string;
          p_status: string;
          p_resolution_note?: string;
        };
        Returns: undefined;
      };
      get_public_catalog: {
        Args: { p_shop_slug: string };
        Returns: Json;
      };
      restore_supplier: {
        Args: { p_supplier_id: string };
        Returns: undefined;
      };
      restore_customer: {
        Args: { p_customer_id: string };
        Returns: undefined;
      };
      permanently_delete_soft_deleted: {
        Args: { p_table: string; p_record_id: string };
        Returns: undefined;
      };
      delete_owner_list_item: {
        Args: {
          p_kind: 'unit' | 'custom_field' | 'expense_category' | 'whatsapp_template';
          p_id: string;
        };
        Returns: undefined;
      };
      get_owner_list_usage_counts: {
        Args: { p_shop_id: string };
        Returns: Json;
      };
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
