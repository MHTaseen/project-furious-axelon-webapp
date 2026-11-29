/**
 * Database types matching migrations 0001, 0002, and 0003.
 * Uses `type` aliases (matching `supabase gen types typescript`) so Supabase's
 * GenericSchema constraints infer every table and RPC cleanly without `any`.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'owner' | 'manager' | 'cashier';
export type ProductType = 'standard' | 'combo';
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
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
