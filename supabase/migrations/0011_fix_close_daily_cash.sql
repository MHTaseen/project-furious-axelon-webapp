-- ============================================================================
-- Migration: 0011_fix_close_daily_cash.sql
-- Fix: close_daily_cash tested FOUND after the cash_accounts lookup instead of
-- after the daily_closings lookup, so a new closing was never inserted (and a
-- second close of the same day was not blocked). The result of the
-- daily_closings lookup is now saved in v_closing_exists and used for the
-- update/insert decision. Permissions and all other checks are unchanged.
-- ============================================================================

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
  v_closing_exists boolean := false;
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
  v_closing_exists := FOUND;

  IF v_closing_exists AND v_existing.status = 'closed' THEN
    RAISE EXCEPTION 'Daily cash for this date is already closed';
  END IF;

  SELECT COALESCE(balance, 0.00) INTO v_expected
  FROM public.cash_accounts
  WHERE shop_id = p_shop_id AND account_type = 'cash';

  v_expected := COALESCE(v_expected, 0.00);

  IF v_closing_exists THEN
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

REVOKE EXECUTE ON FUNCTION public.close_daily_cash(uuid, date, numeric, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.close_daily_cash(uuid, date, numeric, text) TO authenticated;
