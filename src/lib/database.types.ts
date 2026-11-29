/**
 * Database types matching supabase/migrations/0001_stage1_foundation.sql.
 * Uses `type` aliases (matching `supabase gen types typescript`) so Supabase's
 * GenericSchema constraints infer every table and RPC cleanly without `any`.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = 'owner' | 'manager' | 'cashier';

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
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      current_user_role: {
        Args: Record<PropertyKey, never>;
        Returns: UserRole | null;
      };
      is_active_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_owner: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_owner_aal2: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      has_shop_access: {
        Args: { p_shop_id: string };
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
    };
    Enums: {
      user_role: UserRole;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};
