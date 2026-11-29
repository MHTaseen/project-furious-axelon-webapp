-- ============================================================================
-- PIN Brute-Force Lockout Proof (Section 5.1 + Security Hardening)
-- Run in Supabase SQL Editor AFTER 0002_security_hardening.sql and bootstrap_owner.sql.
--
-- Proves:
-- 1. Valid PIN succeeds and resets failed attempts.
-- 2. After 5 wrong PIN attempts, PIN is locked for 15 minutes (has_app_pin() = false).
-- 3. On the 6th attempt, EVEN THE CORRECT PIN returns false while locked!
-- 4. Restores the owner's previous PIN state cleanly after testing.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_prev_hash text;
  v_prev_attempts integer;
  v_prev_locked_until timestamptz;
  v_ok boolean;
  v_has_pin boolean;
  v_attempts_after integer;
  v_locked_until_after timestamptz;
  i integer;
BEGIN
  SELECT id, app_pin_hash, pin_failed_attempts, pin_locked_until
  INTO v_owner_id, v_prev_hash, v_prev_attempts, v_prev_locked_until
  FROM public.profiles
  WHERE role = 'owner'
  LIMIT 1;

  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Run supabase/bootstrap_owner.sql first so an owner profile exists.';
  END IF;

  -- Simulate authenticated owner session at aal2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );

  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 1. Set known test PIN and confirm valid PIN unlocks
  PERFORM public.set_app_pin('4829');
  SELECT public.has_app_pin() INTO v_has_pin;
  IF v_has_pin IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'TEST FAILURE: has_app_pin() should be true immediately after set_app_pin';
  END IF;

  SELECT public.verify_app_pin('4829') INTO v_ok;
  IF v_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'TEST FAILURE: verify_app_pin with correct PIN returned false';
  END IF;

  -- 2. Try 2 wrong PINs, then 1 right PIN -> should succeed and reset counter
  PERFORM public.verify_app_pin('1111');
  PERFORM public.verify_app_pin('2222');
  SELECT public.verify_app_pin('4829') INTO v_ok;
  IF v_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'TEST FAILURE: correct PIN after 2 failures should still succeed';
  END IF;

  -- 3. Submit 5 consecutive wrong PINs -> triggers 15-minute lockout
  FOR i IN 1..5 LOOP
    SELECT public.verify_app_pin('0000') INTO v_ok;
    IF v_ok IS DISTINCT FROM false THEN
      RAISE EXCEPTION 'SECURITY FAILURE: wrong PIN attempt % returned true', i;
    END IF;
  END LOOP;

  -- 4. Confirm has_app_pin() is now false (forces full password unlock in UI)
  SELECT public.has_app_pin() INTO v_has_pin;
  IF v_has_pin IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'SECURITY FAILURE: has_app_pin() returned true after 5 failed PIN attempts';
  END IF;

  -- 5. Attempt #6 with the CORRECT PIN MUST STILL FAIL while locked!
  SELECT public.verify_app_pin('4829') INTO v_ok;
  IF v_ok IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'SECURITY FAILURE: 6th attempt with correct PIN succeeded during 15-minute lockout';
  END IF;

  -- 6. Attempt #6 with a wrong PIN also returns false
  SELECT public.verify_app_pin('9999') INTO v_ok;
  IF v_ok IS DISTINCT FROM false THEN
    RAISE EXCEPTION 'SECURITY FAILURE: wrong PIN during lockout returned true';
  END IF;

  -- Reset role back to owner/postgres to verify DB state and restore original PIN
  EXECUTE 'RESET ROLE';

  SELECT pin_failed_attempts, pin_locked_until
  INTO v_attempts_after, v_locked_until_after
  FROM public.profiles
  WHERE id = v_owner_id;

  IF v_attempts_after < 5 OR v_locked_until_after IS NULL OR v_locked_until_after <= now() THEN
    RAISE EXCEPTION 'SECURITY FAILURE: expected pin_failed_attempts >= 5 and future pin_locked_until (got %, %)',
      v_attempts_after, v_locked_until_after;
  END IF;

  -- Restore owner's original PIN state cleanly
  UPDATE public.profiles
  SET app_pin_hash = v_prev_hash,
      pin_failed_attempts = v_prev_attempts,
      pin_locked_until = v_prev_locked_until
  WHERE id = v_owner_id;

  RAISE NOTICE 'PASS: 5 wrong PINs locked PIN unlock for 15 minutes; 6th attempt (even with correct PIN) was rejected and original PIN state restored.';
END
$$;
