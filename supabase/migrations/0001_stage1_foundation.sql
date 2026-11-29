-- ============================================================================
-- Stage 1 — Foundation & Security Core
-- Migration: 0001_stage1_foundation.sql
--
-- Security notes:
-- 1. Supabase project has auto-grant OFF and auto-RLS ON.
--    Every table, column, and function grant is explicit and minimal.
-- 2. ZERO privileges are granted to `anon` in Stage 1.
-- 3. Every table has RLS enabled and deny-by-default policies.
-- 4. Single-owner enforcement is guaranteed at the database level via both
--    a unique partial index and a BEFORE trigger.
-- 5. Every function uses explicit `SET search_path = ''` and fully-qualified
--    names to prevent search_path hijacking and pass Security Advisor cleanly.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. Role Enum
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_type t
    JOIN pg_namespace n ON n.oid = t.typnamespace
    WHERE t.typname = 'user_role' AND n.nspname = 'public'
  ) THEN
    CREATE TYPE public.user_role AS ENUM ('owner', 'manager', 'cashier');
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. Common Trigger Helpers (updated_at)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. Core Tables
-- ----------------------------------------------------------------------------

-- 3.1 Profiles (1:1 with auth.users)
CREATE TABLE public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username text NOT NULL UNIQUE,
  full_name text NOT NULL,
  phone text,
  role public.user_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  app_pin_hash text,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT profiles_username_format CHECK (username ~ '^[a-z0-9._-]{3,32}$'),
  CONSTRAINT profiles_full_name_not_empty CHECK (char_length(trim(full_name)) >= 1),
  CONSTRAINT profiles_phone_bd_format CHECK (phone IS NULL OR phone ~ '^\+8801[3-9][0-9]{8}$')
);

CREATE INDEX profiles_role_idx ON public.profiles (role);
CREATE INDEX profiles_is_active_idx ON public.profiles (is_active) WHERE deleted_at IS NULL;

-- Guarantees at most ONE owner account can ever exist in the database
CREATE UNIQUE INDEX profiles_single_owner_idx
  ON public.profiles ((true))
  WHERE role = 'owner';

-- 3.2 Shops (pre-seeded with Bike Parts & Clothing; owner can add more)
CREATE TABLE public.shops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  shop_type text NOT NULL,
  address text NOT NULL DEFAULT '',
  phone text,
  logo_url text,
  accent_color text NOT NULL DEFAULT '#2563eb',
  invoice_prefix text NOT NULL UNIQUE,
  default_vat_percent numeric(5, 2) NOT NULL DEFAULT 0.00,
  receipt_footer text NOT NULL DEFAULT '',
  catalog_enabled boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT shops_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT shops_slug_format CHECK (slug ~ '^[a-z0-9-]{2,48}$'),
  CONSTRAINT shops_accent_hex CHECK (accent_color ~ '^#[0-9a-fA-F]{6}$'),
  CONSTRAINT shops_invoice_prefix_format CHECK (invoice_prefix ~ '^[A-Z0-9-]{2,10}$'),
  CONSTRAINT shops_vat_range CHECK (default_vat_percent >= 0 AND default_vat_percent <= 100),
  CONSTRAINT shops_phone_bd_format CHECK (phone IS NULL OR phone ~ '^\+8801[3-9][0-9]{8}$')
);

CREATE INDEX shops_active_idx ON public.shops (is_active) WHERE deleted_at IS NULL;

-- 3.3 Shop Members (staff-to-shop assignments)
CREATE TABLE public.shop_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT shop_members_unique UNIQUE (shop_id, user_id)
);

CREATE INDEX shop_members_user_id_idx ON public.shop_members (user_id);
CREATE INDEX shop_members_shop_id_idx ON public.shop_members (shop_id);

-- 3.4 App Settings (singleton owner-managed global settings)
CREATE TABLE public.app_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  singleton boolean NOT NULL DEFAULT true UNIQUE,
  manager_max_discount_percent numeric(5, 2) NOT NULL DEFAULT 15.00,
  cashier_max_discount_percent numeric(5, 2) NOT NULL DEFAULT 5.00,
  default_low_stock_level numeric(14, 3) NOT NULL DEFAULT 5.000,
  expiry_alert_days integer NOT NULL DEFAULT 30,
  auto_lock_minutes integer NOT NULL DEFAULT 10,
  default_language text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT app_settings_singleton_true CHECK (singleton = true),
  CONSTRAINT app_settings_manager_discount_range CHECK (
    manager_max_discount_percent >= 0 AND manager_max_discount_percent <= 100
  ),
  CONSTRAINT app_settings_cashier_discount_range CHECK (
    cashier_max_discount_percent >= 0 AND cashier_max_discount_percent <= 100
  ),
  CONSTRAINT app_settings_low_stock_non_negative CHECK (default_low_stock_level >= 0),
  CONSTRAINT app_settings_expiry_days_non_negative CHECK (expiry_alert_days >= 0),
  CONSTRAINT app_settings_auto_lock_range CHECK (auto_lock_minutes >= 1 AND auto_lock_minutes <= 60),
  CONSTRAINT app_settings_language_valid CHECK (default_language IN ('en', 'bn'))
);

-- 3.5 Immutable Audit Log
CREATE TABLE public.audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  table_name text NOT NULL,
  record_id uuid,
  action text NOT NULL,
  actor_id uuid,
  shop_id uuid,
  old_data jsonb,
  new_data jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT audit_log_action_valid CHECK (action IN ('INSERT', 'UPDATE', 'DELETE'))
);

CREATE INDEX audit_log_created_at_idx ON public.audit_log (created_at DESC);
CREATE INDEX audit_log_table_record_idx ON public.audit_log (table_name, record_id);
CREATE INDEX audit_log_actor_idx ON public.audit_log (actor_id);
CREATE INDEX audit_log_shop_idx ON public.audit_log (shop_id);

-- ----------------------------------------------------------------------------
-- 4. Security & Integrity Triggers
-- ----------------------------------------------------------------------------

-- 4.1 Single-owner protection trigger
CREATE OR REPLACE FUNCTION public.enforce_single_owner_rules()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.role = 'owner' THEN
      -- Block any client-session attempt to insert an owner
      IF auth.uid() IS NOT NULL THEN
        RAISE EXCEPTION 'Owner account cannot be created through authenticated API';
      END IF;
      -- Block creating a second owner even from SQL/service_role
      IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'owner') THEN
        RAISE EXCEPTION 'An owner account already exists';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.role <> 'owner' AND NEW.role = 'owner' THEN
      RAISE EXCEPTION 'Cannot promote any account to owner';
    END IF;
    IF OLD.role = 'owner' AND NEW.role <> 'owner' THEN
      RAISE EXCEPTION 'Cannot change the owner role';
    END IF;
    IF OLD.role = 'owner' AND (NEW.is_active = false OR NEW.deleted_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Cannot deactivate or delete the owner account';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.role = 'owner' THEN
      RAISE EXCEPTION 'Cannot delete the owner account';
    END IF;
    RETURN OLD;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER profiles_enforce_single_owner
  BEFORE INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_single_owner_rules();

-- 4.2 Immutable audit_log trigger (nobody can edit or delete audit rows)
CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'audit_log rows are immutable and cannot be modified or deleted';
END;
$$;

CREATE TRIGGER audit_log_immutable
  BEFORE UPDATE OR DELETE ON public.audit_log
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_audit_log_mutation();

-- 4.3 Reusable Audit Log Writer Trigger Function
CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_old jsonb;
  v_new jsonb;
  v_record_id uuid;
  v_shop_id uuid;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    v_old := to_jsonb(OLD) - 'app_pin_hash';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new := to_jsonb(NEW) - 'app_pin_hash';
  END IF;

  v_record_id := COALESCE(
    NULLIF(v_new ->> 'id', '')::uuid,
    NULLIF(v_old ->> 'id', '')::uuid
  );

  IF TG_TABLE_NAME = 'shops' THEN
    v_shop_id := v_record_id;
  ELSE
    v_shop_id := COALESCE(
      NULLIF(v_new ->> 'shop_id', '')::uuid,
      NULLIF(v_old ->> 'shop_id', '')::uuid
    );
  END IF;

  INSERT INTO public.audit_log (
    table_name,
    record_id,
    action,
    actor_id,
    shop_id,
    old_data,
    new_data
  )
  VALUES (
    TG_TABLE_NAME,
    v_record_id,
    TG_OP,
    auth.uid(),
    v_shop_id,
    v_old,
    v_new
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

-- Attach updated_at and audit triggers to Stage 1 tables
CREATE TRIGGER profiles_set_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER shops_set_updated_at
  BEFORE UPDATE ON public.shops
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER shop_members_set_updated_at
  BEFORE UPDATE ON public.shop_members
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER app_settings_set_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER profiles_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER shops_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.shops
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER shop_members_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.shop_members
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER app_settings_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 5. RLS Helper Functions (SECURITY DEFINER to prevent policy recursion)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.role
  FROM public.profiles p
  WHERE p.id = auth.uid()
    AND p.is_active = true
    AND p.deleted_at IS NULL
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_role() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_role() = 'owner'::public.user_role;
$$;

CREATE OR REPLACE FUNCTION public.is_owner_aal2()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.is_owner()
    AND COALESCE(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

CREATE OR REPLACE FUNCTION public.has_shop_access(p_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN NOT public.is_active_user() THEN false
      WHEN public.is_owner() THEN public.is_owner_aal2()
      ELSE EXISTS (
        SELECT 1
        FROM public.shop_members sm
        JOIN public.shops s ON s.id = sm.shop_id
        WHERE sm.shop_id = p_shop_id
          AND sm.user_id = auth.uid()
          AND s.is_active = true
          AND s.deleted_at IS NULL
      )
    END;
$$;

-- ----------------------------------------------------------------------------
-- 6. App Lock PIN RPCs (never expose app_pin_hash to the browser)
--    Owner must have MFA (aal2) before using any RPC beyond profile read.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_app_pin(p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF public.is_owner() AND NOT public.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'PIN must be 4 to 6 digits';
  END IF;

  UPDATE public.profiles
  SET app_pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10))
  WHERE id = auth.uid();
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_app_pin(p_pin text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hash text;
BEGIN
  IF NOT public.is_active_user() THEN
    RETURN false;
  END IF;

  IF public.is_owner() AND NOT public.is_owner_aal2() THEN
    RETURN false;
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RETURN false;
  END IF;

  SELECT app_pin_hash
  INTO v_hash
  FROM public.profiles
  WHERE id = auth.uid();

  IF v_hash IS NULL THEN
    RETURN false;
  END IF;

  RETURN extensions.crypt(p_pin, v_hash) = v_hash;
END;
$$;

CREATE OR REPLACE FUNCTION public.has_app_pin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN public.is_owner() AND NOT public.is_owner_aal2() THEN false
      ELSE EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND is_active = true
          AND deleted_at IS NULL
          AND app_pin_hash IS NOT NULL
      )
    END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Soft Delete / Restore RPCs for Shops (owner aal2 only)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.soft_delete_shop(p_shop_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required';
  END IF;

  UPDATE public.shops
  SET deleted_at = now(),
      deleted_by = auth.uid(),
      is_active = false
  WHERE id = p_shop_id
    AND deleted_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_shop(p_shop_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required';
  END IF;

  UPDATE public.shops
  SET deleted_at = NULL,
      deleted_by = NULL,
      is_active = true
  WHERE id = p_shop_id
    AND deleted_at IS NOT NULL;
END;
$$;

-- Server-only helper (granted ONLY to service_role) to revoke all active sessions
-- for a deactivated or password-reset staff member.
CREATE OR REPLACE FUNCTION public.revoke_user_sessions(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_user_id
      AND role = 'owner'
  ) THEN
    RAISE EXCEPTION 'Cannot revoke owner sessions via staff helper';
  END IF;

  DELETE FROM auth.sessions WHERE user_id = p_user_id;
EXCEPTION
  WHEN insufficient_privilege THEN
    NULL;
END;
$$;

-- ----------------------------------------------------------------------------
-- 8. Row Level Security (Enabled on EVERY table, deny by default)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- Profiles policies:
-- - Active user can read their own profile (required on login before MFA step).
-- - Owner with aal2 can read all profiles and update non-owner profiles' metadata.
CREATE POLICY profiles_select_self_or_owner
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (id = (SELECT auth.uid()) AND is_active = true AND deleted_at IS NULL)
    OR public.is_owner_aal2()
  );

CREATE POLICY profiles_update_owner_only
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (public.is_owner_aal2())
  WITH CHECK (public.is_owner_aal2());

-- Shops policies:
-- - Active users see shops they are assigned to (not deleted).
-- - Owner with aal2 sees all shops (including soft-deleted for recycle bin) and can create/update.
CREATE POLICY shops_select_assigned_or_owner
  ON public.shops
  FOR SELECT
  TO authenticated
  USING (
    public.is_owner_aal2()
    OR (deleted_at IS NULL AND is_active = true AND public.has_shop_access(id))
  );

CREATE POLICY shops_insert_owner_only
  ON public.shops
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_owner_aal2());

CREATE POLICY shops_update_owner_only
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (public.is_owner_aal2())
  WITH CHECK (public.is_owner_aal2());

-- Shop members policies:
-- - Active non-owner staff sees own assignments; owner requires aal2.
CREATE POLICY shop_members_select_self_or_owner
  ON public.shop_members
  FOR SELECT
  TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_active_user() AND NOT public.is_owner())
    OR public.is_owner_aal2()
  );

CREATE POLICY shop_members_insert_owner_only
  ON public.shop_members
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_owner_aal2());

CREATE POLICY shop_members_delete_owner_only
  ON public.shop_members
  FOR DELETE
  TO authenticated
  USING (public.is_owner_aal2());

-- App settings policies:
-- - Owner (aal2) ONLY (managers & cashiers cannot read or edit settings).
CREATE POLICY app_settings_select_owner_only
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (public.is_owner_aal2());

CREATE POLICY app_settings_update_owner_only
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (public.is_owner_aal2())
  WITH CHECK (public.is_owner_aal2());

-- Audit log policies:
-- - Owner (aal2) SELECT ONLY. Writes happen exclusively via SECURITY DEFINER triggers.
CREATE POLICY audit_log_select_owner_only
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (public.is_owner_aal2());

-- ----------------------------------------------------------------------------
-- 9. Explicit Least-Privilege Grants (auto-grant is OFF on this project)
--    New Postgres functions get EXECUTE granted to PUBLIC by default; revoke
--    default EXECUTE privileges and explicitly REVOKE then GRANT per function.
-- ----------------------------------------------------------------------------

REVOKE ALL ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA public
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC, anon, authenticated;

-- Explicit per-function REVOKE before selective GRANT
REVOKE EXECUTE ON FUNCTION public.set_updated_at() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_single_owner_rules() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_audit_log_mutation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.write_audit_log() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.current_user_role() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_active_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_owner() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.is_owner_aal2() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_shop_access(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_app_pin(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.verify_app_pin(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_app_pin() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_shop(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restore_shop(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) FROM PUBLIC, anon, authenticated;

-- Profiles: explicitly omit app_pin_hash from client SELECT
GRANT SELECT (
  id, username, full_name, phone, role, is_active,
  deleted_at, deleted_by, created_at, updated_at, created_by
) ON public.profiles TO authenticated;
GRANT UPDATE (full_name, phone) ON public.profiles TO authenticated;

-- Shops
GRANT SELECT, INSERT, UPDATE ON public.shops TO authenticated;

-- Shop members
GRANT SELECT, INSERT, DELETE ON public.shop_members TO authenticated;

-- App settings
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;

-- Audit log (read-only for authenticated; RLS restricts to owner aal2)
GRANT SELECT ON public.audit_log TO authenticated;

-- Service role full access for Edge Functions (still subject to single-owner & audit immutability triggers)
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;

-- Safe RPC/helper functions for authenticated users
GRANT EXECUTE ON FUNCTION public.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_owner_aal2() TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_shop_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_app_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_app_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_app_pin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_shop(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_shop(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_user_sessions(uuid) TO service_role;

-- ----------------------------------------------------------------------------
-- 10. Seed Initial Two Shops & Default App Settings
-- ----------------------------------------------------------------------------

INSERT INTO public.shops (name, slug, shop_type, accent_color, invoice_prefix, default_vat_percent)
VALUES
  ('Bike Parts & Accessories', 'bike-parts', 'bike_parts', '#2563eb', 'BK-', 0.00),
  ('Clothing Shop', 'clothing', 'clothing', '#7c3aed', 'CL-', 0.00)
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.app_settings (singleton)
VALUES (true)
ON CONFLICT (singleton) DO NOTHING;
