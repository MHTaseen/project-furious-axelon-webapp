-- ============================================================================
-- Migration: 0013_round3_fixes.sql
-- Round 3 Enhancements & Financial Integrity Hardening:
--   1. Collect Due FIFO allocation to oldest unpaid invoices + one-time
--      reconciliation of existing customer payments (fixes INV-BK-0002 etc.)
--   2. One-time Opening Balance per cashbook account (owner aal2 only,
--      recorded as tx_type = 'opening_balance')
--   3. No-negative-account enforcement on ALL cashbook outflows (expenses,
--      supplier payments, purchase payments, sale refunds, withdrawals,
--      account transfers) with owner (aal2) override logged to audit_log
-- Rules enforced:
--   - New migration file only (0001-0012 untouched)
--   - SET search_path = '' on every function
--   - Explicit REVOKE/GRANT per function (zero anon/PUBLIC execute)
--   - Owner privileges ALWAYS require private.is_owner_aal2()
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Allow 'opening_balance' in cash_transactions.tx_type
-- ----------------------------------------------------------------------------

ALTER TABLE public.cash_transactions
  DROP CONSTRAINT IF EXISTS cash_transactions_type_valid;

ALTER TABLE public.cash_transactions
  ADD CONSTRAINT cash_transactions_type_valid CHECK (
    tx_type IN (
      'sale', 'due_collection', 'installment', 'expense', 'supplier_payment',
      'sale_refund', 'owner_withdrawal', 'transfer_in', 'transfer_out',
      'opening', 'opening_balance'
    )
  );

-- ----------------------------------------------------------------------------
-- 2. Enforce No Negative Cashbook Accounts (with logged Owner aal2 Override)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.apply_cash_transaction_ledger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_acc_name text;
  v_curr_bal numeric(14, 2);
  v_delta numeric(14, 2);
  v_new_bal numeric(14, 2);
  v_override boolean;
BEGIN
  SELECT name, balance
  INTO v_acc_name, v_curr_bal
  FROM public.cash_accounts
  WHERE id = NEW.account_id AND shop_id = NEW.shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash account not found in shop';
  END IF;

  v_delta := CASE WHEN NEW.direction = 'in' THEN NEW.amount ELSE -NEW.amount END;
  v_new_bal := round(v_curr_bal + v_delta, 2);

  IF NEW.direction = 'out' AND v_new_bal < 0 THEN
    v_override := (
      current_setting('app.allow_negative_cash_override', true) = 'true'
      AND private.is_owner_aal2()
    );

    IF NOT v_override THEN
      RAISE EXCEPTION 'Not enough money in % (৳% available). Pay from another account?',
        v_acc_name, to_char(v_curr_bal, 'FM999,999,990.00');
    END IF;

    INSERT INTO public.audit_log (
      table_name, record_id, action, actor_id, shop_id, old_data, new_data
    )
    VALUES (
      'cash_accounts',
      NEW.account_id,
      'UPDATE',
      auth.uid(),
      NEW.shop_id,
      jsonb_build_object(
        'account_name', v_acc_name,
        'balance', v_curr_bal
      ),
      jsonb_build_object(
        'override_negative_balance', true,
        'account_name', v_acc_name,
        'balance', v_new_bal,
        'tx_type', NEW.tx_type,
        'amount', NEW.amount,
        'note', NEW.note
      )
    );
  END IF;

  PERFORM set_config('app.cash_ledger_write', 'true', true);
  UPDATE public.cash_accounts
  SET balance = v_new_bal,
      updated_at = now()
  WHERE id = NEW.account_id AND shop_id = NEW.shop_id;
  PERFORM set_config('app.cash_ledger_write', 'false', true);

  NEW.balance_after := v_new_bal;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.apply_cash_transaction_ledger() FROM PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 3. One-Time Opening Balance RPC for Cashbook Accounts (OWNER AAL2 ONLY)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.set_account_opening_balance(
  p_shop_id uuid,
  p_account_id uuid,
  p_amount numeric,
  p_note text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_amt numeric(14, 2);
  v_acc_name text;
  v_tx_id uuid;
  v_today date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to set opening balances';
  END IF;

  v_amt := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_amt <= 0 THEN
    RAISE EXCEPTION 'Opening balance must be greater than 0';
  END IF;

  SELECT name INTO v_acc_name
  FROM public.cash_accounts
  WHERE id = p_account_id AND shop_id = p_shop_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Cash account not found in this shop';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.cash_transactions
    WHERE account_id = p_account_id
      AND shop_id = p_shop_id
      AND tx_type IN ('opening_balance', 'opening')
  ) THEN
    RAISE EXCEPTION 'Opening balance has already been set for %', v_acc_name;
  END IF;

  INSERT INTO public.cash_transactions (
    shop_id, account_id, direction, tx_type, amount, tx_date, note, created_by
  )
  VALUES (
    p_shop_id,
    p_account_id,
    'in',
    'opening_balance',
    v_amt,
    v_today,
    COALESCE(NULLIF(trim(p_note), ''), 'Opening balance'),
    auth.uid()
  )
  RETURNING id INTO v_tx_id;

  RETURN v_tx_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.set_account_opening_balance(uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_account_opening_balance(uuid, uuid, numeric, text) TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. FIFO Invoice Allocation in collect_customer_payment + Reconcile Existing
-- ----------------------------------------------------------------------------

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
  v_remaining numeric(14, 2);
  v_apply numeric(14, 2);
  v_sale_due numeric(14, 2);
  v_inv record;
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

  v_date := private.validate_business_date(p_payment_date, false);
  v_receipt := private.next_shop_doc_number(p_shop_id, 'customer_payment', 'RCP');

  -- Record payment first (fires closed-day lock & cashbook auto-post)
  INSERT INTO public.customer_payments (
    shop_id, customer_id, sale_id, receipt_number, payment_date, amount,
    payment_method, reference_no, note, created_by
  )
  VALUES (
    p_shop_id, p_customer_id, p_sale_id, v_receipt, v_date, v_pay,
    p_payment_method, COALESCE(p_reference_no, ''), COALESCE(p_note, ''), auth.uid()
  )
  RETURNING id INTO v_pay_id;

  v_remaining := v_pay;

  -- If a specific invoice was chosen, apply to it first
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
      v_apply := LEAST(v_remaining, v_sale_due);
      UPDATE public.sales
      SET paid_amount = round(paid_amount + v_apply, 2),
          due_amount = round(due_amount - v_apply, 2)
      WHERE id = p_sale_id;
      v_remaining := round(v_remaining - v_apply, 2);
    END IF;
  END IF;

  -- Allocate remaining payment FIFO across oldest unpaid invoices in this shop
  IF v_remaining > 0 THEN
    FOR v_inv IN
      SELECT id, due_amount
      FROM public.sales
      WHERE shop_id = p_shop_id
        AND customer_id = p_customer_id
        AND due_amount > 0
        AND deleted_at IS NULL
        AND (p_sale_id IS NULL OR id <> p_sale_id)
      ORDER BY sale_date ASC, created_at ASC, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_remaining <= 0;
      v_apply := LEAST(v_remaining, v_inv.due_amount);
      UPDATE public.sales
      SET paid_amount = round(paid_amount + v_apply, 2),
          due_amount = round(due_amount - v_apply, 2)
      WHERE id = v_inv.id;
      v_remaining := round(v_remaining - v_apply, 2);
    END LOOP;
  END IF;

  -- Reduce customer's shop balance by the full payment (any leftover beyond invoices reduces general due)
  PERFORM set_config('app.customer_balance_write', 'true', true);
  UPDATE public.customer_shop_balances
  SET balance = round(balance - v_pay, 2)
  WHERE customer_id = p_customer_id AND shop_id = p_shop_id;
  PERFORM set_config('app.customer_balance_write', 'false', true);

  RETURN v_pay_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.collect_customer_payment(uuid, uuid, numeric, text, date, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.collect_customer_payment(uuid, uuid, numeric, text, date, uuid, text, text) TO authenticated;

-- One-time idempotent reconciliation for existing payments (e.g. INV-BK-0002 Rahim):
-- For any (shop_id, customer_id) where SUM(sales.due_amount) exceeds their actual
-- customer_shop_balances.balance, apply the difference FIFO to oldest unpaid invoices.
DO $$
DECLARE
  v_pair record;
  v_inv record;
  v_excess numeric(14, 2);
  v_apply numeric(14, 2);
BEGIN
  FOR v_pair IN
    SELECT
      s.shop_id,
      s.customer_id,
      round(SUM(s.due_amount), 2) AS total_inv_due,
      round(GREATEST(0.00, COALESCE(b.balance, 0.00)), 2) AS current_bal
    FROM public.sales s
    LEFT JOIN public.customer_shop_balances b
      ON b.shop_id = s.shop_id AND b.customer_id = s.customer_id
    WHERE s.customer_id IS NOT NULL
      AND s.due_amount > 0
      AND s.deleted_at IS NULL
    GROUP BY s.shop_id, s.customer_id, b.balance
    HAVING round(SUM(s.due_amount), 2) > round(GREATEST(0.00, COALESCE(b.balance, 0.00)), 2)
  LOOP
    v_excess := round(v_pair.total_inv_due - v_pair.current_bal, 2);
    FOR v_inv IN
      SELECT id, due_amount
      FROM public.sales
      WHERE shop_id = v_pair.shop_id
        AND customer_id = v_pair.customer_id
        AND due_amount > 0
        AND deleted_at IS NULL
      ORDER BY sale_date ASC, created_at ASC, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN v_excess <= 0;
      v_apply := LEAST(v_excess, v_inv.due_amount);
      UPDATE public.sales
      SET paid_amount = round(paid_amount + v_apply, 2),
          due_amount = round(due_amount - v_apply, 2)
      WHERE id = v_inv.id;
      v_excess := round(v_excess - v_apply, 2);
    END LOOP;
  END LOOP;
END;
$$;

-- ----------------------------------------------------------------------------
-- 5. Add Owner Negative-Balance Override Parameter to Outflow RPCs
--    (Dropped old signatures cleanly before recreating with DEFAULT false)
-- ----------------------------------------------------------------------------

-- 5.1 record_expense
DROP FUNCTION IF EXISTS public.record_expense(uuid, uuid, numeric, text, date, text);

CREATE OR REPLACE FUNCTION public.record_expense(
  p_shop_id uuid,
  p_category_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_expense_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_allow_negative_override boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_amt numeric(14, 2);
  v_date date;
  v_exp_id uuid;
  v_cat_name text;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can record expenses';
  END IF;
  IF p_allow_negative_override AND NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) can override a negative account balance';
  END IF;

  v_amt := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_amt <= 0 THEN RAISE EXCEPTION 'Expense amount must be greater than 0'; END IF;
  IF p_payment_method NOT IN ('cash', 'bkash', 'nagad', 'card', 'bank') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT name INTO v_cat_name FROM public.expense_categories
  WHERE id = p_category_id AND shop_id = p_shop_id AND deleted_at IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'Expense category not found in this shop'; END IF;

  v_date := private.validate_business_date(p_expense_date, false);

  INSERT INTO public.expenses (shop_id, category_id, amount, payment_method, expense_date, note, created_by)
  VALUES (p_shop_id, p_category_id, v_amt, p_payment_method, v_date, COALESCE(p_note, ''), auth.uid())
  RETURNING id INTO v_exp_id;

  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'true', true);
  END IF;
  PERFORM private.post_cash_entry(
    p_shop_id, p_payment_method, 'out', 'expense', v_amt, 'expense', v_exp_id, v_date,
    v_cat_name || COALESCE(' · ' || NULLIF(trim(p_note), ''), '')
  );
  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'false', true);
  END IF;

  RETURN v_exp_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_expense(uuid, uuid, numeric, text, date, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_expense(uuid, uuid, numeric, text, date, text, boolean) TO authenticated;

-- 5.2 record_owner_withdrawal
DROP FUNCTION IF EXISTS public.record_owner_withdrawal(uuid, numeric, text, date, text);

CREATE OR REPLACE FUNCTION public.record_owner_withdrawal(
  p_shop_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_withdrawal_date date DEFAULT NULL,
  p_note text DEFAULT '',
  p_allow_negative_override boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_amt numeric(14, 2);
  v_date date;
  v_wid uuid;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to record owner withdrawals';
  END IF;
  v_amt := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_amt <= 0 THEN RAISE EXCEPTION 'Withdrawal amount must be greater than 0'; END IF;
  IF p_payment_method NOT IN ('cash', 'bkash', 'nagad', 'bank') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;
  v_date := private.validate_business_date(p_withdrawal_date, false);

  INSERT INTO public.owner_withdrawals (shop_id, amount, payment_method, withdrawal_date, note, created_by)
  VALUES (p_shop_id, v_amt, p_payment_method, v_date, COALESCE(p_note, ''), auth.uid())
  RETURNING id INTO v_wid;

  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'true', true);
  END IF;
  PERFORM private.post_cash_entry(
    p_shop_id, p_payment_method, 'out', 'owner_withdrawal', v_amt, 'owner_withdrawal', v_wid, v_date,
    COALESCE(NULLIF(trim(p_note), ''), 'Owner withdrawal')
  );
  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'false', true);
  END IF;

  RETURN v_wid;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.record_owner_withdrawal(uuid, numeric, text, date, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_owner_withdrawal(uuid, numeric, text, date, text, boolean) TO authenticated;

-- 5.3 transfer_cash_between_accounts
DROP FUNCTION IF EXISTS public.transfer_cash_between_accounts(uuid, uuid, uuid, numeric, text);

CREATE OR REPLACE FUNCTION public.transfer_cash_between_accounts(
  p_shop_id uuid,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_note text DEFAULT '',
  p_allow_negative_override boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_amt numeric(14, 2);
  v_date date := (now() AT TIME ZONE 'Asia/Dhaka')::date;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to transfer between cashbook accounts';
  END IF;
  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'Choose two different accounts to transfer between';
  END IF;
  v_amt := round(COALESCE(p_amount, 0)::numeric, 2);
  IF v_amt <= 0 THEN RAISE EXCEPTION 'Transfer amount must be greater than 0'; END IF;

  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'true', true);
  END IF;
  INSERT INTO public.cash_transactions (shop_id, account_id, direction, tx_type, amount, tx_date, note, created_by)
  VALUES (p_shop_id, p_from_account_id, 'out', 'transfer_out', v_amt, v_date, COALESCE(NULLIF(trim(p_note), ''), 'Account transfer out'), auth.uid());
  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'false', true);
  END IF;

  INSERT INTO public.cash_transactions (shop_id, account_id, direction, tx_type, amount, tx_date, note, created_by)
  VALUES (p_shop_id, p_to_account_id, 'in', 'transfer_in', v_amt, v_date, COALESCE(NULLIF(trim(p_note), ''), 'Account transfer in'), auth.uid());
END;
$$;

REVOKE EXECUTE ON FUNCTION public.transfer_cash_between_accounts(uuid, uuid, uuid, numeric, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_cash_between_accounts(uuid, uuid, uuid, numeric, text, boolean) TO authenticated;

-- 5.4 pay_supplier
DROP FUNCTION IF EXISTS public.pay_supplier(uuid, uuid, numeric, text, date, uuid, text, text);

CREATE OR REPLACE FUNCTION public.pay_supplier(
  p_shop_id uuid,
  p_supplier_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_payment_date date DEFAULT NULL,
  p_purchase_id uuid DEFAULT NULL,
  p_reference_no text DEFAULT '',
  p_note text DEFAULT '',
  p_allow_negative_override boolean DEFAULT false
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
  IF p_allow_negative_override AND NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) can override a negative account balance';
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

  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'true', true);
  END IF;
  INSERT INTO public.supplier_payments (
    shop_id, supplier_id, purchase_id, payment_date, amount, payment_method, reference_no, note, created_by
  )
  VALUES (
    p_shop_id, p_supplier_id, p_purchase_id, v_pay_date, v_pay_amount,
    COALESCE(NULLIF(p_payment_method, ''), 'cash'), COALESCE(p_reference_no, ''), COALESCE(p_note, ''), auth.uid()
  )
  RETURNING id INTO v_payment_id;
  IF p_allow_negative_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'false', true);
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.pay_supplier(uuid, uuid, numeric, text, date, uuid, text, text, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pay_supplier(uuid, uuid, numeric, text, date, uuid, text, text, boolean) TO authenticated;

-- 5.5 receive_purchase (reads optional allow_negative_override from jsonb payload)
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
  v_allow_override boolean;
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
  v_allow_override := COALESCE((p_payload ->> 'allow_negative_override')::boolean, false);

  IF v_shop_id IS NULL OR v_supplier_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and supplier_id are required';
  END IF;

  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can record purchases';
  END IF;

  IF v_allow_override AND NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) can override a negative account balance';
  END IF;

  IF jsonb_typeof(p_payload -> 'items') <> 'array' OR jsonb_array_length(p_payload -> 'items') < 1 THEN
    RAISE EXCEPTION 'Add at least one item to the purchase';
  END IF;

  PERFORM 1 FROM public.suppliers
  WHERE id = v_supplier_id AND shop_id = v_shop_id AND deleted_at IS NULL
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Supplier not found in this shop';
  END IF;

  IF v_po_id IS NOT NULL THEN
    SELECT supplier_id, status
    INTO v_po_supplier_id, v_po_status
    FROM public.purchase_orders
    WHERE id = v_po_id AND shop_id = v_shop_id AND deleted_at IS NULL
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

    INSERT INTO public.stock_movements (
      shop_id, variant_id, movement_type, qty_change, reference_type, reference_id, note, created_by
    )
    VALUES (
      v_shop_id, v_variant_id, 'purchase', v_qty, 'purchase', v_purchase_id,
      'Purchase ' || v_purchase_number, auth.uid()
    );

    INSERT INTO public.variant_costs (shop_id, variant_id, buying_price, created_by)
    VALUES (v_shop_id, v_variant_id, v_cost, auth.uid())
    ON CONFLICT (variant_id) DO UPDATE
      SET buying_price = EXCLUDED.buying_price;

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

  IF v_paid > 0 THEN
    IF v_allow_override THEN
      PERFORM set_config('app.allow_negative_cash_override', 'true', true);
    END IF;
    INSERT INTO public.supplier_payments (
      shop_id, supplier_id, purchase_id, payment_date, amount, payment_method, reference_no, note, created_by
    )
    VALUES (
      v_shop_id, v_supplier_id, v_purchase_id, v_purchase_date, v_paid,
      v_payment_method, v_payment_ref, 'Payment for ' || v_purchase_number, auth.uid()
    );
    IF v_allow_override THEN
      PERFORM set_config('app.allow_negative_cash_override', 'false', true);
    END IF;
  END IF;

  IF v_due > 0 THEN
    PERFORM set_config('app.supplier_balance_write', 'true', true);
    UPDATE public.suppliers
    SET balance = balance + v_due
    WHERE id = v_supplier_id;
    PERFORM set_config('app.supplier_balance_write', 'false', true);
  END IF;

  IF v_po_id IS NOT NULL THEN
    UPDATE public.purchase_orders
    SET status = 'received',
        converted_purchase_id = v_purchase_id
    WHERE id = v_po_id AND shop_id = v_shop_id AND deleted_at IS NULL;
  END IF;

  RETURN v_purchase_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.receive_purchase(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.receive_purchase(jsonb) TO authenticated;

-- 5.6 return_sale (reads optional allow_negative_override from jsonb payload)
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
  v_allow_override boolean;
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
  v_allow_override := COALESCE((p_payload ->> 'allow_negative_override')::boolean, false);

  IF v_shop_id IS NULL OR v_sale_id IS NULL THEN
    RAISE EXCEPTION 'shop_id and sale_id are required';
  END IF;
  IF NOT private.is_shop_manager_or_owner(v_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can process sale returns';
  END IF;
  IF v_allow_override AND NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) can override a negative account balance';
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

  IF v_allow_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'true', true);
  END IF;
  UPDATE public.sale_returns
  SET refund_amount = v_total_refund
  WHERE id = v_return_id;
  IF v_allow_override THEN
    PERFORM set_config('app.allow_negative_cash_override', 'false', true);
  END IF;

  IF v_sale.customer_id IS NOT NULL AND v_refund_method = 'credit' AND v_total_refund > 0 THEN
    PERFORM set_config('app.customer_balance_write', 'true', true);
    INSERT INTO public.customer_shop_balances (customer_id, shop_id, balance)
    VALUES (v_sale.customer_id, v_shop_id, -v_total_refund)
    ON CONFLICT (customer_id, shop_id)
    DO UPDATE SET balance = public.customer_shop_balances.balance - v_total_refund;
    PERFORM set_config('app.customer_balance_write', 'false', true);
  END IF;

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

REVOKE EXECUTE ON FUNCTION public.return_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.return_sale(jsonb) TO authenticated;

-- 5.7 exchange_sale (forward optional allow_negative_override to return_sale)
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

  v_return_id := public.return_sale(jsonb_build_object(
    'shop_id', v_shop_id,
    'sale_id', v_orig_sale_id,
    'refund_method', v_pay_method,
    'restock_condition', COALESCE(NULLIF(p_payload ->> 'restock_condition', ''), 'restock'),
    'reason', COALESCE(NULLIF(trim(p_payload ->> 'reason'), ''), 'Customer exchange'),
    'allow_negative_override', COALESCE((p_payload ->> 'allow_negative_override')::boolean, false),
    'items', p_payload -> 'return_items'
  ));

  SELECT refund_amount INTO v_return_amount FROM public.sale_returns WHERE id = v_return_id;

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

REVOKE EXECUTE ON FUNCTION public.exchange_sale(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_sale(jsonb) TO authenticated;
