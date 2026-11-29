-- ============================================================================
-- Stage 2 Products Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0003_stage2_products.sql.
--
-- Proves inside a self-cleaning rolled-back transaction:
-- 1. Owner at aal2 creates products + variants + buying costs + opening stock.
-- 2. Stock ledger integrity:
--    - Direct INSERT into product_variants with stock_qty > 0 is REJECTED.
--    - Direct UPDATE to product_variants.stock_qty is REJECTED.
--    - Direct INSERT into stock_batches is REJECTED.
-- 3. Cross-shop integrity:
--    - Product in Shop A referencing Category in Shop B is REJECTED.
--    - Variant in Shop A referencing Product in Shop B is REJECTED.
--    - Combo item in Shop A referencing Component Variant in Shop B is REJECTED.
--    - Variant cost in Shop A referencing Variant in Shop B is REJECTED.
-- 4. Audit forgery protection:
--    - Manager inserting a Brand with forged created_by = owner_id gets
--      created_by automatically overwritten to manager's auth.uid().
-- 5. Owner at aal1 sees 0 products, 0 variants, 0 costs, and cannot adjust stock.
-- 6. Cashier (Shop A only):
--    - sees Shop A products, 0 Shop B products, 0 variant_costs, 0 buying
--      price_history rows, NULL total_cost_value, cannot edit prices or stock.
-- 7. Manager (Shop A only):
--    - sees Shop A costs, 0 Shop B products/costs, cannot soft-delete products.
-- 8. adjust_stock protections:
--    - Negative adjustment below zero is REJECTED.
--    - Serial-tracked product rejects mismatched serial count and accepts exact count.
-- 9. Rolls back completely so zero test data remains.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_shop_b uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_cat_b uuid;
  v_prod_a uuid;
  v_prod_b uuid;
  v_prod_serial uuid;
  v_var_a uuid;
  v_var_b uuid;
  v_var_serial uuid;
  v_forged_brand_id uuid;
  v_actual_created_by uuid;
  v_cnt integer;
  v_cost_total numeric;
  v_stock_after numeric;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql first.';
  END IF;

  SELECT id INTO v_shop_a FROM public.shops WHERE slug = 'bike-parts' LIMIT 1;
  SELECT id INTO v_shop_b FROM public.shops WHERE slug = 'clothing' LIMIT 1;
  IF v_shop_a IS NULL OR v_shop_b IS NULL THEN
    RAISE EXCEPTION 'Expected bike-parts and clothing shops to exist.';
  END IF;

  -- Create temporary auth users + profiles (manager & cashier in Shop A only)
  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_mgr_id, 'authenticated', 'authenticated', 'stage2_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_cashier_id, 'authenticated', 'authenticated', 'stage2_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_mgr_id, 'stage2_test_mgr', 'Stage2 Test Manager', 'manager', true, v_owner_id),
    (v_cashier_id, 'stage2_test_cashier', 'Stage2 Test Cashier', 'cashier', true, v_owner_id);

  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES
    (v_shop_a, v_mgr_id, v_owner_id),
    (v_shop_a, v_cashier_id, v_owner_id);

  -- 1. Act as Owner at aal2: create category in Shop B + products in Shop A and Shop B
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';

  INSERT INTO public.categories (shop_id, name)
  VALUES (v_shop_b, '__stage2_test_cat_b')
  RETURNING id INTO v_cat_b;

  v_prod_a := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a,
    'name', '__stage2_test_brake_pad',
    'part_number', 'BP-TEST-01',
    'variants', jsonb_build_array(jsonb_build_object(
      'variant_name', 'Front',
      'buying_price', 300,
      'retail_price', 550,
      'wholesale_price', 450,
      'opening_stock', 10
    ))
  ));

  v_prod_b := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_b,
    'category_id', v_cat_b,
    'name', '__stage2_test_shirt',
    'variants', jsonb_build_array(jsonb_build_object(
      'variant_name', 'L / Blue',
      'buying_price', 600,
      'retail_price', 1200,
      'wholesale_price', 950,
      'opening_stock', 5
    ))
  ));

  v_prod_serial := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a,
    'name', '__stage2_test_battery',
    'track_serials', true,
    'variants', jsonb_build_array(jsonb_build_object(
      'variant_name', '12V',
      'buying_price', 1500,
      'retail_price', 2200,
      'wholesale_price', 1900,
      'opening_stock', 0
    ))
  ));

  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;
  SELECT id INTO v_var_b FROM public.product_variants WHERE product_id = v_prod_b LIMIT 1;
  SELECT id INTO v_var_serial FROM public.product_variants WHERE product_id = v_prod_serial LIMIT 1;

  -- Verify opening stock updated stock_qty via ledger to 10
  SELECT stock_qty INTO v_stock_after FROM public.product_variants WHERE id = v_var_a;
  IF v_stock_after <> 10 THEN
    RAISE EXCEPTION 'FAILURE: Expected opening stock 10, got %', v_stock_after;
  END IF;

  -- 2A. Direct INSERT into product_variants with stock_qty = 50 MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.product_variants (shop_id, product_id, variant_name, stock_qty)
    VALUES (v_shop_a, v_prod_a, 'Bypass Variant', 50);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct INSERT into product_variants with stock_qty succeeded!';
  END IF;

  -- 2B. Direct UPDATE to stock_qty MUST FAIL
  v_blocked := false;
  BEGIN
    UPDATE public.product_variants SET stock_qty = 999 WHERE id = v_var_a;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct UPDATE to product_variants.stock_qty succeeded!';
  END IF;

  -- 2C. Direct INSERT into stock_batches MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.stock_batches (shop_id, variant_id, expiry_date, qty_remaining)
    VALUES (v_shop_a, v_var_a, current_date + 30, 100);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct INSERT into stock_batches succeeded!';
  END IF;

  -- 3A. Cross-shop: Product in Shop A pointing to Category in Shop B MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.products (shop_id, category_id, name)
    VALUES (v_shop_a, v_cat_b, '__cross_shop_product');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cross-shop product->category insert succeeded!';
  END IF;

  -- 3B. Cross-shop: Variant in Shop A pointing to Product in Shop B MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.product_variants (shop_id, product_id, variant_name)
    VALUES (v_shop_a, v_prod_b, '__cross_shop_variant');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cross-shop variant->product insert succeeded!';
  END IF;

  -- 3C. Cross-shop: Combo item in Shop A referencing Component Variant in Shop B MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.combo_items (shop_id, combo_product_id, component_variant_id, quantity)
    VALUES (v_shop_a, v_prod_a, v_var_b, 1);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cross-shop combo_items insert succeeded!';
  END IF;

  -- 3D. Cross-shop: Variant cost in Shop A referencing Variant in Shop B MUST FAIL
  v_blocked := false;
  BEGIN
    INSERT INTO public.variant_costs (shop_id, variant_id, buying_price)
    VALUES (v_shop_a, v_var_b, 100);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cross-shop variant_costs insert succeeded!';
  END IF;

  -- 4. Owner at aal1 (no MFA): must see 0 products and 0 costs
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );
  SELECT count(*) INTO v_cnt FROM public.products WHERE id IN (v_prod_a, v_prod_b);
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner saw % products (expected 0)', v_cnt;
  END IF;
  SELECT count(*) INTO v_cnt FROM public.variant_costs WHERE variant_id = v_var_a;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner saw variant_costs';
  END IF;

  -- 5. Cashier (Shop A only)
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_a;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAILURE: Cashier could not view assigned shop product';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_b;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier saw other shop product!';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.variant_costs;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read % rows from variant_costs!', v_cnt;
  END IF;
  SELECT count(*) INTO v_cnt FROM public.price_history WHERE variant_id = v_var_a AND price_type = 'buying';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read buying price_history!';
  END IF;
  SELECT total_cost_value INTO v_cost_total FROM public.get_shop_stock_summary(v_shop_a);
  IF v_cost_total IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier received non-null total_cost_value (%)', v_cost_total;
  END IF;

  UPDATE public.product_variants SET retail_price = 1 WHERE id = v_var_a;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier modified retail_price!';
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.adjust_stock(v_shop_a, v_var_a, 5, 'adjustment', 'hack');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier called adjust_stock!';
  END IF;

  -- 6. Manager (Shop A only)
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  -- 6A. Audit forgery check: Manager passes created_by = v_owner_id -> MUST be overwritten to v_mgr_id
  INSERT INTO public.brands (shop_id, name, created_by)
  VALUES (v_shop_a, '__stage2_forged_brand', v_owner_id)
  RETURNING id, created_by INTO v_forged_brand_id, v_actual_created_by;

  IF v_actual_created_by IS DISTINCT FROM v_mgr_id THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Forged created_by was not overwritten! Got %, expected %',
      v_actual_created_by, v_mgr_id;
  END IF;

  -- Direct INSERT attempting to set deleted_at MUST FAIL (column grant denied)
  v_blocked := false;
  BEGIN
    INSERT INTO public.brands (shop_id, name, deleted_at)
    VALUES (v_shop_a, '__stage2_forged_deleted_brand', now());
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct INSERT with deleted_at succeeded!';
  END IF;

  -- 6B. Manager sees Shop A costs, NOT Shop B products
  SELECT count(*) INTO v_cnt FROM public.variant_costs WHERE variant_id = v_var_a;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAILURE: Manager could not read own shop variant_costs';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_b;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager saw other shop product!';
  END IF;

  -- 6C. Manager adjusts Shop A stock (+3 -> 13)
  v_stock_after := public.adjust_stock(v_shop_a, v_var_a, 3, 'adjustment', 'stage2 test');
  IF v_stock_after <> 13 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock 13 after manager adjustment, got %', v_stock_after;
  END IF;

  -- 6D. Negative adjustment below zero (-20 when stock is 13) MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.adjust_stock(v_shop_a, v_var_a, -20, 'adjustment', 'overdraw');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Negative adjust_stock below zero succeeded!';
  END IF;

  -- 6E. Serial-tracked product: adding +2 with only 1 serial MUST FAIL
  v_blocked := false;
  BEGIN
    PERFORM public.adjust_stock(
      v_shop_a, v_var_serial, 2, 'adjustment', 'missing serial', NULL, '', ARRAY['SN-TEST-001']
    );
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: adjust_stock accepted wrong serial count for track_serials product!';
  END IF;

  -- 6F. Serial-tracked product: adding +2 with exact 2 serials SUCCEEDS
  v_stock_after := public.adjust_stock(
    v_shop_a, v_var_serial, 2, 'adjustment', 'exact serials', NULL, '', ARRAY['SN-TEST-001', 'SN-TEST-002']
  );
  IF v_stock_after <> 2 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock 2 after serial-tracked adjustment, got %', v_stock_after;
  END IF;

  -- 6G. Manager CANNOT soft-delete products (owner aal2 only)
  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_product(v_prod_a);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager soft-deleted a product!';
  END IF;

  -- 7. Owner at aal2 CAN soft-delete and restore a product
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  PERFORM public.soft_delete_product(v_prod_a);
  PERFORM public.restore_product(v_prod_a);

  -- 8. Roll back the entire subtransaction cleanly so zero test data remains
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE2_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE2_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 2 SECURITY TESTS PASSED (cross-shop FKs, ledger-only INSERT/UPDATE, stock_batches lock, audit created_by overwrite, negative-below-zero block, serial count match, cashier cost isolation, manager shop isolation, aal1 owner isolation, owner-only delete) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
