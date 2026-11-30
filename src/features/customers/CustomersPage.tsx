import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Cake,
  CalendarClock,
  FileText,
  Megaphone,
  MessageCircle,
  Pencil,
  Plus,
  Search,
  Trash2,
  Wallet,
} from 'lucide-react';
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
import { useAuth } from '@/features/auth/AuthProvider';
import {
  collectCustomerPayment,
  createCustomer,
  createInstallmentPlan,
  fetchCustomerStatement,
  fetchInstallmentPlans,
  fetchWhatsappTemplates,
  payInstallmentRpc,
  softDeleteCustomer,
  updateCustomer,
  updateLoyaltySettings,
  updateWhatsappTemplate,
} from '@/features/customers/api';
import { downloadCustomerStatementPdf } from '@/features/customers/pdf';
import {
  buildWhatsAppLink,
  collectPaymentSchema,
  customerFormSchema,
  emiPlanSchema,
  getUpcomingBirthdays,
  renderWhatsAppTemplate,
  type CollectPaymentInput,
  type CollectPaymentValues,
  type CustomerFormInput,
  type CustomerFormValues,
  type EmiPlanInput,
  type EmiPlanValues,
} from '@/features/customers/schemas';
import { PAYMENT_METHODS } from '@/features/purchases/schemas';
import { fetchAppSettingsForPos, fetchCustomersWithDues } from '@/features/sell/api';
import type { CustomerWithDue } from '@/features/sell/types';
import { useShop } from '@/features/shops/ShopProvider';
import type { PaymentMethod, ShopRow, WhatsappTemplateRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import {
  formatBDPhoneDisplay,
  formatBDT,
  formatDhakaDate,
  formatQty,
  getDhakaISODate,
} from '@/lib/format';

type CustomerHubTab = 'directory' | 'reminders' | 'emi' | 'whatsapp' | 'templates';

function CustomerFormDialog({
  open,
  onOpenChange,
  editing,
  canSetCredit,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing: CustomerWithDue | null;
  canSetCredit: boolean;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const form = useForm<CustomerFormInput, unknown, CustomerFormValues>({
    resolver: zodResolver(customerFormSchema),
    defaultValues: {
      name: editing?.name ?? '',
      phone: editing?.phone ?? '',
      email: editing?.email ?? '',
      address: editing?.address ?? '',
      birthday: editing?.birthday ?? '',
      customer_type: editing?.customer_type ?? 'retail',
      credit_limit: editing ? Number(editing.credit_limit) : 0,
      notes: editing?.notes ?? '',
    },
  });

  const onSubmit = async (values: CustomerFormValues) => {
    try {
      if (editing) {
        await updateCustomer(editing.id, values, canSetCredit);
        showToast({ title: t('customers.updated'), variant: 'success' });
      } else {
        await createCustomer(values, canSetCredit);
        showToast({ title: t('customers.created'), variant: 'success' });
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
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{editing ? t('customers.editTitle') : t('customers.addTitle')}</DialogTitle>
          <DialogDescription>{t('sell.quickAddCustomerSubtitle')}</DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label>{t('sell.customerName')} *</Label>
            <Input {...form.register('name')} />
            {form.formState.errors.name ? (
              <p className="text-destructive text-sm">{form.formState.errors.name.message}</p>
            ) : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('suppliers.phone')}</Label>
              <Input placeholder="017XXXXXXXX" inputMode="tel" {...form.register('phone')} />
              {form.formState.errors.phone ? (
                <p className="text-destructive text-sm">{form.formState.errors.phone.message}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>{t('sell.priceTier')}</Label>
              <select
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                {...form.register('customer_type')}
              >
                <option value="retail">{t('products.retailShort')}</option>
                <option value="wholesale">{t('products.wholesaleShort')}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('customers.birthday')}</Label>
              <Input type="date" {...form.register('birthday')} />
            </div>
            {canSetCredit ? (
              <div className="space-y-1.5">
                <Label>{t('customers.creditLimit')}</Label>
                <Input type="number" min={0} step="0.01" {...form.register('credit_limit')} />
              </div>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label>{t('suppliers.address')}</Label>
            <Input {...form.register('address')} />
          </div>

          <div className="space-y-1.5">
            <Label>{t('suppliers.notes')}</Label>
            <Input {...form.register('notes')} />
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

function CollectDueDialog({
  shopId,
  customer,
  onClose,
  onCollected,
}: {
  shopId: string;
  customer: CustomerWithDue | null;
  onClose: () => void;
  onCollected: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const statementQuery = useQuery({
    queryKey: ['customer-statement', shopId, customer?.id],
    enabled: customer !== null,
    queryFn: () => fetchCustomerStatement(shopId, customer as CustomerWithDue),
  });

  const form = useForm<CollectPaymentInput, unknown, CollectPaymentValues>({
    resolver: zodResolver(collectPaymentSchema),
    defaultValues: {
      amount: customer ? Math.max(0, customer.shopDue) : 0,
      payment_method: 'cash',
      payment_date: getDhakaISODate(),
      sale_id: '',
      reference_no: '',
      note: '',
    },
  });

  if (!customer) return null;

  const onSubmit = async (values: CollectPaymentValues) => {
    try {
      await collectCustomerPayment(shopId, customer.id, values);
      showToast({ title: t('customers.dueCollected'), variant: 'success' });
      await onCollected();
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
          <DialogTitle>{t('customers.collectDueTitle', { name: customer.name })}</DialogTitle>
          <DialogDescription>
            {t('customers.shopDueLabel')}: <strong>{formatBDT(customer.shopDue)}</strong>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('customers.collectAmount')} *</Label>
              <Input type="number" min={0.01} step="0.01" {...form.register('amount')} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('purchases.date')} *</Label>
              <Input type="date" {...form.register('payment_date')} />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('purchases.paymentMethod')}</Label>
              <select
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
              <Label>{t('purchases.paymentReference')}</Label>
              <Input {...form.register('reference_no')} />
            </div>
          </div>

          {statementQuery.data && statementQuery.data.unpaidSales.length > 0 ? (
            <div className="space-y-1.5">
              <Label>{t('customers.againstInvoiceOptional')}</Label>
              <select
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                {...form.register('sale_id')}
              >
                <option value="">{t('customers.generalBalance')}</option>
                {statementQuery.data.unpaidSales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.invoice_number} ({formatBDT(s.due_amount)})
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label>{t('purchases.note')}</Label>
            <Input {...form.register('note')} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {form.formState.isSubmitting ? t('common.saving') : t('customers.collectNow')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function CustomerStatementDialog({
  shop,
  customer,
  templates,
  onClose,
}: {
  shop: ShopRow;
  customer: CustomerWithDue | null;
  templates: WhatsappTemplateRow[];
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const statementQuery = useQuery({
    queryKey: ['customer-statement', shop.id, customer?.id],
    enabled: customer !== null,
    queryFn: () => fetchCustomerStatement(shop.id, customer as CustomerWithDue),
  });

  if (!customer) return null;

  const stmtTpl = templates.find((tpl) => tpl.template_key === 'customer_statement');
  const waMsg = renderWhatsAppTemplate(
    stmtTpl,
    locale,
    {
      customer_name: customer.name,
      shop_name: shop.name,
      amount: formatBDT(customer.shopDue),
    },
    `Hello ${customer.name}, your due at ${shop.name} is ${formatBDT(customer.shopDue)}.`,
  );

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('suppliers.statementTitle', { name: customer.name })}</DialogTitle>
          <DialogDescription>
            {t('customers.shopDueLabel')}: <strong>{formatBDT(customer.shopDue)}</strong> ·{' '}
            {t('customers.totalDueAllShops')}: <strong>{formatBDT(customer.totalDue)}</strong>
            {customer.loyalty_points > 0 ? ` · ${customer.loyalty_points} pts` : ''}
          </DialogDescription>
        </DialogHeader>

        {statementQuery.isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : statementQuery.data ? (
          <div className="space-y-4">
            {statementQuery.data.favoriteItems.length > 0 ? (
              <div className="bg-muted/30 rounded-xl border p-3">
                <p className="text-muted-foreground mb-1.5 text-xs font-semibold uppercase">
                  {t('customers.favoriteItems')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {statementQuery.data.favoriteItems.map((fi) => (
                    <Badge key={fi.name} variant="secondary">
                      {fi.name} ({formatQty(fi.totalQty)})
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {statementQuery.data.repairJobs.length > 0 ? (
              <div className="bg-muted/30 space-y-1.5 rounded-xl border p-3">
                <p className="text-muted-foreground text-xs font-semibold uppercase">
                  {t('repairs.tabRepairs')}
                </p>
                <div className="space-y-1.5 text-xs">
                  {statementQuery.data.repairJobs.map((rj) => (
                    <div
                      key={rj.id}
                      className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold">{rj.job_number}</span>
                        {rj.bike_model ? ` · ${rj.bike_model}` : ''} · {rj.problem}
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{t(`repairs.status_${rj.status}`)}</Badge>
                        <span className="font-semibold tabular-nums">
                          {formatBDT(Number(rj.total_amount))}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {statementQuery.data.entries.length > 0 ? (
              <div className="max-h-80 overflow-x-auto overflow-y-auto rounded-lg border">
                <table className="w-full text-left text-sm">
                  <thead className="bg-muted/60 text-xs uppercase">
                    <tr>
                      <th className="px-3 py-2">{t('purchases.date')}</th>
                      <th className="px-3 py-2">{t('suppliers.reference')}</th>
                      <th className="px-3 py-2 text-right">{t('customers.billCol')}</th>
                      <th className="px-3 py-2 text-right">{t('customers.paidCol')}</th>
                      <th className="px-3 py-2 text-right">{t('suppliers.runningBalance')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-border divide-y">
                    {statementQuery.data.entries.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {formatDhakaDate(`${row.date}T00:00:00+06:00`, locale)}
                        </td>
                        <td className="px-3 py-2 font-mono text-xs">{row.reference}</td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {row.debit > 0 ? formatBDT(row.debit) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {row.credit > 0 ? formatBDT(row.credit) : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {formatBDT(row.runningBalance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-muted-foreground py-6 text-center text-sm">
                {t('suppliers.noTransactions')}
              </p>
            )}
          </div>
        ) : null}

        <DialogFooter>
          <a
            href={buildWhatsAppLink(customer.phone, waMsg)}
            target="_blank"
            rel="noopener noreferrer"
            className="border-input bg-background hover:bg-accent inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors"
          >
            <MessageCircle className="size-4" />
            <span>{t('purchases.whatsapp')}</span>
          </a>
          {statementQuery.data ? (
            <Button
              type="button"
              variant="outline"
              onClick={() => downloadCustomerStatementPdf(shop, statementQuery.data)}
            >
              <FileText className="size-4" />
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

export function CustomersPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { profile } = useAuth();
  const { activeShop } = useShop();
  const queryClient = useQueryClient();

  const locale = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const shopId = activeShop?.id ?? null;

  const [tab, setTab] = React.useState<CustomerHubTab>('directory');
  const [search, setSearch] = React.useState('');
  const [onlyWithDue, setOnlyWithDue] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<CustomerWithDue | null>(null);
  const [collecting, setCollecting] = React.useState<CustomerWithDue | null>(null);
  const [viewingStmt, setViewingStmt] = React.useState<CustomerWithDue | null>(null);
  const [emiOpen, setEmiOpen] = React.useState(false);
  const [broadcastMsg, setBroadcastMsg] = React.useState('');
  const [broadcastFilter, setBroadcastFilter] = React.useState<
    'all' | 'retail' | 'wholesale' | 'with_due'
  >('all');
  const [broadcastIndex, setBroadcastIndex] = React.useState(0);
  const [todayIso] = React.useState(() => getDhakaISODate());

  const customersQuery = useQuery({
    queryKey: ['shop-customers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchCustomersWithDues(shopId as string),
  });

  const templatesQuery = useQuery({
    queryKey: ['whatsapp-templates'],
    queryFn: fetchWhatsappTemplates,
  });

  const settingsQuery = useQuery({
    queryKey: ['app-settings-pos'],
    queryFn: fetchAppSettingsForPos,
  });

  const customers = React.useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const templates = React.useMemo(() => templatesQuery.data ?? [], [templatesQuery.data]);

  const emiQuery = useQuery({
    queryKey: ['shop-emi-plans', shopId, customers.length],
    enabled: shopId !== null && customersQuery.data !== undefined,
    queryFn: () => fetchInstallmentPlans(shopId as string, customers),
  });

  const emiForm = useForm<EmiPlanInput, unknown, EmiPlanValues>({
    resolver: zodResolver(emiPlanSchema),
    defaultValues: {
      customer_id: '',
      total_amount: 0,
      down_payment: 0,
      num_installments: 3,
      frequency: 'monthly',
      start_date: todayIso,
      note: '',
    },
  });

  const [loyaltyEnabled, setLoyaltyEnabled] = React.useState(false);
  const [loyaltyEarn, setLoyaltyEarn] = React.useState('1');
  const [loyaltyVal, setLoyaltyVal] = React.useState('1');
  const [loyaltyLoaded, setLoyaltyLoaded] = React.useState(false);

  if (settingsQuery.data && !loyaltyLoaded) {
    setLoyaltyLoaded(true);
    setLoyaltyEnabled(Boolean(settingsQuery.data.loyalty_enabled));
    setLoyaltyEarn(String(settingsQuery.data.loyalty_earn_per_100 ?? 1));
    setLoyaltyVal(String(settingsQuery.data.loyalty_point_value ?? 1));
  }

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-customers', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-sales', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['customer-statement'] }),
      queryClient.invalidateQueries({ queryKey: ['shop-emi-plans', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['whatsapp-templates'] }),
      queryClient.invalidateQueries({ queryKey: ['app-settings-pos'] }),
    ]);
  };

  const filteredCustomers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (onlyWithDue && c.shopDue <= 0 && c.totalDue <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.phone ?? '').toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, onlyWithDue]);

  const dueCustomers = React.useMemo(
    () => customers.filter((c) => c.shopDue > 0).sort((a, b) => b.shopDue - a.shopDue),
    [customers],
  );

  const upcomingBirthdays = React.useMemo(
    () => getUpcomingBirthdays(customers, 30, todayIso),
    [customers, todayIso],
  );

  const broadcastTargets = React.useMemo(
    () =>
      customers.filter((c) => {
        if (!c.phone) return false;
        if (broadcastFilter === 'retail') return c.customer_type === 'retail';
        if (broadcastFilter === 'wholesale') return c.customer_type === 'wholesale';
        if (broadcastFilter === 'with_due') return c.shopDue > 0;
        return true;
      }),
    [customers, broadcastFilter],
  );

  const currentBroadcastTarget = broadcastTargets[broadcastIndex] ?? null;

  const onCreateEmi = async (values: EmiPlanValues) => {
    if (!shopId) return;
    try {
      await createInstallmentPlan(shopId, values);
      showToast({ title: t('customers.emiCreated'), variant: 'success' });
      setEmiOpen(false);
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handlePayInstallment = async (installmentId: string, remaining: number) => {
    if (!shopId) return;
    try {
      await payInstallmentRpc({
        shopId,
        installmentId,
        amount: remaining,
        paymentMethod: 'cash' as PaymentMethod,
      });
      showToast({ title: t('customers.installmentPaid'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  if (!activeShop) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <p className="text-muted-foreground">{t('home.noShopAssigned')}</p>
        </CardContent>
      </Card>
    );
  }

  const tabs: CustomerHubTab[] = isOwner
    ? ['directory', 'reminders', 'emi', 'whatsapp', 'templates']
    : ['directory', 'reminders', 'emi', 'whatsapp'];

  const dueTpl = templates.find((x) => x.template_key === 'due_reminder');
  const bdayTpl = templates.find((x) => x.template_key === 'birthday_wish');
  const emiTpl = templates.find((x) => x.template_key === 'installment_reminder');
  const offerTpl = templates.find((x) => x.template_key === 'offer_broadcast');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.customers')}</h1>
          <p className="text-muted-foreground text-sm">{activeShop.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={tab === k ? 'default' : 'outline'}
              onClick={() => setTab(k)}
            >
              {t(`customers.tab_${k}`)}
            </Button>
          ))}
        </div>
      </div>

      {/* Directory Tab */}
      {tab === 'directory' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('customers.searchPlaceholder')}
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant={onlyWithDue ? 'default' : 'outline'}
                onClick={() => setOnlyWithDue((prev) => !prev)}
              >
                <Wallet className="size-4" aria-hidden="true" />
                <span>
                  {t('customers.filterHasDue')} ({dueCustomers.length})
                </span>
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="size-4" />
                <span>{t('customers.addCustomer')}</span>
              </Button>
            </div>
          </div>

          {customersQuery.isLoading ? (
            <Skeleton className="h-28 w-full rounded-xl" />
          ) : filteredCustomers.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="font-semibold">{t('customers.emptyTitle')}</p>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredCustomers.map((c) => (
                <Card key={c.id}>
                  <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold">{c.name}</p>
                        <Badge variant="secondary">
                          {c.customer_type === 'wholesale'
                            ? t('products.wholesaleShort')
                            : t('products.retailShort')}
                        </Badge>
                        {c.shopDue > 0 ? (
                          <Badge variant="warning">
                            {t('customers.shopDueLabel')}: {formatBDT(c.shopDue)}
                          </Badge>
                        ) : (
                          <Badge variant="success">{t('customers.noDueBadge')}</Badge>
                        )}
                        {c.totalDue > 0 && Math.abs(c.totalDue - c.shopDue) > 0.005 ? (
                          <Badge variant="outline">
                            {t('customers.totalDueAllShops')}: {formatBDT(c.totalDue)}
                          </Badge>
                        ) : null}
                        {c.loyalty_points > 0 ? (
                          <Badge variant="outline">{c.loyalty_points} pts</Badge>
                        ) : null}
                      </div>
                      <p className="text-muted-foreground text-xs break-words sm:text-sm">
                        {[c.phone ? formatBDPhoneDisplay(c.phone) : null, c.address || null]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {c.shopDue > 0 ? (
                        <Button type="button" size="sm" onClick={() => setCollecting(c)}>
                          <Wallet className="size-4" />
                          <span>{t('customers.collectDue')}</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setViewingStmt(c)}
                      >
                        <FileText className="size-4" />
                        <span>{t('suppliers.statement')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={() => {
                          setEditing(c);
                          setFormOpen(true);
                        }}
                        aria-label={t('common.edit')}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      {isOwner ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            void softDeleteCustomer(c.id)
                              .then(() => {
                                showToast({ title: t('customers.deleted'), variant: 'success' });
                                return refreshAll();
                              })
                              .catch((err) =>
                                showToast({
                                  title: t('common.errorTitle'),
                                  description: mapDatabaseError(err, t),
                                  variant: 'error',
                                }),
                              )
                          }
                          aria-label={t('common.delete')}
                        >
                          <Trash2 className="text-destructive size-4" />
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* Due Reminders Tab */}
      {tab === 'reminders' ? (
        <div className="space-y-3">
          {dueCustomers.length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="font-semibold">{t('customers.noDues')}</p>
              </CardContent>
            </Card>
          ) : (
            dueCustomers.map((c) => {
              const msg = renderWhatsAppTemplate(
                dueTpl,
                locale,
                { customer_name: c.name, shop_name: activeShop.name, amount: formatBDT(c.shopDue) },
                `Reminder from ${activeShop.name}: due ${formatBDT(c.shopDue)}`,
              );
              return (
                <Card key={c.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="font-semibold">{c.name}</p>
                      <p className="text-muted-foreground text-xs">
                        {c.phone ? formatBDPhoneDisplay(c.phone) : '—'} ·{' '}
                        <strong className="text-amber-700 dark:text-amber-400">
                          {formatBDT(c.shopDue)}
                        </strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setCollecting(c)}
                      >
                        <Wallet className="size-4" />
                        <span>{t('customers.collectDue')}</span>
                      </Button>
                      <a
                        href={buildWhatsAppLink(c.phone, msg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-primary text-primary-foreground inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium"
                      >
                        <MessageCircle className="size-4" />
                        <span>{t('customers.sendReminder')}</span>
                      </a>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : null}

      {/* Installments (EMI) Tab */}
      {tab === 'emi' ? (
        <div className="space-y-4">
          {canManage ? (
            <div className="flex justify-end">
              <Button
                type="button"
                disabled={customers.length === 0}
                onClick={() => {
                  emiForm.reset({
                    customer_id: customers[0]?.id ?? '',
                    total_amount: 0,
                    down_payment: 0,
                    num_installments: 3,
                    frequency: 'monthly',
                    start_date: todayIso,
                    note: '',
                  });
                  setEmiOpen(true);
                }}
              >
                <Plus className="size-4" />
                <span>{t('customers.newEmiPlan')}</span>
              </Button>
            </div>
          ) : null}

          {(emiQuery.data ?? []).length === 0 ? (
            <Card>
              <CardContent className="py-12 text-center">
                <p className="font-semibold">{t('customers.noEmiPlans')}</p>
              </CardContent>
            </Card>
          ) : (
            (emiQuery.data ?? []).map((plan) => (
              <Card key={plan.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold">
                        <span className="font-mono text-xs">{plan.plan_number}</span> ·{' '}
                        {plan.customerName}
                      </p>
                      <p className="text-muted-foreground text-xs">
                        {t('sell.grandTotal')}: {formatBDT(plan.total_amount)} ·{' '}
                        {t('customers.downPayment')}: {formatBDT(plan.down_payment)} ·{' '}
                        {plan.num_installments} × {formatBDT(plan.installment_amount)}
                      </p>
                    </div>
                    <Badge variant={plan.status === 'completed' ? 'success' : 'default'}>
                      {plan.status}
                    </Badge>
                  </div>

                  <div className="divide-border divide-y rounded-lg border text-sm">
                    {plan.installments.map((inst) => {
                      const rem =
                        Math.round((Number(inst.amount_due) - Number(inst.amount_paid)) * 100) /
                        100;
                      const overdue = inst.status !== 'paid' && inst.due_date < todayIso;
                      const emiMsg = renderWhatsAppTemplate(
                        emiTpl,
                        locale,
                        {
                          customer_name: plan.customerName,
                          installment_no: String(inst.installment_no),
                          amount: formatBDT(rem),
                          shop_name: activeShop.name,
                          due_date: inst.due_date,
                        },
                        `Installment #${inst.installment_no} of ${formatBDT(rem)} due ${inst.due_date}`,
                      );
                      return (
                        <div
                          key={inst.id}
                          className="flex flex-wrap items-center justify-between gap-2 p-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <CalendarClock className="text-muted-foreground size-4" />
                            <span>
                              #{inst.installment_no} ·{' '}
                              {formatDhakaDate(`${inst.due_date}T00:00:00+06:00`, locale)}
                            </span>
                            <Badge
                              variant={
                                inst.status === 'paid'
                                  ? 'success'
                                  : overdue
                                    ? 'destructive'
                                    : 'warning'
                              }
                            >
                              {inst.status === 'paid'
                                ? t('purchases.paidFull')
                                : overdue
                                  ? t('customers.overdue')
                                  : formatBDT(rem)}
                            </Badge>
                          </div>
                          {inst.status !== 'paid' ? (
                            <div className="flex gap-1.5">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handlePayInstallment(inst.id, rem)}
                              >
                                {t('customers.markPaid')}
                              </Button>
                              <a
                                href={buildWhatsAppLink(plan.customerPhone, emiMsg)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="border-input bg-background hover:bg-accent inline-flex min-h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
                              >
                                <MessageCircle className="size-3.5" />
                                <span>WA</span>
                              </a>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : null}

      {/* Birthdays & Broadcast Tab */}
      {tab === 'whatsapp' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardContent className="space-y-3 p-4">
              <div className="flex items-center gap-2">
                <Cake className="text-primary size-5" />
                <h2 className="text-base font-semibold">{t('customers.upcomingBirthdays')}</h2>
              </div>
              {upcomingBirthdays.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">
                  {t('customers.noBirthdays')}
                </p>
              ) : (
                upcomingBirthdays.map(({ customer, daysUntil, isToday }) => {
                  const msg = renderWhatsAppTemplate(
                    bdayTpl,
                    locale,
                    { customer_name: customer.name, shop_name: activeShop.name },
                    `Happy Birthday ${customer.name} from ${activeShop.name}!`,
                  );
                  return (
                    <div
                      key={customer.id}
                      className="border-border flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold break-words">{customer.name}</p>
                        <p className="text-muted-foreground text-xs">
                          {isToday
                            ? t('customers.birthdayToday')
                            : t('customers.birthdayInDays', { days: daysUntil })}
                        </p>
                      </div>
                      <a
                        href={buildWhatsAppLink(customer.phone, msg)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-primary text-primary-foreground inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
                      >
                        <MessageCircle className="size-4" />
                        <span>{t('customers.sendWish')}</span>
                      </a>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-4 p-4">
              <div className="flex items-center gap-2">
                <Megaphone className="text-primary size-5" />
                <div>
                  <h2 className="text-base font-semibold">{t('customers.offerBroadcast')}</h2>
                  <p className="text-muted-foreground text-xs">
                    {t('customers.broadcastHonestNote')}
                  </p>
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t('customers.audience')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  value={broadcastFilter}
                  onChange={(e) => {
                    setBroadcastFilter(
                      e.target.value as 'all' | 'retail' | 'wholesale' | 'with_due',
                    );
                    setBroadcastIndex(0);
                  }}
                >
                  <option value="all">{t('customers.audienceAll')}</option>
                  <option value="retail">{t('products.retailShort')}</option>
                  <option value="wholesale">{t('products.wholesaleShort')}</option>
                  <option value="with_due">{t('customers.audienceWithDue')}</option>
                </select>
              </div>

              <div className="space-y-2">
                <Label>{t('customers.offerMessage')}</Label>
                <Input
                  value={broadcastMsg}
                  onChange={(e) => setBroadcastMsg(e.target.value)}
                  placeholder={t('customers.offerMessagePlaceholder')}
                />
              </div>

              {currentBroadcastTarget ? (
                <div className="bg-muted/30 space-y-3 rounded-xl border p-3.5">
                  <p className="text-xs font-medium">
                    {broadcastIndex + 1} / {broadcastTargets.length}:{' '}
                    <strong>{currentBroadcastTarget.name}</strong> (
                    {formatBDPhoneDisplay(currentBroadcastTarget.phone ?? '')})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={buildWhatsAppLink(
                        currentBroadcastTarget.phone,
                        renderWhatsAppTemplate(
                          offerTpl,
                          locale,
                          { shop_name: activeShop.name, message: broadcastMsg },
                          `${activeShop.name}: ${broadcastMsg}`,
                        ),
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-primary text-primary-foreground inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium"
                    >
                      <MessageCircle className="size-4" />
                      <span>{t('customers.openWhatsapp')}</span>
                    </a>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() =>
                        setBroadcastIndex((i) => (i + 1 < broadcastTargets.length ? i + 1 : 0))
                      }
                    >
                      {t('products.nextPage')}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-muted-foreground text-sm">{t('customers.noPhoneTargets')}</p>
              )}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Owner-Only Templates & Loyalty Tab */}
      {tab === 'templates' && isOwner ? (
        <div className="space-y-6">
          <Card>
            <CardContent className="space-y-4 p-4">
              <h2 className="text-base font-semibold">{t('customers.loyaltySettings')}</h2>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={loyaltyEnabled}
                  onChange={(e) => setLoyaltyEnabled(e.target.checked)}
                />
                <span>{t('customers.enableLoyalty')}</span>
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>{t('customers.pointsPer100')}</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.5"
                    value={loyaltyEarn}
                    onChange={(e) => setLoyaltyEarn(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{t('customers.bdtPerPoint')}</Label>
                  <Input
                    type="number"
                    min={0.1}
                    step="0.1"
                    value={loyaltyVal}
                    onChange={(e) => setLoyaltyVal(e.target.value)}
                  />
                </div>
              </div>
              <Button
                type="button"
                onClick={() =>
                  void updateLoyaltySettings(
                    loyaltyEnabled,
                    Number(loyaltyEarn) || 1,
                    Number(loyaltyVal) || 1,
                  )
                    .then(() => {
                      showToast({ title: t('customers.loyaltySaved'), variant: 'success' });
                      return refreshAll();
                    })
                    .catch((err) =>
                      showToast({
                        title: t('common.errorTitle'),
                        description: mapDatabaseError(err, t),
                        variant: 'error',
                      }),
                    )
                }
              >
                {t('common.save')}
              </Button>
            </CardContent>
          </Card>

          <div className="space-y-3">
            <h2 className="text-base font-semibold">{t('customers.whatsappTemplates')}</h2>
            {templates.map((tpl) => (
              <TemplateEditorCard key={tpl.id} template={tpl} onSaved={refreshAll} />
            ))}
          </div>
        </div>
      ) : null}

      <CustomerFormDialog
        key={`${editing?.id ?? 'new'}-${formOpen ? 'open' : 'closed'}`}
        open={formOpen}
        onOpenChange={setFormOpen}
        editing={editing}
        canSetCredit={canManage}
        onSaved={refreshAll}
      />

      <CollectDueDialog
        key={collecting?.id ?? 'none'}
        shopId={activeShop.id}
        customer={collecting}
        onClose={() => setCollecting(null)}
        onCollected={refreshAll}
      />

      <CustomerStatementDialog
        key={viewingStmt?.id ?? 'none'}
        shop={activeShop}
        customer={viewingStmt}
        templates={templates}
        onClose={() => setViewingStmt(null)}
      />

      <Dialog open={emiOpen} onOpenChange={setEmiOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('customers.newEmiPlan')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={emiForm.handleSubmit(onCreateEmi)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <Label>{t('sell.customer')} *</Label>
              <select
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                {...emiForm.register('customer_id')}
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('sell.grandTotal')} *</Label>
                <Input type="number" min={1} step="0.01" {...emiForm.register('total_amount')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('customers.downPayment')}</Label>
                <Input type="number" min={0} step="0.01" {...emiForm.register('down_payment')} />
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>{t('customers.installmentsCount')}</Label>
                <Input type="number" min={1} max={60} {...emiForm.register('num_installments')} />
              </div>
              <div className="space-y-1.5">
                <Label>{t('customers.frequency')}</Label>
                <select
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                  {...emiForm.register('frequency')}
                >
                  <option value="monthly">{t('customers.monthly')}</option>
                  <option value="weekly">{t('customers.weekly')}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('customers.startDate')}</Label>
                <Input type="date" {...emiForm.register('start_date')} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEmiOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={emiForm.formState.isSubmitting}>
                {t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TemplateEditorCard({
  template,
  onSaved,
}: {
  template: WhatsappTemplateRow;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [en, setEn] = React.useState(template.body_en);
  const [bn, setBn] = React.useState(template.body_bn);
  const [saving, setSaving] = React.useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateWhatsappTemplate(template.id, en, bn);
      showToast({ title: t('customers.templateSaved'), variant: 'success' });
      await onSaved();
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

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold">{template.title}</p>
          <Button type="button" size="sm" disabled={saving} onClick={() => void handleSave()}>
            {saving ? t('common.saving') : t('common.save')}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label className="text-xs">English</Label>
            <Input value={en} onChange={(e) => setEn(e.target.value)} />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">বাংলা</Label>
            <Input value={bn} onChange={(e) => setBn(e.target.value)} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
