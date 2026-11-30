import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/features/auth/AuthProvider';
import { fetchProductsForShop, fetchShopCatalogMeta } from '@/features/products/api';
import {
  buildVariantPickerOptions,
  fetchDamages,
  fetchExpiringBatches,
  fetchPurchaseOrders,
  fetchPurchaseReturns,
  fetchPurchases,
  fetchStockCounts,
  fetchStockTransfers,
  fetchSuppliers,
} from '@/features/purchases/api';
import { PurchaseOrdersTab } from '@/features/purchases/components/PurchaseOrdersTab';
import { PurchasesTab } from '@/features/purchases/components/PurchasesTab';
import { RecordPurchaseDialog } from '@/features/purchases/components/RecordPurchaseDialog';
import { StockControlTab } from '@/features/purchases/components/StockControlTab';
import { SuppliersTab } from '@/features/purchases/components/SuppliersTab';
import type { PurchaseOrderWithDetails, PurchasesHubTab } from '@/features/purchases/types';
import { useShop } from '@/features/shops/ShopProvider';

const HUB_TABS: PurchasesHubTab[] = ['purchases', 'suppliers', 'orders', 'stock_control'];

export function PurchasesPage() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const { activeShop, shops } = useShop();
  const queryClient = useQueryClient();

  const isOwner = profile?.role === 'owner';
  const shopId = activeShop?.id ?? null;

  const [activeTab, setActiveTab] = React.useState<PurchasesHubTab>('purchases');
  const [purchaseDialogOpen, setPurchaseDialogOpen] = React.useState(false);
  const [convertingOrder, setConvertingOrder] = React.useState<PurchaseOrderWithDetails | null>(
    null,
  );

  const metaQuery = useQuery({
    queryKey: ['shop-catalog-meta', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchShopCatalogMeta(shopId as string),
  });

  const productsQuery = useQuery({
    queryKey: ['shop-products', shopId, true],
    enabled: shopId !== null && metaQuery.data !== undefined,
    queryFn: () => {
      if (!shopId || !metaQuery.data) return Promise.resolve([]);
      return fetchProductsForShop(shopId, true, metaQuery.data);
    },
  });

  const suppliersQuery = useQuery({
    queryKey: ['shop-suppliers', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchSuppliers(shopId as string),
  });

  const variants = React.useMemo(
    () => buildVariantPickerOptions(productsQuery.data ?? []),
    [productsQuery.data],
  );
  const suppliers = React.useMemo(() => suppliersQuery.data ?? [], [suppliersQuery.data]);
  const meta = metaQuery.data ?? { categories: [], brands: [], units: [], customFields: [] };

  const purchasesQuery = useQuery({
    queryKey: ['shop-purchases', shopId, suppliers.length, variants.length],
    enabled:
      shopId !== null && suppliersQuery.data !== undefined && productsQuery.data !== undefined,
    queryFn: () => fetchPurchases(shopId as string, suppliers, variants),
  });

  const returnsQuery = useQuery({
    queryKey: ['shop-purchase-returns', shopId, suppliers.length, variants.length],
    enabled:
      shopId !== null && suppliersQuery.data !== undefined && productsQuery.data !== undefined,
    queryFn: () => fetchPurchaseReturns(shopId as string, suppliers, variants),
  });

  const ordersQuery = useQuery({
    queryKey: ['shop-purchase-orders', shopId, suppliers.length, variants.length],
    enabled:
      shopId !== null && suppliersQuery.data !== undefined && productsQuery.data !== undefined,
    queryFn: () => fetchPurchaseOrders(shopId as string, suppliers, variants),
  });

  const damagesQuery = useQuery({
    queryKey: ['shop-damages', shopId, variants.length],
    enabled: shopId !== null && productsQuery.data !== undefined,
    queryFn: () => fetchDamages(shopId as string, variants),
  });

  const expiringQuery = useQuery({
    queryKey: ['shop-expiring-batches', shopId, variants.length],
    enabled: shopId !== null && productsQuery.data !== undefined,
    queryFn: () => fetchExpiringBatches(shopId as string, variants, 30),
  });

  const stockCountsQuery = useQuery({
    queryKey: ['shop-stock-counts', shopId, variants.length],
    enabled: shopId !== null && productsQuery.data !== undefined,
    queryFn: () => fetchStockCounts(shopId as string, variants),
  });

  const transfersQuery = useQuery({
    queryKey: ['stock-transfers', shops.length],
    enabled: isOwner && shops.length >= 2,
    queryFn: () => fetchStockTransfers(shops),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-products', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-stock-summary', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-suppliers', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-purchases', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-purchase-returns', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-purchase-orders', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-damages', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-expiring-batches', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-stock-counts', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['supplier-statement'] }),
      queryClient.invalidateQueries({ queryKey: ['stock-transfers'] }),
      queryClient.invalidateQueries({ queryKey: ['transfer-variants'] }),
    ]);
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ['shop-suppliers', shopId] }),
      queryClient.refetchQueries({ queryKey: ['shop-products', shopId] }),
    ]);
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('purchases.pageTitle')}</h1>
        <p className="text-muted-foreground mt-0.5 text-sm">{activeShop.name}</p>
      </div>

      {/* Main Stage 3 Tabs */}
      <div className="flex flex-wrap gap-2">
        {HUB_TABS.map((tab) => (
          <Button
            key={tab}
            type="button"
            size="sm"
            variant={activeTab === tab ? 'default' : 'outline'}
            onClick={() => setActiveTab(tab)}
          >
            {t(`purchases.tab_${tab}`)}
          </Button>
        ))}
      </div>

      {activeTab === 'purchases' ? (
        <PurchasesTab
          shopId={activeShop.id}
          suppliers={suppliers}
          variants={variants}
          purchases={purchasesQuery.data ?? []}
          returns={returnsQuery.data ?? []}
          isLoading={purchasesQuery.isLoading || suppliersQuery.isLoading}
          onOpenRecordPurchase={() => {
            setConvertingOrder(null);
            setPurchaseDialogOpen(true);
          }}
          onChanged={refreshAll}
        />
      ) : null}

      {activeTab === 'suppliers' ? (
        <SuppliersTab
          shop={activeShop}
          suppliers={suppliers}
          isLoading={suppliersQuery.isLoading}
          isOwner={isOwner}
          onChanged={refreshAll}
        />
      ) : null}

      {activeTab === 'orders' ? (
        <PurchaseOrdersTab
          shop={activeShop}
          suppliers={suppliers}
          variants={variants}
          orders={ordersQuery.data ?? []}
          isLoading={ordersQuery.isLoading}
          onConvertOrder={(order) => {
            setConvertingOrder(order);
            setPurchaseDialogOpen(true);
          }}
          onChanged={refreshAll}
        />
      ) : null}

      {activeTab === 'stock_control' ? (
        <StockControlTab
          activeShop={activeShop}
          shops={shops}
          isOwner={isOwner}
          meta={meta}
          variants={variants}
          damages={damagesQuery.data ?? []}
          expiringBatches={expiringQuery.data ?? []}
          stockCounts={stockCountsQuery.data ?? []}
          transfers={transfersQuery.data ?? []}
          onChanged={refreshAll}
        />
      ) : null}

      <RecordPurchaseDialog
        key={`${convertingOrder?.id ?? 'direct'}-${purchaseDialogOpen ? 'open' : 'closed'}`}
        open={purchaseDialogOpen}
        onOpenChange={(next) => {
          setPurchaseDialogOpen(next);
          if (!next) setConvertingOrder(null);
        }}
        shopId={activeShop.id}
        suppliers={suppliers}
        variants={variants}
        fromOrder={convertingOrder}
        isOwner={isOwner}
        onSaved={refreshAll}
      />
    </div>
  );
}
