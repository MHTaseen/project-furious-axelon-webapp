import type {
  AppSettingsRow,
  AuditLogRow,
  Database,
  ProfileRow,
  ShopRow,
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

export async function fetchAuditLogsWithActors(limit = 30): Promise<{
  logs: AuditLogRow[];
  actors: Map<string, { full_name: string; username: string; role: string }>;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { logs: [], actors: new Map() };

  const [logsRes, profilesRes] = await Promise.all([
    supabase.from('audit_log').select('*').order('created_at', { ascending: false }).limit(limit),
    supabase.from('profiles').select('id, full_name, username, role'),
  ]);

  if (logsRes.error) throw logsRes.error;
  const actors = new Map<string, { full_name: string; username: string; role: string }>();
  for (const p of profilesRes.data ?? []) {
    actors.set(p.id, { full_name: p.full_name, username: p.username, role: p.role });
  }
  return { logs: (logsRes.data ?? []) as AuditLogRow[], actors };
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
