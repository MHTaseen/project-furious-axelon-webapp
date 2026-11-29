-- ============================================================================
-- Stage 2 Follow-up: Permanent Staff Deletion & History Preservation
-- Migration: 0004_staff_delete_and_fixes.sql
--
-- Changes:
-- 1. Removes ON DELETE CASCADE from `public.profiles(id) -> auth.users(id)` so
--    when a staff member WITH business history has their auth login permanently
--    deleted, their anonymized `profiles` row ("Name (deleted)") stays intact.
-- 2. Repoints all `created_by` and `deleted_by` foreign keys in `public` from
--    `auth.users(id)` to `public.profiles(id) ON DELETE SET NULL` so permanently
--    deleting a staff login from `auth.users` never fails with FK errors and
--    history joins cleanly to `profiles.full_name` ("Name (deleted)").
-- 3. Adds `service_role`-only RPC `public.prepare_staff_permanent_delete(...)`
--    called by the `delete-staff` Edge Function (after owner aal2 verification):
--    - Refuses to delete the owner account.
--    - If the staff member has NO business records: deletes `shop_members` and
--      hard-deletes `profiles` (Edge Function then deletes `auth.users`).
--    - If the staff member HAS business records: deletes `shop_members`, frees
--      their username (`deleted_<id_prefix>`), appends ` (deleted)` to
--      `full_name`, clears phone/PIN, sets `is_active = false` and `deleted_at`,
--      revokes active sessions (Edge Function then permanently deletes `auth.users`).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Drop `profiles.id -> auth.users(id)` ON DELETE CASCADE
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_conname text;
BEGIN
  SELECT c.conname
  INTO v_conname
  FROM pg_constraint c
  JOIN pg_class tbl ON tbl.oid = c.conrelid
  JOIN pg_namespace n ON n.oid = tbl.relnamespace
  WHERE n.nspname = 'public'
    AND tbl.relname = 'profiles'
    AND c.contype = 'f'
    AND c.confrelid = 'auth.users'::regclass
    AND array_length(c.conkey, 1) = 1
    AND EXISTS (
      SELECT 1
      FROM pg_attribute a
      WHERE a.attrelid = tbl.oid
        AND a.attnum = c.conkey[1]
        AND a.attname = 'id'
    )
  LIMIT 1;

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_conname);
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. Repoint `created_by` / `deleted_by` FKs from `auth.users` to `public.profiles`
-- ----------------------------------------------------------------------------

DO $$
DECLARE
  v_rec record;
BEGIN
  FOR v_rec IN
    SELECT
      tbl.relname AS table_name,
      c.conname AS constraint_name,
      a.attname AS column_name
    FROM pg_constraint c
    JOIN pg_class tbl ON tbl.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = tbl.relnamespace
    JOIN pg_attribute a ON a.attrelid = tbl.oid AND a.attnum = c.conkey[1]
    WHERE n.nspname = 'public'
      AND c.contype = 'f'
      AND c.confrelid = 'auth.users'::regclass
      AND array_length(c.conkey, 1) = 1
      AND a.attname IN ('created_by', 'deleted_by')
  LOOP
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', v_rec.table_name, v_rec.constraint_name);
    EXECUTE format(
      'ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES public.profiles(id) ON DELETE SET NULL',
      v_rec.table_name,
      v_rec.table_name || '_' || v_rec.column_name || '_profiles_fkey',
      v_rec.column_name
    );
  END LOOP;
END
$$;

-- ----------------------------------------------------------------------------
-- 3. Server-Only Permanent Staff Delete Helper (granted ONLY to `service_role`)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.prepare_staff_permanent_delete(
  p_user_id uuid,
  p_owner_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile record;
  v_has_records boolean := false;
  v_anonymized_username text;
  v_anonymized_name text;
BEGIN
  IF p_user_id IS NULL OR p_owner_id IS NULL THEN
    RAISE EXCEPTION 'user_id and owner_id are required';
  END IF;

  -- Verify caller context matches an active owner
  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_owner_id
      AND role = 'owner'
      AND is_active = true
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Valid active owner is required';
  END IF;

  SELECT id, username, full_name, role, deleted_at
  INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff profile not found';
  END IF;

  -- Never allow deleting the owner account
  IF v_profile.role = 'owner' THEN
    RAISE EXCEPTION 'Cannot delete the owner account';
  END IF;

  -- Check if this staff member has ANY business/history records
  v_has_records :=
    EXISTS (SELECT 1 FROM public.categories WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.brands WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.units WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.custom_field_definitions WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.products WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.product_variants WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.variant_costs WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.combo_items WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_batches WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.serial_numbers WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_movements WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.price_history WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.audit_log WHERE actor_id = p_user_id);

  -- Always remove shop memberships & revoke active auth sessions
  DELETE FROM public.shop_members WHERE user_id = p_user_id;

  BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  IF NOT v_has_records THEN
    -- No business history: fully remove the profile row
    DELETE FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object(
      'mode', 'hard_deleted',
      'user_id', p_user_id
    );
  END IF;

  -- Has business history: free the original username & mark profile deleted/anonymized
  v_anonymized_username := 'deleted_' || substr(replace(p_user_id::text, '-', ''), 1, 12);
  v_anonymized_name := CASE
    WHEN v_profile.full_name LIKE '% (deleted)' THEN v_profile.full_name
    ELSE v_profile.full_name || ' (deleted)'
  END;

  UPDATE public.profiles
  SET username = v_anonymized_username,
      full_name = v_anonymized_name,
      phone = NULL,
      is_active = false,
      app_pin_hash = NULL,
      pin_failed_attempts = 0,
      pin_locked_until = NULL,
      deleted_at = now(),
      deleted_by = p_owner_id
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'mode', 'anonymized_deleted',
    'user_id', p_user_id,
    'display_name', v_anonymized_name
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid)
  TO service_role;
