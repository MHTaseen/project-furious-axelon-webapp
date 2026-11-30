-- ============================================================================
-- Migration: 0014_fix_negative_cash_guard.sql
-- Fix: apply_cash_transaction_ledger computed
--   v_override := current_setting(...) = 'true' AND private.is_owner_aal2();
-- When no override was requested the setting is NULL, so v_override became
-- NULL and "IF NOT v_override" never raised: the no-negative-balance rule was
-- silently skipped for everyone. Now NULL-safe (COALESCE to false).
-- ============================================================================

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
    v_override := COALESCE(
      current_setting('app.allow_negative_cash_override', true) = 'true'
      AND private.is_owner_aal2(),
      false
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
