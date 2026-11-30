import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  Cake,
  CalendarClock,
  DatabaseBackup,
  Package,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/AuthProvider';
import { getUpcomingBirthdays } from '@/features/customers/schemas';
import { fetchProfitSummary } from '@/features/money/api';
import {
  fetchProductsForShop,
  fetchShopCatalogMeta,
  fetchStockSummary,
} from '@/features/products/api';
import { buildVariantPickerOptions, fetchExpiringBatches } from '@/features/purchases/api';
import { fetchCustomersWithDues, fetchSalesWithDetails } from '@/features/sell/api';
import { isBackupOverdue } from '@/features/settings/backup';
import { useShop } from '@/features/shops/ShopProvider';
import { formatBDT, formatDhakaDateTime, getDhakaISODate } from '@/lib/format';

export function HomePage() {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const { activeShop, loading } = useShop();

  const locale = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const shopId = activeShop?.id ?? null;
  const [todayIso] = React.useState(() => getDhakaISODate());
  const [backupReminderDue] = React.useState(() => isBackupOverdue(Date.now()));

  const summaryQuery = useQuery({
    queryKey: ['shop-stock-summary', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchStockSummary(shopId),
  });

  const customersQuery = useQuery({
    queryKey: ['shop-customers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchCustomersWithDues(shopId as string),
  });

  const salesQuery = useQuery({
    queryKey: ['shop-sales', shopId, customersQuery.data?.length ?? 0],
    enabled: shopId !== null && customersQuery.data !== undefined,
    queryFn: () => fetchSalesWithDetails(shopId as string, customersQuery.data ?? []),
  });

  const profitTodayQuery = useQuery({
    queryKey: ['profit-today', shopId, todayIso],
    enabled: shopId !== null && canManage,
    queryFn: () => fetchProfitSummary(shopId, todayIso, todayIso),
  });

  const metaQuery = useQuery({
    queryKey: ['shop-catalog-meta', shopId],
    enabled: shopId !== null && canManage,
    queryFn: () => fetchShopCatalogMeta(shopId as string),
  });

  const productsQuery = useQuery({
    queryKey: ['shop-products', shopId, canManage],
    enabled: shopId !== null && canManage && metaQuery.data !== undefined,
    queryFn: () =>
      metaQuery.data ? fetchProductsForShop(shopId as string, canManage, metaQuery.data) : [],
  });

  const variants = React.useMemo(
    () => buildVariantPickerOptions(productsQuery.data ?? []),
    [productsQuery.data],
  );

  const expiringQuery = useQuery({
    queryKey: ['shop-expiring-batches', shopId, variants.length],
    enabled: shopId !== null && canManage && productsQuery.data !== undefined,
    queryFn: () => fetchExpiringBatches(shopId as string, variants, 30),
  });

  const todaySales = React.useMemo(
    () => (salesQuery.data ?? []).filter((s) => s.sale_date === todayIso),
    [salesQuery.data, todayIso],
  );
  const todaySalesTotal = React.useMemo(
    () => todaySales.reduce((sum, s) => sum + Number(s.grand_total), 0),
    [todaySales],
  );
  const totalCustomerDue = React.useMemo(
    () => (customersQuery.data ?? []).reduce((sum, c) => sum + Math.max(0, c.shopDue), 0),
    [customersQuery.data],
  );
  const todayBirthdays = React.useMemo(
    () => getUpcomingBirthdays(customersQuery.data ?? [], 0, todayIso),
    [customersQuery.data, todayIso],
  );

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {profile ? <Badge variant="secondary">{t(`roles.${profile.role}`)}</Badge> : null}
            {activeShop ? (
              <Badge variant="outline">
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: activeShop.accent_color }}
                />
                {activeShop.name}
              </Badge>
            ) : null}
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            {t('home.greeting', { name: profile?.full_name ?? '' })}
          </h1>
        </div>

        <Button asChild size="lg">
          <Link to="/sell">
            <ShoppingBag className="size-5" aria-hidden="true" />
            <span>{t('nav.sell')}</span>
          </Link>
        </Button>
      </section>

      {/* Weekly Owner Backup Reminder */}
      {isOwner && backupReminderDue ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm">
          <div className="flex items-center gap-2.5">
            <DatabaseBackup className="size-4 shrink-0 text-amber-600" aria-hidden="true" />
            <span>{t('settings.weeklyBackupReminder')}</span>
          </div>
          <Button asChild size="sm" variant="outline">
            <Link to="/settings/security">{t('settings.openBackup')}</Link>
          </Button>
        </div>
      ) : null}

      {/* Owner Daily Summary Banner */}
      {isOwner && profitTodayQuery.data ? (
        <Card className="border-primary/30 bg-primary/5">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="text-primary size-4" aria-hidden="true" />
              <span>{t('home.ownerDailySummary')}</span>
            </CardTitle>
            <CardDescription>{todayIso} (Asia/Dhaka)</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm sm:grid-cols-4">
            <div>
              <p className="text-muted-foreground text-xs">{t('home.todaySales')}</p>
              <p className="text-lg font-bold tabular-nums">
                {formatBDT(profitTodayQuery.data.net_sales)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">{t('money.netProfit')}</p>
              <p className="text-lg font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatBDT(profitTodayQuery.data.net_profit)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">{t('money.tab_expenses')}</p>
              <p className="text-lg font-bold tabular-nums">
                {formatBDT(profitTodayQuery.data.total_expenses)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground text-xs">{t('home.lowStockCount')}</p>
              <p className="text-lg font-bold text-amber-700 tabular-nums dark:text-amber-400">
                {(summaryQuery.data?.low_stock_variants ?? 0) +
                  (summaryQuery.data?.out_of_stock_variants ?? 0)}
              </p>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Clean KPI Cards (Profit strictly hidden for Cashiers!) */}
      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('home.todaySales')}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">{formatBDT(todaySalesTotal)}</p>
              <p className="text-muted-foreground text-xs">
                {t('home.billsToday', { count: todaySales.length })}
              </p>
            </CardContent>
          </Card>

          {canManage && profitTodayQuery.data ? (
            <Card>
              <CardContent className="p-4">
                <p className="text-muted-foreground text-xs font-medium uppercase">
                  {t('home.todayProfit')}
                </p>
                <p className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                  {formatBDT(profitTodayQuery.data.gross_profit)}
                </p>
                <p className="text-muted-foreground text-xs">
                  {t('money.netProfit')}: {formatBDT(profitTodayQuery.data.net_profit)}
                </p>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('home.duesOutstanding')}
              </p>
              <p className="mt-1 text-2xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
                {formatBDT(totalCustomerDue)}
              </p>
              <Link to="/customers" className="text-primary text-xs hover:underline">
                {t('customers.collectDue')} →
              </Link>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('home.stockAlerts')}
              </p>
              <div className="mt-1 flex items-center gap-3">
                <span className="flex items-center gap-1 text-lg font-bold tabular-nums">
                  <AlertTriangle className="size-4 text-amber-600" />
                  {(summaryQuery.data?.low_stock_variants ?? 0) +
                    (summaryQuery.data?.out_of_stock_variants ?? 0)}
                </span>
                {canManage ? (
                  <span className="text-muted-foreground flex items-center gap-1 text-sm tabular-nums">
                    <CalendarClock className="size-4" />
                    {expiringQuery.data?.length ?? 0}
                  </span>
                ) : null}
              </div>
              <Link to="/products" className="text-primary text-xs hover:underline">
                {t('nav.products')} →
              </Link>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Today's Birthdays + Recent Sales */}
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShoppingBag className="size-4" aria-hidden="true" />
              <span>{t('home.recentSales')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {(salesQuery.data ?? []).slice(0, 5).length === 0 ? (
              <p className="text-muted-foreground py-4 text-center text-sm">
                {t('sell.noSalesYet')}
              </p>
            ) : (
              (salesQuery.data ?? []).slice(0, 5).map((sale) => (
                <div
                  key={sale.id}
                  className="border-border flex items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                >
                  <div>
                    <p className="font-mono text-xs font-bold">{sale.invoice_number}</p>
                    <p className="text-muted-foreground text-xs">
                      {sale.customerName ?? t('sell.walkInCustomer')} ·{' '}
                      {formatDhakaDateTime(sale.created_at, locale)}
                    </p>
                  </div>
                  <p className="font-bold tabular-nums">{formatBDT(sale.grand_total)}</p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Cake className="size-4" aria-hidden="true" />
              <span>{t('home.todaysBirthdays')}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {todayBirthdays.length === 0 ? (
              <p className="text-muted-foreground py-4 text-center text-sm">
                {t('home.noBirthdaysToday')}
              </p>
            ) : (
              todayBirthdays.map(({ customer }) => (
                <div
                  key={customer.id}
                  className="border-border flex items-center justify-between rounded-lg border p-3 text-sm"
                >
                  <span className="font-semibold">{customer.name}</span>
                  <Button asChild size="sm" variant="outline">
                    <Link to="/customers">{t('customers.sendWish')}</Link>
                  </Button>
                </div>
              ))
            )}

            <div className="border-border flex flex-wrap gap-2 border-t pt-3">
              <Button asChild variant="outline" size="sm">
                <Link to="/products">
                  <Package className="size-4" />
                  <span>{t('nav.products')}</span>
                </Link>
              </Button>
              {canManage ? (
                <Button asChild variant="outline" size="sm">
                  <Link to="/money">
                    <Wallet className="size-4" />
                    <span>{t('nav.money')}</span>
                  </Link>
                </Button>
              ) : null}
              {isOwner ? (
                <Button asChild variant="outline" size="sm">
                  <Link to="/settings/staff">
                    <Users className="size-4" />
                    <span>{t('staff.title')}</span>
                  </Link>
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
