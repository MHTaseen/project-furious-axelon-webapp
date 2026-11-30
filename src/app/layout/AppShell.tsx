import * as React from 'react';
import {
  BarChart3,
  Check,
  ChevronDown,
  Contact,
  Home,
  Languages,
  Lock,
  LogOut,
  Menu,
  Moon,
  Package,
  RefreshCw,
  Shield,
  ShoppingBag,
  Store,
  Sun,
  Truck,
  Users,
  Wallet,
  Wifi,
  WifiOff,
  Wrench,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { NavLink, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/features/auth/AuthProvider';
import { LockScreen } from '@/features/auth/components/LockScreen';
import { useShop } from '@/features/shops/ShopProvider';
import { useOfflineOutboxSync } from '@/lib/offlineSync';
import { cn } from '@/lib/utils';

const INTERNET_ONLY_ROUTES = [
  '/reports',
  '/purchases',
  '/money',
  '/settings/staff',
  '/settings/security',
];

interface NavItem {
  to: string;
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PRIMARY_NAV: NavItem[] = [
  { to: '/', labelKey: 'nav.home', icon: Home },
  { to: '/sell', labelKey: 'nav.sell', icon: ShoppingBag },
  { to: '/products', labelKey: 'nav.products', icon: Package },
  { to: '/reports', labelKey: 'nav.reports', icon: BarChart3 },
  { to: '/more', labelKey: 'nav.more', icon: Menu },
];

function ShopSwitcher() {
  const { t } = useTranslation();
  const { shops, activeShop, setActiveShopId, canSwitchShops } = useShop();

  if (!activeShop) {
    return (
      <div className="flex items-center gap-2 text-sm font-medium">
        <Store className="size-4" aria-hidden="true" />
        <span>{t('app.name')}</span>
      </div>
    );
  }

  if (!canSwitchShops) {
    return (
      <div className="flex min-w-0 items-center gap-2.5">
        <span
          className="size-3 shrink-0 rounded-full"
          style={{ backgroundColor: activeShop.accent_color }}
          aria-hidden="true"
        />
        <span className="truncate text-sm font-semibold sm:text-base">{activeShop.name}</span>
      </div>
    );
  }

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="border-input bg-background hover:bg-accent focus-visible:ring-ring flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
          aria-label={t('shops.switchShop')}
        >
          <span
            className="size-3 shrink-0 rounded-full"
            style={{ backgroundColor: activeShop.accent_color }}
            aria-hidden="true"
          />
          <span className="truncate">{activeShop.name}</span>
          <ChevronDown
            className="text-muted-foreground ml-auto size-4 shrink-0"
            aria-hidden="true"
          />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="bg-popover text-popover-foreground z-50 min-w-56 rounded-xl border p-1.5 shadow-lg"
        >
          <DropdownMenu.Label className="text-muted-foreground px-3 py-1.5 text-xs font-medium">
            {t('shops.selectShop')}
          </DropdownMenu.Label>
          {shops.map((shop) => {
            const selected = shop.id === activeShop.id;
            return (
              <DropdownMenu.Item
                key={shop.id}
                onSelect={() => setActiveShopId(shop.id)}
                className="focus:bg-accent flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium outline-none"
              >
                <span
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: shop.accent_color }}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate">{shop.name}</span>
                {selected ? (
                  <Check className="text-primary size-4 shrink-0" aria-hidden="true" />
                ) : null}
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { profile, isLocked, lockNow, signOut } = useAuth();
  const { activeShop } = useShop();
  const location = useLocation();
  const { isOnline, pendingCount, syncing, syncNow } = useOfflineOutboxSync(Boolean(profile));

  const currentLang = i18n.language === 'bn' ? 'bn' : 'en';
  const isOwner = profile?.role === 'owner';
  const canManage = profile?.role === 'owner' || profile?.role === 'manager';
  const showRepairsNav = activeShop?.shop_type === 'bike_parts';
  const isInternetOnlyRoute = INTERNET_ONLY_ROUTES.some((prefix) =>
    location.pathname.startsWith(prefix),
  );

  const handleToggleLanguage = () => {
    void i18n.changeLanguage(currentLang === 'en' ? 'bn' : 'en');
  };

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col overflow-x-clip md:flex-row">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground sr-only fixed top-4 left-4 z-50 rounded-lg px-4 py-2 focus:not-sr-only"
      >
        {t('app.skipToContent')}
      </a>

      {/* Desktop Left Sidebar */}
      <aside className="bg-card border-border hidden w-68 shrink-0 flex-col border-r md:flex">
        <div
          className="h-1.5 w-full"
          style={{ backgroundColor: 'var(--shop-accent)' }}
          aria-hidden="true"
        />
        <div className="flex flex-1 flex-col gap-6 p-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div
                className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white"
                style={{ backgroundColor: 'var(--shop-accent)' }}
                aria-hidden="true"
              >
                <Store className="size-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-base leading-tight font-bold">{t('app.name')}</p>
                <p className="text-muted-foreground truncate text-xs">{t('app.tagline')}</p>
              </div>
            </div>
            <ShopSwitcher />
          </div>

          <nav aria-label={t('nav.mainNavigation')} className="space-y-1.5">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span>{t(item.labelKey)}</span>
                </NavLink>
              );
            })}

            <NavLink
              to="/customers"
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                  isActive
                    ? 'bg-accent text-foreground font-semibold'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                )
              }
            >
              <Contact className="size-5 shrink-0" aria-hidden="true" />
              <span>{t('nav.customers')}</span>
            </NavLink>

            {showRepairsNav ? (
              <NavLink
                to="/repairs"
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                    isActive
                      ? 'bg-accent text-foreground font-semibold'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                  )
                }
              >
                <Wrench className="size-5 shrink-0" aria-hidden="true" />
                <span>{t('repairs.title')}</span>
              </NavLink>
            ) : null}

            {canManage ? (
              <>
                <NavLink
                  to="/purchases"
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Truck className="size-5 shrink-0" aria-hidden="true" />
                  <span>{t('nav.purchases')}</span>
                </NavLink>
                <NavLink
                  to="/money"
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Wallet className="size-5 shrink-0" aria-hidden="true" />
                  <span>{t('nav.money')}</span>
                </NavLink>
              </>
            ) : null}

            {isOwner ? (
              <div className="border-border mt-4 space-y-1.5 border-t pt-4">
                <NavLink
                  to="/settings/staff"
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Users className="size-5 shrink-0" aria-hidden="true" />
                  <span>{t('staff.title')}</span>
                </NavLink>
                <NavLink
                  to="/settings/security"
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-11 items-center gap-3 rounded-lg px-3.5 py-2.5 text-base font-medium transition-colors',
                      isActive
                        ? 'bg-accent text-foreground font-semibold'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    )
                  }
                >
                  <Shield className="size-5 shrink-0" aria-hidden="true" />
                  <span>{t('security.title')}</span>
                </NavLink>
              </div>
            ) : null}
          </nav>

          <div className="border-border mt-auto space-y-3 border-t pt-4">
            <div className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5 font-medium">
                {isOnline ? (
                  <Wifi className="size-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <WifiOff className="size-3.5 text-amber-600" aria-hidden="true" />
                )}
                <span>{isOnline ? t('offline.online') : t('offline.offline')}</span>
              </span>
              {pendingCount > 0 ? (
                <button
                  type="button"
                  disabled={!isOnline || syncing}
                  onClick={() => void syncNow(true)}
                  className="inline-flex items-center gap-1 font-semibold text-amber-600 hover:underline disabled:opacity-60"
                >
                  <RefreshCw
                    className={cn('size-3', syncing && 'animate-spin')}
                    aria-hidden="true"
                  />
                  <span>
                    {syncing
                      ? t('offline.syncing')
                      : t('offline.pendingCount', { count: pendingCount })}
                  </span>
                </button>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{profile?.full_name}</p>
                <p className="text-muted-foreground truncate text-xs">@{profile?.username}</p>
              </div>
              {profile ? <Badge variant="secondary">{t(`roles.${profile.role}`)}</Badge> : null}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={handleToggleLanguage}
                aria-label={t('common.switchLanguage')}
              >
                <Languages className="size-4" aria-hidden="true" />
                <span>{currentLang === 'en' ? t('common.bangla') : t('common.english')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
              >
                {theme === 'dark' ? (
                  <Sun className="size-5" aria-hidden="true" />
                ) : (
                  <Moon className="size-5" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={lockNow}
                aria-label={t('lock.lockNow')}
              >
                <Lock className="size-5" aria-hidden="true" />
              </Button>
            </div>

            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground w-full justify-start"
              onClick={() => void signOut()}
            >
              <LogOut className="size-4" aria-hidden="true" />
              <span>{t('auth.signOut')}</span>
            </Button>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header + Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="bg-card/95 border-border sticky top-0 z-30 border-b backdrop-blur-sm md:hidden">
          <div
            className="h-1.5 w-full"
            style={{ backgroundColor: 'var(--shop-accent)' }}
            aria-hidden="true"
          />
          <div className="flex items-center justify-between gap-1.5 px-3 py-2 sm:gap-2 sm:px-4 sm:py-2.5">
            <div className="min-w-0 flex-1">
              <ShopSwitcher />
            </div>
            <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
              {!isOnline || pendingCount > 0 ? (
                <Badge
                  variant="secondary"
                  className={cn(
                    'gap-1 text-xs',
                    !isOnline
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
                  )}
                >
                  {!isOnline ? (
                    <WifiOff className="size-3" aria-hidden="true" />
                  ) : (
                    <RefreshCw
                      className={cn('size-3', syncing && 'animate-spin')}
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {pendingCount > 0
                      ? t('offline.pendingShort', { count: pendingCount })
                      : t('offline.offline')}
                  </span>
                </Badge>
              ) : null}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleToggleLanguage}
                aria-label={t('common.switchLanguage')}
              >
                <span>{currentLang === 'en' ? 'বাং' : 'EN'}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t('common.switchToLight') : t('common.switchToDark')}
              >
                {theme === 'dark' ? (
                  <Sun className="size-5" aria-hidden="true" />
                ) : (
                  <Moon className="size-5" aria-hidden="true" />
                )}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="icon"
                onClick={lockNow}
                aria-label={t('lock.lockNow')}
              >
                <Lock className="size-5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </header>

        <main
          id="main-content"
          className="mx-auto w-full max-w-5xl min-w-0 flex-1 px-3 py-5 pb-24 sm:px-4 sm:py-6 md:px-8 md:py-8 md:pb-10"
        >
          {!isOnline && isInternetOnlyRoute ? (
            <div
              role="status"
              className="mb-4 flex items-center gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-900 dark:text-amber-200"
            >
              <WifiOff className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('offline.needsInternetBanner')}</span>
            </div>
          ) : null}
          {children}
        </main>
      </div>

      {/* Mobile 5-Item Bottom Navigation (Home, Sell, Products, Reports, More) */}
      <nav
        aria-label={t('nav.bottomNavigation')}
        className="bg-card/95 border-border fixed inset-x-0 bottom-0 z-30 border-t backdrop-blur-sm md:hidden"
      >
        <ul className="grid grid-cols-5">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    cn(
                      'flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[11px] font-medium transition-colors sm:gap-1 sm:px-1 sm:text-xs',
                      isActive
                        ? 'text-foreground font-semibold'
                        : 'text-muted-foreground hover:text-foreground',
                    )
                  }
                  style={({ isActive }) => (isActive ? { color: 'var(--shop-accent)' } : undefined)}
                >
                  <Icon className="size-5 shrink-0" aria-hidden="true" />
                  <span className="max-w-full truncate">{t(item.labelKey)}</span>
                </NavLink>
              </li>
            );
          })}
        </ul>
      </nav>

      {isLocked ? <LockScreen /> : null}
    </div>
  );
}
