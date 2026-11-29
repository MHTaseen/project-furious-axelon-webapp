import * as React from 'react';
import { Plus, Sliders } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import {
  createBrand,
  createCategory,
  createCustomFieldDefinition,
  createUnit,
} from '@/features/products/api';
import { parseCommaList } from '@/features/products/schemas';
import type { ShopCatalogMeta } from '@/features/products/types';
import type { CustomFieldType } from '@/lib/database.types';

interface CatalogSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shopId: string;
  isOwner: boolean;
  meta: ShopCatalogMeta;
  onChanged: () => Promise<void>;
}

type TabKey = 'categories' | 'brands' | 'units' | 'customFields';

export function CatalogSettingsDialog({
  open,
  onOpenChange,
  shopId,
  isOwner,
  meta,
  onChanged,
}: CatalogSettingsDialogProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [tab, setTab] = React.useState<TabKey>('categories');
  const [busy, setBusy] = React.useState(false);

  // Category state
  const [catName, setCatName] = React.useState('');
  const [catParentId, setCatParentId] = React.useState('');
  // Brand state
  const [brandName, setBrandName] = React.useState('');
  // Unit state
  const [unitName, setUnitName] = React.useState('');
  const [unitShort, setUnitShort] = React.useState('');
  const [unitDecimal, setUnitDecimal] = React.useState(false);
  // Custom field state (owner only)
  const [cfLabel, setCfLabel] = React.useState('');
  const [cfType, setCfType] = React.useState<CustomFieldType>('text');
  const [cfOptions, setCfOptions] = React.useState('');
  const [cfRequired, setCfRequired] = React.useState(false);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    setBusy(true);
    try {
      await createCategory(shopId, catName, catParentId || null);
      setCatName('');
      setCatParentId('');
      await onChanged();
      showToast({ title: t('products.categoryAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!brandName.trim()) return;
    setBusy(true);
    try {
      await createBrand(shopId, brandName);
      setBrandName('');
      await onChanged();
      showToast({ title: t('products.brandAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!unitName.trim() || !unitShort.trim()) return;
    setBusy(true);
    try {
      await createUnit(shopId, unitName, unitShort, unitDecimal);
      setUnitName('');
      setUnitShort('');
      setUnitDecimal(false);
      await onChanged();
      showToast({ title: t('products.unitAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomField = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = cfLabel.trim();
    if (!label) return;
    const key = label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^[^a-z]+/, 'f_')
      .replace(/_+$/, '')
      .slice(0, 40);
    setBusy(true);
    try {
      await createCustomFieldDefinition(shopId, {
        field_key: key,
        label,
        field_type: cfType,
        options: cfType === 'dropdown' ? parseCommaList(cfOptions) : [],
        is_required: cfRequired,
      });
      setCfLabel('');
      setCfOptions('');
      setCfRequired(false);
      await onChanged();
      showToast({ title: t('products.customFieldAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sliders className="size-5" aria-hidden="true" />
            <span>{t('products.catalogSettingsTitle')}</span>
          </DialogTitle>
          <DialogDescription>{t('products.catalogSettingsSubtitle')}</DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap gap-2">
          {(
            ['categories', 'brands', 'units', ...(isOwner ? ['customFields'] : [])] as TabKey[]
          ).map((key) => (
            <Button
              key={key}
              type="button"
              size="sm"
              variant={tab === key ? 'default' : 'outline'}
              onClick={() => setTab(key)}
            >
              {t(`products.tab_${key}`)}
            </Button>
          ))}
        </div>

        {tab === 'categories' ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddCategory(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cat-name">{t('products.categoryName')}</Label>
                  <Input
                    id="cat-name"
                    value={catName}
                    onChange={(e) => setCatName(e.target.value)}
                    placeholder={t('products.categoryPlaceholder')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cat-parent">{t('products.parentCategory')}</Label>
                  <select
                    id="cat-parent"
                    value={catParentId}
                    onChange={(e) => setCatParentId(e.target.value)}
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  >
                    <option value="">{t('products.noneTopLevel')}</option>
                    {meta.categories
                      .filter((c) => !c.parent_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
              <Button type="submit" size="sm" disabled={busy || !catName.trim()}>
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('products.addCategory')}</span>
              </Button>
            </form>

            <div className="flex flex-wrap gap-2">
              {meta.categories.map((c) => {
                const parent = c.parent_id
                  ? meta.categories.find((p) => p.id === c.parent_id)
                  : null;
                return (
                  <Badge key={c.id} variant="outline">
                    {parent ? `${parent.name} › ${c.name}` : c.name}
                  </Badge>
                );
              })}
            </div>
          </div>
        ) : null}

        {tab === 'brands' ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddBrand(e)} className="flex gap-2">
              <Input
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                placeholder={t('products.brandPlaceholder')}
                aria-label={t('products.brand')}
              />
              <Button type="submit" disabled={busy || !brandName.trim()}>
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('common.save')}</span>
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {meta.brands.map((b) => (
                <Badge key={b.id} variant="outline">
                  {b.name}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'units' ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddUnit(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder={t('products.unitNamePlaceholder')}
                />
                <Input
                  value={unitShort}
                  onChange={(e) => setUnitShort(e.target.value)}
                  placeholder={t('products.unitShortPlaceholder')}
                />
              </div>
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={unitDecimal}
                  onChange={(e) => setUnitDecimal(e.target.checked)}
                />
                <span>{t('products.allowDecimalQty')}</span>
              </label>
              <Button
                type="submit"
                size="sm"
                disabled={busy || !unitName.trim() || !unitShort.trim()}
              >
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('products.addUnit')}</span>
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {meta.units.map((u) => (
                <Badge key={u.id} variant="outline">
                  {u.name} ({u.short_name}){u.allow_decimal ? ' · 0.0' : ''}
                </Badge>
              ))}
            </div>
          </div>
        ) : null}

        {tab === 'customFields' && isOwner ? (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleAddCustomField(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cf-label">{t('products.customFieldLabel')}</Label>
                  <Input
                    id="cf-label"
                    value={cfLabel}
                    onChange={(e) => setCfLabel(e.target.value)}
                    placeholder="e.g. Fabric, Material, Fit"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cf-type">{t('products.customFieldType')}</Label>
                  <select
                    id="cf-type"
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as CustomFieldType)}
                    className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  >
                    <option value="text">Text</option>
                    <option value="alphanumeric">Alphanumeric</option>
                    <option value="number">Number</option>
                    <option value="decimal">Decimal</option>
                    <option value="date">Date</option>
                    <option value="boolean">Yes / No</option>
                    <option value="dropdown">Dropdown</option>
                  </select>
                </div>
              </div>
              {cfType === 'dropdown' ? (
                <div className="space-y-1.5">
                  <Label htmlFor="cf-options">{t('products.dropdownOptions')}</Label>
                  <Input
                    id="cf-options"
                    value={cfOptions}
                    onChange={(e) => setCfOptions(e.target.value)}
                    placeholder="Cotton, Linen, Denim"
                  />
                </div>
              ) : null}
              <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4"
                  checked={cfRequired}
                  onChange={(e) => setCfRequired(e.target.checked)}
                />
                <span>{t('products.requiredField')}</span>
              </label>
              <Button type="submit" size="sm" disabled={busy || !cfLabel.trim()}>
                <Plus className="size-4" aria-hidden="true" />
                <span>{t('products.addCustomField')}</span>
              </Button>
            </form>

            <div className="space-y-2">
              {meta.customFields.map((cf) => (
                <div
                  key={cf.id}
                  className="border-border flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                >
                  <span className="font-medium">{cf.label}</span>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary">{cf.field_type}</Badge>
                    {cf.is_required ? <Badge variant="warning">*</Badge> : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
