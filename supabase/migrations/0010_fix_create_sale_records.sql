-- ============================================================================
-- Migration: 0010_fix_create_sale_records.sql
-- Fix: create_sale referenced fields of PL/pgSQL RECORD variables (v_offer,
-- v_voucher) after they were set to NULL / never assigned, raising
-- "record ... is not assigned yet" on every sale without an offer or voucher.
-- Now uses plain uuid variables (v_offer_id, v_pay_voucher_id) for the IDs.
-- Logic, permissions and all security checks are otherwise unchanged.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_sale(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_customer_id uuid;
  v_client_uuid uuid;
  v_quotation_id uuid;
  v_existing record;
  v_role public.user_role;
  v_settings record;
  v_shop_vat numeric(6, 2);
  v_price_tier text;
  v_cust record;
  v_sale_date date;
  v_bill_disc_type text;
  v_bill_disc_val numeric(14, 2);
  v_bill_disc_amt numeric(14, 2) := 0.00;
  v_owner_override boolean;
  v_is_offline_sync boolean;
  v_needs_review boolean := false;
  v_review_notes text[] := '{}'::text[];
  v_invoice_number text;
  v_sale_id uuid;
  v_subtotal numeric(14, 2) := 0.00;
  v_offer_total numeric(14, 2) := 0.00;
  v_line_disc_total numeric(14, 2) := 0.00;
  v_after_line_discounts numeric(14, 2) := 0.00;
  v_taxable numeric(14, 2) := 0.00;
  v_vat_amount numeric(14, 2) := 0.00;
  v_grand_total numeric(14, 2) := 0.00;
  v_paid_total numeric(14, 2) := 0.00;
  v_due_amount numeric(14, 2) := 0.00;
  v_max_disc_pct numeric(6, 2);
  v_effective_disc_pct numeric(8, 4);
  v_item jsonb;
  v_var record;
  v_qty numeric(14, 3);
  v_unit_price numeric(14, 2);
  v_line_gross numeric(14, 2);
  v_offer record;
  v_offer_disc numeric(14, 2);
  v_disc_type text;
  v_disc_val numeric(14, 2);
  v_disc_amt numeric(14, 2);
  v_line_net numeric(14, 2);
  v_sale_item_id uuid;
  v_unit_cost numeric(14, 2);
  v_combo_comp record;
  v_comp_need numeric(14, 3);
  v_comp_cost numeric(14, 2);
  v_clean_serials text[];
  v_serial text;
  v_pay jsonb;
  v_pay_method text;
  v_pay_amount numeric(14, 2);
  v_pay_ref text;
  v_voucher_code text;
  v_voucher record;
  v_offer_id uuid;
  v_pay_voucher_id uuid;
  v_points_redeem integer;
  v_total_cust_due numeric(14, 2);
  v_points_earned integer := 0;
  v_quote_status text;
  v_auto_pay_method text;
  v_offline_ts timestamptz;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_customer_id := NULLIF(p_payload ->> 'customer_id', '')::uuid;
  v_client_uuid := COALESCE(NULLIF(p_payload ->> 'client_uuid', '')::uuid, gen_random_uuid());
  v_quotation_id := NULLIF(p_payload ->> 'quotation_id', '')::uuid;

  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'shop_id is required';
  END IF;

  IF NOT private.has_shop_access(v_shop_id) THEN
    RAISE EXCEPTION 'You do not have access to sell in this shop';
  END IF;

  -- Idempotency check (safe for retries & Stage 8 offline sync)
  SELECT id, invoice_number, grand_total, paid_amount, due_amount
  INTO v_existing
  FROM public.sales
  WHERE client_uuid = v_client_uuid AND shop_id = v_shop_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'sale_id', v_existing.id,
      'invoice_number', v_existing.invoice_number,
      'grand_total', v_existing.grand_total,
      'paid_amount', v_existing.paid_amount,
      'due_amount', v_existing.due_amount,
      'idempotent_hit', true
    );
  END IF;

  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Add at least one item to complete the sale';
  END IF;

  v_role := private.current_user_role();
  SELECT default_vat_percent INTO v_shop_vat FROM public.shops WHERE id = v_shop_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shop not found';
  END IF;

  SELECT manager_max_discount_percent, cashier_max_discount_percent,
         loyalty_enabled, loyalty_earn_per_100, loyalty_point_value
  INTO v_settings
  FROM public.app_settings
  WHERE singleton = true;

  v_price_tier := COALESCE(NULLIF(p_payload ->> 'price_tier', ''), 'retail');
  IF v_price_tier NOT IN ('retail', 'wholesale') THEN
    RAISE EXCEPTION 'Invalid price tier';
  END IF;

  IF v_customer_id IS NOT NULL THEN
    SELECT id, customer_type, credit_limit, loyalty_points
    INTO v_cust
    FROM public.customers
    WHERE id = v_customer_id AND deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Customer not found';
    END IF;
  END IF;

  -- Cashiers can only use wholesale tier if selected customer is wholesale
  IF v_role = 'cashier' AND v_price_tier = 'wholesale' THEN
    IF v_customer_id IS NULL OR v_cust.customer_type <> 'wholesale' THEN
      RAISE EXCEPTION 'Cashiers can only use wholesale pricing for wholesale customers';
    END IF;
  END IF;

  v_owner_override := COALESCE((p_payload ->> 'owner_override')::boolean, false);
  v_is_offline_sync := COALESCE((p_payload ->> 'is_offline_sync')::boolean, false);

  IF v_is_offline_sync THEN
    IF NULLIF(trim(COALESCE(p_payload ->> 'offline_created_at', '')), '') IS NULL THEN
      RAISE EXCEPTION 'Offline-synced sales must include a valid offline_created_at timestamp';
    END IF;
    v_offline_ts := (p_payload ->> 'offline_created_at')::timestamptz;
    IF v_offline_ts >= now() THEN
      RAISE EXCEPTION 'offline_created_at must be earlier than the current sync time';
    END IF;
    IF v_offline_ts < (now() - interval '3 days') THEN
      RAISE EXCEPTION 'Offline sync timestamp cannot be older than 3 days';
    END IF;
    v_sale_date := private.validate_business_date((v_offline_ts AT TIME ZONE 'Asia/Dhaka')::date, true);
    v_needs_review := true;
    v_review_notes := array_append(
      v_review_notes,
      'Offline-synced sale (created ' || to_char(v_offline_ts AT TIME ZONE 'Asia/Dhaka', 'YYYY-MM-DD HH24:MI') || ' BST)'
    );
  ELSE
    v_sale_date := private.validate_business_date(
      NULLIF(p_payload ->> 'sale_date', '')::date,
      false
    );
  END IF;

  v_bill_disc_type := COALESCE(NULLIF(p_payload ->> 'bill_discount_type', ''), 'none');
  v_bill_disc_val := COALESCE(NULLIF(p_payload ->> 'bill_discount_value', '')::numeric(14, 2), 0.00);
  IF v_bill_disc_type NOT IN ('none', 'percent', 'fixed') OR v_bill_disc_val < 0 THEN
    RAISE EXCEPTION 'Invalid bill discount';
  END IF;
  IF v_bill_disc_type = 'percent' AND v_bill_disc_val > 100 THEN
    RAISE EXCEPTION 'Discount percentage cannot exceed 100%%';
  END IF;

  IF v_quotation_id IS NOT NULL THEN
    SELECT status INTO v_quote_status
    FROM public.quotations
    WHERE id = v_quotation_id AND shop_id = v_shop_id AND deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Quotation not found in this shop';
    END IF;
    IF v_quote_status = 'cancelled' THEN
      RAISE EXCEPTION 'Cannot convert a cancelled quotation';
    END IF;
    IF v_quote_status = 'converted' THEN
      RAISE EXCEPTION 'This quotation has already been converted to a sale';
    END IF;
  END IF;

  v_invoice_number := private.next_shop_doc_number(v_shop_id, 'sale', 'INV');

  INSERT INTO public.sales (
    shop_id, customer_id, invoice_number, client_uuid, sale_date, price_tier,
    bill_discount_type, bill_discount_value, vat_percent, note, created_by
  )
  VALUES (
    v_shop_id, v_customer_id, v_invoice_number, v_client_uuid, v_sale_date, v_price_tier,
    v_bill_disc_type, v_bill_disc_val, v_shop_vat, COALESCE(p_payload ->> 'note', ''), auth.uid()
  )
  RETURNING id INTO v_sale_id;

  -- Process each line item
  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than 0';
    END IF;

    SELECT
      pv.id, pv.product_id, pv.variant_name, pv.retail_price, pv.wholesale_price, pv.stock_qty,
      p.name AS product_name, p.category_id, p.brand_id, p.product_type, p.track_serials, p.track_expiry,
      COALESCE(vc.buying_price, 0.00) AS buying_price
    INTO v_var
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    LEFT JOIN public.variant_costs vc ON vc.variant_id = pv.id
    WHERE pv.id = (v_item ->> 'variant_id')::uuid
      AND pv.shop_id = v_shop_id
      AND pv.deleted_at IS NULL
      AND p.deleted_at IS NULL
    FOR UPDATE OF pv;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant not found in this shop';
    END IF;

    -- Authoritative price strictly from database (NEVER client!)
    v_unit_price := CASE WHEN v_price_tier = 'wholesale' AND v_var.wholesale_price > 0
                         THEN v_var.wholesale_price
                         ELSE v_var.retail_price END;
    v_line_gross := round(v_qty * v_unit_price, 2);

    -- Find best active seasonal offer for this product
    v_offer_disc := 0.00;
    SELECT o.id, o.discount_type, o.discount_value,
      CASE
        WHEN o.discount_type = 'percent' THEN round(v_line_gross * o.discount_value / 100.0, 2)
        ELSE LEAST(v_line_gross, round(o.discount_value * v_qty, 2))
      END AS computed_disc
    INTO v_offer
    FROM public.offers o
    WHERE o.shop_id = v_shop_id
      AND o.deleted_at IS NULL
      AND o.is_active = true
      AND now() BETWEEN o.starts_at AND o.ends_at
      AND (
        o.scope_type = 'all'
        OR (o.scope_type = 'category' AND o.scope_id = v_var.category_id)
        OR (o.scope_type = 'brand' AND o.scope_id = v_var.brand_id)
        OR (o.scope_type = 'product' AND o.scope_id = v_var.product_id)
      )
    ORDER BY computed_disc DESC
    LIMIT 1;

    v_offer_id := NULL;
    IF FOUND AND v_offer.computed_disc > 0 THEN
      v_offer_disc := v_offer.computed_disc;
      v_offer_id := v_offer.id;
    END IF;

    -- Per-line manual discount
    v_disc_type := COALESCE(NULLIF(v_item ->> 'discount_type', ''), 'none');
    v_disc_val := COALESCE(NULLIF(v_item ->> 'discount_value', '')::numeric(14, 2), 0.00);
    IF v_disc_type NOT IN ('none', 'percent', 'fixed') OR v_disc_val < 0 THEN
      RAISE EXCEPTION 'Invalid line discount';
    END IF;
    IF v_disc_type = 'percent' AND v_disc_val > 100 THEN
      RAISE EXCEPTION 'Discount percentage cannot exceed 100%%';
    END IF;

    v_disc_amt := CASE
      WHEN v_disc_type = 'percent' THEN round((v_line_gross - v_offer_disc) * v_disc_val / 100.0, 2)
      WHEN v_disc_type = 'fixed' THEN LEAST(v_line_gross - v_offer_disc, v_disc_val)
      ELSE 0.00
    END;

    v_line_net := GREATEST(0.00, v_line_gross - v_offer_disc - v_disc_amt);

    -- Serial numbers validation for serial-tracked items
    v_clean_serials := ARRAY(
      SELECT trim(s)
      FROM jsonb_array_elements_text(COALESCE(v_item -> 'serial_numbers', '[]'::jsonb)) AS s
      WHERE char_length(trim(s)) > 0
    );

    IF v_var.track_serials THEN
      IF v_qty <> floor(v_qty) THEN
        RAISE EXCEPTION 'Serial-tracked products require a whole-number quantity';
      END IF;
      IF COALESCE(array_length(v_clean_serials, 1), 0) <> v_qty::integer THEN
        RAISE EXCEPTION 'Serial-tracked product requires exactly % serial number(s), got %',
          v_qty::integer, COALESCE(array_length(v_clean_serials, 1), 0);
      END IF;
      FOREACH v_serial IN ARRAY v_clean_serials
      LOOP
        UPDATE public.serial_numbers
        SET status = 'sold'
        WHERE shop_id = v_shop_id
          AND variant_id = v_var.id
          AND serial_number = v_serial
          AND status = 'in_stock';
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Serial number % is not available in stock', v_serial;
        END IF;
      END LOOP;
    END IF;

    -- Insert sale_items
    INSERT INTO public.sale_items (
      shop_id, sale_id, variant_id, product_name_snapshot, variant_name_snapshot,
      quantity, unit_price, offer_id, offer_discount, discount_type, discount_value,
      discount_amount, line_total, serial_numbers, created_by
    )
    VALUES (
      v_shop_id, v_sale_id, v_var.id, v_var.product_name, v_var.variant_name,
      v_qty, v_unit_price, v_offer_id, v_offer_disc, v_disc_type, v_disc_val,
      v_disc_amt, v_line_net, v_clean_serials, auth.uid()
    )
    RETURNING id INTO v_sale_item_id;

    -- Stock deduction & COGS snapshot
    IF v_var.product_type = 'combo' THEN
      v_unit_cost := 0.00;
      FOR v_combo_comp IN
        SELECT ci.component_variant_id, ci.quantity AS comp_qty, pv2.stock_qty AS comp_stock,
               p2.track_expiry AS comp_expiry, COALESCE(vc2.buying_price, 0.00) AS comp_buy
        FROM public.combo_items ci
        JOIN public.product_variants pv2 ON pv2.id = ci.component_variant_id
        JOIN public.products p2 ON p2.id = pv2.product_id
        LEFT JOIN public.variant_costs vc2 ON vc2.variant_id = pv2.id
        WHERE ci.combo_product_id = v_var.product_id AND ci.shop_id = v_shop_id
        FOR UPDATE OF pv2
      LOOP
        v_comp_need := round(v_qty * v_combo_comp.comp_qty, 3);
        IF v_combo_comp.comp_stock < v_comp_need THEN
          IF v_is_offline_sync THEN
            v_needs_review := true;
            v_review_notes := array_append(v_review_notes, 'Offline sync went negative on combo component');
          ELSE
            RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: -%)',
              v_combo_comp.comp_stock, v_comp_need;
          END IF;
        END IF;

        INSERT INTO public.stock_movements (
          shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
        )
        VALUES (
          v_shop_id, v_combo_comp.component_variant_id, 'sale', -v_comp_need, 'sale', v_sale_id,
          'Combo sale ' || v_invoice_number, auth.uid()
        );

        IF v_combo_comp.comp_expiry THEN
          PERFORM private.deduct_fefo_batches(v_shop_id, v_combo_comp.component_variant_id, v_comp_need);
        END IF;

        v_comp_cost := round(v_combo_comp.comp_qty * v_combo_comp.comp_buy, 2);
        v_unit_cost := v_unit_cost + v_comp_cost;
      END LOOP;
    ELSE
      v_unit_cost := v_var.buying_price;
      IF v_var.stock_qty < v_qty THEN
        IF v_is_offline_sync THEN
          v_needs_review := true;
          v_review_notes := array_append(v_review_notes, 'Offline sync went negative on ' || v_var.product_name);
        ELSE
          RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: -%)',
            v_var.stock_qty, v_qty;
        END IF;
      END IF;

      INSERT INTO public.stock_movements (
        shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
      )
      VALUES (
        v_shop_id, v_var.id, 'sale', -v_qty, 'sale', v_sale_id,
        'Sale ' || v_invoice_number, auth.uid()
      );

      IF v_var.track_expiry THEN
        PERFORM private.deduct_fefo_batches(v_shop_id, v_var.id, v_qty);
      END IF;
    END IF;

    -- Save restricted COGS snapshot at time of sale
    INSERT INTO public.sale_item_costs (
      shop_id, sale_id, sale_item_id, unit_cost, total_cost, created_by
    )
    VALUES (
      v_shop_id, v_sale_id, v_sale_item_id, v_unit_cost, round(v_qty * v_unit_cost, 2), auth.uid()
    );

    v_subtotal := v_subtotal + v_line_gross;
    v_offer_total := v_offer_total + v_offer_disc;
    v_line_disc_total := v_line_disc_total + v_disc_amt;
  END LOOP;

  v_after_line_discounts := GREATEST(0.00, v_subtotal - v_offer_total - v_line_disc_total);

  v_bill_disc_amt := CASE
    WHEN v_bill_disc_type = 'percent' THEN round(v_after_line_discounts * v_bill_disc_val / 100.0, 2)
    WHEN v_bill_disc_type = 'fixed' THEN LEAST(v_after_line_discounts, v_bill_disc_val)
    ELSE 0.00
  END;

  -- Enforce role-based manual discount limits (offers are automatic and not counted against manual cap)
  IF (v_subtotal - v_offer_total) > 0 AND (v_line_disc_total + v_bill_disc_amt) > 0 THEN
    v_effective_disc_pct := ((v_line_disc_total + v_bill_disc_amt) / (v_subtotal - v_offer_total)) * 100.0;
    IF v_role = 'cashier' THEN
      v_max_disc_pct := COALESCE(v_settings.cashier_max_discount_percent, 5.00);
      IF v_effective_disc_pct > v_max_disc_pct + 0.01 THEN
        RAISE EXCEPTION 'Discount exceeds your role limit (max: %)', v_max_disc_pct || '%';
      END IF;
    ELSIF v_role = 'manager' THEN
      v_max_disc_pct := COALESCE(v_settings.manager_max_discount_percent, 15.00);
      IF v_effective_disc_pct > v_max_disc_pct + 0.01 THEN
        RAISE EXCEPTION 'Discount exceeds your role limit (max: %)', v_max_disc_pct || '%';
      END IF;
    END IF;
  END IF;

  v_taxable := GREATEST(0.00, v_after_line_discounts - v_bill_disc_amt);
  v_vat_amount := round(v_taxable * v_shop_vat / 100.0, 2);
  v_grand_total := v_taxable + v_vat_amount;

  -- Auto-settle exact grand_total when invoked internally by exchange_sale
  v_auto_pay_method := NULLIF(p_payload ->> 'exchange_settle_method', '');
  IF v_auto_pay_method IS NOT NULL
     AND current_setting('app.exchange_sale_write', true) = 'true'
     AND v_grand_total > 0 THEN
    v_paid_total := v_grand_total;
    INSERT INTO public.sale_payments (
      shop_id, sale_id, payment_method, amount, reference_no, payment_date, created_by
    )
    VALUES (
      v_shop_id, v_sale_id, v_auto_pay_method, v_grand_total, 'EXCHANGE', v_sale_date, auth.uid()
    );
  ELSIF jsonb_typeof(p_payload -> 'payments') = 'array' THEN
    FOR v_pay IN SELECT * FROM jsonb_array_elements(p_payload -> 'payments')
    LOOP
      v_pay_method := COALESCE(NULLIF(v_pay ->> 'payment_method', ''), 'cash');
      v_pay_ref := COALESCE(trim(v_pay ->> 'reference_no'), '');
      v_points_redeem := 0;
      v_pay_voucher_id := NULL;

      IF v_pay_method = 'voucher' THEN
        v_voucher_code := upper(trim(COALESCE(v_pay ->> 'voucher_code', v_pay_ref)));
        SELECT id, remaining_amount, expires_at, is_active
        INTO v_voucher
        FROM public.gift_vouchers
        WHERE shop_id = v_shop_id
          AND upper(trim(code)) = v_voucher_code
          AND deleted_at IS NULL
        FOR UPDATE;

        IF NOT FOUND OR NOT v_voucher.is_active THEN
          RAISE EXCEPTION 'Gift voucher not found or inactive';
        END IF;
        IF v_voucher.expires_at IS NOT NULL AND v_voucher.expires_at < v_sale_date THEN
          RAISE EXCEPTION 'Gift voucher has expired';
        END IF;

        v_pay_amount := round(COALESCE(NULLIF(v_pay ->> 'amount', '')::numeric, v_voucher.remaining_amount), 2);
        IF v_pay_amount <= 0 OR v_pay_amount > v_voucher.remaining_amount THEN
          RAISE EXCEPTION 'Voucher amount exceeds remaining balance (%)', v_voucher.remaining_amount;
        END IF;

        PERFORM set_config('app.voucher_ledger_write', 'true', true);
        UPDATE public.gift_vouchers
        SET remaining_amount = remaining_amount - v_pay_amount
        WHERE id = v_voucher.id;
        v_pay_voucher_id := v_voucher.id;
        PERFORM set_config('app.voucher_ledger_write', 'false', true);

        v_pay_ref := v_voucher_code;
      ELSIF v_pay_method = 'loyalty' THEN
        IF v_customer_id IS NULL THEN
          RAISE EXCEPTION 'Select a customer to redeem loyalty points';
        END IF;
        IF NOT COALESCE(v_settings.loyalty_enabled, false) THEN
          RAISE EXCEPTION 'Loyalty program is currently turned off';
        END IF;
        v_points_redeem := COALESCE((v_pay ->> 'points_redeemed')::integer, 0);
        IF v_points_redeem <= 0 OR v_points_redeem > v_cust.loyalty_points THEN
          RAISE EXCEPTION 'Not enough loyalty points (available: %)', v_cust.loyalty_points;
        END IF;
        v_pay_amount := round(v_points_redeem * COALESCE(v_settings.loyalty_point_value, 1.00), 2);

        PERFORM set_config('app.loyalty_ledger_write', 'true', true);
        UPDATE public.customers
        SET loyalty_points = loyalty_points - v_points_redeem
        WHERE id = v_customer_id;
        PERFORM set_config('app.loyalty_ledger_write', 'false', true);
        v_cust.loyalty_points := v_cust.loyalty_points - v_points_redeem;
      ELSE
        v_pay_amount := round(COALESCE((v_pay ->> 'amount')::numeric, 0), 2);
        IF v_pay_amount <= 0 THEN
          RAISE EXCEPTION 'Payment amount must be greater than 0';
        END IF;
      END IF;

      v_paid_total := v_paid_total + v_pay_amount;

      INSERT INTO public.sale_payments (
        shop_id, sale_id, payment_method, amount, reference_no, voucher_id, points_redeemed, payment_date, created_by
      )
      VALUES (
        v_shop_id, v_sale_id, v_pay_method, v_pay_amount, v_pay_ref,
        v_pay_voucher_id, v_points_redeem, v_sale_date, auth.uid()
      );
    END LOOP;
  END IF;

  IF v_paid_total > v_grand_total THEN
    RAISE EXCEPTION 'Total payment (%) cannot exceed grand total (%)', v_paid_total, v_grand_total;
  END IF;

  v_due_amount := round(v_grand_total - v_paid_total, 2);

  -- Partial payment requires a selected customer and respects credit limit (owner aal2 can override)
  IF v_due_amount > 0 THEN
    IF v_customer_id IS NULL THEN
      RAISE EXCEPTION 'Select a customer for partial or credit sales';
    END IF;

    SELECT COALESCE(SUM(balance), 0.00) INTO v_total_cust_due
    FROM public.customer_shop_balances
    WHERE customer_id = v_customer_id;

    IF v_cust.credit_limit > 0 AND (v_total_cust_due + v_due_amount) > v_cust.credit_limit THEN
      IF NOT (v_owner_override AND private.is_owner_aal2()) THEN
        RAISE EXCEPTION 'Credit limit exceeded (limit: %, current due: %, new due: %)',
          v_cust.credit_limit, v_total_cust_due, v_due_amount;
      END IF;
    END IF;

    PERFORM set_config('app.customer_balance_write', 'true', true);
    INSERT INTO public.customer_shop_balances (customer_id, shop_id, balance)
    VALUES (v_customer_id, v_shop_id, v_due_amount)
    ON CONFLICT (customer_id, shop_id)
    DO UPDATE SET balance = public.customer_shop_balances.balance + EXCLUDED.balance;
    PERFORM set_config('app.customer_balance_write', 'false', true);
  END IF;

  -- Award loyalty points if enabled
  IF v_customer_id IS NOT NULL AND COALESCE(v_settings.loyalty_enabled, false)
     AND COALESCE(v_settings.loyalty_earn_per_100, 0) > 0 AND v_grand_total >= 100 THEN
    v_points_earned := floor((v_grand_total / 100.0) * v_settings.loyalty_earn_per_100)::integer;
    IF v_points_earned > 0 THEN
      PERFORM set_config('app.loyalty_ledger_write', 'true', true);
      UPDATE public.customers
      SET loyalty_points = loyalty_points + v_points_earned
      WHERE id = v_customer_id;
      PERFORM set_config('app.loyalty_ledger_write', 'false', true);
    END IF;
  END IF;

  UPDATE public.sales
  SET subtotal = v_subtotal,
      offer_discount_total = v_offer_total,
      line_discount_total = v_line_disc_total,
      bill_discount_amount = v_bill_disc_amt,
      vat_amount = v_vat_amount,
      grand_total = v_grand_total,
      paid_amount = v_paid_total,
      due_amount = v_due_amount,
      loyalty_points_earned = v_points_earned,
      needs_review = v_needs_review,
      review_note = array_to_string(v_review_notes, '; ')
  WHERE id = v_sale_id;

  -- Mark linked quotation as converted if provided
  IF v_quotation_id IS NOT NULL THEN
    UPDATE public.quotations
    SET status = 'converted',
        converted_sale_id = v_sale_id
    WHERE id = v_quotation_id AND shop_id = v_shop_id AND deleted_at IS NULL;
  END IF;

  RETURN jsonb_build_object(
    'sale_id', v_sale_id,
    'invoice_number', v_invoice_number,
    'grand_total', v_grand_total,
    'paid_amount', v_paid_total,
    'due_amount', v_due_amount,
    'idempotent_hit', false
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_sale(jsonb) TO authenticated;
