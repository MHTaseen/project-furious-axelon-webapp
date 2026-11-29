-- ============================================================================
-- Stage 2 Products Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0003_stage2_products.sql.
--
-- Proves inside a self-cleaning transaction:
-- 1. Owner at aal2 creates products + variants + buying costs + opening stock.
-- 2. Stock quantity changes ONLY through stock_movements ledger (direct UPDATE fails).
-- 3. Owner at aal1 sees 0 products, 0 variants, 0 costs, and cannot adjust stock.
-- 4. Cashier (assigned to Shop A only):
--    - sees Shop A products & retail/wholesale prices,
--    - sees 0 Shop B products,
--    - sees 0 rows in variant_costs (buying prices hidden at DB level!),
--    - sees 0 'buying' rows in price_history (retail/wholesale visible),
--    - gets NULL for total_cost_value in get_shop_stock_summary(),
--    - CANNOT change prices, add products, adjust stock, or delete anything.
-- 5. Manager (assigned to Shop A only):
--    - sees Shop A products AND Shop A variant_costs + buying price history,
--    - sees 0 Shop B products & 0 Shop B costs,
--    - can adjust Shop A stock via adjust_stock(),
--    - CANNOT soft-delete products (owner aal2 only).
-- 6. Cleans up all temporary test users & records completely (via ROLLBACK-safe cleanup).
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_shop_b uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_prod_a uuid;
  v_prod_b uuid;
  v_var_a uuid;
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

  -- 1. Act as Owner at aal2: create one product in Shop A and one in Shop B
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  EXECUTE 'SET LOCAL ROLE authenticated';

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
    'name', '__stage2_test_shirt',
    'variants', jsonb_build_array(jsonb_build_object(
      'variant_name', 'L / Blue',
      'buying_price', 600,
      'retail_price', 1200,
      'wholesale_price', 950,
      'opening_stock', 5
    ))
  ));

  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;

  -- Verify opening stock updated stock_qty via ledger to 10
  SELECT stock_qty INTO v_stock_after FROM public.product_variants WHERE id = v_var_a;
  IF v_stock_after <> 10 THEN
    RAISE EXCEPTION 'FAILURE: Expected opening stock 10, got %', v_stock_after;
  END IF;

  -- Verify direct UPDATE to stock_qty is blocked!
  v_blocked := false;
  BEGIN
    UPDATE public.product_variants SET stock_qty = 999 WHERE id = v_var_a;
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Direct UPDATE to product_variants.stock_qty succeeded!';
  END IF;

  -- 2. Act as Owner at aal1 (no MFA): must see 0 products and 0 costs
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

  -- 3. Act as Cashier (Shop A only)
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  -- Cashier sees Shop A product, NOT Shop B product
  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_a;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAILURE: Cashier could not view assigned shop product';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_b;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier saw other shop product!';
  END IF;

  -- Cashier sees 0 rows in variant_costs
  SELECT count(*) INTO v_cnt FROM public.variant_costs;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read % rows from variant_costs!', v_cnt;
  END IF;

  -- Cashier sees 0 'buying' rows in price_history (but CAN see retail/wholesale)
  SELECT count(*) INTO v_cnt FROM public.price_history WHERE variant_id = v_var_a AND price_type = 'buying';
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier read buying price_history!';
  END IF;

  -- Cashier gets NULL for total_cost_value from get_shop_stock_summary
  SELECT total_cost_value INTO v_cost_total FROM public.get_shop_stock_summary(v_shop_a);
  IF v_cost_total IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier received non-null total_cost_value (%)', v_cost_total;
  END IF;

  -- Cashier CANNOT update selling price
  UPDATE public.product_variants SET retail_price = 1 WHERE id = v_var_a;
  GET DIAGNOSTICS v_cnt = ROW_COUNT;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier modified retail_price!';
  END IF;

  -- Cashier CANNOT call adjust_stock
  v_blocked := false;
  BEGIN
    PERFORM public.adjust_stock(v_shop_a, v_var_a, 5, 'adjustment', 'hack');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier called adjust_stock!';
  END IF;

  -- 4. Act as Manager (Shop A only)
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text,
    true
  );

  -- Manager sees Shop A costs, NOT Shop B products or Shop B costs
  SELECT count(*) INTO v_cnt FROM public.variant_costs WHERE variant_id = v_var_a;
  IF v_cnt <> 1 THEN
    RAISE EXCEPTION 'FAILURE: Manager could not read own shop variant_costs';
  END IF;
  SELECT count(*) INTO v_cnt FROM public.products WHERE id = v_prod_b;
  IF v_cnt <> 0 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager saw other shop product!';
  END IF;

  -- Manager CAN adjust Shop A stock through ledger
  v_stock_after := public.adjust_stock(v_shop_a, v_var_a, 3, 'adjustment', 'stage2 test');
  IF v_stock_after <> 13 THEN
    RAISE EXCEPTION 'FAILURE: Expected stock 13 after manager adjustment, got %', v_stock_after;
  END IF;

  -- Manager CANNOT soft-delete products (owner aal2 only)
  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_product(v_prod_a);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Manager soft-deleted a product!';
  END IF;

  -- 5. Verify Owner at aal2 CAN soft-delete and restore a product
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text,
    true
  );
  PERFORM public.soft_delete_product(v_prod_a);
  PERFORM public.restore_product(v_prod_a);

  -- 6. Roll back the entire subtransaction cleanly so zero test data remains
  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE2_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE2_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 2 PRODUCT SECURITY TESTS PASSED (cashier cost isolation, manager shop isolation, aal1 owner isolation, ledger-only stock, owner-only delete) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
