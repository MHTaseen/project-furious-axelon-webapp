import { describe, expect, it } from 'vitest';
import bn from '@/locales/bn.json';
import en from '@/locales/en.json';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): Map<string, string> {
  const result = new Map<string, string>();
  for (const [key, value] of Object.entries(obj)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childKey, childVal] of collectLeafKeys(
        value as Record<string, unknown>,
        fullKey,
      )) {
        result.set(childKey, childVal);
      }
    } else if (typeof value === 'string') {
      result.set(fullKey, value);
    }
  }
  return result;
}

describe('i18n EN & BN translation parity', () => {
  it('has identical keys in en.json and bn.json with no empty strings', () => {
    const enMap = collectLeafKeys(en as Record<string, unknown>);
    const bnMap = collectLeafKeys(bn as Record<string, unknown>);

    const missingInBn = Array.from(enMap.keys()).filter((k) => !bnMap.has(k));
    const missingInEn = Array.from(bnMap.keys()).filter((k) => !enMap.has(k));
    const emptyEn = Array.from(enMap.entries())
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);
    const emptyBn = Array.from(bnMap.entries())
      .filter(([, v]) => v.trim().length === 0)
      .map(([k]) => k);

    expect(missingInBn).toEqual([]);
    expect(missingInEn).toEqual([]);
    expect(emptyEn).toEqual([]);
    expect(emptyBn).toEqual([]);
  });
});
