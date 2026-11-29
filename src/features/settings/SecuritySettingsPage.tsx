import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { KeyRound, Lock, LogOut, Palette, ScrollText } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import { appPinSchema, type AppPinFormValues } from '@/features/auth/schemas';
import { fetchRecentAuditLogs, setMyAppPin, updateShopAccentColor } from '@/features/settings/api';
import { useShop } from '@/features/shops/ShopProvider';
import { formatDhakaDateTime } from '@/lib/format';

const ACCENT_PRESETS = [
  '#2563eb', // Royal Blue
  '#7c3aed', // Violet
  '#0d9488', // Teal
  '#d97706', // Amber
  '#dc2626', // Crimson
  '#059669', // Emerald
];

export function SecuritySettingsPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { profile, hasPin, lockNow, refreshAuth, signOutAllDevices } = useAuth();
  const { shops, refetchShops } = useShop();

  const isOwner = profile?.role === 'owner';
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [signOutAllOpen, setSignOutAllOpen] = React.useState(false);
  const [signingOutAll, setSigningOutAll] = React.useState(false);
  const [savingShopId, setSavingShopId] = React.useState<string | null>(null);

  const pinForm = useForm<AppPinFormValues>({
    resolver: zodResolver(appPinSchema),
    defaultValues: { pin: '' },
  });

  const auditQuery = useQuery({
    queryKey: ['audit-log-recent'],
    enabled: isOwner,
    queryFn: () => fetchRecentAuditLogs(15),
  });

  const handleSavePin = async (values: AppPinFormValues) => {
    try {
      await setMyAppPin(values.pin);
      pinForm.reset({ pin: '' });
      await refreshAuth();
      showToast({ title: t('security.pinSaved'), variant: 'success' });
    } catch {
      showToast({ title: t('security.pinFailed'), variant: 'error' });
    }
  };

  const handlePickAccent = async (shopId: string, color: string) => {
    setSavingShopId(shopId);
    try {
      await updateShopAccentColor(shopId, color);
      await refetchShops();
      showToast({ title: t('security.accentSaved'), variant: 'success' });
    } catch {
      showToast({ title: t('security.accentFailed'), variant: 'error' });
    } finally {
      setSavingShopId(null);
    }
  };

  const handleConfirmSignOutAll = async () => {
    setSigningOutAll(true);
    try {
      await signOutAllDevices();
    } finally {
      setSigningOutAll(false);
      setSignOutAllOpen(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{t('security.title')}</h1>
        <p className="text-muted-foreground mt-1 text-sm">{t('security.subtitle')}</p>
      </div>

      {/* App Auto-Lock PIN (all users) */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5" aria-hidden="true" />
              <span>{t('security.pinTitle')}</span>
            </CardTitle>
            <Badge variant={hasPin ? 'success' : 'warning'}>
              {hasPin ? t('security.pinSet') : t('security.pinNotSet')}
            </Badge>
          </div>
          <CardDescription>{t('security.pinDescription')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={pinForm.handleSubmit(handleSavePin)}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            noValidate
          >
            <div className="flex-1 space-y-2">
              <Label htmlFor="settings-pin">{t('security.newPinLabel')}</Label>
              <Input
                id="settings-pin"
                type="password"
                inputMode="numeric"
                maxLength={6}
                placeholder="4-6 digits"
                {...pinForm.register('pin')}
              />
              {pinForm.formState.errors.pin ? (
                <p className="text-destructive text-sm">{pinForm.formState.errors.pin.message}</p>
              ) : null}
            </div>
            <div className="flex gap-2">
              <Button type="submit" disabled={pinForm.formState.isSubmitting}>
                {pinForm.formState.isSubmitting ? t('common.saving') : t('security.savePin')}
              </Button>
              <Button type="button" variant="outline" onClick={lockNow}>
                <Lock className="size-4" aria-hidden="true" />
                <span>{t('lock.lockNow')}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Owner-Only: Shop Accent Colors */}
      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Palette className="size-5" aria-hidden="true" />
              <span>{t('security.shopColorsTitle')}</span>
            </CardTitle>
            <CardDescription>{t('security.shopColorsDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {shops.map((shop) => (
              <div
                key={shop.id}
                className="border-border flex flex-col gap-3 rounded-xl border p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3">
                  <span
                    className="size-5 shrink-0 rounded-full"
                    style={{ backgroundColor: shop.accent_color }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">{shop.name}</p>
                    <p className="text-muted-foreground text-xs">
                      {t('shops.invoicePrefix')}: {shop.invoice_prefix}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENT_PRESETS.map((color) => {
                    const isSelected = shop.accent_color.toLowerCase() === color.toLowerCase();
                    return (
                      <button
                        key={color}
                        type="button"
                        disabled={savingShopId === shop.id}
                        onClick={() => void handlePickAccent(shop.id, color)}
                        className="focus-visible:ring-ring flex size-10 cursor-pointer items-center justify-center rounded-full border-2 transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:outline-none"
                        style={{
                          backgroundColor: color,
                          borderColor: isSelected ? 'var(--foreground)' : 'transparent',
                        }}
                        aria-label={`${shop.name} ${color}`}
                        aria-pressed={isSelected}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Owner-Only: Sign Out of All Devices */}
      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <LogOut className="size-5" aria-hidden="true" />
              <span>{t('security.sessionsTitle')}</span>
            </CardTitle>
            <CardDescription>{t('security.sessionsDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button type="button" variant="destructive" onClick={() => setSignOutAllOpen(true)}>
              {t('security.signOutAllButton')}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Owner-Only: Recent Audit Log */}
      {isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ScrollText className="size-5" aria-hidden="true" />
              <span>{t('security.auditTitle')}</span>
            </CardTitle>
            <CardDescription>{t('security.auditDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            {auditQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-12 w-full" />
                <Skeleton className="h-12 w-full" />
              </div>
            ) : (auditQuery.data ?? []).length === 0 ? (
              <p className="text-muted-foreground text-sm">{t('security.auditEmpty')}</p>
            ) : (
              <ul className="divide-border divide-y">
                {(auditQuery.data ?? []).map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-1 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{entry.action}</Badge>
                      <span className="font-mono text-xs">{entry.table_name}</span>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {formatDhakaDateTime(entry.created_at, locale)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      ) : null}

      <Dialog open={signOutAllOpen} onOpenChange={setSignOutAllOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('security.signOutAllConfirmTitle')}</DialogTitle>
            <DialogDescription>{t('security.signOutAllConfirmBody')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setSignOutAllOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={signingOutAll}
              onClick={() => void handleConfirmSignOutAll()}
            >
              {signingOutAll ? t('common.saving') : t('security.signOutAllButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
