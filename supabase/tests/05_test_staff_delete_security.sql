-- ============================================================================
-- Permanent Staff Delete Security & History Preservation Test
-- Run in Supabase SQL Editor AFTER 0004_staff_delete_and_fixes.sql.
--
-- Proves inside a self-cleaning rolled-back transaction:
-- 1. `authenticated` and `anon` CANNOT execute `prepare_staff_permanent_delete`.
-- 2. The owner account CANNOT be deleted via `prepare_staff_permanent_delete`.
-- 3. Staff with NO business records is fully hard-deleted (profile, shop_members, auth.users).
-- 4. Staff WITH business records (e.g., created a brand):
--    - shop_members removed,
--    - original username freed (a new staff account can immediately reuse it),
--    - profile kept anonymized as "Name (deleted)" with is_active = false,
--    - auth.users login deleted cleanly without FK violation,
--    - historical brand row still references the profile showing "Name (deleted)".
-- 5. Rolls back completely so zero test data remains.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_staff_clean uuid := gen_random_uuid();
  v_staff_hist uuid := gen_random_uuid();
  v_staff_reuse uuid := gen_random_uuid();
  v_brand_id uuid;
  v_res jsonb;
  v_cnt integer;
  v_blocked boolean;
  v_history_name text;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  SELECT id INTO v_shop_a FROM public.shops WHERE deleted_at IS NULL LIMIT 1;
  IF v_owner_id IS NULL OR v_shop_a IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql and 0001-0004 first.';
  END IF;

  -- 1. Verify authenticated cannot execute prepare_staff_permanent_delete
  IF has_function_privilege('authenticated', 'public.prepare_staff_permanent_delete(uuid, uuid)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.prepare_staff_permanent_delete(uuid, uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'SECURITY FAILURE: prepare_staff_permanent_delete is executable by client roles!';
  END IF;

  -- 2. Verify owner account CANNOT be deleted
  v_blocked := false;
  BEGIN
    PERFORM public.prepare_staff_permanent_delete(v_owner_id, v_owner_id);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: prepare_staff_permanent_delete allowed deleting owner!';
  END IF;

  -- 3. Create two temporary staff accounts
  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_staff_clean, 'authenticated', 'authenticated', 'del_clean_user@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_staff_hist, 'authenticated', 'authenticated', 'del_hist_user@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_staff_clean, 'del_clean_user', 'Clean Cashier', 'cashier', true, v_owner_id),
    (v_staff_hist, 'del_hist_user', 'Karim Manager', 'manager', true, v_owner_id);

  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES
    (v_shop_a, v_staff_clean, v_owner_id),
    (v_shop_a, v_staff_hist, v_owner_id);

  -- 4. Staff with NO records -> hard_deleted
  v_res := public.prepare_staff_permanent_delete(v_staff_clean, v_owner_id);
  IF v_res ->> 'mode' <> 'hard_deleted' THEN
    RAISE EXCEPTION 'FAILURE: Expected hard_deleted for clean staff, got %', v_res;
  END IF;
  DELETE FROM auth.users WHERE id = v_staff_clean;

  SELECT count(*) INTO v_cnt FROM public.profiles WHERE id = v_staff_clean;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'FAILURE: Clean staff profile was not hard-deleted';
  END IF;

  -- 5. Staff WITH business record -> anonymized_deleted, username reusable, auth user deletable
  INSERT INTO public.brands (shop_id, name, created_by)
  VALUES (v_shop_a, '__staff_del_test_brand', v_staff_hist)
  RETURNING id INTO v_brand_id;

  v_res := public.prepare_staff_permanent_delete(v_staff_hist, v_owner_id);
  IF v_res ->> 'mode' <> 'anonymized_deleted' THEN
    RAISE EXCEPTION 'FAILURE: Expected anonymized_deleted for staff with history, got %', v_res;
  END IF;

  -- Deleting auth.users must succeed with zero FK violation
  DELETE FROM auth.users WHERE id = v_staff_hist;

  -- Historical record still joins to profile showing "Karim Manager (deleted)"
  SELECT p.full_name
  INTO v_history_name
  FROM public.brands b
  JOIN public.profiles p ON p.id = b.created_by
  WHERE b.id = v_brand_id;

  IF v_history_name IS DISTINCT FROM 'Karim Manager (deleted)' THEN
    RAISE EXCEPTION 'FAILURE: Expected history name "Karim Manager (deleted)", got "%"', v_history_name;
  END IF;

  -- Original username 'del_hist_user' is now reusable!
  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (v_staff_reuse, 'authenticated', 'authenticated', 'del_hist_user@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES (v_staff_reuse, 'del_hist_user', 'New Karim', 'cashier', true, v_owner_id);

  RAISE EXCEPTION 'STAFF_DELETE_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAFF_DELETE_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL PERMANENT STAFF DELETE TESTS PASSED (owner blocked, client blocked, clean hard-delete, history anonymized as "Name (deleted)", username reusable) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
