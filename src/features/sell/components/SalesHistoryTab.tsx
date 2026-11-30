import * as React from 'react';
import { ArrowLeftRight, Receipt, RotateCcw, Search } from 'lucide-react';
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
import { exchangeSaleRpc, returnSaleRpc } from '@/features/sell/api';
import type { PosProductOption, SaleWithDetails } from '@/features/sell/types';
import type { RefundMethod } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDateTime, formatQty } from '@/lib/format';

interface SalesHistoryTabProps {
  shopId: string;
  sales: SaleWithDetails[];
  products: PosProductOption[];
  isLoading: boolean;
  canManage: boolean;
  isOwner: boolean;
  onViewReceipt: (sale: SaleWithDetails) => void;
  onChanged: () => Promise<void>;
}

const REFUND_METHODS: RefundMethod[] = ['cash', 'bkash', 'nagad', 'card', 'bank', 'credit'];

export function SalesHistoryTab({
  shopId,
  sales,
  products,
  isLoading,
  canManage,
  isOwner,
  onViewReceipt,
  onChanged,
}: SalesHistoryTabProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [search, setSearch] = React.useState('');
  const [returningSale, setReturningSale] = React.useState<SaleWithDetails | null>(null);
  const [returnItemId, setReturnItemId] = React.useState('');
  const [returnQty, setReturnQty] = React.useState('1');
  const [refundMethod, setRefundMethod] = React.useState<RefundMethod>('cash');
  const [restockCond, setRestockCond] = React.useState<'restock' | 'damaged'>('restock');
  const [returnReason, setReturnReason] = React.useState('');
  const [isExchangeMode, setIsExchangeMode] = React.useState(false);
  const [exchangeNewVariantId, setExchangeNewVariantId] = React.useState('');
  const [exchangeNewQty, setExchangeNewQty] = React.useState('1');
  const [allowOverride, setAllowOverride] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sales;
    return sales.filter(
      (s) =>
        s.invoice_number.toLowerCase().includes(q) ||
        (s.customerName ?? '').toLowerCase().includes(q) ||
        (s.customerPhone ?? '').toLowerCase().includes(q),
    );
  }, [sales, search]);

  const openActionDialog = (sale: SaleWithDetails, exchange: boolean) => {
    setReturningSale(sale);
    setIsExchangeMode(exchange);
    setReturnItemId(sale.items[0]?.id ?? '');
    setReturnQty('1');
    setRefundMethod('cash');
    setRestockCond('restock');
    setReturnReason('');
    setExchangeNewVariantId(products[0]?.variantId ?? '');
    setExchangeNewQty('1');
    setAllowOverride(false);
  };

  const handleConfirmAction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningSale || !returnItemId) return;
    const qtyNum = Number(returnQty);
    if (!Number.isFinite(qtyNum) || qtyNum <= 0) {
      showToast({
        title: t('common.errorTitle'),
        description: t('errors.quantityMustBePositive'),
        variant: 'error',
      });
      return;
    }
    if (!returnReason.trim()) {
      showToast({
        title: t('common.errorTitle'),
        description: t('errors.noteRequired'),
        variant: 'error',
      });
      return;
    }

    setBusy(true);
    try {
      if (isExchangeMode) {
        const newQtyNum = Number(exchangeNewQty);
        if (!exchangeNewVariantId || !Number.isFinite(newQtyNum) || newQtyNum <= 0) {
          showToast({
            title: t('common.errorTitle'),
            description: t('errors.quantityMustBePositive'),
            variant: 'error',
          });
          setBusy(false);
          return;
        }
        const res = await exchangeSaleRpc({
          shopId,
          originalSaleId: returningSale.id,
          paymentMethod: refundMethod,
          restockCondition: restockCond,
          reason: returnReason.trim(),
          allowNegativeOverride: isOwner && allowOverride,
          returnItems: [{ sale_item_id: returnItemId, quantity: qtyNum }],
          newItems: [{ variant_id: exchangeNewVariantId, quantity: newQtyNum }],
        });
        showToast({
          title: t('sell.exchangeSuccess', { invoice: res.new_invoice_number }),
          description:
            res.price_difference > 0
              ? t('sell.exchangeCollectDiff', { amount: formatBDT(res.price_difference) })
              : res.price_difference < 0
                ? t('sell.exchangeRefundDiff', {
                    amount: formatBDT(Math.abs(res.price_difference)),
                  })
                : t('sell.exchangeEven'),
          variant: 'success',
        });
      } else {
        await returnSaleRpc({
          shopId,
          saleId: returningSale.id,
          refundMethod,
          restockCondition: restockCond,
          reason: returnReason.trim(),
          allowNegativeOverride: isOwner && allowOverride,
          items: [{ sale_item_id: returnItemId, quantity: qtyNum }],
        });
        showToast({ title: t('sell.returnSuccess'), variant: 'success' });
      }
      setReturningSale(null);
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative">
        <Search
          className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t('sell.searchSalesPlaceholder')}
          className="pl-10"
        />
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold">{t('sell.noSalesYet')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((sale) => (
            <Card key={sale.id}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold">{sale.invoice_number}</span>
                    <span className="font-medium">
                      {sale.customerName ?? t('sell.walkInCustomer')}
                    </span>
                    <Badge
                      variant={
                        sale.status === 'returned'
                          ? 'destructive'
                          : sale.status === 'partial_return'
                            ? 'warning'
                            : Number(sale.due_amount) > 0
                              ? 'warning'
                              : 'success'
                      }
                    >
                      {sale.status !== 'completed'
                        ? t(`sell.status_${sale.status}`)
                        : Number(sale.due_amount) > 0
                          ? `${t('suppliers.dueShort')}: ${formatBDT(sale.due_amount)}`
                          : t('purchases.paidFull')}
                    </Badge>
                    {sale.needs_review ? (
                      <Badge variant="destructive">{t('sell.needsReview')}</Badge>
                    ) : null}
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {formatDhakaDateTime(sale.created_at, locale)} · {sale.items.length}{' '}
                    {t('sell.itemsShort')} ·{' '}
                    <strong className="text-foreground tabular-nums">
                      {formatBDT(sale.grand_total)}
                    </strong>
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => onViewReceipt(sale)}
                  >
                    <Receipt className="size-4" aria-hidden="true" />
                    <span>{t('sell.receipt')}</span>
                  </Button>
                  {canManage && sale.status !== 'returned' ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openActionDialog(sale, false)}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span>{t('sell.return')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => openActionDialog(sale, true)}
                      >
                        <ArrowLeftRight className="size-4" aria-hidden="true" />
                        <span>{t('sell.exchange')}</span>
                      </Button>
                    </>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog
        open={returningSale !== null}
        onOpenChange={(open) => !open && setReturningSale(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {isExchangeMode ? t('sell.exchangeTitle') : t('sell.returnTitle')} ·{' '}
              {returningSale?.invoice_number}
            </DialogTitle>
            <DialogDescription>
              {isExchangeMode ? t('sell.exchangeSubtitle') : t('sell.returnSubtitle')}
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={(e) => void handleConfirmAction(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('sell.itemToReturn')}</Label>
              <select
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                value={returnItemId}
                onChange={(e) => setReturnItemId(e.target.value)}
              >
                {returningSale?.items.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.product_name_snapshot}
                    {i.variant_name_snapshot !== 'Default'
                      ? ` (${i.variant_name_snapshot})`
                      : ''} — {formatQty(i.quantity)} × {formatBDT(i.unit_price)}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('sell.returnQty')}</Label>
                <Input
                  type="number"
                  min={0.001}
                  step="0.001"
                  value={returnQty}
                  onChange={(e) => setReturnQty(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('sell.restockCondition')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  value={restockCond}
                  onChange={(e) => setRestockCond(e.target.value as 'restock' | 'damaged')}
                >
                  <option value="restock">{t('sell.condRestock')}</option>
                  <option value="damaged">{t('sell.condDamaged')}</option>
                </select>
              </div>
            </div>

            {isExchangeMode ? (
              <div className="bg-muted/30 border-border space-y-3 rounded-xl border p-3.5">
                <Label className="font-semibold">{t('sell.replacementItem')}</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select
                    className="border-input bg-background flex min-h-11 rounded-lg border px-3 text-sm sm:col-span-2"
                    value={exchangeNewVariantId}
                    onChange={(e) => setExchangeNewVariantId(e.target.value)}
                  >
                    {products.map((p) => (
                      <option key={p.variantId} value={p.variantId}>
                        {p.label} ({formatBDT(p.retailPrice)})
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min={0.001}
                    step="0.001"
                    value={exchangeNewQty}
                    onChange={(e) => setExchangeNewQty(e.target.value)}
                  />
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('sell.refundMethod')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  value={refundMethod}
                  onChange={(e) => setRefundMethod(e.target.value as RefundMethod)}
                >
                  {REFUND_METHODS.filter(
                    (m) => m !== 'credit' || Boolean(returningSale?.customer_id),
                  ).map((m) => (
                    <option key={m} value={m}>
                      {t(`sell.refundMethod_${m}`)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('purchases.returnReason')} *</Label>
                <Input
                  value={returnReason}
                  onChange={(e) => setReturnReason(e.target.value)}
                  placeholder={t('sell.returnReasonPlaceholder')}
                />
              </div>
            </div>

            {isOwner && refundMethod !== 'credit' ? (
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
              <Button type="button" variant="outline" onClick={() => setReturningSale(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.confirm')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
