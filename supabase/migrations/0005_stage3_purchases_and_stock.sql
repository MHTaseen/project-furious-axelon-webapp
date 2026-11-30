-- ============================================================================
-- Stage 3 — Purchases, Suppliers, Purchase Orders, Damages, Stock Count & Transfers
-- (Plus Stage 2 Fix 1: unique product name + brand per shop)
-- Migration: 0005_stage3_purchases_and_stock.sql
--
-- Security invariants:
-- 1. All internal helpers remain in `private` schema; owner ALWAYS requires aal2.
-- 2. Every shop-scoped child row enforces parent shop match via composite FKs.
-- 3. Every table enforces `created_by := auth.uid()` and `deleted_at := NULL` on INSERT.
-- 4. All purchases, suppliers, purchase orders, returns, damages, and stock counts
--    are restricted to owner (aal2) + assigned shop manager — CASHIERS get 0 rows!
-- 5. Stock transfers between shops are OWNER (aal2) ONLY.
-- 6. All money totals, supplier dues, and stock movements are calculated in PostgreSQL
--    RPCs; clients have SELECT-only access to ledger/financial tables.
-- 7. Explicit REVOKE then minimal GRANT on every table, column, and function;
--    ZERO grants to `anon` or `PUBLIC`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Stage 2 Fix 1: Block duplicate product (same shop + name + brand)
-- ----------------------------------------------------------------------------

CREATE UNIQUE INDEX IF NOT EXISTS products_unique_name_brand_idx
  ON public.products (
    shop_id,
    lower(trim(name)),
    COALESCE(brand_id, '00000000-0000-0000-0000-000000000000'::uuid)
  )
  WHERE deleted_at IS NULL;

-- ----------------------------------------------------------------------------
-- 1. Private Sequence / Document Number Helper
-- ----------------------------------------------------------------------------

CREATE TABLE public.shop_doc_counters (
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  doc_type text NOT NULL,
  last_number integer NOT NULL DEFAULT 0,
  PRIMARY KEY (shop_id, doc_type),
  CONSTRAINT shop_doc_counters_non_negative CHECK (last_number >= 0)
);

ALTER TABLE public.shop_doc_counters ENABLE ROW LEVEL SECURITY;

-- Internal counter table: owner aal2 read-only policy; clients never write directly
CREATE POLICY shop_doc_counters_select_owner
  ON public.shop_doc_counters
  FOR SELECT
  TO authenticated
  USING (private.is_owner_aal2());

REVOKE ALL ON public.shop_doc_counters FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.shop_doc_counters TO authenticated;
GRANT ALL ON public.shop_doc_counters TO service_role;

CREATE OR REPLACE FUNCTION private.next_shop_doc_number(p_shop_id uuid, p_doc_type text, p_label text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prefix text;
  v_next integer;
BEGIN
  SELECT invoice_prefix INTO v_prefix
  FROM public.shops
  WHERE id = p_shop_id;

  IF v_prefix IS NULL THEN
    RAISE EXCEPTION 'Shop not found';
  END IF;

  INSERT INTO public.shop_doc_counters (shop_id, doc_type, last_number)
  VALUES (p_shop_id, p_doc_type, 1)
  ON CONFLICT (shop_id, doc_type)
  DO UPDATE SET last_number = public.shop_doc_counters.last_number + 1
  RETURNING last_number INTO v_next;

  RETURN p_label || '-' || rtrim(v_prefix, '-') || '-' || lpad(v_next::text, 4, '0');
END;
$$;

REVOKE EXECUTE ON FUNCTION private.next_shop_doc_number(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. Stage 3 Tables (Composite Cross-Shop FKs + profiles created_by/deleted_by)
-- ----------------------------------------------------------------------------

-- 2.1 Suppliers
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  phone text,
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  balance numeric(14, 2) NOT NULL DEFAULT 0.00,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT suppliers_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT suppliers_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT suppliers_phone_bd_format CHECK (phone IS NULL OR phone ~ '^\+8801[3-9][0-9]{8}$')
);

CREATE INDEX suppliers_shop_idx ON public.suppliers (shop_id) WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX suppliers_unique_name_idx
  ON public.suppliers (shop_id, lower(trim(name)))
  WHERE deleted_at IS NULL;

-- 2.2 Purchase Orders
CREATE TABLE public.purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL,
  po_number text NOT NULL,
  order_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  expected_date date,
  status text NOT NULL DEFAULT 'draft',
  total_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  note text NOT NULL DEFAULT '',
  converted_purchase_id uuid,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT purchase_orders_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT purchase_orders_supplier_same_shop_fk
    FOREIGN KEY (shop_id, supplier_id) REFERENCES public.suppliers (shop_id, id),
  CONSTRAINT purchase_orders_unique_number UNIQUE (shop_id, po_number),
  CONSTRAINT purchase_orders_status_valid CHECK (status IN ('draft', 'sent', 'received', 'cancelled')),
  CONSTRAINT purchase_orders_total_non_negative CHECK (total_amount >= 0)
);

CREATE INDEX purchase_orders_shop_idx ON public.purchase_orders (shop_id, order_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX purchase_orders_supplier_idx ON public.purchase_orders (supplier_id);

-- 2.3 Purchase Order Items
CREATE TABLE public.purchase_order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  purchase_order_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_cost numeric(14, 2) NOT NULL,
  line_total numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT po_items_po_same_shop_fk
    FOREIGN KEY (shop_id, purchase_order_id) REFERENCES public.purchase_orders (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT po_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT po_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT po_items_cost_non_negative CHECK (unit_cost >= 0),
  CONSTRAINT po_items_total_non_negative CHECK (line_total >= 0)
);

CREATE INDEX po_items_po_idx ON public.purchase_order_items (purchase_order_id);
CREATE INDEX po_items_variant_idx ON public.purchase_order_items (variant_id);

-- 2.4 Purchases (Received Goods)
CREATE TABLE public.purchases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL,
  purchase_order_id uuid,
  purchase_number text NOT NULL,
  purchase_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  total_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  paid_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  due_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  payment_method text NOT NULL DEFAULT 'cash',
  payment_reference text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT purchases_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT purchases_supplier_same_shop_fk
    FOREIGN KEY (shop_id, supplier_id) REFERENCES public.suppliers (shop_id, id),
  CONSTRAINT purchases_po_same_shop_fk
    FOREIGN KEY (shop_id, purchase_order_id) REFERENCES public.purchase_orders (shop_id, id),
  CONSTRAINT purchases_unique_number UNIQUE (shop_id, purchase_number),
  CONSTRAINT purchases_amounts_valid CHECK (
    total_amount >= 0 AND paid_amount >= 0 AND due_amount >= 0
    AND paid_amount + due_amount = total_amount
  ),
  CONSTRAINT purchases_payment_method_valid CHECK (
    payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank')
  )
);

CREATE INDEX purchases_shop_date_idx ON public.purchases (shop_id, purchase_date DESC) WHERE deleted_at IS NULL;
CREATE INDEX purchases_supplier_idx ON public.purchases (supplier_id);

-- 2.5 Purchase Items
CREATE TABLE public.purchase_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  purchase_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_cost numeric(14, 2) NOT NULL,
  line_total numeric(14, 2) NOT NULL,
  expiry_date date,
  batch_code text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT purchase_items_purchase_same_shop_fk
    FOREIGN KEY (shop_id, purchase_id) REFERENCES public.purchases (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT purchase_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT purchase_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT purchase_items_cost_non_negative CHECK (unit_cost >= 0),
  CONSTRAINT purchase_items_total_non_negative CHECK (line_total >= 0)
);

CREATE INDEX purchase_items_purchase_idx ON public.purchase_items (purchase_id);
CREATE INDEX purchase_items_variant_idx ON public.purchase_items (variant_id);

-- 2.6 Purchase Returns (to Supplier)
CREATE TABLE public.purchase_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL,
  purchase_id uuid,
  return_number text NOT NULL,
  return_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_cost numeric(14, 2) NOT NULL,
  total_amount numeric(14, 2) NOT NULL,
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT purchase_returns_supplier_same_shop_fk
    FOREIGN KEY (shop_id, supplier_id) REFERENCES public.suppliers (shop_id, id),
  CONSTRAINT purchase_returns_purchase_same_shop_fk
    FOREIGN KEY (shop_id, purchase_id) REFERENCES public.purchases (shop_id, id),
  CONSTRAINT purchase_returns_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT purchase_returns_unique_number UNIQUE (shop_id, return_number),
  CONSTRAINT purchase_returns_qty_positive CHECK (quantity > 0),
  CONSTRAINT purchase_returns_cost_non_negative CHECK (unit_cost >= 0 AND total_amount >= 0),
  CONSTRAINT purchase_returns_reason_not_empty CHECK (char_length(trim(reason)) >= 1)
);

CREATE INDEX purchase_returns_shop_date_idx ON public.purchase_returns (shop_id, return_date DESC);
CREATE INDEX purchase_returns_supplier_idx ON public.purchase_returns (supplier_id);

-- 2.7 Supplier Payments
CREATE TABLE public.supplier_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL,
  purchase_id uuid,
  payment_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  amount numeric(14, 2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  reference_no text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT supplier_payments_supplier_same_shop_fk
    FOREIGN KEY (shop_id, supplier_id) REFERENCES public.suppliers (shop_id, id),
  CONSTRAINT supplier_payments_purchase_same_shop_fk
    FOREIGN KEY (shop_id, purchase_id) REFERENCES public.purchases (shop_id, id),
  CONSTRAINT supplier_payments_amount_positive CHECK (amount > 0),
  CONSTRAINT supplier_payments_method_valid CHECK (
    payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank')
  )
);

CREATE INDEX supplier_payments_shop_date_idx ON public.supplier_payments (shop_id, payment_date DESC);
CREATE INDEX supplier_payments_supplier_idx ON public.supplier_payments (supplier_id);

-- 2.8 Damaged Goods
CREATE TABLE public.damages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_cost numeric(14, 2) NOT NULL DEFAULT 0.00,
  total_cost numeric(14, 2) NOT NULL DEFAULT 0.00,
  reason text NOT NULL,
  damage_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT damages_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT damages_qty_positive CHECK (quantity > 0),
  CONSTRAINT damages_cost_non_negative CHECK (unit_cost >= 0 AND total_cost >= 0),
  CONSTRAINT damages_reason_not_empty CHECK (char_length(trim(reason)) >= 1)
);

CREATE INDEX damages_shop_date_idx ON public.damages (shop_id, damage_date DESC);
CREATE INDEX damages_variant_idx ON public.damages (variant_id);

-- 2.9 Stock Counts
CREATE TABLE public.stock_counts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  count_number text NOT NULL,
  scope_label text NOT NULL DEFAULT 'All Products',
  status text NOT NULL DEFAULT 'approved',
  note text NOT NULL DEFAULT '',
  approved_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT stock_counts_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT stock_counts_unique_number UNIQUE (shop_id, count_number),
  CONSTRAINT stock_counts_status_valid CHECK (status IN ('draft', 'approved', 'cancelled'))
);

CREATE INDEX stock_counts_shop_created_idx ON public.stock_counts (shop_id, created_at DESC);

-- 2.10 Stock Count Items
CREATE TABLE public.stock_count_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  stock_count_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  expected_qty numeric(14, 3) NOT NULL,
  counted_qty numeric(14, 3) NOT NULL,
  difference numeric(14, 3) NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT stock_count_items_count_same_shop_fk
    FOREIGN KEY (shop_id, stock_count_id) REFERENCES public.stock_counts (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT stock_count_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT stock_count_items_counted_non_negative CHECK (counted_qty >= 0),
  CONSTRAINT stock_count_items_unique UNIQUE (stock_count_id, variant_id)
);

CREATE INDEX stock_count_items_count_idx ON public.stock_count_items (stock_count_id);

-- 2.11 Stock Transfers Between Shops (OWNER AAL2 ONLY)
CREATE TABLE public.stock_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  to_shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE RESTRICT,
  transfer_number text NOT NULL UNIQUE,
  transfer_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT stock_transfers_distinct_shops CHECK (from_shop_id <> to_shop_id)
);

CREATE INDEX stock_transfers_date_idx ON public.stock_transfers (transfer_date DESC, created_at DESC);

-- 2.12 Stock Transfer Items (OWNER AAL2 ONLY)
CREATE TABLE public.stock_transfer_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  transfer_id uuid NOT NULL REFERENCES public.stock_transfers(id) ON DELETE CASCADE,
  from_shop_id uuid NOT NULL,
  to_shop_id uuid NOT NULL,
  from_variant_id uuid NOT NULL,
  to_variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT stock_transfer_items_from_fk
    FOREIGN KEY (from_shop_id, from_variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT stock_transfer_items_to_fk
    FOREIGN KEY (to_shop_id, to_variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT stock_transfer_items_qty_positive CHECK (quantity > 0)
);

CREATE INDEX stock_transfer_items_transfer_idx ON public.stock_transfer_items (transfer_id);

-- ----------------------------------------------------------------------------
-- 3. Supplier Balance Protection & Audit / Created-By / Updated-At Triggers
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_supplier_balance_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.balance IS DISTINCT FROM 0
       AND current_setting('app.supplier_balance_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Supplier balance must start at 0 and only change through purchase/payment RPCs';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.balance IS DISTINCT FROM OLD.balance
       AND current_setting('app.supplier_balance_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Supplier balance can only change through purchase/payment/return RPCs';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_supplier_balance_ledger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER suppliers_enforce_balance_ledger
  BEFORE INSERT OR UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_supplier_balance_ledger();

-- Audit forgery prevention: force created_by := auth.uid() and deleted_at/deleted_by := NULL on INSERT
CREATE TRIGGER suppliers_enforce_created_by
  BEFORE INSERT ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER suppliers_enforce_not_deleted
  BEFORE INSERT ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER purchase_orders_enforce_created_by
  BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER purchase_orders_enforce_not_deleted
  BEFORE INSERT ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER po_items_enforce_created_by
  BEFORE INSERT ON public.purchase_order_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER purchases_enforce_created_by
  BEFORE INSERT ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER purchases_enforce_not_deleted
  BEFORE INSERT ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();

CREATE TRIGGER purchase_items_enforce_created_by
  BEFORE INSERT ON public.purchase_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER purchase_returns_enforce_created_by
  BEFORE INSERT ON public.purchase_returns FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER supplier_payments_enforce_created_by
  BEFORE INSERT ON public.supplier_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER damages_enforce_created_by
  BEFORE INSERT ON public.damages FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_counts_enforce_created_by
  BEFORE INSERT ON public.stock_counts FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_count_items_enforce_created_by
  BEFORE INSERT ON public.stock_count_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_transfers_enforce_created_by
  BEFORE INSERT ON public.stock_transfers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER stock_transfer_items_enforce_created_by
  BEFORE INSERT ON public.stock_transfer_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

-- updated_at triggers
CREATE TRIGGER suppliers_set_updated_at
  BEFORE UPDATE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER purchase_orders_set_updated_at
  BEFORE UPDATE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER po_items_set_updated_at
  BEFORE UPDATE ON public.purchase_order_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER purchases_set_updated_at
  BEFORE UPDATE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER purchase_items_set_updated_at
  BEFORE UPDATE ON public.purchase_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER purchase_returns_set_updated_at
  BEFORE UPDATE ON public.purchase_returns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER supplier_payments_set_updated_at
  BEFORE UPDATE ON public.supplier_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER damages_set_updated_at
  BEFORE UPDATE ON public.damages FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_counts_set_updated_at
  BEFORE UPDATE ON public.stock_counts FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_count_items_set_updated_at
  BEFORE UPDATE ON public.stock_count_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_transfers_set_updated_at
  BEFORE UPDATE ON public.stock_transfers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER stock_transfer_items_set_updated_at
  BEFORE UPDATE ON public.stock_transfer_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- audit_log triggers
CREATE TRIGGER suppliers_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.suppliers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER purchase_orders_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.purchase_orders FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER purchases_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.purchases FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER purchase_returns_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.purchase_returns FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER supplier_payments_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.supplier_payments FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER damages_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.damages FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER stock_counts_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.stock_counts FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER stock_transfers_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.stock_transfers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 3.5 Business Date Validation Helper (lives in `private` schema)
--   - Nobody (including owner) may set a future business date (Asia/Dhaka).
--   - Owner (aal2) may set today or past dates.
--   - Cashiers & managers may ONLY set today's Asia/Dhaka date, except
--     validated offline-synced sales which may keep an offline date <= 3 days old.
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.validate_business_date(
  p_input_date date,
  p_allow_offline_3d boolean DEFAULT false
)
RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
  v_date date := COALESCE(p_input_date, v_today);
BEGIN
  IF v_date > v_today THEN
    RAISE EXCEPTION 'Future business dates are not allowed (today is %)', v_today;
  END IF;

  IF private.is_owner_aal2() THEN
    RETURN v_date;
  END IF;

  IF p_allow_offline_3d THEN
    IF v_date < (v_today - 3) THEN
      RAISE EXCEPTION 'Offline sale date cannot be older than 3 days (today is %)', v_today;
    END IF;
    RETURN v_date;
  END IF;

  IF v_date <> v_today THEN
    RAISE EXCEPTION 'Only today''s date (%) is allowed for staff; only the owner can backdate entries', v_today;
  END IF;

  RETURN v_date;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.validate_business_date(date, boolean) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 4. Atomic Server-Side RPCs (All Money & Stock Calculated in PostgreSQL)
-- ----------------------------------------------------------------------------

-- 4.1 Create Purchase Order
CREATE OR REPLACE FUNCTION public.create_purchase_order(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_supplier_id uuid;
  v_po_id uuid;
  v_po_number text;
  v_order_date date;
  v_expected_date date;
  v_item jsonb;
  v_variant_id uuid;
  v_qty numeric(14, 3);
  v_cost numeric(14, 2);
  v_line_total numeric(14, 2);
  v_total numeric(14, 2) := 0.00;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_supplier_id := (p_payload ->> 'supplier_id')::uuid;
  IF v_shop_id IS NULL OR v_supplier_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and supplier_id are required';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can create purchase orders';
  END IF;

  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Add at least one item to the purchase order';
  END IF;

  v_order_date := private.validate_business_date(NULLIF(p_payload ->> 'order_date', '')::date, false);
  v_expected_date := NULLIF(p_payload ->> 'expected_date', '')::date;
  v_po_number := private.next_shop_doc_number(v_shop_id, 'purchase_order', 'PO');

  INSERT INTO public.purchase_orders (
    shop_id, supplier_id, po_number, order_date, expected_date, status, total_amount, note, created_by
  )
  VALUES (
    v_shop_id,
    v_supplier_id,
    v_po_number,
    v_order_date,
    v_expected_date,
    COALESCE(NULLIF(p_payload ->> 'status', ''), 'draft'),
    0.00,
    COALESCE(p_payload ->> 'note', ''),
    auth.uid()
  )
  RETURNING id INTO v_po_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_variant_id := (v_item ->> 'variant_id')::uuid;
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);
    v_cost := (v_item ->> 'unit_cost')::numeric(14, 2);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than 0';
    END IF;
    IF v_cost IS NULL OR v_cost < 0 THEN
      RAISE EXCEPTION 'Buying price cannot be negative';
    END IF;

    v_line_total := round(v_qty * v_cost, 2);
    v_total := v_total + v_line_total;

    INSERT INTO public.purchase_order_items (
      shop_id, purchase_order_id, variant_id, quantity, unit_cost, line_total, created_by
    )
    VALUES (
      v_shop_id, v_po_id, v_variant_id, v_qty, v_cost, v_line_total, auth.uid()
    );
  END LOOP;

  UPDATE public.purchase_orders
  SET total_amount = v_total
  WHERE id = v_po_id;

  RETURN v_po_id;
END;
$$;

-- 4.2 Receive Purchase (Atomic: stock_movements + variant_costs + batches + serials + supplier due + payment)
CREATE OR REPLACE FUNCTION public.receive_purchase(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_supplier_id uuid;
  v_po_id uuid;
  v_purchase_id uuid;
  v_purchase_number text;
  v_purchase_date date;
  v_paid numeric(14, 2);
  v_payment_method text;
  v_payment_ref text;
  v_note text;
  v_item jsonb;
  v_variant_id uuid;
  v_qty numeric(14, 3);
  v_cost numeric(14, 2);
  v_line_total numeric(14, 2);
  v_total numeric(14, 2) := 0.00;
  v_due numeric(14, 2);
  v_expiry_date date;
  v_batch_code text;
  v_track_serials boolean;
  v_clean_serials text[];
  v_serial text;
  v_po_supplier_id uuid;
  v_po_status text;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_supplier_id := (p_payload ->> 'supplier_id')::uuid;
  v_po_id := NULLIF(p_payload ->> 'purchase_order_id', '')::uuid;

  IF v_shop_id IS NULL OR v_supplier_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and supplier_id are required';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can record purchases';
  END IF;

  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Add at least one item to the purchase';
  END IF;

  -- Lock supplier row in same shop
  PERFORM 1 FROM public.suppliers
  WHERE id = v_supplier_id AND shop_id = v_shop_id AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found in this shop';
  END IF;

  -- If converting a PO, verify same shop, same supplier, and not cancelled or already received
  IF v_po_id IS NOT NULL THEN
    SELECT supplier_id, status
    INTO v_po_supplier_id, v_po_status
    FROM public.purchase_orders
    WHERE id = v_po_id
      AND shop_id = v_shop_id
      AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Purchase order not found in this shop';
    END IF;
    IF v_po_supplier_id <> v_supplier_id THEN
      RAISE EXCEPTION 'Purchase order belongs to a different supplier';
    END IF;
    IF v_po_status = 'cancelled' THEN
      RAISE EXCEPTION 'Cannot receive a cancelled purchase order';
    END IF;
    IF v_po_status = 'received' THEN
      RAISE EXCEPTION 'This purchase order has already been received';
    END IF;
  END IF;

  v_purchase_date := private.validate_business_date(
    NULLIF(p_payload ->> 'purchase_date', '')::date,
    false
  );
  v_paid := COALESCE(NULLIF(p_payload ->> 'paid_amount', '')::numeric(14, 2), 0.00);
  v_payment_method := COALESCE(NULLIF(p_payload ->> 'payment_method', ''), 'cash');
  v_payment_ref := COALESCE(p_payload ->> 'payment_reference', '');
  v_note := COALESCE(p_payload ->> 'note', '');

  IF v_paid < 0 THEN
    RAISE EXCEPTION 'Paid amount cannot be negative';
  END IF;

  v_purchase_number := private.next_shop_doc_number(v_shop_id, 'purchase', 'PUR');

  INSERT INTO public.purchases (
    shop_id, supplier_id, purchase_order_id, purchase_number, purchase_date,
    total_amount, paid_amount, due_amount, payment_method, payment_reference, note, created_by
  )
  VALUES (
    v_shop_id, v_supplier_id, v_po_id, v_purchase_number, v_purchase_date,
    0.00, 0.00, 0.00, v_payment_method, v_payment_ref, v_note, auth.uid()
  )
  RETURNING id INTO v_purchase_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_variant_id := (v_item ->> 'variant_id')::uuid;
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);
    v_cost := (v_item ->> 'unit_cost')::numeric(14, 2);
    v_expiry_date := NULLIF(v_item ->> 'expiry_date', '')::date;
    v_batch_code := COALESCE(trim(v_item ->> 'batch_code'), '');

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than 0';
    END IF;
    IF v_cost IS NULL OR v_cost < 0 THEN
      RAISE EXCEPTION 'Buying price cannot be negative';
    END IF;

    SELECT p.track_serials
    INTO v_track_serials
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = v_variant_id
      AND pv.shop_id = v_shop_id
      AND pv.deleted_at IS NULL
      AND p.deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant not found in this shop';
    END IF;

    v_clean_serials := ARRAY(
      SELECT trim(s)
      FROM jsonb_array_elements_text(COALESCE(v_item -> 'serial_numbers', '[]'::jsonb)) AS s
      WHERE char_length(trim(s)) > 0
    );

    IF v_track_serials THEN
      IF v_qty <> floor(v_qty) THEN
        RAISE EXCEPTION 'Serial-tracked products require a whole-number quantity';
      END IF;
      IF COALESCE(array_length(v_clean_serials, 1), 0) <> v_qty::integer THEN
        RAISE EXCEPTION 'Serial-tracked product requires exactly % serial number(s), got %',
          v_qty::integer, COALESCE(array_length(v_clean_serials, 1), 0);
      END IF;
    END IF;

    v_line_total := round(v_qty * v_cost, 2);
    v_total := v_total + v_line_total;

    INSERT INTO public.purchase_items (
      shop_id, purchase_id, variant_id, quantity, unit_cost, line_total,
      expiry_date, batch_code, created_by
    )
    VALUES (
      v_shop_id, v_purchase_id, v_variant_id, v_qty, v_cost, v_line_total,
      v_expiry_date, v_batch_code, auth.uid()
    );

    -- Increase stock strictly through stock_movements ledger
    INSERT INTO public.stock_movements (
      shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
    )
    VALUES (
      v_shop_id, v_variant_id, 'purchase', v_qty, 'purchase', v_purchase_id,
      'Purchase ' || v_purchase_number, auth.uid()
    );

    -- Update latest buying price in variant_costs (auto-logs price_history)
    INSERT INTO public.variant_costs (shop_id, variant_id, buying_price, created_by)
    VALUES (v_shop_id, v_variant_id, v_cost, auth.uid())
    ON CONFLICT (variant_id) DO UPDATE
      SET buying_price = EXCLUDED.buying_price;

    -- Optional expiry batch
    IF v_expiry_date IS NOT NULL THEN
      PERFORM set_config('app.stock_ledger_write', 'true', true);
      INSERT INTO public.stock_batches (
        shop_id, variant_id, batch_code, expiry_date, qty_remaining, created_by
      )
      VALUES (
        v_shop_id, v_variant_id, v_batch_code, v_expiry_date, v_qty, auth.uid()
      );
      PERFORM set_config('app.stock_ledger_write', 'false', true);
    END IF;

    -- Optional serial numbers
    IF COALESCE(array_length(v_clean_serials, 1), 0) > 0 THEN
      FOREACH v_serial IN ARRAY v_clean_serials
      LOOP
        INSERT INTO public.serial_numbers (shop_id, variant_id, serial_number, status, created_by)
        VALUES (v_shop_id, v_variant_id, v_serial, 'in_stock', auth.uid());
      END LOOP;
    END IF;
  END LOOP;

  IF v_paid > v_total THEN
    RAISE EXCEPTION 'Paid amount (%) cannot exceed purchase total (%)', v_paid, v_total;
  END IF;

  v_due := v_total - v_paid;

  UPDATE public.purchases
  SET total_amount = v_total,
      paid_amount = v_paid,
      due_amount = v_due
  WHERE id = v_purchase_id;

  -- Record initial payment if paid > 0
  IF v_paid > 0 THEN
    INSERT INTO public.supplier_payments (
      shop_id, supplier_id, purchase_id, payment_date, amount, payment_method, reference_no, note, created_by
    )
    VALUES (
      v_shop_id, v_supplier_id, v_purchase_id, v_purchase_date, v_paid,
      v_payment_method, v_payment_ref, 'Payment for ' || v_purchase_number, auth.uid()
    );
  END IF;

  -- Add unpaid balance to supplier dues via authorized ledger flag
  IF v_due > 0 THEN
    PERFORM set_config('app.supplier_balance_write', 'true', true);
    UPDATE public.suppliers
    SET balance = balance + v_due
    WHERE id = v_supplier_id;
    PERFORM set_config('app.supplier_balance_write', 'false', true);
  END IF;

  -- Mark linked PO as received
  IF v_po_id IS NOT NULL THEN
    UPDATE public.purchase_orders
    SET status = 'received',
        converted_purchase_id = v_purchase_id
    WHERE id = v_po_id
      AND shop_id = v_shop_id
      AND deleted_at IS NULL;
  END IF;

  RETURN v_purchase_id;
END;
$$;

-- 4.3 Pay Supplier Due
CREATE OR REPLACE FUNCTION public.pay_supplier(
  p_shop_id uuid,
  p_supplier_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_payment_date date DEFAULT NULL,
  p_purchase_id uuid DEFAULT NULL,
  p_reference_no text DEFAULT '',
  p_note text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance numeric(14, 2);
  v_pay_amount numeric(14, 2);
  v_pay_date date;
  v_payment_id uuid;
  v_purchase_due numeric(14, 2);
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can record supplier payments';
  END IF;

  v_pay_amount := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_pay_amount <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than 0';
  END IF;

  SELECT balance INTO v_balance
  FROM public.suppliers
  WHERE id = p_supplier_id
    AND shop_id = p_shop_id
    AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found in this shop';
  END IF;

  IF v_balance <= 0 THEN
    RAISE EXCEPTION 'No due balance to pay for this supplier (current balance: %)', v_balance;
  END IF;

  IF v_pay_amount > v_balance THEN
    RAISE EXCEPTION 'Payment exceeds supplier balance (due: %, requested: %)', v_balance, v_pay_amount;
  END IF;

  v_pay_date := private.validate_business_date(p_payment_date, false);

  INSERT INTO public.supplier_payments (
    shop_id, supplier_id, purchase_id, payment_date, amount, payment_method, reference_no, note, created_by
  )
  VALUES (
    p_shop_id, p_supplier_id, p_purchase_id, v_pay_date, v_pay_amount,
    COALESCE(NULLIF(p_payment_method, ''), 'cash'), COALESCE(p_reference_no, ''), COALESCE(p_note, ''), auth.uid()
  )
  RETURNING id INTO v_payment_id;

  PERFORM set_config('app.supplier_balance_write', 'true', true);
  UPDATE public.suppliers
  SET balance = balance - v_pay_amount
  WHERE id = p_supplier_id;
  PERFORM set_config('app.supplier_balance_write', 'false', true);

  IF p_purchase_id IS NOT NULL THEN
    SELECT due_amount INTO v_purchase_due
    FROM public.purchases
    WHERE id = p_purchase_id AND shop_id = p_shop_id AND supplier_id = p_supplier_id
    FOR UPDATE;

    IF FOUND AND v_purchase_due > 0 THEN
      UPDATE public.purchases
      SET paid_amount = paid_amount + LEAST(v_pay_amount, v_purchase_due),
          due_amount = due_amount - LEAST(v_pay_amount, v_purchase_due)
      WHERE id = p_purchase_id;
    END IF;
  END IF;

  RETURN v_payment_id;
END;
$$;

-- 4.4 Purchase Return to Supplier
-- Authoritative cost strictly from DB (purchase_items if p_purchase_id given, else variant_costs.buying_price).
-- Never trusts client-supplied cost; allows supplier balance to go negative (supplier owes us credit).
CREATE OR REPLACE FUNCTION public.return_purchase(
  p_shop_id uuid,
  p_supplier_id uuid,
  p_variant_id uuid,
  p_quantity numeric,
  p_reason text,
  p_return_date date DEFAULT NULL,
  p_purchase_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qty numeric(14, 3);
  v_cost numeric(14, 2);
  v_total numeric(14, 2);
  v_current_stock numeric(14, 3);
  v_purchased_qty numeric(14, 3);
  v_already_returned numeric(14, 3);
  v_return_number text;
  v_return_id uuid;
  v_date date;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can return purchases';
  END IF;

  v_qty := COALESCE(p_quantity, 0)::numeric(14, 3);
  IF v_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than 0';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Return reason is required';
  END IF;

  SELECT stock_qty INTO v_current_stock
  FROM public.product_variants
  WHERE id = p_variant_id AND shop_id = p_shop_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product variant not found in this shop';
  END IF;

  IF v_current_stock < v_qty THEN
    RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: -%)', v_current_stock, v_qty;
  END IF;

  PERFORM 1 FROM public.suppliers
  WHERE id = p_supplier_id AND shop_id = p_shop_id AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found in this shop';
  END IF;

  IF p_purchase_id IS NOT NULL THEN
    -- Verify purchase belongs to the same shop AND same supplier
    PERFORM 1 FROM public.purchases
    WHERE id = p_purchase_id
      AND shop_id = p_shop_id
      AND supplier_id = p_supplier_id
      AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Purchase not found for this supplier in this shop';
    END IF;

    -- Derive authoritative unit cost and total purchased quantity from purchase_items
    SELECT COALESCE(SUM(quantity), 0),
           CASE WHEN COALESCE(SUM(quantity), 0) > 0
                THEN round(SUM(line_total) / SUM(quantity), 2)
                ELSE NULL END
    INTO v_purchased_qty, v_cost
    FROM public.purchase_items
    WHERE purchase_id = p_purchase_id
      AND shop_id = p_shop_id
      AND variant_id = p_variant_id;

    IF v_purchased_qty <= 0 OR v_cost IS NULL THEN
      RAISE EXCEPTION 'This product is not part of the selected purchase';
    END IF;

    -- Ensure cumulative returns for this purchase + variant never exceed purchased quantity
    SELECT COALESCE(SUM(quantity), 0)
    INTO v_already_returned
    FROM public.purchase_returns
    WHERE purchase_id = p_purchase_id
      AND shop_id = p_shop_id
      AND variant_id = p_variant_id;

    IF v_already_returned + v_qty > v_purchased_qty THEN
      RAISE EXCEPTION 'Return quantity exceeds purchased quantity (purchased: %, already returned: %, requested: %)',
        v_purchased_qty, v_already_returned, v_qty;
    END IF;
  ELSE
    -- Unlinked return: derive authoritative buying price from variant_costs
    SELECT COALESCE(buying_price, 0.00)
    INTO v_cost
    FROM public.variant_costs
    WHERE variant_id = p_variant_id
      AND shop_id = p_shop_id;

    v_cost := COALESCE(v_cost, 0.00);
  END IF;

  v_total := round(v_qty * v_cost, 2);
  v_date := private.validate_business_date(p_return_date, false);
  v_return_number := private.next_shop_doc_number(p_shop_id, 'purchase_return', 'PR');

  INSERT INTO public.purchase_returns (
    shop_id, supplier_id, purchase_id, return_number, return_date,
    variant_id, quantity, unit_cost, total_amount, reason, created_by
  )
  VALUES (
    p_shop_id, p_supplier_id, p_purchase_id, v_return_number, v_date,
    p_variant_id, v_qty, v_cost, v_total, trim(p_reason), auth.uid()
  )
  RETURNING id INTO v_return_id;

  -- Deduct stock strictly through stock_movements ledger
  INSERT INTO public.stock_movements (
    shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
  )
  VALUES (
    p_shop_id, p_variant_id, 'purchase_return', -v_qty, 'purchase_return', v_return_id,
    v_return_number || ': ' || trim(p_reason), auth.uid()
  );

  -- Reduce supplier balance (NOT clamped at 0: negative balance = supplier owes us credit)
  PERFORM set_config('app.supplier_balance_write', 'true', true);
  UPDATE public.suppliers
  SET balance = balance - v_total
  WHERE id = p_supplier_id;
  PERFORM set_config('app.supplier_balance_write', 'false', true);

  RETURN v_return_id;
END;
$$;

-- 4.5 Record Damaged Goods (deducts stock via ledger, uses authoritative buying_price)
CREATE OR REPLACE FUNCTION public.record_damage(
  p_shop_id uuid,
  p_variant_id uuid,
  p_quantity numeric,
  p_reason text,
  p_damage_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_qty numeric(14, 3);
  v_current_stock numeric(14, 3);
  v_unit_cost numeric(14, 2);
  v_total_cost numeric(14, 2);
  v_damage_id uuid;
  v_date date;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can record damaged goods';
  END IF;

  v_qty := COALESCE(p_quantity, 0)::numeric(14, 3);
  IF v_qty <= 0 THEN
    RAISE EXCEPTION 'Quantity must be greater than 0';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Reason is required for damaged goods';
  END IF;

  SELECT pv.stock_qty, COALESCE(vc.buying_price, 0.00)
  INTO v_current_stock, v_unit_cost
  FROM public.product_variants pv
  LEFT JOIN public.variant_costs vc ON vc.variant_id = pv.id
  WHERE pv.id = p_variant_id AND pv.shop_id = p_shop_id AND pv.deleted_at IS NULL
  FOR UPDATE OF pv;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Product variant not found in this shop';
  END IF;

  IF v_current_stock < v_qty THEN
    RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: -%)', v_current_stock, v_qty;
  END IF;

  v_total_cost := round(v_qty * v_unit_cost, 2);
  v_date := private.validate_business_date(p_damage_date, false);

  INSERT INTO public.damages (
    shop_id, variant_id, quantity, unit_cost, total_cost, reason, damage_date, created_by
  )
  VALUES (
    p_shop_id, p_variant_id, v_qty, v_unit_cost, v_total_cost, trim(p_reason), v_date, auth.uid()
  )
  RETURNING id INTO v_damage_id;

  INSERT INTO public.stock_movements (
    shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
  )
  VALUES (
    p_shop_id, p_variant_id, 'damage', -v_qty, 'damage', v_damage_id, trim(p_reason), auth.uid()
  );

  RETURN v_damage_id;
END;
$$;

-- 4.6 Approve & Apply Stock Count (computes expected vs counted on server, adjusts via ledger)
CREATE OR REPLACE FUNCTION public.apply_stock_count(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_count_id uuid;
  v_count_number text;
  v_item jsonb;
  v_variant_id uuid;
  v_expected numeric(14, 3);
  v_counted numeric(14, 3);
  v_diff numeric(14, 3);
  v_reason text;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'shop_id is required';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can approve stock counts';
  END IF;

  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Count at least one item before approving';
  END IF;

  v_count_number := private.next_shop_doc_number(v_shop_id, 'stock_count', 'SC');

  INSERT INTO public.stock_counts (
    shop_id, count_number, scope_label, status, note, approved_at, approved_by, created_by
  )
  VALUES (
    v_shop_id,
    v_count_number,
    COALESCE(NULLIF(trim(p_payload ->> 'scope_label'), ''), 'All Products'),
    'approved',
    COALESCE(p_payload ->> 'note', ''),
    now(),
    auth.uid(),
    auth.uid()
  )
  RETURNING id INTO v_count_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_variant_id := (v_item ->> 'variant_id')::uuid;
    v_counted := (v_item ->> 'counted_qty')::numeric(14, 3);
    v_reason := COALESCE(trim(v_item ->> 'reason'), 'Stock count adjustment');

    IF v_counted IS NULL OR v_counted < 0 THEN
      RAISE EXCEPTION 'Counted quantity cannot be negative';
    END IF;

    SELECT stock_qty INTO v_expected
    FROM public.product_variants
    WHERE id = v_variant_id AND shop_id = v_shop_id AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant not found in this shop';
    END IF;

    v_diff := v_counted - v_expected;

    INSERT INTO public.stock_count_items (
      shop_id, stock_count_id, variant_id, expected_qty, counted_qty, difference, reason, created_by
    )
    VALUES (
      v_shop_id, v_count_id, v_variant_id, v_expected, v_counted, v_diff, v_reason, auth.uid()
    );

    IF v_diff <> 0 THEN
      INSERT INTO public.stock_movements (
        shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
      )
      VALUES (
        v_shop_id, v_variant_id, 'stock_count', v_diff, 'stock_count', v_count_id,
        v_count_number || ': ' || v_reason, auth.uid()
      );
    END IF;
  END LOOP;

  RETURN v_count_id;
END;
$$;

-- 4.7 Atomic Stock Transfer Between Shops (OWNER AAL2 ONLY)
CREATE OR REPLACE FUNCTION public.transfer_stock(
  p_from_shop_id uuid,
  p_to_shop_id uuid,
  p_items jsonb,
  p_note text DEFAULT '',
  p_transfer_date date DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_transfer_id uuid;
  v_transfer_number text;
  v_date date;
  v_item jsonb;
  v_from_variant_id uuid;
  v_to_variant_id uuid;
  v_qty numeric(14, 3);
  v_from_stock numeric(14, 3);
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to transfer stock between shops';
  END IF;

  IF p_from_shop_id IS NULL OR p_to_shop_id IS NULL OR p_from_shop_id = p_to_shop_id THEN
    RAISE EXCEPTION 'Choose two different shops for stock transfer';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) < 1 THEN
    RAISE EXCEPTION 'Add at least one item to transfer';
  END IF;

  v_date := private.validate_business_date(p_transfer_date, false);
  v_transfer_number := private.next_shop_doc_number(p_from_shop_id, 'stock_transfer', 'TRF');

  INSERT INTO public.stock_transfers (
    from_shop_id, to_shop_id, transfer_number, transfer_date, note, created_by
  )
  VALUES (
    p_from_shop_id, p_to_shop_id, v_transfer_number, v_date, COALESCE(p_note, ''), auth.uid()
  )
  RETURNING id INTO v_transfer_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_items)
  LOOP
    v_from_variant_id := (v_item ->> 'from_variant_id')::uuid;
    v_to_variant_id := (v_item ->> 'to_variant_id')::uuid;
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);

    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Transfer quantity must be greater than 0';
    END IF;

    SELECT stock_qty INTO v_from_stock
    FROM public.product_variants
    WHERE id = v_from_variant_id AND shop_id = p_from_shop_id AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Source item not found in the source shop';
    END IF;

    IF v_from_stock < v_qty THEN
      RAISE EXCEPTION 'Stock cannot go below zero (current: %, requested change: -%)', v_from_stock, v_qty;
    END IF;

    PERFORM 1 FROM public.product_variants
    WHERE id = v_to_variant_id AND shop_id = p_to_shop_id AND deleted_at IS NULL
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Destination item not found in the destination shop';
    END IF;

    INSERT INTO public.stock_transfer_items (
      transfer_id, from_shop_id, to_shop_id, from_variant_id, to_variant_id, quantity, created_by
    )
    VALUES (
      v_transfer_id, p_from_shop_id, p_to_shop_id, v_from_variant_id, v_to_variant_id, v_qty, auth.uid()
    );

    -- Deduct from source shop
    INSERT INTO public.stock_movements (
      shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
    )
    VALUES (
      p_from_shop_id, v_from_variant_id, 'transfer_out', -v_qty, 'stock_transfer', v_transfer_id,
      v_transfer_number || COALESCE(' · ' || NULLIF(trim(p_note), ''), ''), auth.uid()
    );

    -- Add to destination shop
    INSERT INTO public.stock_movements (
      shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
    )
    VALUES (
      p_to_shop_id, v_to_variant_id, 'transfer_in', v_qty, 'stock_transfer', v_transfer_id,
      v_transfer_number || COALESCE(' · ' || NULLIF(trim(p_note), ''), ''), auth.uid()
    );
  END LOOP;

  RETURN v_transfer_id;
END;
$$;

-- 4.8 Soft Delete Supplier (OWNER AAL2 ONLY, blocks if unpaid balance > 0)
CREATE OR REPLACE FUNCTION public.soft_delete_supplier(p_supplier_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance numeric(14, 2);
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to delete suppliers';
  END IF;

  SELECT balance INTO v_balance
  FROM public.suppliers
  WHERE id = p_supplier_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_balance <> 0 THEN
    RAISE EXCEPTION 'Cannot delete a supplier with an unsettled balance (%)', v_balance;
  END IF;

  UPDATE public.suppliers
  SET deleted_at = now(),
      deleted_by = auth.uid(),
      is_active = false
  WHERE id = p_supplier_id;
END;
$$;

-- 4.9 Update `prepare_staff_permanent_delete` to also check Stage 3 business tables
CREATE OR REPLACE FUNCTION public.prepare_staff_permanent_delete(
  p_user_id uuid,
  p_owner_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_profile record;
  v_has_records boolean := false;
  v_anonymized_username text;
  v_anonymized_name text;
BEGIN
  IF p_user_id IS NULL OR p_owner_id IS NULL THEN
    RAISE EXCEPTION 'user_id and owner_id are required';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = p_owner_id
      AND role = 'owner'
      AND is_active = true
      AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Valid active owner is required';
  END IF;

  SELECT id, username, full_name, role, deleted_at
  INTO v_profile
  FROM public.profiles
  WHERE id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Staff profile not found';
  END IF;

  IF v_profile.role = 'owner' THEN
    RAISE EXCEPTION 'Cannot delete the owner account';
  END IF;

  v_has_records :=
    EXISTS (SELECT 1 FROM public.categories WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.brands WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.units WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.custom_field_definitions WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.products WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.product_variants WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.variant_costs WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.combo_items WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_batches WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.serial_numbers WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_movements WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.price_history WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.suppliers WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.purchase_orders WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.purchases WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.purchase_returns WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.supplier_payments WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.damages WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_counts WHERE created_by = p_user_id OR approved_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_transfers WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.audit_log WHERE actor_id = p_user_id);

  DELETE FROM public.shop_members WHERE user_id = p_user_id;

  BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
  EXCEPTION
    WHEN insufficient_privilege THEN
      NULL;
  END;

  IF NOT v_has_records THEN
    DELETE FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object('mode', 'hard_deleted', 'user_id', p_user_id);
  END IF;

  v_anonymized_username := 'deleted_' || substr(replace(p_user_id::text, '-', ''), 1, 12);
  v_anonymized_name := CASE
    WHEN v_profile.full_name LIKE '% (deleted)' THEN v_profile.full_name
    ELSE v_profile.full_name || ' (deleted)'
  END;

  UPDATE public.profiles
  SET username = v_anonymized_username,
      full_name = v_anonymized_name,
      phone = NULL,
      is_active = false,
      app_pin_hash = NULL,
      pin_failed_attempts = 0,
      pin_locked_until = NULL,
      deleted_at = now(),
      deleted_by = p_owner_id
  WHERE id = p_user_id;

  RETURN jsonb_build_object(
    'mode', 'anonymized_deleted',
    'user_id', p_user_id,
    'display_name', v_anonymized_name
  );
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Row Level Security on EVERY Stage 3 Table (Cashiers Completely Blocked!)
-- ----------------------------------------------------------------------------

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.purchase_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supplier_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.damages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_counts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_count_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_transfer_items ENABLE ROW LEVEL SECURITY;

-- Suppliers (owner aal2 + shop manager ONLY)
CREATE POLICY suppliers_select_mgr ON public.suppliers FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id)));
CREATE POLICY suppliers_insert_mgr ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY suppliers_update_mgr ON public.suppliers FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Purchase orders & items (owner aal2 + shop manager ONLY)
CREATE POLICY po_select_mgr ON public.purchase_orders FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id)));
CREATE POLICY po_update_mgr ON public.purchase_orders FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL)
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL);

CREATE POLICY po_items_select_mgr ON public.purchase_order_items FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

-- Purchases, items, returns, supplier payments, damages, stock counts (owner aal2 + shop manager SELECT ONLY; writes via RPCs!)
CREATE POLICY purchases_select_mgr ON public.purchases FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id)));

CREATE POLICY purchase_items_select_mgr ON public.purchase_items FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY purchase_returns_select_mgr ON public.purchase_returns FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY supplier_payments_select_mgr ON public.supplier_payments FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY damages_select_mgr ON public.damages FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY stock_counts_select_mgr ON public.stock_counts FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY stock_count_items_select_mgr ON public.stock_count_items FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

-- Stock transfers (OWNER AAL2 ONLY)
CREATE POLICY stock_transfers_select_owner ON public.stock_transfers FOR SELECT TO authenticated
  USING (private.is_owner_aal2());

CREATE POLICY stock_transfer_items_select_owner ON public.stock_transfer_items FOR SELECT TO authenticated
  USING (private.is_owner_aal2());

-- ----------------------------------------------------------------------------
-- 6. Explicit Least-Privilege Grants (ZERO `anon` or `PUBLIC` access)
-- ----------------------------------------------------------------------------

REVOKE ALL ON
  public.suppliers,
  public.purchase_orders,
  public.purchase_order_items,
  public.purchases,
  public.purchase_items,
  public.purchase_returns,
  public.supplier_payments,
  public.damages,
  public.stock_counts,
  public.stock_count_items,
  public.stock_transfers,
  public.stock_transfer_items
FROM PUBLIC, anon, authenticated;

-- Suppliers: omit `balance`, `deleted_at`, `deleted_by` from INSERT/UPDATE!
GRANT SELECT ON public.suppliers TO authenticated;
GRANT INSERT (shop_id, name, phone, address, notes, is_active, created_by) ON public.suppliers TO authenticated;
GRANT UPDATE (name, phone, address, notes, is_active, updated_at) ON public.suppliers TO authenticated;

-- Purchase orders: SELECT + limited status/note UPDATE (creation via create_purchase_order RPC)
GRANT SELECT ON public.purchase_orders TO authenticated;
GRANT UPDATE (status, note, updated_at) ON public.purchase_orders TO authenticated;

-- All financial, ledger, count, and transfer tables are SELECT-only (writes strictly via RPCs!)
GRANT SELECT ON public.purchase_order_items TO authenticated;
GRANT SELECT ON public.purchases TO authenticated;
GRANT SELECT ON public.purchase_items TO authenticated;
GRANT SELECT ON public.purchase_returns TO authenticated;
GRANT SELECT ON public.supplier_payments TO authenticated;
GRANT SELECT ON public.damages TO authenticated;
GRANT SELECT ON public.stock_counts TO authenticated;
GRANT SELECT ON public.stock_count_items TO authenticated;
GRANT SELECT ON public.stock_transfers TO authenticated;
GRANT SELECT ON public.stock_transfer_items TO authenticated;

GRANT ALL ON
  public.suppliers,
  public.purchase_orders,
  public.purchase_order_items,
  public.purchases,
  public.purchase_items,
  public.purchase_returns,
  public.supplier_payments,
  public.damages,
  public.stock_counts,
  public.stock_count_items,
  public.stock_transfers,
  public.stock_transfer_items
TO service_role;

-- Explicit REVOKE then GRANT on Stage 3 intentional public RPCs
REVOKE EXECUTE ON FUNCTION public.create_purchase_order(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.receive_purchase(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pay_supplier(uuid, uuid, numeric, text, date, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.return_purchase(uuid, uuid, uuid, numeric, text, date, uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_damage(uuid, uuid, numeric, text, date) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.apply_stock_count(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_stock(uuid, uuid, jsonb, text, date) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_supplier(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_purchase_order(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.receive_purchase(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pay_supplier(uuid, uuid, numeric, text, date, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_purchase(uuid, uuid, uuid, numeric, text, date, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_damage(uuid, uuid, numeric, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.apply_stock_count(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_stock(uuid, uuid, jsonb, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_supplier(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) TO service_role;
