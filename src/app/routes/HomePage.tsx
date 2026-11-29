import { Shield, Store, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/features/auth/AuthProvider';
import { useShop } from '@/features/shops/ShopProvider';

export function HomePage() {
  const { t } = useTranslation();
  const { profile, aal, hasPin } = useAuth();
  const { activeShop, shops, loading } = useShop();

  const isOwner = profile?.role === 'owner';

  return (
    <div className="space-y-6">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success">{t('stage1.badge')}</Badge>
          {profile ? <Badge variant="secondary">{t(`roles.${profile.role}`)}</Badge> : null}
        </div>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
          {t('home.greeting', { name: profile?.full_name ?? '' })}
        </h1>
        <p className="text-muted-foreground text-base">
          {activeShop
            ? t('home.activeShopSubtitle', { shop: activeShop.name })
            : t('home.noShopAssigned')}
        </p>
      </section>

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-36 rounded-xl" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Store className="size-5" aria-hidden="true" />
                <span>{t('home.currentShopCard')}</span>
              </CardTitle>
              <CardDescription>{t('home.currentShopHint')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {activeShop ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <span
                      className="size-3.5 rounded-full"
                      style={{ backgroundColor: activeShop.accent_color }}
                      aria-hidden="true"
                    />
                    <span className="text-lg font-semibold">{activeShop.name}</span>
                  </div>
                  <p className="text-muted-foreground text-sm">
                    {t('shops.invoicePrefix')}:{' '}
                    <span className="font-mono">{activeShop.invoice_prefix}</span>
                    {' · '}
                    {t('home.shopsAccessible', { count: shops.length })}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground text-sm">{t('home.noShopAssigned')}</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Shield className="size-5" aria-hidden="true" />
                <span>{t('home.securityCard')}</span>
              </CardTitle>
              <CardDescription>{t('home.securityHint')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t('home.twoFactorStatus')}</span>
                <Badge variant={aal === 'aal2' ? 'success' : 'secondary'}>
                  {aal === 'aal2' ? t('home.mfaVerified') : t('home.standardSession')}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">{t('home.pinStatus')}</span>
                <Badge variant={hasPin ? 'success' : 'warning'}>
                  {hasPin ? t('security.pinSet') : t('security.pinNotSet')}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t('home.quickActions')}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {isOwner ? (
            <Button asChild>
              <Link to="/settings/staff">
                <Users className="size-4" aria-hidden="true" />
                <span>{t('staff.title')}</span>
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <Link to="/settings/security">
              <Shield className="size-4" aria-hidden="true" />
              <span>{t('security.title')}</span>
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
