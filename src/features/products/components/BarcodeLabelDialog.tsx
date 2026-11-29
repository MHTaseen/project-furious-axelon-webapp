import * as React from 'react';
import { Printer } from 'lucide-react';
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
import {
  downloadBarcodeLabelsPdf,
  type BarcodeLabelSize,
  type PrintableBarcodeItem,
} from '@/features/products/barcode';
import type { ProductWithDetails } from '@/features/products/types';
import { formatBDT, formatQty } from '@/lib/format';

interface BarcodeLabelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: ProductWithDetails[];
}

export function BarcodeLabelDialog({ open, onOpenChange, products }: BarcodeLabelDialogProps) {
  const { t } = useTranslation();
  const [labelSize, setLabelSize] = React.useState<BarcodeLabelSize>('50x25');
  const [copiesByVariant, setCopiesByVariant] = React.useState<Record<string, number>>({});

  const barcodeVariants = React.useMemo(() => {
    const list: {
      variantId: string;
      productName: string;
      variantName: string;
      barcode: string;
      retailPrice: number;
      stockQty: number;
      unitShort: string;
    }[] = [];
    for (const p of products) {
      for (const v of p.variants) {
        if (v.barcode && v.barcode.trim().length > 0) {
          list.push({
            variantId: v.id,
            productName: p.name,
            variantName: v.variant_name,
            barcode: v.barcode,
            retailPrice: v.retail_price,
            stockQty: v.stock_qty,
            unitShort: p.unit?.short_name ?? '',
          });
        }
      }
    }
    return list;
  }, [products]);

  const totalLabels = Object.values(copiesByVariant).reduce(
    (sum, count) => sum + (count > 0 ? count : 0),
    0,
  );

  const handlePrint = () => {
    const items: PrintableBarcodeItem[] = barcodeVariants
      .map((v) => ({
        productName: v.productName,
        variantName: v.variantName,
        barcode: v.barcode,
        retailPrice: v.retailPrice,
        copies: copiesByVariant[v.variantId] ?? 0,
      }))
      .filter((item) => item.copies > 0);

    if (items.length === 0) return;
    downloadBarcodeLabelsPdf(items, labelSize);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Printer className="size-5" aria-hidden="true" />
            <span>{t('products.printLabelsTitle')}</span>
          </DialogTitle>
          <DialogDescription>{t('products.printLabelsSubtitle')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="label-size-select">{t('products.labelSize')}</Label>
            <select
              id="label-size-select"
              value={labelSize}
              onChange={(e) => setLabelSize(e.target.value as BarcodeLabelSize)}
              className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3.5 text-base"
            >
              <option value="50x25">{t('products.labelSize50x25')}</option>
              <option value="38x25">{t('products.labelSize38x25')}</option>
              <option value="a4_3x8">{t('products.labelSizeA4')}</option>
            </select>
          </div>

          {barcodeVariants.length === 0 ? (
            <p className="text-muted-foreground rounded-lg border p-4 text-sm">
              {t('products.noBarcodesToPrint')}
            </p>
          ) : (
            <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
              {barcodeVariants.map((item) => {
                const stockCopies = Math.min(200, Math.max(0, Math.floor(item.stockQty)));
                return (
                  <div
                    key={item.variantId}
                    className="border-border flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {item.productName}
                        {item.variantName !== 'Default' ? ` · ${item.variantName}` : ''}
                      </p>
                      <p className="text-muted-foreground font-mono text-xs">
                        {item.barcode} · {formatBDT(item.retailPrice)} · {t('products.stock')}:{' '}
                        {formatQty(item.stockQty)} {item.unitShort}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={stockCopies <= 0}
                        onClick={() =>
                          setCopiesByVariant((prev) => ({
                            ...prev,
                            [item.variantId]: stockCopies,
                          }))
                        }
                      >
                        {t('products.useStockQty')}
                      </Button>
                      <div className="w-24 space-y-1">
                        <Label
                          htmlFor={`copies-${item.variantId}`}
                          className="text-muted-foreground block text-[11px]"
                        >
                          {t('products.copiesToPrint')}
                        </Label>
                        <Input
                          id={`copies-${item.variantId}`}
                          type="number"
                          min={0}
                          max={200}
                          value={copiesByVariant[item.variantId] ?? 0}
                          onChange={(e) =>
                            setCopiesByVariant((prev) => ({
                              ...prev,
                              [item.variantId]: Math.max(
                                0,
                                Math.min(200, Math.floor(Number(e.target.value) || 0)),
                              ),
                            }))
                          }
                          className="text-center"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={totalLabels === 0} onClick={handlePrint}>
            <Printer className="size-4" aria-hidden="true" />
            <span>{t('products.downloadLabelsPdf', { count: totalLabels })}</span>
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
