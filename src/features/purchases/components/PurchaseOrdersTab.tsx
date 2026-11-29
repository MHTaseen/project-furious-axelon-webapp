import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, FileText, MessageCircle, Plus, Trash2, XCircle } from 'lucide-react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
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
import { createPurchaseOrder, updatePurchaseOrderStatus } from '@/features/purchases/api';
import { downloadPurchaseOrderPdf } from '@/features/purchases/pdf';
import {
  buildPurchaseOrderWhatsAppUrl,
  computeLineTotal,
  purchaseOrderFormSchema,
  type PurchaseOrderFormInput,
  type PurchaseOrderFormValues,
} from '@/features/purchases/schemas';
import type { PurchaseOrderWithDetails, VariantPickerOption } from '@/features/purchases/types';
import type { ShopRow, SupplierRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatQty, getDhakaISODate } from '@/lib/format';

interface PurchaseOrdersTabProps {
  shop: ShopRow;
  suppliers: SupplierRow[];
  variants: VariantPickerOption[];
  orders: PurchaseOrderWithDetails[];
  isLoading: boolean;
  onConvertOrder: (order: PurchaseOrderWithDetails) => void;
  onChanged: () => Promise<void>;
}

function CreatePurchaseOrderDialog({
  open,
  onOpenChange,
  shopId,
  suppliers,
  variants,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shopId: string;
  suppliers: SupplierRow[];
  variants: VariantPickerOption[];
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const variantById = React.useMemo(
    () => new Map(variants.map((v) => [v.variantId, v])),
    [variants],
  );

  const form = useForm<PurchaseOrderFormInput, unknown, PurchaseOrderFormValues>({
    resolver: zodResolver(purchaseOrderFormSchema),
    defaultValues: {
      supplier_id: suppliers[0]?.id ?? '',
      order_date: getDhakaISODate(),
      expected_date: '',
      note: '',
      items: [
        {
          variant_id: variants[0]?.variantId ?? '',
          quantity: 1,
          unit_cost: variants[0]?.buyingPrice ?? 0,
        },
      ],
    },
  });

  const itemArray = useFieldArray({ control: form.control, name: 'items' });
  const watchedItemsRaw = useWatch({ control: form.control, name: 'items' });
  const watchedItems = React.useMemo(() => watchedItemsRaw ?? [], [watchedItemsRaw]);

  const totalPreview = React.useMemo(
    () =>
      watchedItems.reduce(
        (sum, item) =>
          sum + computeLineTotal(Number(item?.quantity ?? 0), Number(item?.unit_cost ?? 0)),
        0,
      ),
    [watchedItems],
  );

  const onSubmit = async (values: PurchaseOrderFormValues) => {
    try {
      await createPurchaseOrder(shopId, values);
      showToast({ title: t('purchases.poCreated'), variant: 'success' });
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('purchases.createPoTitle')}</DialogTitle>
          <DialogDescription>{t('purchases.createPoSubtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-1">
              <Label htmlFor="po-sup">{t('purchases.supplier')} *</Label>
              <select
                id="po-sup"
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
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="po-date">{t('purchases.date')} *</Label>
              <Input id="po-date" type="date" {...form.register('order_date')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="po-exp">{t('purchases.expectedDate')}</Label>
              <Input id="po-exp" type="date" {...form.register('expected_date')} />
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-base font-semibold">{t('purchases.items')}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={variants.length === 0}
                onClick={() =>
                  itemArray.append({
                    variant_id: variants[0]?.variantId ?? '',
                    quantity: 1,
                    unit_cost: variants[0]?.buyingPrice ?? 0,
                  })
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('purchases.addItem')}</span>
              </Button>
            </div>

            {itemArray.fields.map((field, idx) => (
              <div
                key={field.id}
                className="border-border grid gap-2 rounded-xl border p-3 sm:grid-cols-12"
              >
                <div className="sm:col-span-6">
                  <Label className="text-xs">{t('purchases.product')}</Label>
                  <select
                    className="border-input bg-background mt-1 flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    value={watchedItems[idx]?.variant_id ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value;
                      form.setValue(`items.${idx}.variant_id`, nextId, { shouldDirty: true });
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
                <div className="sm:col-span-2">
                  <Label className="text-xs">{t('purchases.quantity')}</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    min={0.001}
                    step="0.001"
                    {...form.register(`items.${idx}.quantity`)}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Label className="text-xs">{t('products.buyingPrice')}</Label>
                  <Input
                    className="mt-1"
                    type="number"
                    min={0}
                    step="0.01"
                    {...form.register(`items.${idx}.unit_cost`)}
                  />
                </div>
                <div className="flex items-end justify-end sm:col-span-1">
                  {itemArray.fields.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => itemArray.remove(idx)}
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="text-destructive size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between rounded-xl border p-3.5">
            <span className="text-sm font-medium">{t('purchases.estimatedTotal')}</span>
            <span className="text-lg font-bold tabular-nums">{formatBDT(totalPreview)}</span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="po-note">{t('purchases.note')}</Label>
            <Input id="po-note" {...form.register('note')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('purchases.createPo')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function PurchaseOrdersTab({
  shop,
  suppliers,
  variants,
  orders,
  isLoading,
  onConvertOrder,
  onChanged,
}: PurchaseOrdersTabProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [createOpen, setCreateOpen] = React.useState(false);

  const handleMarkStatus = async (poId: string, status: 'sent' | 'cancelled') => {
    try {
      await updatePurchaseOrderStatus(poId, status);
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button
          type="button"
          disabled={suppliers.length === 0 || variants.length === 0}
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{t('purchases.createPo')}</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : orders.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold">{t('purchases.noOrdersTitle')}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t('purchases.noOrdersSubtitle')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {orders.map((po) => {
            const canConvert = po.status === 'draft' || po.status === 'sent';
            return (
              <Card key={po.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold">{po.po_number}</span>
                        <span className="font-semibold">{po.supplierName}</span>
                        <Badge
                          variant={
                            po.status === 'received'
                              ? 'success'
                              : po.status === 'cancelled'
                                ? 'destructive'
                                : po.status === 'sent'
                                  ? 'default'
                                  : 'secondary'
                          }
                        >
                          {t(`purchases.poStatus_${po.status}`)}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {formatDhakaDate(`${po.order_date}T00:00:00+06:00`, locale)}
                        {po.expected_date
                          ? ` · ${t('purchases.expectedShort')}: ${formatDhakaDate(`${po.expected_date}T00:00:00+06:00`, locale)}`
                          : ''}
                      </p>
                    </div>
                    <p className="text-base font-bold tabular-nums">{formatBDT(po.total_amount)}</p>
                  </div>

                  {po.items.length > 0 ? (
                    <p className="text-muted-foreground text-xs">
                      {po.items
                        .map(
                          (item) =>
                            `${item.variantLabel} (${formatQty(item.quantity)} ${item.unitShort})`,
                        )
                        .join(' · ')}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap gap-2 pt-1">
                    <a
                      href={buildPurchaseOrderWhatsAppUrl(shop.name, po)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (po.status === 'draft') {
                          void handleMarkStatus(po.id, 'sent');
                        }
                      }}
                      className="border-input bg-background hover:bg-accent inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors"
                    >
                      <MessageCircle className="size-4" aria-hidden="true" />
                      <span>{t('purchases.whatsapp')}</span>
                    </a>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => downloadPurchaseOrderPdf(shop, po)}
                    >
                      <FileText className="size-4" aria-hidden="true" />
                      <span>PDF</span>
                    </Button>

                    {canConvert ? (
                      <>
                        <Button type="button" size="sm" onClick={() => onConvertOrder(po)}>
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          <span>{t('purchases.convertToPurchase')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleMarkStatus(po.id, 'cancelled')}
                        >
                          <XCircle className="text-destructive size-4" aria-hidden="true" />
                          <span>{t('purchases.cancelPo')}</span>
                        </Button>
                      </>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <CreatePurchaseOrderDialog
        key={`po-${createOpen ? 'open' : 'closed'}`}
        open={createOpen}
        onOpenChange={setCreateOpen}
        shopId={shop.id}
        suppliers={suppliers}
        variants={variants}
        onSaved={onChanged}
      />
    </div>
  );
}
