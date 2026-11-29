-- ============================================================================
-- Stage 1 Security Hardening
-- Migration: 0002_security_hardening.sql
--
-- Changes:
-- 1. Creates the non-exposed `private` schema and moves all internal RLS
--    helper functions (current_user_role, is_active_user, is_owner,
--    has_shop_access, plus private.is_owner_aal2) out of `public`.
--    Rule for all future stages: RLS helpers live in `private`; only
--    intentional client/Edge-Function RPCs live in `public`.
-- 2. Adds PIN brute-force lockout protection on `public.profiles`
--    (`pin_failed_attempts`, `pin_locked_until` — unreadable by clients):
--    after 5 wrong PINs, PIN unlock is locked for 15 minutes and returns
--    false so the app requires the full password; resets on success.
-- 3. Redacts PIN lockout metadata from `audit_log`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Create `private` schema (not exposed to PostgREST Data API)
-- ----------------------------------------------------------------------------

CREATE SCHEMA IF NOT EXISTS private;

REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

ALTER DEFAULT PRIVILEGES IN SCHEMA private
  REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Move RLS helper functions into `private`
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.current_user_role()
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

CREATE OR REPLACE FUNCTION private.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.current_user_role() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION private.is_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.current_user_role() = 'owner'::public.user_role;
$$;

CREATE OR REPLACE FUNCTION private.is_owner_aal2()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_owner()
    AND COALESCE(auth.jwt() ->> 'aal', '') = 'aal2';
$$;

CREATE OR REPLACE FUNCTION private.has_shop_access(p_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN NOT private.is_active_user() THEN false
      WHEN private.is_owner() THEN private.is_owner_aal2()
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

REVOKE EXECUTE ON FUNCTION private.current_user_role() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.is_active_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.is_owner() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.is_owner_aal2() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION private.has_shop_access(uuid) FROM PUBLIC, anon, authenticated;

-- Needed by RLS policies evaluated under `authenticated`; never granted to `anon` or `PUBLIC`
GRANT EXECUTE ON FUNCTION private.current_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_user() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_owner() TO authenticated;
GRANT EXECUTE ON FUNCTION private.is_owner_aal2() TO authenticated;
GRANT EXECUTE ON FUNCTION private.has_shop_access(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 3. PIN Brute-Force Tracking Columns on `public.profiles` (client-unreadable)
-- ----------------------------------------------------------------------------

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS pin_failed_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS pin_locked_until timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'profiles_pin_failed_attempts_non_negative'
  ) THEN
    ALTER TABLE public.profiles
      ADD CONSTRAINT profiles_pin_failed_attempts_non_negative
      CHECK (pin_failed_attempts >= 0);
  END IF;
END
$$;

-- Explicitly ensure clients cannot select or update PIN security columns
REVOKE SELECT (app_pin_hash, pin_failed_attempts, pin_locked_until)
  ON public.profiles FROM PUBLIC, anon, authenticated;
REVOKE UPDATE (app_pin_hash, pin_failed_attempts, pin_locked_until)
  ON public.profiles FROM PUBLIC, anon, authenticated;

-- Redact PIN security metadata from audit_log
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
    v_old := to_jsonb(OLD) - 'app_pin_hash' - 'pin_failed_attempts' - 'pin_locked_until';
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    v_new := to_jsonb(NEW) - 'app_pin_hash' - 'pin_failed_attempts' - 'pin_locked_until';
  END IF;

  -- Skip noisy audit entries when only internal PIN lockout counters changed
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'profiles' AND (v_old - 'updated_at') = (v_new - 'updated_at') THEN
    RETURN NEW;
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

REVOKE EXECUTE ON FUNCTION public.write_audit_log() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Update Intentional Public RPCs to Call `private.*` Helpers & Enforce PIN Lockout
-- ----------------------------------------------------------------------------

-- Kept in `public` because Edge Functions call `userClient.rpc('is_owner_aal2')`
CREATE OR REPLACE FUNCTION public.is_owner_aal2()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT private.is_owner_aal2();
$$;

CREATE OR REPLACE FUNCTION public.set_app_pin(p_pin text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF private.is_owner() AND NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required';
  END IF;

  IF p_pin IS NULL OR p_pin !~ '^[0-9]{4,6}$' THEN
    RAISE EXCEPTION 'PIN must be 4 to 6 digits';
  END IF;

  UPDATE public.profiles
  SET app_pin_hash = extensions.crypt(p_pin, extensions.gen_salt('bf', 10)),
      pin_failed_attempts = 0,
      pin_locked_until = NULL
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
  v_failed integer;
  v_locked_until timestamptz;
  v_next_failed integer;
BEGIN
  IF NOT private.is_active_user() THEN
    RETURN false;
  END IF;

  IF private.is_owner() AND NOT private.is_owner_aal2() THEN
    RETURN false;
  END IF;

  SELECT app_pin_hash, pin_failed_attempts, pin_locked_until
  INTO v_hash, v_failed, v_locked_until
  FROM public.profiles
  WHERE id = auth.uid()
  FOR UPDATE;

  IF v_hash IS NULL THEN
    RETURN false;
  END IF;

  -- Reject immediately while PIN is in 15-minute brute-force lockout
  IF v_locked_until IS NOT NULL AND v_locked_until > now() THEN
    RETURN false;
  END IF;

  -- Check PIN validity
  IF p_pin IS NOT NULL
     AND p_pin ~ '^[0-9]{4,6}$'
     AND extensions.crypt(p_pin, v_hash) = v_hash THEN
    UPDATE public.profiles
    SET pin_failed_attempts = 0,
        pin_locked_until = NULL
    WHERE id = auth.uid();
    RETURN true;
  END IF;

  -- Wrong PIN: increment failed attempts; lock for 15 minutes after 5 failures
  -- If an earlier lockout already expired, restart counting from 1
  IF v_locked_until IS NOT NULL AND v_locked_until <= now() THEN
    v_next_failed := 1;
  ELSE
    v_next_failed := COALESCE(v_failed, 0) + 1;
  END IF;

  IF v_next_failed >= 5 THEN
    UPDATE public.profiles
    SET pin_failed_attempts = v_next_failed,
        pin_locked_until = now() + interval '15 minutes'
    WHERE id = auth.uid();
  ELSE
    UPDATE public.profiles
    SET pin_failed_attempts = v_next_failed,
        pin_locked_until = NULL
    WHERE id = auth.uid();
  END IF;

  RETURN false;
END;
$$;

-- Returns true only when caller has an active, UNLOCKED PIN (never exposes status of other users)
CREATE OR REPLACE FUNCTION public.has_app_pin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    CASE
      WHEN private.is_owner() AND NOT private.is_owner_aal2() THEN false
      ELSE EXISTS (
        SELECT 1
        FROM public.profiles
        WHERE id = auth.uid()
          AND is_active = true
          AND deleted_at IS NULL
          AND app_pin_hash IS NOT NULL
          AND (pin_locked_until IS NULL OR pin_locked_until <= now())
      )
    END;
$$;

CREATE OR REPLACE FUNCTION public.soft_delete_shop(p_shop_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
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
  IF NOT private.is_owner_aal2() THEN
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

-- Re-verify explicit REVOKE + GRANT on the 6 intentional public RPCs
REVOKE EXECUTE ON FUNCTION public.is_owner_aal2() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.set_app_pin(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.verify_app_pin(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.has_app_pin() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_shop(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restore_shop(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.is_owner_aal2() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_app_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_app_pin(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.has_app_pin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_shop(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_shop(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Update Every RLS Policy to Reference `private.*` Helpers
-- ----------------------------------------------------------------------------

-- Profiles
DROP POLICY IF EXISTS profiles_select_self_or_owner ON public.profiles;
CREATE POLICY profiles_select_self_or_owner
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING (
    (id = (SELECT auth.uid()) AND is_active = true AND deleted_at IS NULL)
    OR private.is_owner_aal2()
  );

DROP POLICY IF EXISTS profiles_update_owner_only ON public.profiles;
CREATE POLICY profiles_update_owner_only
  ON public.profiles
  FOR UPDATE
  TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- Shops
DROP POLICY IF EXISTS shops_select_assigned_or_owner ON public.shops;
CREATE POLICY shops_select_assigned_or_owner
  ON public.shops
  FOR SELECT
  TO authenticated
  USING (
    private.is_owner_aal2()
    OR (deleted_at IS NULL AND is_active = true AND private.has_shop_access(id))
  );

DROP POLICY IF EXISTS shops_insert_owner_only ON public.shops;
CREATE POLICY shops_insert_owner_only
  ON public.shops
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_owner_aal2());

DROP POLICY IF EXISTS shops_update_owner_only ON public.shops;
CREATE POLICY shops_update_owner_only
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- Shop members
DROP POLICY IF EXISTS shop_members_select_self_or_owner ON public.shop_members;
CREATE POLICY shop_members_select_self_or_owner
  ON public.shop_members
  FOR SELECT
  TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND private.is_active_user() AND NOT private.is_owner())
    OR private.is_owner_aal2()
  );

DROP POLICY IF EXISTS shop_members_insert_owner_only ON public.shop_members;
CREATE POLICY shop_members_insert_owner_only
  ON public.shop_members
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_owner_aal2());

DROP POLICY IF EXISTS shop_members_delete_owner_only ON public.shop_members;
CREATE POLICY shop_members_delete_owner_only
  ON public.shop_members
  FOR DELETE
  TO authenticated
  USING (private.is_owner_aal2());

-- App settings
DROP POLICY IF EXISTS app_settings_select_owner_only ON public.app_settings;
CREATE POLICY app_settings_select_owner_only
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (private.is_owner_aal2());

DROP POLICY IF EXISTS app_settings_update_owner_only ON public.app_settings;
CREATE POLICY app_settings_update_owner_only
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- Audit log
DROP POLICY IF EXISTS audit_log_select_owner_only ON public.audit_log;
CREATE POLICY audit_log_select_owner_only
  ON public.audit_log
  FOR SELECT
  TO authenticated
  USING (private.is_owner_aal2());

-- ----------------------------------------------------------------------------
-- 6. Drop the Old `public` RLS Helper Functions
-- ----------------------------------------------------------------------------

DROP FUNCTION IF EXISTS public.has_shop_access(uuid);
DROP FUNCTION IF EXISTS public.is_owner();
DROP FUNCTION IF EXISTS public.is_active_user();
DROP FUNCTION IF EXISTS public.current_user_role();
