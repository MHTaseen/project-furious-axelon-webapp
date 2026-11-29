import * as React from 'react';
import { Camera, CheckCircle2, ClipboardCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useKeyboardBarcodeScanner } from '@/features/products/barcode';
import { CameraScannerDialog } from '@/features/products/components/CameraScannerDialog';
import type { ShopCatalogMeta } from '@/features/products/types';
import { applyStockCount } from '@/features/purchases/api';
import type { StockCountWithDetails, VariantPickerOption } from '@/features/purchases/types';
import { mapDatabaseError } from '@/lib/errors';
import { formatDhakaDateTime, formatQty } from '@/lib/format';

interface StockCountSectionProps {
  shopId: string;
  meta: ShopCatalogMeta;
  variants: VariantPickerOption[];
  counts: StockCountWithDetails[];
  onChanged: () => Promise<void>;
}

export function StockCountSection({
  shopId,
  meta,
  variants,
  counts,
  onChanged,
}: StockCountSectionProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [scopeType, setScopeType] = React.useState<'all' | 'category' | 'brand'>('all');
  const [scopeId, setScopeId] = React.useState('');
  const [countedMap, setCountedMap] = React.useState<Record<string, string>>({});
  const [note, setNote] = React.useState('');
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const scopedVariants = React.useMemo(() => {
    return variants.filter((v) => {
      if (scopeType === 'category' && scopeId) return v.categoryId === scopeId;
      if (scopeType === 'brand' && scopeId) return v.brandId === scopeId;
      return true;
    });
  }, [variants, scopeType, scopeId]);

  const scopeLabel = React.useMemo(() => {
    if (scopeType === 'category' && scopeId) {
      const cat = meta.categories.find((c) => c.id === scopeId);
      return cat ? `${t('products.category')}: ${cat.name}` : t('stockControl.allProducts');
    }
    if (scopeType === 'brand' && scopeId) {
      const br = meta.brands.find((b) => b.id === scopeId);
      return br ? `${t('products.brand')}: ${br.name}` : t('stockControl.allProducts');
    }
    return t('stockControl.allProducts');
  }, [scopeType, scopeId, meta.categories, meta.brands, t]);

  const handleScanBarcode = React.useCallback(
    (code: string) => {
      const normalized = code.trim().toLowerCase();
      const match = scopedVariants.find(
        (v) => v.barcode?.toLowerCase() === normalized || v.sku?.toLowerCase() === normalized,
      );
      if (!match) {
        showToast({ title: t('purchases.scanNotFound', { code: code.trim() }), variant: 'info' });
        return;
      }
      setCountedMap((prev) => {
        const current = Number(prev[match.variantId] ?? 0);
        const next = Number.isFinite(current) ? current + 1 : 1;
        return { ...prev, [match.variantId]: String(next) };
      });
      showToast({
        title: t('stockControl.scannedIncremented', { name: match.label }),
        variant: 'success',
      });
    },
    [scopedVariants, showToast, t],
  );

  useKeyboardBarcodeScanner(handleScanBarcode, !scannerOpen);

  const enteredEntries = React.useMemo(() => {
    const list: { variant: VariantPickerOption; counted: number; diff: number }[] = [];
    for (const v of scopedVariants) {
      const raw = countedMap[v.variantId];
      if (raw === undefined || raw.trim() === '') continue;
      const num = Number(raw);
      if (!Number.isFinite(num) || num < 0) continue;
      list.push({
        variant: v,
        counted: num,
        diff: Math.round((num - v.stockQty) * 1000) / 1000,
      });
    }
    return list;
  }, [scopedVariants, countedMap]);

  const handleApplyCount = async () => {
    if (enteredEntries.length === 0) {
      showToast({
        title: t('common.errorTitle'),
        description: t('stockControl.enterAtLeastOneCount'),
        variant: 'error',
      });
      return;
    }

    setSubmitting(true);
    try {
      await applyStockCount(
        shopId,
        scopeLabel,
        note.trim(),
        enteredEntries.map((entry) => ({
          variant_id: entry.variant.variantId,
          counted_qty: entry.counted,
          reason: note.trim() || 'Stock count adjustment',
        })),
      );
      showToast({ title: t('stockControl.countAppliedSuccess'), variant: 'success' });
      setCountedMap({});
      setNote('');
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold">{t('stockControl.stockCountTitle')}</h2>
              <p className="text-muted-foreground text-xs">
                {t('stockControl.stockCountSubtitle')}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setScannerOpen(true)}>
              <Camera className="size-4" aria-hidden="true" />
              <span>{t('products.scanBarcode')}</span>
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label>{t('stockControl.scope')}</Label>
              <select
                value={scopeType}
                onChange={(e) => {
                  setScopeType(e.target.value as 'all' | 'category' | 'brand');
                  setScopeId('');
                }}
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="all">{t('stockControl.allProducts')}</option>
                <option value="category">{t('products.category')}</option>
                <option value="brand">{t('products.brand')}</option>
              </select>
            </div>

            {scopeType === 'category' ? (
              <div className="space-y-1">
                <Label>{t('products.category')}</Label>
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                >
                  <option value="">{t('products.allCategories')}</option>
                  {meta.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : scopeType === 'brand' ? (
              <div className="space-y-1">
                <Label>{t('products.brand')}</Label>
                <select
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                >
                  <option value="">{t('products.allBrands')}</option>
                  {meta.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="space-y-1">
              <Label>{t('purchases.note')}</Label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('stockControl.countNotePlaceholder')}
              />
            </div>
          </div>

          {scopedVariants.length === 0 ? (
            <p className="text-muted-foreground py-6 text-center text-sm">
              {t('products.emptyTitle')}
            </p>
          ) : (
            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {scopedVariants.map((v) => {
                const raw = countedMap[v.variantId] ?? '';
                const hasVal =
                  raw.trim() !== '' && Number.isFinite(Number(raw)) && Number(raw) >= 0;
                const diff = hasVal ? Math.round((Number(raw) - v.stockQty) * 1000) / 1000 : null;
                return (
                  <div
                    key={v.variantId}
                    className="border-border flex flex-col gap-2 rounded-xl border p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium">{v.label}</p>
                      <p className="text-muted-foreground text-xs">
                        {t('stockControl.expected')}:{' '}
                        <strong>
                          {formatQty(v.stockQty)} {v.unitShort}
                        </strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        step="0.001"
                        className="w-28"
                        placeholder={t('stockControl.countedPlaceholder')}
                        value={raw}
                        onChange={(e) =>
                          setCountedMap((prev) => ({ ...prev, [v.variantId]: e.target.value }))
                        }
                      />
                      {diff !== null ? (
                        <Badge
                          variant={diff === 0 ? 'success' : diff > 0 ? 'default' : 'warning'}
                          className="min-w-16 justify-center tabular-nums"
                        >
                          {diff > 0 ? `+${formatQty(diff)}` : formatQty(diff)}
                        </Badge>
                      ) : null}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <p className="text-muted-foreground text-sm">
              {t('stockControl.itemsCountedSummary', { count: enteredEntries.length })}
            </p>
            <Button
              type="button"
              disabled={submitting || enteredEntries.length === 0}
              onClick={() => void handleApplyCount()}
            >
              <CheckCircle2 className="size-4" aria-hidden="true" />
              <span>
                {submitting ? t('common.saving') : t('stockControl.approveAndApplyCount')}
              </span>
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Past Stock Counts */}
      {counts.length > 0 ? (
        <div className="space-y-3">
          <h3 className="flex items-center gap-2 text-base font-semibold">
            <ClipboardCheck className="size-4" aria-hidden="true" />
            <span>{t('stockControl.recentCounts')}</span>
          </h3>
          <div className="space-y-2">
            {counts.map((sc) => (
              <Card key={sc.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                  <div>
                    <p className="font-medium">
                      <span className="font-mono text-xs">{sc.count_number}</span> ·{' '}
                      {sc.scope_label}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatDhakaDateTime(sc.created_at, locale)} ·{' '}
                      {t('stockControl.countItemsChecked', {
                        checked: sc.items.length,
                        changed: sc.discrepancyCount,
                      })}
                    </p>
                  </div>
                  <Badge variant={sc.discrepancyCount > 0 ? 'warning' : 'success'}>
                    {t('stockControl.approved')}
                  </Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      <CameraScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleScanBarcode}
      />
    </div>
  );
}
