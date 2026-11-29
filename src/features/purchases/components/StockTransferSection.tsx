import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ArrowRightLeft } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { fetchShopVariantsLight, transferStockBetweenShops } from '@/features/purchases/api';
import {
  stockTransferFormSchema,
  type StockTransferFormInput,
  type StockTransferFormValues,
} from '@/features/purchases/schemas';
import type { StockTransferWithDetails } from '@/features/purchases/types';
import type { ShopRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatDhakaDate, formatQty, getDhakaISODate } from '@/lib/format';

interface StockTransferSectionProps {
  shops: ShopRow[];
  activeShopId: string;
  transfers: StockTransferWithDetails[];
  onChanged: () => Promise<void>;
}

export function StockTransferSection({
  shops,
  activeShopId,
  transfers,
  onChanged,
}: StockTransferSectionProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const defaultToShop = shops.find((s) => s.id !== activeShopId)?.id ?? '';

  const form = useForm<StockTransferFormInput, unknown, StockTransferFormValues>({
    resolver: zodResolver(stockTransferFormSchema),
    defaultValues: {
      from_shop_id: activeShopId,
      to_shop_id: defaultToShop,
      from_variant_id: '',
      to_variant_id: '',
      quantity: 1,
      transfer_date: getDhakaISODate(),
      note: '',
    },
  });

  const fromShopId = useWatch({ control: form.control, name: 'from_shop_id' });
  const toShopId = useWatch({ control: form.control, name: 'to_shop_id' });

  const fromVariantsQuery = useQuery({
    queryKey: ['transfer-variants', fromShopId],
    enabled: Boolean(fromShopId),
    queryFn: () => fetchShopVariantsLight(fromShopId),
  });

  const toVariantsQuery = useQuery({
    queryKey: ['transfer-variants', toShopId],
    enabled: Boolean(toShopId),
    queryFn: () => fetchShopVariantsLight(toShopId),
  });

  const fromVariants = fromVariantsQuery.data ?? [];
  const toVariants = toVariantsQuery.data ?? [];

  const onSubmit = async (values: StockTransferFormValues) => {
    try {
      await transferStockBetweenShops(values);
      showToast({ title: t('stockControl.transferSuccess'), variant: 'success' });
      form.setValue('quantity', 1);
      form.setValue('note', '');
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
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div>
            <h2 className="text-base font-semibold">{t('stockControl.transferTitle')}</h2>
            <p className="text-muted-foreground text-xs">{t('stockControl.transferSubtitle')}</p>
          </div>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trf-from-shop">{t('stockControl.fromShop')} *</Label>
                <select
                  id="trf-from-shop"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={fromShopId}
                  onChange={(e) => {
                    form.setValue('from_shop_id', e.target.value, { shouldDirty: true });
                    form.setValue('from_variant_id', '');
                  }}
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-to-shop">{t('stockControl.toShop')} *</Label>
                <select
                  id="trf-to-shop"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={toShopId}
                  onChange={(e) => {
                    form.setValue('to_shop_id', e.target.value, { shouldDirty: true });
                    form.setValue('to_variant_id', '');
                  }}
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                {form.formState.errors.to_shop_id ? (
                  <p className="text-destructive text-sm">
                    {form.formState.errors.to_shop_id.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="trf-from-var">{t('stockControl.sourceItem')} *</Label>
                <select
                  id="trf-from-var"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  {...form.register('from_variant_id')}
                >
                  <option value="">{t('purchases.selectProduct')}</option>
                  {fromVariants.map((v) => (
                    <option key={v.variantId} value={v.variantId}>
                      {v.label} ({formatQty(v.stockQty)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-to-var">{t('stockControl.destinationItem')} *</Label>
                <select
                  id="trf-to-var"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  {...form.register('to_variant_id')}
                >
                  <option value="">{t('purchases.selectProduct')}</option>
                  {toVariants.map((v) => (
                    <option key={v.variantId} value={v.variantId}>
                      {v.label} ({formatQty(v.stockQty)})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="trf-qty">{t('purchases.quantity')} *</Label>
                <Input
                  id="trf-qty"
                  type="number"
                  min={0.001}
                  step="0.001"
                  {...form.register('quantity')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-date">{t('purchases.date')} *</Label>
                <Input id="trf-date" type="date" {...form.register('transfer_date')} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="trf-note">{t('purchases.note')}</Label>
                <Input id="trf-note" {...form.register('note')} />
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={form.formState.isSubmitting}>
                <ArrowRightLeft className="size-4" aria-hidden="true" />
                <span>
                  {form.formState.isSubmitting
                    ? t('common.saving')
                    : t('stockControl.transferButton')}
                </span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {transfers.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-base font-semibold">{t('stockControl.recentTransfers')}</h3>
          {transfers.map((tr) => (
            <Card key={tr.id}>
              <CardContent className="space-y-1.5 p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex flex-wrap items-center gap-1.5 font-medium">
                    <span className="font-mono text-xs">{tr.transfer_number}</span>
                    <span>{tr.fromShopName}</span>
                    <ArrowRight className="size-3.5" aria-hidden="true" />
                    <span>{tr.toShopName}</span>
                  </p>
                  <span className="text-muted-foreground text-xs">
                    {formatDhakaDate(`${tr.transfer_date}T00:00:00+06:00`, locale)}
                  </span>
                </div>
                {tr.items.map((item) => (
                  <p key={item.id} className="text-muted-foreground text-xs">
                    {item.fromVariantLabel} → {item.toVariantLabel} ({formatQty(item.quantity)})
                  </p>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}
    </div>
  );
}
