import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { FileText, MessageCircle, Pencil, Plus, Search, Trash2, Wallet } from 'lucide-react';
import { useForm } from 'react-hook-form';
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
import {
  createSupplier,
  fetchSupplierStatement,
  paySupplier,
  softDeleteSupplier,
  updateSupplier,
} from '@/features/purchases/api';
import { downloadSupplierStatementPdf } from '@/features/purchases/pdf';
import {
  buildSupplierDueWhatsAppUrl,
  PAYMENT_METHODS,
  supplierFormSchema,
  supplierPaymentSchema,
  type SupplierFormInput,
  type SupplierFormValues,
  type SupplierPaymentFormInput,
  type SupplierPaymentFormValues,
} from '@/features/purchases/schemas';
import type { ShopRow, SupplierRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDPhoneDisplay, formatBDT, formatDhakaDate, getDhakaISODate } from '@/lib/format';

interface SuppliersTabProps {
  shop: ShopRow;
  suppliers: SupplierRow[];
  isLoading: boolean;
  isOwner: boolean;
  onChanged: () => Promise<void>;
}

function SupplierFormDialog({
  open,
  onOpenChange,
  shopId,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shopId: string;
  editing: SupplierRow | null;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const form = useForm<SupplierFormInput, unknown, SupplierFormValues>({
    resolver: zodResolver(supplierFormSchema),
    defaultValues: {
      name: editing?.name ?? '',
      phone: editing?.phone ?? '',
      address: editing?.address ?? '',
      notes: editing?.notes ?? '',
    },
  });

  const onSubmit = async (values: SupplierFormValues) => {
    try {
      if (editing) {
        await updateSupplier(editing.id, values);
        showToast({ title: t('suppliers.updateSuccess'), variant: 'success' });
      } else {
        await createSupplier(shopId, values);
        showToast({ title: t('suppliers.createSuccess'), variant: 'success' });
      }
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{editing ? t('suppliers.editTitle') : t('suppliers.addTitle')}</DialogTitle>
          <DialogDescription>{t('suppliers.formSubtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="sup-name">{t('suppliers.name')} *</Label>
            <Input
              id="sup-name"
              placeholder={t('suppliers.namePlaceholder')}
              {...form.register('name')}
            />
            {form.formState.errors.name ? (
              <p className="text-destructive text-sm">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sup-phone">{t('suppliers.phone')}</Label>
            <Input
              id="sup-phone"
              placeholder="017XXXXXXXX"
              inputMode="tel"
              {...form.register('phone')}
            />
            {form.formState.errors.phone ? (
              <p className="text-destructive text-sm">{form.formState.errors.phone.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sup-address">{t('suppliers.address')}</Label>
            <Input
              id="sup-address"
              placeholder={t('suppliers.addressPlaceholder')}
              {...form.register('address')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="sup-notes">{t('suppliers.notes')}</Label>
            <Input
              id="sup-notes"
              placeholder={t('suppliers.notesPlaceholder')}
              {...form.register('notes')}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('common.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaySupplierDialog({
  supplier,
  onClose,
  shopId,
  isOwner,
  onPaid,
}: {
  supplier: SupplierRow | null;
  onClose: () => void;
  shopId: string;
  isOwner: boolean;
  onPaid: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [allowOverride, setAllowOverride] = React.useState(false);

  const form = useForm<SupplierPaymentFormInput, unknown, SupplierPaymentFormValues>({
    resolver: zodResolver(supplierPaymentSchema),
    defaultValues: {
      amount: supplier ? Number(supplier.balance) : 0,
      payment_method: 'cash',
      payment_date: getDhakaISODate(),
      reference_no: '',
      note: '',
    },
  });

  if (!supplier) return null;

  const onSubmit = async (values: SupplierPaymentFormValues) => {
    try {
      await paySupplier(shopId, supplier.id, values, null, isOwner && allowOverride);
      showToast({ title: t('suppliers.paymentSuccess'), variant: 'success' });
      await onPaid();
      onClose();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('suppliers.payTitle', { name: supplier.name })}</DialogTitle>
          <DialogDescription>
            {t('suppliers.currentDueLabel')}: <strong>{formatBDT(supplier.balance)}</strong>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount">{t('suppliers.payAmount')} *</Label>
              <Input
                id="pay-amount"
                type="number"
                min={0.01}
                step="0.01"
                {...form.register('amount')}
              />
              {form.formState.errors.amount ? (
                <p className="text-destructive text-sm">{form.formState.errors.amount.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-date">{t('purchases.date')} *</Label>
              <Input id="pay-date" type="date" {...form.register('payment_date')} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-method">{t('purchases.paymentMethod')}</Label>
              <select
                id="pay-method"
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                {...form.register('payment_method')}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {t(`purchases.method_${m}`)}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">{t('purchases.paymentReference')}</Label>
              <Input
                id="pay-ref"
                placeholder={t('purchases.referencePlaceholder')}
                {...form.register('reference_no')}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-note">{t('purchases.note')}</Label>
            <Input id="pay-note" {...form.register('note')} />
          </div>

          {isOwner ? (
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
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('suppliers.recordPayment')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SupplierStatementDialog({
  shop,
  supplier,
  onClose,
}: {
  shop: ShopRow;
  supplier: SupplierRow | null;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const statementQuery = useQuery({
    queryKey: ['supplier-statement', shop.id, supplier?.id],
    enabled: supplier !== null,
    queryFn: () => fetchSupplierStatement(shop.id, supplier as SupplierRow),
  });

  if (!supplier) return null;

  const currentBal = Number(supplier.balance);

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('suppliers.statementTitle', { name: supplier.name })}</DialogTitle>
          <DialogDescription>
            {currentBal < 0 ? (
              <strong className="text-emerald-700 dark:text-emerald-400">
                {t('suppliers.supplierOwesYou', { amount: formatBDT(Math.abs(currentBal)) })}
              </strong>
            ) : (
              <>
                {t('suppliers.currentDueLabel')}: <strong>{formatBDT(currentBal)}</strong>
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        {statementQuery.isLoading ? (
          <div className="space-y-2">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : statementQuery.data && statementQuery.data.entries.length > 0 ? (
          <div className="max-h-96 overflow-x-auto overflow-y-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/60 text-xs uppercase">
                <tr>
                  <th className="px-3 py-2">{t('purchases.date')}</th>
                  <th className="px-3 py-2">{t('suppliers.entryType')}</th>
                  <th className="px-3 py-2">{t('suppliers.reference')}</th>
                  <th className="px-3 py-2 text-right">{t('suppliers.debit')}</th>
                  <th className="px-3 py-2 text-right">{t('suppliers.credit')}</th>
                  <th className="px-3 py-2 text-right">{t('suppliers.runningBalance')}</th>
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {statementQuery.data.entries.map((row) => (
                  <tr key={row.id}>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatDhakaDate(`${row.date}T00:00:00+06:00`, locale)}
                    </td>
                    <td className="px-3 py-2">
                      <Badge
                        variant={
                          row.type === 'purchase'
                            ? 'secondary'
                            : row.type === 'payment'
                              ? 'success'
                              : 'warning'
                        }
                      >
                        {t(`suppliers.type_${row.type}`)}
                      </Badge>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{row.reference}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.debit > 0 ? formatBDT(row.debit) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {row.credit > 0 ? formatBDT(row.credit) : '—'}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold tabular-nums">
                      {row.runningBalance < 0 ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {t('suppliers.creditShort')}: {formatBDT(Math.abs(row.runningBalance))}
                        </span>
                      ) : (
                        formatBDT(row.runningBalance)
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-muted-foreground py-8 text-center text-sm">
            {t('suppliers.noTransactions')}
          </p>
        )}

        <DialogFooter>
          <a
            href={buildSupplierDueWhatsAppUrl(shop.name, supplier)}
            target="_blank"
            rel="noopener noreferrer"
            className="border-input bg-background hover:bg-accent inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium transition-colors"
          >
            <MessageCircle className="size-4" aria-hidden="true" />
            <span>{t('purchases.whatsapp')}</span>
          </a>
          {statementQuery.data ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadSupplierStatementPdf(shop, statementQuery.data)}
            >
              <FileText className="size-4" aria-hidden="true" />
              <span>{t('suppliers.downloadPdf')}</span>
            </Button>
          ) : null}
          <Button type="button" onClick={onClose}>
            {t('common.done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function SuppliersTab({
  shop,
  suppliers,
  isLoading,
  isOwner,
  onChanged,
}: SuppliersTabProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [search, setSearch] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<SupplierRow | null>(null);
  const [paying, setPaying] = React.useState<SupplierRow | null>(null);
  const [statementSupplier, setStatementSupplier] = React.useState<SupplierRow | null>(null);
  const [deleting, setDeleting] = React.useState<SupplierRow | null>(null);
  const [busyDelete, setBusyDelete] = React.useState(false);

  const totalDue = React.useMemo(
    () => suppliers.reduce((sum, s) => sum + Math.max(0, Number(s.balance)), 0),
    [suppliers],
  );

  const totalCredit = React.useMemo(
    () => suppliers.reduce((sum, s) => sum + Math.max(0, -Number(s.balance)), 0),
    [suppliers],
  );

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return suppliers;
    return suppliers.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.phone ?? '').toLowerCase().includes(q) ||
        s.address.toLowerCase().includes(q),
    );
  }, [suppliers, search]);

  const handleConfirmDelete = async () => {
    if (!deleting) return;
    setBusyDelete(true);
    try {
      await softDeleteSupplier(deleting.id);
      showToast({ title: t('suppliers.deleteSuccess'), variant: 'success' });
      setDeleting(null);
      await onChanged();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusyDelete(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs font-medium uppercase">
              {t('suppliers.totalSuppliers')}
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums">{suppliers.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-muted-foreground text-xs font-medium uppercase">
              {t('suppliers.totalDue')}
            </p>
            <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
              {formatBDT(totalDue)}
            </p>
            {totalCredit > 0 ? (
              <p className="mt-1 text-xs font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
                {t('suppliers.supplierOwesYou', { amount: formatBDT(totalCredit) })}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('suppliers.searchPlaceholder')}
            className="pl-10"
          />
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          <Plus className="size-4" aria-hidden="true" />
          <span>{t('suppliers.addSupplier')}</span>
        </Button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="font-semibold">{t('suppliers.emptyTitle')}</p>
            <p className="text-muted-foreground mt-1 text-sm">{t('suppliers.emptySubtitle')}</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((supplier) => {
            const bal = Number(supplier.balance);
            const hasDue = bal > 0;
            const hasCredit = bal < 0;
            return (
              <Card key={supplier.id}>
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold">{supplier.name}</p>
                      <Badge variant={hasDue ? 'warning' : hasCredit ? 'default' : 'success'}>
                        {hasDue
                          ? `${t('suppliers.dueShort')}: ${formatBDT(bal)}`
                          : hasCredit
                            ? t('suppliers.supplierOwesYou', { amount: formatBDT(Math.abs(bal)) })
                            : t('suppliers.settled')}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      {[
                        supplier.phone ? formatBDPhoneDisplay(supplier.phone) : null,
                        supplier.address || null,
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasDue ? (
                      <Button type="button" size="sm" onClick={() => setPaying(supplier)}>
                        <Wallet className="size-4" aria-hidden="true" />
                        <span>{t('suppliers.payDue')}</span>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setStatementSupplier(supplier)}
                    >
                      <FileText className="size-4" aria-hidden="true" />
                      <span>{t('suppliers.statement')}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => {
                        setEditing(supplier);
                        setFormOpen(true);
                      }}
                      aria-label={t('common.edit')}
                    >
                      <Pencil className="size-4" aria-hidden="true" />
                    </Button>
                    {isOwner ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setDeleting(supplier)}
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="text-destructive size-4" aria-hidden="true" />
                      </Button>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <SupplierFormDialog
        key={`${editing?.id ?? 'new'}-${formOpen ? 'open' : 'closed'}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        shopId={shop.id}
        editing={editing}
        onSaved={onChanged}
      />

      <PaySupplierDialog
        key={paying?.id ?? 'none'}
        supplier={paying}
        onClose={() => setPaying(null)}
        shopId={shop.id}
        isOwner={isOwner}
        onPaid={onChanged}
      />

      <SupplierStatementDialog
        key={statementSupplier?.id ?? 'none'}
        shop={shop}
        supplier={statementSupplier}
        onClose={() => setStatementSupplier(null)}
      />

      <Dialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('suppliers.deleteConfirmTitle')}</DialogTitle>
            <DialogDescription>
              {t('suppliers.deleteConfirmDesc', { name: deleting?.name ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDeleting(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busyDelete}
              onClick={() => void handleConfirmDelete()}
            >
              {busyDelete ? t('common.saving') : t('common.delete')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
