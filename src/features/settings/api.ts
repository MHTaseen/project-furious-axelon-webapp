import type {
  AppSettingsRow,
  AuditLogRow,
  CustomFieldDefinitionRow,
  CustomFieldType,
  Database,
  ExpenseCategoryRow,
  ProfileRow,
  ShopRow,
  StockMovementType,
  UnitRow,
  WhatsappTemplateRow,
} from '@/lib/database.types';
import { getSupabaseClient } from '@/lib/supabase';

export interface StaffMemberWithShops extends ProfileRow {
  shop_ids: string[];
}

interface EdgeErrorBody {
  error?: string;
}

async function invokeOwnerFunction<TResponse>(
  functionName: string,
  body: Record<string, unknown>,
): Promise<TResponse> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured');
  }

  const { data, error } = await supabase.functions.invoke<TResponse & EdgeErrorBody>(functionName, {
    body,
  });

  if (error) {
    let message = 'Request failed. Please check your permissions and try again.';
    const context = (error as { context?: Response }).context;
    if (context) {
      try {
        const parsed = (await context.json()) as EdgeErrorBody;
        if (parsed.error) {
          message = parsed.error;
        }
      } catch {
        // Keep generic message
      }
    }
    throw new Error(message);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(data.error);
  }

  return data as TResponse;
}

export async function fetchStaffList(): Promise<StaffMemberWithShops[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const [profilesRes, membersRes] = await Promise.all([
    supabase
      .from('profiles')
      .select(
        'id, username, full_name, phone, role, is_active, deleted_at, deleted_by, created_at, updated_at, created_by',
      )
      .is('deleted_at', null)
      .order('created_at', { ascending: true }),
    supabase.from('shop_members').select('user_id, shop_id'),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (membersRes.error) throw membersRes.error;

  const mapByUser = new Map<string, string[]>();
  for (const row of membersRes.data ?? []) {
    const list = mapByUser.get(row.user_id) ?? [];
    list.push(row.shop_id);
    mapByUser.set(row.user_id, list);
  }

  return (profilesRes.data ?? []).map((profile) => ({
    ...profile,
    shop_ids: mapByUser.get(profile.id) ?? [],
  }));
}

export async function createStaffAccount(payload: {
  username: string;
  full_name: string;
  phone: string | null;
  role: 'manager' | 'cashier';
  password: string;
  shop_ids: string[];
}): Promise<{ id: string }> {
  return invokeOwnerFunction<{ id: string }>('create-staff', payload);
}

export async function updateStaffAccount(payload: {
  user_id: string;
  full_name: string;
  phone: string | null;
  role: 'manager' | 'cashier';
  shop_ids: string[];
}): Promise<{ id: string }> {
  return invokeOwnerFunction<{ id: string }>('update-staff', payload);
}

export async function setStaffActiveStatus(payload: {
  user_id: string;
  is_active: boolean;
}): Promise<{ id: string; is_active: boolean }> {
  return invokeOwnerFunction<{ id: string; is_active: boolean }>('deactivate-staff', payload);
}

export async function resetStaffPassword(payload: {
  user_id: string;
  new_password: string;
}): Promise<{ id: string; reset: boolean }> {
  return invokeOwnerFunction<{ id: string; reset: boolean }>('reset-staff-password', payload);
}

export async function deleteStaffAccount(payload: {
  user_id: string;
  confirm_username: string;
}): Promise<{ id: string; mode: 'hard_deleted' | 'anonymized_deleted' }> {
  return invokeOwnerFunction<{ id: string; mode: 'hard_deleted' | 'anonymized_deleted' }>(
    'delete-staff',
    payload,
  );
}

export async function updateShopAccentColor(shopId: string, accentColor: string): Promise<ShopRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('shops')
    .update({ accent_color: accentColor })
    .eq('id', shopId)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error('Could not update shop accent color');
  }
  return data;
}

export async function setMyAppPin(pin: string): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');
  const { error } = await supabase.rpc('set_app_pin', { p_pin: pin });
  if (error) {
    throw new Error('Could not save PIN');
  }
}

export async function fetchRecentAuditLogs(limit = 20): Promise<AuditLogRow[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from('audit_log')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) throw error;
  return data ?? [];
}

export interface AuditStockMovementInfo {
  variant_id: string;
  movement_type: StockMovementType;
  qty_change: number;
  qty_after: number;
  note: string;
  created_at: string;
}

export interface AuditVariantInfo {
  product_name: string;
  variant_name: string;
}

export interface AuditLogBundle {
  logs: AuditLogRow[];
  actors: Map<string, { full_name: string; username: string; role: string }>;
  variants: Map<string, AuditVariantInfo>;
  movements: AuditStockMovementInfo[];
}

export async function fetchAuditLogsWithActors(limit = 60): Promise<AuditLogBundle> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { logs: [], actors: new Map(), variants: new Map(), movements: [] };
  }

  const [logsRes, profilesRes, productsRes, variantsRes, movementsRes] = await Promise.all([
    supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit),
    supabase.from('profiles').select('id, full_name, username, role'),
    supabase.from('products').select('id, name'),
    supabase.from('product_variants').select('id, product_id, variant_name'),
    supabase
      .from('stock_movements')
      .select('variant_id, movement_type, qty_change, qty_after, note, created_at')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (logsRes.error) throw logsRes.error;
  const actors = new Map<string, { full_name: string; username: string; role: string }>();
  for (const p of profilesRes.data ?? []) {
    actors.set(p.id, { full_name: p.full_name, username: p.username, role: p.role });
  }

  const productNames = new Map<string, string>();
  for (const pr of productsRes.data ?? []) {
    productNames.set(pr.id, pr.name);
  }

  const variants = new Map<string, AuditVariantInfo>();
  for (const v of variantsRes.data ?? []) {
    variants.set(v.id, {
      product_name: productNames.get(v.product_id) ?? '',
      variant_name: v.variant_name,
    });
  }

  const movements: AuditStockMovementInfo[] = (movementsRes.data ?? []).map((m) => ({
    variant_id: m.variant_id,
    movement_type: m.movement_type,
    qty_change: Number(m.qty_change),
    qty_after: Number(m.qty_after),
    note: m.note,
    created_at: m.created_at,
  }));

  return {
    logs: (logsRes.data ?? []) as AuditLogRow[],
    actors,
    variants,
    movements,
  };
}

export async function updateShopDetails(
  shopId: string,
  patch: Database['public']['Tables']['shops']['Update'],
): Promise<ShopRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('shops')
    .update(patch)
    .eq('id', shopId)
    .select('*')
    .single();

  if (error || !data) throw error ?? new Error('Could not update shop settings');
  return data as ShopRow;
}

export async function createNewShop(
  payload: Database['public']['Tables']['shops']['Insert'],
): Promise<ShopRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase.from('shops').insert(payload).select('*').single();
  if (error || !data) throw error ?? new Error('Could not create shop');
  return data as ShopRow;
}

export async function fetchOwnerAppSettings(): Promise<AppSettingsRow | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data, error } = await supabase.from('app_settings').select('*').limit(1).maybeSingle();
  if (error) throw error;
  return (data as AppSettingsRow | null) ?? null;
}

export async function updateOwnerAppSettings(
  settingsId: string,
  patch: Database['public']['Tables']['app_settings']['Update'],
): Promise<AppSettingsRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { data, error } = await supabase
    .from('app_settings')
    .update(patch)
    .eq('id', settingsId)
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not update app settings');
  return data as AppSettingsRow;
}

export interface RecycleBinEntry {
  table: 'products' | 'suppliers' | 'customers' | 'shops';
  id: string;
  name: string;
  deletedAt: string;
}

export async function fetchRecycleBinItems(): Promise<RecycleBinEntry[]> {
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const [prodRes, suppRes, custRes, shopRes] = await Promise.all([
    supabase
      .from('products')
      .select('id, name, deleted_at')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .limit(50),
    supabase
      .from('suppliers')
      .select('id, name, deleted_at')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .limit(50),
    supabase
      .from('customers')
      .select('id, name, deleted_at')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .limit(50),
    supabase
      .from('shops')
      .select('id, name, deleted_at')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .limit(50),
  ]);

  const items: RecycleBinEntry[] = [];
  for (const r of prodRes.data ?? []) {
    if (r.deleted_at)
      items.push({ table: 'products', id: r.id, name: r.name, deletedAt: r.deleted_at });
  }
  for (const r of suppRes.data ?? []) {
    if (r.deleted_at)
      items.push({ table: 'suppliers', id: r.id, name: r.name, deletedAt: r.deleted_at });
  }
  for (const r of custRes.data ?? []) {
    if (r.deleted_at)
      items.push({ table: 'customers', id: r.id, name: r.name, deletedAt: r.deleted_at });
  }
  for (const r of shopRes.data ?? []) {
    if (r.deleted_at)
      items.push({ table: 'shops', id: r.id, name: r.name, deletedAt: r.deleted_at });
  }
  return items.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
}

export async function restoreRecycleBinItem(
  table: RecycleBinEntry['table'],
  id: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  if (table === 'products') {
    const { error } = await supabase.rpc('restore_product', { p_product_id: id });
    if (error) throw error;
  } else if (table === 'suppliers') {
    const { error } = await supabase.rpc('restore_supplier', { p_supplier_id: id });
    if (error) throw error;
  } else if (table === 'customers') {
    const { error } = await supabase.rpc('restore_customer', { p_customer_id: id });
    if (error) throw error;
  } else {
    const { error } = await supabase.rpc('restore_shop', { p_shop_id: id });
    if (error) throw error;
  }
}

export async function permanentlyDeleteRecycleBinItem(
  table: 'products' | 'suppliers' | 'customers',
  id: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase.rpc('permanently_delete_soft_deleted', {
    p_table: table,
    p_record_id: id,
  });
  if (error) throw error;
}

// ---------------------------------------------------------------------------
// Owner Lists & Templates (Units, Custom Fields, Expense Categories, WhatsApp)
// ---------------------------------------------------------------------------

export interface OwnerListUsageCounts {
  units: Record<string, number>;
  custom_fields: Record<string, number>;
  expense_categories: Record<string, number>;
}

export interface OwnerListsBundle {
  units: UnitRow[];
  customFields: CustomFieldDefinitionRow[];
  expenseCategories: ExpenseCategoryRow[];
  templates: WhatsappTemplateRow[];
  usage: OwnerListUsageCounts;
}

export async function fetchOwnerListsBundle(shopId: string): Promise<OwnerListsBundle> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      units: [],
      customFields: [],
      expenseCategories: [],
      templates: [],
      usage: { units: {}, custom_fields: {}, expense_categories: {} },
    };
  }

  const [unitsRes, fieldsRes, expCatsRes, tplRes, usageRes] = await Promise.all([
    supabase
      .from('units')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase
      .from('custom_field_definitions')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('label', { ascending: true }),
    supabase
      .from('expense_categories')
      .select('*')
      .eq('shop_id', shopId)
      .is('deleted_at', null)
      .order('name', { ascending: true }),
    supabase.from('whatsapp_templates').select('*').order('template_key', { ascending: true }),
    supabase.rpc('get_owner_list_usage_counts', { p_shop_id: shopId }),
  ]);

  if (unitsRes.error) throw unitsRes.error;
  if (fieldsRes.error) throw fieldsRes.error;
  if (expCatsRes.error) throw expCatsRes.error;
  if (tplRes.error) throw tplRes.error;

  const rawUsage = (usageRes.data ?? {}) as Partial<OwnerListUsageCounts>;

  return {
    units: (unitsRes.data ?? []) as UnitRow[],
    customFields: (fieldsRes.data ?? []) as CustomFieldDefinitionRow[],
    expenseCategories: (expCatsRes.data ?? []) as ExpenseCategoryRow[],
    templates: (tplRes.data ?? []) as WhatsappTemplateRow[],
    usage: {
      units: rawUsage.units ?? {},
      custom_fields: rawUsage.custom_fields ?? {},
      expense_categories: rawUsage.expense_categories ?? {},
    },
  };
}

export async function saveOwnerUnit(
  shopId: string,
  payload: {
    id?: string;
    name: string;
    short_name: string;
    allow_decimal: boolean;
    is_active?: boolean;
  },
): Promise<UnitRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  if (payload.id) {
    const { data, error } = await supabase
      .from('units')
      .update({
        name: payload.name.trim(),
        short_name: payload.short_name.trim(),
        allow_decimal: payload.allow_decimal,
        ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
      })
      .eq('id', payload.id)
      .select('*')
      .single();
    if (error || !data) throw error ?? new Error('Could not update unit');
    return data as UnitRow;
  }

  const { data, error } = await supabase
    .from('units')
    .insert({
      shop_id: shopId,
      name: payload.name.trim(),
      short_name: payload.short_name.trim(),
      allow_decimal: payload.allow_decimal,
      is_active: payload.is_active ?? true,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not create unit');
  return data as UnitRow;
}

export async function saveOwnerCustomField(
  shopId: string,
  payload: {
    id?: string;
    field_key?: string;
    label: string;
    field_type: CustomFieldType;
    options: string[];
    is_required: boolean;
    sort_order: number;
    is_active?: boolean;
  },
): Promise<CustomFieldDefinitionRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  if (payload.id) {
    const { data, error } = await supabase
      .from('custom_field_definitions')
      .update({
        label: payload.label.trim(),
        field_type: payload.field_type,
        options: payload.field_type === 'dropdown' ? payload.options : [],
        is_required: payload.is_required,
        sort_order: payload.sort_order,
        ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
      })
      .eq('id', payload.id)
      .select('*')
      .single();
    if (error || !data) throw error ?? new Error('Could not update custom field');
    return data as CustomFieldDefinitionRow;
  }

  const generatedKey = (
    payload.field_key?.trim() ||
    payload.label
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+/, 'f_')
      .replace(/_+$/, '')
      .slice(0, 40)
  ).replace(/^([^a-z])/, 'f_$1');
  const safeKey = generatedKey.length >= 2 ? generatedKey : `field_${Date.now().toString(36)}`;

  const { data, error } = await supabase
    .from('custom_field_definitions')
    .insert({
      shop_id: shopId,
      field_key: safeKey,
      label: payload.label.trim(),
      field_type: payload.field_type,
      options: payload.field_type === 'dropdown' ? payload.options : [],
      is_required: payload.is_required,
      sort_order: payload.sort_order,
      is_active: payload.is_active ?? true,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not create custom field');
  return data as CustomFieldDefinitionRow;
}

export async function saveOwnerExpenseCategory(
  shopId: string,
  payload: {
    id?: string;
    name: string;
    is_active?: boolean;
  },
): Promise<ExpenseCategoryRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  if (payload.id) {
    const { data, error } = await supabase
      .from('expense_categories')
      .update({
        name: payload.name.trim(),
        ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
      })
      .eq('id', payload.id)
      .select('*')
      .single();
    if (error || !data) throw error ?? new Error('Could not update expense category');
    return data as ExpenseCategoryRow;
  }

  const { data, error } = await supabase
    .from('expense_categories')
    .insert({
      shop_id: shopId,
      name: payload.name.trim(),
      is_active: payload.is_active ?? true,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not create expense category');
  return data as ExpenseCategoryRow;
}

export async function saveOwnerWhatsappTemplate(payload: {
  id?: string;
  template_key?: string;
  title: string;
  body_en: string;
  body_bn: string;
  is_active?: boolean;
}): Promise<WhatsappTemplateRow> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  if (payload.id) {
    const { data, error } = await supabase
      .from('whatsapp_templates')
      .update({
        title: payload.title.trim(),
        body_en: payload.body_en.trim(),
        body_bn: payload.body_bn.trim(),
        ...(payload.is_active !== undefined ? { is_active: payload.is_active } : {}),
      })
      .eq('id', payload.id)
      .select('*')
      .single();
    if (error || !data) throw error ?? new Error('Could not update WhatsApp template');
    return data as WhatsappTemplateRow;
  }

  const rawKey = (payload.template_key?.trim() || payload.title.trim())
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^[^a-z]+/, 'tpl_')
    .replace(/_+$/, '')
    .slice(0, 48);
  const safeKey = rawKey.length >= 2 ? rawKey : `tpl_${Date.now().toString(36)}`;

  const { data, error } = await supabase
    .from('whatsapp_templates')
    .insert({
      template_key: safeKey,
      title: payload.title.trim(),
      body_en: payload.body_en.trim(),
      body_bn: payload.body_bn.trim(),
      is_active: payload.is_active ?? true,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Could not create WhatsApp template');
  return data as WhatsappTemplateRow;
}

export async function deleteOwnerListItem(
  kind: 'unit' | 'custom_field' | 'expense_category' | 'whatsapp_template',
  id: string,
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const { error } = await supabase.rpc('delete_owner_list_item', {
    p_kind: kind,
    p_id: id,
  });
  if (error) throw error;
}
