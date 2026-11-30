import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CopyCheck,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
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
import { useToast } from '@/components/ui/toast';
import { createBrand, createCategory, saveProductWithVariants } from '@/features/products/api';
import { generateCode128Value } from '@/features/products/barcode';
import { CameraScannerDialog } from '@/features/products/components/CameraScannerDialog';
import { VariantGridHelper } from '@/features/products/components/VariantGridHelper';
import { uploadProductPhoto } from '@/features/products/imageUpload';
import {
  findDefaultUnitId,
  parseDropdownOptions,
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
  type VariantInputValues,
} from '@/features/products/schemas';
import type { ProductWithDetails, ShopCatalogMeta } from '@/features/products/types';
import type { ShopRow, UnitRow } from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';

interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shop: ShopRow;
  meta: ShopCatalogMeta;
  allProducts: ProductWithDetails[];
  editingProduct: ProductWithDetails | null;
  onSaved: () => Promise<void>;
  onMetaChanged: () => Promise<void>;
  onOpenExistingProduct?: (productId: string) => void;
}

function buildInitialValues(
  editingProduct: ProductWithDetails | null,
  units: UnitRow[],
): ProductFormInput {
  if (editingProduct) {
    const cfObj =
      editingProduct.custom_fields &&
      typeof editingProduct.custom_fields === 'object' &&
      !Array.isArray(editingProduct.custom_fields)
        ? (editingProduct.custom_fields as Record<string, string | number | boolean>)
        : {};
    return {
      id: editingProduct.id,
      name: editingProduct.name,
      category_id: editingProduct.category_id,
      brand_id: editingProduct.brand_id,
      unit_id: editingProduct.unit_id ?? findDefaultUnitId(units),
      description: editingProduct.description,
      notes: editingProduct.notes,
      product_type: editingProduct.product_type,
      track_serials: editingProduct.track_serials,
      track_expiry: editingProduct.track_expiry,
      part_number: editingProduct.part_number ?? '',
      compatible_models_text: editingProduct.compatible_models.join(', '),
      warranty_months: editingProduct.warranty_months ?? '',
      photo_urls: editingProduct.photo_urls,
      custom_fields: cfObj,
      low_stock_alert: editingProduct.low_stock_alert,
      is_active: editingProduct.is_active,
      variants: editingProduct.variants.map((v) => ({
        id: v.id,
        variant_name: v.variant_name,
        sku: v.sku ?? '',
        barcode: v.barcode ?? '',
        attributes:
          v.attributes && typeof v.attributes === 'object' && !Array.isArray(v.attributes)
            ? (v.attributes as Record<string, string>)
            : {},
        buying_price: v.buying_price ?? 0,
        retail_price: v.retail_price,
        wholesale_price: v.wholesale_price,
        opening_stock: 0,
        low_stock_alert: v.low_stock_alert,
        expiry_date: '',
        batch_code: '',
        serial_numbers: [],
      })),
      combo_items: editingProduct.combo_items.map((c) => ({
        component_variant_id: c.component_variant_id,
        quantity: Number(c.quantity),
      })),
    };
  }

  return {
    name: '',
    category_id: null,
    brand_id: null,
    unit_id: findDefaultUnitId(units),
    description: '',
    notes: '',
    product_type: 'standard',
    track_serials: false,
    track_expiry: false,
    part_number: '',
    compatible_models_text: '',
    warranty_months: '',
    photo_urls: [],
    custom_fields: {},
    low_stock_alert: 5,
    is_active: true,
    variants: [
      {
        variant_name: 'Default',
        sku: '',
        barcode: '',
        attributes: {},
        buying_price: 0,
        retail_price: 0,
        wholesale_price: 0,
        opening_stock: 0,
        expiry_date: '',
        batch_code: '',
        serial_numbers: [],
      },
    ],
    combo_items: [],
  };
}

export function ProductFormDialog({
  open,
  onOpenChange,
  shop,
  meta,
  allProducts,
  editingProduct,
  onSaved,
  onMetaChanged,
  onOpenExistingProduct,
}: ProductFormDialogProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();

  const isEditing = editingProduct !== null;
  const isClothingShop = shop.shop_type === 'clothing';
  const isBikeShop = shop.shop_type === 'bike_parts';

  const [showAdvanced, setShowAdvanced] = React.useState(() =>
    Boolean(
      editingProduct &&
      (editingProduct.product_type === 'combo' ||
        editingProduct.track_serials ||
        editingProduct.track_expiry ||
        editingProduct.description ||
        editingProduct.notes),
    ),
  );
  const [showVariantGrid, setShowVariantGrid] = React.useState(false);
  const [quickCatName, setQuickCatName] = React.useState('');
  const [showQuickCat, setShowQuickCat] = React.useState(false);
  const [quickBrandName, setQuickBrandName] = React.useState('');
  const [showQuickBrand, setShowQuickBrand] = React.useState(false);
  const [uploadingPhoto, setUploadingPhoto] = React.useState(false);
  const [scanVariantIndex, setScanVariantIndex] = React.useState<number | null>(null);
  const [bulkBuy, setBulkBuy] = React.useState('');
  const [bulkRetail, setBulkRetail] = React.useState('');
  const [bulkWholesale, setBulkWholesale] = React.useState('');
  const [customFieldError, setCustomFieldError] = React.useState<string | null>(null);

  const activeUnits = React.useMemo(
    () => meta.units.filter((u) => u.is_active || u.id === editingProduct?.unit_id),
    [meta.units, editingProduct?.unit_id],
  );

  const visibleCustomFields = React.useMemo(() => {
    const existingObj =
      editingProduct?.custom_fields &&
      typeof editingProduct.custom_fields === 'object' &&
      !Array.isArray(editingProduct.custom_fields)
        ? (editingProduct.custom_fields as Record<string, unknown>)
        : {};
    return meta.customFields.filter((cf) => {
      if (cf.is_active) return true;
      const savedVal = existingObj[cf.field_key];
      return savedVal !== undefined && savedVal !== null && String(savedVal).trim() !== '';
    });
  }, [meta.customFields, editingProduct]);

  const form = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: buildInitialValues(
      editingProduct,
      meta.units.filter((u) => u.is_active),
    ),
  });

  const variantArray = useFieldArray({ control: form.control, name: 'variants' });
  const comboArray = useFieldArray({ control: form.control, name: 'combo_items' });

  const nameWatch = useWatch({ control: form.control, name: 'name' }) ?? '';
  const categoryIdWatch = useWatch({ control: form.control, name: 'category_id' });
  const brandIdWatch = useWatch({ control: form.control, name: 'brand_id' });
  const unitIdWatch = useWatch({ control: form.control, name: 'unit_id' });
  const productType = useWatch({ control: form.control, name: 'product_type' });
  const trackExpiry = useWatch({ control: form.control, name: 'track_expiry' });
  const photoUrls = useWatch({ control: form.control, name: 'photo_urls' }) ?? [];
  const customFieldsWatch = useWatch({ control: form.control, name: 'custom_fields' }) ?? {};
  const watchedVariants = useWatch({ control: form.control, name: 'variants' }) ?? [];

  const duplicateProduct = React.useMemo(() => {
    const trimmed = nameWatch.trim().toLowerCase();
    if (!trimmed) return null;
    const targetBrand = brandIdWatch ?? null;
    return (
      allProducts.find(
        (p) =>
          p.id !== editingProduct?.id &&
          p.name.trim().toLowerCase() === trimmed &&
          (p.brand_id ?? null) === targetBrand,
      ) ?? null
    );
  }, [allProducts, brandIdWatch, editingProduct, nameWatch]);

  // If units finished loading after dialog opened and unit_id is still empty on a new product, set Pieces
  React.useEffect(() => {
    if (!isEditing && !unitIdWatch && meta.units.length > 0) {
      const defaultUnit = findDefaultUnitId(meta.units);
      if (defaultUnit) {
        form.setValue('unit_id', defaultUnit);
      }
    }
  }, [isEditing, unitIdWatch, meta.units, form]);

  const setCustomFieldValue = (key: string, value: string | number | boolean) => {
    setCustomFieldError(null);
    const current = form.getValues('custom_fields') ?? {};
    form.setValue(
      'custom_fields',
      { ...current, [key]: value },
      { shouldDirty: true, shouldTouch: true },
    );
  };

  const handleQuickAddCategory = async () => {
    if (!quickCatName.trim()) return;
    try {
      const created = await createCategory(shop.id, quickCatName);
      await onMetaChanged();
      form.setValue('category_id', created.id, { shouldDirty: true });
      setQuickCatName('');
      setShowQuickCat(false);
      showToast({ title: t('products.categoryAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleQuickAddBrand = async () => {
    if (!quickBrandName.trim()) return;
    try {
      const created = await createBrand(shop.id, quickBrandName);
      await onMetaChanged();
      form.setValue('brand_id', created.id, { shouldDirty: true });
      setQuickBrandName('');
      setShowQuickBrand(false);
      showToast({ title: t('products.brandAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const url = await uploadProductPhoto(shop.id, file);
      form.setValue('photo_urls', [...photoUrls, url], { shouldDirty: true });
      showToast({ title: t('products.photoUploaded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleGenerateGrid = (generated: VariantInputValues[]) => {
    const current = form.getValues('variants') ?? [];
    const isSingleUntouchedDefault =
      !isEditing &&
      current.length === 1 &&
      (current[0]?.variant_name ?? '').trim().toLowerCase() === 'default' &&
      !current[0]?.id;

    if (isSingleUntouchedDefault) {
      variantArray.replace(generated);
    } else {
      const existingNames = new Set(
        current.map((v) => (v.variant_name ?? '').trim().toLowerCase()),
      );
      const uniqueNew = generated.filter(
        (v) => !existingNames.has(v.variant_name.trim().toLowerCase()),
      );
      if (uniqueNew.length > 0) {
        variantArray.append(uniqueNew);
      }
    }
    setShowVariantGrid(false);
  };

  const handleApplyPricesToAll = () => {
    const count = variantArray.fields.length;
    if (count < 2) return;
    const hasBuy =
      bulkBuy.trim() !== '' && Number.isFinite(Number(bulkBuy)) && Number(bulkBuy) >= 0;
    const hasRetail =
      bulkRetail.trim() !== '' && Number.isFinite(Number(bulkRetail)) && Number(bulkRetail) >= 0;
    const hasWholesale =
      bulkWholesale.trim() !== '' &&
      Number.isFinite(Number(bulkWholesale)) &&
      Number(bulkWholesale) >= 0;

    if (!hasBuy && !hasRetail && !hasWholesale) {
      // Fall back to copying Variant #1 prices into all other variants
      const first = form.getValues('variants.0');
      if (!first) return;
      for (let i = 1; i < count; i += 1) {
        form.setValue(`variants.${i}.buying_price`, first.buying_price, { shouldDirty: true });
        form.setValue(`variants.${i}.retail_price`, first.retail_price, { shouldDirty: true });
        form.setValue(`variants.${i}.wholesale_price`, first.wholesale_price, {
          shouldDirty: true,
        });
      }
    } else {
      for (let i = 0; i < count; i += 1) {
        if (hasBuy) {
          form.setValue(`variants.${i}.buying_price`, Number(bulkBuy), { shouldDirty: true });
        }
        if (hasRetail) {
          form.setValue(`variants.${i}.retail_price`, Number(bulkRetail), { shouldDirty: true });
        }
        if (hasWholesale) {
          form.setValue(`variants.${i}.wholesale_price`, Number(bulkWholesale), {
            shouldDirty: true,
          });
        }
      }
    }
    showToast({ title: t('products.appliedToAllVariants'), variant: 'success' });
  };

  const onSubmit = async (values: ProductFormValues) => {
    if (duplicateProduct) {
      showToast({
        title: t('common.errorTitle'),
        description: t('products.duplicateProductWarning', { name: duplicateProduct.name }),
        variant: 'error',
      });
      return;
    }

    // Check required active custom fields
    for (const cf of visibleCustomFields) {
      if (cf.is_active && cf.is_required) {
        const val = values.custom_fields[cf.field_key];
        if (val === undefined || val === null || String(val).trim() === '') {
          setCustomFieldError(t('products.customFieldRequiredError', { label: cf.label }));
          return;
        }
      }
    }

    try {
      await saveProductWithVariants(shop.id, values);
      showToast({
        title: isEditing ? t('products.updateSuccess') : t('products.createSuccess'),
        variant: 'success',
      });
      await onSaved();
      onOpenChange(false);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const availableComboVariants = React.useMemo(() => {
    const list: { id: string; label: string }[] = [];
    for (const p of allProducts) {
      if (p.id === editingProduct?.id || p.product_type === 'combo') continue;
      for (const v of p.variants) {
        list.push({
          id: v.id,
          label: v.variant_name === 'Default' ? p.name : `${p.name} (${v.variant_name})`,
        });
      }
    }
    return list;
  }, [allProducts, editingProduct]);

  const firstVariant = watchedVariants[0];

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isEditing ? t('products.editTitle') : t('products.addTitle')}
            </DialogTitle>
            <DialogDescription>{shop.name}</DialogDescription>
          </DialogHeader>

          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5" noValidate>
            {/* Basic Details */}
            <div className="space-y-2">
              <Label htmlFor="prod-name">{t('products.name')} *</Label>
              <Input
                id="prod-name"
                placeholder={t('products.namePlaceholder')}
                {...form.register('name')}
              />
              {form.formState.errors.name ? (
                <p className="text-destructive text-sm">{form.formState.errors.name.message}</p>
              ) : null}
              {duplicateProduct ? (
                <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700 dark:bg-amber-950/50 dark:text-amber-100">
                  <p>{t('products.duplicateProductWarning', { name: duplicateProduct.name })}</p>
                  {onOpenExistingProduct ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="shrink-0 bg-white dark:bg-transparent"
                      onClick={() => onOpenExistingProduct(duplicateProduct.id)}
                    >
                      {t('products.openExistingProduct')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {/* Category + inline add */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prod-cat">{t('products.category')}</Label>
                  <button
                    type="button"
                    className="text-primary cursor-pointer text-xs font-medium hover:underline"
                    onClick={() => setShowQuickCat((v) => !v)}
                  >
                    + {t('products.newShort')}
                  </button>
                </div>
                <select
                  id="prod-cat"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={categoryIdWatch ?? ''}
                  onChange={(e) =>
                    form.setValue('category_id', e.target.value || null, { shouldDirty: true })
                  }
                >
                  <option value="">—</option>
                  {meta.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {showQuickCat ? (
                  <div className="flex gap-1.5 pt-1">
                    <Input
                      value={quickCatName}
                      onChange={(e) => setQuickCatName(e.target.value)}
                      placeholder={t('products.categoryPlaceholder')}
                    />
                    <Button type="button" size="sm" onClick={() => void handleQuickAddCategory()}>
                      +
                    </Button>
                  </div>
                ) : null}
              </div>

              {/* Brand + inline add */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="prod-brand">{t('products.brand')}</Label>
                  <button
                    type="button"
                    className="text-primary cursor-pointer text-xs font-medium hover:underline"
                    onClick={() => setShowQuickBrand((v) => !v)}
                  >
                    + {t('products.newShort')}
                  </button>
                </div>
                <select
                  id="prod-brand"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={brandIdWatch ?? ''}
                  onChange={(e) =>
                    form.setValue('brand_id', e.target.value || null, { shouldDirty: true })
                  }
                >
                  <option value="">—</option>
                  {meta.brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
                {showQuickBrand ? (
                  <div className="flex gap-1.5 pt-1">
                    <Input
                      value={quickBrandName}
                      onChange={(e) => setQuickBrandName(e.target.value)}
                      placeholder={t('products.brandPlaceholder')}
                    />
                    <Button type="button" size="sm" onClick={() => void handleQuickAddBrand()}>
                      +
                    </Button>
                  </div>
                ) : null}
              </div>

              {/* Unit (defaults to Pieces) */}
              <div className="space-y-1.5">
                <Label htmlFor="prod-unit">{t('products.unit')}</Label>
                <select
                  id="prod-unit"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={unitIdWatch ?? ''}
                  onChange={(e) =>
                    form.setValue('unit_id', e.target.value || null, { shouldDirty: true })
                  }
                >
                  <option value="">—</option>
                  {activeUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.short_name})
                      {!u.is_active ? ` — ${t('lists.inactiveBadge')}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Bike Shop Specific Fields */}
            {isBikeShop ? (
              <div className="bg-muted/30 border-border grid gap-3 rounded-xl border p-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="prod-part-num">{t('products.partNumber')}</Label>
                  <Input
                    id="prod-part-num"
                    placeholder="2GS-F5805-00"
                    {...form.register('part_number')}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="prod-bikes">{t('products.compatibleBikes')}</Label>
                  <Input
                    id="prod-bikes"
                    placeholder="Yamaha FZ, Bajaj Pulsar 150"
                    {...form.register('compatible_models_text')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prod-warranty">{t('products.warrantyMonths')}</Label>
                  <Input
                    id="prod-warranty"
                    type="number"
                    min={0}
                    placeholder="6"
                    {...form.register('warranty_months')}
                  />
                </div>
              </div>
            ) : null}

            {/* Shop Custom Fields (works identically in Add AND Edit) */}
            {visibleCustomFields.length > 0 ? (
              <div className="space-y-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  {visibleCustomFields.map((cf) => {
                    const val = customFieldsWatch[cf.field_key] ?? '';
                    const opts = parseDropdownOptions(cf.options);
                    return (
                      <div key={cf.id} className="space-y-1.5">
                        <Label htmlFor={`cf-${cf.field_key}`}>
                          {cf.label}
                          {cf.is_active && cf.is_required ? ' *' : ''}
                          {!cf.is_active ? ` (${t('lists.inactiveBadge')})` : ''}
                        </Label>
                        {cf.field_type === 'dropdown' ? (
                          <select
                            id={`cf-${cf.field_key}`}
                            className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                            value={String(val)}
                            onChange={(e) => setCustomFieldValue(cf.field_key, e.target.value)}
                          >
                            <option value="">—</option>
                            {opts.map((o) => (
                              <option key={o} value={o}>
                                {o}
                              </option>
                            ))}
                          </select>
                        ) : cf.field_type === 'boolean' ? (
                          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                            <input
                              type="checkbox"
                              className="size-4"
                              checked={val === true}
                              onChange={(e) => setCustomFieldValue(cf.field_key, e.target.checked)}
                            />
                            <span>{cf.label}</span>
                          </label>
                        ) : (
                          <Input
                            id={`cf-${cf.field_key}`}
                            type={
                              cf.field_type === 'number' || cf.field_type === 'decimal'
                                ? 'number'
                                : cf.field_type === 'date'
                                  ? 'date'
                                  : 'text'
                            }
                            step={cf.field_type === 'decimal' ? '0.01' : undefined}
                            value={String(val)}
                            onChange={(e) =>
                              setCustomFieldValue(
                                cf.field_key,
                                cf.field_type === 'number' || cf.field_type === 'decimal'
                                  ? e.target.value === ''
                                    ? ''
                                    : Number(e.target.value)
                                  : e.target.value,
                              )
                            }
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
                {customFieldError ? (
                  <p className="text-destructive text-sm">{customFieldError}</p>
                ) : null}
              </div>
            ) : null}

            {/* Product Photos */}
            <div className="space-y-2">
              <Label>{t('products.photos')}</Label>
              <div className="flex flex-wrap items-center gap-3">
                {photoUrls.map((url, idx) => (
                  <div key={url} className="relative size-16 overflow-hidden rounded-lg border">
                    <img src={url} alt="" className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        form.setValue(
                          'photo_urls',
                          photoUrls.filter((_, i) => i !== idx),
                          { shouldDirty: true },
                        )
                      }
                      className="absolute top-0.5 right-0.5 flex size-6 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white"
                      aria-label={t('products.removePhoto')}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                <label className="border-input bg-card hover:bg-accent flex size-16 cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed text-xs">
                  <ImagePlus className="text-muted-foreground size-5" aria-hidden="true" />
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="sr-only"
                    disabled={uploadingPhoto}
                    onChange={(e) => void handlePhotoUpload(e)}
                  />
                </label>
              </div>
            </div>

            {/* Variants Section */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label className="text-base font-semibold">{t('products.variantsAndPrices')}</Label>
                <div className="flex flex-wrap gap-2">
                  {isClothingShop ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowVariantGrid((v) => !v)}
                    >
                      {t('products.sizeColorGrid')}
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      variantArray.append({
                        variant_name: `Variant ${variantArray.fields.length + 1}`,
                        sku: '',
                        barcode: '',
                        attributes: {},
                        buying_price: Number(firstVariant?.buying_price ?? 0) || 0,
                        retail_price: Number(firstVariant?.retail_price ?? 0) || 0,
                        wholesale_price: Number(firstVariant?.wholesale_price ?? 0) || 0,
                        opening_stock: 0,
                        expiry_date: '',
                        batch_code: '',
                        serial_numbers: [],
                      })
                    }
                  >
                    <Plus className="size-4" aria-hidden="true" />
                    <span>{t('products.addVariant')}</span>
                  </Button>
                </div>
              </div>

              {showVariantGrid ? (
                <VariantGridHelper
                  key={`grid-${firstVariant?.buying_price ?? 0}-${firstVariant?.retail_price ?? 0}-${firstVariant?.wholesale_price ?? 0}`}
                  defaultBuyingPrice={Number(firstVariant?.buying_price ?? 0) || 0}
                  defaultRetailPrice={Number(firstVariant?.retail_price ?? 0) || 0}
                  defaultWholesalePrice={Number(firstVariant?.wholesale_price ?? 0) || 0}
                  defaultOpeningStock={Number(firstVariant?.opening_stock ?? 0) || 0}
                  onGenerate={handleGenerateGrid}
                />
              ) : null}

              {/* Bulk "Apply to all variants" helper when 2+ variants exist */}
              {variantArray.fields.length >= 2 ? (
                <div className="bg-muted/30 border-border space-y-2.5 rounded-xl border p-3.5">
                  <p className="text-xs font-semibold">{t('products.bulkPriceTitle')}</p>
                  <div className="grid gap-2 sm:grid-cols-4">
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={t('products.buyingPrice')}
                      value={bulkBuy}
                      onChange={(e) => setBulkBuy(e.target.value)}
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={t('products.retailPrice')}
                      value={bulkRetail}
                      onChange={(e) => setBulkRetail(e.target.value)}
                    />
                    <Input
                      type="number"
                      min={0}
                      step="0.01"
                      placeholder={t('products.wholesalePrice')}
                      value={bulkWholesale}
                      onChange={(e) => setBulkWholesale(e.target.value)}
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={handleApplyPricesToAll}
                    >
                      <CopyCheck className="size-4" aria-hidden="true" />
                      <span>{t('products.applyToAll')}</span>
                    </Button>
                  </div>
                </div>
              ) : null}

              <div className="space-y-3">
                {variantArray.fields.map((field, index) => {
                  const isExistingSavedVariant = Boolean(watchedVariants[index]?.id);
                  return (
                    <div key={field.id} className="border-border space-y-3 rounded-xl border p-4">
                      <div className="flex items-center justify-between gap-2">
                        <Input
                          placeholder={t('products.variantNamePlaceholder')}
                          {...form.register(`variants.${index}.variant_name`)}
                        />
                        {variantArray.fields.length > 1 && !isExistingSavedVariant ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => variantArray.remove(index)}
                            aria-label={t('products.removeVariant')}
                          >
                            <Trash2 className="text-destructive size-4" />
                          </Button>
                        ) : null}
                      </div>

                      <div className="grid gap-3 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label>{t('products.buyingPrice')}</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            {...form.register(`variants.${index}.buying_price`)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{t('products.retailPrice')} *</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            {...form.register(`variants.${index}.retail_price`)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label>{t('products.wholesalePrice')}</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.01"
                            {...form.register(`variants.${index}.wholesale_price`)}
                          />
                        </div>
                      </div>

                      {!isExistingSavedVariant ? (
                        <div className="bg-muted/40 border-border grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
                          <div className="space-y-1">
                            <Label className="font-semibold">{t('products.openingStock')}</Label>
                            <Input
                              type="number"
                              min={0}
                              step="0.001"
                              placeholder="0"
                              {...form.register(`variants.${index}.opening_stock`)}
                            />
                            <p className="text-muted-foreground text-xs">
                              {t('products.openingStockHelper')}
                            </p>
                          </div>
                          {trackExpiry ? (
                            <div className="space-y-1">
                              <Label>{t('products.expiryDate')}</Label>
                              <Input
                                type="date"
                                {...form.register(`variants.${index}.expiry_date`)}
                              />
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>{t('products.barcodeOptional')}</Label>
                          <div className="flex gap-1.5">
                            <Input
                              placeholder="Optional"
                              className="font-mono text-sm"
                              {...form.register(`variants.${index}.barcode`)}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() =>
                                form.setValue(
                                  `variants.${index}.barcode`,
                                  generateCode128Value(shop.invoice_prefix),
                                  { shouldDirty: true },
                                )
                              }
                              aria-label={t('products.generateBarcode')}
                            >
                              <Sparkles className="size-4" />
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={() => setScanVariantIndex(index)}
                              aria-label={t('products.scanBarcode')}
                            >
                              <Camera className="size-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="space-y-1">
                          <Label>{t('products.skuOptional')}</Label>
                          <Input
                            placeholder="SKU-001"
                            className="font-mono text-sm"
                            {...form.register(`variants.${index}.sku`)}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Collapsible Advanced Options */}
            <div className="border-border rounded-xl border">
              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="flex min-h-11 w-full cursor-pointer items-center justify-between px-4 py-2 text-sm font-semibold"
              >
                <span>{t('products.advancedOptions')}</span>
                {showAdvanced ? (
                  <ChevronUp className="size-4" />
                ) : (
                  <ChevronDown className="size-4" />
                )}
              </button>

              {showAdvanced ? (
                <div className="border-border space-y-4 border-t p-4">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="prod-low-alert">{t('products.lowStockAlert')}</Label>
                      <Input
                        id="prod-low-alert"
                        type="number"
                        min={0}
                        step="0.001"
                        {...form.register('low_stock_alert')}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="prod-type">{t('products.productType')}</Label>
                      <select
                        id="prod-type"
                        className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                        {...form.register('product_type')}
                      >
                        <option value="standard">{t('products.typeStandard')}</option>
                        <option value="combo">{t('products.typeCombo')}</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-4">
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        {...form.register('track_serials')}
                      />
                      <span>{t('products.trackSerials')}</span>
                    </label>
                    <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        className="size-4"
                        {...form.register('track_expiry')}
                      />
                      <span>{t('products.trackExpiry')}</span>
                    </label>
                  </div>

                  {productType === 'combo' ? (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label>{t('products.comboComponents')}</Label>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={availableComboVariants.length === 0}
                          onClick={() =>
                            comboArray.append({
                              component_variant_id: availableComboVariants[0]?.id ?? '',
                              quantity: 1,
                            })
                          }
                        >
                          <Plus className="size-4" />
                          <span>{t('products.addComponent')}</span>
                        </Button>
                      </div>
                      {comboArray.fields.map((cField, idx) => (
                        <div key={cField.id} className="flex items-center gap-2">
                          <select
                            className="border-input bg-background flex min-h-11 flex-1 rounded-lg border px-3 text-sm"
                            {...form.register(`combo_items.${idx}.component_variant_id`)}
                          >
                            {availableComboVariants.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <Input
                            type="number"
                            min={0.001}
                            step="0.001"
                            className="w-24"
                            {...form.register(`combo_items.${idx}.quantity`)}
                          />
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={() => comboArray.remove(idx)}
                          >
                            <Trash2 className="text-destructive size-4" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="space-y-1.5">
                    <Label htmlFor="prod-desc">{t('products.description')}</Label>
                    <Input id="prod-desc" {...form.register('description')} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prod-notes">{t('products.notes')}</Label>
                    <Input id="prod-notes" {...form.register('notes')} />
                  </div>
                </div>
              ) : null}
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button
                type="submit"
                disabled={
                  form.formState.isSubmitting || uploadingPhoto || duplicateProduct !== null
                }
              >
                {form.formState.isSubmitting ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <CameraScannerDialog
        open={scanVariantIndex !== null}
        onOpenChange={(next) => !next && setScanVariantIndex(null)}
        onDetected={(code) => {
          if (scanVariantIndex !== null) {
            form.setValue(`variants.${scanVariantIndex}.barcode`, code, { shouldDirty: true });
          }
        }}
      />
    </>
  );
}
