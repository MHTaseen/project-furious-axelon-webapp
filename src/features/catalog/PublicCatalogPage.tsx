import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import { MessageCircle, Package, Search, Store } from 'lucide-react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { formatBDT } from '@/lib/format';
import { getSupabaseClient } from '@/lib/supabase';

interface PublicCatalogVariant {
  id: string;
  variant_name: string;
  retail_price: number;
  in_stock: boolean;
}

interface PublicCatalogItem {
  product_id: string;
  name: string;
  description: string;
  part_number: string | null;
  category_name: string;
  brand_name: string;
  photo_url: string | null;
  variants: PublicCatalogVariant[];
}

interface PublicCatalogPayload {
  shop: {
    name: string;
    slug: string;
    shop_type: string;
    phone: string | null;
    address: string;
    accent_color: string;
  };
  items: PublicCatalogItem[];
}

async function fetchPublicCatalog(slug: string): Promise<PublicCatalogPayload | null> {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_public_catalog', { p_shop_slug: slug });
  if (error || !data) return null;
  return data as unknown as PublicCatalogPayload;
}

function buildWhatsAppOrderUrl(
  phone: string | null,
  shopName: string,
  productText: string,
): string {
  const cleanDigits = (phone ?? '').replace(/[^0-9]/g, '');
  const message = encodeURIComponent(
    `Assalamu Alaikum ${shopName}, I would like to ask about: ${productText}`,
  );
  if (cleanDigits.length >= 10) {
    return `https://wa.me/${cleanDigits}?text=${message}`;
  }
  return `https://wa.me/?text=${message}`;
}

export function PublicCatalogPage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const [search, setSearch] = React.useState('');
  const [selectedCategory, setSelectedCategory] = React.useState<string>('all');

  const catalogQuery = useQuery({
    queryKey: ['public-catalog', slug],
    enabled: slug.trim().length > 0,
    queryFn: () => fetchPublicCatalog(slug),
  });

  const payload = catalogQuery.data;
  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const item of payload?.items ?? []) {
      if (item.category_name) set.add(item.category_name);
    }
    return Array.from(set).sort();
  }, [payload]);

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (payload?.items ?? []).filter((item) => {
      if (selectedCategory !== 'all' && item.category_name !== selectedCategory) return false;
      if (!q) return true;
      const hay = [
        item.name,
        item.description,
        item.part_number ?? '',
        item.category_name,
        item.brand_name,
        ...item.variants.map((v) => v.variant_name),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [payload, search, selectedCategory]);

  if (catalogQuery.isLoading) {
    return (
      <div className="bg-background min-h-dvh p-6">
        <div className="mx-auto max-w-5xl space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!payload) {
    return (
      <div className="bg-background flex min-h-dvh items-center justify-center p-6">
        <Card className="w-full max-w-md text-center">
          <CardContent className="space-y-3 py-10">
            <Store className="text-muted-foreground mx-auto size-10" aria-hidden="true" />
            <h1 className="text-xl font-bold">{t('catalog.unavailableTitle')}</h1>
            <p className="text-muted-foreground text-sm">{t('catalog.unavailableDesc')}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const accent = payload.shop.accent_color || '#2563eb';
  const nextLang = i18n.language === 'bn' ? 'en' : 'bn';

  return (
    <div className="bg-background text-foreground min-h-dvh">
      <div className="h-2 w-full" style={{ backgroundColor: accent }} aria-hidden="true" />
      <header className="bg-card border-border border-b">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <span
                className="flex size-10 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: accent }}
              >
                <Store className="size-5" aria-hidden="true" />
              </span>
              <div>
                <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
                  {payload.shop.name}
                </h1>
                {payload.shop.address ? (
                  <p className="text-muted-foreground text-xs">{payload.shop.address}</p>
                ) : null}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void i18n.changeLanguage(nextLang)}
            >
              {nextLang === 'bn' ? 'বাংলা' : 'EN'}
            </Button>
            {payload.shop.phone ? (
              <Button asChild size="sm" style={{ backgroundColor: accent, color: '#ffffff' }}>
                <a
                  href={buildWhatsAppOrderUrl(
                    payload.shop.phone,
                    payload.shop.name,
                    'your products',
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <MessageCircle className="size-4" aria-hidden="true" />
                  <span>{t('catalog.whatsappShop')}</span>
                </a>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-4 py-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('catalog.searchPlaceholder')}
              className="pl-10"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              variant={selectedCategory === 'all' ? 'default' : 'outline'}
              onClick={() => setSelectedCategory('all')}
            >
              {t('common.all')}
            </Button>
            {categories.map((cat) => (
              <Button
                key={cat}
                type="button"
                size="sm"
                variant={selectedCategory === cat ? 'default' : 'outline'}
                onClick={() => setSelectedCategory(cat)}
              >
                {cat}
              </Button>
            ))}
          </div>
        </div>

        {filteredItems.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center">
              <Package className="text-muted-foreground mx-auto mb-2 size-8" aria-hidden="true" />
              <p className="text-muted-foreground text-sm">{t('catalog.noItems')}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredItems.map((item) => {
              const anyInStock = item.variants.some((v) => v.in_stock);
              const prices = item.variants.map((v) => Number(v.retail_price));
              const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
              const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
              return (
                <Card key={item.product_id} className="flex flex-col overflow-hidden">
                  {item.photo_url ? (
                    <img
                      src={item.photo_url}
                      alt={item.name}
                      loading="lazy"
                      className="bg-muted h-44 w-full object-cover"
                    />
                  ) : (
                    <div className="bg-muted/50 flex h-36 items-center justify-center">
                      <Package className="text-muted-foreground/50 size-10" aria-hidden="true" />
                    </div>
                  )}
                  <CardContent className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="leading-snug font-semibold">{item.name}</h2>
                        <p className="text-muted-foreground text-xs">
                          {[item.brand_name, item.category_name, item.part_number]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      </div>
                      <Badge variant={anyInStock ? 'success' : 'secondary'}>
                        {anyInStock ? t('catalog.inStock') : t('catalog.outOfStock')}
                      </Badge>
                    </div>

                    {item.description ? (
                      <p className="text-muted-foreground line-clamp-2 text-xs">
                        {item.description}
                      </p>
                    ) : null}

                    <div className="text-lg font-bold" style={{ color: accent }}>
                      {minPrice === maxPrice
                        ? formatBDT(minPrice)
                        : `${formatBDT(minPrice)} – ${formatBDT(maxPrice)}`}
                    </div>

                    {item.variants.length > 1 ? (
                      <div className="flex flex-wrap gap-1">
                        {item.variants.slice(0, 6).map((v) => (
                          <Badge key={v.id} variant={v.in_stock ? 'outline' : 'secondary'}>
                            {v.variant_name}
                          </Badge>
                        ))}
                      </div>
                    ) : null}

                    <div className="mt-auto pt-2">
                      <Button asChild size="sm" variant="outline" className="w-full">
                        <a
                          href={buildWhatsAppOrderUrl(
                            payload.shop.phone,
                            payload.shop.name,
                            `${item.name} (${formatBDT(minPrice)})`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle className="size-4 text-emerald-600" aria-hidden="true" />
                          <span>{t('catalog.askOnWhatsApp')}</span>
                        </a>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
