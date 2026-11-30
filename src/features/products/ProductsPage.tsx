import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Camera,
  Download,
  Filter,
  Package,
  Plus,
  Printer,
  Search,
  Sliders,
  Upload,
} from 'lucide-react';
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
  fetchProductsForShop,
  fetchShopCatalogMeta,
  fetchStockSummary,
} from '@/features/products/api';
import { useKeyboardBarcodeScanner } from '@/features/products/barcode';
import { BarcodeLabelDialog } from '@/features/products/components/BarcodeLabelDialog';
import { CameraScannerDialog } from '@/features/products/components/CameraScannerDialog';
import { CatalogSettingsDialog } from '@/features/products/components/CatalogSettingsDialog';
import { ExcelImportDialog } from '@/features/products/components/ExcelImportDialog';
import { ProductDetailDialog } from '@/features/products/components/ProductDetailDialog';
import { ProductFormDialog } from '@/features/products/components/ProductFormDialog';
import { exportProductsToExcel } from '@/features/products/excel';
import type {
  ProductFilterState,
  ProductSortOption,
  ProductViewTab,
  ProductWithDetails,
  StockStatusFilter,
} from '@/features/products/types';
import { useShop } from '@/features/shops/ShopProvider';
import { formatBDT, formatQty, getDhakaISODate } from '@/lib/format';

const PAGE_SIZE = 20;

const INITIAL_FILTERS: ProductFilterState = {
  search: '',
  categoryId: '',
  brandId: '',
  stockStatus: 'all',
  productType: 'all',
  customFieldKey: '',
  customFieldValue: '',
  sortBy: 'newest',
  deadStockDays: 30,
};

export function ProductsPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { profile } = useAuth();
  const { activeShop } = useShop();
  const queryClient = useQueryClient();

  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const canSeeCosts = canManage;

  const [viewTab, setViewTab] = React.useState<ProductViewTab>('all');
  const [filters, setFilters] = React.useState<ProductFilterState>(INITIAL_FILTERS);
  const [page, setPage] = React.useState(1);
  const [filterDrawerOpen, setFilterDrawerOpen] = React.useState(false);
  const [scannerOpen, setScannerOpen] = React.useState(false);
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<ProductWithDetails | null>(null);
  const [viewingProductId, setViewingProductId] = React.useState<string | null>(null);
  const [labelsOpen, setLabelsOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [catalogSettingsOpen, setCatalogSettingsOpen] = React.useState(false);

  const [renderNow] = React.useState(() => Date.now());
  const shopId = activeShop?.id ?? null;

  const metaQuery = useQuery({
    queryKey: ['shop-catalog-meta', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchShopCatalogMeta(shopId as string),
  });

  const productsQuery = useQuery({
    queryKey: ['shop-products', shopId, canSeeCosts],
    enabled: shopId !== null && metaQuery.data !== undefined,
    queryFn: () => {
      if (!shopId || !metaQuery.data) return Promise.resolve([]);
      return fetchProductsForShop(shopId, canSeeCosts, metaQuery.data);
    },
  });

  const summaryQuery = useQuery({
    queryKey: ['shop-stock-summary', shopId],
    enabled: shopId !== null,
    queryFn: () => fetchStockSummary(shopId),
  });

  const products = React.useMemo(() => productsQuery.data ?? [], [productsQuery.data]);
  const meta = metaQuery.data ?? { categories: [], brands: [], units: [], customFields: [] };
  const viewingProduct = React.useMemo(
    () => (viewingProductId ? (products.find((p) => p.id === viewingProductId) ?? null) : null),
    [products, viewingProductId],
  );

  // Support USB / Bluetooth barcode scanners automatically on the Products screen
  const handleBarcodeDetected = React.useCallback(
    (code: string) => {
      const normalized = code.trim().toLowerCase();
      const matched = products.find((p) =>
        p.variants.some(
          (v) => v.barcode?.toLowerCase() === normalized || v.sku?.toLowerCase() === normalized,
        ),
      );
      if (matched) {
        setViewingProductId(matched.id);
      } else {
        setFilters((prev) => ({ ...prev, search: code.trim() }));
        showToast({
          title: t('products.barcodeFiltered', { code: code.trim() }),
          variant: 'info',
        });
      }
    },
    [products, showToast, t],
  );

  useKeyboardBarcodeScanner(
    handleBarcodeDetected,
    !formOpen && !importOpen && !catalogSettingsOpen && !labelsOpen && !viewingProductId,
  );

  const filteredProducts = React.useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const soonThreshold = getDhakaISODate(renderNow + 30 * 24 * 60 * 60 * 1000);
    const deadCutoff = renderNow - filters.deadStockDays * 24 * 60 * 60 * 1000;

    const result = products.filter((p) => {
      if (viewTab === 'low_stock' && !p.is_low_stock && !p.is_out_of_stock) return false;
      if (viewTab === 'reorder' && !p.is_low_stock && !p.is_out_of_stock) return false;
      if (viewTab === 'dead_stock') {
        const updatedMs = new Date(p.updated_at).getTime();
        if (p.total_stock <= 0 || updatedMs > deadCutoff) return false;
      }

      if (filters.categoryId && p.category_id !== filters.categoryId) return false;
      if (filters.brandId && p.brand_id !== filters.brandId) return false;
      if (filters.productType !== 'all' && p.product_type !== filters.productType) return false;

      if (filters.stockStatus === 'in_stock' && p.total_stock <= 0) return false;
      if (filters.stockStatus === 'low_stock' && !p.is_low_stock) return false;
      if (filters.stockStatus === 'out_of_stock' && !p.is_out_of_stock) return false;
      if (
        filters.stockStatus === 'expiring' &&
        (!p.nearest_expiry || p.nearest_expiry > soonThreshold)
      ) {
        return false;
      }

      if (filters.customFieldKey && filters.customFieldValue.trim()) {
        const cfObj =
          p.custom_fields && typeof p.custom_fields === 'object' && !Array.isArray(p.custom_fields)
            ? (p.custom_fields as Record<string, unknown>)
            : {};
        const val = String(cfObj[filters.customFieldKey] ?? '').toLowerCase();
        if (!val.includes(filters.customFieldValue.trim().toLowerCase())) return false;
      }

      if (!q) return true;

      const haystack = [
        p.name,
        p.part_number ?? '',
        p.category?.name ?? '',
        p.brand?.name ?? '',
        ...p.compatible_models,
        ...p.serial_numbers_in_stock,
        ...p.variants.flatMap((v) => [
          v.variant_name,
          v.sku ?? '',
          v.barcode ?? '',
          JSON.stringify(v.attributes ?? {}),
        ]),
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });

    result.sort((a, b) => {
      switch (filters.sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'stock_asc':
          return a.total_stock - b.total_stock;
        case 'stock_desc':
          return b.total_stock - a.total_stock;
        case 'price_asc':
          return a.min_retail_price - b.min_retail_price;
        case 'price_desc':
          return b.max_retail_price - a.max_retail_price;
        default:
          return b.created_at.localeCompare(a.created_at);
      }
    });

    return result;
  }, [products, filters, viewTab, renderNow]);

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filteredProducts.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const activeFilterCount = [
    filters.categoryId,
    filters.brandId,
    filters.stockStatus !== 'all' ? filters.stockStatus : '',
    filters.productType !== 'all' ? filters.productType : '',
    filters.customFieldKey && filters.customFieldValue ? 'cf' : '',
  ].filter(Boolean).length;

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-catalog-meta', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-products', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-stock-summary', shopId] }),
      queryClient.invalidateQueries({ queryKey: ['product-detail'] }),
    ]);
    await Promise.all([
      queryClient.refetchQueries({ queryKey: ['shop-products', shopId] }),
      queryClient.refetchQueries({ queryKey: ['shop-stock-summary', shopId] }),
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
      {/* Header & Main Action */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('nav.products')}</h1>
          <p className="text-muted-foreground mt-0.5 text-sm">{activeShop.name}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {canManage ? (
            <Button
              type="button"
              onClick={() => {
                setEditingProduct(null);
                setFormOpen(true);
              }}
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>{t('products.addProduct')}</span>
            </Button>
          ) : null}

          <Button type="button" variant="outline" size="sm" onClick={() => setLabelsOpen(true)}>
            <Printer className="size-4" aria-hidden="true" />
            <span>{t('products.labelsShort')}</span>
          </Button>

          {canManage ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setImportOpen(true)}>
              <Upload className="size-4" aria-hidden="true" />
              <span>{t('products.importShort')}</span>
            </Button>
          ) : null}

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={products.length === 0}
            onClick={() =>
              void exportProductsToExcel(
                activeShop.name,
                filteredProducts,
                meta.customFields,
                canSeeCosts,
              )
            }
          >
            <Download className="size-4" aria-hidden="true" />
            <span>{t('products.exportShort')}</span>
          </Button>

          {canManage ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={() => setCatalogSettingsOpen(true)}
              aria-label={t('products.catalogSettingsTitle')}
            >
              <Sliders className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>

      {/* Stock Valuation Summary Cards (Cost Value Hidden for Cashiers) */}
      {summaryQuery.isLoading ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
          <Skeleton className="h-24 rounded-xl" />
        </div>
      ) : summaryQuery.data ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('products.totalItems')}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {summaryQuery.data.total_products}
              </p>
              <p className="text-muted-foreground text-xs">
                {t('products.unitsInStock', { count: summaryQuery.data.total_stock_units })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('products.lowAndOut')}
              </p>
              <p className="mt-1 text-2xl font-bold tabular-nums">
                {summaryQuery.data.low_stock_variants + summaryQuery.data.out_of_stock_variants}
              </p>
              <p className="text-muted-foreground text-xs">
                {t('products.lowOutDetail', {
                  low: summaryQuery.data.low_stock_variants,
                  out: summaryQuery.data.out_of_stock_variants,
                })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <p className="text-muted-foreground text-xs font-medium uppercase">
                {t('products.stockValueSelling')}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {formatBDT(summaryQuery.data.total_retail_value)}
              </p>
            </CardContent>
          </Card>

          {canSeeCosts && summaryQuery.data.total_cost_value !== null ? (
            <Card>
              <CardContent className="p-4">
                <p className="text-muted-foreground text-xs font-medium uppercase">
                  {t('products.stockValueCost')}
                </p>
                <p className="mt-1 text-xl font-bold tabular-nums">
                  {formatBDT(summaryQuery.data.total_cost_value)}
                </p>
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {/* View Tabs (All, Low Stock, Dead Stock, Reorder Suggestions) */}
      <div className="flex flex-wrap gap-2">
        {(['all', 'low_stock', 'dead_stock', 'reorder'] as ProductViewTab[]).map((tabKey) => (
          <Button
            key={tabKey}
            type="button"
            size="sm"
            variant={viewTab === tabKey ? 'default' : 'outline'}
            onClick={() => {
              setViewTab(tabKey);
              setPage(1);
            }}
          >
            {t(`products.view_${tabKey}`)}
          </Button>
        ))}

        {viewTab === 'dead_stock' ? (
          <select
            value={filters.deadStockDays}
            onChange={(e) =>
              setFilters((prev) => ({
                ...prev,
                deadStockDays: Number(e.target.value) as 30 | 60 | 90,
              }))
            }
            aria-label={t('products.deadStockDays')}
            className="border-input bg-card min-h-11 rounded-lg border px-3 text-sm"
          >
            <option value={30}>30 {t('products.days')}</option>
            <option value={60}>60 {t('products.days')}</option>
            <option value={90}>90 {t('products.days')}</option>
          </select>
        ) : null}
      </div>

      {/* Fast Search + Camera Scan + Filters Slide-out Trigger */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            value={filters.search}
            onChange={(e) => {
              setFilters((prev) => ({ ...prev, search: e.target.value }));
              setPage(1);
            }}
            placeholder={t('products.searchPlaceholder')}
            className="pl-10"
            aria-label={t('products.searchPlaceholder')}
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
        <Button
          type="button"
          variant="outline"
          onClick={() => setFilterDrawerOpen(true)}
          aria-label={t('products.filters')}
        >
          <Filter className="size-4" aria-hidden="true" />
          <span className="hidden sm:inline">{t('products.filters')}</span>
          {activeFilterCount > 0 ? <Badge variant="default">{activeFilterCount}</Badge> : null}
        </Button>
      </div>

      {/* Products List */}
      {productsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : pageItems.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <Package className="text-muted-foreground size-10" aria-hidden="true" />
            <div className="space-y-1">
              <p className="font-semibold">{t('products.emptyTitle')}</p>
              <p className="text-muted-foreground text-sm">{t('products.emptySubtitle')}</p>
            </div>
            {canManage ? (
              <Button
                type="button"
                onClick={() => {
                  setEditingProduct(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('products.addProduct')}</span>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {pageItems.map((product) => {
            const firstPhoto = product.photo_urls[0];
            const reorderSuggested = Math.max(
              0,
              Math.ceil(product.low_stock_alert * 2 - product.total_stock),
            );
            return (
              <Card
                key={product.id}
                className="hover:border-primary/40 cursor-pointer transition-colors"
                onClick={() => setViewingProductId(product.id)}
              >
                <CardContent className="flex items-center gap-4 p-4">
                  {firstPhoto ? (
                    <img
                      src={firstPhoto}
                      alt={product.name}
                      className="size-14 shrink-0 rounded-lg border object-cover"
                    />
                  ) : (
                    <div className="bg-muted flex size-14 shrink-0 items-center justify-center rounded-lg">
                      <Package className="text-muted-foreground size-6" aria-hidden="true" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-base font-semibold">{product.name}</p>
                      {product.variants.length > 1 ? (
                        <Badge variant="secondary">
                          {product.variants.length} {t('products.variantsShort')}
                        </Badge>
                      ) : null}
                      {product.product_type === 'combo' ? (
                        <Badge variant="outline">{t('products.typeCombo')}</Badge>
                      ) : null}
                    </div>
                    <p className="text-muted-foreground truncate text-xs sm:text-sm">
                      {[
                        product.category?.name,
                        product.brand?.name,
                        product.part_number ? `#${product.part_number}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {viewTab === 'reorder' && reorderSuggested > 0 ? (
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                        {t('products.suggestedReorder', {
                          qty: reorderSuggested,
                          unit: product.unit?.short_name ?? '',
                        })}
                      </p>
                    ) : null}
                  </div>

                  <div className="shrink-0 space-y-1 text-right">
                    <p className="text-base font-bold tabular-nums">
                      {product.min_retail_price === product.max_retail_price
                        ? formatBDT(product.min_retail_price)
                        : `${formatBDT(product.min_retail_price)} – ${formatBDT(product.max_retail_price)}`}
                    </p>
                    <Badge
                      variant={
                        product.is_out_of_stock || product.is_low_stock ? 'warning' : 'success'
                      }
                    >
                      {formatQty(product.total_stock)} {product.unit?.short_name ?? ''}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {totalPages > 1 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                {t('products.prevPage')}
              </Button>
              <span className="text-muted-foreground text-sm">
                {safePage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                {t('products.nextPage')}
              </Button>
            </div>
          ) : null}
        </div>
      )}

      {/* Filter Panel Dialog (keeps main screen uncluttered per Section 4) */}
      <Dialog open={filterDrawerOpen} onOpenChange={setFilterDrawerOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('products.filters')}</DialogTitle>
            <DialogDescription>{t('products.filtersSubtitle')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('products.category')}</Label>
              <select
                value={filters.categoryId}
                onChange={(e) => setFilters((p) => ({ ...p, categoryId: e.target.value }))}
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
              >
                <option value="">{t('products.allCategories')}</option>
                {meta.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>{t('products.brand')}</Label>
              <select
                value={filters.brandId}
                onChange={(e) => setFilters((p) => ({ ...p, brandId: e.target.value }))}
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
              >
                <option value="">{t('products.allBrands')}</option>
                {meta.brands.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('products.stockStatus')}</Label>
                <select
                  value={filters.stockStatus}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, stockStatus: e.target.value as StockStatusFilter }))
                  }
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                >
                  <option value="all">{t('products.stockAll')}</option>
                  <option value="in_stock">{t('products.stockInOnly')}</option>
                  <option value="low_stock">{t('products.view_low_stock')}</option>
                  <option value="out_of_stock">{t('products.stockOutOnly')}</option>
                  <option value="expiring">{t('products.expiringSoon')}</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.sortBy')}</Label>
                <select
                  value={filters.sortBy}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, sortBy: e.target.value as ProductSortOption }))
                  }
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                >
                  <option value="newest">{t('products.sortNewest')}</option>
                  <option value="name_asc">{t('products.sortName')}</option>
                  <option value="stock_asc">{t('products.sortStockLow')}</option>
                  <option value="stock_desc">{t('products.sortStockHigh')}</option>
                  <option value="price_asc">{t('products.sortPriceLow')}</option>
                  <option value="price_desc">{t('products.sortPriceHigh')}</option>
                </select>
              </div>
            </div>

            {meta.customFields.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>{t('products.tab_customFields')}</Label>
                  <select
                    value={filters.customFieldKey}
                    onChange={(e) => setFilters((p) => ({ ...p, customFieldKey: e.target.value }))}
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  >
                    <option value="">—</option>
                    {meta.customFields.map((cf) => (
                      <option key={cf.id} value={cf.field_key}>
                        {cf.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label>{t('products.customFieldValue')}</Label>
                  <Input
                    value={filters.customFieldValue}
                    onChange={(e) =>
                      setFilters((p) => ({ ...p, customFieldValue: e.target.value }))
                    }
                  />
                </div>
              </div>
            ) : null}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setFilters(INITIAL_FILTERS);
                setPage(1);
              }}
            >
              {t('products.resetFilters')}
            </Button>
            <Button type="button" onClick={() => setFilterDrawerOpen(false)}>
              {t('common.done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialogs */}
      <CameraScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleBarcodeDetected}
      />

      {canManage ? (
        <ProductFormDialog
          key={`${editingProduct?.id ?? 'new'}-${formOpen ? 'open' : 'closed'}`}
          open={formOpen}
          onOpenChange={setFormOpen}
          shop={activeShop}
          meta={meta}
          allProducts={products}
          editingProduct={editingProduct}
          onSaved={refreshAll}
          onMetaChanged={refreshAll}
          onOpenExistingProduct={(existingId) => {
            setFormOpen(false);
            setViewingProductId(existingId);
          }}
        />
      ) : null}

      <ProductDetailDialog
        key={viewingProductId ?? 'none'}
        product={viewingProduct}
        onClose={() => setViewingProductId(null)}
        canManage={canManage}
        canSeeCosts={canSeeCosts}
        isOwner={isOwner}
        onEdit={(prod) => {
          setEditingProduct(prod);
          setFormOpen(true);
        }}
        onChanged={refreshAll}
      />

      <BarcodeLabelDialog open={labelsOpen} onOpenChange={setLabelsOpen} products={products} />

      {canManage ? (
        <ExcelImportDialog
          open={importOpen}
          onOpenChange={setImportOpen}
          shop={activeShop}
          customFields={meta.customFields}
          onImported={refreshAll}
        />
      ) : null}

      {canManage ? (
        <CatalogSettingsDialog
          open={catalogSettingsOpen}
          onOpenChange={setCatalogSettingsOpen}
          shopId={activeShop.id}
          isOwner={isOwner}
          meta={meta}
          onChanged={refreshAll}
        />
      ) : null}
    </div>
  );
}
