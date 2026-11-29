-- ============================================================================
-- Owner AAL1 vs AAL2 Security Proof (Section 11.2)
-- Run in Supabase SQL Editor AFTER running 0002_security_hardening.sql and bootstrap_owner.sql.
-- Simulates an authenticated owner JWT at aal1 (password only, before MFA) and
-- proves the owner can ONLY read their own profile and CANNOT read shops or any
-- business/settings/audit data, while aal2 succeeds.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_any_shop_id uuid;
  v_profile_count integer;
  v_shop_count integer;
  v_members_count integer;
  v_settings_count integer;
  v_audit_count integer;
  v_has_access boolean;
  v_is_aal2 boolean;
  v_aal2_shop_count integer;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Run supabase/bootstrap_owner.sql first so an owner profile exists.';
  END IF;

  SELECT id INTO v_any_shop_id FROM public.shops WHERE deleted_at IS NULL LIMIT 1;
  IF v_any_shop_id IS NULL THEN
    RAISE EXCEPTION 'Expected at least one seeded shop in public.shops.';
  END IF;

  -- Simulate an authenticated owner JWT at aal1 (password only, NO MFA)
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 1. Allowed: owner at aal1 can read ONLY their own profile
  SELECT count(*) INTO v_profile_count FROM public.profiles;
  IF v_profile_count <> 1 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner saw % profiles (expected 1)', v_profile_count;
  END IF;

  -- 2. Blocked: owner at aal1 CANNOT read shops
  SELECT count(*) INTO v_shop_count FROM public.shops;
  IF v_shop_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read % shops (expected 0)', v_shop_count;
  END IF;

  -- 3. Blocked: private.has_shop_access and public.is_owner_aal2 must return false at aal1
  SELECT private.has_shop_access(v_any_shop_id) INTO v_has_access;
  IF v_has_access IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'SECURITY FAILURE: private.has_shop_access returned % for aal1 owner', v_has_access;
  END IF;

  SELECT public.is_owner_aal2() INTO v_is_aal2;
  IF v_is_aal2 IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'SECURITY FAILURE: public.is_owner_aal2 returned % for aal1 owner', v_is_aal2;
  END IF;

  -- 4. Blocked: owner at aal1 CANNOT read shop_members, app_settings, or audit_log
  SELECT count(*) INTO v_members_count FROM public.shop_members;
  SELECT count(*) INTO v_settings_count FROM public.app_settings;
  SELECT count(*) INTO v_audit_count FROM public.audit_log;
  IF v_members_count <> 0 OR v_settings_count <> 0 OR v_audit_count <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read restricted tables (members=%, settings=%, audit=%)',
      v_members_count, v_settings_count, v_audit_count;
  END IF;

  -- 5. Positive control: same owner at aal2 CAN read shops and passes is_owner_aal2()
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );

  SELECT public.is_owner_aal2() INTO v_is_aal2;
  IF v_is_aal2 IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'UNEXPECTED: public.is_owner_aal2 returned % for aal2 owner', v_is_aal2;
  END IF;

  SELECT count(*) INTO v_aal2_shop_count FROM public.shops;
  IF v_aal2_shop_count < 2 THEN
    RAISE EXCEPTION 'UNEXPECTED: aal2 owner saw % shops (expected >= 2)', v_aal2_shop_count;
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE NOTICE 'PASS: Owner at aal1 is strictly isolated to own profile; aal2 owner sees % shops.', v_aal2_shop_count;
END
$$;
