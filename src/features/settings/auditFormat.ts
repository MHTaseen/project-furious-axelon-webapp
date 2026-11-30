import type { TFunction } from 'i18next';
import type { AuditStockMovementInfo, AuditVariantInfo } from '@/features/settings/api';
import type { AuditLogRow, StockMovementType } from '@/lib/database.types';
import { formatBDT, formatQty } from '@/lib/format';

export interface AuditActorInfo {
  full_name: string;
  username: string;
  role: string;
}

export interface AuditFormatContext {
  variants?: Map<string, AuditVariantInfo>;
  movements?: AuditStockMovementInfo[];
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

/**
 * Hides intermediate zero-amount `sale_returns` INSERT rows when a matching
 * `sale_returns` UPDATE row with the real `refund_amount > 0` exists for the
 * same `record_id` (since `return_sale` inserts the header at ৳0.00 before
 * computing return lines and updating `refund_amount`).
 */
export function prepareAuditLogEntries(logs: AuditLogRow[]): AuditLogRow[] {
  const finalizedSaleReturnIds = new Set<string>();
  for (const row of logs) {
    if (row.table_name === 'sale_returns' && row.action === 'UPDATE' && row.record_id) {
      const next = asRecord(row.new_data);
      if (num(next, 'refund_amount') > 0) {
        finalizedSaleReturnIds.add(row.record_id);
      }
    }
  }

  return logs.filter((row) => {
    if (
      row.table_name === 'sale_returns' &&
      row.action === 'INSERT' &&
      row.record_id &&
      finalizedSaleReturnIds.has(row.record_id)
    ) {
      const next = asRecord(row.new_data);
      if (num(next, 'refund_amount') === 0) {
        return false;
      }
    }
    return true;
  });
}

function formatVariantLabel(
  variantId: string | null,
  data: JsonRecord,
  variants?: Map<string, AuditVariantInfo>,
): string {
  const info = variantId ? variants?.get(variantId) : undefined;
  const prodName = info?.product_name?.trim() || '';
  const varName = info?.variant_name?.trim() || str(data, 'variant_name');
  if (prodName) {
    return varName && varName.toLowerCase() !== 'default' ? `${prodName} (${varName})` : prodName;
  }
  return varName && varName.toLowerCase() !== 'default' ? varName : 'Item';
}

function findMatchingStockMovement(
  variantId: string | null,
  delta: number,
  newStock: number,
  createdAt: string,
  movements?: AuditStockMovementInfo[],
): StockMovementType | null {
  if (!variantId || !movements || movements.length === 0) return null;
  const targetMs = Date.parse(createdAt);
  let best: { type: StockMovementType; diffMs: number } | null = null;
  for (const mv of movements) {
    if (mv.variant_id !== variantId) continue;
    if (Math.abs(mv.qty_change - delta) > 0.0005) continue;
    if (Math.abs(mv.qty_after - newStock) > 0.0005) continue;
    const mvMs = Date.parse(mv.created_at);
    const diffMs =
      Number.isFinite(targetMs) && Number.isFinite(mvMs) ? Math.abs(mvMs - targetMs) : 0;
    if (diffMs <= 15_000 && (!best || diffMs < best.diffMs)) {
      best = { type: mv.movement_type, diffMs };
    }
  }
  return best?.type ?? null;
}

export function formatAuditLogDescription(
  entry: AuditLogRow,
  actors: Map<string, AuditActorInfo>,
  t: TFunction,
  context?: AuditFormatContext,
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

  // Product variants (stock changes & price/variant edits)
  if (entry.table_name === 'product_variants') {
    const item = formatVariantLabel(entry.record_id, data, context?.variants);
    if (entry.action === 'UPDATE') {
      const oldQty = num(prev, 'stock_qty');
      const newQty = num(next, 'stock_qty');
      const delta = Math.round((newQty - oldQty) * 1000) / 1000;
      if (Math.abs(delta) > 0.0001) {
        const signed = `${delta > 0 ? '+' : '-'}${formatQty(Math.abs(delta))}`;
        const mvType = findMatchingStockMovement(
          entry.record_id,
          delta,
          newQty,
          entry.created_at,
          context?.movements,
        );
        if (mvType) {
          return t('audit.stockChangedWithReason', {
            actor,
            item,
            delta: signed,
            reason: t(`audit.moveReason_${mvType}`),
          });
        }
        return t('audit.stockChanged', { actor, item, delta: signed });
      }
      if (
        num(prev, 'retail_price') !== num(next, 'retail_price') ||
        num(prev, 'wholesale_price') !== num(next, 'wholesale_price')
      ) {
        return t('audit.variantPriceUpdated', { actor, item });
      }
      return t('audit.variantUpdated', { actor, item });
    }
    if (entry.action === 'INSERT') {
      return t('audit.variantCreated', { actor, item });
    }
    return t('audit.variantDeleted', { actor, item });
  }

  // Owner Lists & Templates (Units, Custom Fields, Expense Categories, WhatsApp Templates)
  if (entry.table_name === 'units') {
    const name = str(data, 'name');
    if (entry.action === 'INSERT') return t('audit.unitCreated', { actor, name });
    if (entry.action === 'DELETE') return t('audit.unitDeleted', { actor, name });
    return t('audit.unitUpdated', { actor, name });
  }

  if (entry.table_name === 'custom_field_definitions') {
    const name = str(data, 'label');
    if (entry.action === 'INSERT') return t('audit.customFieldCreated', { actor, name });
    if (entry.action === 'DELETE') return t('audit.customFieldDeleted', { actor, name });
    return t('audit.customFieldUpdated', { actor, name });
  }

  if (entry.table_name === 'expense_categories') {
    const name = str(data, 'name');
    if (entry.action === 'INSERT') return t('audit.expenseCategoryCreated', { actor, name });
    if (entry.action === 'DELETE') return t('audit.expenseCategoryDeleted', { actor, name });
    return t('audit.expenseCategoryUpdated', { actor, name });
  }

  if (entry.table_name === 'whatsapp_templates') {
    const name = str(data, 'title') || str(data, 'template_key');
    if (entry.action === 'INSERT') return t('audit.templateCreated', { actor, name });
    if (entry.action === 'DELETE') return t('audit.templateDeleted', { actor, name });
    return t('audit.templateUpdated', { actor, name });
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
