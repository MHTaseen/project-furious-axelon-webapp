-- ============================================================================
-- Stage 6 Money & Profit Security Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0008_stage6_money.sql.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_cat_id uuid;
  v_cash_acc uuid;
  v_bank_acc uuid;
  v_closing_id uuid;
  v_prod_a uuid;
  v_var_a uuid;
  v_profit record;
  v_cnt integer;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  SELECT id INTO v_shop_a FROM public.shops WHERE slug = 'bike-parts' LIMIT 1;
  IF v_owner_id IS NULL OR v_shop_a IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql and migrations 0001-0008 first.';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_mgr_id, 'authenticated', 'authenticated', 'stage6_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_cashier_id, 'authenticated', 'authenticated', 'stage6_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());
  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_mgr_id, 'stage6_test_mgr', 'Stage6 Manager', 'manager', true, v_owner_id),
    (v_cashier_id, 'stage6_test_cashier', 'Stage6 Cashier', 'cashier', true, v_owner_id);
  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES (v_shop_a, v_mgr_id, v_owner_id), (v_shop_a, v_cashier_id, v_owner_id);

  -- Owner aal2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  SELECT id INTO v_cat_id FROM public.expense_categories WHERE shop_id = v_shop_a LIMIT 1;
  SELECT id INTO v_cash_acc FROM public.cash_accounts WHERE shop_id = v_shop_a AND account_type = 'cash';
  SELECT id INTO v_bank_acc FROM public.cash_accounts WHERE shop_id = v_shop_a AND account_type = 'bank';

  -- Sale of 1000 with COGS 600 -> Gross Profit 400
  UPDATE public.shops SET default_vat_percent = 0.00 WHERE id = v_shop_a;
  v_prod_a := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s6_chain',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 600, 'retail_price', 1000, 'opening_stock', 5))
  ));
  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;
  PERFORM public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 1000))
  ));

  -- Expense of 150 -> Net Profit 250; Owner withdrawal of 200 MUST NOT reduce net profit!
  PERFORM public.record_expense(v_shop_a, v_cat_id, 150, 'cash', NULL, 'Electricity');
  PERFORM public.record_owner_withdrawal(v_shop_a, 200, 'cash', NULL, 'Personal');
  PERFORM public.transfer_cash_between_accounts(v_shop_a, v_cash_acc, v_bank_acc, 100, 'Bank deposit');

  SELECT * INTO v_profit FROM public.get_profit_summary(v_shop_a, (now() AT TIME ZONE 'Asia/Dhaka')::date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  IF v_profit.gross_profit < 400 OR v_profit.owner_withdrawals < 200 THEN
    RAISE EXCEPTION 'FAILURE: Profit summary mismatch: %', v_profit;
  END IF;

  -- Close daily cash & verify second close fails until owner reopens
  v_closing_id := public.close_daily_cash(v_shop_a, '2026-01-15', 550, 'Closed');
  v_blocked := false;
  BEGIN
    PERFORM public.close_daily_cash(v_shop_a, '2026-01-15', 600, 'Duplicate close');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Closed day was overwritten without reopen!'; END IF;
  PERFORM public.reopen_daily_closing(v_closing_id, 'Recount');

  -- Manager sees 0 cash_accounts, 0 cash_transactions, 0 owner_withdrawals (Section 11.2!)
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SELECT
    (SELECT count(*) FROM public.cash_accounts) +
    (SELECT count(*) FROM public.cash_transactions) +
    (SELECT count(*) FROM public.owner_withdrawals)
  INTO v_cnt;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager read % cashbook/withdrawal rows (expected 0)!', v_cnt;
  END IF;

  -- Cashier sees 0 rows in ALL Stage 6 tables & cannot call get_profit_summary
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SELECT
    (SELECT count(*) FROM public.expenses) +
    (SELECT count(*) FROM public.daily_closings) +
    (SELECT count(*) FROM public.cash_accounts) +
    (SELECT count(*) FROM public.owner_withdrawals)
  INTO v_cnt;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier read Stage 6 rows!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM * FROM public.get_profit_summary(v_shop_a);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier called get_profit_summary!'; END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE6_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE6_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 6 MONEY & PROFIT SECURITY TESTS PASSED AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
