import { describe, expect, it } from 'vitest';
import { mapDatabaseError } from '@/lib/errors';
import i18n from '@/lib/i18n';

describe('mapDatabaseError', () => {
  it('maps below-zero stock error to friendly English and Bangla messages with unit', async () => {
    const dbErr = new Error(
      'Stock cannot go below zero (current: 17.000, requested change: -20.000)',
    );

    await i18n.changeLanguage('en');
    expect(mapDatabaseError(dbErr, i18n.t, { unitShort: 'pcs' })).toBe(
      'Not enough stock: only 17 pcs available.',
    );

    await i18n.changeLanguage('bn');
    expect(mapDatabaseError(dbErr, i18n.t, { unitShort: 'pcs' })).toBe(
      'পর্যাপ্ত স্টক নেই: মাত্র 17 pcs মজুদ আছে।',
    );
    await i18n.changeLanguage('en');
  });

  it('maps serial count mismatch and duplicate barcode errors cleanly', async () => {
    await i18n.changeLanguage('en');
    expect(
      mapDatabaseError(
        new Error('Serial-tracked product requires exactly 3 serial number(s), got 1'),
        i18n.t,
      ),
    ).toBe('Please enter exactly 3 serial number(s) (you entered 1).');

    expect(
      mapDatabaseError(
        new Error(
          'duplicate key value violates unique constraint "product_variants_unique_barcode_idx"',
        ),
        i18n.t,
      ),
    ).toBe('That barcode is already used by another item in this shop.');
  });

  it('maps duplicate product and Stage 3 supplier balance errors cleanly', async () => {
    await i18n.changeLanguage('en');
    expect(
      mapDatabaseError(
        new Error(
          'duplicate key value violates unique constraint "products_unique_name_brand_idx"',
        ),
        i18n.t,
      ),
    ).toBe('A product with this name and brand already exists in this shop.');

    expect(
      mapDatabaseError(
        new Error('Payment exceeds supplier balance (due: 1500.00, requested: 2000.00)'),
        i18n.t,
      ),
    ).toBe('Payment cannot be more than the supplier due balance (৳1,500.00).');

    expect(
      mapDatabaseError(
        new Error('Cannot delete a supplier with an unsettled balance (-250.00)'),
        i18n.t,
      ),
    ).toBe(
      'Cannot delete this supplier while there is an unsettled balance. Settle the account first.',
    );

    expect(
      mapDatabaseError(
        new Error(
          'Return quantity exceeds purchased quantity (purchased: 10.000, already returned: 3.000, requested: 8.000)',
        ),
        i18n.t,
      ),
    ).toBe(
      'Return quantity is more than what was bought on that purchase (purchased: 10, already returned: 3).',
    );

    expect(
      mapDatabaseError(new Error('This purchase order has already been received'), i18n.t),
    ).toBe('This purchase order has already been received.');
  });

  it('maps backdating, future date, closed-day, and offline timestamp errors cleanly', async () => {
    await i18n.changeLanguage('en');
    expect(
      mapDatabaseError(
        new Error('Future business dates are not allowed (today is 2026-11-30)'),
        i18n.t,
      ),
    ).toBe("Future dates are not allowed. Choose today's date or earlier.");

    expect(
      mapDatabaseError(
        new Error(
          "Only today's date (2026-11-30) is allowed for staff; only the owner can backdate entries",
        ),
        i18n.t,
      ),
    ).toBe("Only today's date is allowed for staff. Only the owner can backdate entries.");

    expect(
      mapDatabaseError(
        new Error(
          'Cannot post transactions on 2026-01-15 because daily cash closing is already closed. Owner must reopen the day first.',
        ),
        i18n.t,
      ),
    ).toBe('Daily cash for this date is already closed. Only the owner can reopen it.');

    expect(
      mapDatabaseError(new Error('Offline sync timestamp cannot be older than 3 days'), i18n.t),
    ).toBe('Offline sale timestamp is invalid or older than 3 days.');
  });
});
