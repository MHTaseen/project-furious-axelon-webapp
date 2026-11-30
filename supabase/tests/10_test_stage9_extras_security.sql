-- ============================================================================
-- Security Test 10: Stage 9 Extras (Repairs, Warranty, Public Catalog, Recycle Bin)
-- Runs inside a transaction and rolls back cleanly (leaves zero test data).
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_owner_id uuid;
  v_cashier_id uuid := gen_random_uuid();
  v_bike_shop_id uuid;
  v_bike_slug text;
  v_product_id uuid;
  v_variant_id uuid;
  v_job_res jsonb;
  v_job_id uuid;
  v_part_res jsonb;
  v_stock_after numeric;
  v_claim_res jsonb;
  v_claim_id uuid;
  v_catalog jsonb;
  v_catalog_text text;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' AND is_active = true LIMIT 1;
  SELECT id, slug INTO v_bike_shop_id, v_bike_slug
  FROM public.shops
  WHERE shop_type = 'bike_parts' AND deleted_at IS NULL
  LIMIT 1;

  IF v_owner_id IS NULL OR v_bike_shop_id IS NULL THEN
    RAISE EXCEPTION 'Owner profile and bike shop must exist before running Stage 9 test';
  END IF;

  -- Create temporary test cashier assigned to bike shop
  INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at, created_at, updated_at, raw_app_meta_data, raw_user_meta_data, aud, role)
  VALUES (v_cashier_id, 'stage9_cashier@internal.furiousaxelon.local', 'x', now(), now(), now(), '{}'::jsonb, '{}'::jsonb, 'authenticated', 'authenticated');

  INSERT INTO public.profiles (id, username, full_name, role, is_active)
  VALUES (v_cashier_id, 'stage9_cashier', 'Stage 9 Cashier', 'cashier', true);

  INSERT INTO public.shop_members (shop_id, user_id) VALUES (v_bike_shop_id, v_cashier_id);

  -- As Owner AAL2: create a product with stock = 5 and buying_price = 300, retail_price = 550
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  SET LOCAL ROLE authenticated;

  SELECT (public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_bike_shop_id,
    'name', 'Stage9 Brake Pad',
    'product_type', 'standard',
    'variants', jsonb_build_array(
      jsonb_build_object('variant_name', 'Default', 'retail_price', 550, 'wholesale_price', 450, 'buying_price', 300, 'opening_stock', 5)
    )
  ))->>'product_id')::uuid INTO v_product_id;

  SELECT id INTO v_variant_id FROM public.product_variants WHERE product_id = v_product_id LIMIT 1;

  -- 1. Create repair job and add 2 parts -> stock drops 5 -> 3 via 'repair_part', authoritative retail price 550 used
  v_job_res := public.create_repair_job(jsonb_build_object(
    'shop_id', v_bike_shop_id,
    'customer_name', 'Test Rider',
    'bike_model', 'Yamaha R15',
    'problem', 'Front brake noise',
    'labor_charge', 200
  ));
  v_job_id := (v_job_res->>'id')::uuid;

  v_part_res := public.add_repair_job_part(v_bike_shop_id, v_job_id, v_variant_id, 2);
  IF (v_part_res->>'unit_price')::numeric <> 550 OR (v_part_res->>'total_amount')::numeric <> 1300 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Repair part pricing/total mismatch: %', v_part_res;
  END IF;

  SELECT stock_qty INTO v_stock_after FROM public.product_variants WHERE id = v_variant_id;
  IF v_stock_after <> 3 THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Expected stock_qty 3 after repair part, got %', v_stock_after;
  END IF;

  -- 2. Warranty claim: cashier can log claim but CANNOT update resolution status
  v_claim_res := public.create_warranty_claim(jsonb_build_object(
    'shop_id', v_bike_shop_id,
    'variant_id', v_variant_id,
    'customer_name', 'Test Rider',
    'issue', 'Cracked lining'
  ));
  v_claim_id := (v_claim_res->>'id')::uuid;

  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  v_blocked := false;
  BEGIN
    PERFORM public.update_warranty_claim(v_claim_id, 'replaced', 'Cashier attempt');
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Cashier was allowed to update warranty claim status';
  END IF;

  -- 3. Public catalog OFF -> anon gets NULL
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  UPDATE public.shops SET catalog_enabled = false WHERE id = v_bike_shop_id;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  SET LOCAL ROLE anon;

  v_catalog := public.get_public_catalog(v_bike_slug);
  IF v_catalog IS NOT NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Public catalog returned data while catalog_enabled = false';
  END IF;

  -- 4. Public catalog ON -> anon gets ONLY public showcase (no buying_price, no stock_qty)
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  SET LOCAL ROLE authenticated;
  UPDATE public.shops SET catalog_enabled = true WHERE id = v_bike_shop_id;

  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  SET LOCAL ROLE anon;

  v_catalog := public.get_public_catalog(v_bike_slug);
  IF v_catalog IS NULL THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Public catalog returned NULL when catalog_enabled = true';
  END IF;
  v_catalog_text := v_catalog::text;
  IF v_catalog_text LIKE '%buying_price%' OR v_catalog_text LIKE '%stock_qty%' THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Public catalog leaked cost or exact stock quantity!';
  END IF;

  -- Verify anon STILL cannot query any table directly
  v_blocked := false;
  BEGIN
    PERFORM count(*) FROM public.products;
  EXCEPTION WHEN insufficient_privilege THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: anon could SELECT directly from public.products';
  END IF;

  -- 5. Owner AAL1 cannot permanently delete or restore from recycle bin
  RESET ROLE;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SET LOCAL ROLE authenticated;

  v_blocked := false;
  BEGIN
    PERFORM public.permanently_delete_soft_deleted('products', v_product_id);
  EXCEPTION WHEN OTHERS THEN
    v_blocked := true;
  END;
  IF NOT v_blocked THEN
    RAISE EXCEPTION 'SECURITY FAILURE: Owner at AAL1 was allowed to permanently delete from recycle bin';
  END IF;

  RAISE NOTICE 'ALL STAGE 9 EXTRAS, PUBLIC CATALOG, REPAIR, WARRANTY & RECYCLE BIN SECURITY TESTS PASSED.';
END
$$;

ROLLBACK;
