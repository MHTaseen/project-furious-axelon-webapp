import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, CalendarClock, PackageX } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import type { ShopCatalogMeta } from '@/features/products/types';
import { recordDamage } from '@/features/purchases/api';
import { StockCountSection } from '@/features/purchases/components/StockCountSection';
import { StockTransferSection } from '@/features/purchases/components/StockTransferSection';
import {
  damageFormSchema,
  type DamageFormInput,
  type DamageFormValues,
} from '@/features/purchases/schemas';
import type {
  DamageWithDetails,
  ExpiringBatchWithProduct,
  StockCountWithDetails,
  StockTransferWithDetails,
  VariantPickerOption,
} from '@/features/purchases/types';
import type { ShopRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatQty, getDhakaISODate } from '@/lib/format';

type StockControlSectionKey = 'alerts' | 'damages' | 'stock_count' | 'transfers';

interface StockControlTabProps {
  activeShop: ShopRow;
  shops: ShopRow[];
  isOwner: boolean;
  meta: ShopCatalogMeta;
  variants: VariantPickerOption[];
  damages: DamageWithDetails[];
  expiringBatches: ExpiringBatchWithProduct[];
  stockCounts: StockCountWithDetails[];
  transfers: StockTransferWithDetails[];
  onChanged: () => Promise<void>;
}

export function StockControlTab({
  activeShop,
  shops,
  isOwner,
  meta,
  variants,
  damages,
  expiringBatches,
  stockCounts,
  transfers,
  onChanged,
}: StockControlTabProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const canTransfer = isOwner && shops.length >= 2;
  const [section, setSection] = React.useState<StockControlSectionKey>('alerts');

  const lowStockVariants = React.useMemo(
    () => variants.filter((v) => v.stockQty <= v.lowStockAlert),
    [variants],
  );

  const variantById = React.useMemo(
    () => new Map(variants.map((v) => [v.variantId, v])),
    [variants],
  );

  const damageForm = useForm<DamageFormInput, unknown, DamageFormValues>({
    resolver: zodResolver(damageFormSchema),
    defaultValues: {
      variant_id: variants[0]?.variantId ?? '',
      quantity: 1,
      damage_date: getDhakaISODate(),
      reason: '',
    },
  });

  const selectedDmgVarId = useWatch({ control: damageForm.control, name: 'variant_id' });
  const selectedDmgVar = variantById.get(selectedDmgVarId ?? '');

  const onSubmitDamage = async (values: DamageFormValues) => {
    try {
      await recordDamage(activeShop.id, values);
      showToast({ title: t('stockControl.damageRecorded'), variant: 'success' });
      damageForm.reset({
        variant_id: values.variant_id,
        quantity: 1,
        damage_date: getDhakaISODate(),
        reason: '',
      });
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t, { unitShort: selectedDmgVar?.unitShort }),
        variant: 'error',
      });
    }
  };

  const sections: { key: StockControlSectionKey; label: string }[] = [
    {
      key: 'alerts',
      label: `${t('stockControl.sub_alerts')} (${lowStockVariants.length + expiringBatches.length})`,
    },
    { key: 'damages', label: t('stockControl.sub_damages') },
    { key: 'stock_count', label: t('stockControl.sub_stock_count') },
    ...(canTransfer ? [{ key: 'transfers' as const, label: t('stockControl.sub_transfers') }] : []),
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {sections.map((s) => (
          <Button
            key={s.key}
            type="button"
            size="sm"
            variant={section === s.key ? 'default' : 'outline'}
            onClick={() => setSection(s.key)}
          >
            {s.label}
          </Button>
        ))}
      </div>

      {section === 'alerts' ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle className="size-4 text-amber-600" aria-hidden="true" />
                <h2 className="text-base font-semibold">{t('stockControl.lowStockTitle')}</h2>
                <Badge variant="warning">{lowStockVariants.length}</Badge>
              </div>
              {lowStockVariants.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  {t('stockControl.noLowStock')}
                </p>
              ) : (
                <div className="space-y-2">
                  {lowStockVariants.map((v) => (
                    <div
                      key={v.variantId}
                      className="border-border flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{v.label}</p>
                        <p className="text-muted-foreground text-xs">
                          {t('stockControl.alertLevel')}: {formatQty(v.lowStockAlert)} {v.unitShort}
                        </p>
                      </div>
                      <Badge variant={v.stockQty <= 0 ? 'destructive' : 'warning'}>
                        {formatQty(v.stockQty)} {v.unitShort}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <CalendarClock className="size-4 text-amber-600" aria-hidden="true" />
                <h2 className="text-base font-semibold">{t('stockControl.expiringSoonTitle')}</h2>
                <Badge variant="warning">{expiringBatches.length}</Badge>
              </div>
              {expiringBatches.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  {t('stockControl.noExpiringSoon')}
                </p>
              ) : (
                <div className="space-y-2">
                  {expiringBatches.map((b) => (
                    <div
                      key={b.id}
                      className="border-border flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium">{b.variantLabel}</p>
                        <p className="text-muted-foreground text-xs">
                          {formatDhakaDate(`${b.expiry_date}T00:00:00+06:00`, locale)}
                          {b.batch_code ? ` · ${b.batch_code}` : ''} · {formatQty(b.qty_remaining)}{' '}
                          {b.unitShort}
                        </p>
                      </div>
                      <Badge variant={b.daysLeft <= 0 ? 'destructive' : 'warning'}>
                        {b.daysLeft <= 0
                          ? t('stockControl.expired')
                          : t('stockControl.daysLeft', { days: b.daysLeft })}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {section === 'damages' ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <PackageX className="text-destructive size-5" aria-hidden="true" />
                <div>
                  <h2 className="text-base font-semibold">{t('stockControl.recordDamageTitle')}</h2>
                  <p className="text-muted-foreground text-xs">
                    {t('stockControl.recordDamageSubtitle')}
                  </p>
                </div>
              </div>

              <form
                onSubmit={damageForm.handleSubmit(onSubmitDamage)}
                className="space-y-4"
                noValidate
              >
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="dmg-var">{t('purchases.product')} *</Label>
                    <select
                      id="dmg-var"
                      className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                      {...damageForm.register('variant_id')}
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
                    <Label htmlFor="dmg-qty">{t('purchases.quantity')} *</Label>
                    <Input
                      id="dmg-qty"
                      type="number"
                      min={0.001}
                      step="0.001"
                      {...damageForm.register('quantity')}
                    />
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 sm:col-span-2">
                    <Label htmlFor="dmg-reason">{t('stockControl.damageReason')} *</Label>
                    <Input
                      id="dmg-reason"
                      placeholder={t('stockControl.damageReasonPlaceholder')}
                      {...damageForm.register('reason')}
                    />
                    {damageForm.formState.errors.reason ? (
                      <p className="text-destructive text-sm">
                        {damageForm.formState.errors.reason.message}
                      </p>
                    ) : null}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="dmg-date">{t('purchases.date')} *</Label>
                    <Input id="dmg-date" type="date" {...damageForm.register('damage_date')} />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    variant="destructive"
                    disabled={damageForm.formState.isSubmitting || variants.length === 0}
                  >
                    {damageForm.formState.isSubmitting
                      ? t('common.saving')
                      : t('stockControl.recordDamageBtn')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {damages.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-base font-semibold">{t('stockControl.recentDamages')}</h3>
              {damages.map((d) => (
                <Card key={d.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                    <div>
                      <p className="font-medium">
                        {d.variantLabel} ({formatQty(d.quantity)} {d.unitShort})
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {formatDhakaDate(`${d.damage_date}T00:00:00+06:00`, locale)} · {d.reason}
                      </p>
                    </div>
                    <Badge variant="destructive">-{formatBDT(d.total_cost)}</Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {section === 'stock_count' ? (
        <StockCountSection
          shopId={activeShop.id}
          meta={meta}
          variants={variants}
          counts={stockCounts}
          onChanged={onChanged}
        />
      ) : null}

      {section === 'transfers' && canTransfer ? (
        <StockTransferSection
          shops={shops}
          activeShopId={activeShop.id}
          transfers={transfers}
          onChanged={onChanged}
        />
      ) : null}
    </div>
  );
}
