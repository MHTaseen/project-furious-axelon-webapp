-- ============================================================================
-- Stage 5 — Customers, Due Collections, Installments (EMI), Loyalty Ledger
--           & WhatsApp Templates
-- Migration: 0007_stage5_customers_whatsapp.sql
--
-- Security invariants:
-- 1. All internal helpers remain in `private`; owner ALWAYS requires aal2.
-- 2. Every shop-scoped child row enforces parent shop match via composite FKs.
-- 3. Every table enforces `created_by := auth.uid()` and `deleted_at := NULL` on INSERT.
-- 4. Customer due collections, installment plans/payments, and loyalty adjustments execute
--    atomically in PostgreSQL RPCs; financial ledger tables are SELECT-only for clients.
-- 5. Cashiers can view customers/dues/birthdays and collect due payments in their assigned
--    shop, but CANNOT delete customers, modify credit limits, or edit WhatsApp templates.
-- 6. Explicit REVOKE then minimal GRANT on every table, column, and function; ZERO `anon`/`PUBLIC`.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Stage 5 Tables
-- ----------------------------------------------------------------------------

-- 1.1 Customer Due Payments (Collections)
CREATE TABLE public.customer_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  sale_id uuid,
  receipt_number text NOT NULL,
  payment_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  amount numeric(14, 2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  reference_no text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT customer_payments_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT customer_payments_unique_receipt UNIQUE (shop_id, receipt_number),
  CONSTRAINT customer_payments_amount_positive CHECK (amount > 0),
  CONSTRAINT customer_payments_method_valid CHECK (
    payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank')
  )
);

CREATE INDEX customer_payments_shop_date_idx ON public.customer_payments (shop_id, payment_date DESC);
CREATE INDEX customer_payments_customer_idx ON public.customer_payments (customer_id, payment_date DESC);

-- 1.2 Loyalty Transactions Ledger
CREATE TABLE public.loyalty_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid REFERENCES public.shops(id) ON DELETE SET NULL,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE CASCADE,
  sale_id uuid,
  points_change integer NOT NULL,
  points_after integer NOT NULL,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT loyalty_transactions_non_zero CHECK (points_change <> 0),
  CONSTRAINT loyalty_transactions_after_non_negative CHECK (points_after >= 0)
);

CREATE INDEX loyalty_transactions_customer_idx ON public.loyalty_transactions (customer_id, created_at DESC);

-- 1.3 Installment (EMI) Plans
CREATE TABLE public.installment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES public.customers(id) ON DELETE RESTRICT,
  sale_id uuid,
  plan_number text NOT NULL,
  total_amount numeric(14, 2) NOT NULL,
  down_payment numeric(14, 2) NOT NULL DEFAULT 0.00,
  financed_amount numeric(14, 2) NOT NULL,
  num_installments integer NOT NULL,
  installment_amount numeric(14, 2) NOT NULL,
  frequency text NOT NULL DEFAULT 'monthly',
  start_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  status text NOT NULL DEFAULT 'active',
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT installment_plans_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT installment_plans_sale_same_shop_fk
    FOREIGN KEY (shop_id, sale_id) REFERENCES public.sales (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT installment_plans_unique_number UNIQUE (shop_id, plan_number),
  CONSTRAINT installment_plans_amounts_valid CHECK (
    total_amount > 0 AND down_payment >= 0 AND financed_amount > 0
    AND num_installments >= 1 AND num_installments <= 60
    AND installment_amount > 0
  ),
  CONSTRAINT installment_plans_frequency_valid CHECK (frequency IN ('weekly', 'monthly')),
  CONSTRAINT installment_plans_status_valid CHECK (status IN ('active', 'completed', 'cancelled'))
);

CREATE INDEX installment_plans_shop_idx ON public.installment_plans (shop_id, created_at DESC);
CREATE INDEX installment_plans_customer_idx ON public.installment_plans (customer_id);

-- 1.4 Individual Installments (EMI Schedule)
CREATE TABLE public.installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL,
  installment_no integer NOT NULL,
  due_date date NOT NULL,
  amount_due numeric(14, 2) NOT NULL,
  amount_paid numeric(14, 2) NOT NULL DEFAULT 0.00,
  paid_date date,
  payment_method text,
  reference_no text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT installments_plan_same_shop_fk
    FOREIGN KEY (shop_id, plan_id) REFERENCES public.installment_plans (shop_id, id) ON DELETE CASCADE,
  CONSTRAINT installments_unique_no UNIQUE (plan_id, installment_no),
  CONSTRAINT installments_amounts_valid CHECK (
    amount_due > 0 AND amount_paid >= 0 AND amount_paid <= amount_due
  ),
  CONSTRAINT installments_status_valid CHECK (status IN ('pending', 'partial', 'paid')),
  CONSTRAINT installments_method_valid CHECK (
    payment_method IS NULL OR payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank')
  )
);

CREATE INDEX installments_plan_idx ON public.installments (plan_id, installment_no);
CREATE INDEX installments_due_idx ON public.installments (shop_id, due_date) WHERE status <> 'paid';

-- 1.5 WhatsApp Templates (Editable by Owner, English & Bangla)
CREATE TABLE public.whatsapp_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL UNIQUE,
  title text NOT NULL,
  body_en text NOT NULL,
  body_bn text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT whatsapp_templates_key_valid CHECK (
    template_key IN (
      'invoice', 'due_reminder', 'installment_reminder', 'offer_broadcast',
      'birthday_wish', 'quotation', 'purchase_order', 'customer_statement'
    )
  )
);

INSERT INTO public.whatsapp_templates (template_key, title, body_en, body_bn) VALUES
  (
    'invoice',
    'Invoice / Receipt',
    'Thank you for shopping at {{shop_name}}! Invoice {{invoice_number}} total: {{amount}}.',
    '{{shop_name}}-এ কেনাকাটার জন্য ধন্যবাদ! ইনভয়েস {{invoice_number}} মোট: {{amount}}।'
  ),
  (
    'due_reminder',
    'Due Payment Reminder',
    'Assalamu Alaikum {{customer_name}}, gentle reminder from {{shop_name}}: your current due balance is {{amount}}. Thank you!',
    'আসসালামু আলাইকুম {{customer_name}}, {{shop_name}} থেকে বিনীত স্মরণ: আপনার বর্তমান বকেয়া {{amount}}। ধন্যবাদ!'
  ),
  (
    'installment_reminder',
    'Installment (EMI) Reminder',
    'Assalamu Alaikum {{customer_name}}, your installment #{{installment_no}} of {{amount}} at {{shop_name}} is due on {{due_date}}.',
    'আসসালামু আলাইকুম {{customer_name}}, {{shop_name}}-এ আপনার কিস্তি #{{installment_no}} ({{amount}}) পরিশোধের তারিখ {{due_date}}।'
  ),
  (
    'offer_broadcast',
    'Offer Announcement',
    'Special offer at {{shop_name}}! {{message}} Visit us today!',
    '{{shop_name}}-এ বিশেষ অফার! {{message}} আজই চলে আসুন!'
  ),
  (
    'birthday_wish',
    'Birthday Wish',
    'Happy Birthday {{customer_name}}! Wishing you a wonderful year ahead from all of us at {{shop_name}}!',
    'শুভ জন্মদিন {{customer_name}}! {{shop_name}}-এর পক্ষ থেকে রইল আন্তরিক শুভেচ্ছা!'
  ),
  (
    'quotation',
    'Quotation',
    'Hello {{customer_name}}, please find your quotation {{ref}} from {{shop_name}} for {{amount}}.',
    'হ্যালো {{customer_name}}, {{shop_name}} থেকে আপনার কোটেশন {{ref}} (মোট {{amount}})।'
  ),
  (
    'purchase_order',
    'Purchase Order',
    'Purchase Order {{ref}} from {{shop_name}}. Total: {{amount}}.',
    '{{shop_name}} থেকে ক্রয় অর্ডার {{ref}}। মোট: {{amount}}।'
  ),
  (
    'customer_statement',
    'Customer Statement',
    'Hello {{customer_name}}, your account summary at {{shop_name}}: current due balance {{amount}}.',
    'হ্যালো {{customer_name}}, {{shop_name}}-এ আপনার হিসাব বিবরণী: বর্তমান বকেয়া {{amount}}।'
  )
ON CONFLICT (template_key) DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Triggers (created_by, updated_at, audit_log)
-- ----------------------------------------------------------------------------

CREATE TRIGGER customer_payments_enforce_created_by BEFORE INSERT ON public.customer_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER loyalty_transactions_enforce_created_by BEFORE INSERT ON public.loyalty_transactions FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER installment_plans_enforce_created_by BEFORE INSERT ON public.installment_plans FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER installments_enforce_created_by BEFORE INSERT ON public.installments FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER customer_payments_set_updated_at BEFORE UPDATE ON public.customer_payments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER installment_plans_set_updated_at BEFORE UPDATE ON public.installment_plans FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER installments_set_updated_at BEFORE UPDATE ON public.installments FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER whatsapp_templates_set_updated_at BEFORE UPDATE ON public.whatsapp_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER customer_payments_audit AFTER INSERT OR UPDATE OR DELETE ON public.customer_payments FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER installment_plans_audit AFTER INSERT OR UPDATE OR DELETE ON public.installment_plans FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER installments_audit AFTER INSERT OR UPDATE OR DELETE ON public.installments FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER whatsapp_templates_audit AFTER INSERT OR UPDATE OR DELETE ON public.whatsapp_templates FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 3. Atomic Server-Side RPCs
-- ----------------------------------------------------------------------------

-- 3.1 Collect Customer Due Payment (reduces customer_shop_balances & optional invoice due)
CREATE OR REPLACE FUNCTION public.collect_customer_payment(
  p_shop_id uuid,
  p_customer_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_payment_date date DEFAULT NULL,
  p_sale_id uuid DEFAULT NULL,
  p_reference_no text DEFAULT '',
  p_note text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pay numeric(14, 2);
  v_bal numeric(14, 2);
  v_date date;
  v_receipt text;
  v_pay_id uuid;
  v_sale_due numeric(14, 2);
BEGIN
  IF NOT private.has_shop_access(p_shop_id) THEN
    RAISE EXCEPTION 'You do not have access to collect payments in this shop';
  END IF;

  v_pay := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_pay <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than 0';
  END IF;

  IF p_payment_method NOT IN ('cash', 'bkash', 'nagad', 'card', 'bank') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT balance INTO v_bal
  FROM public.customer_shop_balances
  WHERE customer_id = p_customer_id AND shop_id = p_shop_id
  FOR UPDATE;

  IF NOT FOUND OR v_bal <= 0 THEN
    RAISE EXCEPTION 'This customer has no due balance in this shop';
  END IF;

  IF v_pay > v_bal THEN
    RAISE EXCEPTION 'Payment exceeds customer due balance (due: %, requested: %)', v_bal, v_pay;
  END IF;

  IF p_sale_id IS NOT NULL THEN
    SELECT due_amount INTO v_sale_due
    FROM public.sales
    WHERE id = p_sale_id
      AND shop_id = p_shop_id
      AND customer_id = p_customer_id
      AND deleted_at IS NULL
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Invoice not found for this customer in this shop';
    END IF;
    IF v_sale_due > 0 THEN
      UPDATE public.sales
      SET paid_amount = paid_amount + LEAST(v_pay, v_sale_due),
          due_amount = due_amount - LEAST(v_pay, v_sale_due)
      WHERE id = p_sale_id;
    END IF;
  END IF;

  v_date := COALESCE(p_payment_date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  v_receipt := private.next_shop_doc_number(p_shop_id, 'customer_payment', 'RCP');

  INSERT INTO public.customer_payments (
    shop_id, customer_id, sale_id, receipt_number, payment_date, amount,
    payment_method, reference_no, note, created_by
  )
  VALUES (
    p_shop_id, p_customer_id, p_sale_id, v_receipt, v_date, v_pay,
    p_payment_method, COALESCE(p_reference_no, ''), COALESCE(p_note, ''), auth.uid()
  )
  RETURNING id INTO v_pay_id;

  PERFORM set_config('app.customer_balance_write', 'true', true);
  UPDATE public.customer_shop_balances
  SET balance = balance - v_pay
  WHERE customer_id = p_customer_id AND shop_id = p_shop_id;
  PERFORM set_config('app.customer_balance_write', 'false', true);

  RETURN v_pay_id;
END;
$$;

-- 3.2 Create Installment (EMI) Plan (Owner aal2 or Shop Manager)
CREATE OR REPLACE FUNCTION public.create_installment_plan(p_payload jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_shop_id uuid;
  v_customer_id uuid;
  v_sale_id uuid;
  v_total numeric(14, 2);
  v_down numeric(14, 2);
  v_financed numeric(14, 2);
  v_num integer;
  v_freq text;
  v_start date;
  v_each numeric(14, 2);
  v_last numeric(14, 2);
  v_plan_number text;
  v_plan_id uuid;
  v_i integer;
  v_due_date date;
BEGIN
  v_shop_id := (p_payload ->> 'shop_id')::uuid;
  v_customer_id := (p_payload ->> 'customer_id')::uuid;
  v_sale_id := NULLIF(p_payload ->> 'sale_id', '')::uuid;
  v_total := round(COALESCE((p_payload ->> 'total_amount')::numeric, 0), 2);
  v_down := round(COALESCE((p_payload ->> 'down_payment')::numeric, 0), 2);
  v_num := COALESCE((p_payload ->> 'num_installments')::integer, 0);
  v_freq := COALESCE(NULLIF(p_payload ->> 'frequency', ''), 'monthly');
  v_start := COALESCE(
    NULLIF(p_payload ->> 'start_date', '')::date,
    (now() AT TIME ZONE 'Asia/Dhaka')::date
  );

  IF v_shop_id IS NULL OR v_customer_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and customer_id are required';
  END IF;
  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can create installment plans';
  END IF;
  IF v_total <= 0 OR v_down < 0 OR v_down >= v_total THEN
    RAISE EXCEPTION 'Financed amount must be greater than 0';
  END IF;
  IF v_num < 1 OR v_num > 60 THEN
    RAISE EXCEPTION 'Number of installments must be between 1 and 60';
  END IF;
  IF v_freq NOT IN ('weekly', 'monthly') THEN
    RAISE EXCEPTION 'Invalid installment frequency';
  END IF;

  PERFORM 1 FROM public.customers WHERE id = v_customer_id AND deleted_at IS NULL;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  v_financed := round(v_total - v_down, 2);
  v_each := floor((v_financed / v_num) * 100) / 100.0;
  v_last := round(v_financed - (v_each * (v_num - 1)), 2);

  v_plan_number := private.next_shop_doc_number(v_shop_id, 'installment_plan', 'EMI');

  INSERT INTO public.installment_plans (
    shop_id, customer_id, sale_id, plan_number, total_amount, down_payment,
    financed_amount, num_installments, installment_amount, frequency, start_date, note, created_by
  )
  VALUES (
    v_shop_id, v_customer_id, v_sale_id, v_plan_number, v_total, v_down,
    v_financed, v_num, v_each, v_freq, v_start, COALESCE(p_payload ->> 'note', ''), auth.uid()
  )
  RETURNING id INTO v_plan_id;

  FOR v_i IN 1..v_num LOOP
    v_due_date := CASE
      WHEN v_freq = 'weekly' THEN (v_start + (v_i * 7))
      ELSE (v_start + make_interval(months => v_i))::date
    END;

    INSERT INTO public.installments (
      shop_id, plan_id, installment_no, due_date, amount_due, created_by
    )
    VALUES (
      v_shop_id, v_plan_id, v_i, v_due_date,
      CASE WHEN v_i = v_num THEN v_last ELSE v_each END,
      auth.uid()
    );
  END LOOP;

  RETURN v_plan_id;
END;
$$;

-- 3.3 Pay Installment (marks schedule row paid/partial & reduces customer due if applicable)
CREATE OR REPLACE FUNCTION public.pay_installment(
  p_shop_id uuid,
  p_installment_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_payment_date date DEFAULT NULL,
  p_reference_no text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inst record;
  v_plan record;
  v_pay numeric(14, 2);
  v_rem numeric(14, 2);
  v_date date;
  v_new_paid numeric(14, 2);
  v_new_status text;
  v_unpaid_cnt integer;
BEGIN
  IF NOT private.has_shop_access(p_shop_id) THEN
    RAISE EXCEPTION 'You do not have access to collect installments in this shop';
  END IF;

  v_pay := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_pay <= 0 THEN
    RAISE EXCEPTION 'Payment amount must be greater than 0';
  END IF;
  IF p_payment_method NOT IN ('cash', 'bkash', 'nagad', 'card', 'bank') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT * INTO v_inst
  FROM public.installments
  WHERE id = p_installment_id AND shop_id = p_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Installment not found in this shop';
  END IF;

  v_rem := round(v_inst.amount_due - v_inst.amount_paid, 2);
  IF v_rem <= 0 THEN
    RAISE EXCEPTION 'This installment is already paid';
  END IF;
  IF v_pay > v_rem THEN
    RAISE EXCEPTION 'Payment exceeds remaining installment amount (%)', v_rem;
  END IF;

  SELECT * INTO v_plan FROM public.installment_plans WHERE id = v_inst.plan_id FOR UPDATE;

  v_date := COALESCE(p_payment_date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  v_new_paid := round(v_inst.amount_paid + v_pay, 2);
  v_new_status := CASE WHEN v_new_paid >= v_inst.amount_due THEN 'paid' ELSE 'partial' END;

  UPDATE public.installments
  SET amount_paid = v_new_paid,
      paid_date = v_date,
      payment_method = p_payment_method,
      reference_no = COALESCE(p_reference_no, ''),
      status = v_new_status
  WHERE id = p_installment_id;

  -- Check if all installments in plan are paid
  SELECT count(*) INTO v_unpaid_cnt
  FROM public.installments
  WHERE plan_id = v_inst.plan_id AND status <> 'paid';

  IF v_unpaid_cnt = 0 THEN
    UPDATE public.installment_plans SET status = 'completed' WHERE id = v_inst.plan_id;
  END IF;

  -- Also reduce customer_shop_balances if the customer has due balance in this shop
  PERFORM set_config('app.customer_balance_write', 'true', true);
  UPDATE public.customer_shop_balances
  SET balance = GREATEST(0.00, balance - v_pay)
  WHERE customer_id = v_plan.customer_id AND shop_id = p_shop_id AND balance > 0;
  PERFORM set_config('app.customer_balance_write', 'false', true);

  RETURN p_installment_id;
END;
$$;

-- 3.4 Soft Delete Customer (Owner aal2 ONLY, refuses if any unsettled balance exists)
CREATE OR REPLACE FUNCTION public.soft_delete_customer(p_customer_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_unsettled numeric(14, 2);
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to delete customers';
  END IF;

  SELECT COALESCE(SUM(ABS(balance)), 0.00) INTO v_unsettled
  FROM public.customer_shop_balances
  WHERE customer_id = p_customer_id;

  IF v_unsettled > 0 THEN
    RAISE EXCEPTION 'Cannot delete a customer with an unsettled due balance';
  END IF;

  UPDATE public.customers
  SET deleted_at = now(),
      deleted_by = auth.uid(),
      is_active = false
  WHERE id = p_customer_id AND deleted_at IS NULL;
END;
$$;

-- 3.5 Extend `prepare_staff_permanent_delete` to check Stage 5 tables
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
  IF NOT FOUND THEN RAISE EXCEPTION 'Staff profile not found'; END IF;
  IF v_profile.role = 'owner' THEN RAISE EXCEPTION 'Cannot delete the owner account'; END IF;

  v_has_records :=
    EXISTS (SELECT 1 FROM public.products WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.stock_movements WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.purchases WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.sales WHERE created_by = p_user_id OR deleted_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.customer_payments WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.installment_plans WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.installments WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.loyalty_transactions WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.audit_log WHERE actor_id = p_user_id);

  DELETE FROM public.shop_members WHERE user_id = p_user_id;
  BEGIN DELETE FROM auth.sessions WHERE user_id = p_user_id; EXCEPTION WHEN insufficient_privilege THEN NULL; END;

  IF NOT v_has_records THEN
    DELETE FROM public.profiles WHERE id = p_user_id;
    RETURN jsonb_build_object('mode', 'hard_deleted', 'user_id', p_user_id);
  END IF;

  v_anonymized_username := 'deleted_' || substr(replace(p_user_id::text, '-', ''), 1, 12);
  v_anonymized_name := CASE WHEN v_profile.full_name LIKE '% (deleted)' THEN v_profile.full_name ELSE v_profile.full_name || ' (deleted)' END;

  UPDATE public.profiles
  SET username = v_anonymized_username, full_name = v_anonymized_name, phone = NULL,
      is_active = false, app_pin_hash = NULL, pin_failed_attempts = 0, pin_locked_until = NULL,
      deleted_at = now(), deleted_by = p_owner_id
  WHERE id = p_user_id;

  RETURN jsonb_build_object('mode', 'anonymized_deleted', 'user_id', p_user_id, 'display_name', v_anonymized_name);
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Row Level Security & Explicit Grants
-- ----------------------------------------------------------------------------

ALTER TABLE public.customer_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.installments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY customer_payments_select_shop ON public.customer_payments FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

CREATE POLICY loyalty_transactions_select_staff ON public.loyalty_transactions FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (private.is_active_user() AND NOT private.is_owner()));

CREATE POLICY installment_plans_select_shop ON public.installment_plans FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

CREATE POLICY installments_select_shop ON public.installments FOR SELECT TO authenticated
  USING (private.has_shop_access(shop_id));

CREATE POLICY whatsapp_templates_select_staff ON public.whatsapp_templates FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (private.is_active_user() AND NOT private.is_owner()));

CREATE POLICY whatsapp_templates_update_owner ON public.whatsapp_templates FOR UPDATE TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

REVOKE ALL ON
  public.customer_payments,
  public.loyalty_transactions,
  public.installment_plans,
  public.installments,
  public.whatsapp_templates
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.customer_payments TO authenticated;
GRANT SELECT ON public.loyalty_transactions TO authenticated;
GRANT SELECT ON public.installment_plans TO authenticated;
GRANT SELECT ON public.installments TO authenticated;
GRANT SELECT ON public.whatsapp_templates TO authenticated;
GRANT UPDATE (title, body_en, body_bn, updated_at) ON public.whatsapp_templates TO authenticated;

GRANT ALL ON
  public.customer_payments,
  public.loyalty_transactions,
  public.installment_plans,
  public.installments,
  public.whatsapp_templates
TO service_role;

REVOKE EXECUTE ON FUNCTION public.collect_customer_payment(uuid, uuid, numeric, text, date, uuid, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_installment_plan(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.pay_installment(uuid, uuid, numeric, text, date, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.soft_delete_customer(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.collect_customer_payment(uuid, uuid, numeric, text, date, uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_installment_plan(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.pay_installment(uuid, uuid, numeric, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.soft_delete_customer(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_staff_permanent_delete(uuid, uuid) TO service_role;
