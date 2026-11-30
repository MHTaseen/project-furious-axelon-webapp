-- ============================================================================
-- Round 3 Security & Business Rule Verification Test
-- Run in Supabase SQL Editor AFTER 0013_round3_fixes.sql.
-- Self-cleaning: creates an isolated temporary shop inside a transaction and
-- rolls everything back cleanly so zero test data remains.
--
-- Validates EVERY new & changed SQL function in 0013:
--   1. set_account_opening_balance (owner aal2 only, one-time per account)
--   2. No-negative-account enforcement on expense, withdrawal, transfer,
--      supplier payment, purchase payment, and sale refund
--   3. Manager/Cashier CANNOT override negative account balance
--   4. Owner (aal2) override works AND writes an explicit entry to audit_log
--   5. collect_customer_payment FIFO allocates to oldest unpaid invoices first
--      (updating paid_amount & due_amount across multiple invoices)
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_shop_id uuid;
  v_cash_acc uuid;
  v_bank_acc uuid;
  v_cat_id uuid;
  v_sup_id uuid;
  v_cust_id uuid;
  v_prod_id uuid;
  v_var_id uuid;
  v_sale1_res jsonb;
  v_sale2_res jsonb;
  v_sale1_id uuid;
  v_sale2_id uuid;
  v_sale1_due numeric;
  v_sale2_due numeric;
  v_sale1_item_id uuid;
  v_bal numeric;
  v_cnt integer;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Owner profile not found; run bootstrap_owner.sql first.';
  END IF;

  -- Create temporary isolated shop & manager for deterministic zero-balance testing
  INSERT INTO public.shops (name, slug, shop_type, invoice_prefix, default_vat_percent)
  VALUES ('__r3_test_shop', 'r3-test-shop', 'general', 'R3-', 0.00)
  RETURNING id INTO v_shop_id;

  INSERT INTO public.cash_accounts (shop_id, account_type, name)
  VALUES (v_shop_id, 'cash', 'Cash in Hand')
  RETURNING id INTO v_cash_acc;

  INSERT INTO public.cash_accounts (shop_id, account_type, name)
  VALUES (v_shop_id, 'bank', 'Bank Account')
  RETURNING id INTO v_bank_acc;

  INSERT INTO public.expense_categories (shop_id, name)
  VALUES (v_shop_id, '__r3_cat')
  RETURNING id INTO v_cat_id;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (v_mgr_id, 'authenticated', 'authenticated', 'r3_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());
  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES (v_mgr_id, 'r3_test_mgr', 'Round3 Manager', 'manager', true, v_owner_id);
  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES (v_shop_id, v_mgr_id, v_owner_id);

  -- Switch to Owner AAL2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- 1. Set one-time opening balance of 1000 on Cash in Hand -> succeeds; second call MUST FAIL
  PERFORM public.set_account_opening_balance(v_shop_id, v_cash_acc, 1000, 'Initial float');
  SELECT balance INTO v_bal FROM public.cash_accounts WHERE id = v_cash_acc;
  IF v_bal <> 1000 THEN
    RAISE EXCEPTION 'FAILURE: Expected Cash balance=1000 after opening balance, got %', v_bal;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.set_account_opening_balance(v_shop_id, v_cash_acc, 500, 'Second opening');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Opening balance was set twice on the same account!';
  END IF;

  -- 2. No-negative-account checks (Cash has 1000; spending 1200 MUST FAIL with clear message)
  v_blocked := false;
  BEGIN
    PERFORM public.record_expense(v_shop_id, v_cat_id, 1200, 'cash', NULL, 'Too big expense');
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%Not enough money in Cash in Hand%' THEN
      v_blocked := true;
    ELSE
      RAISE;
    END IF;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Expense took Cash account negative without override!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_owner_withdrawal(v_shop_id, 1200, 'cash', NULL, 'Too big withdrawal');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Owner withdrawal took Cash negative without override!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.transfer_cash_between_accounts(v_shop_id, v_cash_acc, v_bank_acc, 1200, 'Too big transfer');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Transfer took Cash negative without override!';
  END IF;

  -- 3. Owner AAL2 override works AND writes explicit override audit_log entry
  PERFORM public.record_expense(v_shop_id, v_cat_id, 1100, 'cash', NULL, 'Urgent expense override', true);
  SELECT balance INTO v_bal FROM public.cash_accounts WHERE id = v_cash_acc;
  IF v_bal <> -100 THEN
    RAISE EXCEPTION 'FAILURE: Expected Cash balance=-100 after owner override, got %', v_bal;
  END IF;
  SELECT count(*) INTO v_cnt
  FROM public.audit_log
  WHERE table_name = 'cash_accounts'
    AND record_id = v_cash_acc
    AND (new_data ->> 'override_negative_balance') = 'true';
  IF v_cnt < 1 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Negative balance owner override was not logged in audit_log!';
  END IF;

  -- Top up Bank Account with 2000 opening balance & transfer 500 to Cash (Cash becomes +400)
  PERFORM public.set_account_opening_balance(v_shop_id, v_bank_acc, 2000, 'Bank opening');
  PERFORM public.transfer_cash_between_accounts(v_shop_id, v_bank_acc, v_cash_acc, 500, 'Refill cash');

  -- 4. Test supplier payment & receive_purchase negative-balance protection
  INSERT INTO public.suppliers (shop_id, name, phone)
  VALUES (v_shop_id, '__r3_sup', '+8801755555555')
  RETURNING id INTO v_sup_id;

  v_prod_id := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_id, 'name', '__r3_item',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 300, 'retail_price', 500, 'opening_stock', 10))
  ));
  SELECT id INTO v_var_id FROM public.product_variants WHERE product_id = v_prod_id LIMIT 1;

  -- receive_purchase paying 600 from Cash (only 400 available) MUST FAIL without override
  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_id, 'supplier_id', v_sup_id, 'paid_amount', 600, 'payment_method', 'cash',
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 2, 'unit_cost', 300))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: receive_purchase took Cash negative without override!';
  END IF;

  -- Receive on credit (paid 0 -> supplier due 600), then pay_supplier 600 from Cash (400 avail) -> MUST FAIL
  PERFORM public.receive_purchase(jsonb_build_object(
    'shop_id', v_shop_id, 'supplier_id', v_sup_id, 'paid_amount', 0, 'payment_method', 'cash',
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 2, 'unit_cost', 300))
  ));
  v_blocked := false;
  BEGIN
    PERFORM public.pay_supplier(v_shop_id, v_sup_id, 600, 'cash');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: pay_supplier took Cash negative without override!';
  END IF;
  -- Paying from Bank (1500 available) succeeds!
  PERFORM public.pay_supplier(v_shop_id, v_sup_id, 600, 'bank');

  -- 5. FIFO Collect Due allocation across 2 invoices + sale refund negative check
  INSERT INTO public.customers (name, phone, credit_limit)
  VALUES ('__r3_cust', '+8801766666666', 5000)
  RETURNING id INTO v_cust_id;

  -- Invoice 1 (older date: today - 2): 500 total, 200 paid -> 300 due
  v_sale1_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_id, 'customer_id', v_cust_id,
    'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 2)::text,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 200))
  ));
  v_sale1_id := (v_sale1_res ->> 'sale_id')::uuid;
  SELECT id INTO v_sale1_item_id FROM public.sale_items WHERE sale_id = v_sale1_id LIMIT 1;

  -- Invoice 2 (newer date: today - 1): 500 total, 100 paid -> 400 due (total customer due = 700)
  v_sale2_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_id, 'customer_id', v_cust_id,
    'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1)::text,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 100))
  ));
  v_sale2_id := (v_sale2_res ->> 'sale_id')::uuid;

  -- Collect 450 WITHOUT specifying p_sale_id -> FIFO must pay Invoice 1 fully (300 -> due=0) and 150 off Invoice 2 (400 -> due=250)!
  PERFORM public.collect_customer_payment(v_shop_id, v_cust_id, 450, 'bank', NULL, NULL, 'FIFO-1', 'FIFO test');

  SELECT due_amount INTO v_sale1_due FROM public.sales WHERE id = v_sale1_id;
  SELECT due_amount INTO v_sale2_due FROM public.sales WHERE id = v_sale2_id;
  SELECT balance INTO v_bal FROM public.customer_shop_balances WHERE customer_id = v_cust_id AND shop_id = v_shop_id;
  IF v_sale1_due <> 0 OR v_sale2_due <> 250 OR v_bal <> 250 THEN
    RAISE EXCEPTION 'FAILURE: FIFO expected inv1_due=0, inv2_due=250, bal=250; got inv1=%, inv2=%, bal=%',
      v_sale1_due, v_sale2_due, v_bal;
  END IF;

  -- Sale refund via bKash (0 available) MUST FAIL without override
  v_blocked := false;
  BEGIN
    PERFORM public.return_sale(jsonb_build_object(
      'shop_id', v_shop_id, 'sale_id', v_sale1_id, 'refund_method', 'bkash', 'restock_condition', 'restock', 'reason', 'Refund test',
      'items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale1_item_id, 'quantity', 1))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: return_sale took bKash negative without override!';
  END IF;

  -- Sale exchange refunding via bKash (0 available) MUST FAIL without override, and succeed with owner override
  v_blocked := false;
  BEGIN
    PERFORM public.exchange_sale(jsonb_build_object(
      'shop_id', v_shop_id, 'original_sale_id', v_sale1_id, 'payment_method', 'bkash',
      'restock_condition', 'restock', 'reason', 'Exchange test',
      'return_items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale1_item_id, 'quantity', 1)),
      'new_items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 1))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: exchange_sale took bKash negative without override!';
  END IF;

  PERFORM public.exchange_sale(jsonb_build_object(
    'shop_id', v_shop_id, 'original_sale_id', v_sale1_id, 'payment_method', 'bkash',
    'restock_condition', 'restock', 'reason', 'Exchange owner override test',
    'allow_negative_override', true,
    'return_items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale1_item_id, 'quantity', 1)),
    'new_items', jsonb_build_array(jsonb_build_object('variant_id', v_var_id, 'quantity', 1))
  ));

  -- 6. Manager CANNOT set opening balance and CANNOT override negative balance
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  v_blocked := false;
  BEGIN
    PERFORM public.set_account_opening_balance(v_shop_id, v_cash_acc, 500, 'Manager attempt');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager set opening balance!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_expense(v_shop_id, v_cat_id, 5000, 'cash', NULL, 'Manager override attempt', true);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager overrode negative balance!';
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'ROUND3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'ROUND3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL ROUND 3 TESTS PASSED (one-time opening balance, no-negative-account guard across all outflows, logged owner aal2 override, manager override block, FIFO Collect Due allocation) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
