-- ============================================================================
-- Migration: 0012_fix_repair_warranty_doc_numbers.sql
-- Fix: create_repair_job and create_warranty_claim called
-- private.next_shop_doc_number with 2 arguments; the helper takes
-- (shop_id, doc_type, label). Every repair job / warranty claim failed.
-- Logic, permissions and all security checks are otherwise unchanged.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_repair_job(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_customer_id uuid;
  v_customer_name text;
  v_customer_phone text;
  v_bike_model text;
  v_reg_no text;
  v_problem text;
  v_mechanic text;
  v_labor numeric(14, 2);
  v_note text;
  v_job_number text;
  v_job_id uuid;
BEGIN
  v_shop_id := (p_payload->>'shop_id')::uuid;
  IF v_shop_id IS NULL OR NOT private.has_shop_access(v_shop_id) THEN
    RAISE EXCEPTION 'Permission denied for shop repair job';
  END IF;

  v_problem := trim(COALESCE(p_payload->>'problem', ''));
  IF char_length(v_problem) = 0 THEN
    RAISE EXCEPTION 'Problem description is required';
  END IF;

  v_labor := ROUND(GREATEST(0, COALESCE((p_payload->>'labor_charge')::numeric, 0)), 2);
  v_customer_id := NULLIF(p_payload->>'customer_id', '')::uuid;
  v_bike_model := trim(COALESCE(p_payload->>'bike_model', ''));
  v_reg_no := trim(COALESCE(p_payload->>'registration_no', ''));
  v_mechanic := trim(COALESCE(p_payload->>'mechanic_name', ''));
  v_note := trim(COALESCE(p_payload->>'note', ''));

  IF v_customer_id IS NOT NULL THEN
    SELECT c.name, c.phone
    INTO v_customer_name, v_customer_phone
    FROM public.customers c
    WHERE c.id = v_customer_id AND c.deleted_at IS NULL;

    IF v_customer_name IS NULL THEN
      RAISE EXCEPTION 'Selected customer was not found';
    END IF;
  ELSE
    v_customer_name := COALESCE(NULLIF(trim(COALESCE(p_payload->>'customer_name', '')), ''), 'Walk-in');
    v_customer_phone := NULLIF(trim(COALESCE(p_payload->>'customer_phone', '')), '');
  END IF;

  v_job_number := private.next_shop_doc_number(v_shop_id, 'repair_job', 'REP');

  INSERT INTO public.repair_jobs (
    shop_id, job_number, customer_id, customer_name, customer_phone,
    bike_model, registration_no, problem, mechanic_name,
    labor_charge, parts_total, total_amount, status, note, created_by
  )
  VALUES (
    v_shop_id, v_job_number, v_customer_id, v_customer_name, v_customer_phone,
    v_bike_model, v_reg_no, v_problem, v_mechanic,
    v_labor, 0.00, v_labor, 'received', v_note, auth.uid()
  )
  RETURNING id INTO v_job_id;

  RETURN jsonb_build_object(
    'id', v_job_id,
    'job_number', v_job_number,
    'total_amount', v_labor
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.create_warranty_claim(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_variant_id uuid;
  v_sale_id uuid;
  v_customer_id uuid;
  v_customer_name text;
  v_customer_phone text;
  v_serial text;
  v_issue text;
  v_item_name text;
  v_claim_number text;
  v_claim_id uuid;
BEGIN
  v_shop_id := (p_payload->>'shop_id')::uuid;
  IF v_shop_id IS NULL OR NOT private.has_shop_access(v_shop_id) THEN
    RAISE EXCEPTION 'Permission denied for shop warranty claim';
  END IF;

  v_variant_id := (p_payload->>'variant_id')::uuid;
  v_sale_id := NULLIF(p_payload->>'sale_id', '')::uuid;
  v_customer_id := NULLIF(p_payload->>'customer_id', '')::uuid;
  v_serial := trim(COALESCE(p_payload->>'serial_number', ''));
  v_issue := trim(COALESCE(p_payload->>'issue', ''));

  IF v_variant_id IS NULL THEN
    RAISE EXCEPTION 'Product is required for warranty claim';
  END IF;
  IF char_length(v_issue) = 0 THEN
    RAISE EXCEPTION 'Issue description is required';
  END IF;

  SELECT CASE
    WHEN pv.variant_name = 'Default' THEN p.name
    ELSE p.name || ' (' || pv.variant_name || ')'
  END
  INTO v_item_name
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id AND p.shop_id = pv.shop_id
  WHERE pv.id = v_variant_id AND pv.shop_id = v_shop_id;

  IF v_item_name IS NULL THEN
    RAISE EXCEPTION 'Selected product does not belong to this shop';
  END IF;

  IF v_sale_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.sales s WHERE s.id = v_sale_id AND s.shop_id = v_shop_id
    ) THEN
      RAISE EXCEPTION 'Linked sale does not belong to this shop';
    END IF;
  END IF;

  IF v_customer_id IS NOT NULL THEN
    SELECT c.name, c.phone
    INTO v_customer_name, v_customer_phone
    FROM public.customers c
    WHERE c.id = v_customer_id AND c.deleted_at IS NULL;
  END IF;

  v_customer_name := COALESCE(
    v_customer_name,
    NULLIF(trim(COALESCE(p_payload->>'customer_name', '')), ''),
    'Walk-in'
  );
  v_customer_phone := COALESCE(
    v_customer_phone,
    NULLIF(trim(COALESCE(p_payload->>'customer_phone', '')), '')
  );

  v_claim_number := private.next_shop_doc_number(v_shop_id, 'warranty_claim', 'WRN');

  INSERT INTO public.warranty_claims (
    shop_id, claim_number, sale_id, customer_id, customer_name, customer_phone,
    variant_id, item_name, serial_number, issue, status, created_by
  )
  VALUES (
    v_shop_id, v_claim_number, v_sale_id, v_customer_id, v_customer_name, v_customer_phone,
    v_variant_id, v_item_name, v_serial, v_issue, 'received', auth.uid()
  )
  RETURNING id INTO v_claim_id;

  -- If matching serial exists in this shop, mark it in warranty status
  IF char_length(v_serial) > 0 THEN
    UPDATE public.serial_numbers
    SET status = 'warranty'
    WHERE shop_id = v_shop_id
      AND variant_id = v_variant_id
      AND lower(trim(serial_number)) = lower(v_serial);
  END IF;

  RETURN jsonb_build_object(
    'id', v_claim_id,
    'claim_number', v_claim_number
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_repair_job(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_warranty_claim(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_repair_job(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_warranty_claim(jsonb) TO authenticated;
