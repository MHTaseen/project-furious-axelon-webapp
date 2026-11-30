import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download, FileText } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  buildBestSellers,
  buildDailySalesSeries,
  buildDuesAging,
  buildHourlyPattern,
  buildPaymentBreakdown,
  buildStaffDiscounts,
  buildWeekdayPattern,
} from '@/features/reports/analytics';
import { fetchReportsBundle } from '@/features/reports/api';
import { exportReportExcel, exportReportPdf } from '@/features/reports/exports';
import { useShop } from '@/features/shops/ShopProvider';
import { formatBDT, formatDhakaDateTime, formatQty, getDhakaISODate } from '@/lib/format';

type ReportTab = 'sales' | 'products' | 'patterns' | 'profit' | 'dues';
type DatePreset = 'today' | 'week' | 'month' | 'year' | 'custom';

function getPresetRange(preset: DatePreset, todayIso: string): { start: string; end: string } {
  const end = todayIso;
  const nowMs = new Date(`${todayIso}T00:00:00Z`).getTime();
  if (preset === 'today') return { start: todayIso, end };
  if (preset === 'week') {
    return { start: getDhakaISODate(nowMs - 6 * 24 * 60 * 60 * 1000), end };
  }
  if (preset === 'month') {
    return { start: `${todayIso.slice(0, 7)}-01`, end };
  }
  return { start: `${todayIso.slice(0, 4)}-01-01`, end };
}

export function ReportsPage() {
  const { t, i18n } = useTranslation();
  const { profile } = useAuth();
  const { activeShop } = useShop();

  const locale = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const [todayIso] = React.useState(() => getDhakaISODate());

  const [tab, setTab] = React.useState<ReportTab>('sales');
  const [preset, setPreset] = React.useState<DatePreset>('month');
  const [startDate, setStartDate] = React.useState(() => `${getDhakaISODate().slice(0, 7)}-01`);
  const [endDate, setEndDate] = React.useState(() => getDhakaISODate());
  const [combinedShops, setCombinedShops] = React.useState(false);
  const [productSearch, setProductSearch] = React.useState('');

  const effectiveShopId = isOwner && combinedShops ? null : (activeShop?.id ?? null);

  const reportQuery = useQuery({
    queryKey: ['reports-bundle', effectiveShopId, startDate, endDate],
    enabled: effectiveShopId !== null || (isOwner && combinedShops),
    queryFn: () => fetchReportsBundle(effectiveShopId, startDate, endDate),
  });

  const data = reportQuery.data;

  const staffNameMap = React.useMemo(
    () => new Map((data?.profiles ?? []).map((p) => [p.id, p.full_name])),
    [data?.profiles],
  );
  const saleMap = React.useMemo(
    () => new Map((data?.sales ?? []).map((s) => [s.id, s])),
    [data?.sales],
  );
  const custMap = React.useMemo(
    () => new Map((data?.customers ?? []).map((c) => [c.id, c.name])),
    [data?.customers],
  );

  const dailySeries = React.useMemo(() => buildDailySalesSeries(data?.sales ?? []), [data?.sales]);
  const bestSellers = React.useMemo(
    () => buildBestSellers(data?.saleItems ?? []),
    [data?.saleItems],
  );
  const paymentBreakdown = React.useMemo(
    () => buildPaymentBreakdown(data?.salePayments ?? []),
    [data?.salePayments],
  );
  const hourlyPattern = React.useMemo(() => buildHourlyPattern(data?.sales ?? []), [data?.sales]);
  const weekdayPattern = React.useMemo(() => buildWeekdayPattern(data?.sales ?? []), [data?.sales]);
  const staffDiscounts = React.useMemo(
    () => buildStaffDiscounts(data?.sales ?? [], staffNameMap),
    [data?.sales, staffNameMap],
  );
  const duesAging = React.useMemo(
    () => buildDuesAging(data?.sales ?? [], todayIso),
    [data?.sales, todayIso],
  );

  const productHistory = React.useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return (data?.saleItems ?? [])
      .filter((i) => !q || i.product_name_snapshot.toLowerCase().includes(q))
      .slice(0, 80);
  }, [data?.saleItems, productSearch]);

  const applyPreset = (p: DatePreset) => {
    setPreset(p);
    if (p !== 'custom') {
      const range = getPresetRange(p, todayIso);
      setStartDate(range.start);
      setEndDate(range.end);
    }
  };

  const getCurrentExportPayload = (): {
    title: string;
    headers: string[];
    rows: (string | number)[][];
  } => {
    if (tab === 'products') {
      return {
        title: 'Best Sellers Report',
        headers: ['Product', 'Variant', 'Qty Sold', 'Revenue (BDT)'],
        rows: bestSellers.map((b) => [b.productName, b.variantName, b.qtySold, b.revenue]),
      };
    }
    if (tab === 'patterns') {
      return {
        title: 'Weekday Sales Pattern',
        headers: ['Weekday', 'Bills', 'Revenue (BDT)'],
        rows: weekdayPattern.map((w) => [w.label, w.bills, w.revenue]),
      };
    }
    if (tab === 'profit') {
      const p = data?.profit;
      return {
        title: 'Profit and Loss Report',
        headers: ['Metric', 'Amount (BDT)'],
        rows: p
          ? [
              ['Total Sales', Number(p.total_sales)],
              ['Returns', Number(p.total_returns)],
              ['Net Sales', Number(p.net_sales)],
              ['Cost of Goods Sold', Number(p.total_cogs)],
              ['Gross Profit', Number(p.gross_profit)],
              ['Expenses', Number(p.total_expenses)],
              ['Net Profit', Number(p.net_profit)],
            ]
          : [],
      };
    }
    if (tab === 'dues') {
      return {
        title: 'Dues Aging Report',
        headers: ['Age Bucket (Days)', 'Unpaid Bills', 'Amount (BDT)'],
        rows: duesAging.map((d) => [d.bucket, d.count, d.amount]),
      };
    }
    return {
      title: 'Sales Report',
      headers: ['Invoice', 'Date', 'Customer', 'Total (BDT)', 'Paid (BDT)', 'Due (BDT)'],
      rows: (data?.sales ?? []).map((s) => [
        s.invoice_number,
        s.sale_date,
        s.customer_id ? (custMap.get(s.customer_id) ?? 'Customer') : 'Walk-in',
        Number(s.grand_total),
        Number(s.paid_amount),
        Number(s.due_amount),
      ]),
    };
  };

  const scopeTitle =
    isOwner && combinedShops ? t('reports.allShopsCombined') : (activeShop?.name ?? '');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.reports')}</h1>
          <p className="text-muted-foreground text-sm">
            {scopeTitle} · {startDate} → {endDate}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {isOwner ? (
            <Button
              type="button"
              size="sm"
              variant={combinedShops ? 'default' : 'outline'}
              onClick={() => setCombinedShops((v) => !v)}
            >
              {combinedShops ? t('reports.allShopsCombined') : t('reports.thisShopOnly')}
            </Button>
          ) : null}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!data}
            onClick={() => {
              const p = getCurrentExportPayload();
              void exportReportExcel(p.title, p.headers, p.rows);
            }}
          >
            <Download className="size-4" />
            <span>Excel</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!data}
            onClick={() => {
              const p = getCurrentExportPayload();
              exportReportPdf(
                p.title,
                `${scopeTitle} (${startDate} to ${endDate})`,
                p.headers,
                p.rows,
              );
            }}
          >
            <FileText className="size-4" />
            <span>PDF</span>
          </Button>
        </div>
      </div>

      {/* Date Range Filters */}
      <div className="flex flex-wrap items-center gap-2">
        {(['today', 'week', 'month', 'year'] as DatePreset[]).map((p) => (
          <Button
            key={p}
            type="button"
            size="sm"
            variant={preset === p ? 'default' : 'outline'}
            onClick={() => applyPreset(p)}
          >
            {t(`reports.preset_${p}`)}
          </Button>
        ))}
        <Input
          type="date"
          className="w-40"
          value={startDate}
          onChange={(e) => {
            setPreset('custom');
            setStartDate(e.target.value);
          }}
        />
        <Input
          type="date"
          className="w-40"
          value={endDate}
          onChange={(e) => {
            setPreset('custom');
            setEndDate(e.target.value);
          }}
        />
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-2">
        {(['sales', 'products', 'patterns', 'profit', 'dues'] as ReportTab[]).map((k) => (
          <Button
            key={k}
            type="button"
            size="sm"
            variant={tab === k ? 'default' : 'outline'}
            onClick={() => setTab(k)}
          >
            {t(`reports.tab_${k}`)}
          </Button>
        ))}
      </div>

      {reportQuery.isLoading ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : !data ? null : (
        <>
          {/* Sales Tab */}
          {tab === 'sales' ? (
            <div className="space-y-5">
              <Card>
                <CardContent className="p-4">
                  <p className="mb-3 text-sm font-semibold">{t('reports.dailySalesTrend')}</p>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailySeries}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(val) => formatBDT(Number(val ?? 0))} />
                        <Area type="monotone" dataKey="revenue" stroke="#2563eb" fill="#2563eb33" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <div className="grid gap-4 sm:grid-cols-2">
                <Card>
                  <CardContent className="space-y-2 p-4">
                    <p className="text-sm font-semibold">{t('reports.byPaymentMethod')}</p>
                    {paymentBreakdown.map((p) => (
                      <div key={p.method} className="flex flex-wrap justify-between gap-2 text-sm">
                        <span>
                          {t(`sell.payMethod_${p.method}`)} ({p.count})
                        </span>
                        <span className="font-semibold tabular-nums">{formatBDT(p.amount)}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>

                <Card>
                  <CardContent className="space-y-2 p-4">
                    <p className="text-sm font-semibold">{t('reports.staffSalesAndDiscounts')}</p>
                    {staffDiscounts.map((st) => (
                      <div
                        key={st.staffId}
                        className="flex flex-wrap justify-between gap-2 text-sm"
                      >
                        <span>
                          {st.staffName} ({st.bills})
                        </span>
                        <span className="tabular-nums">
                          {formatBDT(st.salesTotal)}{' '}
                          <span className="text-muted-foreground text-xs">
                            ({t('sell.discShort')}: {formatBDT(st.discountGiven)})
                          </span>
                        </span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              </div>
            </div>
          ) : null}

          {/* Best Sellers & Product Sales History ("How, What & When") */}
          {tab === 'products' ? (
            <div className="space-y-5">
              <Card>
                <CardContent className="space-y-3 p-4">
                  <p className="text-sm font-semibold">{t('reports.bestSellers')}</p>
                  {bestSellers.length === 0 ? (
                    <p className="text-muted-foreground text-sm">{t('sell.noSalesYet')}</p>
                  ) : (
                    <div className="divide-border divide-y text-sm">
                      {bestSellers.slice(0, 20).map((b, idx) => (
                        <div
                          key={b.variantId}
                          className="flex flex-wrap items-center justify-between gap-2 py-2"
                        >
                          <span className="min-w-0 break-words">
                            {idx + 1}. <strong>{b.productName}</strong>
                            {b.variantName !== 'Default' ? ` (${b.variantName})` : ''}
                          </span>
                          <span className="tabular-nums">
                            {formatQty(b.qtySold)} · <strong>{formatBDT(b.revenue)}</strong>
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">{t('reports.productSalesHistory')}</p>
                    <Input
                      className="w-full sm:w-60"
                      placeholder={t('reports.filterByProduct')}
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                    />
                  </div>
                  <div className="divide-border max-h-96 divide-y overflow-y-auto text-sm">
                    {productHistory.map((item) => {
                      const sale = saleMap.get(item.sale_id);
                      return (
                        <div key={item.id} className="flex flex-wrap justify-between gap-2 py-2">
                          <div>
                            <p className="font-medium">
                              {item.product_name_snapshot} × {formatQty(item.quantity)}
                            </p>
                            <p className="text-muted-foreground text-xs">
                              {sale
                                ? `${sale.invoice_number} · ${formatDhakaDateTime(sale.created_at, locale)}`
                                : '—'}
                              {sale?.customer_id ? ` · ${custMap.get(sale.customer_id) ?? ''}` : ''}
                              {sale?.created_by
                                ? ` · ${staffNameMap.get(sale.created_by) ?? ''}`
                                : ''}
                            </p>
                          </div>
                          <span className="font-semibold tabular-nums">
                            {formatBDT(item.line_total)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}

          {/* Hourly & Weekday Patterns */}
          {tab === 'patterns' ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardContent className="p-4">
                  <p className="mb-3 text-sm font-semibold">{t('reports.hourlyPattern')}</p>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={hourlyPattern}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="label" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                        <Bar dataKey="revenue" fill="#2563eb" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-4">
                  <p className="mb-3 text-sm font-semibold">{t('reports.weekdayPattern')}</p>
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={weekdayPattern}>
                        <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                        <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                        <YAxis tick={{ fontSize: 11 }} />
                        <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                        <Bar dataKey="revenue" fill="#10b981" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          ) : null}

          {/* Profit & Loss + Returns & Damages */}
          {tab === 'profit' ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="p-4">
                  <p className="text-muted-foreground text-xs uppercase">
                    {t('money.mtdNetSales')}
                  </p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatBDT(data.profit.net_sales)}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t('reports.returnsTotal')}: {formatBDT(data.profit.total_returns)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-muted-foreground text-xs uppercase">{t('reports.cogs')}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatBDT(data.profit.total_cogs)}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t('reports.damagesLoss')}:{' '}
                    {formatBDT(data.damages.reduce((s, d) => s + Number(d.total_cost), 0))}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-muted-foreground text-xs uppercase">
                    {t('money.grossProfit')}
                  </p>
                  <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                    {formatBDT(data.profit.gross_profit)}
                  </p>
                  <p className="text-muted-foreground text-xs">
                    {t('money.tab_expenses')}: {formatBDT(data.profit.total_expenses)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="p-4">
                  <p className="text-muted-foreground text-xs uppercase">{t('money.netProfit')}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatBDT(data.profit.net_profit)}
                  </p>
                  {isOwner && data.profit.owner_withdrawals !== null ? (
                    <p className="text-muted-foreground text-xs">
                      {t('money.tab_withdrawals')}: {formatBDT(data.profit.owner_withdrawals)}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </div>
          ) : null}

          {/* Dues Aging & Supplier Dues */}
          {tab === 'dues' ? (
            <div className="grid gap-5 lg:grid-cols-2">
              <Card>
                <CardContent className="space-y-3 p-4">
                  <p className="text-sm font-semibold">{t('reports.customerDuesAging')}</p>
                  {duesAging.map((b) => (
                    <div
                      key={b.bucket}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <span>
                        {b.bucket} {t('products.days')} ({b.count})
                      </span>
                      <Badge variant={b.amount > 0 ? 'warning' : 'success'}>
                        {formatBDT(b.amount)}
                      </Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>

              <Card>
                <CardContent className="space-y-3 p-4">
                  <p className="text-sm font-semibold">{t('reports.supplierBalances')}</p>
                  {data.suppliers.length === 0 ? (
                    <p className="text-muted-foreground text-sm">{t('suppliers.emptyTitle')}</p>
                  ) : (
                    data.suppliers.map((sup) => (
                      <div
                        key={sup.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-sm"
                      >
                        <span className="min-w-0 break-words">{sup.name}</span>
                        <Badge
                          variant={
                            Number(sup.balance) > 0
                              ? 'warning'
                              : Number(sup.balance) < 0
                                ? 'default'
                                : 'success'
                          }
                        >
                          {Number(sup.balance) < 0
                            ? t('suppliers.supplierOwesYou', {
                                amount: formatBDT(Math.abs(Number(sup.balance))),
                              })
                            : formatBDT(sup.balance)}
                        </Badge>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
