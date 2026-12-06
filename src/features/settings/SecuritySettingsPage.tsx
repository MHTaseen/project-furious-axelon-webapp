import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy,
  DatabaseBackup,
  ExternalLink,
  ImagePlus,
  KeyRound,
  ListChecks,
  Lock,
  LogOut,
  Plus,
  RotateCcw,
  ScrollText,
  Sliders,
  Store,
  Trash2,
  X,
} from 'lucide-react';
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
import { uploadShopLogo } from '@/features/products/imageUpload';
import {
  createNewShop,
  fetchAuditLogsWithActors,
  fetchOwnerAppSettings,
  fetchRecycleBinItems,
  permanentlyDeleteRecycleBinItem,
  restoreRecycleBinItem,
  setMyAppPin,
  updateOwnerAppSettings,
  updateShopDetails,
  type RecycleBinEntry,
} from '@/features/settings/api';
import { formatAuditLogDescription, prepareAuditLogEntries } from '@/features/settings/auditFormat';
import { ListsAndTemplatesTab } from '@/features/settings/components/ListsAndTemplatesTab';
import { OwnerAccountCard } from '@/features/settings/components/OwnerAccountCard';
import {
  downloadFullBackupExcel,
  downloadFullBackupJson,
  getLastBackupTimestamp,
} from '@/features/settings/backup';
import { useShop } from '@/features/shops/ShopProvider';
import type { AppSettingsRow, ShopRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';
import { formatDhakaDateTime, normalizeBDPhone } from '@/lib/format';

const ACCENT_PRESETS = ['#2563eb', '#7c3aed', '#0d9488', '#d97706', '#dc2626', '#059669'];

type SettingsTab = 'security' | 'shops' | 'lists' | 'rules' | 'recycle' | 'backup';

function ShopEditorCard({ shop, onSaved }: { shop: ShopRow; onSaved: () => Promise<void> }) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [name, setName] = React.useState(shop.name);
  const [address, setAddress] = React.useState(shop.address);
  const [phone, setPhone] = React.useState(shop.phone ?? '');
  const [invoicePrefix, setInvoicePrefix] = React.useState(shop.invoice_prefix);
  const [vat, setVat] = React.useState(String(shop.default_vat_percent));
  const [footer, setFooter] = React.useState(shop.receipt_footer);
  const [logoUrl, setLogoUrl] = React.useState<string | null>(shop.logo_url);
  const [accent, setAccent] = React.useState(shop.accent_color);
  const [catalogEnabled, setCatalogEnabled] = React.useState(shop.catalog_enabled);
  const [uploadingLogo, setUploadingLogo] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const catalogUrl = `${window.location.origin}/catalog/${shop.slug}`;

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    try {
      const url = await uploadShopLogo(shop.id, file);
      setLogoUrl(url);
      showToast({ title: t('settings.logoUploaded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setUploadingLogo(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPrefix = invoicePrefix.trim().toUpperCase();
    if (!/^[A-Z0-9-]{2,10}$/.test(cleanedPrefix)) {
      showToast({
        title: t('common.errorTitle'),
        description: t('errors.invalidInvoicePrefix'),
        variant: 'error',
      });
      return;
    }
    setSaving(true);
    try {
      const normalizedPhone = phone.trim() ? normalizeBDPhone(phone.trim()) : null;
      await updateShopDetails(shop.id, {
        name: name.trim(),
        address: address.trim(),
        phone: normalizedPhone,
        invoice_prefix: cleanedPrefix,
        default_vat_percent: Math.min(100, Math.max(0, Number(vat) || 0)),
        receipt_footer: footer.trim(),
        logo_url: logoUrl,
        accent_color: accent,
        catalog_enabled: catalogEnabled,
      });
      await onSaved();
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(catalogUrl);
      showToast({ title: t('settings.catalogLinkCopied'), variant: 'success' });
    } catch {
      showToast({ title: catalogUrl, variant: 'info' });
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={shop.name}
                className="size-8 shrink-0 rounded-md border object-cover"
              />
            ) : (
              <span
                className="size-4 shrink-0 rounded-full"
                style={{ backgroundColor: accent }}
                aria-hidden="true"
              />
            )}
            <CardTitle className="text-base break-words">{shop.name}</CardTitle>
            <Badge variant="outline">{invoicePrefix || shop.invoice_prefix}</Badge>
          </div>
          <Badge variant={catalogEnabled ? 'success' : 'secondary'}>
            {catalogEnabled ? t('settings.catalogOn') : t('settings.catalogOff')}
          </Badge>
        </div>
      </CardHeader>
      <CardContent>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t('settings.shopName')}</Label>
              <Input required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t('settings.shopPhoneWhatsapp')}</Label>
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="01XXXXXXXXX"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('settings.shopAddress')}</Label>
              <Input value={address} onChange={(e) => setAddress(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>{t('settings.invoicePrefix')}</Label>
                <Input
                  required
                  maxLength={10}
                  value={invoicePrefix}
                  onChange={(e) => setInvoicePrefix(e.target.value.toUpperCase())}
                  placeholder="BK-"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('settings.defaultVatPercent')}</Label>
                <Input
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={vat}
                  onChange={(e) => setVat(e.target.value)}
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t('settings.receiptFooter')}</Label>
            <Input value={footer} onChange={(e) => setFooter(e.target.value)} />
          </div>

          {/* Shop Logo */}
          <div className="space-y-1.5">
            <Label>{t('settings.shopLogo')}</Label>
            <div className="flex flex-wrap items-center gap-3">
              {logoUrl ? (
                <div className="relative size-16 overflow-hidden rounded-lg border">
                  <img src={logoUrl} alt={name} className="size-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setLogoUrl(null)}
                    className="absolute top-0.5 right-0.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white"
                    aria-label={t('settings.removeLogo')}
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              ) : null}
              <label className="border-input bg-card hover:bg-accent inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors">
                <ImagePlus className="size-4" aria-hidden="true" />
                <span>
                  {uploadingLogo
                    ? t('common.saving')
                    : logoUrl
                      ? t('settings.changeLogo')
                      : t('settings.uploadLogo')}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={uploadingLogo}
                  onChange={(e) => void handleLogoUpload(e)}
                />
              </label>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-muted-foreground text-xs font-medium">
                {t('security.shopColorsTitle')}:
              </span>
              {ACCENT_PRESETS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setAccent(color)}
                  className="size-8 cursor-pointer rounded-full border-2 transition-transform hover:scale-105"
                  style={{
                    backgroundColor: color,
                    borderColor:
                      accent.toLowerCase() === color ? 'var(--foreground)' : 'transparent',
                  }}
                  aria-label={`${shop.name} ${color}`}
                />
              ))}
              <label
                className="border-input bg-background flex h-8 cursor-pointer items-center gap-1 rounded-full border px-2 text-xs"
                title={t('settings.customAccentColor')}
              >
                <input
                  type="color"
                  value={accent}
                  onChange={(e) => setAccent(e.target.value)}
                  className="size-5 cursor-pointer border-0 bg-transparent p-0"
                  aria-label={t('settings.customAccentColor')}
                />
                <span className="font-mono text-[11px]">{accent}</span>
              </label>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input
                type="checkbox"
                checked={catalogEnabled}
                onChange={(e) => setCatalogEnabled(e.target.checked)}
                className="size-4"
              />
              <span>{t('settings.enablePublicCatalog')}</span>
            </label>
          </div>

          {catalogEnabled ? (
            <div className="bg-muted/50 flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs">
              <span className="min-w-0 truncate font-mono">{catalogUrl}</span>
              <div className="flex flex-wrap gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => void handleCopyLink()}
                >
                  <Copy className="size-3.5" aria-hidden="true" />
                  <span>{t('settings.copyLink')}</span>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <a href={`/catalog/${shop.slug}`} target="_blank" rel="noreferrer">
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    <span>{t('settings.openCatalog')}</span>
                  </a>
                </Button>
              </div>
            </div>
          ) : null}

          <div className="flex justify-end">
            <Button type="submit" disabled={saving || uploadingLogo}>
              {saving ? t('common.saving') : t('common.save')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function StoreRulesForm({
  settings,
  onSaved,
}: {
  settings: AppSettingsRow;
  onSaved: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const [mgrDiscount, setMgrDiscount] = React.useState(
    String(settings.manager_max_discount_percent),
  );
  const [cashierDiscount, setCashierDiscount] = React.useState(
    String(settings.cashier_max_discount_percent),
  );
  const [lowStockDefault, setLowStockDefault] = React.useState(
    String(settings.default_low_stock_level),
  );
  const [expiryDays, setExpiryDays] = React.useState(String(settings.expiry_alert_days));
  const [autoLockMinutes, setAutoLockMinutes] = React.useState(String(settings.auto_lock_minutes));
  const [defaultLang, setDefaultLang] = React.useState<'en' | 'bn'>(
    settings.default_language === 'bn' ? 'bn' : 'en',
  );
  const [savingRules, setSavingRules] = React.useState(false);

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRules(true);
    try {
      await updateOwnerAppSettings(settings.id, {
        manager_max_discount_percent: Math.min(100, Math.max(0, Number(mgrDiscount) || 0)),
        cashier_max_discount_percent: Math.min(100, Math.max(0, Number(cashierDiscount) || 0)),
        default_low_stock_level: Math.max(0, Number(lowStockDefault) || 0),
        expiry_alert_days: Math.max(0, Math.round(Number(expiryDays) || 0)),
        auto_lock_minutes: Math.min(60, Math.max(1, Math.round(Number(autoLockMinutes) || 10))),
        default_language: defaultLang,
      });
      await onSaved();
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setSavingRules(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleSaveRules(e)} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>{t('settings.managerMaxDiscount')}</Label>
          <Input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={mgrDiscount}
            onChange={(e) => setMgrDiscount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t('settings.cashierMaxDiscount')}</Label>
          <Input
            type="number"
            min={0}
            max={100}
            step="0.5"
            value={cashierDiscount}
            onChange={(e) => setCashierDiscount(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t('settings.defaultLowStock')}</Label>
          <Input
            type="number"
            min={0}
            step="1"
            value={lowStockDefault}
            onChange={(e) => setLowStockDefault(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t('settings.expiryAlertDays')}</Label>
          <Input
            type="number"
            min={0}
            step="1"
            value={expiryDays}
            onChange={(e) => setExpiryDays(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t('settings.autoLockMinutes')}</Label>
          <Input
            type="number"
            min={1}
            max={60}
            step="1"
            value={autoLockMinutes}
            onChange={(e) => setAutoLockMinutes(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label>{t('settings.defaultLanguage')}</Label>
          <select
            value={defaultLang}
            onChange={(e) => setDefaultLang(e.target.value === 'bn' ? 'bn' : 'en')}
            className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
          >
            <option value="en">English</option>
            <option value="bn">বাংলা</option>
          </select>
        </div>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={savingRules}>
          {savingRules ? t('common.saving') : t('common.save')}
        </Button>
      </div>
    </form>
  );
}

export function SecuritySettingsPage() {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { profile, hasPin, lockNow, refreshAuth, signOutAllDevices } = useAuth();
  const { shops, activeShop, refetchShops } = useShop();
  const queryClient = useQueryClient();

  const isOwner = profile?.role === 'owner';
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const [activeTab, setActiveTab] = React.useState<SettingsTab>('security');
  const [signOutAllOpen, setSignOutAllOpen] = React.useState(false);
  const [signingOutAll, setSigningOutAll] = React.useState(false);

  // Add Shop dialog
  const [addShopOpen, setAddShopOpen] = React.useState(false);
  const [newShopName, setNewShopName] = React.useState('');
  const [newShopSlug, setNewShopSlug] = React.useState('');
  const [newShopPrefix, setNewShopPrefix] = React.useState('');
  const [newShopType, setNewShopType] = React.useState('general');
  const [creatingShop, setCreatingShop] = React.useState(false);

  // Permanent delete confirm
  const [permDeleteTarget, setPermDeleteTarget] = React.useState<RecycleBinEntry | null>(null);
  const [deletingPerm, setDeletingPerm] = React.useState(false);

  // Backup state
  const [downloadingBackup, setDownloadingBackup] = React.useState(false);
  const [lastBackupAt, setLastBackupAt] = React.useState<string | null>(() =>
    getLastBackupTimestamp(),
  );

  const pinForm = useForm<AppPinFormValues>({
    resolver: zodResolver(appPinSchema),
    defaultValues: { pin: '' },
  });

  const auditQuery = useQuery({
    queryKey: ['audit-log-recent'],
    enabled: isOwner && activeTab === 'security',
    queryFn: () => fetchAuditLogsWithActors(60),
  });

  const rulesQuery = useQuery({
    queryKey: ['owner-app-settings'],
    enabled: isOwner && activeTab === 'rules',
    queryFn: fetchOwnerAppSettings,
  });

  const recycleQuery = useQuery({
    queryKey: ['owner-recycle-bin'],
    enabled: isOwner && activeTab === 'recycle',
    queryFn: fetchRecycleBinItems,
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

  const handleConfirmSignOutAll = async () => {
    setSigningOutAll(true);
    try {
      await signOutAllDevices();
    } finally {
      setSigningOutAll(false);
      setSignOutAllOpen(false);
    }
  };

  const handleCreateShop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newShopName.trim() || !newShopSlug.trim() || !newShopPrefix.trim()) return;
    setCreatingShop(true);
    try {
      await createNewShop({
        name: newShopName.trim(),
        slug: newShopSlug
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, '-'),
        invoice_prefix: newShopPrefix.trim().toUpperCase(),
        shop_type: newShopType,
      });
      await refetchShops();
      setAddShopOpen(false);
      setNewShopName('');
      setNewShopSlug('');
      setNewShopPrefix('');
      showToast({ title: t('settings.shopCreated'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setCreatingShop(false);
    }
  };

  const handleRestore = async (entry: RecycleBinEntry) => {
    try {
      await restoreRecycleBinItem(entry.table, entry.id);
      showToast({ title: t('settings.restoredSuccess', { name: entry.name }), variant: 'success' });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['owner-recycle-bin'] }),
        queryClient.invalidateQueries({ queryKey: ['shop-products'] }),
        queryClient.invalidateQueries({ queryKey: ['shop-suppliers'] }),
        queryClient.invalidateQueries({ queryKey: ['shop-customers'] }),
        refetchShops(),
      ]);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permDeleteTarget || permDeleteTarget.table === 'shops') return;
    setDeletingPerm(true);
    try {
      await permanentlyDeleteRecycleBinItem(permDeleteTarget.table, permDeleteTarget.id);
      showToast({ title: t('settings.deletedPermanently'), variant: 'success' });
      setPermDeleteTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['owner-recycle-bin'] });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setDeletingPerm(false);
    }
  };

  const handleBackupDownload = async (format: 'json' | 'excel') => {
    setDownloadingBackup(true);
    try {
      if (format === 'json') {
        await downloadFullBackupJson();
      } else {
        await downloadFullBackupExcel();
      }
      setLastBackupAt(getLastBackupTimestamp());
      showToast({ title: t('settings.backupDownloaded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setDownloadingBackup(false);
    }
  };

  const tabs: {
    id: SettingsTab;
    labelKey: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = isOwner
    ? [
        { id: 'security', labelKey: 'settings.tabSecurity', icon: KeyRound },
        { id: 'shops', labelKey: 'settings.tabShops', icon: Store },
        { id: 'lists', labelKey: 'settings.tabLists', icon: ListChecks },
        { id: 'rules', labelKey: 'settings.tabRules', icon: Sliders },
        { id: 'recycle', labelKey: 'settings.tabRecycle', icon: RotateCcw },
        { id: 'backup', labelKey: 'settings.tabBackup', icon: DatabaseBackup },
      ]
    : [{ id: 'security', labelKey: 'settings.tabSecurity', icon: KeyRound }];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('security.title')}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t('security.subtitle')}</p>
        </div>
        {tabs.length > 1 ? (
          <div className="flex flex-wrap gap-1.5">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  type="button"
                  size="sm"
                  variant={activeTab === tab.id ? 'default' : 'outline'}
                  onClick={() => setActiveTab(tab.id)}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{t(tab.labelKey)}</span>
                </Button>
              );
            })}
          </div>
        ) : null}
      </div>

      {activeTab === 'security' ? (
        <div className="space-y-6">
          {/* App Auto-Lock PIN */}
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
                    <p className="text-destructive text-sm">
                      {pinForm.formState.errors.pin.message}
                    </p>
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

          {isOwner ? (
            <>
              <OwnerAccountCard />

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <LogOut className="size-5" aria-hidden="true" />
                    <span>{t('security.sessionsTitle')}</span>
                  </CardTitle>
                  <CardDescription>{t('security.sessionsDescription')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setSignOutAllOpen(true)}
                  >
                    {t('security.signOutAllButton')}
                  </Button>
                </CardContent>
              </Card>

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
                  ) : (auditQuery.data?.logs ?? []).length === 0 ? (
                    <p className="text-muted-foreground text-sm">{t('security.auditEmpty')}</p>
                  ) : (
                    <ul className="divide-border divide-y">
                      {prepareAuditLogEntries(auditQuery.data?.logs ?? []).map((entry) => {
                        const actors = auditQuery.data?.actors ?? new Map();
                        const actorInfo = entry.actor_id ? actors.get(entry.actor_id) : undefined;
                        return (
                          <li
                            key={entry.id}
                            className="flex flex-col gap-1.5 py-3 text-sm sm:flex-row sm:items-start sm:justify-between"
                          >
                            <div className="min-w-0 space-y-1">
                              <p className="leading-snug font-medium break-words">
                                {formatAuditLogDescription(entry, actors, t, {
                                  variants: auditQuery.data?.variants,
                                  movements: auditQuery.data?.movements,
                                })}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {actorInfo ? (
                                  <Badge variant="secondary">
                                    {actorInfo.full_name} (@{actorInfo.username})
                                  </Badge>
                                ) : null}
                                <Badge variant="outline" className="text-[11px]">
                                  {t(`audit.action_${entry.action}`)}
                                </Badge>
                              </div>
                            </div>
                            <span className="text-muted-foreground shrink-0 text-xs">
                              {formatDhakaDateTime(entry.created_at, locale)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </>
          ) : null}
        </div>
      ) : null}

      {activeTab === 'shops' && isOwner ? (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" onClick={() => setAddShopOpen(true)}>
              <Plus className="size-4" aria-hidden="true" />
              <span>{t('settings.addShop')}</span>
            </Button>
          </div>
          {shops.map((shop) => (
            <ShopEditorCard
              key={`${shop.id}-${shop.updated_at}`}
              shop={shop}
              onSaved={refetchShops}
            />
          ))}
        </div>
      ) : null}

      {activeTab === 'lists' && isOwner ? (
        <ListsAndTemplatesTab shops={shops} defaultShopId={activeShop?.id ?? null} />
      ) : null}

      {activeTab === 'rules' && isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.tabRules')}</CardTitle>
            <CardDescription>{t('settings.rulesDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            {rulesQuery.isLoading || !rulesQuery.data ? (
              <Skeleton className="h-40 w-full" />
            ) : (
              <StoreRulesForm
                key={rulesQuery.data.updated_at}
                settings={rulesQuery.data}
                onSaved={async () => {
                  await Promise.all([
                    queryClient.invalidateQueries({ queryKey: ['owner-app-settings'] }),
                    queryClient.invalidateQueries({ queryKey: ['app-settings-pos'] }),
                  ]);
                }}
              />
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'recycle' && isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('settings.tabRecycle')}</CardTitle>
            <CardDescription>{t('settings.recycleDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            {recycleQuery.isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (recycleQuery.data ?? []).length === 0 ? (
              <p className="text-muted-foreground py-6 text-center text-sm">
                {t('settings.recycleEmpty')}
              </p>
            ) : (
              <div className="divide-border divide-y">
                {(recycleQuery.data ?? []).map((entry) => (
                  <div
                    key={`${entry.table}-${entry.id}`}
                    className="flex flex-wrap items-center justify-between gap-2 py-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{entry.table}</Badge>
                        <span className="font-medium">{entry.name}</span>
                      </div>
                      <p className="text-muted-foreground text-xs">
                        {formatDhakaDateTime(entry.deletedAt, locale)}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => void handleRestore(entry)}
                      >
                        <RotateCcw className="size-4" aria-hidden="true" />
                        <span>{t('settings.restore')}</span>
                      </Button>
                      {entry.table !== 'shops' ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          onClick={() => setPermDeleteTarget(entry)}
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                          <span>{t('settings.deleteForever')}</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {activeTab === 'backup' && isOwner ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <DatabaseBackup className="size-5" aria-hidden="true" />
              <span>{t('settings.tabBackup')}</span>
            </CardTitle>
            <CardDescription>{t('settings.backupDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground text-sm">
              {lastBackupAt
                ? t('settings.lastBackupOn', { date: formatDhakaDateTime(lastBackupAt, locale) })
                : t('settings.noBackupYet')}
            </p>
            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                disabled={downloadingBackup}
                onClick={() => void handleBackupDownload('excel')}
              >
                <DatabaseBackup className="size-4" aria-hidden="true" />
                <span>{t('settings.downloadBackupExcel')}</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={downloadingBackup}
                onClick={() => void handleBackupDownload('json')}
              >
                <DatabaseBackup className="size-4" aria-hidden="true" />
                <span>{t('settings.downloadBackupJson')}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {/* Sign out all devices dialog */}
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

      {/* Add New Shop dialog */}
      <Dialog open={addShopOpen} onOpenChange={setAddShopOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.addShop')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleCreateShop(e)} className="space-y-3">
            <div className="space-y-1.5">
              <Label>{t('settings.shopName')}</Label>
              <Input
                required
                value={newShopName}
                onChange={(e) => setNewShopName(e.target.value)}
                placeholder="e.g. Axelon Electronics"
              />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('settings.shopSlug')}</Label>
                <Input
                  required
                  value={newShopSlug}
                  onChange={(e) => setNewShopSlug(e.target.value)}
                  placeholder="axelon-electronics"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('shops.invoicePrefix')}</Label>
                <Input
                  required
                  value={newShopPrefix}
                  onChange={(e) => setNewShopPrefix(e.target.value)}
                  placeholder="EL-"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t('settings.shopType')}</Label>
              <select
                value={newShopType}
                onChange={(e) => setNewShopType(e.target.value)}
                className="border-input bg-background flex h-11 w-full rounded-lg border px-3 text-sm"
              >
                <option value="bike_parts">Bike Parts</option>
                <option value="clothing">Clothing</option>
                <option value="general">General Retail</option>
              </select>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setAddShopOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={creatingShop}>
                {creatingShop ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete confirmation dialog */}
      <Dialog
        open={permDeleteTarget !== null}
        onOpenChange={(o) => !o && setPermDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('settings.deleteForeverTitle')}</DialogTitle>
            <DialogDescription>
              {t('settings.deleteForeverBody', { name: permDeleteTarget?.name ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPermDeleteTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingPerm}
              onClick={() => void handleConfirmPermanentDelete()}
            >
              {deletingPerm ? t('common.saving') : t('settings.deleteForever')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
