import type { TFunction } from 'i18next';
import { formatBDT, formatQty } from '@/lib/format';

/**
 * Maps PostgreSQL / Supabase / Edge Function errors into clear, specific,
 * plain-language English or Bangla messages (never exposing raw technical details).
 */
export function mapDatabaseError(
  error: unknown,
  t: TFunction,
  options?: { unitShort?: string },
): string {
  const raw =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'message' in error
        ? String((error as { message: unknown }).message)
        : '';

  if (!raw) {
    return t('errors.unexpectedActionFailed');
  }

  // Stock cannot go below zero (current: 17.000, requested change: -20.000)
  const belowZeroMatch = raw.match(/Stock cannot go below zero \(current:\s*([0-9.-]+)/i);
  if (belowZeroMatch) {
    const available = formatQty(belowZeroMatch[1] ?? '0');
    const unit = options?.unitShort ? ` ${options.unitShort}` : '';
    return t('errors.notEnoughStock', { available: `${available}${unit}` });
  }

  // Serial-tracked product requires exactly X serial number(s), got Y
  const serialMatch = raw.match(/requires exactly\s+(\d+)\s+serial number\(s\),\s+got\s+(\d+)/i);
  if (serialMatch) {
    return t('errors.serialCountMismatch', {
      expected: serialMatch[1] ?? '0',
      got: serialMatch[2] ?? '0',
    });
  }

  if (/whole-number/i.test(raw) && /serial/i.test(raw)) {
    return t('errors.serialWholeNumber');
  }

  if (/product_variants_unique_barcode_idx/i.test(raw) || /duplicate.*barcode/i.test(raw)) {
    return t('errors.duplicateBarcode');
  }

  if (/product_variants_unique_sku_idx/i.test(raw) || /duplicate.*sku/i.test(raw)) {
    return t('errors.duplicateSku');
  }

  if (/serial_numbers_unique_idx/i.test(raw)) {
    return t('errors.duplicateSerial');
  }

  if (/products_unique_name_brand_idx/i.test(raw)) {
    return t('errors.duplicateProduct');
  }

  if (/suppliers_unique_name_idx/i.test(raw)) {
    return t('errors.duplicateSupplier');
  }

  if (/suppliers_phone_bd_format/i.test(raw)) {
    return t('errors.invalidBdPhone');
  }

  // Payment exceeds supplier balance (due: 1500.00, requested: 2000.00)
  const balanceMatch = raw.match(/Payment exceeds supplier balance \(due:\s*([0-9.-]+)/i);
  if (balanceMatch) {
    return t('errors.paymentExceedsBalance', { due: formatBDT(balanceMatch[1] ?? '0') });
  }

  // Paid amount (2000.00) cannot exceed purchase total (1500.00)
  const paidTotalMatch = raw.match(/cannot exceed purchase total \(([0-9.-]+)\)/i);
  if (paidTotalMatch) {
    return t('errors.paidExceedsTotal', { total: formatBDT(paidTotalMatch[1] ?? '0') });
  }

  if (/Cannot delete a supplier with an (unpaid|unsettled) balance/i.test(raw)) {
    return t('errors.supplierHasUnpaidBalance');
  }

  if (/No due balance to pay for this supplier/i.test(raw)) {
    return t('errors.supplierNoDueToPay');
  }

  // Return quantity exceeds purchased quantity (purchased: 10.000, already returned: 3.000, requested: 8.000)
  const returnCapMatch = raw.match(
    /Return quantity exceeds purchased quantity \(purchased:\s*([0-9.-]+),\s*already returned:\s*([0-9.-]+)/i,
  );
  if (returnCapMatch) {
    const purchased = formatQty(returnCapMatch[1] ?? '0');
    const alreadyReturned = formatQty(returnCapMatch[2] ?? '0');
    return t('errors.returnExceedsPurchased', { purchased, alreadyReturned });
  }

  if (/This product is not part of the selected purchase/i.test(raw)) {
    return t('errors.returnVariantNotInPurchase');
  }

  if (/Purchase not found for this supplier in this shop/i.test(raw)) {
    return t('errors.purchaseNotFoundForSupplier');
  }

  if (/Purchase order belongs to a different supplier/i.test(raw)) {
    return t('errors.poWrongSupplier');
  }

  if (/Cannot receive a cancelled purchase order/i.test(raw)) {
    return t('errors.poCancelled');
  }

  if (/This purchase order has already been received/i.test(raw)) {
    return t('errors.poAlreadyReceived');
  }

  if (/Choose two different shops for stock transfer/i.test(raw)) {
    return t('errors.transferSameShop');
  }

  // Stage 4 POS & Customer errors
  const discLimitMatch = raw.match(/Discount exceeds your role limit \(max:\s*([0-9.]+)%/i);
  if (discLimitMatch) {
    return t('errors.discountLimitExceeded', { max: discLimitMatch[1] ?? '0' });
  }

  const creditLimitMatch = raw.match(/Credit limit exceeded \(limit:\s*([0-9.-]+)/i);
  if (creditLimitMatch) {
    return t('errors.creditLimitExceeded', { limit: formatBDT(creditLimitMatch[1] ?? '0') });
  }

  if (/Select a customer for partial or credit sales/i.test(raw)) {
    return t('errors.customerRequiredForDue');
  }

  if (/Gift voucher not found or inactive/i.test(raw)) {
    return t('errors.voucherInvalid');
  }

  if (/Gift voucher has expired/i.test(raw)) {
    return t('errors.voucherExpired');
  }

  if (/Voucher amount exceeds remaining balance/i.test(raw)) {
    return t('errors.voucherInsufficient');
  }

  if (/customers_unique_phone_idx/i.test(raw)) {
    return t('errors.duplicateCustomerPhone');
  }

  if (/gift_vouchers_unique_code_idx/i.test(raw)) {
    return t('errors.duplicateVoucherCode');
  }

  if (/Return quantity exceeds sold quantity/i.test(raw)) {
    return t('errors.saleReturnExceedsSold');
  }

  if (/Total payment.*cannot exceed grand total/i.test(raw)) {
    return t('errors.paymentExceedsGrandTotal');
  }

  if (/Not enough loyalty points/i.test(raw)) {
    return t('errors.insufficientLoyaltyPoints');
  }

  if (/Cashiers can only use wholesale pricing/i.test(raw)) {
    return t('errors.wholesaleCustomerOnly');
  }

  if (/Serial number .+ is not available in stock/i.test(raw)) {
    return t('errors.serialNotAvailable');
  }

  const custDueMatch = raw.match(/Payment exceeds customer due balance \(due:\s*([0-9.-]+)/i);
  if (custDueMatch) {
    return t('errors.customerPaymentExceedsDue', { due: formatBDT(custDueMatch[1] ?? '0') });
  }

  if (/This customer has no due balance in this shop/i.test(raw)) {
    return t('errors.customerNoDue');
  }

  if (/Cannot delete a customer with an unsettled due balance/i.test(raw)) {
    return t('errors.customerHasDueCannotDelete');
  }

  if (/Payment exceeds remaining installment amount/i.test(raw)) {
    return t('errors.installmentOverpayment');
  }

  if (
    /Daily cash for this date is already closed|daily cash closing is already closed/i.test(raw)
  ) {
    return t('errors.dayAlreadyClosed');
  }

  if (/Future business dates are not allowed/i.test(raw)) {
    return t('errors.futureDateNotAllowed');
  }

  if (/Only today's date .* is allowed for staff/i.test(raw)) {
    return t('errors.staffTodayDateOnly');
  }

  if (
    /offline_created_at|Offline-synced sales must include|Offline sync timestamp|Offline sale date cannot be older/i.test(
      raw,
    )
  ) {
    return t('errors.invalidOfflineTimestamp');
  }

  // Not enough money in Cash in Hand (৳200.00 available). Pay from another account?
  const notEnoughMoneyMatch = raw.match(/Not enough money in (.+?) \((৳[0-9,.-]+) available\)/i);
  if (notEnoughMoneyMatch) {
    return t('errors.notEnoughMoneyInAccount', {
      account: notEnoughMoneyMatch[1] ?? '',
      available: notEnoughMoneyMatch[2] ?? '৳0.00',
    });
  }

  if (/Opening balance has already been set/i.test(raw)) {
    return t('errors.openingBalanceAlreadySet');
  }

  const usedByProductsMatch = raw.match(/Used by (\d+) products?\./i);
  if (usedByProductsMatch) {
    return t('errors.itemUsedByProducts', { count: Number(usedByProductsMatch[1] ?? 0) });
  }

  const usedByExpensesMatch = raw.match(/Used by (\d+) expenses?\./i);
  if (usedByExpensesMatch) {
    return t('errors.itemUsedByExpenses', { count: Number(usedByExpensesMatch[1] ?? 0) });
  }

  if (/Used by built-in WhatsApp buttons/i.test(raw)) {
    return t('errors.templateBuiltInCannotDelete');
  }

  if (/whatsapp_templates_template_key_key/i.test(raw)) {
    return t('errors.duplicateTemplateKey');
  }

  if (/shops_invoice_prefix_key/i.test(raw)) {
    return t('errors.duplicateInvoicePrefix');
  }

  if (/shops_invoice_prefix_format/i.test(raw)) {
    return t('errors.invalidInvoicePrefix');
  }

  if (/Choose two different accounts to transfer between/i.test(raw)) {
    return t('errors.transferSameAccount');
  }

  if (/expense_categories_unique_name_idx/i.test(raw)) {
    return t('errors.duplicateExpenseCategory');
  }

  if (/categories_unique_name_idx/i.test(raw)) {
    return t('errors.duplicateCategory');
  }

  if (/brands_unique_name_idx/i.test(raw)) {
    return t('errors.duplicateBrand');
  }

  if (/units_unique_name_idx/i.test(raw)) {
    return t('errors.duplicateUnit');
  }

  if (/custom_field_defs_unique_key_idx/i.test(raw)) {
    return t('errors.duplicateCustomField');
  }

  if (/Prices cannot be negative/i.test(raw) || /non_negative/i.test(raw)) {
    return t('errors.negativeValueNotAllowed');
  }

  if (/Quantity change must be non-zero/i.test(raw)) {
    return t('errors.quantityMustBePositive');
  }

  if (/Owner with 2FA|shop manager|permission denied|row-level security/i.test(raw)) {
    return t('errors.permissionDenied');
  }

  if (/Username confirmation does not match/i.test(raw)) {
    return t('staff.deleteUsernameMismatch');
  }

  if (/username is already in use/i.test(raw)) {
    return t('staff.usernameTaken');
  }

  if (/Failed to fetch|NetworkError/i.test(raw)) {
    return t('errors.networkError');
  }

  return t('errors.unexpectedActionFailed');
}
