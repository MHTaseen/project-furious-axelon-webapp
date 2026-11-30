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
  v_sale_res jsonb;
  v_sale_item_id uuid;
  v_cust_id uuid;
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
  INSERT INTO public.customers (name, phone, credit_limit)
  VALUES ('__s6_cust', '+8801744444444', 5000)
  RETURNING id INTO v_cust_id;

  v_sale_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'customer_id', v_cust_id,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 800))
  ));
  SELECT id INTO v_sale_item_id FROM public.sale_items WHERE sale_id = (v_sale_res ->> 'sale_id')::uuid LIMIT 1;

  -- Expense of 150 -> Net Profit 250; Owner withdrawal of 200 MUST NOT reduce net profit!
  PERFORM public.record_expense(v_shop_a, v_cat_id, 150, 'cash', NULL, 'Electricity');
  PERFORM public.record_owner_withdrawal(v_shop_a, 200, 'cash', NULL, 'Personal');
  PERFORM public.transfer_cash_between_accounts(v_shop_a, v_cash_acc, v_bank_acc, 100, 'Bank deposit');

  SELECT * INTO v_profit FROM public.get_profit_summary(v_shop_a, (now() AT TIME ZONE 'Asia/Dhaka')::date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  IF v_profit.gross_profit < 400 OR v_profit.owner_withdrawals < 200 THEN
    RAISE EXCEPTION 'FAILURE: Profit summary mismatch: %', v_profit;
  END IF;

  -- Close daily cash & verify second close fails, AND closed day blocks ALL sales/payments/refunds/expenses until owner reopens
  v_closing_id := public.close_daily_cash(v_shop_a, '2026-01-15', 550, 'Closed');
  v_blocked := false;
  BEGIN
    PERFORM public.close_daily_cash(v_shop_a, '2026-01-15', 600, 'Duplicate close');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Closed day was overwritten without reopen!'; END IF;

  -- Even Owner aal2 CANNOT post a sale, expense, or withdrawal into closed date 2026-01-15
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'sale_date', '2026-01-15',
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 1000))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Sale posted into a closed daily cash closing day!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_expense(v_shop_a, v_cat_id, 50, 'cash', '2026-01-15', 'Blocked expense');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Expense posted into a closed daily cash closing day!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_owner_withdrawal(v_shop_a, 50, 'cash', '2026-01-15', 'Blocked withdrawal');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Withdrawal posted into a closed daily cash closing day!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 100, 'cash', '2026-01-15');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Customer payment posted into a closed daily cash closing day!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.return_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'sale_id', (v_sale_res ->> 'sale_id')::uuid,
      'return_date', '2026-01-15', 'refund_method', 'cash', 'restock_condition', 'restock', 'reason', 'Closed day return',
      'items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale_item_id, 'quantity', 1))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Sale return/refund posted into a closed daily cash closing day!'; END IF;

  -- Owner reopens 2026-01-15 -> posting into 2026-01-15 now SUCCEEDS!
  PERFORM public.reopen_daily_closing(v_closing_id, 'Recount');
  PERFORM public.record_expense(v_shop_a, v_cat_id, 50, 'cash', '2026-01-15', 'Allowed after reopen');

  -- Owner CANNOT set future dates on expenses or daily closings
  v_blocked := false;
  BEGIN
    PERFORM public.record_expense(v_shop_a, v_cat_id, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1), 'Future expense');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Owner set a future expense date!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.close_daily_cash(v_shop_a, ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1), 100, 'Future close');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Owner closed a future date!'; END IF;

  -- Manager sees 0 cash_accounts, 0 cash_transactions, 0 owner_withdrawals (Section 11.2!)
  -- AND Manager CANNOT backdate or future-date expenses or daily cash closings!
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

  v_blocked := false;
  BEGIN
    PERFORM public.record_expense(v_shop_a, v_cat_id, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1), 'Manager backdate');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to backdate an expense!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.close_daily_cash(v_shop_a, ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1), 100, 'Manager backdate close');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to close a past date!'; END IF;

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
