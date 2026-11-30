-- ============================================================================
-- Stage 6 — Money: Expenses, Automatic Cashbook, Account Transfers,
--           Owner Withdrawals, Daily Cash Closing & Profit Calculations
-- Migration: 0008_stage6_money.sql
--
-- Security invariants (Section 5.2 & Section 11.2):
-- 1. Cashiers get 0 rows on EVERY Stage 6 table and cannot call any Stage 6 RPC.
-- 2. Managers can view/record expenses & daily closings for their assigned shop ONLY;
--    Managers get 0 rows on `cash_accounts`, `cash_transactions`, and `owner_withdrawals`!
-- 3. Owner ALWAYS requires aal2 (`private.is_owner_aal2()`).
-- 4. Cashbook balances update ONLY through immutable `cash_transactions` ledger triggers.
-- 5. Daily closings cannot be edited once closed; only owner (aal2) can reopen with a reason.
-- 6. Gross profit = net_sales - COGS (`sale_item_costs`); Net profit = gross_profit - expenses
--    (owner withdrawals are strictly separate and NEVER treated as expenses).
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Stage 6 Tables
-- ----------------------------------------------------------------------------

CREATE TABLE public.expense_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT expense_categories_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT expense_categories_name_not_empty CHECK (char_length(trim(name)) >= 1)
);

CREATE UNIQUE INDEX expense_categories_unique_name_idx
  ON public.expense_categories (shop_id, lower(trim(name)))
  WHERE deleted_at IS NULL;

CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  category_id uuid NOT NULL,
  amount numeric(14, 2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  expense_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  note text NOT NULL DEFAULT '',
  deleted_at timestamptz,
  deleted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT expenses_category_same_shop_fk
    FOREIGN KEY (shop_id, category_id) REFERENCES public.expense_categories (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT expenses_amount_positive CHECK (amount > 0),
  CONSTRAINT expenses_method_valid CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'card', 'bank'))
);

CREATE INDEX expenses_shop_date_idx ON public.expenses (shop_id, expense_date DESC) WHERE deleted_at IS NULL;

-- Cashbook Accounts per Shop (OWNER AAL2 ONLY!)
CREATE TABLE public.cash_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  account_type text NOT NULL,
  name text NOT NULL,
  balance numeric(14, 2) NOT NULL DEFAULT 0.00,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cash_accounts_shop_id_id_unique UNIQUE (shop_id, id),
  CONSTRAINT cash_accounts_unique_type UNIQUE (shop_id, account_type),
  CONSTRAINT cash_accounts_type_valid CHECK (account_type IN ('cash', 'bank', 'bkash', 'nagad'))
);

-- Immutable Cashbook Transactions Ledger (OWNER AAL2 ONLY!)
CREATE TABLE public.cash_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  direction text NOT NULL,
  tx_type text NOT NULL,
  amount numeric(14, 2) NOT NULL,
  balance_after numeric(14, 2) NOT NULL DEFAULT 0.00,
  reference_type text,
  reference_id uuid,
  tx_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT cash_transactions_account_same_shop_fk
    FOREIGN KEY (shop_id, account_id) REFERENCES public.cash_accounts (shop_id, id) ON DELETE RESTRICT,
  CONSTRAINT cash_transactions_direction_valid CHECK (direction IN ('in', 'out')),
  CONSTRAINT cash_transactions_type_valid CHECK (
    tx_type IN (
      'sale', 'due_collection', 'installment', 'expense', 'supplier_payment',
      'sale_refund', 'owner_withdrawal', 'transfer_in', 'transfer_out', 'opening'
    )
  ),
  CONSTRAINT cash_transactions_amount_positive CHECK (amount > 0)
);

CREATE INDEX cash_transactions_shop_date_idx ON public.cash_transactions (shop_id, tx_date DESC, created_at DESC);
CREATE INDEX cash_transactions_account_idx ON public.cash_transactions (account_id, created_at DESC);

-- Owner Withdrawals (OWNER AAL2 ONLY, strictly separate from expenses/profit)
CREATE TABLE public.owner_withdrawals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  amount numeric(14, 2) NOT NULL,
  payment_method text NOT NULL DEFAULT 'cash',
  withdrawal_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Dhaka')::date,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT owner_withdrawals_amount_positive CHECK (amount > 0),
  CONSTRAINT owner_withdrawals_method_valid CHECK (payment_method IN ('cash', 'bkash', 'nagad', 'bank'))
);

CREATE INDEX owner_withdrawals_shop_date_idx ON public.owner_withdrawals (shop_id, withdrawal_date DESC);

-- Daily Cash Closings (locked once closed; owner aal2 can reopen with logged reason)
CREATE TABLE public.daily_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  closing_date date NOT NULL,
  expected_cash numeric(14, 2) NOT NULL DEFAULT 0.00,
  counted_cash numeric(14, 2) NOT NULL,
  difference numeric(14, 2) NOT NULL DEFAULT 0.00,
  status text NOT NULL DEFAULT 'closed',
  note text NOT NULL DEFAULT '',
  closed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reopened_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reopened_at timestamptz,
  reopen_reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  CONSTRAINT daily_closings_unique_shop_date UNIQUE (shop_id, closing_date),
  CONSTRAINT daily_closings_counted_non_negative CHECK (counted_cash >= 0),
  CONSTRAINT daily_closings_status_valid CHECK (status IN ('closed', 'reopened'))
);

-- Seed default expense categories & 4 cash accounts for all existing shops
INSERT INTO public.expense_categories (shop_id, name)
SELECT s.id, c.name
FROM public.shops s
CROSS JOIN (VALUES ('Rent'), ('Salary'), ('Electricity'), ('Transport'), ('Other')) AS c(name)
ON CONFLICT DO NOTHING;

INSERT INTO public.cash_accounts (shop_id, account_type, name)
SELECT s.id, a.atype, a.aname
FROM public.shops s
CROSS JOIN (
  VALUES
    ('cash', 'Cash in Hand'),
    ('bank', 'Bank Account'),
    ('bkash', 'bKash'),
    ('nagad', 'Nagad')
) AS a(atype, aname)
ON CONFLICT DO NOTHING;

-- ----------------------------------------------------------------------------
-- 2. Cashbook Ledger Triggers & Automatic Posting from Sales/Payments/Returns
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.enforce_cash_account_ledger()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.balance IS DISTINCT FROM OLD.balance
     AND current_setting('app.cash_ledger_write', true) IS DISTINCT FROM 'true' THEN
    RAISE EXCEPTION 'Cash account balance can only change through cash_transactions';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_cash_account_ledger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER cash_accounts_enforce_ledger
  BEFORE UPDATE ON public.cash_accounts
  FOR EACH ROW EXECUTE FUNCTION public.enforce_cash_account_ledger();

CREATE OR REPLACE FUNCTION public.apply_cash_transaction_ledger()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_delta numeric(14, 2);
  v_new_bal numeric(14, 2);
BEGIN
  v_delta := CASE WHEN NEW.direction = 'in' THEN NEW.amount ELSE -NEW.amount END;

  PERFORM set_config('app.cash_ledger_write', 'true', true);
  UPDATE public.cash_accounts
  SET balance = balance + v_delta,
      updated_at = now()
  WHERE id = NEW.account_id AND shop_id = NEW.shop_id
  RETURNING balance INTO v_new_bal;
  PERFORM set_config('app.cash_ledger_write', 'false', true);

  IF v_new_bal IS NULL THEN
    RAISE EXCEPTION 'Cash account not found in shop';
  END IF;

  NEW.balance_after := v_new_bal;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.apply_cash_transaction_ledger() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER cash_transactions_apply_ledger
  BEFORE INSERT ON public.cash_transactions
  FOR EACH ROW EXECUTE FUNCTION public.apply_cash_transaction_ledger();

CREATE OR REPLACE FUNCTION public.prevent_cash_transactions_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'cash_transactions is append-only and cannot be modified or deleted';
END;
$$;
REVOKE EXECUTE ON FUNCTION public.prevent_cash_transactions_mutation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER cash_transactions_immutable
  BEFORE UPDATE OR DELETE ON public.cash_transactions
  FOR EACH ROW EXECUTE FUNCTION public.prevent_cash_transactions_mutation();

-- Internal helper in `private` to enforce closed daily cash closing lock
CREATE OR REPLACE FUNCTION private.assert_day_not_closed(
  p_shop_id uuid,
  p_date date
)
RETURNS void
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_shop_id IS NULL OR p_date IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.daily_closings dc
    WHERE dc.shop_id = p_shop_id
      AND dc.closing_date = p_date
      AND dc.status = 'closed'
  ) THEN
    RAISE EXCEPTION 'Cannot post transactions on % because daily cash closing is already closed. Owner must reopen the day first.', p_date;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION private.assert_day_not_closed(uuid, date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.enforce_day_not_closed()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_TABLE_NAME = 'sales' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.sale_date);
  ELSIF TG_TABLE_NAME = 'sale_payments' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.payment_date);
  ELSIF TG_TABLE_NAME = 'sale_returns' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.return_date);
  ELSIF TG_TABLE_NAME = 'customer_payments' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.payment_date);
  ELSIF TG_TABLE_NAME = 'supplier_payments' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.payment_date);
  ELSIF TG_TABLE_NAME = 'expenses' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.expense_date);
  ELSIF TG_TABLE_NAME = 'owner_withdrawals' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.withdrawal_date);
  ELSIF TG_TABLE_NAME = 'cash_transactions' THEN
    PERFORM private.assert_day_not_closed(NEW.shop_id, NEW.tx_date);
  ELSIF TG_TABLE_NAME = 'installments' THEN
    IF NEW.amount_paid > OLD.amount_paid THEN
      PERFORM private.assert_day_not_closed(
        NEW.shop_id,
        COALESCE(NEW.paid_date, (now() AT TIME ZONE 'Asia/Dhaka')::date)
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.enforce_day_not_closed() FROM PUBLIC, anon, authenticated;

-- Enforce closed-day lock across ALL sales, payments, refunds, expenses, withdrawals, installments & cashbook entries
CREATE TRIGGER sales_block_closed_day BEFORE INSERT ON public.sales FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER sale_payments_block_closed_day BEFORE INSERT ON public.sale_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER sale_returns_block_closed_day BEFORE INSERT ON public.sale_returns FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER customer_payments_block_closed_day BEFORE INSERT ON public.customer_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER supplier_payments_block_closed_day BEFORE INSERT ON public.supplier_payments FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER expenses_block_closed_day BEFORE INSERT ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER owner_withdrawals_block_closed_day BEFORE INSERT ON public.owner_withdrawals FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER cash_transactions_block_closed_day BEFORE INSERT ON public.cash_transactions FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();
CREATE TRIGGER installments_block_closed_day BEFORE UPDATE OF amount_paid ON public.installments FOR EACH ROW EXECUTE FUNCTION public.enforce_day_not_closed();

-- Internal helper in `private` to map payment method -> shop's cash_account id and post
CREATE OR REPLACE FUNCTION private.post_cash_entry(
  p_shop_id uuid,
  p_method text,
  p_direction text,
  p_tx_type text,
  p_amount numeric,
  p_ref_type text,
  p_ref_id uuid,
  p_tx_date date,
  p_note text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_acc_type text;
  v_acc_id uuid;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN;
  END IF;

  v_acc_type := CASE
    WHEN p_method IN ('cash', 'bkash', 'nagad', 'bank') THEN p_method
    WHEN p_method = 'card' THEN 'bank'
    ELSE NULL
  END;

  IF v_acc_type IS NULL THEN
    RETURN;
  END IF;

  SELECT id INTO v_acc_id
  FROM public.cash_accounts
  WHERE shop_id = p_shop_id AND account_type = v_acc_type;

  IF v_acc_id IS NULL THEN
    INSERT INTO public.cash_accounts (shop_id, account_type, name)
    VALUES (p_shop_id, v_acc_type, initcap(v_acc_type))
    RETURNING id INTO v_acc_id;
  END IF;

  INSERT INTO public.cash_transactions (
    shop_id, account_id, direction, tx_type, amount, reference_type, reference_id, tx_date, note, created_by
  )
  VALUES (
    p_shop_id, v_acc_id, p_direction, p_tx_type, round(p_amount, 2),
    p_ref_type, p_ref_id, COALESCE(p_tx_date, (now() AT TIME ZONE 'Asia/Dhaka')::date),
    COALESCE(p_note, ''), auth.uid()
  );
END;
$$;
REVOKE EXECUTE ON FUNCTION private.post_cash_entry(uuid, text, text, text, numeric, text, uuid, date, text) FROM PUBLIC, anon, authenticated;

-- Automatic triggers so EVERY payment/refund posts to cashbook automatically
CREATE OR REPLACE FUNCTION public.trg_sale_payment_to_cashbook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.post_cash_entry(
    NEW.shop_id, NEW.payment_method, 'in', 'sale', NEW.amount,
    'sale', NEW.sale_id, NEW.payment_date, 'Sale payment'
  );
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_sale_payment_to_cashbook() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sale_payments_to_cashbook AFTER INSERT ON public.sale_payments
  FOR EACH ROW EXECUTE FUNCTION public.trg_sale_payment_to_cashbook();

CREATE OR REPLACE FUNCTION public.trg_customer_payment_to_cashbook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.post_cash_entry(
    NEW.shop_id, NEW.payment_method, 'in', 'due_collection', NEW.amount,
    'customer_payment', NEW.id, NEW.payment_date, 'Due collection ' || NEW.receipt_number
  );
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_customer_payment_to_cashbook() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER customer_payments_to_cashbook AFTER INSERT ON public.customer_payments
  FOR EACH ROW EXECUTE FUNCTION public.trg_customer_payment_to_cashbook();

CREATE OR REPLACE FUNCTION public.trg_supplier_payment_to_cashbook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM private.post_cash_entry(
    NEW.shop_id, NEW.payment_method, 'out', 'supplier_payment', NEW.amount,
    'supplier_payment', NEW.id, NEW.payment_date, COALESCE(NULLIF(NEW.note, ''), 'Supplier payment')
  );
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_supplier_payment_to_cashbook() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER supplier_payments_to_cashbook AFTER INSERT ON public.supplier_payments
  FOR EACH ROW EXECUTE FUNCTION public.trg_supplier_payment_to_cashbook();

CREATE OR REPLACE FUNCTION public.trg_sale_return_to_cashbook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.refund_method IN ('cash', 'bkash', 'nagad', 'card', 'bank') AND NEW.refund_amount > 0 THEN
    PERFORM private.post_cash_entry(
      NEW.shop_id, NEW.refund_method, 'out', 'sale_refund', NEW.refund_amount,
      'sale_return', NEW.id, NEW.return_date, 'Sale refund ' || NEW.return_number
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_sale_return_to_cashbook() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER sale_returns_to_cashbook AFTER UPDATE OF refund_amount ON public.sale_returns
  FOR EACH ROW WHEN (OLD.refund_amount = 0 AND NEW.refund_amount > 0)
  EXECUTE FUNCTION public.trg_sale_return_to_cashbook();

CREATE OR REPLACE FUNCTION public.trg_installment_payment_to_cashbook()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.amount_paid > OLD.amount_paid AND NEW.payment_method IS NOT NULL THEN
    PERFORM private.post_cash_entry(
      NEW.shop_id,
      NEW.payment_method,
      'in',
      'due_collection',
      round(NEW.amount_paid - OLD.amount_paid, 2),
      'installment',
      NEW.id,
      COALESCE(NEW.paid_date, (now() AT TIME ZONE 'Asia/Dhaka')::date),
      'Installment #' || NEW.installment_no
    );
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.trg_installment_payment_to_cashbook() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER installments_to_cashbook AFTER UPDATE OF amount_paid ON public.installments
  FOR EACH ROW WHEN (NEW.amount_paid > OLD.amount_paid)
  EXECUTE FUNCTION public.trg_installment_payment_to_cashbook();

-- Standard audit/created_by/updated_at triggers
CREATE TRIGGER expense_categories_enforce_created_by BEFORE INSERT ON public.expense_categories FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER expense_categories_enforce_not_deleted BEFORE INSERT ON public.expense_categories FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER expenses_enforce_created_by BEFORE INSERT ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER expenses_enforce_not_deleted BEFORE INSERT ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_not_deleted();
CREATE TRIGGER owner_withdrawals_enforce_created_by BEFORE INSERT ON public.owner_withdrawals FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();
CREATE TRIGGER daily_closings_enforce_created_by BEFORE INSERT ON public.daily_closings FOR EACH ROW EXECUTE FUNCTION public.enforce_insert_created_by();

CREATE TRIGGER expense_categories_set_updated_at BEFORE UPDATE ON public.expense_categories FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER expenses_set_updated_at BEFORE UPDATE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER owner_withdrawals_set_updated_at BEFORE UPDATE ON public.owner_withdrawals FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
CREATE TRIGGER daily_closings_set_updated_at BEFORE UPDATE ON public.daily_closings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER expenses_audit AFTER INSERT OR UPDATE OR DELETE ON public.expenses FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER owner_withdrawals_audit AFTER INSERT OR UPDATE OR DELETE ON public.owner_withdrawals FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();
CREATE TRIGGER daily_closings_audit AFTER INSERT OR UPDATE OR DELETE ON public.daily_closings FOR EACH ROW EXECUTE FUNCTION public.write_audit_log();

-- ----------------------------------------------------------------------------
-- 3. Atomic Stage 6 RPCs
-- ----------------------------------------------------------------------------

-- 3.1 Record Expense (Owner aal2 or Shop Manager; auto-posts to cashbook)
CREATE OR REPLACE FUNCTION public.record_expense(
  p_shop_id uuid,
  p_category_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_expense_date date DEFAULT NULL,
  p_note text DEFAULT ''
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

  PERFORM private.post_cash_entry(
    p_shop_id, p_payment_method, 'out', 'expense', v_amt, 'expense', v_exp_id, v_date,
    v_cat_name || COALESCE(' · ' || NULLIF(trim(p_note), ''), '')
  );

  RETURN v_exp_id;
END;
$$;

-- 3.2 Record Owner Withdrawal (OWNER AAL2 ONLY)
CREATE OR REPLACE FUNCTION public.record_owner_withdrawal(
  p_shop_id uuid,
  p_amount numeric,
  p_payment_method text DEFAULT 'cash',
  p_withdrawal_date date DEFAULT NULL,
  p_note text DEFAULT ''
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

  PERFORM private.post_cash_entry(
    p_shop_id, p_payment_method, 'out', 'owner_withdrawal', v_amt, 'owner_withdrawal', v_wid, v_date,
    COALESCE(NULLIF(trim(p_note), ''), 'Owner withdrawal')
  );

  RETURN v_wid;
END;
$$;

-- 3.3 Transfer Cash Between Accounts (OWNER AAL2 ONLY)
CREATE OR REPLACE FUNCTION public.transfer_cash_between_accounts(
  p_shop_id uuid,
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_note text DEFAULT ''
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

  INSERT INTO public.cash_transactions (shop_id, account_id, direction, tx_type, amount, tx_date, note, created_by)
  VALUES (p_shop_id, p_from_account_id, 'out', 'transfer_out', v_amt, v_date, COALESCE(NULLIF(trim(p_note), ''), 'Account transfer out'), auth.uid());

  INSERT INTO public.cash_transactions (shop_id, account_id, direction, tx_type, amount, tx_date, note, created_by)
  VALUES (p_shop_id, p_to_account_id, 'in', 'transfer_in', v_amt, v_date, COALESCE(NULLIF(trim(p_note), ''), 'Account transfer in'), auth.uid());
END;
$$;

-- 3.4 Daily Cash Closing (locks date; computes expected cash on server)
CREATE OR REPLACE FUNCTION public.close_daily_cash(
  p_shop_id uuid,
  p_closing_date date,
  p_counted_cash numeric,
  p_note text DEFAULT ''
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_counted numeric(14, 2);
  v_expected numeric(14, 2);
  v_existing record;
  v_id uuid;
  v_date date;
BEGIN
  IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
    RAISE EXCEPTION 'Only the owner (with 2FA) or an assigned shop manager can close daily cash';
  END IF;

  v_date := private.validate_business_date(p_closing_date, false);

  v_counted := round(COALESCE(p_counted_cash, 0)::numeric, 2);
  IF v_counted < 0 THEN RAISE EXCEPTION 'Counted cash cannot be negative'; END IF;

  SELECT * INTO v_existing FROM public.daily_closings
  WHERE shop_id = p_shop_id AND closing_date = v_date
  FOR UPDATE;

  IF FOUND AND v_existing.status = 'closed' THEN
    RAISE EXCEPTION 'Daily cash for this date is already closed';
  END IF;

  SELECT COALESCE(balance, 0.00) INTO v_expected
  FROM public.cash_accounts
  WHERE shop_id = p_shop_id AND account_type = 'cash';

  v_expected := COALESCE(v_expected, 0.00);

  IF FOUND THEN
    UPDATE public.daily_closings
    SET expected_cash = v_expected,
        counted_cash = v_counted,
        difference = round(v_counted - v_expected, 2),
        status = 'closed',
        note = COALESCE(p_note, ''),
        closed_by = auth.uid()
    WHERE id = v_existing.id
    RETURNING id INTO v_id;
  ELSE
    INSERT INTO public.daily_closings (
      shop_id, closing_date, expected_cash, counted_cash, difference, status, note, closed_by, created_by
    )
    VALUES (
      p_shop_id, v_date, v_expected, v_counted, round(v_counted - v_expected, 2),
      'closed', COALESCE(p_note, ''), auth.uid(), auth.uid()
    )
    RETURNING id INTO v_id;
  END IF;

  RETURN v_id;
END;
$$;

-- 3.5 Reopen Daily Cash Closing (OWNER AAL2 ONLY, mandatory reason)
CREATE OR REPLACE FUNCTION public.reopen_daily_closing(
  p_closing_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to reopen a closed day';
  END IF;
  IF p_reason IS NULL OR char_length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'A reason is required to reopen a daily cash closing';
  END IF;

  UPDATE public.daily_closings
  SET status = 'reopened',
      reopened_by = auth.uid(),
      reopened_at = now(),
      reopen_reason = trim(p_reason)
  WHERE id = p_closing_id;
END;
$$;

-- 3.6 Profit Summary RPC (Gross Profit = Net Sales - COGS; Net Profit = Gross Profit - Expenses; Cashiers BLOCKED!)
CREATE OR REPLACE FUNCTION public.get_profit_summary(
  p_shop_id uuid DEFAULT NULL,
  p_start_date date DEFAULT NULL,
  p_end_date date DEFAULT NULL
)
RETURNS TABLE (
  total_sales numeric,
  total_returns numeric,
  net_sales numeric,
  total_cogs numeric,
  gross_profit numeric,
  total_expenses numeric,
  net_profit numeric,
  owner_withdrawals numeric
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_start date := COALESCE(p_start_date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  v_end date := COALESCE(p_end_date, (now() AT TIME ZONE 'Asia/Dhaka')::date);
  v_sales numeric(14, 2);
  v_returns numeric(14, 2);
  v_net_sales numeric(14, 2);
  v_cogs numeric(14, 2);
  v_gross numeric(14, 2);
  v_exp numeric(14, 2);
  v_net numeric(14, 2);
  v_withdraw numeric(14, 2);
BEGIN
  IF p_shop_id IS NULL THEN
    IF NOT private.is_owner_aal2() THEN
      RAISE EXCEPTION 'Owner with 2FA verification is required for combined profit summary';
    END IF;
  ELSE
    IF NOT private.is_shop_manager_or_owner(p_shop_id) THEN
      RAISE EXCEPTION 'Permission denied for profit summary';
    END IF;
  END IF;

  SELECT COALESCE(SUM(s.grand_total), 0.00) INTO v_sales
  FROM public.sales s
  WHERE s.deleted_at IS NULL
    AND (p_shop_id IS NULL OR s.shop_id = p_shop_id)
    AND s.sale_date BETWEEN v_start AND v_end;

  SELECT COALESCE(SUM(sr.refund_amount), 0.00) INTO v_returns
  FROM public.sale_returns sr
  WHERE (p_shop_id IS NULL OR sr.shop_id = p_shop_id)
    AND sr.return_date BETWEEN v_start AND v_end;

  SELECT COALESCE(SUM(sic.total_cost), 0.00) INTO v_cogs
  FROM public.sale_item_costs sic
  JOIN public.sales s ON s.id = sic.sale_id
  WHERE s.deleted_at IS NULL
    AND (p_shop_id IS NULL OR s.shop_id = p_shop_id)
    AND s.sale_date BETWEEN v_start AND v_end;

  SELECT COALESCE(SUM(e.amount), 0.00) INTO v_exp
  FROM public.expenses e
  WHERE e.deleted_at IS NULL
    AND (p_shop_id IS NULL OR e.shop_id = p_shop_id)
    AND e.expense_date BETWEEN v_start AND v_end;

  IF private.is_owner_aal2() THEN
    SELECT COALESCE(SUM(ow.amount), 0.00) INTO v_withdraw
    FROM public.owner_withdrawals ow
    WHERE (p_shop_id IS NULL OR ow.shop_id = p_shop_id)
      AND ow.withdrawal_date BETWEEN v_start AND v_end;
  ELSE
    v_withdraw := NULL;
  END IF;

  v_net_sales := round(v_sales - v_returns, 2);
  v_gross := round(v_net_sales - v_cogs, 2);
  v_net := round(v_gross - v_exp, 2);

  RETURN QUERY SELECT v_sales, v_returns, v_net_sales, v_cogs, v_gross, v_exp, v_net, v_withdraw;
END;
$$;

-- ----------------------------------------------------------------------------
-- 4. Row Level Security & Explicit Grants
-- ----------------------------------------------------------------------------

ALTER TABLE public.expense_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cash_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.owner_withdrawals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_closings ENABLE ROW LEVEL SECURITY;

-- Expense categories & expenses: owner aal2 + assigned shop manager ONLY (cashiers: 0 rows)
CREATE POLICY exp_cat_select_mgr ON public.expense_categories FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id)));
CREATE POLICY exp_cat_insert_mgr ON public.expense_categories FOR INSERT TO authenticated
  WITH CHECK (private.is_shop_manager_or_owner(shop_id));
CREATE POLICY exp_cat_update_mgr ON public.expense_categories FOR UPDATE TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL)
  WITH CHECK (private.is_shop_manager_or_owner(shop_id) AND deleted_at IS NULL);

CREATE POLICY expenses_select_mgr ON public.expenses FOR SELECT TO authenticated
  USING (private.is_owner_aal2() OR (deleted_at IS NULL AND private.is_shop_manager_or_owner(shop_id)));

-- Daily closings: owner aal2 + assigned shop manager ONLY (cashiers: 0 rows)
CREATE POLICY daily_closings_select_mgr ON public.daily_closings FOR SELECT TO authenticated
  USING (private.is_shop_manager_or_owner(shop_id));

-- Cashbook & Owner Withdrawals: OWNER AAL2 ONLY! (Managers AND Cashiers get 0 rows per Section 11.2!)
CREATE POLICY cash_accounts_select_owner ON public.cash_accounts FOR SELECT TO authenticated
  USING (private.is_owner_aal2());

CREATE POLICY cash_transactions_select_owner ON public.cash_transactions FOR SELECT TO authenticated
  USING (private.is_owner_aal2());

CREATE POLICY owner_withdrawals_select_owner ON public.owner_withdrawals FOR SELECT TO authenticated
  USING (private.is_owner_aal2());

REVOKE ALL ON
  public.expense_categories,
  public.expenses,
  public.cash_accounts,
  public.cash_transactions,
  public.owner_withdrawals,
  public.daily_closings
FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.expense_categories TO authenticated;
GRANT INSERT (shop_id, name, is_active, created_by) ON public.expense_categories TO authenticated;
GRANT UPDATE (name, is_active, updated_at) ON public.expense_categories TO authenticated;

GRANT SELECT ON public.expenses TO authenticated;
GRANT SELECT ON public.cash_accounts TO authenticated;
GRANT SELECT ON public.cash_transactions TO authenticated;
GRANT SELECT ON public.owner_withdrawals TO authenticated;
GRANT SELECT ON public.daily_closings TO authenticated;

GRANT ALL ON
  public.expense_categories,
  public.expenses,
  public.cash_accounts,
  public.cash_transactions,
  public.owner_withdrawals,
  public.daily_closings
TO service_role;

REVOKE EXECUTE ON FUNCTION public.record_expense(uuid, uuid, numeric, text, date, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.record_owner_withdrawal(uuid, numeric, text, date, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.transfer_cash_between_accounts(uuid, uuid, uuid, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.close_daily_cash(uuid, date, numeric, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.reopen_daily_closing(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.get_profit_summary(uuid, date, date) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.record_expense(uuid, uuid, numeric, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_owner_withdrawal(uuid, numeric, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transfer_cash_between_accounts(uuid, uuid, uuid, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.close_daily_cash(uuid, date, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.reopen_daily_closing(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profit_summary(uuid, date, date) TO authenticated;
