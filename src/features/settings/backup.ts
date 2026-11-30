import { getDhakaISODate } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';

export const LAST_BACKUP_STORAGE_KEY = 'fa_last_backup_at';
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

export function getLastBackupTimestamp(): string | null {
  try {
    return window.localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function isBackupOverdue(nowMs: number): boolean {
  const raw = getLastBackupTimestamp();
  if (!raw) return true;
  const parsed = Date.parse(raw);
  if (!Number.isFinite(parsed)) return true;
  return nowMs - parsed >= SEVEN_DAYS_MS;
}

function recordBackupTimestamp(): void {
  try {
    window.localStorage.setItem(LAST_BACKUP_STORAGE_KEY, new Date().toISOString());
  } catch {
    // Ignore storage errors
  }
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

async function collectFullOwnerBackupData(): Promise<Record<string, unknown[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured');

  const [
    shops,
    appSettings,
    products,
    variants,
    variantCosts,
    suppliers,
    purchases,
    customers,
    sales,
    saleItems,
    expenses,
    cashAccounts,
    ownerWithdrawals,
    repairJobs,
    warrantyClaims,
  ] = await Promise.all([
    supabase.from('shops').select('*'),
    supabase.from('app_settings').select('*'),
    supabase.from('products').select('*'),
    supabase.from('product_variants').select('*'),
    supabase.from('variant_costs').select('*'),
    supabase.from('suppliers').select('*'),
    supabase.from('purchases').select('*'),
    supabase.from('customers').select('*'),
    supabase.from('sales').select('*').order('created_at', { ascending: false }).limit(2000),
    supabase.from('sale_items').select('*').order('created_at', { ascending: false }).limit(5000),
    supabase.from('expenses').select('*').order('expense_date', { ascending: false }).limit(2000),
    supabase.from('cash_accounts').select('*'),
    supabase.from('owner_withdrawals').select('*'),
    supabase.from('repair_jobs').select('*'),
    supabase.from('warranty_claims').select('*'),
  ]);

  return {
    shops: (shops.data ?? []) as unknown[],
    app_settings: (appSettings.data ?? []) as unknown[],
    products: (products.data ?? []) as unknown[],
    product_variants: (variants.data ?? []) as unknown[],
    variant_costs: (variantCosts.data ?? []) as unknown[],
    suppliers: (suppliers.data ?? []) as unknown[],
    purchases: (purchases.data ?? []) as unknown[],
    customers: (customers.data ?? []) as unknown[],
    sales: (sales.data ?? []) as unknown[],
    sale_items: (saleItems.data ?? []) as unknown[],
    expenses: (expenses.data ?? []) as unknown[],
    cash_accounts: (cashAccounts.data ?? []) as unknown[],
    owner_withdrawals: (ownerWithdrawals.data ?? []) as unknown[],
    repair_jobs: (repairJobs.data ?? []) as unknown[],
    warranty_claims: (warrantyClaims.data ?? []) as unknown[],
  };
}

export async function downloadFullBackupJson(): Promise<void> {
  const tables = await collectFullOwnerBackupData();
  const payload = {
    exported_at_dhaka: getDhakaISODate(),
    exported_at_iso: new Date().toISOString(),
    app: 'Furious Axelon',
    tables,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerBlobDownload(blob, `furious-axelon-backup-${getDhakaISODate()}.json`);
  recordBackupTimestamp();
}

export async function downloadFullBackupExcel(): Promise<void> {
  const tables = await collectFullOwnerBackupData();
  const ExcelJS = await import('exceljs');
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  for (const [sheetName, rows] of Object.entries(tables)) {
    const ws = wb.addWorksheet(sheetName.slice(0, 31));
    if (rows.length === 0) {
      ws.addRow(['No records']);
      continue;
    }
    const first = rows[0] as Record<string, unknown>;
    const headers = Object.keys(first);
    ws.addRow(headers);
    ws.getRow(1).font = { bold: true };
    for (const row of rows as Record<string, unknown>[]) {
      ws.addRow(
        headers.map((h) => {
          const val = row[h];
          if (val === null || val === undefined) return '';
          if (typeof val === 'object') return JSON.stringify(val);
          return val;
        }),
      );
    }
  }

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  triggerBlobDownload(blob, `furious-axelon-backup-${getDhakaISODate()}.xlsx`);
  recordBackupTimestamp();
}
