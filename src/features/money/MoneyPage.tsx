import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, Lock, LockOpen, Plus, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  closeDailyCashRpc,
  createExpenseCategory,
  fetchCashAccounts,
  fetchCashTransactions,
  fetchDailyClosings,
  fetchExpenseCategories,
  fetchExpenses,
  fetchOwnerWithdrawals,
  fetchProfitSummary,
  recordExpenseRpc,
  recordOwnerWithdrawalRpc,
  reopenDailyClosingRpc,
  setAccountOpeningBalanceRpc,
  transferCashAccountsRpc,
} from '@/features/money/api';
import { PAYMENT_METHODS } from '@/features/purchases/schemas';
import { useShop } from '@/features/shops/ShopProvider';
import type { CashAccountRow, DailyClosingRow, PaymentMethod } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDate, getDhakaISODate } from '@/lib/format';

type MoneyTab = 'expenses' | 'closing' | 'cashbook' | 'withdrawals';

export function MoneyPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { profile } = useAuth();
  const { activeShop } = useShop();
  const queryClient = useQueryClient();

  const locale = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const shopId = activeShop?.id ?? null;
  const [todayIso] = React.useState(() => getDhakaISODate());
  const [monthStartIso] = React.useState(() => `${getDhakaISODate().slice(0, 7)}-01`);

  const [tab, setTab] = React.useState<MoneyTab>('expenses');
  // Expense form
  const [expCatId, setExpCatId] = React.useState('');
  const [expAmount, setExpAmount] = React.useState('');
  const [expMethod, setExpMethod] = React.useState<PaymentMethod>('cash');
  const [expDate, setExpDate] = React.useState(todayIso);
  const [expNote, setExpNote] = React.useState('');
  const [newCatName, setNewCatName] = React.useState('');
  // Closing form
  const [closeDate, setCloseDate] = React.useState(todayIso);
  const [countedCash, setCountedCash] = React.useState('');
  const [closeNote, setCloseNote] = React.useState('');
  const [reopening, setReopening] = React.useState<DailyClosingRow | null>(null);
  const [reopenReason, setReopenReason] = React.useState('');
  // Cashbook transfer
  const [fromAccId, setFromAccId] = React.useState('');
  const [toAccId, setToAccId] = React.useState('');
  const [trfAmount, setTrfAmount] = React.useState('');
  const [trfNote, setTrfNote] = React.useState('');
  // Withdrawal
  const [wdAmount, setWdAmount] = React.useState('');
  const [wdMethod, setWdMethod] = React.useState<'cash' | 'bkash' | 'nagad' | 'bank'>('cash');
  const [wdDate, setWdDate] = React.useState(todayIso);
  const [wdNote, setWdNote] = React.useState('');
  // Opening balance dialog & owner negative override toggles
  const [openingAcc, setOpeningAcc] = React.useState<CashAccountRow | null>(null);
  const [openingAmt, setOpeningAmt] = React.useState('');
  const [openingNote, setOpeningNote] = React.useState('');
  const [expOverride, setExpOverride] = React.useState(false);
  const [trfOverride, setTrfOverride] = React.useState(false);
  const [wdOverride, setWdOverride] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  const catsQuery = useQuery({
    queryKey: ['expense-categories', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchExpenseCategories(shopId as string),
  });
  const expensesQuery = useQuery({
    queryKey: ['shop-expenses', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchExpenses(shopId as string),
  });
  const closingsQuery = useQuery({
    queryKey: ['daily-closings', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchDailyClosings(shopId as string),
  });
  const profitQuery = useQuery({
    queryKey: ['profit-summary', shopId, monthStartIso, todayIso],
    enabled: shopId !== null,
    queryFn: () => fetchProfitSummary(shopId, monthStartIso, todayIso),
  });
  const accountsQuery = useQuery({
    queryKey: ['cash-accounts', shopId],
    enabled: shopId !== null && isOwner,
    queryFn: () => fetchCashAccounts(shopId as string),
  });
  const cashTxQuery = useQuery({
    queryKey: ['cash-transactions', shopId],
    enabled: shopId !== null && isOwner,
    queryFn: () => fetchCashTransactions(shopId as string),
  });
  const withdrawalsQuery = useQuery({
    queryKey: ['owner-withdrawals', shopId],
    enabled: shopId !== null && isOwner,
    queryFn: () => fetchOwnerWithdrawals(shopId as string),
  });

  const categories = catsQuery.data ?? [];
  const activeCategories = React.useMemo(
    () => (catsQuery.data ?? []).filter((c) => c.is_active),
    [catsQuery.data],
  );
  const accounts = accountsQuery.data ?? [];
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const accMap = new Map(accounts.map((a) => [a.id, a.name]));
  const openingSetAccIds = React.useMemo(() => {
    const set = new Set<string>();
    for (const tx of cashTxQuery.data ?? []) {
      if (tx.tx_type === 'opening_balance' || tx.tx_type === 'opening') {
        set.add(tx.account_id);
      }
    }
    return set;
  }, [cashTxQuery.data]);

  const effectiveCatId =
    expCatId && activeCategories.some((c) => c.id === expCatId)
      ? expCatId
      : (activeCategories[0]?.id ?? '');
  const effectiveFromAcc = fromAccId || accounts[0]?.id || '';
  const effectiveToAcc = toAccId || accounts[1]?.id || '';

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['expense-categories', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-expenses', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['daily-closings', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['profit-summary', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['cash-accounts', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['cash-transactions', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['owner-withdrawals', shopId] }),
    ]);
  };

  const handleAddCategory = async () => {
    if (!shopId || !newCatName.trim()) return;
    try {
      const created = await createExpenseCategory(shopId, newCatName);
      setExpCatId(created.id);
      setNewCatName('');
      showToast({ title: t('products.categoryAdded'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleRecordExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !effectiveCatId) return;
    const amt = Number(expAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast({
        title: t('common.errorTitle'),
        description: t('errors.quantityMustBePositive'),
        variant: 'error',
      });
      return;
    }
    setBusy(true);
    try {
      await recordExpenseRpc({
        shopId,
        categoryId: effectiveCatId,
        amount: amt,
        paymentMethod: expMethod,
        expenseDate: expDate,
        note: expNote.trim(),
        allowNegativeOverride: isOwner && expOverride,
      });
      setExpAmount('');
      setExpNote('');
      setExpOverride(false);
      showToast({ title: t('money.expenseSaved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCloseDay = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId) return;
    const counted = Number(countedCash);
    if (!Number.isFinite(counted) || counted < 0) return;
    setBusy(true);
    try {
      await closeDailyCashRpc({
        shopId,
        closingDate: closeDate,
        countedCash: counted,
        note: closeNote.trim(),
      });
      setCountedCash('');
      setCloseNote('');
      showToast({ title: t('money.dayClosed'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReopenDay = async () => {
    if (!reopening || !reopenReason.trim()) return;
    setBusy(true);
    try {
      await reopenDailyClosingRpc(reopening.id, reopenReason.trim());
      setReopening(null);
      setReopenReason('');
      showToast({ title: t('money.dayReopened'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTransferAccounts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !effectiveFromAcc || !effectiveToAcc) return;
    const amt = Number(trfAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      await transferCashAccountsRpc({
        shopId,
        fromAccountId: effectiveFromAcc,
        toAccountId: effectiveToAcc,
        amount: amt,
        note: trfNote.trim(),
        allowNegativeOverride: isOwner && trfOverride,
      });
      setTrfAmount('');
      setTrfNote('');
      setTrfOverride(false);
      showToast({ title: t('money.transferSaved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRecordWithdrawal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId) return;
    const amt = Number(wdAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    setBusy(true);
    try {
      await recordOwnerWithdrawalRpc({
        shopId,
        amount: amt,
        paymentMethod: wdMethod,
        withdrawalDate: wdDate,
        note: wdNote.trim(),
        allowNegativeOverride: isOwner && wdOverride,
      });
      setWdAmount('');
      setWdNote('');
      setWdOverride(false);
      showToast({ title: t('money.withdrawalSaved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSetOpeningBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopId || !openingAcc) return;
    const amt = Number(openingAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      showToast({
        title: t('common.errorTitle'),
        description: t('errors.quantityMustBePositive'),
        variant: 'error',
      });
      return;
    }
    setBusy(true);
    try {
      await setAccountOpeningBalanceRpc({
        shopId,
        accountId: openingAcc.id,
        amount: amt,
        note: openingNote.trim(),
      });
      setOpeningAcc(null);
      setOpeningAmt('');
      setOpeningNote('');
      showToast({ title: t('money.openingBalanceSaved'), variant: 'success' });
      await refreshAll();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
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

  const tabs: MoneyTab[] = isOwner
    ? ['expenses', 'closing', 'cashbook', 'withdrawals']
    : ['expenses', 'closing'];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.money')}</h1>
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
              {t(`money.tab_${k}`)}
            </Button>
          ))}
        </div>
      </div>

      {/* Month-to-Date Profit Strip (Gross Profit, Expenses, Net Profit — Withdrawals Separate) */}
      {profitQuery.data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs uppercase">{t('money.mtdNetSales')}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {formatBDT(profitQuery.data.net_sales)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs uppercase">{t('money.grossProfit')}</p>
              <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums dark:text-emerald-400">
                {formatBDT(profitQuery.data.gross_profit)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs uppercase">{t('money.mtdExpenses')}</p>
              <p className="mt-1 text-xl font-bold text-amber-700 tabular-nums dark:text-amber-400">
                {formatBDT(profitQuery.data.total_expenses)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs uppercase">{t('money.netProfit')}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {formatBDT(profitQuery.data.net_profit)}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      {/* Expenses Tab */}
      {tab === 'expenses' ? (
        <div className="space-y-5">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <h2 className="text-base font-semibold">{t('money.recordExpense')}</h2>
              <form onSubmit={(e) => void handleRecordExpense(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>{t('products.category')}</Label>
                    <select
                      className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                      value={effectiveCatId}
                      onChange={(e) => setExpCatId(e.target.value)}
                    >
                      {activeCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>{t('money.amount')} *</Label>
                    <Input
                      type="number"
                      min={0.01}
                      step="0.01"
                      value={expAmount}
                      onChange={(e) => setExpAmount(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>{t('purchases.paymentMethod')}</Label>
                    <select
                      className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                      value={expMethod}
                      onChange={(e) => setExpMethod(e.target.value as PaymentMethod)}
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>
                          {t(`purchases.method_${m}`)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>{t('purchases.date')}</Label>
                    <Input
                      type="date"
                      value={expDate}
                      onChange={(e) => setExpDate(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <Label>{t('purchases.note')}</Label>
                    <Input value={expNote} onChange={(e) => setExpNote(e.target.value)} />
                  </div>
                </div>
                {isOwner ? (
                  <label className="text-muted-foreground flex cursor-pointer items-center gap-2 text-xs">
                    <input
                      type="checkbox"
                      checked={expOverride}
                      onChange={(e) => setExpOverride(e.target.checked)}
                      className="size-4"
                    />
                    <span>{t('money.ownerNegativeOverride')}</span>
                  </label>
                ) : null}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {isOwner ? (
                    <div className="flex min-w-0 flex-1 gap-2 sm:flex-initial">
                      <Input
                        placeholder={t('money.newCategoryPlaceholder')}
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        className="min-w-0 flex-1 sm:w-48"
                      />
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleAddCategory()}
                      >
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <span />
                  )}
                  <Button type="submit" disabled={busy}>
                    {t('money.saveExpense')}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {(expensesQuery.data ?? []).map((exp) => (
              <Card key={exp.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold break-words">
                      {catMap.get(exp.category_id) ?? '—'}
                    </p>
                    <p className="text-muted-foreground text-xs break-words">
                      {formatDhakaDate(`${exp.expense_date}T00:00:00+06:00`, locale)} ·{' '}
                      {t(`purchases.method_${exp.payment_method}`)}
                      {exp.note ? ` · ${exp.note}` : ''}
                    </p>
                  </div>
                  <Badge variant="warning">-{formatBDT(exp.amount)}</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Daily Closing Tab */}
      {tab === 'closing' ? (
        <div className="space-y-5">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <h2 className="text-base font-semibold">{t('money.closeDailyCash')}</h2>
              <form onSubmit={(e) => void handleCloseDay(e)} className="grid gap-3 sm:grid-cols-4">
                <div className="space-y-1">
                  <Label>{t('purchases.date')}</Label>
                  <Input
                    type="date"
                    value={closeDate}
                    onChange={(e) => setCloseDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{t('money.countedCash')} *</Label>
                  <Input
                    type="number"
                    min={0}
                    step="0.01"
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label>{t('purchases.note')}</Label>
                  <Input value={closeNote} onChange={(e) => setCloseNote(e.target.value)} />
                </div>
                <div className="flex items-end">
                  <Button type="submit" className="w-full" disabled={busy}>
                    <Lock className="size-4" />
                    <span>{t('money.closeDayBtn')}</span>
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {(closingsQuery.data ?? []).map((cl) => (
              <Card key={cl.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">
                        {formatDhakaDate(`${cl.closing_date}T00:00:00+06:00`, locale)}
                      </span>
                      <Badge variant={cl.status === 'closed' ? 'success' : 'warning'}>
                        {cl.status}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {t('money.expected')}: {formatBDT(cl.expected_cash)} · {t('money.counted')}:{' '}
                      {formatBDT(cl.counted_cash)} · {t('money.diff')}:{' '}
                      <strong
                        className={
                          Number(cl.difference) === 0 ? 'text-emerald-700' : 'text-amber-700'
                        }
                      >
                        {formatBDT(cl.difference)}
                      </strong>
                    </p>
                  </div>
                  {isOwner && cl.status === 'closed' ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setReopening(cl)}
                    >
                      <LockOpen className="size-4" />
                      <span>{t('money.reopen')}</span>
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Owner-Only Cashbook & Account Transfers */}
      {tab === 'cashbook' && isOwner ? (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {accounts.map((acc) => {
              const hasOpening = openingSetAccIds.has(acc.id);
              const isNeg = Number(acc.balance) < 0;
              return (
                <Card key={acc.id}>
                  <CardContent className="space-y-2 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-muted-foreground text-xs font-medium uppercase">
                        {acc.name}
                      </p>
                      {hasOpening ? (
                        <Badge variant="outline" className="text-[10px]">
                          {t('money.openingSetBadge')}
                        </Badge>
                      ) : null}
                    </div>
                    <p
                      className={`text-xl font-bold tabular-nums ${isNeg ? 'text-destructive' : ''}`}
                    >
                      {formatBDT(acc.balance)}
                    </p>
                    {!hasOpening ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        onClick={() => {
                          setOpeningAcc(acc);
                          setOpeningAmt('');
                          setOpeningNote('');
                        }}
                      >
                        {t('money.setOpeningBalance')}
                      </Button>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card>
            <CardContent className="space-y-3 p-4">
              <h2 className="text-base font-semibold">{t('money.accountTransfer')}</h2>
              <form onSubmit={(e) => void handleTransferAccounts(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-5">
                  <select
                    className="border-input bg-background min-h-11 rounded-lg border px-3 text-sm"
                    value={effectiveFromAcc}
                    onChange={(e) => setFromAccId(e.target.value)}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <select
                    className="border-input bg-background min-h-11 rounded-lg border px-3 text-sm"
                    value={effectiveToAcc}
                    onChange={(e) => setToAccId(e.target.value)}
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    placeholder={t('money.amount')}
                    value={trfAmount}
                    onChange={(e) => setTrfAmount(e.target.value)}
                  />
                  <Input
                    placeholder={t('purchases.note')}
                    value={trfNote}
                    onChange={(e) => setTrfNote(e.target.value)}
                  />
                  <Button type="submit" disabled={busy}>
                    <ArrowRightLeft className="size-4" />
                    <span>{t('money.transferBtn')}</span>
                  </Button>
                </div>
                <label className="text-muted-foreground flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={trfOverride}
                    onChange={(e) => setTrfOverride(e.target.checked)}
                    className="size-4"
                  />
                  <span>{t('money.ownerNegativeOverride')}</span>
                </label>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {(cashTxQuery.data ?? []).map((tx) => (
              <Card key={tx.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {accMap.get(tx.account_id) ?? '—'} ·{' '}
                      {t(`money.txType_${tx.tx_type}`, {
                        defaultValue: tx.tx_type.replace(/_/g, ' '),
                      })}
                    </p>
                    <p className="text-muted-foreground text-xs break-words">
                      {formatDhakaDate(`${tx.tx_date}T00:00:00+06:00`, locale)}
                      {tx.note ? ` · ${tx.note}` : ''}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant={tx.direction === 'in' ? 'success' : 'warning'}>
                      {tx.direction === 'in' ? '+' : '-'}
                      {formatBDT(tx.amount)}
                    </Badge>
                    <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">
                      {formatBDT(tx.balance_after)}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Owner-Only Withdrawals Tab */}
      {tab === 'withdrawals' && isOwner ? (
        <div className="space-y-5">
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-5">
              <div>
                <h2 className="text-base font-semibold">{t('money.recordWithdrawal')}</h2>
                <p className="text-muted-foreground text-xs">{t('money.withdrawalSeparateNote')}</p>
              </div>
              <form onSubmit={(e) => void handleRecordWithdrawal(e)} className="space-y-3">
                <div className="grid gap-3 sm:grid-cols-5">
                  <Input
                    type="number"
                    min={0.01}
                    step="0.01"
                    placeholder={t('money.amount')}
                    value={wdAmount}
                    onChange={(e) => setWdAmount(e.target.value)}
                  />
                  <select
                    className="border-input bg-background min-h-11 rounded-lg border px-3 text-sm"
                    value={wdMethod}
                    onChange={(e) =>
                      setWdMethod(e.target.value as 'cash' | 'bkash' | 'nagad' | 'bank')
                    }
                  >
                    {(['cash', 'bkash', 'nagad', 'bank'] as const).map((m) => (
                      <option key={m} value={m}>
                        {t(`purchases.method_${m}`)}
                      </option>
                    ))}
                  </select>
                  <Input type="date" value={wdDate} onChange={(e) => setWdDate(e.target.value)} />
                  <Input
                    placeholder={t('purchases.note')}
                    value={wdNote}
                    onChange={(e) => setWdNote(e.target.value)}
                  />
                  <Button type="submit" disabled={busy}>
                    <Wallet className="size-4" />
                    <span>{t('money.withdrawBtn')}</span>
                  </Button>
                </div>
                <label className="text-muted-foreground flex cursor-pointer items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={wdOverride}
                    onChange={(e) => setWdOverride(e.target.checked)}
                    className="size-4"
                  />
                  <span>{t('money.ownerNegativeOverride')}</span>
                </label>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {(withdrawalsQuery.data ?? []).map((w) => (
              <Card key={w.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium break-words">
                      {w.note || t('money.ownerWithdrawalLabel')}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {formatDhakaDate(`${w.withdrawal_date}T00:00:00+06:00`, locale)} ·{' '}
                      {t(`purchases.method_${w.payment_method}`)}
                    </p>
                  </div>
                  <Badge variant="secondary">{formatBDT(w.amount)}</Badge>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      ) : null}

      {/* Set One-Time Opening Balance Dialog (Owner Only) */}
      <Dialog open={openingAcc !== null} onOpenChange={(o) => !o && setOpeningAcc(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t('money.setOpeningBalanceTitle', { account: openingAcc?.name ?? '' })}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSetOpeningBalance(e)} className="space-y-3">
            <p className="text-muted-foreground text-xs">{t('money.openingBalanceHint')}</p>
            <div className="space-y-1.5">
              <Label>{t('money.amount')} *</Label>
              <Input
                type="number"
                min={0.01}
                step="0.01"
                required
                value={openingAmt}
                onChange={(e) => setOpeningAmt(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('purchases.note')}</Label>
              <Input
                value={openingNote}
                onChange={(e) => setOpeningNote(e.target.value)}
                placeholder={t('money.openingBalanceDefaultNote')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpeningAcc(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={reopening !== null} onOpenChange={(o) => !o && setReopening(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('money.reopenTitle')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>{t('money.reopenReason')} *</Label>
            <Input value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setReopening(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              disabled={busy || !reopenReason.trim()}
              onClick={() => void handleReopenDay()}
            >
              {t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
