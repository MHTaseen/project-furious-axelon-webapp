import { z } from 'zod';

export const APP_TIMEZONE = 'Asia/Dhaka';
export const BDT_SYMBOL = '৳';

/**
 * Formats an amount in Bangladeshi Taka using South-Asian grouping (e.g. ৳1,25,000.00).
 * Accepts number or numeric string (to preserve precision from PostgreSQL numeric(14,2)).
 */
export function formatBDT(amount: number | string): string {
  const numericValue = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(numericValue)) {
    return `${BDT_SYMBOL}0.00`;
  }

  const isNegative = numericValue < 0;
  const fixed = Math.abs(numericValue).toFixed(2);
  const parts = fixed.split('.');
  const integerPart = parts[0] ?? '0';
  const decimalPart = parts[1] ?? '00';

  const groupedInteger = groupSouthAsian(integerPart);
  return `${isNegative ? '-' : ''}${BDT_SYMBOL}${groupedInteger}.${decimalPart}`;
}

function groupSouthAsian(digits: string): string {
  if (digits.length <= 3) {
    return digits;
  }

  const lastThree = digits.slice(-3);
  const remaining = digits.slice(0, -3);
  const groupedRemaining = remaining.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `${groupedRemaining},${lastThree}`;
}

/**
 * Formats a Date or ISO timestamp in Asia/Dhaka timezone.
 */
export function formatDhakaDate(
  dateInput: Date | string | number,
  locale: 'en' | 'bn' = 'en',
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const intlLocale = locale === 'bn' ? 'bn-BD' : 'en-GB';
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Formats a Date or ISO timestamp with time in Asia/Dhaka timezone.
 */
export function formatDhakaDateTime(
  dateInput: Date | string | number,
  locale: 'en' | 'bn' = 'en',
): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    return '';
  }

  const intlLocale = locale === 'bn' ? 'bn-BD' : 'en-GB';
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

const BD_PHONE_REGEX = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes Bangladeshi mobile numbers into the canonical +8801XXXXXXXXX format.
 * Accepts: 01XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX (with optional spaces or hyphens).
 * Returns null if invalid.
 */
export function normalizeBDPhone(input: string): string | null {
  const cleaned = input.replace(/[\s()-]/g, '');

  let normalized: string;
  if (/^01[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+88${cleaned}`;
  } else if (/^8801[3-9]\d{8}$/.test(cleaned)) {
    normalized = `+${cleaned}`;
  } else if (BD_PHONE_REGEX.test(cleaned)) {
    normalized = cleaned;
  } else {
    return null;
  }

  return normalized;
}

/**
 * Reusable Zod schema for validating and normalizing Bangladeshi phone numbers.
 */
export const bdPhoneSchema = z
  .string()
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeBDPhone(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Enter a valid Bangladeshi phone number (e.g. 017XXXXXXXX)',
      });
      return z.NEVER;
    }
    return normalized;
  });

/**
 * Formats a stored +8801XXXXXXXXX number for readable display: +880 17XX-XXXXXX.
 */
export function formatBDPhoneDisplay(phone: string): string {
  const normalized = normalizeBDPhone(phone);
  if (!normalized) {
    return phone;
  }
  return `${normalized.slice(0, 4)} ${normalized.slice(4, 8)}-${normalized.slice(8)}`;
}
