-- ============================================================================
-- Automated RLS & Security Audit Check (Section 11.1)
-- Run in Supabase SQL Editor after every migration.
-- Fails with an exception if ANY security invariant is violated.
-- ============================================================================

DO $$
DECLARE
  v_unprotected_tables text;
  v_no_policy_tables text;
  v_anon_table_grants text;
  v_mutable_search_path_funcs text;
BEGIN
  -- 1. Every table in `public` MUST have RLS enabled
  SELECT string_agg(c.relname, ', ')
  INTO v_unprotected_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relrowsecurity = false;

  IF v_unprotected_tables IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Tables in public without RLS enabled: %', v_unprotected_tables;
  END IF;

  -- 2. Every table in `public` MUST have at least one RLS policy
  SELECT string_agg(c.relname, ', ')
  INTO v_no_policy_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND NOT EXISTS (
      SELECT 1
      FROM pg_policies p
      WHERE p.schemaname = 'public'
        AND p.tablename = c.relname
    );

  IF v_no_policy_tables IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Tables in public with zero RLS policies: %', v_no_policy_tables;
  END IF;

  -- 3. In Stage 1 (before Stage 9 public catalog), `anon` must have ZERO table privileges
  SELECT string_agg(DISTINCT table_name, ', ')
  INTO v_anon_table_grants
  FROM information_schema.role_table_grants
  WHERE grantee = 'anon'
    AND table_schema = 'public';

  IF v_anon_table_grants IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: anon role has unexpected grants on tables: %', v_anon_table_grants;
  END IF;

  -- 4. Every function in `public` must have an explicit search_path configured
  SELECT string_agg(p.proname, ', ')
  INTO v_mutable_search_path_funcs
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND (
      p.proconfig IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(p.proconfig) cfg
        WHERE cfg LIKE 'search_path=%'
      )
    );

  IF v_mutable_search_path_funcs IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Functions in public missing explicit search_path: %', v_mutable_search_path_funcs;
  END IF;

  RAISE NOTICE 'ALL RLS, POLICY, GRANT, AND SEARCH_PATH CHECKS PASSED.';
END
$$;
