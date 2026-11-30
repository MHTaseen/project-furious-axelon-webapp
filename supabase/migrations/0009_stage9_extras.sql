-- ============================================================================
-- Stage 9 — Extras (Bike Repairs, Warranty Claims, Public Catalog, Recycle Bin)
-- Rules enforced:
--   - New migration file only (never edit applied migrations)
--   - Internal helpers in `private` schema; intentional RPCs in `public`
--   - Owner privileges ALWAYS require `private.is_owner_aal2()`
--   - Explicit least-privilege REVOKE/GRANT per table & function
--   - Composite (shop_id, id) FKs on every shop-scoped parent/child pair
--   - created_by & deleted_by reference public.profiles(id) ON DELETE SET NULL
--   - BEFORE INSERT triggers enforce created_by = auth.uid() & deleted_at IS NULL
--   - Public Online Catalog (`anon` ONLY on ONE safe RPC: get_public_catalog)
--     exposes ZERO buying prices, ZERO exact stock counts, ZERO sales/customers
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Bike Shop Repair / Service Jobs & Parts Used
-- ----------------------------------------------------------------------------

CREATE TABLE public.repair_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  job_number text NOT NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT 'Walk-in',
  customer_phone text,
  bike_model text NOT NULL DEFAULT '',
  registration_no text NOT NULL DEFAULT '',
  problem text NOT NULL,
  mechanic_name text NOT NULL DEFAULT '',
  labor_charge numeric(14, 2) NOT NULL DEFAULT 0.00,
  parts_total numeric(14, 2) NOT NULL DEFAULT 0.00,
  total_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'received',
  linked_sale_id uuid,
  note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT repair_jobs_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT repair_jobs_shop_number_unique UNIQUE (shop_id, job_number),
  CONSTRAINT repair_jobs_sale_same_shop_fk
    FOREIGN KEY (shop_id, linked_sale_id) REFERENCES public.sales (shop_id, id) ON DELETE SET NULL,
  CONSTRAINT repair_jobs_problem_not_empty CHECK (char_length(trim(problem)) >= 1),
  CONSTRAINT repair_jobs_labor_non_negative CHECK (labor_charge >= 0),
  CONSTRAINT repair_jobs_parts_non_negative CHECK (parts_total >= 0),
  CONSTRAINT repair_jobs_total_non_negative CHECK (total_amount >= 0),
  CONSTRAINT repair_jobs_status_valid CHECK (
    status IN ('received', 'in_progress', 'ready', 'delivered')
  )
);

CREATE INDEX repair_jobs_shop_created_idx
  ON public.repair_jobs (shop_id, created_at DESC) WHERE deleted_at IS NULL;

CREATE TABLE public.repair_job_parts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  repair_job_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  item_name text NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_price numeric(14, 2) NOT NULL,
  line_total numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT repair_job_parts_job_same_shop_fk
    FOREIGN KEY (shop_id, repair_job_id) REFERENCES public.repair_jobs (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT repair_job_parts_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT repair_job_parts_qty_positive CHECK (quantity > 0),
  CONSTRAINT repair_job_parts_price_non_negative CHECK (unit_price >= 0),
  CONSTRAINT repair_job_parts_total_non_negative CHECK (line_total >= 0)
);

CREATE INDEX repair_job_parts_job_idx ON public.repair_job_parts (repair_job_id);

-- ----------------------------------------------------------------------------
-- 2. Bike Shop Warranty Claims
-- ----------------------------------------------------------------------------

CREATE TABLE public.warranty_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  claim_number text NOT NULL,
  sale_id uuid,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL DEFAULT 'Walk-in',
  customer_phone text,
  variant_id uuid NOT NULL,
  item_name text NOT NULL,
  serial_number text NOT NULL DEFAULT '',
  issue text NOT NULL,
  status text NOT NULL DEFAULT 'received',
  resolution_note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT warranty_claims_shop_number_unique UNIQUE (shop_id, claim_number),
  CONSTRAINT warranty_claims_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT warranty_claims_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE SET NULL,
  CONSTRAINT warranty_claims_issue_not_empty CHECK (char_length(trim(issue)) >= 1),
  CONSTRAINT warranty_claims_status_valid CHECK (
    status IN ('received', 'sent_to_supplier', 'replaced', 'repaired', 'rejected', 'returned_to_customer')
  )
);

CREATE INDEX warranty_claims_shop_created_idx
  ON public.warranty_claims (shop_id, created_at DESC) WHERE deleted_at IS NULL;

-- Attach standard updated_at, audit, created_by & soft-delete insert guards
CREATE TRIGGER repair_jobs_updated_at
  BEFORE UPDATE ON public.repair_jobs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER repair_jobs_insert_created_by
  BEFORE INSERT ON public.repair_jobs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER repair_jobs_insert_not_deleted
  BEFORE INSERT ON public.repair_jobs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER repair_jobs_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.repair_jobs
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER repair_job_parts_insert_created_by
  BEFORE INSERT ON public.repair_job_parts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER repair_job_parts_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.repair_job_parts
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

CREATE TRIGGER warranty_claims_updated_at
  BEFORE UPDATE ON public.warranty_claims
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER warranty_claims_insert_created_by
  BEFORE INSERT ON public.warranty_claims
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER warranty_claims_insert_not_deleted
  BEFORE INSERT ON public.warranty_claims
  FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER warranty_claims_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.warranty_claims
  FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 3. Repair & Warranty RPCs
-- ----------------------------------------------------------------------------

-- 3.1 Create Repair Job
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

  v_job_number := private.next_shop_doc_number(v_shop_id, 'REP');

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

-- 3.2 Add Part from Shop Stock to Repair Job (authoritative DB retail_price + stock_movements ledger)
CREATE OR REPLACE FUNCTION public.add_repair_job_part(
  p_shop_id uuid,
  p_job_id uuid,
  p_variant_id uuid,
  p_quantity numeric
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job public.repair_jobs%ROWTYPE;
  v_var record;
  v_qty numeric(14, 3);
  v_unit_price numeric(14, 2);
  v_line_total numeric(14, 2);
  v_item_name text;
  v_parts_total numeric(14, 2);
  v_total numeric(14, 2);
  v_part_id uuid;
BEGIN
  IF p_shop_id IS NULL OR NOT private.has_shop_access(p_shop_id) THEN
    RAISE EXCEPTION 'Permission denied for shop repair job';
  END IF;

  v_qty := ROUND(COALESCE(p_quantity, 0), 3);
  IF v_qty <= 0 THEN
    RAISE EXCEPTION 'Part quantity must be greater than zero';
  END IF;

  SELECT * INTO v_job
  FROM public.repair_jobs
  WHERE id = p_job_id AND shop_id = p_shop_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repair job not found in this shop';
  END IF;

  IF v_job.status = 'delivered' THEN
    RAISE EXCEPTION 'Cannot add parts to an already delivered repair job';
  END IF;

  SELECT
    pv.id,
    pv.retail_price,
    pv.stock_qty,
    pv.variant_name,
    p.name AS product_name,
    p.product_type
  INTO v_var
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id AND p.shop_id = pv.shop_id
  WHERE pv.id = p_variant_id
    AND pv.shop_id = p_shop_id
    AND pv.deleted_at IS NULL
    AND p.deleted_at IS NULL
  FOR UPDATE OF pv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Selected part was not found in this shop';
  END IF;

  IF v_var.product_type <> 'combo' AND v_var.stock_qty < v_qty THEN
    RAISE EXCEPTION 'Not enough stock for %: only % available', v_var.product_name, v_var.stock_qty;
  END IF;

  v_unit_price := v_var.retail_price;
  v_line_total := ROUND(v_unit_price * v_qty, 2);
  v_item_name := CASE
    WHEN v_var.variant_name = 'Default' THEN v_var.product_name
    ELSE v_var.product_name || ' (' || v_var.variant_name || ')'
  END;

  INSERT INTO public.repair_job_parts (
    shop_id, repair_job_id, variant_id, item_name, quantity, unit_price, line_total, created_by
  )
  VALUES (
    p_shop_id, p_job_id, p_variant_id, v_item_name, v_qty, v_unit_price, v_line_total, auth.uid()
  )
  RETURNING id INTO v_part_id;

  -- Deduct stock through immutable ledger trigger
  INSERT INTO public.stock_movements (
    shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
  )
  VALUES (
    p_shop_id, p_variant_id, 'repair_part', -v_qty, 'repair_job', p_job_id,
    'Used in repair ' || v_job.job_number, auth.uid()
  );

  SELECT COALESCE(SUM(line_total), 0.00) INTO v_parts_total
  FROM public.repair_job_parts
  WHERE repair_job_id = p_job_id;

  v_total := ROUND(v_parts_total + v_job.labor_charge, 2);

  UPDATE public.repair_jobs
  SET parts_total = v_parts_total,
      total_amount = v_total
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'part_id', v_part_id,
    'unit_price', v_unit_price,
    'line_total', v_line_total,
    'parts_total', v_parts_total,
    'total_amount', v_total
  );
END;
$$;

-- 3.3 Update Repair Job Status / Labor / Mechanic
CREATE OR REPLACE FUNCTION public.update_repair_job(
  p_job_id uuid,
  p_status text,
  p_labor_charge numeric DEFAULT NULL,
  p_mechanic_name text DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_job public.repair_jobs%ROWTYPE;
  v_next_labor numeric(14, 2);
  v_next_total numeric(14, 2);
BEGIN
  SELECT * INTO v_job
  FROM public.repair_jobs
  WHERE id = p_job_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Repair job not found';
  END IF;

  IF NOT private.has_shop_access(v_job.shop_id) THEN
    RAISE EXCEPTION 'Permission denied for shop repair job';
  END IF;

  IF p_status NOT IN ('received', 'in_progress', 'ready', 'delivered') THEN
    RAISE EXCEPTION 'Invalid repair job status';
  END IF;

  v_next_labor := COALESCE(ROUND(GREATEST(0, p_labor_charge), 2), v_job.labor_charge);
  v_next_total := ROUND(v_job.parts_total + v_next_labor, 2);

  UPDATE public.repair_jobs
  SET status = p_status,
      labor_charge = v_next_labor,
      total_amount = v_next_total,
      mechanic_name = COALESCE(trim(p_mechanic_name), mechanic_name),
      note = COALESCE(trim(p_note), note)
  WHERE id = p_job_id;

  RETURN jsonb_build_object(
    'id', p_job_id,
    'status', p_status,
    'labor_charge', v_next_labor,
    'total_amount', v_next_total
  );
END;
$$;

-- 3.4 Create Warranty Claim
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

  v_claim_number := private.next_shop_doc_number(v_shop_id, 'WRN');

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

-- 3.5 Update Warranty Claim Status (Owner aal2 or assigned Shop Manager ONLY)
CREATE OR REPLACE FUNCTION public.update_warranty_claim(
  p_claim_id uuid,
  p_status text,
  p_resolution_note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_claim public.warranty_claims%ROWTYPE;
BEGIN
  SELECT * INTO v_claim
  FROM public.warranty_claims
  WHERE id = p_claim_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Warranty claim not found';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_claim.shop_id) THEN
    RAISE EXCEPTION 'Manager or Owner permission is required to update warranty claims';
  END IF;

  IF p_status NOT IN ('received', 'sent_to_supplier', 'replaced', 'repaired', 'rejected', 'returned_to_customer') THEN
    RAISE EXCEPTION 'Invalid warranty claim status';
  END IF;

  UPDATE public.warranty_claims
  SET status = p_status,
      resolution_note = trim(COALESCE(p_resolution_note, ''))
  WHERE id = p_claim_id;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Public Online Catalog RPC (ONLY `anon`-callable object in entire database!)
--    Returns strictly public showcase data when shops.catalog_enabled = true.
--    NEVER returns buying/cost prices, exact stock quantities, sales, or staff.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_public_catalog(p_shop_slug text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop record;
  v_items jsonb;
BEGIN
  IF p_shop_slug IS NULL OR char_length(trim(p_shop_slug)) = 0 THEN
    RETURN NULL;
  END IF;

  SELECT s.id, s.name, s.slug, s.shop_type, s.phone, s.address, s.accent_color
  INTO v_shop
  FROM public.shops s
  WHERE s.slug = lower(trim(p_shop_slug))
    AND s.catalog_enabled = true
    AND s.is_active = true
    AND s.deleted_at IS NULL
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'product_id', p.id,
        'name', p.name,
        'description', p.description,
        'part_number', p.part_number,
        'category_name', COALESCE(c.name, ''),
        'brand_name', COALESCE(b.name, ''),
        'photo_url', COALESCE(p.photo_urls[1], NULL),
        'variants', COALESCE(
          (
            SELECT jsonb_agg(
              jsonb_build_object(
                'id', pv.id,
                'variant_name', pv.variant_name,
                'retail_price', pv.retail_price,
                'in_stock', (p.product_type = 'combo' OR pv.stock_qty > 0)
              )
              ORDER BY pv.retail_price ASC, pv.variant_name ASC
            )
            FROM public.product_variants pv
            WHERE pv.product_id = p.id
              AND pv.shop_id = v_shop.id
              AND pv.is_active = true
              AND pv.deleted_at IS NULL
          ),
          '[]'::jsonb
        )
      )
      ORDER BY p.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id AND c.shop_id = p.shop_id
  LEFT JOIN public.brands b ON b.id = p.brand_id AND b.shop_id = p.shop_id
  WHERE p.shop_id = v_shop.id
    AND p.is_active = true
    AND p.deleted_at IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.product_variants pv2
      WHERE pv2.product_id = p.id
        AND pv2.shop_id = v_shop.id
        AND pv2.is_active = true
        AND pv2.deleted_at IS NULL
    );

  RETURN jsonb_build_object(
    'shop', jsonb_build_object(
      'name', v_shop.name,
      'slug', v_shop.slug,
      'shop_type', v_shop.shop_type,
      'phone', v_shop.phone,
      'address', v_shop.address,
      'accent_color', v_shop.accent_color
    ),
    'items', v_items
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Owner Recycle Bin RPCs (OWNER AAL2 ONLY)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.restore_supplier(p_supplier_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to restore suppliers';
  END IF;

  UPDATE public.suppliers
  SET deleted_at = NULL,
      deleted_by = NULL,
      is_active = true
  WHERE id = p_supplier_id
    AND deleted_at IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_customer(p_customer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to restore customers';
  END IF;

  UPDATE public.customers
  SET deleted_at = NULL,
      deleted_by = NULL,
      is_active = true
  WHERE id = p_customer_id
    AND deleted_at IS NOT NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.permanently_delete_soft_deleted(
  p_table text,
  p_record_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required for permanent deletion';
  END IF;

  IF p_table = 'products' THEN
    DELETE FROM public.products WHERE id = p_record_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
  ELSIF p_table = 'suppliers' THEN
    DELETE FROM public.suppliers WHERE id = p_record_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
  ELSIF p_table = 'customers' THEN
    DELETE FROM public.customers WHERE id = p_record_id AND deleted_at IS NOT NULL;
    GET DIAGNOSTICS v_deleted = ROW_COUNT;
  ELSE
    RAISE EXCEPTION 'Permanent deletion is not supported for table %', p_table;
  END IF;

  IF v_deleted = 0 THEN
    RAISE EXCEPTION 'Soft-deleted record not found in recycle bin';
  END IF;
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. RLS Policies & Explicit Least-Privilege Grants
-- ----------------------------------------------------------------------------

ALTER TABLE public.repair_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.repair_job_parts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.warranty_claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY repair_jobs_select_shop ON public.repair_jobs FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));

CREATE POLICY repair_job_parts_select_shop ON public.repair_job_parts FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

CREATE POLICY warranty_claims_select_shop ON public.warranty_claims FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));

-- Tables: SELECT-only for authenticated, ZERO grants for anon/PUBLIC
REVOKE ALL ON
  public.repair_jobs,
  public.repair_job_parts,
  public.warranty_claims
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON
  public.repair_jobs,
  public.repair_job_parts,
  public.warranty_claims
TO authenticated;

GRANT ALL ON
  public.repair_jobs,
  public.repair_job_parts,
  public.warranty_claims
TO service_role;

-- Schema USAGE for anon so PostgREST can call public.get_public_catalog(text) ONLY
-- (anon still has ZERO table privileges and ZERO execute privileges on any other function)
GRANT USAGE ON SCHEMA public TO anon;

-- Explicit per-function REVOKE then minimal GRANT
REVOKE EXECUTE ON FUNCTION public.create_repair_job(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.add_repair_job_part(uuid, uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_repair_job(uuid, text, numeric, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_warranty_claim(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_warranty_claim(uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_public_catalog(text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restore_supplier(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restore_customer(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.permanently_delete_soft_deleted(text, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_repair_job(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_repair_job_part(uuid, uuid, uuid, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_repair_job(uuid, text, numeric, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_warranty_claim(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_warranty_claim(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_public_catalog(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_supplier(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_customer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.permanently_delete_soft_deleted(text, uuid) TO authenticated;
