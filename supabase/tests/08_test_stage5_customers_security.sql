-- ============================================================================
-- Stage 5 Security & Business Rule Verification (Section 11.2)
-- Run in Supabase SQL Editor AFTER 0007_stage5_customers_whatsapp.sql.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_shop_a uuid;
  v_shop_b uuid;
  v_cashier_id uuid := gen_random_uuid();
  v_prod_a uuid;
  v_var_a uuid;
  v_cust_id uuid;
  v_sale_res jsonb;
  v_sale_id uuid;
  v_plan_id uuid;
  v_inst_id uuid;
  v_bal numeric;
  v_cnt integer;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  SELECT id INTO v_shop_a FROM public.shops WHERE slug = 'bike-parts' LIMIT 1;
  SELECT id INTO v_shop_b FROM public.shops WHERE slug = 'clothing' LIMIT 1;
  IF v_owner_id IS NULL OR v_shop_a IS NULL OR v_shop_b IS NULL THEN
    RAISE EXCEPTION 'Run bootstrap_owner.sql and migrations 0001-0007 first.';
  END IF;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES (v_cashier_id, 'authenticated', 'authenticated', 'stage5_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());
  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES (v_cashier_id, 'stage5_test_cashier', 'Stage5 Cashier', 'cashier', true, v_owner_id);
  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES (v_shop_a, v_cashier_id, v_owner_id);

  -- Owner aal2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  UPDATE public.shops SET default_vat_percent = 0.00 WHERE id = v_shop_a;
  v_prod_a := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_a, 'name', '__s5_tire',
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 500, 'retail_price', 1000, 'opening_stock', 5))
  ));
  SELECT id INTO v_var_a FROM public.product_variants WHERE product_id = v_prod_a LIMIT 1;

  INSERT INTO public.customers (name, phone, credit_limit, birthday)
  VALUES ('__s5_cust', '+8801733333333', 2000, (now() AT TIME ZONE 'Asia/Dhaka')::date)
  RETURNING id INTO v_cust_id;

  -- Create credit sale (1000 total, 200 paid -> 800 due)
  v_sale_res := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_a, 'customer_id', v_cust_id,
    'items', jsonb_build_array(jsonb_build_object('variant_id', v_var_a, 'quantity', 1)),
    'payments', jsonb_build_array(jsonb_build_object('payment_method', 'cash', 'amount', 200))
  ));
  v_sale_id := (v_sale_res ->> 'sale_id')::uuid;

  -- 1. Collect due 300 -> balance becomes 500; overpayment (600) MUST FAIL
  PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 300, 'bkash', NULL, v_sale_id, 'TRX5', 'partial');
  SELECT balance INTO v_bal FROM public.customer_shop_balances WHERE customer_id = v_cust_id AND shop_id = v_shop_a;
  IF v_bal <> 500 THEN
    RAISE EXCEPTION 'FAILURE: Expected customer due=500, got %', v_bal;
  END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 600, 'cash');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Customer overpayment succeeded!'; END IF;

  -- 2. Cannot delete customer with due balance
  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_customer(v_cust_id);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Deleted customer with due balance!'; END IF;

  -- 3. Create EMI plan (1000 total, 200 down, 2 monthly installments of 400) & pay first installment
  v_plan_id := public.create_installment_plan(jsonb_build_object(
    'shop_id', v_shop_a, 'customer_id', v_cust_id, 'sale_id', v_sale_id,
    'total_amount', 1000, 'down_payment', 200, 'num_installments', 2, 'frequency', 'monthly'
  ));
  SELECT id INTO v_inst_id FROM public.installments WHERE plan_id = v_plan_id AND installment_no = 1;
  PERFORM public.pay_installment(v_shop_a, v_inst_id, 400, 'cash');

  -- 3b. Owner aal2 CAN backdate customer payment, CANNOT set future date
  PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 2));
  v_blocked := false;
  BEGIN
    PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Owner was allowed to set a future payment date!'; END IF;

  -- 4. Cashier security checks: CANNOT edit whatsapp_templates, CANNOT create EMI plan, CANNOT delete customer, CANNOT backdate/future-date payments
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  UPDATE public.whatsapp_templates SET body_en = 'hacked' WHERE template_key = 'due_reminder';
  SELECT count(*) INTO v_cnt FROM public.whatsapp_templates WHERE body_en = 'hacked';
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier updated whatsapp_templates!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.create_installment_plan(jsonb_build_object(
      'shop_id', v_shop_a, 'customer_id', v_cust_id, 'total_amount', 500, 'down_payment', 0, 'num_installments', 2
    ));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier created installment plan!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.soft_delete_customer(v_cust_id);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier deleted customer!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.collect_customer_payment(v_shop_a, v_cust_id, 50, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date - 1));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier was allowed to backdate customer payment!'; END IF;

  v_blocked := false;
  BEGIN
    SELECT id INTO v_inst_id FROM public.installments WHERE plan_id = v_plan_id AND installment_no = 2;
    PERFORM public.pay_installment(v_shop_a, v_inst_id, 100, 'cash', ((now() AT TIME ZONE 'Asia/Dhaka')::date + 1));
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier was allowed to future-date installment payment!'; END IF;

  -- 5. Owner at aal1 sees 0 whatsapp_templates & installment_plans
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  SELECT (SELECT count(*) FROM public.whatsapp_templates) + (SELECT count(*) FROM public.installment_plans) INTO v_cnt;
  IF v_cnt <> 0 THEN RAISE EXCEPTION 'SECURITY FAILURE: aal1 owner read Stage 5 rows!'; END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'STAGE5_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'STAGE5_SECURITY_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL STAGE 5 CUSTOMERS, EMI & WHATSAPP SECURITY TESTS PASSED AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
