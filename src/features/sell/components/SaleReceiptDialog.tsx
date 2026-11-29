import * as React from 'react';
import { Download, MessageCircle, Printer, Share2 } from 'lucide-react';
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
import { useToast } from '@/components/ui/toast';
import {
  downloadSaleReceiptPdf,
  printSaleReceipt,
  shareSaleReceiptPdf,
  type ReceiptPaperSize,
} from '@/features/sell/receipt';
import { buildSaleWhatsAppUrl } from '@/features/sell/schemas';
import type { SaleWithDetails } from '@/features/sell/types';
import type { ShopRow } from '@/lib/database.types';
import { formatBDT, formatDhakaDateTime, formatQty } from '@/lib/format';

interface SaleReceiptDialogProps {
  shop: ShopRow;
  sale: SaleWithDetails | null;
  onClose: () => void;
}

export function SaleReceiptDialog({ shop, sale, onClose }: SaleReceiptDialogProps) {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [paperSize, setPaperSize] = React.useState<ReceiptPaperSize>('80mm');

  if (!sale) return null;

  const handleSharePdf = async () => {
    try {
      const shared = await shareSaleReceiptPdf(shop, sale);
      if (!shared) {
        downloadSaleReceiptPdf(shop, sale, 'a4');
        showToast({ title: t('sell.pdfDownloadedInstead'), variant: 'info' });
      }
    } catch {
      downloadSaleReceiptPdf(shop, sale, 'a4');
    }
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            <span>{sale.invoice_number}</span>
            <Badge variant={Number(sale.due_amount) > 0 ? 'warning' : 'success'}>
              {Number(sale.due_amount) > 0
                ? `${t('suppliers.dueShort')}: ${formatBDT(sale.due_amount)}`
                : t('purchases.paidFull')}
            </Badge>
          </DialogTitle>
          <DialogDescription>
            {shop.name} · {formatDhakaDateTime(sale.created_at, locale)}
            {sale.customerName ? ` · ${sale.customerName}` : ''}
          </DialogDescription>
        </DialogHeader>

        <div className="border-border divide-border divide-y rounded-xl border text-sm">
          {sale.items.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="truncate font-medium">
                  {item.product_name_snapshot}
                  {item.variant_name_snapshot !== 'Default'
                    ? ` (${item.variant_name_snapshot})`
                    : ''}
                </p>
                <p className="text-muted-foreground text-xs">
                  {formatQty(item.quantity)} × {formatBDT(item.unit_price)}
                  {Number(item.offer_discount) > 0
                    ? ` · ${t('sell.offerShort')} -${formatBDT(item.offer_discount)}`
                    : ''}
                  {Number(item.discount_amount) > 0
                    ? ` · ${t('sell.discountShort')} -${formatBDT(item.discount_amount)}`
                    : ''}
                </p>
              </div>
              <p className="shrink-0 font-semibold tabular-nums">{formatBDT(item.line_total)}</p>
            </div>
          ))}
        </div>

        <div className="bg-muted/30 space-y-1.5 rounded-xl border p-3.5 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('sell.subtotal')}</span>
            <span className="tabular-nums">{formatBDT(sale.subtotal)}</span>
          </div>
          {Number(sale.offer_discount_total) +
            Number(sale.line_discount_total) +
            Number(sale.bill_discount_amount) >
          0 ? (
            <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
              <span>{t('sell.totalDiscount')}</span>
              <span className="tabular-nums">
                -
                {formatBDT(
                  Number(sale.offer_discount_total) +
                    Number(sale.line_discount_total) +
                    Number(sale.bill_discount_amount),
                )}
              </span>
            </div>
          ) : null}
          {Number(sale.vat_amount) > 0 ? (
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t('sell.vat')} ({sale.vat_percent}%)
              </span>
              <span className="tabular-nums">{formatBDT(sale.vat_amount)}</span>
            </div>
          ) : null}
          <div className="border-border flex justify-between border-t pt-2 text-base font-bold">
            <span>{t('sell.grandTotal')}</span>
            <span className="tabular-nums">{formatBDT(sale.grand_total)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t('purchases.paidLabel')}</span>
            <span className="tabular-nums">{formatBDT(sale.paid_amount)}</span>
          </div>
          {Number(sale.due_amount) > 0 ? (
            <div className="flex justify-between font-semibold text-amber-700 dark:text-amber-400">
              <span>{t('suppliers.dueShort')}</span>
              <span className="tabular-nums">{formatBDT(sale.due_amount)}</span>
            </div>
          ) : null}
        </div>

        {/* Paper size & actions */}
        <div className="space-y-3">
          <div className="flex gap-2">
            {(['58mm', '80mm', 'a4'] as ReceiptPaperSize[]).map((sz) => (
              <Button
                key={sz}
                type="button"
                size="sm"
                variant={paperSize === sz ? 'default' : 'outline'}
                className="flex-1"
                onClick={() => setPaperSize(sz)}
              >
                {sz === 'a4' ? 'A4' : `Thermal ${sz}`}
              </Button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => printSaleReceipt(shop, sale, paperSize)}
            >
              <Printer className="size-4" aria-hidden="true" />
              <span>{t('sell.print')}</span>
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadSaleReceiptPdf(shop, sale, paperSize)}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t('sell.downloadPdf')}</span>
            </Button>
            <a
              href={buildSaleWhatsAppUrl(shop, sale)}
              target="_blank"
              rel="noopener noreferrer"
              className="border-input bg-background hover:bg-accent inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              <span>{t('purchases.whatsapp')}</span>
            </a>
            <Button type="button" variant="outline" onClick={() => void handleSharePdf()}>
              <Share2 className="size-4" aria-hidden="true" />
              <span>{t('sell.sharePdf')}</span>
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('common.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
