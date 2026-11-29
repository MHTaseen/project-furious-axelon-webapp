import { describe, expect, it } from 'vitest';
import {
  bdPhoneSchema,
  formatBDPhoneDisplay,
  formatBDT,
  formatDhakaDate,
  formatDhakaDateTime,
  formatQty,
  getDhakaCompactDate,
  getDhakaISODate,
  normalizeBDPhone,
} from '@/lib/format';

describe('formatBDT', () => {
  it('formats zero and small amounts correctly', () => {
    expect(formatBDT(0)).toBe('৳0.00');
    expect(formatBDT(50)).toBe('৳50.00');
    expect(formatBDT(999.5)).toBe('৳999.50');
  });

  it('uses South-Asian grouping for thousands, lakhs, and crores', () => {
    expect(formatBDT(1250)).toBe('৳1,250.00');
    expect(formatBDT(125000)).toBe('৳1,25,000.00');
    expect(formatBDT(12500000.75)).toBe('৳1,25,00,000.75');
    expect(formatBDT('9876543.21')).toBe('৳98,76,543.21');
  });

  it('handles negative amounts and invalid input safely', () => {
    expect(formatBDT(-125000)).toBe('-৳1,25,000.00');
    expect(formatBDT(Number.NaN)).toBe('৳0.00');
  });
});

describe('Bangladesh phone normalization', () => {
  it('normalizes local and international formats to +8801XXXXXXXXX', () => {
    expect(normalizeBDPhone('01712345678')).toBe('+8801712345678');
    expect(normalizeBDPhone('01712-345 678')).toBe('+8801712345678');
    expect(normalizeBDPhone('8801812345678')).toBe('+8801812345678');
    expect(normalizeBDPhone('+8801912345678')).toBe('+8801912345678');
  });

  it('rejects invalid Bangladeshi mobile numbers', () => {
    expect(normalizeBDPhone('01212345678')).toBeNull();
    expect(normalizeBDPhone('0171234567')).toBeNull();
    expect(normalizeBDPhone('12345')).toBeNull();
  });

  it('validates and transforms via bdPhoneSchema', () => {
    expect(bdPhoneSchema.parse('01712345678')).toBe('+8801712345678');
    expect(bdPhoneSchema.safeParse('01112345678').success).toBe(false);
  });

  it('formats stored phone numbers cleanly for display', () => {
    expect(formatBDPhoneDisplay('+8801712345678')).toBe('+880 1712-345678');
  });
});

describe('Asia/Dhaka date formatting', () => {
  it('converts UTC timestamps to Asia/Dhaka date accurately across midnight', () => {
    // 2026-11-29T19:00:00Z is 2026-11-30 01:00 AM in Asia/Dhaka (UTC+6)
    const formatted = formatDhakaDate('2026-11-29T19:00:00Z', 'en');
    expect(formatted).toContain('30');
    expect(formatted).toContain('Nov');
    expect(formatted).toContain('2026');
  });

  it('formats date and time in Asia/Dhaka', () => {
    const formatted = formatDhakaDateTime('2026-11-29T10:30:00Z', 'en');
    expect(formatted).toContain('29');
    expect(formatted).toContain('2026');
    expect(formatted.toLowerCase()).toContain('04:30');
  });

  it('returns empty string for invalid date input', () => {
    expect(formatDhakaDate('not-a-date')).toBe('');
  });

  it('uses Asia/Dhaka date (not UTC) at 4:00 AM Dhaka time', () => {
    // 2026-11-29T22:00:00Z is 2026-11-30 04:00 AM in Asia/Dhaka (UTC+6)
    expect(getDhakaISODate('2026-11-29T22:00:00Z')).toBe('2026-11-30');
    expect(getDhakaCompactDate('2026-11-29T22:00:00Z')).toBe('261130');
  });

  it('formats quantities without unnecessary trailing zeros', () => {
    expect(formatQty(17)).toBe('17');
    expect(formatQty('17.000')).toBe('17');
    expect(formatQty('1.500')).toBe('1.5');
    expect(formatQty('0.125')).toBe('0.125');
  });
});
