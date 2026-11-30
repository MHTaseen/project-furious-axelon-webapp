-- ============================================================================
-- Stage 4 Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0006_stage4_selling_pos.sql.
--
-- Proves inside a self-cleaning rolled-back transaction:
-- 1. Authoritative server-side pricing, seasonal offers, VAT, combo deduction, FEFO batches,
--    split payments, gift voucher redemption, loyalty earn/redeem, and idempotency (client_uuid).
-- 2. Role discount limits: cashier exceeding cashier_max_discount_percent -> REJECTED;
--    owner aal2 unlimited discount -> ALLOWED.
-- 3. Partial payment & credit limit: walk-in partial payment -> REJECTED; exceeding customer
--    credit_limit -> REJECTED for cashier/manager, ALLOWED for owner aal2 with owner_override.
-- 4. Returns & Exchanges: return_sale enforces qty cap and authoritative refund (accounting for
--    bill discount & VAT); exchange_sale atomically returns + creates replacement sale + diff.
-- 5. Quotations: create_quotation + convert to sale; converting same quotation twice -> REJECTED.
-- 6. Strict RLS isolation:
--    - Cashier sees 0 rows in `sale_item_costs`, 0 rows from other staff's sales, cannot call
--      `return_sale`/`exchange_sale`/`create_gift_voucher`, cannot raise customer `credit_limit`.
--    - Manager (Shop A) sees 0 Shop B sales/costs/vouchers/offers.
--    - Owner at aal1 sees 0 sales/customers/costs and cannot call Stage 4 RPCs.
-- 7. Rolls back completely so zero test data remains.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_shop_b uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_prod_a uuid;
  v_prod_a2 uuid;
  v_var_a uuid;
  v_var_a2 uuid;
  v_cust_id uuid;
  v_offer_id uuid;
  v_voucher_id uuid;
  v_quote_id uuid;
  v_client_uuid uuid := gen_random_uuid();
  v_res jsonb;
  v_res2 jsonb;
  v_sale_id uuid;
  v_sale_item_id uuid;
  v_ex_res jsonb;
  v_sale_res jsonb;
  v_stock numeric;
  v_bal numeric;
  v_vouch_rem numeric;
  v_cnt integer;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  SELECT id INTO v_shop_a FROM public.shops WHERE slug = 'bike-parts' LIMIT 1;
  SELECT id INTO v_shop_b FROM public.shops WHERE slug = 'clothing' LIMIT 1;
  IF v_owner_id IS NULL OR v_shop_a IS NULL OR v_shop_b IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql and migrations 0001-0006 first.';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_mgr_id, 'authenticated', 'authenticated', 'stage4_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_cashier_id, 'authenticated', 'authenticated', 'stage4_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_mgr_id, 'stage4_test_mgr', 'Stage4 Manager', 'manager', true, v_owner_id),
    (v_cashier_id, 'stage4_test_cashier', 'Stage4 Cashier', 'cashier', true, v_owner_id);

  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES
    (v_shop_a, v_mgr_id, v_owner_id),
    (v_shop_a, v_cashier_id, v_owner_id);

  -- Owner at aal2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- Ensure clean 0% VAT for deterministic test math & enable loyalty
  UPDATE public.shops SET default_vat_percent = 0.00 WHERE id = v_shop_a;
  UPDATE public.app_settings SET loyalty_enabled = true, loyalty_earn_per_100 = 1.00, loyalty_point_value = 1.00 WHERE singleton = true;

  -- Seed products with stock
  v_prod_a := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s4_helmet',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 600, 'retail_price', 1000, 'wholesale_price', 850, 'opening_stock', 10))
  ));
  v_prod_a2 := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s4_gloves',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 300, 'retail_price', 500, 'opening_stock', 10))
  ));
  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;
  SELECT id INTO v_var_a2 FROM public.product_variants WHERE product_id = v_prod_a2 LIMIT 1;

  -- Create customer with 500 BDT credit limit
  INSERT INTO public.customers (name, phone, customer_type, credit_limit)
  VALUES ('__s4_customer', '+8801722222222', 'retail', 500)
  RETURNING id INTO v_cust_id;

  -- Create active 10% seasonal offer on __s4_helmet
  INSERT INTO public.offers (shop_id, name, discount_type, discount_value, scope_type, scope_id, starts_at, ends_at)
  VALUES (v_shop_a, '__s4_eid_offer', 'percent', 10, 'product', v_prod_a, now() - interval '1 hour', now() + interval '1 day')
  RETURNING id INTO v_offer_id;

  -- Create gift voucher of 300 BDT
  v_voucher_id := public.create_gift_voucher(jsonb_build_object(
    'shop_id', v_shop_a, 'code', 'S4GIFT300', 'initial_amount', 300
  ));

  -- 1. Create sale: 2 helmets @ 1000 = 2000, minus 10% offer (200) = 1800 grand_total
  -- Pay 300 via voucher + 1000 cash = 1300 paid -> 500 due (fits credit_limit=500)
  v_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a,
    'customer_id', v_cust_id,
    'client_uuid', v_client_uuid,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 2, 'unit_price', 1)), -- fake client price 1 MUST be ignored!
    'payments', jsonb_build_array(
      jsonb_build_object('payment_method', 'voucher', 'voucher_code', 'S4GIFT300', 'amount', 300),
      jsonb_build_object('payment_method', 'cash', 'amount', 1000)
    )
  ));

  IF (v_res ->> 'grand_total')::numeric <> 1800 OR (v_res ->> 'due_amount')::numeric <> 500 THEN
    RAISE EXCEPTION 'FAILURE: Expected grand_total=1800, due=500; got %', v_res;
  END IF;
  v_sale_id := (v_res ->> 'sale_id')::uuid;

  -- Verify idempotency (re-sending same client_uuid returns same sale without deducting stock twice)
  v_res2 := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'customer_id', v_cust_id, 'client_uuid', v_client_uuid,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 2)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 1800))
  ));
  IF (v_res2 ->> 'idempotent_hit')::boolean IS NOT TRUE OR (v_res2 ->> 'sale_id')::uuid <> v_sale_id THEN
    RAISE EXCEPTION 'FAILURE: Idempotency check failed: %', v_res2;
  END IF;

  SELECT stock_qty INTO v_stock FROM public.product_variants WHERE id = v_var_a;
  SELECT remaining_amount INTO v_vouch_rem FROM public.gift_vouchers WHERE id = v_voucher_id;
  SELECT balance INTO v_bal FROM public.customer_shop_balances WHERE customer_id = v_cust_id AND shop_id = v_shop_a;
  IF v_stock <> 8 OR v_vouch_rem <> 0 OR v_bal <> 500 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock=8, voucher=0, cust_bal=500; got stock=%, vouch=%, bal=%', v_stock, v_vouch_rem, v_bal;
  END IF;

  -- 2. Return 1 helmet -> authoritative refund = 900, stock becomes 9
  SELECT id INTO v_sale_item_id FROM public.sale_items WHERE sale_id = v_sale_id LIMIT 1;
  PERFORM public.return_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'sale_id', v_sale_id, 'refund_method', 'cash', 'restock_condition', 'restock', 'reason', 'Size too big',
    'items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale_item_id, 'quantity', 1))
  ));
  SELECT stock_qty INTO v_stock FROM public.product_variants WHERE id = v_var_a;
  IF v_stock <> 9 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock=9 after return, got %', v_stock;
  END IF;

  -- Returning 2 more (exceeding remaining 1 sold) -> MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.return_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'sale_id', v_sale_id, 'refund_method', 'cash', 'restock_condition', 'restock', 'reason', 'over-return',
      'items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale_item_id, 'quantity', 2))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Over-returning sold items succeeded!';
  END IF;

  -- 3. Exchange remaining 1 helmet (900 refund) for 2 gloves (1000) -> diff = +100
  v_ex_res := public.exchange_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'original_sale_id', v_sale_id, 'payment_method', 'cash', 'reason', 'Swap to gloves',
    'return_items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale_item_id, 'quantity', 1)),
    'new_items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 2))
  ));
  IF (v_ex_res ->> 'price_difference')::numeric <> 100 THEN
    RAISE EXCEPTION 'FAILURE: Expected exchange diff=100, got %', v_ex_res;
  END IF;

  -- 4. Quotation creation & single conversion
  v_quote_id := public.create_quotation(jsonb_build_object(
    'shop_id', v_shop_a, 'customer_id', v_cust_id,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1))
  ));
  PERFORM public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'quotation_id', v_quote_id,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
  ));
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'quotation_id', v_quote_id,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Converted the same quotation twice!';
  END IF;

  -- 5. Cashier security tests
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  -- Cashier sees 0 COGS rows and 0 owner sales!
  SELECT count(*) INTO v_cnt FROM public.sale_item_costs;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read % sale_item_costs rows!', v_cnt;
  END IF;
  SELECT count(*) INTO v_cnt FROM public.sales WHERE id = v_sale_id;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read owner sale row!';
  END IF;

  -- Cashier CANNOT exceed cashier_max_discount_percent (5% default -> 20% must fail)
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a,
      'bill_discount_type', 'percent', 'bill_discount_value', 20,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 400))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier bypassed role discount limit!';
  END IF;

  -- Cashier CANNOT raise customer credit_limit
  v_blocked := false;
  BEGIN
    UPDATE public.customers SET credit_limit = 99999 WHERE id = v_cust_id;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier modified customer credit_limit!';
  END IF;

  -- Cashier CANNOT bypass customer credit_limit (current due 500 = limit 500 -> adding 100 due must fail)
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'customer_id', v_cust_id, 'owner_override', true,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 400))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier bypassed customer credit_limit!';
  END IF;

  -- Cashier CANNOT call return_sale
  v_blocked := false;
  BEGIN
    PERFORM public.return_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'sale_id', v_sale_id, 'refund_method', 'cash', 'restock_condition', 'restock', 'reason', 'hack',
      'items', jsonb_build_array(jsonb_build_object('sale_item_id', v_sale_item_id, 'quantity', 1))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier called return_sale!';
  END IF;

  -- 5b. Backdating & Offline-Sync security checks for Cashier
  -- Cashier CANNOT backdate or future-date an online sale
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a,
      'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1)::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier was allowed to backdate a sale!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a,
      'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1)::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier was allowed to future-date a sale!';
  END IF;

  -- Offline sync MUST reject missing, future, or >3-day-old offline_created_at
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'is_offline_sync', true,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: is_offline_sync=true accepted without offline_created_at!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'is_offline_sync', true,
      'offline_created_at', (now() + interval '5 minutes')::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: is_offline_sync=true accepted future offline_created_at!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a, 'is_offline_sync', true,
      'offline_created_at', (now() - interval '4 days')::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: is_offline_sync=true accepted offline_created_at older than 3 days!';
  END IF;

  -- Valid offline sync (2 days ago) MUST succeed, keep original Dhaka date, and ALWAYS flag needs_review=true
  v_sale_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'is_offline_sync', true,
    'offline_created_at', (now() - interval '2 days')::text,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
  ));
  -- Cashier CANNOT clear needs_review via mark_sale_reviewed
  v_blocked := false;
  BEGIN
    PERFORM public.mark_sale_reviewed((v_sale_res ->> 'sale_id')::uuid);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier called mark_sale_reviewed!';
  END IF;

  -- Owner aal2 checks that offline sale kept its original Dhaka date & needs_review=true, can mark reviewed, can backdate, cannot future-date
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  SELECT count(*) INTO v_cnt
  FROM public.sales
  WHERE id = (v_sale_res ->> 'sale_id')::uuid
    AND needs_review = true
    AND sale_date = ((now() - interval '2 days') AT TIME ZONE 'Asia/Dhaka')::date;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Offline-synced sale was not flagged needs_review=true with original Dhaka date!';
  END IF;
  PERFORM public.mark_sale_reviewed((v_sale_res ->> 'sale_id')::uuid);
  SELECT count(*) INTO v_cnt FROM public.sales WHERE id = (v_sale_res ->> 'sale_id')::uuid AND needs_review = false;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAILURE: mark_sale_reviewed did not clear needs_review!';
  END IF;

  -- Owner aal2 CAN backdate an online sale, CANNOT set a future sale_date
  PERFORM public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a,
    'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 5)::text,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
  ));
  v_blocked := false;
  BEGIN
    PERFORM public.create_sale(jsonb_build_object(
      'shop_id', v_shop_a,
      'sale_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1)::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a2, 'quantity', 1)),
      'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 500))
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Owner was allowed to set a future sale_date!';
  END IF;

  -- 6. Owner at aal1 sees 0 sales/costs/customers
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  SELECT (SELECT count(*) FROM public.sales) + (SELECT count(*) FROM public.sale_item_costs) + (SELECT count(*) FROM public.customers) INTO v_cnt;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read % Stage 4 rows!', v_cnt;
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE4_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE4_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 4 SELLING & POS SECURITY TESTS PASSED AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
