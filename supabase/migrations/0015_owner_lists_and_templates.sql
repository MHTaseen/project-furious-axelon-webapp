-- ============================================================================
-- Migration: 0015_owner_lists_and_templates.sql
-- Owner Settings Hub — Lists & Templates (Owner AAL2 ONLY)
--
-- Changes:
-- 1. Lock mutations on `units`, `custom_field_definitions`, `expense_categories`,
--    and `whatsapp_templates` strictly to Owner (AAL2). Managers and cashiers
--    cannot insert, edit, deactivate, or delete any of these lists/templates.
-- 2. Extend `whatsapp_templates` with `is_active` and flexible `template_key`
--    format so the owner can add custom templates as well as edit/deactivate
--    built-in templates.
-- 3. Add `public.delete_owner_list_item(p_kind, p_id)` (Owner AAL2 ONLY):
--    - Blocks deletion with a clear usage count message when an item is in use
--      ("Used by 12 products. Change them first or deactivate it instead.").
--    - Permanently deletes unused items cleanly.
-- 4. Add `public.get_owner_list_usage_counts(p_shop_id)` (Owner AAL2 ONLY):
--    - Returns per-item usage counts for units, custom fields, and expense
--      categories in a shop so the Settings UI can show usage badges.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Lock `units` mutations to Owner (AAL2) ONLY
--    (Managers & cashiers still retain SELECT for product forms & POS)
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS units_insert_mgr ON public.units;
DROP POLICY IF EXISTS units_update_mgr ON public.units;
DROP POLICY IF EXISTS units_insert_owner ON public.units;
DROP POLICY IF EXISTS units_update_owner ON public.units;

CREATE POLICY units_insert_owner
  ON public.units
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_owner_aal2());

CREATE POLICY units_update_owner
  ON public.units
  FOR UPDATE
  TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- ----------------------------------------------------------------------------
-- 2. Lock `expense_categories` mutations to Owner (AAL2) ONLY
--    (Managers retain SELECT to record expenses; cashiers still get 0 rows)
-- ----------------------------------------------------------------------------

DROP POLICY IF EXISTS exp_cat_insert_mgr ON public.expense_categories;
DROP POLICY IF EXISTS exp_cat_update_mgr ON public.expense_categories;
DROP POLICY IF EXISTS exp_cat_insert_owner ON public.expense_categories;
DROP POLICY IF EXISTS exp_cat_update_owner ON public.expense_categories;

CREATE POLICY exp_cat_insert_owner
  ON public.expense_categories
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_owner_aal2());

CREATE POLICY exp_cat_update_owner
  ON public.expense_categories
  FOR UPDATE
  TO authenticated
  USING (private.is_owner_aal2())
  WITH CHECK (private.is_owner_aal2());

-- ----------------------------------------------------------------------------
-- 3. Extend `whatsapp_templates` for Owner Add / Edit / Deactivate / Delete
-- ----------------------------------------------------------------------------

ALTER TABLE public.whatsapp_templates
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.whatsapp_templates
  DROP CONSTRAINT IF EXISTS whatsapp_templates_key_valid;

ALTER TABLE public.whatsapp_templates
  DROP CONSTRAINT IF EXISTS whatsapp_templates_key_format;

ALTER TABLE public.whatsapp_templates
  ADD CONSTRAINT whatsapp_templates_key_format
  CHECK (template_key ~ '^[a-z][a-z0-9_]{1,48}$');

DROP TRIGGER IF EXISTS whatsapp_templates_enforce_created_by ON public.whatsapp_templates;
CREATE TRIGGER whatsapp_templates_enforce_created_by
  BEFORE INSERT ON public.whatsapp_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_insert_created_by();

DROP POLICY IF EXISTS whatsapp_templates_insert_owner ON public.whatsapp_templates;
CREATE POLICY whatsapp_templates_insert_owner
  ON public.whatsapp_templates
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_owner_aal2());

GRANT INSERT (template_key, title, body_en, body_bn, is_active, created_by)
  ON public.whatsapp_templates TO authenticated;
GRANT UPDATE (title, body_en, body_bn, is_active, updated_at)
  ON public.whatsapp_templates TO authenticated;

-- ----------------------------------------------------------------------------
-- 4. Owner-Only Safe Delete RPC with In-Use Protection
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_owner_list_item(
  p_kind text,
  p_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_cnt bigint := 0;
  v_shop_id uuid;
  v_field_key text;
  v_tpl_key text;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to delete list items';
  END IF;

  IF p_id IS NULL THEN
    RAISE EXCEPTION 'Item id is required';
  END IF;

  IF p_kind = 'unit' THEN
    SELECT shop_id INTO v_shop_id
    FROM public.units
    WHERE id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Unit not found';
    END IF;

    SELECT count(*) INTO v_cnt
    FROM public.products
    WHERE unit_id = p_id;

    IF v_cnt > 0 THEN
      RAISE EXCEPTION 'Used by % product%. Change them first or deactivate it instead.',
        v_cnt, CASE WHEN v_cnt = 1 THEN '' ELSE 's' END;
    END IF;

    DELETE FROM public.units WHERE id = p_id;

  ELSIF p_kind = 'custom_field' THEN
    SELECT shop_id, field_key INTO v_shop_id, v_field_key
    FROM public.custom_field_definitions
    WHERE id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Custom field not found';
    END IF;

    SELECT count(*) INTO v_cnt
    FROM public.products
    WHERE shop_id = v_shop_id
      AND custom_fields ? v_field_key
      AND COALESCE(NULLIF(trim(custom_fields ->> v_field_key), ''), '') <> '';

    IF v_cnt > 0 THEN
      RAISE EXCEPTION 'Used by % product%. Change them first or deactivate it instead.',
        v_cnt, CASE WHEN v_cnt = 1 THEN '' ELSE 's' END;
    END IF;

    DELETE FROM public.custom_field_definitions WHERE id = p_id;

  ELSIF p_kind = 'expense_category' THEN
    SELECT shop_id INTO v_shop_id
    FROM public.expense_categories
    WHERE id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Expense category not found';
    END IF;

    SELECT count(*) INTO v_cnt
    FROM public.expenses
    WHERE category_id = p_id;

    IF v_cnt > 0 THEN
      RAISE EXCEPTION 'Used by % expense%. Change them first or deactivate it instead.',
        v_cnt, CASE WHEN v_cnt = 1 THEN '' ELSE 's' END;
    END IF;

    DELETE FROM public.expense_categories WHERE id = p_id;

  ELSIF p_kind = 'whatsapp_template' THEN
    SELECT template_key INTO v_tpl_key
    FROM public.whatsapp_templates
    WHERE id = p_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'WhatsApp template not found';
    END IF;

    IF v_tpl_key IN (
      'invoice', 'due_reminder', 'installment_reminder', 'offer_broadcast',
      'birthday_wish', 'quotation', 'purchase_order', 'customer_statement'
    ) THEN
      RAISE EXCEPTION 'Used by built-in WhatsApp buttons. Edit it or deactivate it instead.';
    END IF;

    DELETE FROM public.whatsapp_templates WHERE id = p_id;

  ELSE
    RAISE EXCEPTION 'Unsupported list item type: %', COALESCE(p_kind, 'null');
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_owner_list_item(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.delete_owner_list_item(text, uuid) TO authenticated;

-- ----------------------------------------------------------------------------
-- 5. Owner-Only Usage Counts Helper RPC (powers badges in Lists & Templates)
-- ----------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.get_owner_list_usage_counts(
  p_shop_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_units jsonb;
  v_fields jsonb;
  v_exp_cats jsonb;
BEGIN
  IF NOT private.is_owner_aal2() THEN
    RAISE EXCEPTION 'Owner with 2FA verification is required to view list usage counts';
  END IF;

  SELECT COALESCE(jsonb_object_agg(u.id::text, COALESCE(c.cnt, 0)), '{}'::jsonb)
  INTO v_units
  FROM public.units u
  LEFT JOIN (
    SELECT unit_id, count(*)::bigint AS cnt
    FROM public.products
    WHERE shop_id = p_shop_id AND unit_id IS NOT NULL
    GROUP BY unit_id
  ) c ON c.unit_id = u.id
  WHERE u.shop_id = p_shop_id AND u.deleted_at IS NULL;

  SELECT COALESCE(jsonb_object_agg(cf.id::text, (
    SELECT count(*)::bigint
    FROM public.products p
    WHERE p.shop_id = p_shop_id
      AND p.custom_fields ? cf.field_key
      AND COALESCE(NULLIF(trim(p.custom_fields ->> cf.field_key), ''), '') <> ''
  )), '{}'::jsonb)
  INTO v_fields
  FROM public.custom_field_definitions cf
  WHERE cf.shop_id = p_shop_id AND cf.deleted_at IS NULL;

  SELECT COALESCE(jsonb_object_agg(ec.id::text, COALESCE(e.cnt, 0)), '{}'::jsonb)
  INTO v_exp_cats
  FROM public.expense_categories ec
  LEFT JOIN (
    SELECT category_id, count(*)::bigint AS cnt
    FROM public.expenses
    WHERE shop_id = p_shop_id
    GROUP BY category_id
  ) e ON e.category_id = ec.id
  WHERE ec.shop_id = p_shop_id AND ec.deleted_at IS NULL;

  RETURN jsonb_build_object(
    'units', v_units,
    'custom_fields', v_fields,
    'expense_categories', v_exp_cats
  );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.get_owner_list_usage_counts(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_owner_list_usage_counts(uuid) TO authenticated;
