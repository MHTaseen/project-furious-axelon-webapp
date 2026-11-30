-- ============================================================================
-- Stage 4 — Selling (POS), Customers Base, Offers, Gift Vouchers,
--           Returns, Exchanges & Quotations
-- Migration: 0006_stage4_selling_pos.sql
--
-- Security invariants:
-- 1. All internal helpers stay in `private`; owner ALWAYS requires aal2.
-- 2. Every shop-scoped child row enforces parent shop match via composite FKs.
-- 3. Every table enforces `created_by := auth.uid()` and `deleted_at := NULL` on INSERT.
-- 4. ALL selling prices, offers, discounts, VAT, totals, COGS, dues, vouchers, and
--    loyalty points are computed strictly inside PostgreSQL RPCs — NEVER trusted from client.
-- 5. `sale_item_costs` (COGS at time of sale) is restricted to owner (aal2) + assigned
--    shop manager ONLY — CASHIERS get 0 rows!
-- 6. Cashiers can sell, view/add customers (cannot raise credit_limit), view active offers,
--    and view ONLY their own sales of today (Asia/Dhaka).
-- 7. Explicit REVOKE then minimal GRANT on every table, column, and function; ZERO `anon`/`PUBLIC`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. Add Loyalty Settings Columns to `app_settings`
-- ----------------------------------------------------------------------------

ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS loyalty_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS loyalty_earn_per_100 numeric(10, 2) NOT NULL DEFAULT 1.00,
  ADD COLUMN IF NOT EXISTS loyalty_point_value numeric(10, 2) NOT NULL DEFAULT 1.00;

-- Allow owner to update the new loyalty columns alongside existing settings columns
GRANT UPDATE (
  loyalty_enabled,
  loyalty_earn_per_100,
  loyalty_point_value
) ON public.app_settings TO authenticated;

-- ----------------------------------------------------------------------------
-- 1. Shared Customer Directory & Per-Shop Due Balances
-- ----------------------------------------------------------------------------

CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  phone text,
  email text,
  address text NOT NULL DEFAULT '',
  birthday date,
  customer_type text NOT NULL DEFAULT 'retail',
  credit_limit numeric(14, 2) NOT NULL DEFAULT 0.00,
  loyalty_points integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT customers_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT customers_phone_bd_format CHECK (phone IS NULL OR phone ~ '^\+8801[3-9][0-9]{8}$'),
  CONSTRAINT customers_type_valid CHECK (customer_type IN ('retail', 'wholesale')),
  CONSTRAINT customers_credit_limit_non_negative CHECK (credit_limit >= 0),
  CONSTRAINT customers_loyalty_non_negative CHECK (loyalty_points >= 0)
);

CREATE UNIQUE INDEX customers_unique_phone_idx
  ON public.customers (phone)
  WHERE phone IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX customers_name_trgm_idx
  ON public.customers USING gin (name extensions.gin_trgm_ops);
CREATE INDEX customers_birthday_idx
  ON public.customers (birthday) WHERE birthday IS NOT NULL AND deleted_at IS NULL;

-- Per-shop customer due balance (positive = customer owes shop; negative = shop credit)
CREATE TABLE public.customer_shop_balances (
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  balance numeric(14, 2) NOT NULL DEFAULT 0.00,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (customer_id, shop_id)
);

CREATE INDEX customer_shop_balances_shop_idx ON public.customer_shop_balances (shop_id);

-- Protect customers.loyalty_points & cashier credit_limit tampering
CREATE OR REPLACE FUNCTION public.enforce_customer_guards()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_role public.user_role;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.loyalty_points IS DISTINCT FROM 0
       AND current_setting('app.loyalty_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Loyalty points must start at 0 and only change through sales/loyalty RPCs';
    END IF;
    IF auth.uid() IS NOT NULL AND NEW.credit_limit > 0 THEN
      v_role := private.current_user_role();
      IF v_role = 'cashier' THEN
        RAISE EXCEPTION 'Only the owner or a manager can set a customer credit limit';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.loyalty_points IS DISTINCT FROM OLD.loyalty_points
       AND current_setting('app.loyalty_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Loyalty points can only change through sales/loyalty RPCs';
    END IF;
    IF auth.uid() IS NOT NULL AND NEW.credit_limit IS DISTINCT FROM OLD.credit_limit THEN
      v_role := private.current_user_role();
      IF v_role = 'cashier' THEN
        RAISE EXCEPTION 'Only the owner or a manager can change a customer credit limit';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_customer_guards() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER customers_enforce_guards
  BEFORE INSERT OR UPDATE ON public.customers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_customer_guards();

CREATE OR REPLACE FUNCTION public.enforce_customer_balance_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.customer_balance_write', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Customer balance can only change through sales/return/payment RPCs';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_customer_balance_ledger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER customer_shop_balances_enforce_ledger
  BEFORE INSERT OR UPDATE ON public.customer_shop_balances
  FOR EACH ROW EXECUTE FUNCTION public.enforce_customer_balance_ledger();

-- ----------------------------------------------------------------------------
-- 2. Seasonal Offers & Gift Vouchers
-- ----------------------------------------------------------------------------

CREATE TABLE public.offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  discount_type text NOT NULL,
  discount_value numeric(14, 2) NOT NULL,
  scope_type text NOT NULL DEFAULT 'all',
  scope_id uuid,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT offers_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT offers_name_not_empty CHECK (char_length(trim(name)) >= 1),
  CONSTRAINT offers_discount_type_valid CHECK (discount_type IN ('percent', 'fixed')),
  CONSTRAINT offers_discount_value_valid CHECK (
    discount_value > 0 AND (discount_type <> 'percent' OR discount_value <= 100)
  ),
  CONSTRAINT offers_scope_type_valid CHECK (scope_type IN ('all', 'category', 'brand', 'product')),
  CONSTRAINT offers_window_valid CHECK (ends_at > starts_at)
);

CREATE INDEX offers_shop_active_idx ON public.offers (shop_id, starts_at, ends_at) WHERE deleted_at IS NULL;

CREATE TABLE public.gift_vouchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  code text NOT NULL,
  initial_amount numeric(14, 2) NOT NULL,
  remaining_amount numeric(14, 2) NOT NULL,
  expires_at date,
  is_active boolean NOT NULL DEFAULT true,
  notes text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT gift_vouchers_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT gift_vouchers_code_not_empty CHECK (char_length(trim(code)) >= 3),
  CONSTRAINT gift_vouchers_amounts_valid CHECK (
    initial_amount > 0 AND remaining_amount >= 0 AND remaining_amount <= initial_amount
  )
);

CREATE UNIQUE INDEX gift_vouchers_unique_code_idx
  ON public.gift_vouchers (shop_id, upper(trim(code)))
  WHERE deleted_at IS NULL;

CREATE OR REPLACE FUNCTION public.enforce_voucher_balance_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.remaining_amount IS DISTINCT FROM NEW.initial_amount
       AND current_setting('app.voucher_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Voucher remaining amount must equal initial amount on creation';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF (NEW.remaining_amount IS DISTINCT FROM OLD.remaining_amount
        OR NEW.initial_amount IS DISTINCT FROM OLD.initial_amount)
       AND current_setting('app.voucher_ledger_write', true) IS DISTINCT FROM 'true' THEN
      RAISE EXCEPTION 'Voucher balance can only change through sales RPCs';
    END IF;
    RETURN NEW;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.enforce_voucher_balance_ledger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER gift_vouchers_enforce_ledger
  BEFORE INSERT OR UPDATE ON public.gift_vouchers
  FOR EACH ROW EXECUTE FUNCTION public.enforce_voucher_balance_ledger();

-- ----------------------------------------------------------------------------
-- 3. Sales, Sale Items, Restricted COGS, Payments, Held Bills, Returns, Exchanges & Quotations
-- ----------------------------------------------------------------------------

CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL,
  client_uuid uuid NOT NULL UNIQUE,
  sale_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  price_tier text NOT NULL DEFAULT 'retail',
  subtotal numeric(14, 2) NOT NULL DEFAULT 0.00,
  offer_discount_total numeric(14, 2) NOT NULL DEFAULT 0.00,
  line_discount_total numeric(14, 2) NOT NULL DEFAULT 0.00,
  bill_discount_type text NOT NULL DEFAULT 'none',
  bill_discount_value numeric(14, 2) NOT NULL DEFAULT 0.00,
  bill_discount_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  vat_percent numeric(6, 2) NOT NULL DEFAULT 0.00,
  vat_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  grand_total numeric(14, 2) NOT NULL DEFAULT 0.00,
  paid_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  due_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  loyalty_points_earned integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'completed',
  needs_review boolean NOT NULL DEFAULT false,
  review_note text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sales_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT sales_unique_invoice UNIQUE (shop_id, invoice_number),
  CONSTRAINT sales_price_tier_valid CHECK (price_tier IN ('retail', 'wholesale')),
  CONSTRAINT sales_bill_discount_type_valid CHECK (bill_discount_type IN ('none', 'percent', 'fixed')),
  CONSTRAINT sales_status_valid CHECK (status IN ('completed', 'partial_return', 'returned', 'voided')),
  CONSTRAINT sales_amounts_non_negative CHECK (
    subtotal >= 0 AND offer_discount_total >= 0 AND line_discount_total >= 0
    AND bill_discount_amount >= 0 AND vat_amount >= 0 AND grand_total >= 0
    AND paid_amount >= 0 AND due_amount >= 0 AND paid_amount + due_amount = grand_total
  )
);

CREATE INDEX sales_shop_date_idx ON public.sales (shop_id, sale_date DESC, created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX sales_customer_idx ON public.sales (customer_id) WHERE customer_id IS NOT NULL;
CREATE INDEX sales_created_by_idx ON public.sales (created_by, sale_date DESC);

CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  product_name_snapshot text NOT NULL,
  variant_name_snapshot text NOT NULL DEFAULT 'Default',
  quantity numeric(14, 3) NOT NULL,
  unit_price numeric(14, 2) NOT NULL,
  offer_id uuid,
  offer_discount numeric(14, 2) NOT NULL DEFAULT 0.00,
  discount_type text NOT NULL DEFAULT 'none',
  discount_value numeric(14, 2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  line_total numeric(14, 2) NOT NULL,
  serial_numbers text[] NOT NULL DEFAULT '{}'::text[],
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sale_items_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT sale_items_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT sale_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT sale_items_offer_same_shop_fk
    FOREIGN KEY (shop_id, offer_id) REFERENCES public.offers (shop_id, id) ON DELETE SET NULL,
  CONSTRAINT sale_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT sale_items_discount_type_valid CHECK (discount_type IN ('none', 'percent', 'fixed')),
  CONSTRAINT sale_items_amounts_non_negative CHECK (
    unit_price >= 0 AND offer_discount >= 0 AND discount_amount >= 0 AND line_total >= 0
  )
);

CREATE INDEX sale_items_sale_idx ON public.sale_items (sale_id);
CREATE INDEX sale_items_variant_idx ON public.sale_items (variant_id);

-- STRICTLY RESTRICTED COGS SNAPSHOT TABLE (Owner aal2 + Shop Manager ONLY — NEVER Cashiers!)
CREATE TABLE public.sale_item_costs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL,
  sale_item_id uuid NOT NULL UNIQUE,
  unit_cost numeric(14, 2) NOT NULL DEFAULT 0.00,
  total_cost numeric(14, 2) NOT NULL DEFAULT 0.00,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sale_item_costs_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT sale_item_costs_item_same_shop_fk
    FOREIGN KEY (shop_id, sale_item_id) REFERENCES public.sale_items (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT sale_item_costs_non_negative CHECK (unit_cost >= 0 AND total_cost >= 0)
);

CREATE INDEX sale_item_costs_sale_idx ON public.sale_item_costs (sale_id);

CREATE TABLE public.sale_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL,
  payment_method text NOT NULL,
  amount numeric(14, 2) NOT NULL,
  reference_no text NOT NULL DEFAULT '',
  voucher_id uuid,
  points_redeemed integer NOT NULL DEFAULT 0,
  payment_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sale_payments_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT sale_payments_voucher_same_shop_fk
    FOREIGN KEY (shop_id, voucher_id) REFERENCES public.gift_vouchers (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT sale_payments_method_valid CHECK (
    payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank', 'voucher', 'loyalty')
  ),
  CONSTRAINT sale_payments_amount_positive CHECK (amount > 0)
);

CREATE INDEX sale_payments_sale_idx ON public.sale_payments (sale_id);
CREATE INDEX sale_payments_shop_date_idx ON public.sale_payments (shop_id, payment_date DESC);

CREATE TABLE public.held_bills (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  label text NOT NULL DEFAULT 'Walk-in',
  cart_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL
);

CREATE INDEX held_bills_shop_idx ON public.held_bills (shop_id, created_at DESC);

CREATE TABLE public.sale_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_id uuid NOT NULL,
  customer_id uuid REFERENCES public.customers(id) ON DELETE RESTRICT,
  return_number text NOT NULL,
  return_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  refund_amount numeric(14, 2) NOT NULL,
  refund_method text NOT NULL DEFAULT 'cash',
  restock_condition text NOT NULL DEFAULT 'restock',
  reason text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sale_returns_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT sale_returns_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT sale_returns_unique_number UNIQUE (shop_id, return_number),
  CONSTRAINT sale_returns_refund_non_negative CHECK (refund_amount >= 0),
  CONSTRAINT sale_returns_method_valid CHECK (
    refund_method IN ('cash', 'bkash', 'nagad', 'card', 'bank', 'credit')
  ),
  CONSTRAINT sale_returns_condition_valid CHECK (restock_condition IN ('restock', 'damaged')),
  CONSTRAINT sale_returns_reason_not_empty CHECK (char_length(trim(reason)) >= 1)
);

CREATE INDEX sale_returns_shop_date_idx ON public.sale_returns (shop_id, return_date DESC);
CREATE INDEX sale_returns_sale_idx ON public.sale_returns (sale_id);

CREATE TABLE public.sale_return_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  sale_return_id uuid NOT NULL,
  sale_item_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  quantity numeric(14, 3) NOT NULL,
  unit_refund numeric(14, 2) NOT NULL,
  line_refund numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT sale_return_items_return_same_shop_fk
    FOREIGN KEY (shop_id, sale_return_id) REFERENCES public.sale_returns (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT sale_return_items_sale_item_same_shop_fk
    FOREIGN KEY (shop_id, sale_item_id) REFERENCES public.sale_items (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT sale_return_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT sale_return_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT sale_return_items_refund_non_negative CHECK (unit_refund >= 0 AND line_refund >= 0)
);

CREATE INDEX sale_return_items_return_idx ON public.sale_return_items (sale_return_id);
CREATE INDEX sale_return_items_sale_item_idx ON public.sale_return_items (sale_item_id);

CREATE TABLE public.exchanges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  original_sale_id uuid NOT NULL,
  sale_return_id uuid NOT NULL,
  new_sale_id uuid NOT NULL,
  price_difference numeric(14, 2) NOT NULL DEFAULT 0.00,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT exchanges_orig_sale_same_shop_fk
    FOREIGN KEY (shop_id, original_sale_id) REFERENCES public.sales (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT exchanges_return_same_shop_fk
    FOREIGN KEY (shop_id, sale_return_id) REFERENCES public.sale_returns (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT exchanges_new_sale_same_shop_fk
    FOREIGN KEY (shop_id, new_sale_id) REFERENCES public.sales (shop_id, id) ON DELETE RESTRICT
);

CREATE INDEX exchanges_shop_idx ON public.exchanges (shop_id, created_at DESC);

CREATE TABLE public.quotations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES public.customers(id) ON DELETE SET NULL,
  quotation_number text NOT NULL,
  quote_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  valid_until date,
  price_tier text NOT NULL DEFAULT 'retail',
  subtotal numeric(14, 2) NOT NULL DEFAULT 0.00,
  vat_percent numeric(6, 2) NOT NULL DEFAULT 0.00,
  vat_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  total_amount numeric(14, 2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'draft',
  converted_sale_id uuid,
  note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT quotations_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT quotations_unique_number UNIQUE (shop_id, quotation_number),
  CONSTRAINT quotations_price_tier_valid CHECK (price_tier IN ('retail', 'wholesale')),
  CONSTRAINT quotations_status_valid CHECK (status IN ('draft', 'sent', 'converted', 'cancelled')),
  CONSTRAINT quotations_amounts_non_negative CHECK (
    subtotal >= 0 AND vat_amount >= 0 AND total_amount >= 0
  )
);

CREATE INDEX quotations_shop_date_idx ON public.quotations (shop_id, quote_date DESC) WHERE deleted_at IS NULL;

CREATE TABLE public.quotation_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  quotation_id uuid NOT NULL,
  variant_id uuid NOT NULL,
  product_name_snapshot text NOT NULL,
  variant_name_snapshot text NOT NULL DEFAULT 'Default',
  quantity numeric(14, 3) NOT NULL,
  unit_price numeric(14, 2) NOT NULL,
  line_total numeric(14, 2) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT quotation_items_quote_same_shop_fk
    FOREIGN KEY (shop_id, quotation_id) REFERENCES public.quotations (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT quotation_items_variant_same_shop_fk
    FOREIGN KEY (shop_id, variant_id) REFERENCES public.product_variants (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT quotation_items_qty_positive CHECK (quantity > 0),
  CONSTRAINT quotation_items_prices_non_negative CHECK (unit_price >= 0 AND line_total >= 0)
);

CREATE INDEX quotation_items_quote_idx ON public.quotation_items (quotation_id);

-- ----------------------------------------------------------------------------
-- 4. Standard Audit Forgery, updated_at, and audit_log Triggers
-- ----------------------------------------------------------------------------

CREATE TRIGGER customers_enforce_created_by BEFORE INSERT ON public.customers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER customers_enforce_not_deleted BEFORE INSERT ON public.customers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER offers_enforce_created_by BEFORE INSERT ON public.offers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER offers_enforce_not_deleted BEFORE INSERT ON public.offers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER gift_vouchers_enforce_created_by BEFORE INSERT ON public.gift_vouchers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER gift_vouchers_enforce_not_deleted BEFORE INSERT ON public.gift_vouchers FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER sales_enforce_created_by BEFORE INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER sales_enforce_not_deleted BEFORE INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER sale_items_enforce_created_by BEFORE INSERT ON public.sale_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER sale_item_costs_enforce_created_by BEFORE INSERT ON public.sale_item_costs FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER sale_payments_enforce_created_by BEFORE INSERT ON public.sale_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER held_bills_enforce_created_by BEFORE INSERT ON public.held_bills FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER sale_returns_enforce_created_by BEFORE INSERT ON public.sale_returns FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER sale_return_items_enforce_created_by BEFORE INSERT ON public.sale_return_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER exchanges_enforce_created_by BEFORE INSERT ON public.exchanges FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER quotations_enforce_created_by BEFORE INSERT ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER quotations_enforce_not_deleted BEFORE INSERT ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER quotation_items_enforce_created_by BEFORE INSERT ON public.quotation_items FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER customers_set_updated_at BEFORE UPDATE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER offers_set_updated_at BEFORE UPDATE ON public.offers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER gift_vouchers_set_updated_at BEFORE UPDATE ON public.gift_vouchers FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sales_set_updated_at BEFORE UPDATE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sale_items_set_updated_at BEFORE UPDATE ON public.sale_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sale_item_costs_set_updated_at BEFORE UPDATE ON public.sale_item_costs FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sale_payments_set_updated_at BEFORE UPDATE ON public.sale_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER held_bills_set_updated_at BEFORE UPDATE ON public.held_bills FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sale_returns_set_updated_at BEFORE UPDATE ON public.sale_returns FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER sale_return_items_set_updated_at BEFORE UPDATE ON public.sale_return_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER exchanges_set_updated_at BEFORE UPDATE ON public.exchanges FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER quotations_set_updated_at BEFORE UPDATE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER quotation_items_set_updated_at BEFORE UPDATE ON public.quotation_items FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER customers_audit AFTER INSERT OR UPDATE OR DELETE ON public.customers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER offers_audit AFTER INSERT OR UPDATE OR DELETE ON public.offers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER gift_vouchers_audit AFTER INSERT OR UPDATE OR DELETE ON public.gift_vouchers FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER sales_audit AFTER INSERT OR UPDATE OR DELETE ON public.sales FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER sale_returns_audit AFTER INSERT OR UPDATE OR DELETE ON public.sale_returns FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER exchanges_audit AFTER INSERT OR UPDATE OR DELETE ON public.exchanges FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER quotations_audit AFTER INSERT OR UPDATE OR DELETE ON public.quotations FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 5. Internal Helper in `private`: FEFO Batch Deduction
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.deduct_fefo_batches(
  p_shop_id uuid,
  p_variant_id uuid,
  p_qty numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_remaining numeric(14, 3) := p_qty;
  v_batch record;
  v_take numeric(14, 3);
BEGIN
  IF v_remaining <= 0 THEN
    RETURN;
  END IF;

  PERFORM set_config('app.stock_ledger_write', 'true', true);
  FOR v_batch IN
    SELECT id, qty_remaining
    FROM public.stock_batches
    WHERE shop_id = p_shop_id
      AND variant_id = p_variant_id
      AND qty_remaining > 0
    ORDER BY expiry_date ASC, created_at ASC
    FOR UPDATE
  LOOP
    EXIT WHEN v_remaining <= 0;
    v_take := LEAST(v_batch.qty_remaining, v_remaining);
    UPDATE public.stock_batches
    SET qty_remaining = qty_remaining - v_take
    WHERE id = v_batch.id;
    v_remaining := v_remaining - v_take;
  END LOOP;
  PERFORM set_config('app.stock_ledger_write', 'false', true);
END;
$$;

REVOKE EXECUTE ON FUNCTION private.deduct_fefo_batches(uuid, uuid, numeric) FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 6. Atomic Server-Side Selling RPCs (ALL Money & Stock Computed in PostgreSQL)
-- ----------------------------------------------------------------------------

-- 6.1 Create Sale (Idempotent via client_uuid, DB-authoritative prices/offers/VAT/caps/FEFO/combos/vouchers/loyalty/credit-limit)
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

    IF FOUND AND v_offer.computed_disc > 0 THEN
      v_offer_disc := v_offer.computed_disc;
    ELSE
      v_offer := NULL;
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
      v_qty, v_unit_price, v_offer.id, v_offer_disc, v_disc_type, v_disc_val,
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
      v_voucher := NULL;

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
        v_voucher.id, v_points_redeem, v_sale_date, auth.uid()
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

-- 6.2 Return Sale (Owner aal2 or Shop Manager; DB-computed refund, qty cap, restock or damage)
CREATE OR REPLACE FUNCTION public.return_sale(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_sale_id uuid;
  v_sale record;
  v_refund_method text;
  v_condition text;
  v_reason text;
  v_date date;
  v_return_number text;
  v_return_id uuid;
  v_item jsonb;
  v_sale_item record;
  v_qty numeric(14, 3);
  v_already_ret numeric(14, 3);
  v_unit_refund numeric(14, 2);
  v_line_refund numeric(14, 2);
  v_total_refund numeric(14, 2) := 0.00;
  v_total_sold_qty numeric(14, 3);
  v_total_ret_qty numeric(14, 3);
  v_unit_cost numeric(14, 2);
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_sale_id := (p_payload ->> 'sale_id')::uuid;
  v_refund_method := COALESCE(NULLIF(p_payload ->> 'refund_method', ''), 'cash');
  v_condition := COALESCE(NULLIF(p_payload ->> 'restock_condition', ''), 'restock');
  v_reason := trim(COALESCE(p_payload ->> 'reason', ''));

  IF v_shop_id IS NULL OR v_sale_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and sale_id are required';
  END IF;
  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can process sale returns';
  END IF;
  IF char_length(v_reason) = 0 THEN
    RAISE EXCEPTION 'Return reason is required';
  END IF;
  IF v_refund_method NOT IN ('cash', 'bkash', 'nagad', 'card', 'bank', 'credit') THEN
    RAISE EXCEPTION 'Invalid refund method';
  END IF;
  IF v_condition NOT IN ('restock', 'damaged') THEN
    RAISE EXCEPTION 'Invalid restock condition';
  END IF;
  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Select at least one item to return';
  END IF;

  SELECT id, customer_id, invoice_number, subtotal, offer_discount_total, line_discount_total,
         bill_discount_amount, vat_percent, grand_total, due_amount
  INTO v_sale
  FROM public.sales
  WHERE id = v_sale_id AND shop_id = v_shop_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found in this shop';
  END IF;

  IF v_refund_method = 'credit' AND v_sale.customer_id IS NULL THEN
    RAISE EXCEPTION 'Store credit refund requires a customer on the sale';
  END IF;

  v_date := private.validate_business_date(
    NULLIF(p_payload ->> 'return_date', '')::date,
    false
  );
  v_return_number := private.next_shop_doc_number(v_shop_id, 'sale_return', 'SR');

  INSERT INTO public.sale_returns (
    shop_id, sale_id, customer_id, return_number, return_date,
    refund_amount, refund_method, restock_condition, reason, created_by
  )
  VALUES (
    v_shop_id, v_sale_id, v_sale.customer_id, v_return_number, v_date,
    0.00, v_refund_method, v_condition, v_reason, auth.uid()
  )
  RETURNING id INTO v_return_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Return quantity must be greater than 0';
    END IF;

    SELECT si.id, si.variant_id, si.quantity, si.line_total, p.product_type
    INTO v_sale_item
    FROM public.sale_items si
    JOIN public.product_variants pv ON pv.id = si.variant_id
    JOIN public.products p ON p.id = pv.product_id
    WHERE si.id = (v_item ->> 'sale_item_id')::uuid
      AND si.sale_id = v_sale_id
      AND si.shop_id = v_shop_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Sale item not found on this invoice';
    END IF;

    SELECT COALESCE(SUM(quantity), 0) INTO v_already_ret
    FROM public.sale_return_items
    WHERE sale_item_id = v_sale_item.id AND shop_id = v_shop_id;

    IF v_already_ret + v_qty > v_sale_item.quantity THEN
      RAISE EXCEPTION 'Return quantity exceeds sold quantity (sold: %, already returned: %, requested: %)',
        v_sale_item.quantity, v_already_ret, v_qty;
    END IF;

    -- Authoritative net refund per unit (accounts for line discounts, proportional bill discount & VAT)
    v_unit_refund := round(
      (v_sale_item.line_total / v_sale_item.quantity)
      * CASE
          WHEN (v_sale.subtotal - v_sale.offer_discount_total - v_sale.line_discount_total) > 0
          THEN GREATEST(
            0.0,
            (v_sale.subtotal - v_sale.offer_discount_total - v_sale.line_discount_total - v_sale.bill_discount_amount)
            / (v_sale.subtotal - v_sale.offer_discount_total - v_sale.line_discount_total)
          )
          ELSE 1.0
        END
      * (1 + v_sale.vat_percent / 100.0),
      2
    );
    v_line_refund := round(v_unit_refund * v_qty, 2);
    v_total_refund := v_total_refund + v_line_refund;

    INSERT INTO public.sale_return_items (
      shop_id, sale_return_id, sale_item_id, variant_id, quantity, unit_refund, line_refund, created_by
    )
    VALUES (
      v_shop_id, v_return_id, v_sale_item.id, v_sale_item.variant_id, v_qty, v_unit_refund, v_line_refund, auth.uid()
    );

    IF v_condition = 'restock' THEN
      IF v_sale_item.product_type = 'combo' THEN
        INSERT INTO public.stock_movements (
          shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
        )
        SELECT v_shop_id, ci.component_variant_id, 'sale_return', round(v_qty * ci.quantity, 3),
               'sale_return', v_return_id, v_return_number || ': ' || v_reason, auth.uid()
        FROM public.combo_items ci
        JOIN public.product_variants pv ON pv.id = v_sale_item.variant_id
        WHERE ci.combo_product_id = pv.product_id AND ci.shop_id = v_shop_id;
      ELSE
        INSERT INTO public.stock_movements (
          shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
        )
        VALUES (
          v_shop_id, v_sale_item.variant_id, 'sale_return', v_qty, 'sale_return', v_return_id,
          v_return_number || ': ' || v_reason, auth.uid()
        );
      END IF;
    ELSE
      -- Damaged return: log in damages without restocking sellable inventory
      SELECT COALESCE(vc.buying_price, 0.00) INTO v_unit_cost
      FROM public.variant_costs vc WHERE vc.variant_id = v_sale_item.variant_id;

      INSERT INTO public.damages (
        shop_id, variant_id, quantity, unit_cost, total_cost, reason, damage_date, created_by
      )
      VALUES (
        v_shop_id, v_sale_item.variant_id, v_qty, COALESCE(v_unit_cost, 0.00),
        round(v_qty * COALESCE(v_unit_cost, 0.00), 2),
        'Returned damaged (' || v_return_number || '): ' || v_reason, v_date, auth.uid()
      );
    END IF;
  END LOOP;

  UPDATE public.sale_returns
  SET refund_amount = v_total_refund
  WHERE id = v_return_id;

  -- If refunded as store credit (or offsetting customer due), reduce customer balance
  IF v_sale.customer_id IS NOT NULL AND v_refund_method = 'credit' AND v_total_refund > 0 THEN
    PERFORM set_config('app.customer_balance_write', 'true', true);
    INSERT INTO public.customer_shop_balances (customer_id, shop_id, balance)
    VALUES (v_sale.customer_id, v_shop_id, -v_total_refund)
    ON CONFLICT (customer_id, shop_id)
    DO UPDATE SET balance = public.customer_shop_balances.balance - v_total_refund;
    PERFORM set_config('app.customer_balance_write', 'false', true);
  END IF;

  -- Update sale status (partial_return vs returned)
  SELECT COALESCE(SUM(quantity), 0) INTO v_total_sold_qty FROM public.sale_items WHERE sale_id = v_sale_id;
  SELECT COALESCE(SUM(sri.quantity), 0) INTO v_total_ret_qty
  FROM public.sale_return_items sri
  JOIN public.sale_returns sr ON sr.id = sri.sale_return_id
  WHERE sr.sale_id = v_sale_id;

  UPDATE public.sales
  SET status = CASE WHEN v_total_ret_qty >= v_total_sold_qty THEN 'returned' ELSE 'partial_return' END
  WHERE id = v_sale_id;

  RETURN v_return_id;
END;
$$;

-- 6.3 Exchange Sale (Atomic: returns old item(s) + creates new replacement sale + logs exchange diff)
CREATE OR REPLACE FUNCTION public.exchange_sale(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_orig_sale_id uuid;
  v_orig_sale record;
  v_return_id uuid;
  v_return_amount numeric(14, 2);
  v_new_sale_result jsonb;
  v_new_sale_id uuid;
  v_new_total numeric(14, 2);
  v_diff numeric(14, 2);
  v_exchange_id uuid;
  v_pay_method text;
  v_new_payments jsonb;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_orig_sale_id := (p_payload ->> 'original_sale_id')::uuid;
  v_pay_method := COALESCE(NULLIF(p_payload ->> 'payment_method', ''), 'cash');

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can process exchanges';
  END IF;

  SELECT id, customer_id, price_tier INTO v_orig_sale
  FROM public.sales
  WHERE id = v_orig_sale_id AND shop_id = v_shop_id AND deleted_at IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Original sale not found in this shop';
  END IF;

  -- Step 1: process return of returned item(s)
  v_return_id := public.return_sale(jsonb_build_object(
    'shop_id', v_shop_id,
    'sale_id', v_orig_sale_id,
    'refund_method', v_pay_method,
    'restock_condition', COALESCE(NULLIF(p_payload ->> 'restock_condition', ''), 'restock'),
    'reason', COALESCE(NULLIF(trim(p_payload ->> 'reason'), ''), 'Customer exchange'),
    'items', p_payload -> 'return_items'
  ));

  SELECT refund_amount INTO v_return_amount FROM public.sale_returns WHERE id = v_return_id;

  -- Step 2: create replacement sale settled atomically via internal exchange flag
  PERFORM set_config('app.exchange_sale_write', 'true', true);
  v_new_sale_result := public.create_sale(jsonb_build_object(
    'shop_id', v_shop_id,
    'customer_id', v_orig_sale.customer_id,
    'price_tier', v_orig_sale.price_tier,
    'note', 'Exchange for original invoice',
    'items', p_payload -> 'new_items',
    'exchange_settle_method', v_pay_method
  ));
  PERFORM set_config('app.exchange_sale_write', 'false', true);

  v_new_sale_id := (v_new_sale_result ->> 'sale_id')::uuid;
  v_new_total := (v_new_sale_result ->> 'grand_total')::numeric(14, 2);
  v_diff := round(v_new_total - v_return_amount, 2);

  INSERT INTO public.exchanges (
    shop_id, original_sale_id, sale_return_id, new_sale_id, price_difference, note, created_by
  )
  VALUES (
    v_shop_id, v_orig_sale_id, v_return_id, v_new_sale_id, v_diff,
    COALESCE(p_payload ->> 'reason', 'Exchange'), auth.uid()
  )
  RETURNING id INTO v_exchange_id;

  RETURN jsonb_build_object(
    'exchange_id', v_exchange_id,
    'return_id', v_return_id,
    'new_sale_id', v_new_sale_id,
    'new_invoice_number', v_new_sale_result ->> 'invoice_number',
    'return_amount', v_return_amount,
    'new_total', v_new_total,
    'price_difference', v_diff
  );
END;
$$;

-- 6.4 Create Quotation (DB-authoritative pricing & VAT)
CREATE OR REPLACE FUNCTION public.create_quotation(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_customer_id uuid;
  v_price_tier text;
  v_shop_vat numeric(6, 2);
  v_quote_number text;
  v_quote_id uuid;
  v_item jsonb;
  v_var record;
  v_qty numeric(14, 3);
  v_price numeric(14, 2);
  v_line_total numeric(14, 2);
  v_subtotal numeric(14, 2) := 0.00;
  v_vat_amount numeric(14, 2);
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_customer_id := NULLIF(p_payload ->> 'customer_id', '')::uuid;
  v_price_tier := COALESCE(NULLIF(p_payload ->> 'price_tier', ''), 'retail');

  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'shop_id is required';
  END IF;
  IF NOT private.has_shop_access(v_shop_id) THEN
    RAISE EXCEPTION 'You do not have access to this shop';
  END IF;
  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Add at least one item to the quotation';
  END IF;

  SELECT default_vat_percent INTO v_shop_vat FROM public.shops WHERE id = v_shop_id AND deleted_at IS NULL;
  v_quote_number := private.next_shop_doc_number(v_shop_id, 'quotation', 'QUO');

  INSERT INTO public.quotations (
    shop_id, customer_id, quotation_number, quote_date, valid_until,
    price_tier, vat_percent, status, note, created_by
  )
  VALUES (
    v_shop_id, v_customer_id, v_quote_number,
    private.validate_business_date(NULLIF(p_payload ->> 'quote_date', '')::date, false),
    NULLIF(p_payload ->> 'valid_until', '')::date,
    v_price_tier, v_shop_vat, 'draft', COALESCE(p_payload ->> 'note', ''), auth.uid()
  )
  RETURNING id INTO v_quote_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload -> 'items')
  LOOP
    v_qty := (v_item ->> 'quantity')::numeric(14, 3);
    IF v_qty IS NULL OR v_qty <= 0 THEN
      RAISE EXCEPTION 'Quantity must be greater than 0';
    END IF;

    SELECT pv.id, pv.variant_name, pv.retail_price, pv.wholesale_price, p.name AS product_name
    INTO v_var
    FROM public.product_variants pv
    JOIN public.products p ON p.id = pv.product_id
    WHERE pv.id = (v_item ->> 'variant_id')::uuid
      AND pv.shop_id = v_shop_id AND pv.deleted_at IS NULL AND p.deleted_at IS NULL;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Product variant not found in this shop';
    END IF;

    v_price := CASE WHEN v_price_tier = 'wholesale' AND v_var.wholesale_price > 0
                    THEN v_var.wholesale_price ELSE v_var.retail_price END;
    v_line_total := round(v_qty * v_price, 2);
    v_subtotal := v_subtotal + v_line_total;

    INSERT INTO public.quotation_items (
      shop_id, quotation_id, variant_id, product_name_snapshot, variant_name_snapshot,
      quantity, unit_price, line_total, created_by
    )
    VALUES (
      v_shop_id, v_quote_id, v_var.id, v_var.product_name, v_var.variant_name,
      v_qty, v_price, v_line_total, auth.uid()
    );
  END LOOP;

  v_vat_amount := round(v_subtotal * v_shop_vat / 100.0, 2);
  UPDATE public.quotations
  SET subtotal = v_subtotal,
      vat_amount = v_vat_amount,
      total_amount = v_subtotal + v_vat_amount
  WHERE id = v_quote_id;

  RETURN v_quote_id;
END;
$$;

-- 6.5 Create Gift Voucher (Owner aal2 or Shop Manager)
CREATE OR REPLACE FUNCTION public.create_gift_voucher(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_code text;
  v_amount numeric(14, 2);
  v_voucher_id uuid;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_code := upper(trim(COALESCE(p_payload ->> 'code', '')));
  v_amount := round(COALESCE((p_payload ->> 'initial_amount')::numeric, 0), 2);

  IF v_shop_id IS NULL THEN
    RAISE EXCEPTION 'shop_id is required';
  END IF;
  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can create gift vouchers';
  END IF;
  IF char_length(v_code) < 3 THEN
    RAISE EXCEPTION 'Voucher code must be at least 3 characters';
  END IF;
  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Voucher amount must be greater than 0';
  END IF;

  PERFORM set_config('app.voucher_ledger_write', 'true', true);
  INSERT INTO public.gift_vouchers (
    shop_id, code, initial_amount, remaining_amount, expires_at, notes, created_by
  )
  VALUES (
    v_shop_id, v_code, v_amount, v_amount,
    NULLIF(p_payload ->> 'expires_at', '')::date,
    COALESCE(p_payload ->> 'notes', ''),
    auth.uid()
  )
  RETURNING id INTO v_voucher_id;
  PERFORM set_config('app.voucher_ledger_write', 'false', true);

  RETURN v_voucher_id;
END;
$$;

-- 6.6 Extend `prepare_staff_permanent_delete` to check Stage 4 tables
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
    SELECT 1 FROM public.profiles
    WHERE id = p_owner_id AND role = 'owner' AND is_active = true AND deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Valid active owner is required';
  END IF;

  SELECT id, username, full_name, role, deleted_at INTO v_profile
  FROM public.profiles WHERE id = p_user_id FOR UPDATE;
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
    OR EXISTS (SELECT 1 FROM public.customers WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.offers WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.gift_vouchers WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.sales WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.sale_returns WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.exchanges WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.quotations WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.audit_log WHERE actor_id = p_user_id);

  DELETE FROM public.shop_members WHERE user_id = p_user_id;
  BEGIN
    DELETE FROM auth.sessions WHERE user_id = p_user_id;
  EXCEPTION WHEN insufficient_privilege THEN NULL;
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
  SET username = v_anonymized_username, full_name = v_anonymized_name, phone = NULL,
      is_active = false, app_pin_hash = NULL, pin_failed_attempts = 0, pin_locked_until = NULL,
      deleted_at = now(), deleted_by = p_owner_id
  WHERE id = p_user_id;

  RETURN jsonb_build_object('mode', 'anonymized_deleted', 'user_id', p_user_id, 'display_name', v_anonymized_name);
END;
$$;

-- ----------------------------------------------------------------------------
-- 7. Row Level Security on EVERY Stage 4 Table
-- ----------------------------------------------------------------------------

ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_shop_balances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_item_costs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.held_bills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.exchanges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotation_items ENABLE ROW LEVEL SECURITY;

-- Customers (shared across shops; owner requires aal2; active staff can view/add/edit)
CREATE POLICY customers_select_staff ON public.customers FOR SELECT TO authenticated
  USING (
    private.is_owner_aal2()
    OR (deleted_at IS NULL AND private.is_active_user() AND NOT private.is_owner())
  );
CREATE POLICY customers_insert_staff ON public.customers FOR INSERT TO authenticated
  WITH CHECK (
    private.is_owner_aal2()
    OR (private.is_active_user() AND NOT private.is_owner())
  );
CREATE POLICY customers_update_staff ON public.customers FOR UPDATE TO authenticated
  USING (
    private.is_owner_aal2()
    OR (deleted_at IS NULL AND private.is_active_user() AND NOT private.is_owner())
  )
  WITH CHECK (
    private.is_owner_aal2()
    OR (deleted_at IS NULL AND private.is_active_user() AND NOT private.is_owner())
  );

-- Customer shop balances (SELECT only for shop staff; writes strictly via RPCs)
CREATE POLICY customer_balances_select_shop ON public.customer_shop_balances FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

-- Offers (all shop staff can read active offers for POS; owner/manager write)
CREATE POLICY offers_select_shop ON public.offers FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY offers_insert_mgr ON public.offers FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY offers_update_mgr ON public.offers FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()))
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND (deleted_at IS NULL OR private.is_owner_aal2()));

-- Gift vouchers (all shop staff can read for redemption; owner/manager update active/notes; creation via RPC)
CREATE POLICY vouchers_select_shop ON public.gift_vouchers FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY vouchers_update_mgr ON public.gift_vouchers FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL)
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL);

-- Sales: Owner aal2 + shop manager see all shop sales; Cashier sees ONLY own sales of today (Asia/Dhaka)!
CREATE POLICY sales_select_scoped ON public.sales FOR SELECT TO authenticated
  USING (
    private.is_owner_aal2()
    OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id))
    OR (
      deleted_at IS NULL
      AND private.has_shop_access(shop_id)
      AND private.current_user_role() = 'cashier'
      AND created_by = auth.uid()
      AND sale_date = (now() AT TIME ZONE 'Asia/Dhaka')::date
    )
  );

CREATE POLICY sale_items_select_scoped ON public.sale_items FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_items.sale_id AND s.shop_id = sale_items.shop_id
    )
  );

-- RESTRICTED COGS TABLE: Owner aal2 + Shop Manager ONLY (CASHIERS GET 0 ROWS!)
CREATE POLICY sale_item_costs_select_mgr ON public.sale_item_costs FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

CREATE POLICY sale_payments_select_scoped ON public.sale_payments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.sales s
      WHERE s.id = sale_payments.sale_id AND s.shop_id = sale_payments.shop_id
    )
  );

-- Held bills (shop staff can park/resume/delete within their shop)
CREATE POLICY held_bills_select_shop ON public.held_bills FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));
CREATE POLICY held_bills_insert_shop ON public.held_bills FOR INSERT TO authenticated
  WITH CHECK (private.has_shop_access(shop_id));
CREATE POLICY held_bills_delete_shop ON public.held_bills FOR DELETE TO authenticated
  USING (private.has_shop_access(shop_id));

-- Sale returns, return items & exchanges (Owner aal2 + Shop Manager ONLY)
CREATE POLICY sale_returns_select_mgr ON public.sale_returns FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY sale_return_items_select_mgr ON public.sale_return_items FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY exchanges_select_mgr ON public.exchanges FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

-- Quotations (shop staff can read & update status/note; creation via RPC)
CREATE POLICY quotations_select_shop ON public.quotations FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.has_shop_access(shop_id)));
CREATE POLICY quotations_update_shop ON public.quotations FOR UPDATE TO authenticated
  USING (private.has_shop_access(shop_id) AND deleted_at IS NULL)
  WITH CHECK (private.has_shop_access(shop_id) AND deleted_at IS NULL);
CREATE POLICY quotation_items_select_shop ON public.quotation_items FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

-- ----------------------------------------------------------------------------
-- 8. Explicit Least-Privilege Grants (ZERO `anon` or `PUBLIC` access)
-- ----------------------------------------------------------------------------

REVOKE ALL ON
  public.customers,
  public.customer_shop_balances,
  public.offers,
  public.gift_vouchers,
  public.sales,
  public.sale_items,
  public.sale_item_costs,
  public.sale_payments,
  public.held_bills,
  public.sale_returns,
  public.sale_return_items,
  public.exchanges,
  public.quotations,
  public.quotation_items
FROM PUBLIC, anon, authenticated;

-- Customers: omit loyalty_points, deleted_at, deleted_by from INSERT/UPDATE!
GRANT SELECT ON public.customers TO authenticated;
GRANT INSERT (name, phone, email, address, birthday, customer_type, credit_limit, notes, custom_fields, is_active, created_by)
  ON public.customers TO authenticated;
GRANT UPDATE (name, phone, email, address, birthday, customer_type, credit_limit, notes, custom_fields, is_active, updated_at)
  ON public.customers TO authenticated;

-- Offers
GRANT SELECT ON public.offers TO authenticated;
GRANT INSERT (shop_id, name, discount_type, discount_value, scope_type, scope_id, starts_at, ends_at, is_active, created_by)
  ON public.offers TO authenticated;
GRANT UPDATE (name, discount_type, discount_value, scope_type, scope_id, starts_at, ends_at, is_active, updated_at)
  ON public.offers TO authenticated;

-- Gift vouchers: omit initial_amount & remaining_amount from UPDATE (created via RPC)
GRANT SELECT ON public.gift_vouchers TO authenticated;
GRANT UPDATE (is_active, expires_at, notes, updated_at) ON public.gift_vouchers TO authenticated;

-- Held bills
GRANT SELECT, INSERT, DELETE ON public.held_bills TO authenticated;

-- Quotations: SELECT + limited status/note UPDATE (created via RPC)
GRANT SELECT ON public.quotations TO authenticated;
GRANT UPDATE (status, note, updated_at) ON public.quotations TO authenticated;
GRANT SELECT ON public.quotation_items TO authenticated;

-- Financial & ledger tables: STRICTLY SELECT-ONLY for authenticated!
GRANT SELECT ON public.customer_shop_balances TO authenticated;
GRANT SELECT ON public.sales TO authenticated;
GRANT SELECT ON public.sale_items TO authenticated;
GRANT SELECT ON public.sale_item_costs TO authenticated;
GRANT SELECT ON public.sale_payments TO authenticated;
GRANT SELECT ON public.sale_returns TO authenticated;
GRANT SELECT ON public.sale_return_items TO authenticated;
GRANT SELECT ON public.exchanges TO authenticated;

GRANT ALL ON
  public.customers,
  public.customer_shop_balances,
  public.offers,
  public.gift_vouchers,
  public.sales,
  public.sale_items,
  public.sale_item_costs,
  public.sale_payments,
  public.held_bills,
  public.sale_returns,
  public.sale_return_items,
  public.exchanges,
  public.quotations,
  public.quotation_items
TO service_role;

-- 6.6 Mark Flagged Sale Reviewed (Owner aal2 or assigned Shop Manager ONLY)
CREATE OR REPLACE FUNCTION public.mark_sale_reviewed(p_sale_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
BEGIN
  SELECT shop_id INTO v_shop_id
  FROM public.sales
  WHERE id = p_sale_id AND deleted_at IS NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sale not found';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can mark sales reviewed';
  END IF;

  UPDATE public.sales
  SET needs_review = false
  WHERE id = p_sale_id;
END;
$$;

-- Explicit REVOKE then GRANT on Stage 4 intentional public RPCs
REVOKE EXECUTE ON FUNCTION public.create_sale(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.return_sale(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.exchange_sale(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_quotation(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_gift_voucher(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.mark_sale_reviewed(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.create_sale(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.return_sale(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_sale(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_quotation(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_gift_voucher(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mark_sale_reviewed(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) TO service_role;
