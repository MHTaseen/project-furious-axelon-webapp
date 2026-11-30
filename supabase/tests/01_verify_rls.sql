-- ============================================================================
-- Automated RLS, Grant & Function Security Audit Check (Section 11.1)
-- Run in Supabase SQL Editor after every migration.
-- Fails with an exception if ANY security invariant is violated.
-- ============================================================================

DO $$
DECLARE
  v_unprotected_tables text;
  v_no_policy_tables text;
  v_anon_table_grants text;
  v_mutable_search_path_funcs text;
  v_public_or_anon_funcs text;
  v_leaked_rls_helpers text;
  v_exposed_pin_cols text;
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

  -- 4. Every function in `public` and `private` must have an explicit search_path configured
  SELECT string_agg(n.nspname || '.' || p.proname, ', ')
  INTO v_mutable_search_path_funcs
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname IN ('public', 'private')
    AND (
      p.proconfig IS NULL
      OR NOT EXISTS (
        SELECT 1
        FROM unnest(p.proconfig) cfg
        WHERE cfg LIKE 'search_path=%'
      )
    );

  IF v_mutable_search_path_funcs IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Functions missing explicit search_path: %', v_mutable_search_path_funcs;
  END IF;

  -- 5. PUBLIC may execute ZERO functions; `anon` may execute ONLY `public.get_public_catalog`
  SELECT string_agg(DISTINCT n.nspname || '.' || p.proname, ', ')
  INTO v_public_or_anon_funcs
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  CROSS JOIN LATERAL aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) AS acl
  WHERE n.nspname IN ('public', 'private')
    AND acl.privilege_type = 'EXECUTE'
    AND (
      acl.grantee = 0
      OR (
        acl.grantee = 'anon'::regrole
        AND NOT (n.nspname = 'public' AND p.proname = 'get_public_catalog')
      )
    );

  IF v_public_or_anon_funcs IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Functions executable by PUBLIC or unexpectedly by anon: %', v_public_or_anon_funcs;
  END IF;

  -- 6. Internal RLS helper functions must live in `private`, never in `public`
  SELECT string_agg(p.proname, ', ')
  INTO v_leaked_rls_helpers
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.proname IN (
      'current_user_role',
      'is_active_user',
      'is_owner',
      'has_shop_access',
      'is_shop_manager_or_owner'
    );

  IF v_leaked_rls_helpers IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Internal RLS helpers found in public schema: %', v_leaked_rls_helpers;
  END IF;

  -- 7. PIN security columns must NEVER be readable by `authenticated` or `anon`
  SELECT string_agg(DISTINCT grantee || ':' || column_name, ', ')
  INTO v_exposed_pin_cols
  FROM information_schema.column_privileges
  WHERE table_schema = 'public'
    AND table_name = 'profiles'
    AND column_name IN ('app_pin_hash', 'pin_failed_attempts', 'pin_locked_until')
    AND grantee IN ('PUBLIC', 'anon', 'authenticated');

  IF v_exposed_pin_cols IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: PIN security columns exposed to client roles: %', v_exposed_pin_cols;
  END IF;

  -- 8. product_variants.stock_qty must NEVER have direct INSERT or UPDATE privilege
  IF EXISTS (
    SELECT 1
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'product_variants'
      AND column_name = 'stock_qty'
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: product_variants.stock_qty has direct INSERT or UPDATE privilege granted';
  END IF;

  -- 9. stock_batches must NEVER have direct INSERT or UPDATE privilege for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name = 'stock_batches'
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: stock_batches has direct write privilege granted to client roles';
  END IF;

  -- 10. suppliers.balance must NEVER have direct INSERT or UPDATE privilege for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND table_name = 'suppliers'
      AND column_name = 'balance'
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: suppliers.balance has direct INSERT or UPDATE privilege granted';
  END IF;

  -- 11. Financial/stock-control tables must be SELECT-only for client roles (writes via RPCs only)
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'purchases',
        'purchase_items',
        'purchase_returns',
        'supplier_payments',
        'damages',
        'stock_counts',
        'stock_count_items',
        'stock_transfers',
        'stock_transfer_items'
      )
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Stage 3 financial/stock ledger table has direct write privilege granted';
  END IF;

  -- 12. Stage 4 protected columns (customers.loyalty_points, gift_vouchers.remaining_amount) must NOT be directly writable
  IF EXISTS (
    SELECT 1
    FROM information_schema.column_privileges
    WHERE table_schema = 'public'
      AND (
        (table_name = 'customers' AND column_name = 'loyalty_points')
        OR (table_name = 'gift_vouchers' AND column_name IN ('initial_amount', 'remaining_amount'))
      )
      AND privilege_type IN ('INSERT', 'UPDATE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Protected loyalty or voucher balance column is directly writable by client roles';
  END IF;

  -- 13. Stage 4 financial/COGS tables must be SELECT-only for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'customer_shop_balances',
        'sales',
        'sale_items',
        'sale_item_costs',
        'sale_payments',
        'sale_returns',
        'sale_return_items',
        'exchanges',
        'quotation_items'
      )
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Stage 4 financial/COGS table has direct write privilege granted';
  END IF;

  -- 14. Stage 5 financial/EMI/loyalty tables must be SELECT-only for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'customer_payments',
        'loyalty_transactions',
        'installment_plans',
        'installments'
      )
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Stage 5 financial/EMI table has direct write privilege granted';
  END IF;

  -- 15. Stage 6 financial/cashbook tables must be SELECT-only for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'expenses',
        'cash_accounts',
        'cash_transactions',
        'owner_withdrawals',
        'daily_closings'
      )
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Stage 6 money/cashbook table has direct write privilege granted';
  END IF;

  -- 16. Stage 9 repair & warranty tables must be SELECT-only for client roles
  IF EXISTS (
    SELECT 1
    FROM information_schema.role_table_grants
    WHERE table_schema = 'public'
      AND table_name IN (
        'repair_jobs',
        'repair_job_parts',
        'warranty_claims'
      )
      AND privilege_type IN ('INSERT', 'UPDATE', 'DELETE')
      AND grantee IN ('PUBLIC', 'anon', 'authenticated')
  ) THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Stage 9 repair/warranty table has direct write privilege granted';
  END IF;

  RAISE NOTICE 'ALL RLS, POLICY, TABLE GRANT, PRIVATE SCHEMA, PIN COLUMN, FUNCTION EXECUTE, AND SEARCH_PATH CHECKS PASSED.';
END
$$;
