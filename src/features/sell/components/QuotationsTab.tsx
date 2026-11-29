import * as React from 'react';
import { CheckCircle2, FileText, MessageCircle, Plus, Trash2, XCircle } from 'lucide-react';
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
import { createQuotationRpc, updateQuotationStatus } from '@/features/sell/api';
import { downloadQuotationPdf } from '@/features/sell/receipt';
import { buildQuotationWhatsAppUrl } from '@/features/sell/schemas';
import type {
  CustomerWithDue,
  PosProductOption,
  QuotationWithDetails,
} from '@/features/sell/types';
import type { PriceTier, ShopRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, formatQty } from '@/lib/format';

interface QuotationsTabProps {
  shop: ShopRow;
  customers: CustomerWithDue[];
  products: PosProductOption[];
  quotations: QuotationWithDetails[];
  isLoading: boolean;
  onConvertToSale: (quote: QuotationWithDetails) => void;
  onChanged: () => Promise<void>;
}

export function QuotationsTab({
  shop,
  customers,
  products,
  quotations,
  isLoading,
  onConvertToSale,
  onChanged,
}: QuotationsTabProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [open, setOpen] = React.useState(false);
  const [customerId, setCustomerId] = React.useState('');
  const [priceTier, setPriceTier] = React.useState<PriceTier>('retail');
  const [validUntil, setValidUntil] = React.useState('');
  const [note, setNote] = React.useState('');
  const [lines, setLines] = React.useState<{ id: string; variant_id: string; quantity: number }[]>(
    [],
  );
  const [saving, setSaving] = React.useState(false);

  const openCreate = () => {
    setCustomerId('');
    setPriceTier('retail');
    setValidUntil('');
    setNote('');
    setLines([{ id: crypto.randomUUID(), variant_id: products[0]?.variantId ?? '', quantity: 1 }]);
    setOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const validLines = lines.filter((l) => l.variant_id && l.quantity > 0);
    if (validLines.length === 0) return;

    setSaving(true);
    try {
      await createQuotationRpc({
        shopId: shop.id,
        customerId: customerId || null,
        priceTier,
        validUntil,
        note: note.trim(),
        items: validLines.map((l) => ({ variant_id: l.variant_id, quantity: l.quantity })),
      });
      showToast({ title: t('sell.quoteCreated'), variant: 'success' });
      setOpen(false);
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (quoteId: string, status: 'sent' | 'cancelled') => {
    try {
      await updateQuotationStatus(quoteId, status);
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
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button type="button" disabled={products.length === 0} onClick={openCreate}>
          <Plus className="size-4" aria-hidden="true" />
          <span>{t('sell.createQuotation')}</span>
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : quotations.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold">{t('sell.noQuotations')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {quotations.map((q) => {
            const canConvert = q.status === 'draft' || q.status === 'sent';
            return (
              <Card key={q.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold">{q.quotation_number}</span>
                        <span className="font-semibold">
                          {q.customerName ?? t('sell.walkInCustomer')}
                        </span>
                        <Badge
                          variant={
                            q.status === 'converted'
                              ? 'success'
                              : q.status === 'cancelled'
                                ? 'destructive'
                                : q.status === 'sent'
                                  ? 'default'
                                  : 'secondary'
                          }
                        >
                          {t(`sell.quoteStatus_${q.status}`)}
                        </Badge>
                      </div>
                      <p className="text-muted-foreground mt-0.5 text-xs">
                        {formatDhakaDate(`${q.quote_date}T00:00:00+06:00`, locale)}
                        {q.valid_until
                          ? ` · ${t('sell.validUntil')}: ${formatDhakaDate(`${q.valid_until}T00:00:00+06:00`, locale)}`
                          : ''}
                      </p>
                    </div>
                    <p className="text-base font-bold tabular-nums">{formatBDT(q.total_amount)}</p>
                  </div>

                  <p className="text-muted-foreground text-xs">
                    {q.items
                      .map((i) => `${i.product_name_snapshot} (${formatQty(i.quantity)})`)
                      .join(' · ')}
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildQuotationWhatsAppUrl(shop, q)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        if (q.status === 'draft') void handleStatus(q.id, 'sent');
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
                      onClick={() => downloadQuotationPdf(shop, q)}
                    >
                      <FileText className="size-4" aria-hidden="true" />
                      <span>PDF</span>
                    </Button>
                    {canConvert ? (
                      <>
                        <Button type="button" size="sm" onClick={() => onConvertToSale(q)}>
                          <CheckCircle2 className="size-4" aria-hidden="true" />
                          <span>{t('sell.convertToSale')}</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => void handleStatus(q.id, 'cancelled')}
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

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{t('sell.createQuotation')}</DialogTitle>
            <DialogDescription>{t('sell.createQuotationSubtitle')}</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <Label>{t('sell.customer')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  value={customerId}
                  onChange={(e) => setCustomerId(e.target.value)}
                >
                  <option value="">{t('sell.walkInCustomer')}</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('sell.priceTier')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  value={priceTier}
                  onChange={(e) => setPriceTier(e.target.value as PriceTier)}
                >
                  <option value="retail">{t('products.retailShort')}</option>
                  <option value="wholesale">{t('products.wholesaleShort')}</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>{t('sell.validUntil')}</Label>
                <Input
                  type="date"
                  value={validUntil}
                  onChange={(e) => setValidUntil(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>{t('purchases.items')}</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setLines((prev) => [
                      ...prev,
                      {
                        id: crypto.randomUUID(),
                        variant_id: products[0]?.variantId ?? '',
                        quantity: 1,
                      },
                    ])
                  }
                >
                  <Plus className="size-4" />
                  <span>{t('purchases.addItem')}</span>
                </Button>
              </div>
              {lines.map((line) => (
                <div key={line.id} className="flex items-center gap-2">
                  <select
                    className="border-input bg-background flex min-h-11 flex-1 rounded-lg border px-3 text-sm"
                    value={line.variant_id}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.id === line.id ? { ...x, variant_id: e.target.value } : x,
                        ),
                      )
                    }
                  >
                    {products.map((p) => (
                      <option key={p.variantId} value={p.variantId}>
                        {p.label} (
                        {formatBDT(
                          priceTier === 'wholesale' && p.wholesalePrice > 0
                            ? p.wholesalePrice
                            : p.retailPrice,
                        )}
                        )
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min={0.001}
                    step="0.001"
                    className="w-24"
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) =>
                        prev.map((x) =>
                          x.id === line.id ? { ...x, quantity: Number(e.target.value) || 0 } : x,
                        ),
                      )
                    }
                  />
                  {lines.length > 1 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setLines((prev) => prev.filter((x) => x.id !== line.id))}
                    >
                      <Trash2 className="text-destructive size-4" />
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>

            <div className="space-y-1">
              <Label>{t('purchases.note')}</Label>
              <Input value={note} onChange={(e) => setNote(e.target.value)} />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
