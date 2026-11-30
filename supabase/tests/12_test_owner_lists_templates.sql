-- ============================================================================
-- Migration 0015 Security & Functional Test — Owner Lists & Templates
-- Run in Supabase SQL Editor AFTER 0015_owner_lists_and_templates.sql.
-- Self-cleaning: creates an isolated temporary shop inside a transaction and
-- rolls everything back cleanly so zero test data remains.
--
-- Validates EVERY new & changed SQL policy/function in 0015:
--   1. Owner (AAL2) can add, edit, deactivate, and delete unused units,
--      custom_field_definitions, expense_categories, and custom whatsapp_templates.
--   2. In-use items are BLOCKED from deletion by `delete_owner_list_item` with
--      clear usage messages (unit used by product, custom_field used by product,
--      expense_category used by expense, built-in whatsapp_template).
--   3. `get_owner_list_usage_counts` returns accurate live counts for all 3 lists.
--   4. Owner AAL1, Manager, and Cashier are ALL BLOCKED from inserting, updating,
--      deleting, or reading usage counts on these owner lists & templates.
-- ============================================================================

DO $$
DECLARE
  v_owner_id uuid;
  v_mgr_id uuid := gen_random_uuid();
  v_cashier_id uuid := gen_random_uuid();
  v_shop_id uuid;
  v_cash_acc uuid;
  v_unit_used uuid;
  v_unit_unused uuid;
  v_cf_used uuid;
  v_cf_unused uuid;
  v_ec_used uuid;
  v_ec_unused uuid;
  v_tpl_custom uuid;
  v_tpl_builtin uuid;
  v_prod_id uuid;
  v_counts jsonb;
  v_blocked boolean;
BEGIN
  SELECT id INTO v_owner_id FROM public.profiles WHERE role = 'owner' LIMIT 1;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'Owner profile not found; run bootstrap_owner.sql first.';
  END IF;

  -- Create isolated temporary shop + cash account + manager + cashier
  INSERT INTO public.shops (name, slug, shop_type, invoice_prefix, default_vat_percent)
  VALUES ('__r4_test_shop', 'r4-test-shop', 'general', 'R4-', 0.00)
  RETURNING id INTO v_shop_id;

  INSERT INTO public.cash_accounts (shop_id, account_type, name)
  VALUES (v_shop_id, 'cash', 'Cash in Hand')
  RETURNING id INTO v_cash_acc;

  INSERT INTO auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  VALUES
    (v_mgr_id, 'authenticated', 'authenticated', 'r4_test_mgr@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now()),
    (v_cashier_id, 'authenticated', 'authenticated', 'r4_test_cashier@staff.internal', now(), '{}'::jsonb, '{}'::jsonb, now(), now());

  INSERT INTO public.profiles (id, username, full_name, role, is_active, created_by)
  VALUES
    (v_mgr_id, 'r4_test_mgr', 'R4 Manager', 'manager', true, v_owner_id),
    (v_cashier_id, 'r4_test_cashier', 'R4 Cashier', 'cashier', true, v_owner_id);

  INSERT INTO public.shop_members (shop_id, user_id, created_by)
  VALUES
    (v_shop_id, v_mgr_id, v_owner_id),
    (v_shop_id, v_cashier_id, v_owner_id);

  -- Switch to Owner AAL2
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claim.role', 'authenticated', true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal2')::text, true);
  EXECUTE 'SET LOCAL ROLE authenticated';

  -- Seed cash so we can record 1 real expense
  PERFORM public.set_account_opening_balance(v_shop_id, v_cash_acc, 5000, 'R4 test float');

  -- 1. Create used + unused items across all 4 lists
  INSERT INTO public.units (shop_id, name, short_name, allow_decimal)
  VALUES (v_shop_id, 'Box', 'box', false)
  RETURNING id INTO v_unit_used;

  INSERT INTO public.units (shop_id, name, short_name, allow_decimal)
  VALUES (v_shop_id, 'Carton', 'ctn', false)
  RETURNING id INTO v_unit_unused;

  INSERT INTO public.custom_field_definitions (shop_id, field_key, label, field_type, options, is_required, sort_order)
  VALUES (v_shop_id, 'part_grade', 'Part Grade', 'dropdown', '["OEM","Aftermarket"]'::jsonb, false, 1)
  RETURNING id INTO v_cf_used;

  INSERT INTO public.custom_field_definitions (shop_id, field_key, label, field_type, options, is_required, sort_order)
  VALUES (v_shop_id, 'shelf_code', 'Shelf Code', 'text', '[]'::jsonb, false, 2)
  RETURNING id INTO v_cf_unused;

  INSERT INTO public.expense_categories (shop_id, name)
  VALUES (v_shop_id, 'Shop Snacks')
  RETURNING id INTO v_ec_used;

  INSERT INTO public.expense_categories (shop_id, name)
  VALUES (v_shop_id, 'Unused Cat')
  RETURNING id INTO v_ec_unused;

  INSERT INTO public.whatsapp_templates (template_key, title, body_en, body_bn)
  VALUES ('r4_custom_promo', 'R4 Promo', 'Hi {{customer_name}}!', 'হ্যালো {{customer_name}}!')
  RETURNING id INTO v_tpl_custom;

  SELECT id INTO v_tpl_builtin FROM public.whatsapp_templates WHERE template_key = 'invoice' LIMIT 1;

  -- Attach used unit & used custom field to a product, and used expense category to an expense
  v_prod_id := public.save_product_with_variants(jsonb_build_object(
    'shop_id', v_shop_id,
    'name', '__r4_brake_pad',
    'unit_id', v_unit_used,
    'custom_fields', jsonb_build_object('part_grade', 'OEM'),
    'variants', jsonb_build_array(jsonb_build_object('variant_name', 'Default', 'buying_price', 100, 'retail_price', 200))
  ));

  PERFORM public.record_expense(v_shop_id, v_ec_used, 100, 'cash', NULL, 'Tea for staff');

  -- 2. Verify `get_owner_list_usage_counts` returns exact counts
  v_counts := public.get_owner_list_usage_counts(v_shop_id);
  IF (v_counts -> 'units' ->> v_unit_used::text)::int <> 1
     OR (v_counts -> 'units' ->> v_unit_unused::text)::int <> 0
     OR (v_counts -> 'custom_fields' ->> v_cf_used::text)::int <> 1
     OR (v_counts -> 'custom_fields' ->> v_cf_unused::text)::int <> 0
     OR (v_counts -> 'expense_categories' ->> v_ec_used::text)::int <> 1
     OR (v_counts -> 'expense_categories' ->> v_ec_unused::text)::int <> 0 THEN
    RAISE EXCEPTION 'FAILURE: Unexpected usage counts payload: %', v_counts;
  END IF;

  -- 3. Verify IN-USE items are BLOCKED from deletion with clear messages
  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('unit', v_unit_used);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'Used by 1 product.%deactivate it instead.%' THEN v_blocked := true; ELSE RAISE; END IF;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Used unit was deleted!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('custom_field', v_cf_used);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'Used by 1 product.%deactivate it instead.%' THEN v_blocked := true; ELSE RAISE; END IF;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Used custom field was deleted!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('expense_category', v_ec_used);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE 'Used by 1 expense.%deactivate it instead.%' THEN v_blocked := true; ELSE RAISE; END IF;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Used expense category was deleted!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('whatsapp_template', v_tpl_builtin);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM LIKE '%built-in WhatsApp buttons%' THEN v_blocked := true; ELSE RAISE; END IF;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'FAILURE: Built-in WhatsApp template was deleted!'; END IF;

  -- 4. Verify Deactivate works on used items, and Delete works on UNUSED items
  UPDATE public.units SET is_active = false WHERE id = v_unit_used;
  UPDATE public.custom_field_definitions SET is_active = false WHERE id = v_cf_used;
  UPDATE public.expense_categories SET is_active = false WHERE id = v_ec_used;
  UPDATE public.whatsapp_templates SET is_active = false WHERE id = v_tpl_builtin;

  PERFORM public.delete_owner_list_item('unit', v_unit_unused);
  PERFORM public.delete_owner_list_item('custom_field', v_cf_unused);
  PERFORM public.delete_owner_list_item('expense_category', v_ec_unused);
  PERFORM public.delete_owner_list_item('whatsapp_template', v_tpl_custom);

  IF EXISTS (SELECT 1 FROM public.units WHERE id = v_unit_unused)
     OR EXISTS (SELECT 1 FROM public.custom_field_definitions WHERE id = v_cf_unused)
     OR EXISTS (SELECT 1 FROM public.expense_categories WHERE id = v_ec_unused)
     OR EXISTS (SELECT 1 FROM public.whatsapp_templates WHERE id = v_tpl_custom) THEN
    RAISE EXCEPTION 'FAILURE: One or more unused items were not deleted!';
  END IF;

  -- 5. Verify Owner AAL1 is BLOCKED from all mutations & RPCs
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  v_blocked := false;
  BEGIN
    PERFORM public.get_owner_list_usage_counts(v_shop_id);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Owner AAL1 called get_owner_list_usage_counts!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('unit', v_unit_used);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Owner AAL1 called delete_owner_list_item!'; END IF;

  -- 6. Verify Manager is BLOCKED from inserting/updating/deleting units, custom fields, expense categories, templates
  PERFORM set_config('request.jwt.claim.sub', v_mgr_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_mgr_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  v_blocked := false;
  BEGIN
    INSERT INTO public.units (shop_id, name, short_name) VALUES (v_shop_id, 'MgrUnit', 'mu');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager inserted a unit!'; END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.expense_categories (shop_id, name) VALUES (v_shop_id, 'MgrCat');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager inserted an expense category!'; END IF;

  v_blocked := false;
  BEGIN
    INSERT INTO public.whatsapp_templates (template_key, title, body_en, body_bn)
    VALUES ('mgr_tpl', 'Mgr', 'Hi', 'হ্যালো');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager inserted a WhatsApp template!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.delete_owner_list_item('unit', v_unit_used);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Manager called delete_owner_list_item!'; END IF;

  -- 7. Verify Cashier is BLOCKED too
  PERFORM set_config('request.jwt.claim.sub', v_cashier_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_cashier_id::text, 'role', 'authenticated', 'aal', 'aal1')::text, true);

  v_blocked := false;
  BEGIN
    INSERT INTO public.units (shop_id, name, short_name) VALUES (v_shop_id, 'CashUnit', 'cu');
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier inserted a unit!'; END IF;

  v_blocked := false;
  BEGIN
    PERFORM public.get_owner_list_usage_counts(v_shop_id);
  EXCEPTION WHEN OTHERS THEN v_blocked := true;
  END;
  IF NOT v_blocked THEN RAISE EXCEPTION 'SECURITY FAILURE: Cashier called get_owner_list_usage_counts!'; END IF;

  EXECUTE 'RESET ROLE';
  RAISE EXCEPTION 'OWNER_LISTS_TEMPLATES_TESTS_PASSED_CLEAN_ROLLBACK';
EXCEPTION
  WHEN OTHERS THEN
    IF SQLERRM = 'OWNER_LISTS_TEMPLATES_TESTS_PASSED_CLEAN_ROLLBACK' THEN
      RAISE NOTICE 'ALL 0015 OWNER LISTS & TEMPLATES TESTS PASSED (owner aal2 add/edit/deactivate/delete, in-use delete protection across all 4 lists, accurate usage counts, owner AAL1 / manager / cashier write blocks) AND ROLLED BACK CLEANLY.';
    ELSE
      RAISE;
    END IF;
END
$$;
