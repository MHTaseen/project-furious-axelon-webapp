import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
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
import type { CustomerWithDue, PosPaymentLine } from '@/features/sell/types';
import type { AppSettingsRow, SalePaymentMethod } from '@/lib/database.types';
import { formatBDT } from '@/lib/format';

interface ChargeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  grandTotal: number;
  customer: CustomerWithDue | null;
  settings: AppSettingsRow | null;
  isOwner: boolean;
  submitting: boolean;
  onConfirmCharge: (
    payments: PosPaymentLine[],
    ownerOverride: boolean,
    note: string,
  ) => Promise<void>;
}

const ALL_METHODS: SalePaymentMethod[] = [
  'cash',
  'bkash',
  'nagad',
  'card',
  'bank',
  'voucher',
  'loyalty',
];

function createLine(method: SalePaymentMethod, amount: number): PosPaymentLine {
  return {
    id: crypto.randomUUID(),
    method,
    amount,
    referenceNo: '',
    voucherCode: '',
    pointsRedeemed: 0,
  };
}

export function ChargeDialog({
  open,
  onOpenChange,
  grandTotal,
  customer,
  settings,
  isOwner,
  submitting,
  onConfirmCharge,
}: ChargeDialogProps) {
  const { t } = useTranslation();

  const [lines, setLines] = React.useState<PosPaymentLine[]>(() => [
    createLine('cash', grandTotal),
  ]);
  const [ownerOverride, setOwnerOverride] = React.useState(false);
  const [note, setNote] = React.useState('');

  const pointValue = Number(settings?.loyalty_point_value ?? 1);
  const loyaltyEnabled = Boolean(
    settings?.loyalty_enabled && customer && customer.loyalty_points > 0,
  );

  const totalPaid = React.useMemo(
    () =>
      Math.round(
        lines.reduce((sum, l) => {
          if (l.method === 'loyalty') {
            return sum + l.pointsRedeemed * pointValue;
          }
          return sum + (Number.isFinite(l.amount) ? l.amount : 0);
        }, 0) * 100,
      ) / 100,
    [lines, pointValue],
  );

  const remaining = Math.round((grandTotal - totalPaid) * 100) / 100;
  const dueAmount = Math.max(0, remaining);
  const creditLimitExceeded = Boolean(
    customer &&
    dueAmount > 0 &&
    Number(customer.credit_limit) > 0 &&
    customer.totalDue + dueAmount > Number(customer.credit_limit),
  );

  const updateLine = (id: string, patch: Partial<PosPaymentLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = lines.map((l) =>
      l.method === 'loyalty'
        ? { ...l, amount: Math.round(l.pointsRedeemed * pointValue * 100) / 100 }
        : l,
    );
    await onConfirmCharge(normalized, ownerOverride, note.trim());
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('sell.chargeTitle')}</DialogTitle>
          <DialogDescription>
            {customer
              ? `${customer.name}${customer.totalDue > 0 ? ` · ${t('suppliers.dueShort')}: ${formatBDT(customer.totalDue)}` : ''}`
              : t('sell.walkInCustomer')}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div className="bg-muted/40 border-border flex items-center justify-between rounded-xl border p-4">
            <span className="text-sm font-medium">{t('sell.grandTotal')}</span>
            <span className="text-2xl font-bold tabular-nums">{formatBDT(grandTotal)}</span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="font-semibold">{t('sell.payments')}</Label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setLines((prev) => [...prev, createLine('bkash', Math.max(0, remaining))])
                }
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('sell.splitPayment')}</span>
              </Button>
            </div>

            {lines.map((line) => (
              <div key={line.id} className="border-border space-y-2.5 rounded-xl border p-3">
                <div className="flex items-center gap-2">
                  <select
                    className="border-input bg-background flex min-h-11 flex-1 rounded-lg border px-3 text-sm"
                    value={line.method}
                    onChange={(e) =>
                      updateLine(line.id, {
                        method: e.target.value as SalePaymentMethod,
                        referenceNo: '',
                        voucherCode: '',
                        pointsRedeemed: 0,
                      })
                    }
                  >
                    {ALL_METHODS.filter((m) => m !== 'loyalty' || loyaltyEnabled).map((m) => (
                      <option key={m} value={m}>
                        {t(`sell.payMethod_${m}`)}
                      </option>
                    ))}
                  </select>

                  {line.method === 'loyalty' ? (
                    <Input
                      type="number"
                      min={0}
                      max={customer?.loyalty_points ?? 0}
                      className="w-32"
                      placeholder={t('sell.points')}
                      value={line.pointsRedeemed || ''}
                      onChange={(e) =>
                        updateLine(line.id, {
                          pointsRedeemed: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                        })
                      }
                    />
                  ) : (
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      className="w-36"
                      value={line.amount === 0 ? '' : line.amount}
                      placeholder="0.00"
                      onChange={(e) =>
                        updateLine(line.id, { amount: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  )}

                  {lines.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                      aria-label={t('common.delete')}
                    >
                      <Trash2 className="text-destructive size-4" aria-hidden="true" />
                    </Button>
                  ) : null}
                </div>

                {line.method === 'voucher' ? (
                  <Input
                    placeholder={t('sell.voucherCodePlaceholder')}
                    className="font-mono uppercase"
                    value={line.voucherCode}
                    onChange={(e) =>
                      updateLine(line.id, { voucherCode: e.target.value.toUpperCase() })
                    }
                  />
                ) : line.method === 'loyalty' && customer ? (
                  <p className="text-muted-foreground text-xs">
                    {t('sell.loyaltyAvailable', {
                      points: customer.loyalty_points,
                      value: formatBDT(line.pointsRedeemed * pointValue),
                    })}
                  </p>
                ) : line.method !== 'cash' ? (
                  <Input
                    placeholder={t('purchases.referencePlaceholder')}
                    value={line.referenceNo}
                    onChange={(e) => updateLine(line.id, { referenceNo: e.target.value })}
                  />
                ) : null}
              </div>
            ))}
          </div>

          <div className="space-y-1.5 rounded-xl border p-3.5 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t('sell.totalPaid')}</span>
              <span className="font-semibold tabular-nums">{formatBDT(totalPaid)}</span>
            </div>
            {dueAmount > 0 ? (
              <div className="flex justify-between font-semibold text-amber-700 dark:text-amber-400">
                <span>{t('sell.customerDueAdded')}</span>
                <span className="tabular-nums">{formatBDT(dueAmount)}</span>
              </div>
            ) : null}
            {remaining < 0 ? (
              <p className="text-destructive text-xs font-medium">
                {t('errors.paymentExceedsGrandTotal')}
              </p>
            ) : null}
            {dueAmount > 0 && !customer ? (
              <p className="text-destructive text-xs font-medium">
                {t('errors.customerRequiredForDue')}
              </p>
            ) : null}
          </div>

          {creditLimitExceeded ? (
            <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100">
              <p>
                {t('errors.creditLimitExceeded', {
                  limit: formatBDT(customer?.credit_limit ?? 0),
                })}
              </p>
              {isOwner ? (
                <label className="flex cursor-pointer items-center gap-2 font-medium">
                  <input
                    type="checkbox"
                    className="size-4"
                    checked={ownerOverride}
                    onChange={(e) => setOwnerOverride(e.target.checked)}
                  />
                  <span>{t('sell.ownerCreditOverride')}</span>
                </label>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="sale-note">{t('purchases.note')}</Label>
            <Input id="sale-note" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="submit"
              disabled={
                submitting ||
                remaining < 0 ||
                (dueAmount > 0 && !customer) ||
                (creditLimitExceeded && !(isOwner && ownerOverride))
              }
            >
              {submitting ? t('common.saving') : t('sell.completeSale')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
