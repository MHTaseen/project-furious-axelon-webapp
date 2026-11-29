-- ============================================================================
-- Stage 2 — Products, Variants, Barcodes, Stock Ledger & Cost Isolation
-- Migration: 0003_stage2_products.sql
--
-- Security invariants:
-- 1. Internal RLS helper (`private.is_shop_manager_or_owner`) lives in `private`.
-- 2. Owner privileges ALWAYS require `private.is_owner_aal2()`.
-- 3. Buying/cost prices (`variant_costs` and `price_history` where
--    `price_type = 'buying'`) are hidden from cashiers AT THE DATABASE LEVEL.
-- 4. Cross-shop integrity is enforced at the database level via composite
--    `(shop_id, id)` unique constraints and composite foreign keys on EVERY
--    shop-scoped parent/child relationship.
-- 5. Stock quantity (`product_variants.stock_qty`) and `stock_batches` can ONLY
--    change through the immutable `stock_movements` ledger / RPCs (blocked on
--    both INSERT and UPDATE via triggers + column/table grants).
-- 6. Audit forgery prevention: `BEFORE INSERT` triggers force `created_by :=
--    auth.uid()` (when non-null) and `deleted_at := NULL, deleted_by := NULL`.
-- 7. `adjust_stock` blocks negative adjustments that would drop stock below 0,
--    and requires exact serial count when `track_serials = true`.
-- 8. Explicit REVOKE then minimal GRANT on every table, column, and function;
--    ZERO grants to `anon` or `PUBLIC`.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- ----------------------------------------------------------------------------
-- 1. New Private RLS Helper
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.is_shop_manager_or_owner(p_shop_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    private.is_owner_aal2()
    OR (
      private.current_user_role() = 'manager'::public.user_role
      AND private.has_shop_access(p_shop_id)
    );
$$;

REVOKE EXECUTE ON FUNCTION private.is_shop_manager_or_owner(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_shop_manager_or_owner(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 2. Master Catalog Tables (Categories, Brands, Units, Custom Fields)
-- ----------------------------------------------------------------------------

-- 2.1 Categories (with optional same-shop parent_id for sub-categories)
CREATE TABLE public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  parent_id uuid,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT categories_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT categories_parent_same_shop_fk
    FOREIGN KEY (shop_id, parent_id) REFERENCES public.categories (shop_id, id),
  CONSTRAINT categories_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT categories_no_self_parent CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX categories_shop_idx ON public.categories (shop_id) WHERE deleted_at IS NULL;
CREATE INDEX categories_parent_idx ON public.categories (parent_id);
CREATE UNIQUE INDEX categories_unique_name_idx
  ON public.categories (
    shop_id,
    COALESCE(parent_id, '00000000-0000-0000-0000-000000000000'::uuid),
    lower(trim(name))
  )
  WHERE deleted_at IS NULL;

-- 2.2 Brands
CREATE TABLE public.brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT brands_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT brands_name_not_empty CHECK (char_length(trim(name)) >= 1)
);

CREATE INDEX brands_shop_idx ON public.brands (shop_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX brands_unique_name_idx
  ON public.brands (shop_id, lower(trim(name)))
  WHERE deleted_at IS NULL;

-- 2.3 Units (pieces, pairs, sets, dozens, meters, liters, kg + custom)
CREATE TABLE public.units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  short_name text NOT NULL,
  allow_decimal boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT units_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT units_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT units_short_not_empty CHECK (char_length(trim(short_name)) >= 1)
);

CREATE INDEX units_shop_idx ON public.units (shop_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX units_unique_name_idx
  ON public.units (shop_id, lower(trim(name)))
  WHERE deleted_at IS NULL;

-- 2.4 Custom Field Definitions per Shop
CREATE TABLE public.custom_field_definitions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  field_key text NOT NULL,
  label text NOT NULL,
  field_type text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  is_required boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT custom_field_key_format CHECK (field_key ~ '^[a-z][a-z0-9_]{1,40}$'),
  CONSTRAINT custom_field_label_not_empty CHECK (char_length(trim(label)) >= 1),
  CONSTRAINT custom_field_type_valid CHECK (
    field_type IN ('text', 'alphanumeric', 'number', 'decimal', 'date', 'boolean', 'dropdown')
  )
);

CREATE INDEX custom_field_defs_shop_idx
  ON public.custom_field_definitions (shop_id, sort_order)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX custom_field_defs_unique_key_idx
  ON public.custom_field_definitions (shop_id, field_key)
  WHERE deleted_at IS NULL;

-- ----------------------------------------------------------------------------
-- 3. Products, Variants, Restricted Costs, Combos, Expiry, Serials & Ledger
--    Every child enforces same-shop integrity via composite FKs.
-- ----------------------------------------------------------------------------

-- 3.1 Products
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category_id uuid,
  brand_id uuid,
  unit_id uuid,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  product_type text NOT NULL DEFAULT 'standard',
  track_serials boolean NOT NULL DEFAULT false,
  track_expiry boolean NOT NULL DEFAULT false,
  part_number text,
  compatible_models text[] NOT NULL DEFAULT '{}'::text[],
  warranty_months integer,
  photo_urls text[] NOT NULL DEFAULT '{}'::text[],
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  low_stock_alert numeric(14, 3) NOT NULL DEFAULT 5.000,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT products_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT products_category_same_shop_fk
    FOREIGN KEY (shop_id, category_id) REFERENCES public.categories (shop_id, id),
  CONSTRAINT products_brand_same_shop_fk
    FOREIGN KEY (shop_id, brand_id) REFERENCES public.brands (shop_id, id),
  CONSTRAINT products_unit_same_shop_fk
    FOREIGN KEY (shop_id, unit_id) REFERENCES public.units (shop_id, id),
  CONSTRAINT products_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT products_type_valid CHECK (product_type IN ('standard', 'combo')),
  CONSTRAINT products_warranty_non_negative CHECK (warranty_months IS NULL OR warranty_months >= 0),
  CONSTRAINT products_low_stock_non_negative CHECK (low_stock_alert >= 0)
);

CREATE INDEX products_shop_idx ON public.products (shop_id) WHERE deleted_at IS NULL;
CREATE INDEX products_category_idx ON public.products (category_id);
CREATE INDEX products_brand_idx ON public.products (brand_id);
CREATE INDEX products_unit_idx ON public.products (unit_id);
CREATE INDEX products_name_trgm_idx
  ON public.products USING gin (name extensions.gin_trgm_ops);
CREATE INDEX products_part_number_trgm_idx
  ON public.products USING gin (part_number extensions.gin_trgm_ops);
CREATE INDEX products_compatible_models_gin_idx
  ON public.products USING gin (compatible_models);

-- 3.2 Product Variants (every product has at least 1 variant internally)
CREATE TABLE public.product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  product_id uuid NOT NULL,
  variant_name text NOT NULL DEFAULT 'Default',
  sku text,
  barcode text,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  retail_price numeric(14, 2) NOT NULL DEFAULT 0.00,
  wholesale_price numeric(14, 2) NOT NULL DEFAULT 0.00,
  stock_qty numeric(14, 3) NOT NULL DEFAULT 0.000,
  low_stock_alert numeric(14, 3),
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT product_variants_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT product_variants_product_same_shop_fk
    FOREIGN KEY (shop_id, product_id) REFERENCES public.products (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT product_variants_name_not_empty CHECK (char_length(trim(variant_name)) >= 1),
  CONSTRAINT product_variants_retail_non_negative CHECK (retail_price >= 0),
  CONSTRAINT product_variants_wholesale_non_negative CHECK (wholesale_price >= 0),
  CONSTRAINT product_variants_low_stock_non_negative CHECK (
    low_stock_alert IS NULL OR low_stock_alert >= 0
  )
);

CREATE INDEX product_variants_shop_idx
  ON public.product_variants (shop_id) WHERE deleted_at IS NULL;
CREATE INDEX product_variants_product_idx
  ON public.product_variants (product_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX product_variants_unique_barcode_idx
  ON public.product_variants (shop_id, barcode)
  WHERE barcode IS NOT NULL AND char_length(trim(barcode)) > 0 AND deleted_at IS NULL;
CREATE UNIQUE INDEX product_variants_unique_sku_idx
  ON public.product_variants (shop_id, lower(trim(sku)))
  WHERE sku IS NOT NULL AND char_length(trim(sku)) > 0 AND deleted_at IS NULL;
CREATE INDEX product_variants_barcode_trgm_idx
  ON public.product_variants USING gin (barcode extensions.gin_trgm_ops);
CREATE INDEX product_variants_sku_trgm_idx
  ON public.product_variants USING gin (sku extensions.gin_trgm_ops);

-- 3.3 Variant Costs (STRICTLY RESTRICTED: Owner aal2 + Shop Manager ONLY — NEVER Cashiers)
CREATE TABLE public.variant_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL UNIQUE,
  buying_price numeric(14, 2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT variant_costs_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT variant_costs_buying_non_negative CHECK (buying_price >= 0)
);

CREATE INDEX variant_costs_shop_idx ON public.variant_costs (shop_id);

-- 3.4 Combo / Bundle Component Items (both combo product AND component variant in same shop)
CREATE TABLE public.combo_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  combo_product_id uuid NOT NULL,
  component_variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT combo_items_product_same_shop_fk
    FOREIGN KEY (shop_id, combo_product_id) REFERENCES public.products (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT combo_items_component_same_shop_fk
    FOREIGN KEY (shop_id, component_variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT combo_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT combo_items_unique UNIQUE (combo_product_id, component_variant_id)
);

CREATE INDEX combo_items_shop_idx ON public.combo_items (shop_id);
CREATE INDEX combo_items_combo_idx ON public.combo_items (combo_product_id);
CREATE INDEX combo_items_component_idx ON public.combo_items (component_variant_id);

-- 3.5 Stock Batches (Expiry Date Tracking & FEFO — written ONLY via ledger/RPCs)
CREATE TABLE public.stock_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  batch_code text NOT NULL DEFAULT '',
  expiry_date date NOT NULL,
  qty_remaining numeric(14, 3) NOT NULL DEFAULT 0.000,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT stock_batches_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT stock_batches_qty_non_negative CHECK (qty_remaining >= 0)
);

CREATE INDEX stock_batches_fefo_idx
  ON public.stock_batches (shop_id, variant_id, expiry_date ASC)
  WHERE qty_remaining > 0;

-- 3.6 Serial Numbers (Optional per product, e.g. batteries, helmets)
CREATE TABLE public.serial_numbers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  serial_number text NOT NULL,
  status text NOT NULL DEFAULT 'in_stock',
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT serial_numbers_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT serial_numbers_not_empty CHECK (char_length(trim(serial_number)) >= 1),
  CONSTRAINT serial_numbers_status_valid CHECK (
    status IN ('in_stock', 'sold', 'returned', 'damaged', 'warranty')
  )
);

CREATE UNIQUE INDEX serial_numbers_unique_idx
  ON public.serial_numbers (shop_id, lower(trim(serial_number)));
CREATE INDEX serial_numbers_variant_idx ON public.serial_numbers (variant_id, status);
CREATE INDEX serial_numbers_trgm_idx
  ON public.serial_numbers USING gin (serial_number extensions.gin_trgm_ops);

-- 3.7 Immutable Stock Movement Ledger (ONLY source of stock_qty changes)
CREATE TABLE public.stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  movement_type text NOT NULL,
  qty_change numeric(14, 3) NOT NULL,
  qty_after numeric(14, 3) NOT NULL DEFAULT 0.000,
  reference_type text,
  reference_id uuid,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT stock_movements_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT stock_movements_type_valid CHECK (
    movement_type IN (
      'opening',
      'purchase',
      'sale',
      'sale_return',
      'purchase_return',
      'adjustment',
      'damage',
      'transfer_in',
      'transfer_out',
      'stock_count',
      'repair_part'
    )
  ),
  CONSTRAINT stock_movements_qty_nonzero CHECK (qty_change <> 0)
);

CREATE INDEX stock_movements_shop_created_idx
  ON public.stock_movements (shop_id, created_at DESC);
CREATE INDEX stock_movements_variant_created_idx
  ON public.stock_movements (variant_id, created_at DESC);

-- 3.8 Automatic Price History (buying price rows hidden from cashiers via RLS)
CREATE TABLE public.price_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  price_type text NOT NULL,
  old_price numeric(14, 2),
  new_price numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id),
  CONSTRAINT price_history_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT price_history_type_valid CHECK (price_type IN ('buying', 'retail', 'wholesale')),
  CONSTRAINT price_history_new_non_negative CHECK (new_price >= 0)
);

CREATE INDEX price_history_variant_created_idx
  ON public.price_history (variant_id, created_at DESC);
CREATE INDEX price_history_shop_idx ON public.price_history (shop_id);

-- ----------------------------------------------------------------------------
-- 4. Audit Forgery, Stock Ledger, Immutability & Price History Triggers
-- ----------------------------------------------------------------------------

-- 4.1 Prevent created_by forgery on INSERT (reusable for ALL future tables)
CREATE OR REPLACE FUNCTION public.enforce_insert_created_by()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF auth.uid() IS NOT NULL THEN
    NEW.created_by := auth.uid();
  END IF;
  RETURN NEW;
END;
$$;

-- 4.2 Force deleted_at and deleted_by to NULL on INSERT (reusable for ALL future tables)
CREATE OR REPLACE FUNCTION public.enforce_insert_not_deleted()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.deleted_at := NULL;
  NEW.deleted_by := NULL;
  RETURN NEW;
END;
$$;

-- 4.3 Block ledger bypass on BOTH INSERT (non-zero stock_qty) AND UPDATE of stock_qty
CREATE OR REPLACE FUNCTION public.enforce_variant_stock_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.stock_qty IS DISTINCT FROM 0
       AND current_setting('app.stock_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Direct non-zero stock_qty on INSERT is forbidden; record opening stock via stock_movements';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.stock_qty IS DISTINCT FROM OLD.stock_qty
       AND current_setting('app.stock_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Direct updates to stock_qty are forbidden; write to stock_movements ledger instead';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER product_variants_enforce_stock_ledger
  BEFORE INSERT OR UPDATE ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_variant_stock_ledger();

-- 4.4 Block direct client writes to stock_batches.qty_remaining outside ledger RPCs
CREATE OR REPLACE FUNCTION public.enforce_stock_batch_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.stock_ledger_write', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'stock_batches can only be modified through authorized stock RPCs';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER stock_batches_enforce_ledger
  BEFORE INSERT OR UPDATE ON public.stock_batches
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_stock_batch_ledger();

-- 4.5 Immutable stock_movements ledger (append-only)
CREATE OR REPLACE FUNCTION public.prevent_stock_movements_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'stock_movements ledger rows are immutable and cannot be edited or deleted';
END;
$$;

CREATE TRIGGER stock_movements_immutable
  BEFORE UPDATE OR DELETE ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_stock_movements_mutation();

-- 4.6 Apply every stock_movements insert atomically to product_variants.stock_qty
CREATE OR REPLACE FUNCTION public.apply_stock_movement_to_variant()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_qty numeric(14, 3);
  v_variant_shop uuid;
  v_next_qty numeric(14, 3);
BEGIN
  SELECT stock_qty, shop_id
  INTO v_current_qty, v_variant_shop
  FROM public.product_variants
  WHERE id = NEW.variant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant % not found for stock movement', NEW.variant_id;
  END IF;

  IF v_variant_shop <> NEW.shop_id THEN
    RAISE EXCEPTION 'Stock movement shop_id does not match variant shop_id';
  END IF;

  v_next_qty := v_current_qty + NEW.qty_change;
  NEW.qty_after := v_next_qty;

  PERFORM set_config('app.stock_ledger_write', 'true', true);
  UPDATE public.product_variants
  SET stock_qty = v_next_qty
  WHERE id = NEW.variant_id;
  PERFORM set_config('app.stock_ledger_write', 'false', true);

  RETURN NEW;
END;
$$;

CREATE TRIGGER stock_movements_apply_to_variant
  BEFORE INSERT ON public.stock_movements
  FOR EACH ROW
  EXECUTE FUNCTION public.apply_stock_movement_to_variant();

-- 4.7 Automatic Price History Triggers
CREATE OR REPLACE FUNCTION public.record_variant_price_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.price_history (shop_id, variant_id, price_type, old_price, new_price, created_by)
    VALUES
      (NEW.shop_id, NEW.id, 'retail', NULL, NEW.retail_price, COALESCE(auth.uid(), NEW.created_by)),
      (NEW.shop_id, NEW.id, 'wholesale', NULL, NEW.wholesale_price, COALESCE(auth.uid(), NEW.created_by));
    RETURN NEW;
  END IF;

  IF NEW.retail_price IS DISTINCT FROM OLD.retail_price THEN
    INSERT INTO public.price_history (shop_id, variant_id, price_type, old_price, new_price, created_by)
    VALUES (NEW.shop_id, NEW.id, 'retail', OLD.retail_price, NEW.retail_price, auth.uid());
  END IF;

  IF NEW.wholesale_price IS DISTINCT FROM OLD.wholesale_price THEN
    INSERT INTO public.price_history (shop_id, variant_id, price_type, old_price, new_price, created_by)
    VALUES (NEW.shop_id, NEW.id, 'wholesale', OLD.wholesale_price, NEW.wholesale_price, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER product_variants_price_history
  AFTER INSERT OR UPDATE OF retail_price, wholesale_price ON public.product_variants
  FOR EACH ROW
  EXECUTE FUNCTION public.record_variant_price_history();

CREATE OR REPLACE FUNCTION public.record_buying_price_history()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.price_history (shop_id, variant_id, price_type, old_price, new_price, created_by)
    VALUES (NEW.shop_id, NEW.variant_id, 'buying', NULL, NEW.buying_price, COALESCE(auth.uid(), NEW.created_by));
    RETURN NEW;
  END IF;

  IF NEW.buying_price IS DISTINCT FROM OLD.buying_price THEN
    INSERT INTO public.price_history (shop_id, variant_id, price_type, old_price, new_price, created_by)
    VALUES (NEW.shop_id, NEW.variant_id, 'buying', OLD.buying_price, NEW.buying_price, auth.uid());
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER variant_costs_price_history
  AFTER INSERT OR UPDATE OF buying_price ON public.variant_costs
  FOR EACH ROW
  EXECUTE FUNCTION public.record_buying_price_history();

-- 4.8 Attach created_by / not-deleted / updated_at / audit_log triggers to all Stage 2 tables
CREATE TRIGGER categories_enforce_created_by
  BEFORE INSERT ON public.categories FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER categories_enforce_not_deleted
  BEFORE INSERT ON public.categories FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER brands_enforce_created_by
  BEFORE INSERT ON public.brands FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER brands_enforce_not_deleted
  BEFORE INSERT ON public.brands FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER units_enforce_created_by
  BEFORE INSERT ON public.units FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER units_enforce_not_deleted
  BEFORE INSERT ON public.units FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER custom_field_defs_enforce_created_by
  BEFORE INSERT ON public.custom_field_definitions FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER custom_field_defs_enforce_not_deleted
  BEFORE INSERT ON public.custom_field_definitions FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER products_enforce_created_by
  BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER products_enforce_not_deleted
  BEFORE INSERT ON public.products FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER product_variants_enforce_created_by
  BEFORE INSERT ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER product_variants_enforce_not_deleted
  BEFORE INSERT ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER variant_costs_enforce_created_by
  BEFORE INSERT ON public.variant_costs FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER combo_items_enforce_created_by
  BEFORE INSERT ON public.combo_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_batches_enforce_created_by
  BEFORE INSERT ON public.stock_batches FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER serial_numbers_enforce_created_by
  BEFORE INSERT ON public.serial_numbers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_movements_enforce_created_by
  BEFORE INSERT ON public.stock_movements FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER price_history_enforce_created_by
  BEFORE INSERT ON public.price_history FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER categories_set_updated_at
  BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER brands_set_updated_at
  BEFORE UPDATE ON public.brands FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER units_set_updated_at
  BEFORE UPDATE ON public.units FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER custom_field_defs_set_updated_at
  BEFORE UPDATE ON public.custom_field_definitions FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER products_set_updated_at
  BEFORE UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER product_variants_set_updated_at
  BEFORE UPDATE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER variant_costs_set_updated_at
  BEFORE UPDATE ON public.variant_costs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER combo_items_set_updated_at
  BEFORE UPDATE ON public.combo_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_batches_set_updated_at
  BEFORE UPDATE ON public.stock_batches FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER serial_numbers_set_updated_at
  BEFORE UPDATE ON public.serial_numbers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER categories_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.categories FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER brands_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.brands FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER units_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.units FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER custom_field_defs_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.custom_field_definitions FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER products_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.products FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER product_variants_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.product_variants FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER variant_costs_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.variant_costs FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER combo_items_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.combo_items FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER stock_batches_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.stock_batches FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER serial_numbers_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.serial_numbers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- Revoke EXECUTE on all trigger functions from PUBLIC, anon, authenticated
REVOKE EXECUTE ON FUNCTION public.enforce_insert_created_by() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_insert_not_deleted() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_variant_stock_ledger() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enforce_stock_batch_ledger() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prevent_stock_movements_mutation() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_stock_movement_to_variant() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_variant_price_history() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_buying_price_history() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 5. Intentional Public RPCs (Atomic Product Save, Stock Adjust, Bulk Import, Soft Delete, Summary)
-- ----------------------------------------------------------------------------

-- 5.1 Atomic Create/Update Product + Variants + Costs + Combos + Opening Stock
CREATE OR REPLACE FUNCTION public.save_product_with_variants(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_product_id uuid;
  v_is_update boolean;
  v_track_serials boolean;
  v_variant jsonb;
  v_variant_id uuid;
  v_opening_qty numeric(14, 3);
  v_buying_price numeric(14, 2);
  v_retail_price numeric(14, 2);
  v_wholesale_price numeric(14, 2);
  v_barcode text;
  v_sku text;
  v_combo jsonb;
  v_expiry_date date;
  v_batch_code text;
  v_serial text;
  v_clean_serials text[];
  v_kept_variant_ids uuid[] := '{}'::uuid[];
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'shop_id is required';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can save products';
  END IF;

  IF jsonb_typeof(p_payload -> 'variants') <> 'array'
     OR jsonb_array_length(p_payload -> 'variants') < 1 THEN
    RAISE EXCEPTION 'A product must have at least one variant';
  END IF;

  v_product_id := NULLIF(p_payload ->> 'id', '')::uuid;
  v_is_update := v_product_id IS NOT NULL;
  v_track_serials := COALESCE((p_payload ->> 'track_serials')::boolean, false);

  IF v_is_update THEN
    UPDATE public.products
    SET category_id = NULLIF(p_payload ->> 'category_id', '')::uuid,
        brand_id = NULLIF(p_payload ->> 'brand_id', '')::uuid,
        unit_id = NULLIF(p_payload ->> 'unit_id', '')::uuid,
        name = trim(p_payload ->> 'name'),
        description = COALESCE(p_payload ->> 'description', ''),
        notes = COALESCE(p_payload ->> 'notes', ''),
        product_type = COALESCE(NULLIF(p_payload ->> 'product_type', ''), 'standard'),
        track_serials = v_track_serials,
        track_expiry = COALESCE((p_payload ->> 'track_expiry')::boolean, false),
        part_number = NULLIF(trim(COALESCE(p_payload ->> 'part_number', '')), ''),
        compatible_models = COALESCE(
          ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload -> 'compatible_models', '[]'::jsonb))),
          '{}'::text[]
        ),
        warranty_months = NULLIF(p_payload ->> 'warranty_months', '')::integer,
        photo_urls = COALESCE(
          ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload -> 'photo_urls', '[]'::jsonb))),
          '{}'::text[]
        ),
        custom_fields = COALESCE(p_payload -> 'custom_fields', '{}'::jsonb),
        low_stock_alert = COALESCE(NULLIF(p_payload ->> 'low_stock_alert', '')::numeric(14, 3), 5.000),
        is_active = COALESCE((p_payload ->> 'is_active')::boolean, true)
    WHERE id = v_product_id
      AND shop_id = v_shop_id
      AND deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product not found in this shop';
    END IF;
  ELSE
    INSERT INTO public.products (
      shop_id, category_id, brand_id, unit_id, name, description, notes,
      product_type, track_serials, track_expiry, part_number, compatible_models,
      warranty_months, photo_urls, custom_fields, low_stock_alert, is_active, created_by
    )
    VALUES (
      v_shop_id,
      NULLIF(p_payload ->> 'category_id', '')::uuid,
      NULLIF(p_payload ->> 'brand_id', '')::uuid,
      NULLIF(p_payload ->> 'unit_id', '')::uuid,
      trim(p_payload ->> 'name'),
      COALESCE(p_payload ->> 'description', ''),
      COALESCE(p_payload ->> 'notes', ''),
      COALESCE(NULLIF(p_payload ->> 'product_type', ''), 'standard'),
      v_track_serials,
      COALESCE((p_payload ->> 'track_expiry')::boolean, false),
      NULLIF(trim(COALESCE(p_payload ->> 'part_number', '')), ''),
      COALESCE(
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload -> 'compatible_models', '[]'::jsonb))),
        '{}'::text[]
      ),
      NULLIF(p_payload ->> 'warranty_months', '')::integer,
      COALESCE(
        ARRAY(SELECT jsonb_array_elements_text(COALESCE(p_payload -> 'photo_urls', '[]'::jsonb))),
        '{}'::text[]
      ),
      COALESCE(p_payload -> 'custom_fields', '{}'::jsonb),
      COALESCE(NULLIF(p_payload ->> 'low_stock_alert', '')::numeric(14, 3), 5.000),
      COALESCE((p_payload ->> 'is_active')::boolean, true),
      auth.uid()
    )
    RETURNING id INTO v_product_id;
  END IF;

  -- Upsert each variant + its restricted buying cost + optional opening stock
  FOR v_variant IN SELECT * FROM jsonb_array_elements(p_payload -> 'variants')
  LOOP
    v_variant_id := NULLIF(v_variant ->> 'id', '')::uuid;
    v_retail_price := COALESCE(NULLIF(v_variant ->> 'retail_price', '')::numeric(14, 2), 0.00);
    v_wholesale_price := COALESCE(NULLIF(v_variant ->> 'wholesale_price', '')::numeric(14, 2), 0.00);
    v_buying_price := COALESCE(NULLIF(v_variant ->> 'buying_price', '')::numeric(14, 2), 0.00);
    v_barcode := NULLIF(trim(COALESCE(v_variant ->> 'barcode', '')), '');
    v_sku := NULLIF(trim(COALESCE(v_variant ->> 'sku', '')), '');

    IF v_retail_price < 0 OR v_wholesale_price < 0 OR v_buying_price < 0 THEN
      RAISE EXCEPTION 'Prices cannot be negative';
    END IF;

    IF v_variant_id IS NOT NULL THEN
      UPDATE public.product_variants
      SET variant_name = COALESCE(NULLIF(trim(v_variant ->> 'variant_name'), ''), 'Default'),
          sku = v_sku,
          barcode = v_barcode,
          attributes = COALESCE(v_variant -> 'attributes', '{}'::jsonb),
          retail_price = v_retail_price,
          wholesale_price = v_wholesale_price,
          low_stock_alert = NULLIF(v_variant ->> 'low_stock_alert', '')::numeric(14, 3),
          is_active = COALESCE((v_variant ->> 'is_active')::boolean, true)
      WHERE id = v_variant_id
        AND product_id = v_product_id
        AND shop_id = v_shop_id
        AND deleted_at IS NULL;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Variant not found on this product';
      END IF;
    ELSE
      INSERT INTO public.product_variants (
        shop_id, product_id, variant_name, sku, barcode, attributes,
        retail_price, wholesale_price, low_stock_alert, is_active, created_by
      )
      VALUES (
        v_shop_id,
        v_product_id,
        COALESCE(NULLIF(trim(v_variant ->> 'variant_name'), ''), 'Default'),
        v_sku,
        v_barcode,
        COALESCE(v_variant -> 'attributes', '{}'::jsonb),
        v_retail_price,
        v_wholesale_price,
        NULLIF(v_variant ->> 'low_stock_alert', '')::numeric(14, 3),
        COALESCE((v_variant ->> 'is_active')::boolean, true),
        auth.uid()
      )
      RETURNING id INTO v_variant_id;

      -- Optional opening stock for newly created variant (written through stock_movements ledger!)
      v_opening_qty := COALESCE(NULLIF(v_variant ->> 'opening_stock', '')::numeric(14, 3), 0.000);
      IF v_opening_qty < 0 THEN
        RAISE EXCEPTION 'Opening stock cannot be negative';
      END IF;

      IF v_opening_qty > 0 THEN
        -- Enforce serial count when product tracks serial numbers
        v_clean_serials := ARRAY(
          SELECT trim(s)
          FROM jsonb_array_elements_text(COALESCE(v_variant -> 'serial_numbers', '[]'::jsonb)) AS s
          WHERE char_length(trim(s)) > 0
        );
        IF v_track_serials THEN
          IF v_opening_qty <> floor(v_opening_qty) THEN
            RAISE EXCEPTION 'Serial-tracked products require a whole-number opening stock quantity';
          END IF;
          IF COALESCE(array_length(v_clean_serials, 1), 0) <> v_opening_qty::integer THEN
            RAISE EXCEPTION 'Serial-tracked product requires exactly % serial number(s), got %',
              v_opening_qty::integer, COALESCE(array_length(v_clean_serials, 1), 0);
          END IF;
        END IF;

        INSERT INTO public.stock_movements (
          shop_id, variant_id, movement_type, qty_change, note, created_by
        )
        VALUES (
          v_shop_id, v_variant_id, 'opening', v_opening_qty, 'Opening stock', auth.uid()
        );

        v_expiry_date := NULLIF(v_variant ->> 'expiry_date', '')::date;
        v_batch_code := COALESCE(trim(v_variant ->> 'batch_code'), '');
        IF v_expiry_date IS NOT NULL THEN
          PERFORM set_config('app.stock_ledger_write', 'true', true);
          INSERT INTO public.stock_batches (
            shop_id, variant_id, batch_code, expiry_date, qty_remaining, created_by
          )
          VALUES (
            v_shop_id, v_variant_id, v_batch_code, v_expiry_date, v_opening_qty, auth.uid()
          );
          PERFORM set_config('app.stock_ledger_write', 'false', true);
        END IF;

        IF COALESCE(array_length(v_clean_serials, 1), 0) > 0 THEN
          FOREACH v_serial IN ARRAY v_clean_serials
          LOOP
            INSERT INTO public.serial_numbers (shop_id, variant_id, serial_number, status, created_by)
            VALUES (v_shop_id, v_variant_id, v_serial, 'in_stock', auth.uid());
          END LOOP;
        END IF;
      END IF;
    END IF;

    v_kept_variant_ids := array_append(v_kept_variant_ids, v_variant_id);

    INSERT INTO public.variant_costs (shop_id, variant_id, buying_price, created_by)
    VALUES (v_shop_id, v_variant_id, v_buying_price, auth.uid())
    ON CONFLICT (variant_id) DO UPDATE
      SET buying_price = EXCLUDED.buying_price;
  END LOOP;

  -- If editing a combo product, sync combo_items
  IF COALESCE(NULLIF(p_payload ->> 'product_type', ''), 'standard') = 'combo' THEN
    DELETE FROM public.combo_items WHERE combo_product_id = v_product_id AND shop_id = v_shop_id;
    IF jsonb_typeof(p_payload -> 'combo_items') = 'array' THEN
      FOR v_combo IN SELECT * FROM jsonb_array_elements(p_payload -> 'combo_items')
      LOOP
        INSERT INTO public.combo_items (
          shop_id, combo_product_id, component_variant_id, quantity, created_by
        )
        VALUES (
          v_shop_id,
          v_product_id,
          (v_combo ->> 'component_variant_id')::uuid,
          (v_combo ->> 'quantity')::numeric(14, 3),
          auth.uid()
        );
      END LOOP;
    END IF;
  END IF;

  RETURN v_product_id;
END;
$$;

-- 5.2 Atomic Stock Adjustment through Stock Movements Ledger
--     Blocks negative adjustments that would drop stock below zero, and requires
--     exact serial count for serial-tracked products when adding stock.
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_shop_id uuid,
  p_variant_id uuid,
  p_qty_change numeric,
  p_movement_type text DEFAULT 'adjustment',
  p_note text DEFAULT '',
  p_expiry_date date DEFAULT NULL,
  p_batch_code text DEFAULT '',
  p_serials text[] DEFAULT NULL
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_current_qty numeric(14, 3);
  v_track_serials boolean;
  v_qty_delta numeric(14, 3);
  v_qty_after numeric(14, 3);
  v_clean_serials text[] := '{}'::text[];
  v_serial text;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can adjust stock';
  END IF;

  IF p_qty_change IS NULL OR p_qty_change = 0 THEN
    RAISE EXCEPTION 'Quantity change must be non-zero';
  END IF;

  IF p_movement_type NOT IN ('opening', 'adjustment', 'damage', 'stock_count') THEN
    RAISE EXCEPTION 'Invalid movement type for manual stock adjustment';
  END IF;

  v_qty_delta := p_qty_change::numeric(14, 3);

  -- Lock variant row and inspect current stock + serial tracking flag
  SELECT pv.stock_qty, p.track_serials
  INTO v_current_qty, v_track_serials
  FROM public.product_variants pv
  JOIN public.products p ON p.id = pv.product_id
  WHERE pv.id = p_variant_id
    AND pv.shop_id = p_shop_id
    AND pv.deleted_at IS NULL
    AND p.deleted_at IS NULL
  FOR UPDATE OF pv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant not found in this shop';
  END IF;

  -- Block manual negative adjustments that would take stock below zero
  IF v_qty_delta < 0 AND (v_current_qty + v_qty_delta) < 0 THEN
    RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: %)',
      v_current_qty, v_qty_delta;
  END IF;

  -- Clean provided serial numbers
  IF p_serials IS NOT NULL THEN
    SELECT COALESCE(array_agg(trim(s)), '{}'::text[])
    INTO v_clean_serials
    FROM unnest(p_serials) AS s
    WHERE char_length(trim(s)) > 0;
  END IF;

  -- Enforce exact serial count when adding stock to a serial-tracked product
  IF v_qty_delta > 0 AND v_track_serials THEN
    IF v_qty_delta <> floor(v_qty_delta) THEN
      RAISE EXCEPTION 'Serial-tracked products require a whole-number quantity';
    END IF;
    IF COALESCE(array_length(v_clean_serials, 1), 0) <> v_qty_delta::integer THEN
      RAISE EXCEPTION 'Serial-tracked product requires exactly % serial number(s), got %',
        v_qty_delta::integer, COALESCE(array_length(v_clean_serials, 1), 0);
    END IF;
  END IF;

  INSERT INTO public.stock_movements (
    shop_id, variant_id, movement_type, qty_change, note, created_by
  )
  VALUES (
    p_shop_id, p_variant_id, p_movement_type, v_qty_delta, COALESCE(p_note, ''), auth.uid()
  )
  RETURNING qty_after INTO v_qty_after;

  IF v_qty_delta > 0 AND p_expiry_date IS NOT NULL THEN
    PERFORM set_config('app.stock_ledger_write', 'true', true);
    INSERT INTO public.stock_batches (
      shop_id, variant_id, batch_code, expiry_date, qty_remaining, created_by
    )
    VALUES (
      p_shop_id, p_variant_id, COALESCE(p_batch_code, ''), p_expiry_date, v_qty_delta, auth.uid()
    );
    PERFORM set_config('app.stock_ledger_write', 'false', true);
  END IF;

  IF v_qty_delta > 0 AND COALESCE(array_length(v_clean_serials, 1), 0) > 0 THEN
    FOREACH v_serial IN ARRAY v_clean_serials
    LOOP
      INSERT INTO public.serial_numbers (shop_id, variant_id, serial_number, status, created_by)
      VALUES (p_shop_id, p_variant_id, v_serial, 'in_stock', auth.uid());
    END LOOP;
  END IF;

  RETURN v_qty_after;
END;
$$;

-- 5.3 Atomic All-or-Nothing Bulk Excel Product Import
CREATE OR REPLACE FUNCTION public.bulk_import_products(p_shop_id uuid, p_items jsonb)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_category_id uuid;
  v_brand_id uuid;
  v_unit_id uuid;
  v_cat_name text;
  v_brand_name text;
  v_unit_name text;
  v_payload jsonb;
  v_count integer := 0;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can import products';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Import payload must contain at least one product row';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_category_id := NULL;
    v_brand_id := NULL;
    v_unit_id := NULL;

    -- Resolve or create Category on the fly
    v_cat_name := NULLIF(trim(COALESCE(v_item ->> 'category_name', '')), '');
    IF v_cat_name IS NOT NULL THEN
      SELECT id INTO v_category_id
      FROM public.categories
      WHERE shop_id = p_shop_id
        AND parent_id IS NULL
        AND lower(trim(name)) = lower(v_cat_name)
        AND deleted_at IS NULL
      LIMIT 1;

      IF v_category_id IS NULL THEN
        INSERT INTO public.categories (shop_id, name, created_by)
        VALUES (p_shop_id, v_cat_name, auth.uid())
        RETURNING id INTO v_category_id;
      END IF;
    END IF;

    -- Resolve or create Brand on the fly
    v_brand_name := NULLIF(trim(COALESCE(v_item ->> 'brand_name', '')), '');
    IF v_brand_name IS NOT NULL THEN
      SELECT id INTO v_brand_id
      FROM public.brands
      WHERE shop_id = p_shop_id
        AND lower(trim(name)) = lower(v_brand_name)
        AND deleted_at IS NULL
      LIMIT 1;

      IF v_brand_id IS NULL THEN
        INSERT INTO public.brands (shop_id, name, created_by)
        VALUES (p_shop_id, v_brand_name, auth.uid())
        RETURNING id INTO v_brand_id;
      END IF;
    END IF;

    -- Resolve Unit (or create custom unit)
    v_unit_name := NULLIF(trim(COALESCE(v_item ->> 'unit_name', '')), '');
    IF v_unit_name IS NOT NULL THEN
      SELECT id INTO v_unit_id
      FROM public.units
      WHERE shop_id = p_shop_id
        AND (lower(trim(name)) = lower(v_unit_name) OR lower(trim(short_name)) = lower(v_unit_name))
        AND deleted_at IS NULL
      LIMIT 1;

      IF v_unit_id IS NULL THEN
        INSERT INTO public.units (shop_id, name, short_name, allow_decimal, created_by)
        VALUES (p_shop_id, v_unit_name, left(v_unit_name, 10), false, auth.uid())
        RETURNING id INTO v_unit_id;
      END IF;
    END IF;

    v_payload := jsonb_build_object(
      'shop_id', p_shop_id,
      'category_id', v_category_id,
      'brand_id', v_brand_id,
      'unit_id', v_unit_id,
      'name', v_item ->> 'name',
      'description', COALESCE(v_item ->> 'description', ''),
      'notes', COALESCE(v_item ->> 'notes', ''),
      'product_type', 'standard',
      'part_number', v_item ->> 'part_number',
      'compatible_models', COALESCE(v_item -> 'compatible_models', '[]'::jsonb),
      'warranty_months', v_item ->> 'warranty_months',
      'custom_fields', COALESCE(v_item -> 'custom_fields', '{}'::jsonb),
      'low_stock_alert', COALESCE(v_item ->> 'low_stock_alert', '5'),
      'variants', jsonb_build_array(
        jsonb_build_object(
          'variant_name', COALESCE(NULLIF(trim(COALESCE(v_item ->> 'variant_name', '')), ''), 'Default'),
          'sku', v_item ->> 'sku',
          'barcode', v_item ->> 'barcode',
          'attributes', COALESCE(v_item -> 'attributes', '{}'::jsonb),
          'buying_price', COALESCE(v_item ->> 'buying_price', '0'),
          'retail_price', COALESCE(v_item ->> 'retail_price', '0'),
          'wholesale_price', COALESCE(v_item ->> 'wholesale_price', '0'),
          'opening_stock', COALESCE(v_item ->> 'opening_stock', '0')
        )
      )
    );

    PERFORM public.save_product_with_variants(v_payload);
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

-- 5.4 Soft Delete & Restore Products (OWNER AAL2 ONLY)
CREATE OR REPLACE FUNCTION public.soft_delete_product(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to delete products';
  END IF;

  UPDATE public.products
  SET deleted_at = now(),
      deleted_by = auth.uid(),
      is_active = false
  WHERE id = p_product_id
    AND deleted_at IS NULL;

  UPDATE public.product_variants
  SET deleted_at = now(),
      deleted_by = auth.uid(),
      is_active = false
  WHERE product_id = p_product_id
    AND deleted_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_product(p_product_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to restore products';
  END IF;

  UPDATE public.products
  SET deleted_at = NULL,
      deleted_by = NULL,
      is_active = true
  WHERE id = p_product_id
    AND deleted_at IS NOT NULL;

  UPDATE public.product_variants
  SET deleted_at = NULL,
      deleted_by = NULL,
      is_active = true
  WHERE product_id = p_product_id
    AND deleted_at IS NOT NULL;
END;
$$;

-- 5.5 Stock Summary & Valuation (returns NULL for cost value when caller is cashier)
CREATE OR REPLACE FUNCTION public.get_shop_stock_summary(p_shop_id uuid DEFAULT NULL)
RETURNS TABLE (
  total_products bigint,
  total_variants bigint,
  total_stock_units numeric,
  low_stock_variants bigint,
  out_of_stock_variants bigint,
  total_retail_value numeric,
  total_cost_value numeric
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_can_see_cost boolean;
BEGIN
  IF NOT private.is_active_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_shop_id IS NULL THEN
    IF NOT private.is_owner_aal2() THEN
      RAISE EXCEPTION 'Owner with 2FA verification is required for combined shop totals';
    END IF;
    v_can_see_cost := true;
  ELSE
    IF NOT private.has_shop_access(p_shop_id) THEN
      RAISE EXCEPTION 'No access to this shop';
    END IF;
    v_can_see_cost := private.is_shop_manager_or_owner(p_shop_id);
  END IF;

  RETURN QUERY
  SELECT
    COUNT(DISTINCT p.id)::bigint AS total_products,
    COUNT(pv.id)::bigint AS total_variants,
    COALESCE(SUM(GREATEST(pv.stock_qty, 0)), 0)::numeric(14, 3) AS total_stock_units,
    COUNT(pv.id) FILTER (
      WHERE pv.stock_qty > 0
        AND pv.stock_qty <= COALESCE(pv.low_stock_alert, p.low_stock_alert)
    )::bigint AS low_stock_variants,
    COUNT(pv.id) FILTER (WHERE pv.stock_qty <= 0)::bigint AS out_of_stock_variants,
    COALESCE(SUM(GREATEST(pv.stock_qty, 0) * pv.retail_price), 0)::numeric(14, 2) AS total_retail_value,
    CASE
      WHEN v_can_see_cost THEN
        COALESCE(SUM(GREATEST(pv.stock_qty, 0) * COALESCE(vc.buying_price, 0)), 0)::numeric(14, 2)
      ELSE NULL
    END AS total_cost_value
  FROM public.products p
  JOIN public.product_variants pv
    ON pv.product_id = p.id
   AND pv.deleted_at IS NULL
   AND pv.is_active = true
  LEFT JOIN public.variant_costs vc
    ON vc.variant_id = pv.id
  WHERE p.deleted_at IS NULL
    AND p.is_active = true
    AND (p_shop_id IS NULL OR p.shop_id = p_shop_id);
END;
$$;

-- ----------------------------------------------------------------------------
-- 6. Row Level Security on Every Stage 2 Table (Deny by Default)
-- ----------------------------------------------------------------------------

ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.custom_field_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.variant_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.combo_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.serial_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.price_history ENABLE ROW LEVEL SECURITY;

-- Categories
CREATE POLICY categories_select_shop ON public.categories FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY categories_insert_mgr ON public.categories FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY categories_update_mgr ON public.categories FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Brands
CREATE POLICY brands_select_shop ON public.brands FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY brands_insert_mgr ON public.brands FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY brands_update_mgr ON public.brands FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Units
CREATE POLICY units_select_shop ON public.units FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY units_insert_mgr ON public.units FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY units_update_mgr ON public.units FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Custom field definitions (owner aal2 manages; staff read for shop)
CREATE POLICY custom_field_defs_select_shop ON public.custom_field_definitions FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY custom_field_defs_insert_owner ON public.custom_field_definitions FOR INSERT TO authenticated
  WITH CHECK (private.is_owner_aal2());
CREATE POLICY custom_field_defs_update_owner ON public.custom_field_definitions FOR UPDATE TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- Products
CREATE POLICY products_select_shop ON public.products FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY products_insert_mgr ON public.products FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY products_update_mgr ON public.products FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Product Variants
CREATE POLICY product_variants_select_shop ON public.product_variants FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY product_variants_insert_mgr ON public.product_variants FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY product_variants_update_mgr ON public.product_variants FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Variant Costs (OWNER AAL2 + SHOP MANAGER ONLY — CASHIERS COMPLETELY BLOCKED)
CREATE POLICY variant_costs_select_mgr ON public.variant_costs FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY variant_costs_insert_mgr ON public.variant_costs FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY variant_costs_update_mgr ON public.variant_costs FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));

-- Combo items
CREATE POLICY combo_items_select_shop ON public.combo_items FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));
CREATE POLICY combo_items_insert_mgr ON public.combo_items FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY combo_items_delete_mgr ON public.combo_items FOR DELETE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

-- Stock batches (expiry: read-only for clients; written ONLY via authorized stock RPCs)
CREATE POLICY stock_batches_select_shop ON public.stock_batches FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

-- Serial numbers
CREATE POLICY serial_numbers_select_shop ON public.serial_numbers FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));
CREATE POLICY serial_numbers_insert_mgr ON public.serial_numbers FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY serial_numbers_update_mgr ON public.serial_numbers FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));

-- Stock movements (read-only for shop users; writes via RPC/triggers only)
CREATE POLICY stock_movements_select_shop ON public.stock_movements FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

-- Price history (cashiers NEVER see 'buying' price history!)
CREATE POLICY price_history_select_role_scoped ON public.price_history FOR SELECT TO authenticated
  USING (
    private.has_shop_access(shop_id)
    AND (price_type <> 'buying' OR private.is_shop_manager_or_owner(shop_id))
  );

-- ----------------------------------------------------------------------------
-- 7. Explicit Least-Privilege Grants (Zero `anon` or `PUBLIC` access)
--    Omit `stock_qty`, `deleted_at`, `deleted_by` from direct INSERT/UPDATE.
--    `stock_batches`, `stock_movements`, `price_history` are SELECT-only.
-- ----------------------------------------------------------------------------

REVOKE ALL ON
  public.categories,
  public.brands,
  public.units,
  public.custom_field_definitions,
  public.products,
  public.product_variants,
  public.variant_costs,
  public.combo_items,
  public.stock_batches,
  public.serial_numbers,
  public.stock_movements,
  public.price_history
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.categories TO authenticated;
GRANT INSERT (shop_id, parent_id, name, is_active, created_by) ON public.categories TO authenticated;
GRANT UPDATE (parent_id, name, is_active, updated_at) ON public.categories TO authenticated;

GRANT SELECT ON public.brands TO authenticated;
GRANT INSERT (shop_id, name, is_active, created_by) ON public.brands TO authenticated;
GRANT UPDATE (name, is_active, updated_at) ON public.brands TO authenticated;

GRANT SELECT ON public.units TO authenticated;
GRANT INSERT (shop_id, name, short_name, allow_decimal, is_active, created_by) ON public.units TO authenticated;
GRANT UPDATE (name, short_name, allow_decimal, is_active, updated_at) ON public.units TO authenticated;

GRANT SELECT ON public.custom_field_definitions TO authenticated;
GRANT INSERT (shop_id, field_key, label, field_type, options, is_required, sort_order, is_active, created_by)
  ON public.custom_field_definitions TO authenticated;
GRANT UPDATE (label, field_type, options, is_required, sort_order, is_active, updated_at)
  ON public.custom_field_definitions TO authenticated;

GRANT SELECT ON public.products TO authenticated;
GRANT INSERT (
  shop_id, category_id, brand_id, unit_id, name, description, notes, product_type,
  track_serials, track_expiry, part_number, compatible_models, warranty_months,
  photo_urls, custom_fields, low_stock_alert, is_active, created_by
) ON public.products TO authenticated;
GRANT UPDATE (
  category_id, brand_id, unit_id, name, description, notes, product_type,
  track_serials, track_expiry, part_number, compatible_models, warranty_months,
  photo_urls, custom_fields, low_stock_alert, is_active, updated_at
) ON public.products TO authenticated;

-- product_variants: omit `stock_qty`, `deleted_at`, `deleted_by` from BOTH INSERT and UPDATE!
GRANT SELECT ON public.product_variants TO authenticated;
GRANT INSERT (
  shop_id, product_id, variant_name, sku, barcode, attributes,
  retail_price, wholesale_price, low_stock_alert, is_active, created_by
) ON public.product_variants TO authenticated;
GRANT UPDATE (
  variant_name, sku, barcode, attributes, retail_price, wholesale_price,
  low_stock_alert, is_active, updated_at
) ON public.product_variants TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.variant_costs TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.combo_items TO authenticated;
GRANT SELECT ON public.stock_batches TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.serial_numbers TO authenticated;
GRANT SELECT ON public.stock_movements TO authenticated;
GRANT SELECT ON public.price_history TO authenticated;

GRANT ALL ON
  public.categories,
  public.brands,
  public.units,
  public.custom_field_definitions,
  public.products,
  public.product_variants,
  public.variant_costs,
  public.combo_items,
  public.stock_batches,
  public.serial_numbers,
  public.stock_movements,
  public.price_history
TO service_role;

-- Explicit REVOKE then GRANT on intentional Stage 2 public RPCs
REVOKE EXECUTE ON FUNCTION public.save_product_with_variants(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.adjust_stock(uuid, uuid, numeric, text, text, date, text, text[]) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.bulk_import_products(uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_product(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.restore_product(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_shop_stock_summary(uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.save_product_with_variants(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.adjust_stock(uuid, uuid, numeric, text, text, date, text, text[]) TO authenticated;
GRANT EXECUTE ON FUNCTION public.bulk_import_products(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_product(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.restore_product(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_shop_stock_summary(uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 8. Supabase Storage Bucket (`product-photos`) & Shop-Scoped RLS Policies
-- ----------------------------------------------------------------------------

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'product-photos',
  'product-photos',
  true,
  2097152, -- 2 MB max
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
  SET file_size_limit = EXCLUDED.file_size_limit,
      allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS product_photos_insert_mgr ON storage.objects;
CREATE POLICY product_photos_insert_mgr
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'product-photos'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND private.is_shop_manager_or_owner(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS product_photos_update_mgr ON storage.objects;
CREATE POLICY product_photos_update_mgr
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'product-photos'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND private.is_shop_manager_or_owner(((storage.foldername(name))[1])::uuid)
  )
  WITH CHECK (
    bucket_id = 'product-photos'
    AND (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    AND private.is_shop_manager_or_owner(((storage.foldername(name))[1])::uuid)
  );

DROP POLICY IF EXISTS product_photos_delete_owner ON storage.objects;
CREATE POLICY product_photos_delete_owner
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'product-photos'
    AND private.is_owner_aal2()
  );

-- ----------------------------------------------------------------------------
-- 9. Seed Default Units & Shop Custom Fields for Pre-Configured Shops
-- ----------------------------------------------------------------------------

INSERT INTO public.units (shop_id, name, short_name, allow_decimal)
SELECT s.id, u.name, u.short_name, u.allow_decimal
FROM public.shops s
CROSS JOIN (
  VALUES
    ('Pieces', 'pcs', false),
    ('Pairs', 'pair', false),
    ('Sets', 'set', false),
    ('Dozens', 'dz', false),
    ('Meters', 'm', true),
    ('Liters', 'L', true),
    ('Kilograms', 'kg', true)
) AS u(name, short_name, allow_decimal)
WHERE s.deleted_at IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_field_definitions (shop_id, field_key, label, field_type, options, is_required, sort_order)
SELECT s.id, 'fabric', 'Fabric', 'dropdown', '["Cotton","Linen","Denim","Polyester","Silk","Wool","Blend"]'::jsonb, false, 1
FROM public.shops s
WHERE s.shop_type = 'clothing' AND s.deleted_at IS NULL
ON CONFLICT DO NOTHING;

INSERT INTO public.custom_field_definitions (shop_id, field_key, label, field_type, options, is_required, sort_order)
SELECT s.id, 'part_grade', 'Part Grade', 'dropdown', '["Genuine OEM","Aftermarket","Performance"]'::jsonb, false, 1
FROM public.shops s
WHERE s.shop_type = 'bike_parts' AND s.deleted_at IS NULL
ON CONFLICT DO NOTHING;
