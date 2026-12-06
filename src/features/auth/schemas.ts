import { z } from 'zod';
import { normalizeBDPhone } from '@/lib/format';

export const STAFF_INTERNAL_DOMAIN = 'staff.internal';
export const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;

/**
 * Maps a staff username to its hidden internal email (`username@staff.internal`).
 * If the user enters a real email (e.g. the store owner), it is normalized and kept as-is.
 */
export function resolveLoginEmail(identifier: string): string {
  const cleaned = identifier.trim().toLowerCase();
  if (cleaned.includes('@')) {
    return cleaned;
  }
  return `${cleaned}@${STAFF_INTERNAL_DOMAIN}`;
}

export const strongPasswordSchema = z
  .string()
  .min(10, 'Password must be at least 10 characters')
  .max(128, 'Password is too long')
  .refine((val) => /[a-z]/.test(val), 'Include at least one lowercase letter')
  .refine((val) => /[A-Z]/.test(val), 'Include at least one uppercase letter')
  .refine((val) => /[0-9]/.test(val), 'Include at least one number')
  .refine((val) => /[^a-zA-Z0-9]/.test(val), 'Include at least one symbol (e.g. !@#$)');

export const loginSchema = z.object({
  identifier: z.string().trim().min(3, 'Enter your username or email'),
  password: z.string().min(1, 'Enter your password'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const ownerEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .refine(
    (val) => !val.endsWith(`@${STAFF_INTERNAL_DOMAIN}`),
    'Enter a real email address (staff usernames cannot receive email)',
  );

export const forgotPasswordSchema = z.object({
  email: ownerEmailSchema,
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const changeOwnerEmailSchema = z.object({
  new_email: ownerEmailSchema,
});

export type ChangeOwnerEmailFormValues = z.infer<typeof changeOwnerEmailSchema>;

export const resetPasswordSchema = z
  .object({
    new_password: strongPasswordSchema,
    confirm_password: z.string().min(1, 'Confirm your new password'),
  })
  .refine((val) => val.new_password === val.confirm_password, {
    message: 'Passwords do not match',
    path: ['confirm_password'],
  });

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const mfaCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[0-9]{6}$/, 'Enter the 6-digit code from your authenticator app'),
});

export type MfaCodeFormValues = z.infer<typeof mfaCodeSchema>;

export const appPinSchema = z.object({
  pin: z
    .string()
    .trim()
    .regex(/^[0-9]{4,6}$/, 'PIN must be 4 to 6 digits'),
});

export type AppPinFormValues = z.infer<typeof appPinSchema>;

const optionalBDPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((val, ctx) => {
    if (!val) return null;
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

export const createStaffSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(USERNAME_REGEX, 'Use 3-32 lowercase letters, numbers, dots, underscores, or hyphens'),
  full_name: z.string().trim().min(1, 'Full name is required').max(120),
  phone: optionalBDPhoneSchema,
  role: z.enum(['manager', 'cashier']),
  password: strongPasswordSchema,
  shop_ids: z.array(z.string().uuid()).min(1, 'Select at least one shop'),
});

export type CreateStaffFormInput = z.input<typeof createStaffSchema>;
export type CreateStaffFormValues = z.output<typeof createStaffSchema>;

export const updateStaffSchema = z.object({
  full_name: z.string().trim().min(1, 'Full name is required').max(120),
  phone: optionalBDPhoneSchema,
  role: z.enum(['manager', 'cashier']),
  shop_ids: z.array(z.string().uuid()).min(1, 'Select at least one shop'),
});

export type UpdateStaffFormInput = z.input<typeof updateStaffSchema>;
export type UpdateStaffFormValues = z.output<typeof updateStaffSchema>;

export const resetStaffPasswordSchema = z.object({
  new_password: strongPasswordSchema,
});

export type ResetStaffPasswordValues = z.infer<typeof resetStaffPasswordSchema>;

/**
 * Generates a cryptographically strong 14-character password guaranteed to satisfy
 * Supabase Auth rules (lower, upper, digit, symbol).
 */
export function generateStrongPassword(length = 14): string {
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const symbols = '!@#$%^&*_-';
  const all = lower + upper + digits + symbols;

  const pick = (charset: string): string => {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const idx = (buf[0] ?? 0) % charset.length;
    return charset.charAt(idx);
  };

  const chars = [pick(lower), pick(upper), pick(digits), pick(symbols)];
  while (chars.length < Math.max(10, length)) {
    chars.push(pick(all));
  }

  // Fisher-Yates shuffle with Web Crypto
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    const j = (buf[0] ?? 0) % (i + 1);
    const tmp = chars[i];
    const swapVal = chars[j];
    if (tmp !== undefined && swapVal !== undefined) {
      chars[i] = swapVal;
      chars[j] = tmp;
    }
  }

  return chars.join('');
}
