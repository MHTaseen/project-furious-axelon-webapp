import type { TFunction } from 'i18next';
import type { AuditLogRow } from '@/lib/database.types';
import { formatBDT, formatQty } from '@/lib/format';

export interface AuditActorInfo {
  full_name: string;
  username: string;
  role: string;
}

type JsonRecord = Record<string, unknown>;

function asRecord(val: unknown): JsonRecord {
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    return val as JsonRecord;
  }
  return {};
}

function str(rec: JsonRecord, key: string): string {
  const val = rec[key];
  return typeof val === 'string' ? val.trim() : '';
}

function num(rec: JsonRecord, key: string): number {
  const val = rec[key];
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

export function formatAuditLogDescription(
  entry: AuditLogRow,
  actors: Map<string, AuditActorInfo>,
  t: TFunction,
): string {
  const actorInfo = entry.actor_id ? actors.get(entry.actor_id) : undefined;
  const actor = actorInfo ? actorInfo.full_name : t('audit.systemActor');
  const next = asRecord(entry.new_data);
  const prev = asRecord(entry.old_data);
  const data = Object.keys(next).length > 0 ? next : prev;

  // Special case: Owner negative cashbook balance override
  if (entry.table_name === 'cash_accounts' && next['override_negative_balance'] === true) {
    return t('audit.negativeBalanceOverride', {
      actor,
      account: str(next, 'account_name') || 'Account',
      amount: formatBDT(num(next, 'amount')),
      balance: formatBDT(num(next, 'balance')),
    });
  }

  // Daily cash closings
  if (entry.table_name === 'daily_closings') {
    const date = str(data, 'closing_date');
    if (entry.action === 'UPDATE' && str(next, 'status') === 'reopened') {
      return t('audit.dailyClosingReopened', {
        actor,
        date,
        reason: str(next, 'reopen_reason') || '—',
      });
    }
    return t('audit.dailyClosingClosed', {
      actor,
      date,
      amount: formatBDT(num(data, 'counted_cash')),
    });
  }

  // Sales
  if (entry.table_name === 'sales') {
    const inv = str(data, 'invoice_number');
    const total = formatBDT(num(data, 'grand_total'));
    if (entry.action === 'INSERT') {
      return t('audit.saleCreated', { actor, invoice: inv, amount: total });
    }
    if (prev['needs_review'] === true && next['needs_review'] === false) {
      return t('audit.saleReviewed', { actor, invoice: inv });
    }
    return t('audit.saleUpdated', { actor, invoice: inv, amount: total });
  }

  // Sale returns
  if (entry.table_name === 'sale_returns') {
    const retNum = str(data, 'return_number');
    const refund = formatBDT(num(data, 'refund_amount'));
    const reason = str(data, 'reason');
    return t('audit.saleReturn', {
      actor,
      ref: retNum,
      amount: refund,
      reason: reason ? ` (${reason})` : '',
    });
  }

  // Sale return items
  if (entry.table_name === 'sale_return_items') {
    return t('audit.saleReturnItem', {
      actor,
      qty: formatQty(num(data, 'quantity')),
      amount: formatBDT(num(data, 'line_refund')),
    });
  }

  // Customer payments
  if (entry.table_name === 'customer_payments') {
    return t('audit.customerPayment', {
      actor,
      amount: formatBDT(num(data, 'amount')),
      ref: str(data, 'receipt_number'),
    });
  }

  // Expenses
  if (entry.table_name === 'expenses') {
    const note = str(data, 'note');
    return t('audit.expenseRecorded', {
      actor,
      amount: formatBDT(num(data, 'amount')),
      note: note ? ` — ${note}` : '',
    });
  }

  // Owner withdrawals
  if (entry.table_name === 'owner_withdrawals') {
    const note = str(data, 'note');
    return t('audit.ownerWithdrawal', {
      actor,
      amount: formatBDT(num(data, 'amount')),
      note: note ? ` — ${note}` : '',
    });
  }

  // Purchases
  if (entry.table_name === 'purchases') {
    return t('audit.purchaseRecorded', {
      actor,
      ref: str(data, 'purchase_number'),
      amount: formatBDT(num(data, 'total_amount')),
    });
  }

  // Supplier payments
  if (entry.table_name === 'supplier_payments') {
    return t('audit.supplierPayment', {
      actor,
      amount: formatBDT(num(data, 'amount')),
    });
  }

  // Purchase returns
  if (entry.table_name === 'purchase_returns') {
    return t('audit.purchaseReturn', {
      actor,
      qty: formatQty(num(data, 'quantity')),
      ref: str(data, 'return_number'),
      amount: formatBDT(num(data, 'total_amount')),
    });
  }

  // Damages
  if (entry.table_name === 'damages') {
    return t('audit.damageRecorded', {
      actor,
      qty: formatQty(num(data, 'quantity')),
      reason: str(data, 'reason') || '—',
    });
  }

  // Stock transfers
  if (entry.table_name === 'stock_transfers') {
    return t('audit.stockTransfer', {
      actor,
      ref: str(data, 'transfer_number'),
    });
  }

  // Stock counts
  if (entry.table_name === 'stock_counts') {
    return t('audit.stockCount', {
      actor,
      ref: str(data, 'count_number'),
    });
  }

  // Products
  if (entry.table_name === 'products') {
    const name = str(data, 'name');
    if (entry.action === 'UPDATE' && !prev['deleted_at'] && next['deleted_at']) {
      return t('audit.productDeleted', { actor, name });
    }
    if (entry.action === 'UPDATE' && prev['deleted_at'] && !next['deleted_at']) {
      return t('audit.productRestored', { actor, name });
    }
    if (entry.action === 'INSERT') {
      return t('audit.productCreated', { actor, name });
    }
    if (entry.action === 'DELETE') {
      return t('audit.productDeletedForever', { actor, name });
    }
    return t('audit.productUpdated', { actor, name });
  }

  // Repair jobs
  if (entry.table_name === 'repair_jobs') {
    const job = str(data, 'job_number');
    const customer = str(data, 'customer_name');
    if (entry.action === 'INSERT') {
      return t('audit.repairCreated', { actor, ref: job, customer });
    }
    return t('audit.repairUpdated', {
      actor,
      ref: job,
      status: str(next, 'status') || str(data, 'status'),
    });
  }

  // Repair job parts
  if (entry.table_name === 'repair_job_parts') {
    return t('audit.repairPartAdded', {
      actor,
      qty: formatQty(num(data, 'quantity')),
      item: str(data, 'item_name'),
    });
  }

  // Warranty claims
  if (entry.table_name === 'warranty_claims') {
    return t('audit.warrantyUpdated', {
      actor,
      ref: str(data, 'claim_number'),
      item: str(data, 'item_name'),
      status: str(data, 'status'),
    });
  }

  // Customers & Suppliers
  if (entry.table_name === 'customers') {
    const name = str(data, 'name');
    if (entry.action === 'INSERT') return t('audit.customerCreated', { actor, name });
    if (entry.action === 'UPDATE' && !prev['deleted_at'] && next['deleted_at']) {
      return t('audit.customerDeleted', { actor, name });
    }
    return t('audit.customerUpdated', { actor, name });
  }

  if (entry.table_name === 'suppliers') {
    const name = str(data, 'name');
    if (entry.action === 'INSERT') return t('audit.supplierCreated', { actor, name });
    if (entry.action === 'UPDATE' && !prev['deleted_at'] && next['deleted_at']) {
      return t('audit.supplierDeleted', { actor, name });
    }
    return t('audit.supplierUpdated', { actor, name });
  }

  // Shops & Profiles & Settings
  if (entry.table_name === 'shops') {
    const name = str(data, 'name');
    return entry.action === 'INSERT'
      ? t('audit.shopCreated', { actor, name })
      : t('audit.shopUpdated', { actor, name });
  }

  if (entry.table_name === 'profiles') {
    const name = str(data, 'full_name') || str(data, 'username');
    return entry.action === 'INSERT'
      ? t('audit.staffCreated', { actor, name })
      : t('audit.staffUpdated', { actor, name });
  }

  if (entry.table_name === 'app_settings') {
    return t('audit.settingsUpdated', { actor });
  }

  // Friendly fallback (never raw uppercase table name alone)
  const label = entry.table_name.replace(/_/g, ' ');
  const actionKey =
    entry.action === 'INSERT'
      ? 'audit.genericCreated'
      : entry.action === 'DELETE'
        ? 'audit.genericDeleted'
        : 'audit.genericUpdated';
  return t(actionKey, { actor, item: label });
}
