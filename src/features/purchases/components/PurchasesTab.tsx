import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, RotateCcw, Search } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { returnPurchaseToSupplier } from '@/features/purchases/api';
import {
  purchaseReturnSchema,
  type PurchaseReturnFormInput,
  type PurchaseReturnFormValues,
} from '@/features/purchases/schemas';
import type {
  PurchaseReturnWithDetails,
  PurchaseWithDetails,
  VariantPickerOption,
} from '@/features/purchases/types';
import type { SupplierRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatQty, getDhakaISODate } from '@/lib/format';

interface PurchasesTabProps {
  shopId: string;
  suppliers: SupplierRow[];
  variants: VariantPickerOption[];
  purchases: PurchaseWithDetails[];
  returns: PurchaseReturnWithDetails[];
  isLoading: boolean;
  onOpenRecordPurchase: () => void;
  onChanged: () => Promise<void>;
}

function ReturnToSupplierDialog({
  open,
  onOpenChange,
  shopId,
  suppliers,
  variants,
  purchases,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shopId: string;
  suppliers: SupplierRow[];
  variants: VariantPickerOption[];
  purchases: PurchaseWithDetails[];
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const variantById = React.useMemo(
    () => new Map(variants.map((v) => [v.variantId, v])),
    [variants],
  );

  const form = useForm<PurchaseReturnFormInput, unknown, PurchaseReturnFormValues>({
    resolver: zodResolver(purchaseReturnSchema),
    defaultValues: {
      supplier_id: suppliers[0]?.id ?? '',
      purchase_id: '',
      variant_id: variants[0]?.variantId ?? '',
      quantity: 1,
      return_date: getDhakaISODate(),
      reason: '',
    },
  });

  const selectedSupplierId = useWatch({ control: form.control, name: 'supplier_id' });
  const selectedPurchaseId = useWatch({ control: form.control, name: 'purchase_id' });
  const selectedVariantId = useWatch({ control: form.control, name: 'variant_id' });
  const watchedQty = Number(useWatch({ control: form.control, name: 'quantity' }) ?? 0);
  const selectedVariant = variantById.get(selectedVariantId ?? '');

  const matchingPurchases = React.useMemo(() => {
    if (!selectedSupplierId || !selectedVariantId) return [];
    return purchases.filter(
      (p) =>
        p.supplier_id === selectedSupplierId &&
        p.items.some((item) => item.variant_id === selectedVariantId),
    );
  }, [purchases, selectedSupplierId, selectedVariantId]);

  const effectiveUnitCost = React.useMemo(() => {
    if (selectedPurchaseId) {
      const matchedPurchase = matchingPurchases.find((p) => p.id === selectedPurchaseId);
      const matchedLine = matchedPurchase?.items.find((i) => i.variant_id === selectedVariantId);
      if (matchedLine) return Number(matchedLine.unit_cost);
    }
    return selectedVariant?.buyingPrice ?? 0;
  }, [matchingPurchases, selectedPurchaseId, selectedVariant, selectedVariantId]);

  const estimatedTotal =
    Number.isFinite(watchedQty) && watchedQty > 0
      ? Math.round(watchedQty * effectiveUnitCost * 100) / 100
      : 0;

  const onSubmit = async (values: PurchaseReturnFormValues) => {
    try {
      await returnPurchaseToSupplier(shopId, values);
      showToast({ title: t('purchases.returnSuccess'), variant: 'success' });
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t, { unitShort: selectedVariant?.unitShort }),
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('purchases.returnToSupplierTitle')}</DialogTitle>
          <DialogDescription>{t('purchases.returnToSupplierSubtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="ret-sup">{t('purchases.supplier')} *</Label>
            <select
              id="ret-sup"
              className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
              value={selectedSupplierId ?? ''}
              onChange={(e) => {
                form.setValue('supplier_id', e.target.value, { shouldDirty: true });
                form.setValue('purchase_id', '');
              }}
            >
              <option value="">{t('purchases.selectSupplier')}</option>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ret-var">{t('purchases.product')} *</Label>
            <select
              id="ret-var"
              className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
              value={selectedVariantId ?? ''}
              onChange={(e) => {
                form.setValue('variant_id', e.target.value, { shouldDirty: true });
                form.setValue('purchase_id', '');
              }}
            >
              <option value="">{t('purchases.selectProduct')}</option>
              {variants.map((v) => (
                <option key={v.variantId} value={v.variantId}>
                  {v.label} ({formatQty(v.stockQty)} {v.unitShort})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ret-pur">{t('purchases.linkedPurchaseOptional')}</Label>
            <select
              id="ret-pur"
              className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
              {...form.register('purchase_id')}
            >
              <option value="">{t('purchases.noLinkedPurchaseOption')}</option>
              {matchingPurchases.map((p) => {
                const line = p.items.find((i) => i.variant_id === selectedVariantId);
                return (
                  <option key={p.id} value={p.id}>
                    {p.purchase_number} ({p.purchase_date}) · {formatQty(line?.quantity ?? 0)} ×{' '}
                    {formatBDT(line?.unit_cost ?? 0)}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="ret-qty">{t('purchases.quantity')} *</Label>
              <Input
                id="ret-qty"
                type="number"
                min={0.001}
                step="0.001"
                {...form.register('quantity')}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ret-date">{t('purchases.date')} *</Label>
              <Input id="ret-date" type="date" {...form.register('return_date')} />
            </div>
          </div>

          <div className="bg-muted/40 border-border flex items-center justify-between rounded-xl border p-3 text-sm">
            <div>
              <p className="text-muted-foreground text-xs">{t('purchases.returnUnitCostAuto')}</p>
              <p className="font-semibold tabular-nums">{formatBDT(effectiveUnitCost)}</p>
            </div>
            <div className="text-right">
              <p className="text-muted-foreground text-xs">{t('purchases.returnCreditTotal')}</p>
              <p className="font-bold tabular-nums">{formatBDT(estimatedTotal)}</p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="ret-reason">{t('purchases.returnReason')} *</Label>
            <Input
              id="ret-reason"
              placeholder={t('purchases.returnReasonPlaceholder')}
              {...form.register('reason')}
            />
            {form.formState.errors.reason ? (
              <p className="text-destructive text-sm">{form.formState.errors.reason.message}</p>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('purchases.confirmReturn')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PurchasesTab({
  shopId,
  suppliers,
  variants,
  purchases,
  returns,
  isLoading,
  onOpenRecordPurchase,
  onChanged,
}: PurchasesTabProps) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [search, setSearch] = React.useState('');
  const [supplierFilter, setSupplierFilter] = React.useState('');
  const [returnOpen, setReturnOpen] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return purchases.filter((p) => {
      if (supplierFilter && p.supplier_id !== supplierFilter) return false;
      if (!q) return true;
      return (
        p.purchase_number.toLowerCase().includes(q) ||
        p.supplierName.toLowerCase().includes(q) ||
        p.items.some((i) => i.variantLabel.toLowerCase().includes(q))
      );
    });
  }, [purchases, search, supplierFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('purchases.searchPlaceholder')}
            className="pl-10"
          />
        </div>
        <select
          value={supplierFilter}
          onChange={(e) => setSupplierFilter(e.target.value)}
          aria-label={t('purchases.supplier')}
          className="border-input bg-card min-h-11 rounded-lg border px-3 text-sm"
        >
          <option value="">{t('purchases.allSuppliers')}</option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={suppliers.length === 0 || variants.length === 0}
            onClick={() => setReturnOpen(true)}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            <span>{t('purchases.returnToSupplier')}</span>
          </Button>
          <Button
            type="button"
            disabled={suppliers.length === 0 || variants.length === 0}
            onClick={onOpenRecordPurchase}
          >
            <Plus className="size-4" aria-hidden="true" />
            <span>{t('purchases.recordPurchase')}</span>
          </Button>
        </div>
      </div>

      {suppliers.length === 0 ? (
        <Card>
          <CardContent className="py-6 text-center text-sm text-amber-800 dark:text-amber-300">
            {t('purchases.addSupplierFirstHint')}
          </CardContent>
        </Card>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold">{t('purchases.emptyTitle')}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t('purchases.emptySubtitle')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => (
            <Card key={p.id}>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold">{p.purchase_number}</span>
                      <span className="font-semibold">{p.supplierName}</span>
                      <Badge variant={Number(p.due_amount) > 0 ? 'warning' : 'success'}>
                        {Number(p.due_amount) > 0
                          ? `${t('suppliers.dueShort')}: ${formatBDT(p.due_amount)}`
                          : t('purchases.paidFull')}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground mt-0.5 text-xs">
                      {formatDhakaDate(`${p.purchase_date}T00:00:00+06:00`, locale)} ·{' '}
                      {t(`purchases.method_${p.payment_method}`)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold tabular-nums">{formatBDT(p.total_amount)}</p>
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {t('purchases.paidLabel')}: {formatBDT(p.paid_amount)}
                    </p>
                  </div>
                </div>

                {p.items.length > 0 ? (
                  <div className="text-muted-foreground border-border border-t pt-2 text-xs">
                    {p.items
                      .map(
                        (item) =>
                          `${item.variantLabel} (${formatQty(item.quantity)} ${item.unitShort} × ${formatBDT(item.unit_cost)})`,
                      )
                      .join(' · ')}
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Recent Purchase Returns */}
      {returns.length > 0 ? (
        <div className="space-y-3 pt-2">
          <h2 className="text-base font-semibold">{t('purchases.recentReturns')}</h2>
          <div className="space-y-2">
            {returns.map((ret) => (
              <Card key={ret.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                  <div>
                    <p className="font-medium">
                      <span className="font-mono text-xs">{ret.return_number}</span> ·{' '}
                      {ret.variantLabel} ({formatQty(ret.quantity)} {ret.unitShort})
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {ret.supplierName} ·{' '}
                      {formatDhakaDate(`${ret.return_date}T00:00:00+06:00`, locale)} · {ret.reason}
                    </p>
                  </div>
                  <Badge variant="warning">-{formatBDT(ret.total_amount)}</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      <ReturnToSupplierDialog
        key={`ret-${returnOpen ? 'open' : 'closed'}`}
        open={returnOpen}
        onOpenChange={setReturnOpen}
        shopId={shopId}
        suppliers={suppliers}
        variants={variants}
        purchases={purchases}
        onSaved={onChanged}
      />
    </div>
  );
}
