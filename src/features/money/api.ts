import { getSupabaseClient } from '@/lib/supabase';
import type {
  CashAccountRow,
  CashTransactionRow,
  DailyClosingRow,
  ExpenseCategoryRow,
  ExpenseRow,
  OwnerWithdrawalRow,
  PaymentMethod,
  ProfitSummaryRow,
} from '@/lib/database.types';

function requireClient() {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured');
  return client;
}

export async function fetchExpenseCategories(shopId: string): Promise<ExpenseCategoryRow[]> {
  const { data, error } = await requireClient()
    .from('expense_categories')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('name', { ascending: true });
  if (error) throw error;
  return (data ?? []) as ExpenseCategoryRow[];
}

export async function createExpenseCategory(
  shopId: string,
  name: string,
): Promise<ExpenseCategoryRow> {
  const { data, error } = await requireClient()
    .from('expense_categories')
    .insert({ shop_id: shopId, name: name.trim() })
    .select('*')
    .single();
  if (error) throw error;
  return data as ExpenseCategoryRow;
}

export async function fetchExpenses(shopId: string): Promise<ExpenseRow[]> {
  const { data, error } = await requireClient()
    .from('expenses')
    .select('*')
    .eq('shop_id', shopId)
    .is('deleted_at', null)
    .order('expense_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(150);
  if (error) throw error;
  return (data ?? []) as ExpenseRow[];
}

export async function recordExpenseRpc(params: {
  shopId: string;
  categoryId: string;
  amount: number;
  paymentMethod: PaymentMethod;
  expenseDate: string;
  note: string;
  allowNegativeOverride?: boolean;
}): Promise<string> {
  const { data, error } = await requireClient().rpc('record_expense', {
    p_shop_id: params.shopId,
    p_category_id: params.categoryId,
    p_amount: params.amount,
    p_payment_method: params.paymentMethod,
    p_expense_date: params.expenseDate,
    p_note: params.note,
    p_allow_negative_override: Boolean(params.allowNegativeOverride),
  });
  if (error) throw error;
  return data as string;
}

export async function fetchCashAccounts(shopId: string): Promise<CashAccountRow[]> {
  const { data, error } = await requireClient()
    .from('cash_accounts')
    .select('*')
    .eq('shop_id', shopId)
    .order('account_type', { ascending: true });
  if (error) throw error;
  return (data ?? []) as CashAccountRow[];
}

export async function fetchCashTransactions(shopId: string): Promise<CashTransactionRow[]> {
  const { data, error } = await requireClient()
    .from('cash_transactions')
    .select('*')
    .eq('shop_id', shopId)
    .order('created_at', { ascending: false })
    .limit(150);
  if (error) throw error;
  return (data ?? []) as CashTransactionRow[];
}

export async function transferCashAccountsRpc(params: {
  shopId: string;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  note: string;
  allowNegativeOverride?: boolean;
}): Promise<void> {
  const { error } = await requireClient().rpc('transfer_cash_between_accounts', {
    p_shop_id: params.shopId,
    p_from_account_id: params.fromAccountId,
    p_to_account_id: params.toAccountId,
    p_amount: params.amount,
    p_note: params.note,
    p_allow_negative_override: Boolean(params.allowNegativeOverride),
  });
  if (error) throw error;
}

export async function setAccountOpeningBalanceRpc(params: {
  shopId: string;
  accountId: string;
  amount: number;
  note?: string;
}): Promise<string> {
  const { data, error } = await requireClient().rpc('set_account_opening_balance', {
    p_shop_id: params.shopId,
    p_account_id: params.accountId,
    p_amount: params.amount,
    p_note: params.note ?? '',
  });
  if (error) throw error;
  return data as string;
}

export async function fetchOwnerWithdrawals(shopId: string): Promise<OwnerWithdrawalRow[]> {
  const { data, error } = await requireClient()
    .from('owner_withdrawals')
    .select('*')
    .eq('shop_id', shopId)
    .order('withdrawal_date', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as OwnerWithdrawalRow[];
}

export async function recordOwnerWithdrawalRpc(params: {
  shopId: string;
  amount: number;
  paymentMethod: 'cash' | 'bkash' | 'nagad' | 'bank';
  withdrawalDate: string;
  note: string;
  allowNegativeOverride?: boolean;
}): Promise<string> {
  const { data, error } = await requireClient().rpc('record_owner_withdrawal', {
    p_shop_id: params.shopId,
    p_amount: params.amount,
    p_payment_method: params.paymentMethod,
    p_withdrawal_date: params.withdrawalDate,
    p_note: params.note,
    p_allow_negative_override: Boolean(params.allowNegativeOverride),
  });
  if (error) throw error;
  return data as string;
}

export async function fetchDailyClosings(shopId: string): Promise<DailyClosingRow[]> {
  const { data, error } = await requireClient()
    .from('daily_closings')
    .select('*')
    .eq('shop_id', shopId)
    .order('closing_date', { ascending: false })
    .limit(60);
  if (error) throw error;
  return (data ?? []) as DailyClosingRow[];
}

export async function closeDailyCashRpc(params: {
  shopId: string;
  closingDate: string;
  countedCash: number;
  note: string;
}): Promise<string> {
  const { data, error } = await requireClient().rpc('close_daily_cash', {
    p_shop_id: params.shopId,
    p_closing_date: params.closingDate,
    p_counted_cash: params.countedCash,
    p_note: params.note,
  });
  if (error) throw error;
  return data as string;
}

export async function reopenDailyClosingRpc(closingId: string, reason: string): Promise<void> {
  const { error } = await requireClient().rpc('reopen_daily_closing', {
    p_closing_id: closingId,
    p_reason: reason,
  });
  if (error) throw error;
}

export async function fetchProfitSummary(
  shopId: string | null,
  startDate: string,
  endDate: string,
): Promise<ProfitSummaryRow> {
  const { data, error } = await requireClient().rpc('get_profit_summary', {
    p_shop_id: shopId,
    p_start_date: startDate,
    p_end_date: endDate,
  });
  if (error) throw error;
  const rows = (data ?? []) as ProfitSummaryRow[];
  return (
    rows[0] ?? {
      total_sales: 0,
      total_returns: 0,
      net_sales: 0,
      total_cogs: 0,
      gross_profit: 0,
      total_expenses: 0,
      net_profit: 0,
      owner_withdrawals: null,
    }
  );
}
