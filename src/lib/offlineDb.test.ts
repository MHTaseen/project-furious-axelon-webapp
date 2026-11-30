import { describe, expect, it } from 'vitest';
import { isLikelyOfflineError } from '@/lib/offlineDb';

describe('offlineDb helpers', () => {
  it('detects browser fetch network errors as likely offline', () => {
    expect(isLikelyOfflineError(new TypeError('Failed to fetch'))).toBe(true);
    expect(
      isLikelyOfflineError({ message: 'NetworkError when attempting to fetch resource.' }),
    ).toBe(true);
    expect(isLikelyOfflineError({ message: 'Load failed' })).toBe(true);
  });

  it('does not treat business validation errors as offline errors', () => {
    expect(isLikelyOfflineError(new Error('Insufficient stock for Helmet'))).toBe(false);
    expect(isLikelyOfflineError({ message: 'Credit limit exceeded' })).toBe(false);
    expect(isLikelyOfflineError(null)).toBe(false);
  });
});
