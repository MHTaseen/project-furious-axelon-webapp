import { describe, expect, it } from 'vitest';
import {
  formatAuditLogDescription,
  prepareAuditLogEntries,
  type AuditActorInfo,
} from '@/features/settings/auditFormat';
import type { AuditLogRow } from '@/lib/database.types';
import i18n from '@/lib/i18n';

function makeEntry(partial: Partial<AuditLogRow>): AuditLogRow {
  return {
    id: '00000000-0000-0000-0000-000000000001',
    table_name: 'sales',
    record_id: '00000000-0000-0000-0000-000000000002',
    action: 'INSERT',
    actor_id: 'actor-1',
    shop_id: 'shop-1',
    old_data: null,
    new_data: null,
    created_at: '2026-11-30T10:00:00Z',
    ...partial,
  };
}

describe('formatAuditLogDescription', () => {
  const actors = new Map<string, AuditActorInfo>([
    ['actor-1', { full_name: 'Store Owner', username: 'owner', role: 'owner' }],
  ]);

  it('formats sale return and negative-balance override in English and Bangla', async () => {
    const retEntry = makeEntry({
      table_name: 'sale_returns',
      action: 'INSERT',
      new_data: { return_number: 'SR-BK-0001', refund_amount: 450, reason: 'Defective' },
    });

    await i18n.changeLanguage('en');
    expect(formatAuditLogDescription(retEntry, actors, i18n.t)).toBe(
      'Store Owner processed sale return SR-BK-0001 for ৳450.00 (Defective)',
    );

    const overrideEntry = makeEntry({
      table_name: 'cash_accounts',
      action: 'UPDATE',
      old_data: { account_name: 'Cash in Hand', balance: 100 },
      new_data: {
        override_negative_balance: true,
        account_name: 'Cash in Hand',
        amount: 300,
        balance: -200,
      },
    });
    expect(formatAuditLogDescription(overrideEntry, actors, i18n.t)).toContain('Cash in Hand');
    expect(formatAuditLogDescription(overrideEntry, actors, i18n.t)).toContain('overrode');

    await i18n.changeLanguage('bn');
    expect(formatAuditLogDescription(retEntry, actors, i18n.t)).toContain('Store Owner');
    expect(formatAuditLogDescription(retEntry, actors, i18n.t)).toContain('SR-BK-0001');
    await i18n.changeLanguage('en');
  });

  it('hides intermediate zero-amount sale_returns INSERT when followed by real UPDATE', () => {
    const updateRow = makeEntry({
      id: 'row-2',
      table_name: 'sale_returns',
      record_id: 'ret-1',
      action: 'UPDATE',
      old_data: { return_number: 'SR-BK-0001', refund_amount: 0 },
      new_data: { return_number: 'SR-BK-0001', refund_amount: 400 },
      created_at: '2026-12-01T10:00:01Z',
    });
    const insertZeroRow = makeEntry({
      id: 'row-1',
      table_name: 'sale_returns',
      record_id: 'ret-1',
      action: 'INSERT',
      new_data: { return_number: 'SR-BK-0001', refund_amount: 0 },
      created_at: '2026-12-01T10:00:00Z',
    });

    const cleaned = prepareAuditLogEntries([updateRow, insertZeroRow]);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0]?.id).toBe('row-2');
  });

  it('describes product variant stock changes with product name, delta, and movement reason', async () => {
    const stockEntry = makeEntry({
      table_name: 'product_variants',
      record_id: 'var-1',
      action: 'UPDATE',
      old_data: { variant_name: 'Default', stock_qty: 10 },
      new_data: { variant_name: 'Default', stock_qty: 11 },
      created_at: '2026-12-01T10:00:01Z',
    });

    const context = {
      variants: new Map([['var-1', { product_name: 'Brake Pad', variant_name: 'Default' }]]),
      movements: [
        {
          variant_id: 'var-1',
          movement_type: 'sale_return' as const,
          qty_change: 1,
          qty_after: 11,
          note: 'SR-BK-0001',
          created_at: '2026-12-01T10:00:01Z',
        },
      ],
    };

    await i18n.changeLanguage('en');
    expect(formatAuditLogDescription(stockEntry, actors, i18n.t, context)).toBe(
      'Store Owner: Brake Pad stock +1 (sale return)',
    );

    await i18n.changeLanguage('bn');
    expect(formatAuditLogDescription(stockEntry, actors, i18n.t, context)).toContain('Brake Pad');
    expect(formatAuditLogDescription(stockEntry, actors, i18n.t, context)).toContain('+1');
    expect(formatAuditLogDescription(stockEntry, actors, i18n.t, context)).toContain('বিক্রয় ফেরত');
    await i18n.changeLanguage('en');
  });
});
