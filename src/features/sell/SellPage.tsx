import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  CloudOff,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchProductsForShop, fetchShopCatalogMeta } from '@/features/products/api';
import { useKeyboardBarcodeScanner } from '@/features/products/barcode';
import { CameraScannerDialog } from '@/features/products/components/CameraScannerDialog';
import {
  buildPosProductOptions,
  createSaleRpc,
  deleteHeldBill,
  fetchAppSettingsForPos,
  fetchCustomersWithDues,
  fetchGiftVouchers,
  fetchHeldBills,
  fetchQuotations,
  fetchSaleById,
  fetchSalesWithDetails,
  fetchShopOffers,
  saveHeldBill,
} from '@/features/sell/api';
import { ChargeDialog } from '@/features/sell/components/ChargeDialog';
import { OffersAndVouchersTab } from '@/features/sell/components/OffersAndVouchersTab';
import { QuickCustomerDialog } from '@/features/sell/components/QuickCustomerDialog';
import { QuotationsTab } from '@/features/sell/components/QuotationsTab';
import { SaleReceiptDialog } from '@/features/sell/components/SaleReceiptDialog';
import { SalesHistoryTab } from '@/features/sell/components/SalesHistoryTab';
import { computeCartTotals } from '@/features/sell/schemas';
import type {
  CustomerWithDue,
  HeldBillPayload,
  OfferRow,
  PosCartItem,
  PosPaymentLine,
  PosProductOption,
  QuotationWithDetails,
  SaleWithDetails,
  SellHubTab,
} from '@/features/sell/types';
import { useShop } from '@/features/shops/ShopProvider';
import type { DiscountType, HeldBillRow, PriceTier } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDT, formatDhakaDateTime, formatQty } from '@/lib/format';
import {
  OFFLINE_QUEUE_EVENT,
  cachePosData,
  decrementCachedStockPreview,
  isLikelyOfflineError,
  listPendingSales,
  queueOfflineSale,
  readCachedPosData,
  removePendingSale,
  type PendingOfflineSale,
} from '@/lib/offlineDb';
import { useOfflineOutboxSync } from '@/lib/offlineSync';

export function SellPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { profile } = useAuth();
  const { activeShop } = useShop();
  const queryClient = useQueryClient();

  const locale = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const shopId = activeShop?.id ?? null;

  const [renderNow] = React.useState(() => Date.now());
  const [activeTab, setActiveTab] = React.useState<SellHubTab>('pos');
  const [search, setSearch] = React.useState('');
  const [cart, setCart] = React.useState<PosCartItem[]>([]);
  const [customerId, setCustomerId] = React.useState<string | null>(null);
  const [priceTier, setPriceTier] = React.useState<PriceTier>('retail');
  const [billDiscountType, setBillDiscountType] = React.useState<DiscountType>('none');
  const [billDiscountValue, setBillDiscountValue] = React.useState<number>(0);
  const [convertingQuoteId, setConvertingQuoteId] = React.useState<string | null>(null);
  const [pendingClientUuid, setPendingClientUuid] = React.useState<string>(() =>
    crypto.randomUUID(),
  );

  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [quickCustOpen, setQuickCustOpen] = React.useState(false);
  const [heldModalOpen, setHeldModalOpen] = React.useState(false);
  const [chargeOpen, setChargeOpen] = React.useState(false);
  const [charging, setCharging] = React.useState(false);
  const [receiptSale, setReceiptSale] = React.useState<SaleWithDetails | null>(null);
  const [cachedFallback, setCachedFallback] = React.useState<{
    products: PosProductOption[];
    customers: CustomerWithDue[];
    offers: OfferRow[];
  }>({ products: [], customers: [], offers: [] });
  const [pendingOfflineSales, setPendingOfflineSales] = React.useState<PendingOfflineSale[]>([]);

  const { isOnline, syncing, syncNow } = useOfflineOutboxSync(Boolean(shopId));

  const metaQuery = useQuery({
    queryKey: ['shop-catalog-meta', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchShopCatalogMeta(shopId as string),
  });

  const productsQuery = useQuery({
    queryKey: ['shop-products', shopId, canManage],
    enabled: shopId !== null && metaQuery.data !== undefined,
    queryFn: () => {
      if (!shopId || !metaQuery.data) return Promise.resolve([]);
      return fetchProductsForShop(shopId, canManage, metaQuery.data);
    },
  });

  const customersQuery = useQuery({
    queryKey: ['shop-customers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchCustomersWithDues(shopId as string),
  });

  const settingsQuery = useQuery({
    queryKey: ['app-settings-pos'],
    queryFn: fetchAppSettingsForPos,
  });

  const offersQuery = useQuery({
    queryKey: ['shop-offers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchShopOffers(shopId as string),
  });

  const vouchersQuery = useQuery({
    queryKey: ['shop-vouchers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchGiftVouchers(shopId as string),
  });

  const heldBillsQuery = useQuery({
    queryKey: ['shop-held-bills', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchHeldBills(shopId as string),
  });

  const onlineCustomers = React.useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const onlineProducts = React.useMemo(
    () => buildPosProductOptions(productsQuery.data ?? []),
    [productsQuery.data],
  );
  const onlineOffers = React.useMemo(() => offersQuery.data ?? [], [offersQuery.data]);

  // Cache role-safe POS data into IndexedDB whenever online data loads
  React.useEffect(() => {
    if (!shopId || !isOnline || !productsQuery.data) return;
    void cachePosData(shopId, onlineProducts, onlineCustomers, onlineOffers);
  }, [shopId, isOnline, productsQuery.data, onlineProducts, onlineCustomers, onlineOffers]);

  // Load cached POS data & pending offline queue for current shop
  React.useEffect(() => {
    if (!shopId) return;
    let cancelled = false;
    const loadOfflineState = async () => {
      const [cached, pending] = await Promise.all([
        readCachedPosData(shopId),
        listPendingSales(shopId),
      ]);
      if (!cancelled) {
        setCachedFallback(cached);
        setPendingOfflineSales(pending);
      }
    };
    void loadOfflineState();
    const onQueueChange = () => {
      void loadOfflineState();
    };
    window.addEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
    return () => {
      cancelled = true;
      window.removeEventListener(OFFLINE_QUEUE_EVENT, onQueueChange);
    };
  }, [shopId]);

  const customers = onlineCustomers.length > 0 ? onlineCustomers : cachedFallback.customers;
  const posProducts = onlineProducts.length > 0 ? onlineProducts : cachedFallback.products;
  const offers = onlineOffers.length > 0 ? onlineOffers : cachedFallback.offers;
  const heldBills = heldBillsQuery.data ?? [];
  const meta = metaQuery.data ?? { categories: [], brands: [], units: [], customFields: [] };

  const salesQuery = useQuery({
    queryKey: ['shop-sales', shopId, customers.length],
    enabled: shopId !== null && customersQuery.data !== undefined,
    queryFn: () => fetchSalesWithDetails(shopId as string, customers),
  });

  const quotationsQuery = useQuery({
    queryKey: ['shop-quotations', shopId, customers.length],
    enabled: shopId !== null && customersQuery.data !== undefined,
    queryFn: () => fetchQuotations(shopId as string, customers),
  });

  const selectedCustomer = React.useMemo(
    () => (customerId ? (customers.find((c) => c.id === customerId) ?? null) : null),
    [customers, customerId],
  );

  const searchResults = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return posProducts.slice(0, 12);
    return posProducts
      .filter((p) => {
        const hay = [
          p.productName,
          p.variantName,
          p.partNumber ?? '',
          p.brandName,
          p.categoryName,
          p.sku ?? '',
          p.barcode ?? '',
          ...p.compatibleModels,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 16);
  }, [posProducts, search]);

  const addProductToCart = React.useCallback((opt: PosProductOption) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.variantId === opt.variantId);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantity: Math.round((item.quantity + 1) * 1000) / 1000 } : item,
        );
      }
      return [
        ...prev,
        {
          variantId: opt.variantId,
          productId: opt.productId,
          productName: opt.productName,
          variantName: opt.variantName,
          unitShort: opt.unitShort,
          retailPrice: opt.retailPrice,
          wholesalePrice: opt.wholesalePrice,
          categoryId: opt.categoryId,
          brandId: opt.brandId,
          quantity: 1,
          discountType: 'none',
          discountValue: 0,
          trackSerials: opt.trackSerials,
          serialsText: '',
        },
      ];
    });
  }, []);

  const handleBarcodeScan = React.useCallback(
    (code: string) => {
      const norm = code.trim().toLowerCase();
      const found = posProducts.find(
        (p) => p.barcode?.toLowerCase() === norm || p.sku?.toLowerCase() === norm,
      );
      if (found) {
        addProductToCart(found);
        showToast({ title: t('purchases.itemScanned', { name: found.label }), variant: 'success' });
      } else {
        showToast({ title: t('purchases.scanNotFound', { code: code.trim() }), variant: 'info' });
      }
    },
    [posProducts, addProductToCart, showToast, t],
  );

  useKeyboardBarcodeScanner(
    handleBarcodeScan,
    activeTab === 'pos' &&
      !scannerOpen &&
      !chargeOpen &&
      !quickCustOpen &&
      !heldModalOpen &&
      !receiptSale,
  );

  const totals = React.useMemo(
    () =>
      computeCartTotals(
        cart,
        priceTier,
        offers,
        billDiscountType,
        billDiscountValue,
        Number(activeShop?.default_vat_percent ?? 0),
        renderNow,
      ),
    [cart, priceTier, offers, billDiscountType, billDiscountValue, activeShop, renderNow],
  );

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-products', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-stock-summary', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-customers', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-sales', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-quotations', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-offers', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-vouchers', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-held-bills', shopId] }),
    ]);
  };

  const resetCart = () => {
    setCart([]);
    setCustomerId(null);
    setPriceTier('retail');
    setBillDiscountType('none');
    setBillDiscountValue(0);
    setConvertingQuoteId(null);
    setPendingClientUuid(crypto.randomUUID());
  };

  const handleHoldBill = async () => {
    if (!shopId || cart.length === 0) return;
    try {
      const payload: HeldBillPayload = {
        priceTier,
        billDiscountType,
        billDiscountValue,
        note: '',
        items: cart,
      };
      await saveHeldBill(
        shopId,
        customerId,
        selectedCustomer?.name ?? t('sell.walkInCustomer'),
        payload,
      );
      showToast({ title: t('sell.billHeld'), variant: 'success' });
      resetCart();
      await queryClient.invalidateQueries({ queryKey: ['shop-held-bills', shopId] });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleResumeHeldBill = async (hb: HeldBillRow) => {
    const data = hb.cart_json as unknown as Partial<HeldBillPayload>;
    if (Array.isArray(data.items)) {
      setCart(data.items);
      setCustomerId(hb.customer_id);
      setPriceTier(data.priceTier === 'wholesale' ? 'wholesale' : 'retail');
      setBillDiscountType(data.billDiscountType ?? 'none');
      setBillDiscountValue(Number(data.billDiscountValue ?? 0));
    }
    await deleteHeldBill(hb.id);
    setHeldModalOpen(false);
    await queryClient.invalidateQueries({ queryKey: ['shop-held-bills', shopId] });
  };

  const handleConvertQuotation = (quote: QuotationWithDetails) => {
    const nextCart: PosCartItem[] = [];
    for (const qItem of quote.items) {
      const match = posProducts.find((p) => p.variantId === qItem.variant_id);
      if (!match) continue;
      nextCart.push({
        variantId: match.variantId,
        productId: match.productId,
        productName: match.productName,
        variantName: match.variantName,
        unitShort: match.unitShort,
        retailPrice: match.retailPrice,
        wholesalePrice: match.wholesalePrice,
        categoryId: match.categoryId,
        brandId: match.brandId,
        quantity: Number(qItem.quantity),
        discountType: 'none',
        discountValue: 0,
        trackSerials: match.trackSerials,
        serialsText: '',
      });
    }
    if (nextCart.length === 0) return;
    setCart(nextCart);
    setCustomerId(quote.customer_id);
    setPriceTier(quote.price_tier);
    setConvertingQuoteId(quote.id);
    setActiveTab('pos');
  };

  const saveSaleToOfflineQueue = async (
    payments: PosPaymentLine[],
    ownerOverride: boolean,
    note: string,
  ) => {
    if (!shopId || !activeShop) return;
    await queueOfflineSale({
      clientUuid: pendingClientUuid,
      shopId,
      shopName: activeShop.name,
      customerId,
      customerName: selectedCustomer?.name ?? t('sell.walkInCustomer'),
      priceTier,
      billDiscountType,
      billDiscountValue,
      note,
      ownerOverride,
      quotationId: convertingQuoteId,
      items: cart,
      payments,
      grandTotalPreview: totals.grandTotal,
      createdAt: new Date().toISOString(),
      status: 'pending',
      errorMessage: null,
    });
    await decrementCachedStockPreview(shopId, cart);
    const updatedCache = await readCachedPosData(shopId);
    setCachedFallback(updatedCache);
    showToast({
      title: t('offline.savedOfflineTitle'),
      description: t('offline.savedOfflineDescription'),
      variant: 'info',
    });
    setChargeOpen(false);
    resetCart();
  };

  const handleConfirmCharge = async (
    payments: PosPaymentLine[],
    ownerOverride: boolean,
    note: string,
  ) => {
    if (!shopId || !activeShop || cart.length === 0) return;
    setCharging(true);
    try {
      if (!isOnline) {
        await saveSaleToOfflineQueue(payments, ownerOverride, note);
        return;
      }

      const result = await createSaleRpc({
        shopId,
        customerId,
        clientUuid: pendingClientUuid,
        priceTier,
        billDiscountType,
        billDiscountValue,
        note,
        ownerOverride,
        quotationId: convertingQuoteId,
        items: cart,
        payments,
      });

      const fullSale = await fetchSaleById(shopId, result.sale_id, customers);
      showToast({
        title: t('sell.saleCompleted', { invoice: result.invoice_number }),
        variant: 'success',
      });
      setChargeOpen(false);
      resetCart();
      await refreshAll();
      if (fullSale) setReceiptSale(fullSale);
    } catch (err) {
      if (isLikelyOfflineError(err)) {
        try {
          await saveSaleToOfflineQueue(payments, ownerOverride, note);
          return;
        } catch (queueErr) {
          showToast({
            title: t('common.errorTitle'),
            description: mapDatabaseError(queueErr, t),
            variant: 'error',
          });
          return;
        }
      }
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setCharging(false);
    }
  };

  const handleManualSync = async () => {
    const summary = await syncNow(true);
    if (summary.syncedCount > 0) {
      showToast({
        title: t('offline.syncedSuccess', { count: summary.syncedCount }),
        variant: 'success',
      });
      await refreshAll();
    } else if (summary.failedCount > 0) {
      showToast({
        title: t('offline.syncFailedSome', { count: summary.failedCount }),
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

  const tabs: SellHubTab[] = canManage
    ? ['pos', 'sales', 'quotations', 'offers']
    : ['pos', 'sales', 'quotations'];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.sell')}</h1>
          <p className="text-muted-foreground text-sm">{activeShop.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {tabs.map((tab) => (
            <Button
              key={tab}
              type="button"
              size="sm"
              variant={activeTab === tab ? 'default' : 'outline'}
              onClick={() => setActiveTab(tab)}
            >
              {t(`sell.tab_${tab}`)}
            </Button>
          ))}
        </div>
      </div>

      {!isOnline || pendingOfflineSales.length > 0 ? (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="space-y-3 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CloudOff className="size-4 text-amber-600" aria-hidden="true" />
                <p className="text-sm font-semibold">
                  {!isOnline ? t('offline.posOfflineMode') : t('offline.pendingSyncTitle')}
                </p>
                {pendingOfflineSales.length > 0 ? (
                  <Badge variant="secondary">
                    {t('offline.pendingCount', { count: pendingOfflineSales.length })}
                  </Badge>
                ) : null}
              </div>
              {pendingOfflineSales.length > 0 ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!isOnline || syncing}
                  onClick={() => void handleManualSync()}
                >
                  <RefreshCw
                    className={`size-4 ${syncing ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{syncing ? t('offline.syncing') : t('offline.syncNow')}</span>
                </Button>
              ) : null}
            </div>
            {pendingOfflineSales.length > 0 ? (
              <div className="space-y-2">
                {pendingOfflineSales.map((queued) => (
                  <div
                    key={queued.clientUuid}
                    className="bg-background flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold">
                        {queued.customerName} · {formatBDT(queued.grandTotalPreview)}
                      </p>
                      <p className="text-muted-foreground">
                        {queued.items.length} · {formatDhakaDateTime(queued.createdAt)}
                      </p>
                      {queued.errorMessage ? (
                        <p className="text-destructive mt-0.5">{queued.errorMessage}</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={queued.status === 'failed' ? 'destructive' : 'secondary'}>
                        {queued.status === 'failed'
                          ? t('offline.statusFailed')
                          : t('offline.statusPending')}
                      </Badge>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void removePendingSale(queued.clientUuid)}
                        aria-label={t('common.delete')}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-xs">{t('offline.posOfflineHint')}</p>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'pos' ? (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left: Fast Search / Scan & Quick Product Grid */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search
                  className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t('sell.searchProductPlaceholder')}
                  className="pl-10"
                />
              </div>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={() => setScannerOpen(true)}
                aria-label={t('products.scanBarcode')}
              >
                <Camera className="size-5" aria-hidden="true" />
              </Button>
              {heldBills.length > 0 ? (
                <Button type="button" variant="outline" onClick={() => setHeldModalOpen(true)}>
                  <PlayCircle className="size-4" aria-hidden="true" />
                  <span>
                    {t('sell.heldBills')} ({heldBills.length})
                  </span>
                </Button>
              ) : null}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {searchResults.map((p) => {
                const displayPrice =
                  priceTier === 'wholesale' && p.wholesalePrice > 0
                    ? p.wholesalePrice
                    : p.retailPrice;
                const outOfStock = p.productType !== 'combo' && p.stockQty <= 0;
                return (
                  <button
                    key={p.variantId}
                    type="button"
                    disabled={outOfStock}
                    onClick={() => addProductToCart(p)}
                    className="bg-card border-border hover:border-primary/50 flex min-h-18 cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold">{p.label}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {[p.brandName, p.partNumber ? `#${p.partNumber}` : null]
                          .filter(Boolean)
                          .join(' · ') ||
                          p.categoryName ||
                          '—'}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-bold tabular-nums">{formatBDT(displayPrice)}</p>
                      <Badge variant={outOfStock ? 'destructive' : 'secondary'}>
                        {formatQty(p.stockQty)} {p.unitShort}
                      </Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Customer + Cart + Totals + Big Charge Button */}
          <div className="space-y-4 lg:col-span-5">
            <Card>
              <CardContent className="space-y-4 p-4">
                {/* Customer & Price Tier */}
                <div className="flex gap-2">
                  <select
                    aria-label={t('sell.customer')}
                    className="border-input bg-background flex min-h-11 flex-1 rounded-lg border px-3 text-sm"
                    value={customerId ?? ''}
                    onChange={(e) => {
                      const nextId = e.target.value || null;
                      setCustomerId(nextId);
                      const matched = customers.find((c) => c.id === nextId);
                      setPriceTier(matched?.customer_type === 'wholesale' ? 'wholesale' : 'retail');
                    }}
                  >
                    <option value="">{t('sell.walkInCustomer')}</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                        {c.phone ? ` (${c.phone})` : ''}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setQuickCustOpen(true)}
                    aria-label={t('sell.quickAddCustomer')}
                  >
                    <UserPlus className="size-4" aria-hidden="true" />
                  </Button>
                </div>

                {canManage ? (
                  <div className="flex gap-2">
                    {(['retail', 'wholesale'] as PriceTier[]).map((tier) => (
                      <Button
                        key={tier}
                        type="button"
                        size="sm"
                        variant={priceTier === tier ? 'default' : 'outline'}
                        className="flex-1"
                        onClick={() => setPriceTier(tier)}
                      >
                        {tier === 'retail'
                          ? t('products.retailShort')
                          : t('products.wholesaleShort')}
                      </Button>
                    ))}
                  </div>
                ) : null}

                {/* Cart Items */}
                {cart.length === 0 ? (
                  <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center text-sm">
                    <ShoppingCart className="size-8 opacity-40" aria-hidden="true" />
                    <p>{t('sell.emptyCart')}</p>
                  </div>
                ) : (
                  <div className="divide-border max-h-80 divide-y overflow-y-auto pr-1">
                    {cart.map((item, idx) => {
                      const line = totals.lines[idx];
                      return (
                        <div key={item.variantId} className="space-y-2 py-3 first:pt-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="truncate font-medium">
                                {item.variantName === 'Default'
                                  ? item.productName
                                  : `${item.productName} (${item.variantName})`}
                              </p>
                              <p className="text-muted-foreground text-xs">
                                {formatBDT(line?.unitPrice ?? item.retailPrice)} / {item.unitShort}
                                {line?.offerName ? (
                                  <span className="ml-1.5 font-medium text-emerald-700 dark:text-emerald-400">
                                    · {line.offerName} (-{formatBDT(line.offerDiscount)})
                                  </span>
                                ) : null}
                              </p>
                            </div>
                            <p className="shrink-0 font-bold tabular-nums">
                              {formatBDT(line?.lineTotal ?? 0)}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="size-9"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev
                                      .map((x) =>
                                        x.variantId === item.variantId
                                          ? {
                                              ...x,
                                              quantity: Math.round((x.quantity - 1) * 1000) / 1000,
                                            }
                                          : x,
                                      )
                                      .filter((x) => x.quantity > 0),
                                  )
                                }
                              >
                                <Minus className="size-3.5" />
                              </Button>
                              <Input
                                type="number"
                                min={0.001}
                                step="0.001"
                                className="h-9 w-16 px-2 text-center text-sm"
                                value={item.quantity}
                                onChange={(e) => {
                                  const nextQty = Number(e.target.value);
                                  if (!Number.isFinite(nextQty) || nextQty <= 0) return;
                                  setCart((prev) =>
                                    prev.map((x) =>
                                      x.variantId === item.variantId
                                        ? { ...x, quantity: nextQty }
                                        : x,
                                    ),
                                  );
                                }}
                              />
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                className="size-9"
                                onClick={() =>
                                  setCart((prev) =>
                                    prev.map((x) =>
                                      x.variantId === item.variantId
                                        ? {
                                            ...x,
                                            quantity: Math.round((x.quantity + 1) * 1000) / 1000,
                                          }
                                        : x,
                                    ),
                                  )
                                }
                              >
                                <Plus className="size-3.5" />
                              </Button>
                            </div>

                            <select
                              aria-label={t('sell.discountType')}
                              className="border-input bg-background h-9 rounded-lg border px-2 text-xs"
                              value={item.discountType}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((x) =>
                                    x.variantId === item.variantId
                                      ? {
                                          ...x,
                                          discountType: e.target.value as DiscountType,
                                          discountValue:
                                            e.target.value === 'none' ? 0 : x.discountValue,
                                        }
                                      : x,
                                  ),
                                )
                              }
                            >
                              <option value="none">{t('sell.noDisc')}</option>
                              <option value="percent">% {t('sell.discShort')}</option>
                              <option value="fixed">৳ {t('sell.discShort')}</option>
                            </select>

                            {item.discountType !== 'none' ? (
                              <Input
                                type="number"
                                min={0}
                                step="0.01"
                                className="h-9 w-20 px-2 text-xs"
                                value={item.discountValue || ''}
                                placeholder="0"
                                onChange={(e) =>
                                  setCart((prev) =>
                                    prev.map((x) =>
                                      x.variantId === item.variantId
                                        ? {
                                            ...x,
                                            discountValue: Math.max(0, Number(e.target.value) || 0),
                                          }
                                        : x,
                                    ),
                                  )
                                }
                              />
                            ) : null}

                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              className="ml-auto size-9"
                              onClick={() =>
                                setCart((prev) =>
                                  prev.filter((x) => x.variantId !== item.variantId),
                                )
                              }
                              aria-label={t('common.delete')}
                            >
                              <Trash2 className="text-destructive size-4" />
                            </Button>
                          </div>

                          {item.trackSerials ? (
                            <Input
                              className="h-9 text-xs"
                              placeholder={t('purchases.serialNumbersPlaceholder')}
                              value={item.serialsText}
                              onChange={(e) =>
                                setCart((prev) =>
                                  prev.map((x) =>
                                    x.variantId === item.variantId
                                      ? { ...x, serialsText: e.target.value }
                                      : x,
                                  ),
                                )
                              }
                            />
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Whole-Bill Discount & Totals */}
                {cart.length > 0 ? (
                  <div className="border-border space-y-3 border-t pt-3">
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-xs">
                        {t('sell.billDiscount')}:
                      </span>
                      <select
                        className="border-input bg-background h-9 rounded-lg border px-2 text-xs"
                        value={billDiscountType}
                        onChange={(e) => {
                          const next = e.target.value as DiscountType;
                          setBillDiscountType(next);
                          if (next === 'none') setBillDiscountValue(0);
                        }}
                      >
                        <option value="none">{t('sell.noDisc')}</option>
                        <option value="percent">%</option>
                        <option value="fixed">৳</option>
                      </select>
                      {billDiscountType !== 'none' ? (
                        <Input
                          type="number"
                          min={0}
                          step="0.01"
                          className="h-9 w-24 text-xs"
                          value={billDiscountValue || ''}
                          onChange={(e) =>
                            setBillDiscountValue(Math.max(0, Number(e.target.value) || 0))
                          }
                        />
                      ) : null}
                    </div>

                    <div className="space-y-1 text-sm">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">{t('sell.subtotal')}</span>
                        <span className="tabular-nums">{formatBDT(totals.subtotal)}</span>
                      </div>
                      {totals.offerDiscountTotal +
                        totals.lineDiscountTotal +
                        totals.billDiscountAmount >
                      0 ? (
                        <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                          <span>{t('sell.totalDiscount')}</span>
                          <span className="tabular-nums">
                            -
                            {formatBDT(
                              totals.offerDiscountTotal +
                                totals.lineDiscountTotal +
                                totals.billDiscountAmount,
                            )}
                          </span>
                        </div>
                      ) : null}
                      {totals.vatAmount > 0 ? (
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">
                            {t('sell.vat')} ({activeShop.default_vat_percent}%)
                          </span>
                          <span className="tabular-nums">{formatBDT(totals.vatAmount)}</span>
                        </div>
                      ) : null}
                      <div className="flex justify-between pt-1 text-xl font-bold">
                        <span>{t('sell.grandTotal')}</span>
                        <span className="tabular-nums">{formatBDT(totals.grandTotal)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button type="button" variant="outline" onClick={() => void handleHoldBill()}>
                        <PauseCircle className="size-4" aria-hidden="true" />
                        <span>{t('sell.holdBill')}</span>
                      </Button>
                      <Button
                        type="button"
                        size="lg"
                        className="flex-1 text-base font-bold"
                        onClick={() => setChargeOpen(true)}
                      >
                        {t('sell.chargeButton', { total: formatBDT(totals.grandTotal) })}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {activeTab === 'sales' ? (
        <SalesHistoryTab
          shopId={activeShop.id}
          sales={salesQuery.data ?? []}
          products={posProducts}
          isLoading={salesQuery.isLoading}
          canManage={canManage}
          isOwner={isOwner}
          onViewReceipt={setReceiptSale}
          onChanged={refreshAll}
        />
      ) : null}

      {activeTab === 'quotations' ? (
        <QuotationsTab
          shop={activeShop}
          customers={customers}
          products={posProducts}
          quotations={quotationsQuery.data ?? []}
          isLoading={quotationsQuery.isLoading}
          onConvertToSale={handleConvertQuotation}
          onChanged={refreshAll}
        />
      ) : null}

      {activeTab === 'offers' && canManage ? (
        <OffersAndVouchersTab
          shopId={activeShop.id}
          meta={meta}
          allProducts={productsQuery.data ?? []}
          offers={offers}
          vouchers={vouchersQuery.data ?? []}
          onChanged={refreshAll}
        />
      ) : null}

      {/* Dialogs */}
      <CameraScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleBarcodeScan}
      />

      <QuickCustomerDialog
        key={`qc-${quickCustOpen ? 'open' : 'closed'}`}
        open={quickCustOpen}
        onOpenChange={setQuickCustOpen}
        onCreated={async (cust) => {
          await queryClient.invalidateQueries({ queryKey: ['shop-customers', shopId] });
          setCustomerId(cust.id);
          setPriceTier(cust.customer_type);
        }}
      />

      <ChargeDialog
        key={`charge-${chargeOpen ? 'open' : 'closed'}-${totals.grandTotal}`}
        open={chargeOpen}
        onOpenChange={setChargeOpen}
        grandTotal={totals.grandTotal}
        customer={selectedCustomer}
        settings={settingsQuery.data ?? null}
        isOwner={isOwner}
        submitting={charging}
        onConfirmCharge={handleConfirmCharge}
      />

      <SaleReceiptDialog
        shop={activeShop}
        sale={receiptSale}
        onClose={() => setReceiptSale(null)}
      />

      <Dialog open={heldModalOpen} onOpenChange={setHeldModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('sell.heldBills')}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            {heldBills.map((hb) => (
              <div
                key={hb.id}
                className="border-border flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3"
              >
                <div className="min-w-0">
                  <p className="font-medium break-words">{hb.label}</p>
                  <p className="text-muted-foreground text-xs">
                    {formatDhakaDateTime(hb.created_at, locale)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button type="button" size="sm" onClick={() => void handleResumeHeldBill(hb)}>
                    {t('sell.resume')}
                  </Button>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    onClick={() =>
                      void deleteHeldBill(hb.id).then(() =>
                        queryClient.invalidateQueries({ queryKey: ['shop-held-bills', shopId] }),
                      )
                    }
                  >
                    <Trash2 className="text-destructive size-4" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
