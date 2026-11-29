/**
 * Database types matching migrations 0001 through 0005.
 * Uses `type` aliases (matching `supabase gen types typescript`) so Supabase's
 * GenericSchema constraints infer every table and RPC cleanly without `any`.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'owner' | 'manager' | 'cashier';
export type ProductType = 'standard' | 'combo';
export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'card' | 'bank';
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
        };
        Returns: string;
      };
      return_purchase: {
        Args: {
          p_shop_id: string;
          p_supplier_id: string;
          p_variant_id: string;
          p_quantity: number;
          p_unit_cost: number;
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
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
