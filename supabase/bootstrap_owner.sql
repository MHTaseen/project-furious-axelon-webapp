-- ============================================================================
-- ONE-TIME OWNER BOOTSTRAP SCRIPT
-- File: supabase/bootstrap_owner.sql
--
-- HOW TO USE (follow docs/HUMAN_TASKS.md Stage 1 steps):
-- 1. First, create your owner user in Supabase Dashboard:
--    Authentication -> Users -> Add user -> Create new user
--    (tick "Auto Confirm User"!)
-- 2. Copy the User UID (UUID) of that newly created user.
-- 3. Replace the 3 placeholder values below:
--    - REPLACE_WITH_OWNER_USER_UUID  -> your copied User UID
--    - owner                         -> your chosen lowercase username (e.g. owner)
--    - Store Owner                   -> your full name
-- 4. Run this script ONCE in Supabase Dashboard -> SQL Editor.
--
-- SAFETY GUARANTEE:
-- Once an owner exists, this script REFUSES to run again.
-- Both this script and database triggers/indexes guarantee only ONE owner
-- can ever exist.
-- ============================================================================

DO $$
DECLARE
  v_owner_user_id uuid := 'REPLACE_WITH_OWNER_USER_UUID'::uuid;
  v_username text := 'owner';
  v_full_name text := 'Store Owner';
BEGIN
  -- 1. Refuse if an owner already exists
  IF EXISTS (SELECT 1 FROM public.profiles WHERE role = 'owner') THEN
    RAISE EXCEPTION 'ABORTED: An owner account already exists. This bootstrap script can only run once.';
  END IF;

  -- 2. Verify the user exists in auth.users and is confirmed
  IF NOT EXISTS (
    SELECT 1
    FROM auth.users
    WHERE id = v_owner_user_id
      AND email_confirmed_at IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'ABORTED: User % does not exist in auth.users or email is not confirmed.', v_owner_user_id;
  END IF;

  -- 3. Create the single owner profile
  INSERT INTO public.profiles (
    id,
    username,
    full_name,
    role,
    is_active,
    created_by
  )
  VALUES (
    v_owner_user_id,
    lower(trim(v_username)),
    trim(v_full_name),
    'owner',
    true,
    v_owner_user_id
  );

  RAISE NOTICE 'SUCCESS: Single owner profile created for user % (username: %).', v_owner_user_id, lower(trim(v_username));
END
$$;
