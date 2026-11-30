import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Gift, Percent, Plus } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import type { ProductWithDetails, ShopCatalogMeta } from '@/features/products/types';
import {
  createGiftVoucher,
  createOffer,
  toggleOfferActive,
  toggleVoucherActive,
} from '@/features/sell/api';
import {
  offerFormSchema,
  voucherFormSchema,
  type OfferFormInput,
  type OfferFormValues,
  type VoucherFormInput,
  type VoucherFormValues,
} from '@/features/sell/schemas';
import type { GiftVoucherRow, OfferRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatDhakaDateTime, getDhakaISODate } from '@/lib/format';

interface OffersAndVouchersTabProps {
  shopId: string;
  meta: ShopCatalogMeta;
  allProducts: ProductWithDetails[];
  offers: OfferRow[];
  vouchers: GiftVoucherRow[];
  onChanged: () => Promise<void>;
}

export function OffersAndVouchersTab({
  shopId,
  meta,
  allProducts,
  offers,
  vouchers,
  onChanged,
}: OffersAndVouchersTabProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [todayIso] = React.useState(() => getDhakaISODate());

  const offerForm = useForm<OfferFormInput, unknown, OfferFormValues>({
    resolver: zodResolver(offerFormSchema),
    defaultValues: {
      name: '',
      discount_type: 'percent',
      discount_value: 10,
      scope_type: 'all',
      scope_id: '',
      starts_at: `${todayIso}T00:00`,
      ends_at: `${todayIso}T23:59`,
    },
  });

  const voucherForm = useForm<VoucherFormInput, unknown, VoucherFormValues>({
    resolver: zodResolver(voucherFormSchema),
    defaultValues: {
      code: '',
      initial_amount: 500,
      expires_at: '',
      notes: '',
    },
  });

  const scopeType = useWatch({ control: offerForm.control, name: 'scope_type' });

  const onSaveOffer = async (values: OfferFormValues) => {
    try {
      await createOffer(shopId, values);
      showToast({ title: t('sell.offerCreated'), variant: 'success' });
      offerForm.reset({
        name: '',
        discount_type: 'percent',
        discount_value: 10,
        scope_type: 'all',
        scope_id: '',
        starts_at: `${todayIso}T00:00`,
        ends_at: `${todayIso}T23:59`,
      });
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const onSaveVoucher = async (values: VoucherFormValues) => {
    try {
      await createGiftVoucher(shopId, values);
      showToast({ title: t('sell.voucherCreated'), variant: 'success' });
      voucherForm.reset({ code: '', initial_amount: 500, expires_at: '', notes: '' });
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
    <div className="grid gap-6 lg:grid-cols-2">
      {/* Seasonal Offers */}
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex items-center gap-2">
              <Percent className="text-primary size-5" aria-hidden="true" />
              <h2 className="text-base font-semibold">{t('sell.seasonalOffers')}</h2>
            </div>

            <form onSubmit={offerForm.handleSubmit(onSaveOffer)} className="space-y-3" noValidate>
              <div className="space-y-1">
                <Label>{t('sell.offerName')} *</Label>
                <Input
                  placeholder={t('sell.offerNamePlaceholder')}
                  {...offerForm.register('name')}
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('sell.discountType')}</Label>
                  <select
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    {...offerForm.register('discount_type')}
                  >
                    <option value="percent">%</option>
                    <option value="fixed">৳ (Fixed)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>{t('sell.discountValue')} *</Label>
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    {...offerForm.register('discount_value')}
                  />
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('sell.offerAppliesTo')}</Label>
                  <select
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                    {...offerForm.register('scope_type')}
                  >
                    <option value="all">{t('stockControl.allProducts')}</option>
                    <option value="category">{t('products.category')}</option>
                    <option value="brand">{t('products.brand')}</option>
                    <option value="product">{t('purchases.product')}</option>
                  </select>
                </div>
                {scopeType !== 'all' ? (
                  <div className="space-y-1">
                    <Label>{t('sell.offerTarget')}</Label>
                    <select
                      className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                      {...offerForm.register('scope_id')}
                    >
                      <option value="">—</option>
                      {scopeType === 'category'
                        ? meta.categories.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))
                        : scopeType === 'brand'
                          ? meta.brands.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))
                          : allProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name}
                              </option>
                            ))}
                    </select>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('sell.startsAt')}</Label>
                  <Input type="datetime-local" {...offerForm.register('starts_at')} />
                </div>
                <div className="space-y-1">
                  <Label>{t('sell.endsAt')}</Label>
                  <Input type="datetime-local" {...offerForm.register('ends_at')} />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={offerForm.formState.isSubmitting}>
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('sell.addOffer')}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        {offers.map((o) => (
          <Card key={o.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
              <div className="min-w-0">
                <p className="font-semibold break-words">
                  {o.name}{' '}
                  <Badge variant={o.is_active ? 'success' : 'secondary'}>
                    {o.discount_type === 'percent'
                      ? `${o.discount_value}%`
                      : formatBDT(o.discount_value)}
                  </Badge>
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatDhakaDateTime(o.starts_at, locale)} →{' '}
                  {formatDhakaDateTime(o.ends_at, locale)}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void toggleOfferActive(o.id, !o.is_active).then(onChanged)}
              >
                {o.is_active ? t('staff.deactivate') : t('staff.reactivate')}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Gift Vouchers */}
      <div className="space-y-4">
        <Card>
          <CardContent className="space-y-4 p-4">
            <div className="flex items-center gap-2">
              <Gift className="text-primary size-5" aria-hidden="true" />
              <h2 className="text-base font-semibold">{t('sell.giftVouchers')}</h2>
            </div>

            <form
              onSubmit={voucherForm.handleSubmit(onSaveVoucher)}
              className="space-y-3"
              noValidate
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('sell.voucherCode')} *</Label>
                  <Input
                    className="font-mono uppercase"
                    placeholder="EID500"
                    {...voucherForm.register('code')}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{t('sell.voucherAmount')} *</Label>
                  <Input
                    type="number"
                    min={1}
                    step="0.01"
                    {...voucherForm.register('initial_amount')}
                  />
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('products.expiryDate')}</Label>
                  <Input type="date" {...voucherForm.register('expires_at')} />
                </div>
                <div className="space-y-1">
                  <Label>{t('purchases.note')}</Label>
                  <Input {...voucherForm.register('notes')} />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={voucherForm.formState.isSubmitting}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('sell.createVoucher')}</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        {vouchers.map((v) => (
          <Card key={v.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
              <div className="min-w-0">
                <p className="font-mono font-bold break-words">
                  {v.code}{' '}
                  <Badge
                    variant={
                      v.is_active && Number(v.remaining_amount) > 0 ? 'success' : 'secondary'
                    }
                  >
                    {formatBDT(v.remaining_amount)} / {formatBDT(v.initial_amount)}
                  </Badge>
                </p>
                {v.expires_at ? (
                  <p className="text-muted-foreground text-xs">
                    {t('products.expiryDate')}:{' '}
                    {formatDhakaDate(`${v.expires_at}T00:00:00+06:00`, locale)}
                  </p>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void toggleVoucherActive(v.id, !v.is_active).then(onChanged)}
              >
                {v.is_active ? t('staff.deactivate') : t('staff.reactivate')}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
