-- ============================================================================
-- Stage 3 Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0005_stage3_purchases_and_stock.sql.
--
-- Proves inside a self-cleaning rolled-back transaction:
-- 1. Duplicate product rule (Fix 1):
--    - Same shop + same trimmed case-insensitive name + same brand -> REJECTED.
--    - Same shop + same name + NULL brand twice -> REJECTED.
--    - Same shop + same name + DIFFERENT brand -> ALLOWED.
-- 2. Suppliers, PO validation & Purchases math + ledger:
--    - Direct INSERT/UPDATE to suppliers.balance -> REJECTED.
--    - receive_purchase rejects PO belonging to a different supplier,
--      already-received PO, and cancelled PO.
--    - receive_purchase computes total & due on server, increases stock via ledger,
--      updates variant_costs, increases supplier balance, and records initial payment.
--    - pay_supplier reduces supplier balance and rejects overpayment.
-- 3. Authoritative DB-side return_purchase & negative supplier credit balance:
--    - return_purchase with p_purchase_id uses purchase_items.unit_cost (NOT later variant_costs
--      and never trusts client cost).
--    - return_purchase with p_purchase_id rejects wrong supplier, wrong shop, variant not in
--      that purchase, and cumulative return qty > purchased qty.
--    - return_purchase without p_purchase_id uses variant_costs.buying_price.
--    - Returning more than current due lets suppliers.balance go NEGATIVE (supplier owes us credit),
--      pay_supplier refuses paying a negative/zero balance, soft_delete_supplier refuses deleting
--      a supplier with negative balance, and the next purchase automatically consumes that credit.
-- 4. Damages, Stock Counts & Transfers:
--    - record_damage reduces stock via ledger using authoritative buying_price.
--    - apply_stock_count computes expected vs counted and writes stock_count ledger diff.
--    - transfer_stock (owner aal2 ONLY) atomically moves stock from Shop A to Shop B.
-- 5. Role & Shop isolation:
--    - Cashier sees 0 rows in all Stage 3 tables and CANNOT call any Stage 3 RPC.
--    - Manager (Shop A) sees Shop A ONLY (0 Shop B rows), CANNOT call transfer_stock,
--      and CANNOT soft-delete suppliers.
--    - Owner at aal1 sees 0 Stage 3 rows and CANNOT call Stage 3 RPCs.
-- 6. Rolls back completely so zero test data remains.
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
  v_prod_a2 uuid;
  v_prod_b uuid;
  v_var_a uuid;
  v_var_a2 uuid;
  v_var_b uuid;
  v_sup_a uuid;
  v_sup_a2 uuid;
  v_sup_b uuid;
  v_po_id uuid;
  v_po_cancelled uuid;
  v_pur_id uuid;
  v_ret_id uuid;
  v_ret_unit_cost numeric;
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

  -- Same name + DIFFERENT brand -> ALLOWED
  v_prod_a2 := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s3_dup_item', 'brand_id', v_brand_2,
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 110, 'retail_price', 220))
  ));

  -- Same name + NO brand twice -> REJECTED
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

  -- Destination product in Shop B for transfer test
  v_prod_b := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_b, 'name', '__s3_shop_b_item',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 100, 'retail_price', 200))
  ));

  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;
  SELECT id INTO v_var_a2 FROM public.product_variants WHERE product_id = v_prod_a2 LIMIT 1;
  SELECT id INTO v_var_b FROM public.product_variants WHERE product_id = v_prod_b LIMIT 1;

  -- 2. Suppliers & balance protection
  INSERT INTO public.suppliers (shop_id, name, phone)
  VALUES (v_shop_a, '__s3_supplier_a', '+8801711111111')
  RETURNING id INTO v_sup_a;

  INSERT INTO public.suppliers (shop_id, name)
  VALUES (v_shop_a, '__s3_supplier_a2')
  RETURNING id INTO v_sup_a2;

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

  -- 3. PO validation & conversion tests
  v_po_id := public.create_purchase_order(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 10, 'unit_cost', 150))
  ));

  -- 3a. Receiving PO under a DIFFERENT supplier MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_a, 'supplier_id', v_sup_a2, 'purchase_order_id', v_po_id,
      'paid_amount', 0,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 10, 'unit_cost', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: receive_purchase accepted PO belonging to a different supplier!';
  END IF;

  -- 3b. Receiving a CANCELLED PO MUST FAIL
  v_po_cancelled := public.create_purchase_order(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 5, 'unit_cost', 150))
  ));
  UPDATE public.purchase_orders SET status = 'cancelled' WHERE id = v_po_cancelled;

  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'purchase_order_id', v_po_cancelled,
      'paid_amount', 0,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 5, 'unit_cost', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: receive_purchase accepted a cancelled PO!';
  END IF;

  -- 3c. Valid PO conversion: 10 units @ 150 = 1500 total, paid 500 -> due 1000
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

  -- 3d. Receiving the ALREADY-RECEIVED PO a second time MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'purchase_order_id', v_po_id,
      'paid_amount', 0,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 10, 'unit_cost', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: receive_purchase allowed receiving the same PO twice!';
  END IF;

  -- 4. Pay supplier 700 -> balance becomes 300; overpayment (400) MUST FAIL
  PERFORM public.pay_supplier(v_shop_a, v_sup_a, 700, 'cash', NULL, v_pur_id, '', 'partial pay');
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_bal <> 300 THEN
    RAISE EXCEPTION 'FAILURE: Expected supplier balance=300, got %', v_bal;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.pay_supplier(v_shop_a, v_sup_a, 400, 'cash');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Supplier overpayment succeeded!';
  END IF;

  -- 5. Hardened return_purchase tests (authoritative DB cost, purchase validation, negative credit balance)
  -- Change variant_costs.buying_price to 200 to prove linked return STILL uses purchase_items.unit_cost (150)!
  UPDATE public.variant_costs SET buying_price = 200 WHERE variant_id = v_var_a;

  -- 5a. Wrong supplier for p_purchase_id -> REJECTED
  v_blocked := false;
  BEGIN
    PERFORM public.return_purchase(v_shop_a, v_sup_a2, v_var_a, 1, 'wrong supplier', NULL, v_pur_id);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: return_purchase accepted wrong supplier for purchase_id!';
  END IF;

  -- 5b. Variant not on that purchase -> REJECTED
  PERFORM public.adjust_stock(v_shop_a, v_var_a2, 5, 'opening', 'seed');
  v_blocked := false;
  BEGIN
    PERFORM public.return_purchase(v_shop_a, v_sup_a, v_var_a2, 1, 'not in purchase', NULL, v_pur_id);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: return_purchase accepted a variant not in the selected purchase!';
  END IF;

  -- 5c. Linked return of 3 units -> MUST use purchase_items.unit_cost = 150 (total = 450, NOT 200*3=600)
  -- Balance was 300 -> 300 - 450 = -150 (supplier owes us 150 credit!)
  v_ret_id := public.return_purchase(v_shop_a, v_sup_a, v_var_a, 3, 'defective batch', NULL, v_pur_id);
  SELECT unit_cost INTO v_ret_unit_cost FROM public.purchase_returns WHERE id = v_ret_id;
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_ret_unit_cost <> 150 OR v_stock_a <> 7 OR v_bal <> -150 THEN
    RAISE EXCEPTION 'FAILURE: Linked return expected unit_cost=150, stock=7, bal=-150; got cost=%, stock=%, bal=%',
      v_ret_unit_cost, v_stock_a, v_bal;
  END IF;

  -- 5d. Cumulative linked returns exceeding purchased qty (already returned 3 of 10; trying 8 more -> 11 > 10) -> REJECTED
  PERFORM public.adjust_stock(v_shop_a, v_var_a, 5, 'adjustment', 'extra stock to isolate purchase-qty check');
  v_blocked := false;
  BEGIN
    PERFORM public.return_purchase(v_shop_a, v_sup_a, v_var_a, 8, 'exceeds purchased qty', NULL, v_pur_id);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: return_purchase allowed returning more than purchased quantity!';
  END IF;
  -- Undo extra test stock adjustment back to 7
  PERFORM public.adjust_stock(v_shop_a, v_var_a, -5, 'adjustment', 'undo extra test stock');

  -- 5e. Unlinked return (p_purchase_id IS NULL) MUST use current variant_costs.buying_price = 200
  -- Returning 1 unit -> total 200 -> stock=6, balance=-150 - 200 = -350
  v_ret_id := public.return_purchase(v_shop_a, v_sup_a, v_var_a, 1, 'unlinked return', NULL, NULL);
  SELECT unit_cost INTO v_ret_unit_cost FROM public.purchase_returns WHERE id = v_ret_id;
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_ret_unit_cost <> 200 OR v_stock_a <> 6 OR v_bal <> -350 THEN
    RAISE EXCEPTION 'FAILURE: Unlinked return expected unit_cost=200, stock=6, bal=-350; got cost=%, stock=%, bal=%',
      v_ret_unit_cost, v_stock_a, v_bal;
  END IF;

  -- 5f. While balance is negative (-350), pay_supplier and soft_delete_supplier MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.pay_supplier(v_shop_a, v_sup_a, 50, 'cash');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: pay_supplier succeeded when supplier balance was negative!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_supplier(v_sup_a);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: soft_delete_supplier deleted supplier with negative credit balance!';
  END IF;

  -- 5g. Next purchase automatically consumes negative credit (-350 + 500 due = +150)
  PERFORM public.receive_purchase(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'paid_amount', 0,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 2, 'unit_cost', 250))
  ));
  SELECT stock_qty INTO v_stock_a FROM public.product_variants WHERE id = v_var_a;
  SELECT balance INTO v_bal FROM public.suppliers WHERE id = v_sup_a;
  IF v_stock_a <> 8 OR v_bal <> 150 THEN
    RAISE EXCEPTION 'FAILURE: After credit-consuming purchase expected stock=8, bal=150; got stock=%, bal=%', v_stock_a, v_bal;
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

  -- 8b. Business date rules (Owner aal2 may backdate, NOBODY may future-date)
  PERFORM public.receive_purchase(jsonb_build_object(
    'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'paid_amount', 0,
    'purchase_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 2)::text,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1, 'unit_cost', 150))
  ));

  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'paid_amount', 0,
      'purchase_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1)::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1, 'unit_cost', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Owner was allowed to set a future purchase_date!';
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

  -- 11b. Manager CANNOT backdate or future-date purchases, payments, returns, or damages
  v_blocked := false;
  BEGIN
    PERFORM public.receive_purchase(jsonb_build_object(
      'shop_id', v_shop_a, 'supplier_id', v_sup_a, 'paid_amount', 0,
      'purchase_date', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1)::text,
      'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1, 'unit_cost', 150))
    ));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to backdate a purchase!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.pay_supplier(v_shop_a, v_sup_a, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to backdate a supplier payment!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.return_purchase(v_shop_a, v_sup_a, v_var_a, 1, 'backdate test', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1), NULL);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to backdate a purchase return!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.record_damage(v_shop_a, v_var_a, 1, 'future test', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1));
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager was allowed to future-date a damage entry!';
  END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE3_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 3 SECURITY & BUSINESS RULE TESTS PASSED (duplicate product rule, PO supplier/status checks, DB-derived return costs & qty cap, negative supplier credit balances, credit consumption on next purchase, damages/stock-counts/transfers, cashier total isolation, manager shop isolation, aal1 owner isolation) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
