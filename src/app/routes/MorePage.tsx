import {
  ChevronRight,
  Contact,
  Lock,
  LogOut,
  Shield,
  Truck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAuth } from '@/features/auth/AuthProvider';
import { useShop } from '@/features/shops/ShopProvider';

export function MorePage() {
  const { t } = useTranslation();
  const { profile, lockNow, signOut } = useAuth();
  const { activeShop } = useShop();
  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const showRepairs = activeShop?.shop_type === 'bike_parts';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('nav.more')}</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          {profile?.full_name} (@{profile?.username})
        </p>
      </div>

      <Card>
        <CardContent className="divide-border divide-y p-2">
          <Link
            to="/customers"
            className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Contact className="text-primary size-5" aria-hidden="true" />
              <div>
                <p className="font-medium">{t('nav.customers')}</p>
                <p className="text-muted-foreground text-xs">{t('customers.menuSubtitle')}</p>
              </div>
            </div>
            <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
          </Link>

          {showRepairs ? (
            <Link
              to="/repairs"
              className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Wrench className="text-primary size-5" aria-hidden="true" />
                <div>
                  <p className="font-medium">{t('repairs.title')}</p>
                  <p className="text-muted-foreground text-xs">{t('repairs.menuSubtitle')}</p>
                </div>
              </div>
              <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
            </Link>
          ) : null}

          {canManage ? (
            <>
              <Link
                to="/purchases"
                className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Truck className="text-primary size-5" aria-hidden="true" />
                  <div>
                    <p className="font-medium">{t('nav.purchases')}</p>
                    <p className="text-muted-foreground text-xs">{t('purchases.menuSubtitle')}</p>
                  </div>
                </div>
                <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
              </Link>
              <Link
                to="/money"
                className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="text-primary size-5" aria-hidden="true" />
                  <div>
                    <p className="font-medium">{t('nav.money')}</p>
                    <p className="text-muted-foreground text-xs">{t('money.menuSubtitle')}</p>
                  </div>
                </div>
                <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
              </Link>
            </>
          ) : null}

          {isOwner ? (
            <Link
              to="/settings/staff"
              className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Users className="text-primary size-5" aria-hidden="true" />
                <div>
                  <p className="font-medium">{t('staff.title')}</p>
                  <p className="text-muted-foreground text-xs">{t('staff.subtitle')}</p>
                </div>
              </div>
              <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
            </Link>
          ) : null}

          <Link
            to="/settings/security"
            className="hover:bg-accent flex min-h-14 items-center justify-between gap-3 rounded-lg px-4 py-3 transition-colors"
          >
            <div className="flex items-center gap-3">
              <Shield className="text-primary size-5" aria-hidden="true" />
              <div>
                <p className="font-medium">{t('security.title')}</p>
                <p className="text-muted-foreground text-xs">{t('security.subtitle')}</p>
              </div>
            </div>
            <ChevronRight className="text-muted-foreground size-5" aria-hidden="true" />
          </Link>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between rounded-xl border p-4">
        <div>
          <p className="text-sm font-medium">{t('more.roleLabel')}</p>
          <p className="text-muted-foreground text-xs">@{profile?.username}</p>
        </div>
        {profile ? <Badge variant="secondary">{t(`roles.${profile.role}`)}</Badge> : null}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="outline" className="flex-1" onClick={lockNow}>
          <Lock className="size-4" aria-hidden="true" />
          <span>{t('lock.lockNow')}</span>
        </Button>
        <Button
          type="button"
          variant="destructive"
          className="flex-1"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4" aria-hidden="true" />
          <span>{t('auth.signOut')}</span>
        </Button>
      </div>
    </div>
  );
}
