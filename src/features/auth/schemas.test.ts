import { describe, expect, it } from 'vitest';
import {
  appPinSchema,
  changeOwnerEmailSchema,
  createStaffSchema,
  forgotPasswordSchema,
  generateStrongPassword,
  mfaCodeSchema,
  resetPasswordSchema,
  resolveLoginEmail,
  strongPasswordSchema,
} from '@/features/auth/schemas';

describe('resolveLoginEmail', () => {
  it('maps staff usernames to @staff.internal', () => {
    expect(resolveLoginEmail('rahim_cashier')).toBe('rahim_cashier@staff.internal');
    expect(resolveLoginEmail('  Karim.01  ')).toBe('karim.01@staff.internal');
  });

  it('preserves real email addresses for owner login', () => {
    expect(resolveLoginEmail('Owner@Example.com')).toBe('owner@example.com');
  });
});

describe('strongPasswordSchema & generateStrongPassword', () => {
  it('requires >= 10 chars with lower, upper, digit, and symbol', () => {
    expect(strongPasswordSchema.safeParse('short1!A').success).toBe(false);
    expect(strongPasswordSchema.safeParse('alllowercase1!').success).toBe(false);
    expect(strongPasswordSchema.safeParse('ALLUPPERCASE1!').success).toBe(false);
    expect(strongPasswordSchema.safeParse('NoNumbersHere!').success).toBe(false);
    expect(strongPasswordSchema.safeParse('NoSymbolsHere12').success).toBe(false);
    expect(strongPasswordSchema.safeParse('StrongPass!2026').success).toBe(true);
  });

  it('generates valid strong passwords consistently', () => {
    for (let i = 0; i < 10; i += 1) {
      const pwd = generateStrongPassword();
      expect(pwd.length).toBeGreaterThanOrEqual(14);
      expect(strongPasswordSchema.safeParse(pwd).success).toBe(true);
    }
  });
});

describe('createStaffSchema security constraints', () => {
  const validShopId = '11111111-1111-4111-8111-111111111111';

  it('rejects role "owner" and accepts only manager or cashier', () => {
    const ownerAttempt = createStaffSchema.safeParse({
      username: 'second_owner',
      full_name: 'Fake Owner',
      role: 'owner',
      password: 'StrongPass!2026',
      shop_ids: [validShopId],
    });
    expect(ownerAttempt.success).toBe(false);

    const validStaff = createStaffSchema.safeParse({
      username: 'rahim_cashier',
      full_name: 'Rahim Mia',
      phone: '01712345678',
      role: 'cashier',
      password: 'StrongPass!2026',
      shop_ids: [validShopId],
    });
    expect(validStaff.success).toBe(true);
    if (validStaff.success) {
      expect(validStaff.data.phone).toBe('+8801712345678');
    }
  });

  it('requires at least one assigned shop', () => {
    const noShop = createStaffSchema.safeParse({
      username: 'rahim_cashier',
      full_name: 'Rahim Mia',
      role: 'cashier',
      password: 'StrongPass!2026',
      shop_ids: [],
    });
    expect(noShop.success).toBe(false);
  });
});

describe('mfaCodeSchema and appPinSchema', () => {
  it('validates 6-digit TOTP codes', () => {
    expect(mfaCodeSchema.safeParse({ code: '123456' }).success).toBe(true);
    expect(mfaCodeSchema.safeParse({ code: '12345' }).success).toBe(false);
    expect(mfaCodeSchema.safeParse({ code: 'abcdef' }).success).toBe(false);
  });

  it('validates 4-6 digit app lock PINs', () => {
    expect(appPinSchema.safeParse({ pin: '1234' }).success).toBe(true);
    expect(appPinSchema.safeParse({ pin: '123456' }).success).toBe(true);
    expect(appPinSchema.safeParse({ pin: '123' }).success).toBe(false);
    expect(appPinSchema.safeParse({ pin: '1234567' }).success).toBe(false);
  });
});

describe('owner email change & password reset schemas', () => {
  it('accepts valid real emails and rejects @staff.internal addresses', () => {
    const ok = forgotPasswordSchema.safeParse({ email: '  Owner.New@Example.COM ' });
    expect(ok.success).toBe(true);
    if (ok.success) {
      expect(ok.data.email).toBe('owner.new@example.com');
    }

    expect(forgotPasswordSchema.safeParse({ email: 'rahim@staff.internal' }).success).toBe(false);
    expect(changeOwnerEmailSchema.safeParse({ new_email: 'cashier@staff.internal' }).success).toBe(
      false,
    );
    expect(changeOwnerEmailSchema.safeParse({ new_email: 'not-an-email' }).success).toBe(false);
    expect(changeOwnerEmailSchema.safeParse({ new_email: 'admin@shop.bd' }).success).toBe(true);
  });

  it('requires strong matching passwords on resetPasswordSchema', () => {
    expect(
      resetPasswordSchema.safeParse({
        new_password: 'StrongPass!2026',
        confirm_password: 'StrongPass!2026',
      }).success,
    ).toBe(true);

    expect(
      resetPasswordSchema.safeParse({
        new_password: 'StrongPass!2026',
        confirm_password: 'DifferentPass!2026',
      }).success,
    ).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        new_password: 'weak',
        confirm_password: 'weak',
      }).success,
    ).toBe(false);
  });
});
