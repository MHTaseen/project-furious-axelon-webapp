import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowDownUp, History, Package, Trash2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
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
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import {
  adjustVariantStock,
  fetchProductDetailData,
  softDeleteProductRpc,
} from '@/features/products/api';
import {
  stockAdjustmentSchema,
  type StockAdjustmentInput,
  type StockAdjustmentValues,
} from '@/features/products/schemas';
import type { ProductWithDetails } from '@/features/products/types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatDhakaDateTime, formatQty } from '@/lib/format';

interface ProductDetailDialogProps {
  product: ProductWithDetails | null;
  onClose: () => void;
  canManage: boolean;
  canSeeCosts: boolean;
  isOwner: boolean;
  onEdit: (product: ProductWithDetails) => void;
  onChanged: () => Promise<void>;
}

export function ProductDetailDialog({
  product,
  onClose,
  canManage,
  canSeeCosts,
  isOwner,
  onEdit,
  onChanged,
}: ProductDetailDialogProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [confirmDelete, setConfirmDelete] = React.useState(false);
  const [deleting, setDeleting] = React.useState(false);
  const [showAdjustForm, setShowAdjustForm] = React.useState(false);
  const [adjustInlineError, setAdjustInlineError] = React.useState<string | null>(null);

  const variantIds = React.useMemo(
    () => (product ? product.variants.map((v) => v.id) : []),
    [product],
  );

  const detailQuery = useQuery({
    queryKey: ['product-detail', product?.id],
    enabled: product !== null && variantIds.length > 0,
    queryFn: () => fetchProductDetailData(variantIds),
  });

  const adjustForm = useForm<StockAdjustmentInput, unknown, StockAdjustmentValues>({
    resolver: zodResolver(stockAdjustmentSchema),
    defaultValues: {
      variant_id: product?.variants[0]?.id ?? '',
      direction: 'in',
      quantity: 1,
      movement_type: 'adjustment',
      note: '',
      expiry_date: '',
      batch_code: '',
      serials_text: '',
    },
  });

  React.useEffect(() => {
    if (product?.variants[0]) {
      const currentVariantId = adjustForm.getValues('variant_id');
      const stillExists = product.variants.some((v) => v.id === currentVariantId);
      if (!stillExists) {
        adjustForm.setValue('variant_id', product.variants[0].id);
      }
    }
  }, [product, adjustForm]);

  if (!product) return null;

  const handleAdjust = async (values: StockAdjustmentValues) => {
    setAdjustInlineError(null);
    if (!Number.isFinite(values.quantity) || values.quantity <= 0) {
      setAdjustInlineError(t('errors.quantityMustBePositive'));
      return;
    }

    try {
      await adjustVariantStock(product.shop_id, values);
      showToast({ title: t('products.stockUpdated'), variant: 'success' });
      adjustForm.reset({
        variant_id: values.variant_id,
        direction: values.direction,
        quantity: 1,
        movement_type: 'adjustment',
        note: '',
        expiry_date: '',
        batch_code: '',
        serials_text: '',
      });
      setShowAdjustForm(false);
      await Promise.all([detailQuery.refetch(), onChanged()]);
    } catch (err) {
      const friendly = mapDatabaseError(err, t, {
        unitShort: product.unit?.short_name,
      });
      setAdjustInlineError(friendly);
      showToast({
        title: t('common.errorTitle'),
        description: friendly,
        variant: 'error',
      });
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await softDeleteProductRpc(product.id);
      showToast({ title: t('products.deletedSuccess'), variant: 'success' });
      await onChanged();
      onClose();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setDeleting(false);
    }
  };

  const variantNameMap = new Map(product.variants.map((v) => [v.id, v.variant_name]));

  return (
    <Dialog open={product !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle>{product.name}</DialogTitle>
            {product.product_type === 'combo' ? (
              <Badge variant="secondary">{t('products.typeCombo')}</Badge>
            ) : null}
          </div>
          <DialogDescription>
            {[
              product.category?.name,
              product.brand?.name,
              product.part_number ? `#${product.part_number}` : null,
            ]
              .filter(Boolean)
              .join(' · ') || t('products.detailSubtitle')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          {product.photo_urls.length > 0 ? (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.photo_urls.map((url) => (
                <img
                  key={url}
                  src={url}
                  alt={product.name}
                  className="size-24 shrink-0 rounded-xl border object-cover"
                />
              ))}
            </div>
          ) : null}

          {product.compatible_models.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {product.compatible_models.map((bike) => (
                <Badge key={bike} variant="outline">
                  {bike}
                </Badge>
              ))}
            </div>
          ) : null}

          {/* Variants & Prices */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <Package className="size-4" aria-hidden="true" />
                <span>{t('products.variantsAndPrices')}</span>
              </h3>
              {canManage ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setAdjustInlineError(null);
                    setShowAdjustForm((v) => !v);
                  }}
                >
                  <ArrowDownUp className="size-4" aria-hidden="true" />
                  <span>{t('products.adjustStock')}</span>
                </Button>
              ) : null}
            </div>

            <div className="space-y-2">
              {product.variants.map((v) => (
                <div
                  key={v.id}
                  className="border-border flex flex-col gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">{v.variant_name}</p>
                    <p className="text-muted-foreground font-mono text-xs">
                      {[v.sku ? `SKU: ${v.sku}` : null, v.barcode ? `BC: ${v.barcode}` : null]
                        .filter(Boolean)
                        .join(' · ') || t('products.noBarcode')}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums">
                    {canSeeCosts && v.buying_price !== null ? (
                      <span className="text-muted-foreground">
                        {t('products.buyShort')}: {formatBDT(v.buying_price)}
                      </span>
                    ) : null}
                    <span className="font-semibold">
                      {t('products.retailShort')}: {formatBDT(v.retail_price)}
                    </span>
                    <span className="text-muted-foreground">
                      {t('products.wholesaleShort')}: {formatBDT(v.wholesale_price)}
                    </span>
                    <Badge variant={v.stock_qty <= 0 ? 'warning' : 'success'}>
                      {formatQty(v.stock_qty)} {product.unit?.short_name ?? ''}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Stock Adjustment Form (Owner/Manager only) */}
          {canManage && showAdjustForm ? (
            <form
              onSubmit={adjustForm.handleSubmit(handleAdjust)}
              className="bg-muted/40 border-border space-y-3 rounded-xl border p-4"
              noValidate
            >
              <p className="text-sm font-semibold">{t('products.adjustStockTitle')}</p>

              {adjustInlineError ? (
                <div
                  role="alert"
                  className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
                >
                  {adjustInlineError}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="adj-variant">{t('products.variantShort')}</Label>
                  <select
                    id="adj-variant"
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    {...adjustForm.register('variant_id')}
                  >
                    {product.variants.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.variant_name} ({formatQty(v.stock_qty)})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="adj-dir">{t('products.directionLabel')}</Label>
                  <select
                    id="adj-dir"
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    {...adjustForm.register('direction')}
                  >
                    <option value="in">{t('products.stockIn')}</option>
                    <option value="out">{t('products.stockOut')}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="adj-qty">{t('products.quantityLabel')} *</Label>
                  <Input
                    id="adj-qty"
                    type="number"
                    min={product.unit?.allow_decimal ? 0.001 : 1}
                    step={product.unit?.allow_decimal ? '0.001' : '1'}
                    inputMode="decimal"
                    placeholder="1"
                    onKeyDown={(e) => {
                      if (['-', '+', 'e', 'E'].includes(e.key)) {
                        e.preventDefault();
                      }
                    }}
                    {...adjustForm.register('quantity')}
                  />
                  {adjustForm.formState.errors.quantity ? (
                    <p className="text-destructive text-xs">{t('errors.quantityMustBePositive')}</p>
                  ) : null}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="adj-type">{t('products.movementTypeLabel')}</Label>
                  <select
                    id="adj-type"
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    {...adjustForm.register('movement_type')}
                  >
                    <option value="adjustment">{t('products.moveAdjustment')}</option>
                    <option value="opening">{t('products.moveOpening')}</option>
                    <option value="damage">{t('products.moveDamage')}</option>
                    <option value="stock_count">{t('products.moveStockCount')}</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="adj-note">{t('products.reasonLabel')} *</Label>
                  <Input
                    id="adj-note"
                    placeholder={t('products.adjustmentNotePlaceholder')}
                    {...adjustForm.register('note')}
                  />
                  {adjustForm.formState.errors.note ? (
                    <p className="text-destructive text-xs">{t('errors.noteRequired')}</p>
                  ) : null}
                </div>
              </div>

              {product.track_expiry ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>{t('products.expiryDate')}</Label>
                    <Input type="date" {...adjustForm.register('expiry_date')} />
                  </div>
                  <div className="space-y-1">
                    <Label>{t('products.batchCode')}</Label>
                    <Input {...adjustForm.register('batch_code')} />
                  </div>
                </div>
              ) : null}

              {product.track_serials ? (
                <div className="space-y-1">
                  <Label>{t('products.serialsInputLabel')}</Label>
                  <Input placeholder="SN-001, SN-002" {...adjustForm.register('serials_text')} />
                </div>
              ) : null}

              <Button type="submit" size="sm" disabled={adjustForm.formState.isSubmitting}>
                {adjustForm.formState.isSubmitting
                  ? t('common.saving')
                  : t('products.applyStockChange')}
              </Button>
            </form>
          ) : null}

          {/* Ledger, Price History, Batches, Serials */}
          {detailQuery.isLoading ? (
            <Skeleton className="h-24 w-full rounded-xl" />
          ) : detailQuery.data ? (
            <div className="space-y-4">
              {detailQuery.data.batches.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-sm font-semibold">{t('products.expiryBatches')}</h4>
                  <div className="flex flex-wrap gap-2">
                    {detailQuery.data.batches.map((b) => (
                      <Badge key={b.id} variant="outline">
                        {formatDhakaDate(b.expiry_date, locale)} · {formatQty(b.qty_remaining)}
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              {detailQuery.data.serials.length > 0 ? (
                <div className="space-y-1.5">
                  <h4 className="text-sm font-semibold">{t('products.serialNumbers')}</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {detailQuery.data.serials.slice(0, 12).map((s) => (
                      <Badge key={s.id} variant="secondary" className="font-mono">
                        {s.serial_number} ({s.status})
                      </Badge>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <h4 className="flex items-center gap-1.5 text-sm font-semibold">
                  <History className="size-4" aria-hidden="true" />
                  <span>{t('products.priceHistory')}</span>
                </h4>
                {detailQuery.data.priceHistory.length === 0 ? (
                  <p className="text-muted-foreground text-xs">{t('products.noHistoryYet')}</p>
                ) : (
                  <ul className="divide-border max-h-36 divide-y overflow-y-auto rounded-lg border px-3 text-xs">
                    {detailQuery.data.priceHistory.slice(0, 10).map((ph) => (
                      <li key={ph.id} className="flex items-center justify-between py-2">
                        <span>
                          {variantNameMap.get(ph.variant_id) ?? ''} ·{' '}
                          <strong>{ph.price_type}</strong>:{' '}
                          {ph.old_price !== null ? `${formatBDT(ph.old_price)} → ` : ''}
                          {formatBDT(ph.new_price)}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDhakaDateTime(ph.created_at, locale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="space-y-1.5">
                <h4 className="text-sm font-semibold">{t('products.stockLedger')}</h4>
                {detailQuery.data.stockMovements.length === 0 ? (
                  <p className="text-muted-foreground text-xs">{t('products.noMovementsYet')}</p>
                ) : (
                  <ul className="divide-border max-h-36 divide-y overflow-y-auto rounded-lg border px-3 text-xs">
                    {detailQuery.data.stockMovements.slice(0, 10).map((m) => (
                      <li key={m.id} className="flex items-center justify-between py-2">
                        <span>
                          <strong>{m.movement_type}</strong> (
                          {m.qty_change > 0
                            ? `+${formatQty(m.qty_change)}`
                            : formatQty(m.qty_change)}{' '}
                          → {formatQty(m.qty_after)}){m.note ? ` · ${m.note}` : ''}
                        </span>
                        <span className="text-muted-foreground">
                          {formatDhakaDateTime(m.created_at, locale)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}

          {confirmDelete ? (
            <div className="bg-destructive/10 border-destructive/40 flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-destructive text-sm font-medium">
                {t('products.confirmDeleteBody')}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setConfirmDelete(false)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={deleting}
                  onClick={() => void handleDelete()}
                >
                  {deleting ? t('common.saving') : t('products.deleteConfirmButton')}
                </Button>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          {isOwner && !confirmDelete ? (
            <Button
              type="button"
              variant="destructive"
              className="sm:mr-auto"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>{t('products.deleteButton')}</span>
            </Button>
          ) : null}
          {canManage ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                onClose();
                onEdit(product);
              }}
            >
              {t('common.edit')}
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            {t('common.close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
