import * as React from 'react';
import { AlertCircle, CheckCircle2, Download, Upload } from 'lucide-react';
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
import { bulkImportProductsRpc } from '@/features/products/api';
import { downloadImportTemplate, parseAndValidateExcelFile } from '@/features/products/excel';
import type { ExcelPreviewRow } from '@/features/products/types';
import type { CustomFieldDefinitionRow, ShopRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT } from '@/lib/format';

interface ExcelImportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shop: ShopRow;
  customFields: CustomFieldDefinitionRow[];
  onImported: () => Promise<void>;
}

export function ExcelImportDialog({
  open,
  onOpenChange,
  shop,
  customFields,
  onImported,
}: ExcelImportDialogProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [rows, setRows] = React.useState<ExcelPreviewRow[]>([]);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [importing, setImporting] = React.useState(false);

  const errorCount = rows.filter((r) => r.errors.length > 0).length;
  const canImport = rows.length > 0 && errorCount === 0 && !importing;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setParseError(null);
    try {
      const parsed = await parseAndValidateExcelFile(file, customFields);
      if (parsed.length === 0) {
        setParseError(t('products.excelEmptyFile'));
        setRows([]);
        return;
      }
      setRows(parsed);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : t('products.excelParseError'));
      setRows([]);
    }
  };

  const handleImport = async () => {
    if (!canImport) return;
    setImporting(true);
    try {
      const importedCount = await bulkImportProductsRpc(shop.id, rows);
      showToast({
        title: t('products.excelImportSuccess', { count: importedCount }),
        variant: 'success',
      });
      setRows([]);
      await onImported();
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setImporting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setRows([]);
          setParseError(null);
        }
        onOpenChange(next);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Upload className="size-5" aria-hidden="true" />
            <span>{t('products.importExcelTitle')}</span>
          </DialogTitle>
          <DialogDescription>{t('products.importExcelSubtitle')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => void downloadImportTemplate(shop.name, shop.shop_type, customFields)}
            >
              <Download className="size-4" aria-hidden="true" />
              <span>{t('products.downloadTemplate')}</span>
            </Button>

            <label className="border-input bg-card hover:bg-accent inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium">
              <Upload className="size-4" aria-hidden="true" />
              <span>{t('products.chooseExcelFile')}</span>
              <input
                type="file"
                accept=".xlsx"
                className="sr-only"
                onChange={(e) => void handleFileChange(e)}
              />
            </label>
          </div>

          {parseError ? (
            <div
              role="alert"
              className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
            >
              {parseError}
            </div>
          ) : null}

          {rows.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">
                  {t('products.excelRowsFound', { count: rows.length })}
                </Badge>
                {errorCount > 0 ? (
                  <Badge variant="warning">
                    {t('products.excelErrorsCount', { count: errorCount })}
                  </Badge>
                ) : (
                  <Badge variant="success">{t('products.excelAllValid')}</Badge>
                )}
              </div>

              <div className="max-h-72 overflow-auto rounded-lg border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/60 sticky top-0">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">{t('products.name')}</th>
                      <th className="px-3 py-2">{t('products.retailPrice')}</th>
                      <th className="px-3 py-2">{t('products.stock')}</th>
                      <th className="px-3 py-2">{t('common.status')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {rows.map((row) => {
                      const hasErr = row.errors.length > 0;
                      return (
                        <tr key={row.rowNumber}>
                          <td className="text-muted-foreground px-3 py-2">{row.rowNumber}</td>
                          <td className="px-3 py-2 font-medium">
                            {row.data.name || '—'}
                            {row.data.variant_name !== 'Default'
                              ? ` (${row.data.variant_name})`
                              : ''}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {formatBDT(row.data.retail_price)}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{row.data.opening_stock}</td>
                          <td className="px-3 py-2">
                            {hasErr ? (
                              <span className="text-destructive flex items-start gap-1 text-xs">
                                <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
                                <span>{row.errors.join('; ')}</span>
                              </span>
                            ) : (
                              <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400" />
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button type="button" disabled={!canImport} onClick={() => void handleImport()}>
            {importing ? t('common.saving') : t('products.importAllButton', { count: rows.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
