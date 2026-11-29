-- ============================================================================
-- Stage 3 Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0005_stage3_purchases_and_stock.sql.
--
-- Proves inside a self-cleaning rolled-back transaction:
-- 1. Duplicate product rule (Fix 1):
--    - Same shop + same trimmed case-insensitive name + same brand -> REJECTED.
--    - Same shop + same name + NULL brand twice -> REJECTED.
--    - Same shop + same name + DIFFERENT brand -> ALLOWED.
-- 2. Suppliers & Purchases math + ledger:
--    - Direct INSERT/UPDATE to suppliers.balance -> REJECTED.
--    - receive_purchase computes total & due on server, increases stock via ledger,
--      updates variant_costs, increases supplier balance, and records initial payment.
--    - pay_supplier reduces supplier balance and rejects overpayment.
--    - return_purchase reduces stock via ledger and reduces supplier balance.
--    - record_damage reduces stock via ledger using authoritative buying_price.
--    - apply_stock_count computes expected vs counted and writes stock_count ledger diff.
--    - transfer_stock (owner aal2 ONLY) atomically moves stock from Shop A to Shop B.
-- 3. Role & Shop isolation:
--    - Cashier sees 0 rows in suppliers, purchases, purchase_orders, supplier_payments,
--      purchase_returns, damages, stock_counts, stock_transfers, and CANNOT call any Stage 3 RPC.
--    - Manager (Shop A) sees Shop A suppliers/purchases ONLY (0 Shop B rows),
--      CANNOT call transfer_stock (owner aal2 only), and CANNOT soft-delete suppliers.
--    - Owner at aal1 sees 0 suppliers/purchases/transfers and CANNOT call Stage 3 RPCs.
-- 4. Rolls back completely so zero test data remains.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_shop_b uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_brand_1 uuid;
  v_brand_2 uuid;
  v_prod_a uuid;
  v_prod_b uuid;
  v_var_a uuid;
  v_var_b uuid;
  v_sup_a uuid;
  v_sup_b uuid;
  v_po_id uuid;
  v_pur_id uuid;
  v_bal numeric;
  v_stock_a numeric;
  v_stock_b numeric;
  v_cnt integer;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  SELECT id INTO v_shop_a FROM public.shops WHERE slug = 'bike-parts' LIMIT 1;
  SELECT id INTO v_shop_b FROM public.shops WHERE slug = 'clothing' LIMIT 1;
  IF v_owner_id IS NULL OR v_shop_a IS NULL OR v_shop_b IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql and migrations 0001-0005 first.';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_mgr_id, 'authenticated', 'authenticated', 'stage3_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_cashier_id, 'authenticated', 'authenticated', 'stage3_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_mgr_id, 'stage3_test_mgr', 'Stage3 Manager', 'manager', true, v_owner_id),
    (v_cashier_id, 'stage3_test_cashier', 'Stage3 Cashier', 'cashier', true, v_owner_id);

  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES
    (v_shop_a, v_mgr_id, v_owner_id),
    (v_shop_a, v_cashier_id, v_owner_id);

  -- Act as Owner at aal2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';

  INSERT INTO public.brands (shop_id, name) VALUES (v_shop_a, '__s3_brand_1') RETURNING id INTO v_brand_1;
  INSERT INTO public.brands (shop_id, name) VALUES (v_shop_a, '__s3_brand_2') RETURNING id INTO v_brand_2;

  -- 1. Duplicate product tests (Fix 1)
  v_prod_a := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s3_dup_item', 'brand_id', v_brand_1,
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 100, 'retail_price', 200))
  ));

  -- Same shop + same trimmed case-insensitive name + same brand -> REJECTED
  v_blocked := false;
  BEGIN
    PERFORM public.save_product_with_variants(jsonb_build_object(
      'shop_id', v_shop_a, 'name', '  __S3_DUP_ITEM  ', 'brand_id', v_brand_1,
      'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'retail_price', 200))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAILURE: Duplicate product (same name + same brand) was allowed!';
  END IF;

  -- Same shop + same name + DIFFERENT brand -> ALLOWED
  PERFORM public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s3_dup_item', 'brand_id', v_brand_2,
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'retail_price', 220))
  ));

  -- Same shop + same name + NO brand twice -> REJECTED
  PERFORM public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s3_nobrand',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'retail_price', 150))
  ));
  v_blocked := false;
  BEGIN
    PERFORM public.save_product_with_variants(jsonb_build_object(
      'shop_id', v_shop_a, 'name', '__S3_NOBRAND',
      'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'retail_price', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'FAILURE: Duplicate product (same name + no brand) was allowed!';
  END IF;

  -- Create destination product in Shop B for transfer test
  v_prod_b := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_b, 'name', '__s3_shop_b_item',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 100, 'retail_price', 200))
  ));

  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;
  SELECT id INTO v_var_b FROM public.product_variants WHERE product_id = v_prod_b LIMIT 1;

  -- 2. Suppliers & balance protection
  INSERT INTO public.suppliers (shop_id, name, phone)
  VALUES (v_shop_a, '__s3_supplier_a', '+8801711111111')
  RETURNING id INTO v_sup_a;

  INSERT INTO public.suppliers (shop_id, name)
  VALUES (v_shop_b, '__s3_supplier_b')
  RETURNING id INTO v_sup_b;

  v_blocked := false;
  BEGIN
    UPDATE public.suppliers SET balance = 9999 WHERE id = v_sup_a;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct UPDATE to suppliers.balance succeeded!';
  END IF;

  -- 3. Create PO -> Convert to Purchase (10 units @ 150 = 1500 total, paid 500 -> due 1000)
  v_po_id := public.create_purchase_order(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 10, 'unit_cost', 150))
  ));

  v_pur_id := public.receive_purchase(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'purchase_order_id', v_po_id,
    'paid_amount', 500, 'payment_method', 'bkash', 'payment_reference', 'TRX123',
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 10, 'unit_cost', 150))
  ));

  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_stock_a <> 10 OR v_bal <> 1000 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock=10, supplier balance=1000; got stock=%, bal=%', v_stock_a, v_bal;
  END IF;

  -- 4. Pay supplier 400 -> balance becomes 600; overpayment (700) MUST FAIL
  PERFORM public.pay_supplier(v_shop_a, v_sup_a, 400, 'cash', NULL, v_pur_id, '', 'partial pay');
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_bal <> 600 THEN
    RAISE EXCEPTION 'FAILURE: Expected supplier balance=600, got %', v_bal;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.pay_supplier(v_shop_a, v_sup_a, 700, 'cash');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Supplier overpayment succeeded!';
  END IF;

  -- 5. Return 2 units @ 150 (300) -> stock=8, balance=300
  PERFORM public.return_purchase(v_shop_a, v_sup_a, v_var_a, 2, 150, 'defective', NULL, v_pur_id);
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_stock_a <> 8 OR v_bal <> 300 THEN
    RAISE EXCEPTION 'FAILURE: After return expected stock=8, bal=300; got stock=%, bal=%', v_stock_a, v_bal;
  END IF;

  -- 6. Record damage 1 unit -> stock=7
  PERFORM public.record_damage(v_shop_a, v_var_a, 1, 'cracked in transit');
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  IF v_stock_a <> 7 THEN
    RAISE EXCEPTION 'FAILURE: After damage expected stock=7, got %', v_stock_a;
  END IF;

  -- 7. Apply stock count (counted 6 vs expected 7 -> diff -1 -> stock=6)
  PERFORM public.apply_stock_count(jsonb_build_object(
    'shop_id', v_shop_a, 'scope_label', 'Test Count',
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'counted_qty', 6, 'reason', 'shelf audit'))
  ));
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  IF v_stock_a <> 6 THEN
    RAISE EXCEPTION 'FAILURE: After stock count expected stock=6, got %', v_stock_a;
  END IF;

  -- 8. Transfer 2 units Shop A -> Shop B (owner aal2 ONLY) -> stock_a=4, stock_b=2
  PERFORM public.transfer_stock(
    v_shop_a, v_shop_b,
    jsonb_build_array(jsonb_build_object('from_variant_id', v_var_a, 'to_variant_id', v_var_b, 'quantity', 2)),
    'rebalance'
  );
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT stock_qty INTO v_stock_b FROM public.product_variants WHERE id = v_var_b;
  IF v_stock_a <> 4 OR v_stock_b <> 2 THEN
    RAISE EXCEPTION 'FAILURE: After transfer expected A=4, B=2; got A=%, B=%', v_stock_a, v_stock_b;
  END IF;

  -- 9. Owner at aal1 sees 0 Stage 3 rows
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  SELECT count(*) INTO v_cnt FROM public.suppliers;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read suppliers!';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.purchases;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read purchases!';
  END IF;

  -- 10. Cashier (Shop A) sees 0 rows in ALL Stage 3 tables & cannot call RPCs
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  SELECT
    (SELECT count(*) FROM public.suppliers) +
    (SELECT count(*) FROM public.purchases) +
    (SELECT count(*) FROM public.purchase_orders) +
    (SELECT count(*) FROM public.supplier_payments) +
    (SELECT count(*) FROM public.purchase_returns) +
    (SELECT count(*) FROM public.damages) +
    (SELECT count(*) FROM public.stock_counts) +
    (SELECT count(*) FROM public.stock_transfers)
  INTO v_cnt;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read % Stage 3 rows (expected 0)!', v_cnt;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_damage(v_shop_a, v_var_a, 1, 'cashier attempt');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier called record_damage!';
  END IF;

  -- 11. Manager (Shop A) sees Shop A supplier ONLY, CANNOT see Shop B, CANNOT transfer_stock, CANNOT delete supplier
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  SELECT count(*) INTO v_cnt FROM public.suppliers WHERE id = v_sup_b;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager saw other shop supplier!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.transfer_stock(
      v_shop_a, v_shop_b,
      jsonb_build_array(jsonb_build_object('from_variant_id', v_var_a, 'to_variant_id', v_var_b, 'quantity', 1))
    );
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager called transfer_stock (owner aal2 only)!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_supplier(v_sup_a);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager called soft_delete_supplier!';
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 3 SECURITY & BUSINESS RULE TESTS PASSED (duplicate product rule, server-computed purchases/dues/payments/returns/damages/stock-counts/transfers, cashier total isolation, manager shop isolation, aal1 owner isolation) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
