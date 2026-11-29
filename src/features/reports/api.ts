import { getSupabaseClient } from '@/lib/supabase';
import type {
  DamageRow,
  ExpenseRow,
  ProfileRow,
  ProfitSummaryRow,
  SaleItemRow,
  SalePaymentRow,
  SaleReturnRow,
  SaleRow,
  SupplierRow,
} from '@/lib/database.types';
import { fetchProfitSummary } from '@/features/money/api';
import { fetchCustomersWithDues } from '@/features/sell/api';
import type { CustomerWithDue } from '@/features/sell/types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export interface ReportsBundle {
  sales: SaleRow[];
  saleItems: SaleItemRow[];
  salePayments: SalePaymentRow[];
  returns: SaleReturnRow[];
  expenses: ExpenseRow[];
  damages: DamageRow[];
  suppliers: SupplierRow[];
  customers: CustomerWithDue[];
  profiles: Pick<ProfileRow, 'id' | 'full_name' | 'username'>[];
  profit: ProfitSummaryRow;
}

export async function fetchReportsBundle(
  shopId: string | null,
  startDate: string,
  endDate: string,
): Promise<ReportsBundle> {
  const client = requireClient();

  let salesQ = client
    .from('sales')
    .select('*')
    .is('deleted_at', null)
    .gte('sale_date', startDate)
    .lte('sale_date', endDate)
    .order('created_at', { ascending: false });
  if (shopId) salesQ = salesQ.eq('shop_id', shopId);

  let returnsQ = client
    .from('sale_returns')
    .select('*')
    .gte('return_date', startDate)
    .lte('return_date', endDate)
    .order('created_at', { ascending: false });
  if (shopId) returnsQ = returnsQ.eq('shop_id', shopId);

  let expensesQ = client
    .from('expenses')
    .select('*')
    .is('deleted_at', null)
    .gte('expense_date', startDate)
    .lte('expense_date', endDate);
  if (shopId) expensesQ = expensesQ.eq('shop_id', shopId);

  let damagesQ = client
    .from('damages')
    .select('*')
    .gte('damage_date', startDate)
    .lte('damage_date', endDate);
  if (shopId) damagesQ = damagesQ.eq('shop_id', shopId);

  let suppliersQ = client.from('suppliers').select('*').is('deleted_at', null);
  if (shopId) suppliersQ = suppliersQ.eq('shop_id', shopId);

  const [salesRes, retRes, expRes, dmgRes, supRes, profRes, profit, customers] = await Promise.all([
    salesQ,
    returnsQ,
    expensesQ,
    damagesQ,
    suppliersQ,
    client.from('profiles').select('id, full_name, username'),
    fetchProfitSummary(shopId, startDate, endDate),
    fetchCustomersWithDues(shopId ?? ''),
  ]);

  if (salesRes.error) throw salesRes.error;
  if (retRes.error) throw retRes.error;
  if (expRes.error) throw expRes.error;
  if (dmgRes.error) throw dmgRes.error;
  if (supRes.error) throw supRes.error;

  const sales = (salesRes.data ?? []) as SaleRow[];
  let saleItems: SaleItemRow[] = [];
  let salePayments: SalePaymentRow[] = [];

  if (sales.length > 0) {
    const saleIds = sales.map((s) => s.id);
    const [itemsRes, paysRes] = await Promise.all([
      client.from('sale_items').select('*').in('sale_id', saleIds),
      client.from('sale_payments').select('*').in('sale_id', saleIds),
    ]);
    if (!itemsRes.error) saleItems = (itemsRes.data ?? []) as SaleItemRow[];
    if (!paysRes.error) salePayments = (paysRes.data ?? []) as SalePaymentRow[];
  }

  return {
    sales,
    saleItems,
    salePayments,
    returns: (retRes.data ?? []) as SaleReturnRow[],
    expenses: (expRes.data ?? []) as ExpenseRow[],
    damages: (dmgRes.data ?? []) as DamageRow[],
    suppliers: (supRes.data ?? []) as SupplierRow[],
    customers,
    profiles: (profRes.data ?? []) as Pick<ProfileRow, 'id' | 'full_name' | 'username'>[],
    profit,
  };
}
