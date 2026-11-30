import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useKeyboardBarcodeScanner } from '@/features/products/barcode';
import { CameraScannerDialog } from '@/features/products/components/CameraScannerDialog';
import { receivePurchase } from '@/features/purchases/api';
import {
  computeLineTotal,
  PAYMENT_METHODS,
  purchaseFormSchema,
  type PurchaseFormInput,
  type PurchaseFormValues,
} from '@/features/purchases/schemas';
import type { PurchaseOrderWithDetails, VariantPickerOption } from '@/features/purchases/types';
import type { SupplierRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, getDhakaISODate } from '@/lib/format';

interface RecordPurchaseDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shopId: string;
  suppliers: SupplierRow[];
  variants: VariantPickerOption[];
  fromOrder?: PurchaseOrderWithDetails | null;
  isOwner?: boolean;
  onSaved: () => Promise<void>;
}

export function RecordPurchaseDialog({
  open,
  onOpenChange,
  shopId,
  suppliers,
  variants,
  fromOrder,
  isOwner = false,
  onSaved,
}: RecordPurchaseDialogProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [allowOverride, setAllowOverride] = React.useState(false);

  const variantById = React.useMemo(
    () => new Map(variants.map((v) => [v.variantId, v])),
    [variants],
  );

  const defaultItems = React.useMemo(() => {
    if (fromOrder && fromOrder.items.length > 0) {
      return fromOrder.items.map((item) => ({
        variant_id: item.variant_id,
        quantity: Number(item.quantity),
        unit_cost: Number(item.unit_cost),
        expiry_date: '',
        batch_code: '',
        serials_text: '',
      }));
    }
    const first = variants[0];
    return [
      {
        variant_id: first?.variantId ?? '',
        quantity: 1,
        unit_cost: first?.buyingPrice ?? 0,
        expiry_date: '',
        batch_code: '',
        serials_text: '',
      },
    ];
  }, [fromOrder, variants]);

  const form = useForm<PurchaseFormInput, unknown, PurchaseFormValues>({
    resolver: zodResolver(purchaseFormSchema),
    defaultValues: {
      supplier_id: fromOrder?.supplier_id ?? suppliers[0]?.id ?? '',
      purchase_order_id: fromOrder?.id ?? null,
      purchase_date: getDhakaISODate(),
      paid_amount: 0,
      payment_method: 'cash',
      payment_reference: '',
      note: fromOrder ? `Received from ${fromOrder.po_number}` : '',
      items: defaultItems,
    },
  });

  const itemArray = useFieldArray({ control: form.control, name: 'items' });
  const watchedItemsRaw = useWatch({ control: form.control, name: 'items' });
  const watchedItems = React.useMemo(() => watchedItemsRaw ?? [], [watchedItemsRaw]);
  const watchedSupplierId = useWatch({ control: form.control, name: 'supplier_id' });
  const watchedPaid = Number(useWatch({ control: form.control, name: 'paid_amount' }) ?? 0);

  const selectedSupplier = React.useMemo(
    () => suppliers.find((s) => s.id === watchedSupplierId) ?? null,
    [suppliers, watchedSupplierId],
  );
  const existingSupplierBalance = selectedSupplier ? Number(selectedSupplier.balance) : 0;
  const availableCredit = existingSupplierBalance < 0 ? Math.abs(existingSupplierBalance) : 0;

  const totalPreview = React.useMemo(
    () =>
      watchedItems.reduce(
        (sum, item) =>
          sum + computeLineTotal(Number(item?.quantity ?? 0), Number(item?.unit_cost ?? 0)),
        0,
      ),
    [watchedItems],
  );

  const invoiceDuePreview = Math.max(
    0,
    Math.round((totalPreview - (Number.isFinite(watchedPaid) ? watchedPaid : 0)) * 100) / 100,
  );
  const netBalanceAfterPurchase =
    Math.round((existingSupplierBalance + invoiceDuePreview) * 100) / 100;
  const recommendedCashPay = Math.max(0, Math.round((totalPreview - availableCredit) * 100) / 100);

  const handleBarcodeScan = React.useCallback(
    (code: string) => {
      const normalized = code.trim().toLowerCase();
      const found = variants.find(
        (v) => v.barcode?.toLowerCase() === normalized || v.sku?.toLowerCase() === normalized,
      );
      if (!found) {
        showToast({
          title: t('purchases.scanNotFound', { code: code.trim() }),
          variant: 'info',
        });
        return;
      }

      const current = form.getValues('items') ?? [];
      const existingIdx = current.findIndex((row) => row.variant_id === found.variantId);
      if (existingIdx >= 0) {
        const nextQty = Number(current[existingIdx]?.quantity ?? 0) + 1;
        form.setValue(`items.${existingIdx}.quantity`, nextQty, { shouldDirty: true });
      } else {
        itemArray.append({
          variant_id: found.variantId,
          quantity: 1,
          unit_cost: found.buyingPrice,
          expiry_date: '',
          batch_code: '',
          serials_text: '',
        });
      }
      showToast({ title: t('purchases.itemScanned', { name: found.label }), variant: 'success' });
    },
    [variants, form, itemArray, showToast, t],
  );

  useKeyboardBarcodeScanner(handleBarcodeScan, open && !scannerOpen);

  const onSubmit = async (values: PurchaseFormValues) => {
    try {
      await receivePurchase(shopId, values, isOwner && allowOverride);
      showToast({ title: t('purchases.receiveSuccess'), variant: 'success' });
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {fromOrder
                ? t('purchases.convertPoTitle', { poNumber: fromOrder.po_number })
                : t('purchases.recordPurchaseTitle')}
            </DialogTitle>
            <DialogDescription>{t('purchases.recordPurchaseSubtitle')}</DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pur-supplier">{t('purchases.supplier')} *</Label>
                <select
                  id="pur-supplier"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  {...form.register('supplier_id')}
                >
                  <option value="">{t('purchases.selectSupplier')}</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.supplier_id ? (
                  <p className="text-destructive text-sm">
                    {form.formState.errors.supplier_id.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pur-date">{t('purchases.date')} *</Label>
                <Input id="pur-date" type="date" {...form.register('purchase_date')} />
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-base font-semibold">{t('purchases.items')}</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setScannerOpen(true)}
                  >
                    <Camera className="size-4" aria-hidden="true" />
                    <span>{t('products.scanBarcode')}</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={variants.length === 0}
                    onClick={() => {
                      const first = variants[0];
                      itemArray.append({
                        variant_id: first?.variantId ?? '',
                        quantity: 1,
                        unit_cost: first?.buyingPrice ?? 0,
                        expiry_date: '',
                        batch_code: '',
                        serials_text: '',
                      });
                    }}
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    <span>{t('purchases.addItem')}</span>
                  </Button>
                </div>
              </div>

              <div className="space-y-3">
                {itemArray.fields.map((field, idx) => {
                  const selectedVar = variantById.get(watchedItems[idx]?.variant_id ?? '');
                  const lineTotal = computeLineTotal(
                    Number(watchedItems[idx]?.quantity ?? 0),
                    Number(watchedItems[idx]?.unit_cost ?? 0),
                  );
                  return (
                    <div key={field.id} className="border-border space-y-3 rounded-xl border p-3.5">
                      <div className="flex items-start gap-2">
                        <div className="flex-1 space-y-1">
                          <Label>{t('purchases.product')}</Label>
                          <select
                            className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                            value={watchedItems[idx]?.variant_id ?? ''}
                            onChange={(e) => {
                              const nextId = e.target.value;
                              form.setValue(`items.${idx}.variant_id`, nextId, {
                                shouldDirty: true,
                              });
                              const match = variantById.get(nextId);
                              if (match) {
                                form.setValue(`items.${idx}.unit_cost`, match.buyingPrice, {
                                  shouldDirty: true,
                                });
                              }
                            }}
                          >
                            <option value="">{t('purchases.selectProduct')}</option>
                            {variants.map((v) => (
                              <option key={v.variantId} value={v.variantId}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        {itemArray.fields.length > 1 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="mt-6"
                            onClick={() => itemArray.remove(idx)}
                            aria-label={t('common.delete')}
                          >
                            <Trash2 className="text-destructive size-4" aria-hidden="true" />
                          </Button>
                        ) : null}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label>{t('purchases.quantity')}</Label>
                          <Input
                            type="number"
                            min={0.001}
                            step="0.001"
                            {...form.register(`items.${idx}.quantity`)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{t('products.buyingPrice')}</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            {...form.register(`items.${idx}.unit_cost`)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{t('purchases.lineTotal')}</Label>
                          <div className="bg-muted/40 flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold tabular-nums">
                            {formatBDT(lineTotal)}
                          </div>
                        </div>
                      </div>

                      {selectedVar?.trackExpiry ? (
                        <div className="grid gap-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label>{t('products.expiryDate')}</Label>
                            <Input type="date" {...form.register(`items.${idx}.expiry_date`)} />
                          </div>
                          <div className="space-y-1">
                            <Label>{t('purchases.batchCode')}</Label>
                            <Input
                              placeholder="BATCH-01"
                              {...form.register(`items.${idx}.batch_code`)}
                            />
                          </div>
                        </div>
                      ) : null}

                      {selectedVar?.trackSerials ? (
                        <div className="space-y-1">
                          <Label>{t('purchases.serialNumbersLabel')}</Label>
                          <Input
                            placeholder={t('purchases.serialNumbersPlaceholder')}
                            {...form.register(`items.${idx}.serials_text`)}
                          />
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Totals & Payment */}
            <div className="bg-muted/30 border-border space-y-4 rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{t('purchases.purchaseTotal')}:</span>
                <span className="text-lg font-bold tabular-nums">{formatBDT(totalPreview)}</span>
              </div>

              {availableCredit > 0 ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                  {t('purchases.supplierCreditAvailable', { amount: formatBDT(availableCredit) })}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="pur-paid">{t('purchases.paidNow')}</Label>
                    <button
                      type="button"
                      className="text-primary cursor-pointer text-xs font-medium hover:underline"
                      onClick={() => form.setValue('paid_amount', recommendedCashPay)}
                    >
                      {t('purchases.payFull')}
                    </button>
                  </div>
                  <Input
                    id="pur-paid"
                    type="number"
                    min={0}
                    step="0.01"
                    {...form.register('paid_amount')}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pur-method">{t('purchases.paymentMethod')}</Label>
                  <select
                    id="pur-method"
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                    {...form.register('payment_method')}
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {t(`purchases.method_${m}`)}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pur-ref">{t('purchases.paymentReference')}</Label>
                  <Input id="pur-ref" {...form.register('payment_reference')} />
                </div>
              </div>

              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">{t('purchases.remainingDue')}:</span>
                <span className="font-semibold text-amber-700 tabular-nums dark:text-amber-400">
                  {formatBDT(invoiceDuePreview)}
                </span>
              </div>
              {availableCredit > 0 ? (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">
                    {t('purchases.balanceAfterCredit')}:
                  </span>
                  <span className="font-semibold tabular-nums">
                    {netBalanceAfterPurchase < 0
                      ? t('suppliers.supplierOwesYou', {
                          amount: formatBDT(Math.abs(netBalanceAfterPurchase)),
                        })
                      : formatBDT(netBalanceAfterPurchase)}
                  </span>
                </div>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pur-note">{t('purchases.note')}</Label>
              <Input id="pur-note" {...form.register('note')} />
            </div>

            {isOwner && Number(watchedPaid) > 0 ? (
              <label className="text-muted-foreground flex cursor-pointer items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={allowOverride}
                  onChange={(e) => setAllowOverride(e.target.checked)}
                  className="size-4"
                />
                <span>{t('money.ownerNegativeOverride')}</span>
              </label>
            ) : null}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? t('common.saving') : t('purchases.savePurchase')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <CameraScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleBarcodeScan}
      />
    </>
  );
}
