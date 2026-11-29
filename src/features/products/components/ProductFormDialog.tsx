import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, ChevronDown, ChevronUp, ImagePlus, Plus, Sparkles, Trash2, X } from 'lucide-react';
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
  productFormSchema,
  type ProductFormInput,
  type ProductFormValues,
} from '@/features/products/schemas';
import type { ProductWithDetails, ShopCatalogMeta } from '@/features/products/types';
import type { ShopRow } from '@/lib/database.types';

interface ProductFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shop: ShopRow;
  meta: ShopCatalogMeta;
  allProducts: ProductWithDetails[];
  editingProduct: ProductWithDetails | null;
  onSaved: () => Promise<void>;
  onMetaChanged: () => Promise<void>;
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

  const form = useForm<ProductFormInput, unknown, ProductFormValues>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: '',
      category_id: null,
      brand_id: null,
      unit_id: meta.units[0]?.id ?? null,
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
    },
  });

  const variantArray = useFieldArray({ control: form.control, name: 'variants' });
  const comboArray = useFieldArray({ control: form.control, name: 'combo_items' });

  const productType = useWatch({ control: form.control, name: 'product_type' });
  const trackExpiry = useWatch({ control: form.control, name: 'track_expiry' });
  const photoUrls = useWatch({ control: form.control, name: 'photo_urls' }) ?? [];
  const customFieldsWatch = useWatch({ control: form.control, name: 'custom_fields' }) ?? {};

  React.useEffect(() => {
    if (!open) return;
    if (editingProduct) {
      const cfObj =
        editingProduct.custom_fields &&
        typeof editingProduct.custom_fields === 'object' &&
        !Array.isArray(editingProduct.custom_fields)
          ? (editingProduct.custom_fields as Record<string, string | number | boolean>)
          : {};
      form.reset({
        id: editingProduct.id,
        name: editingProduct.name,
        category_id: editingProduct.category_id,
        brand_id: editingProduct.brand_id,
        unit_id: editingProduct.unit_id,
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
      });
    } else {
      form.reset({
        name: '',
        category_id: null,
        brand_id: null,
        unit_id: meta.units[0]?.id ?? null,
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
      });
    }
  }, [open, editingProduct, meta.units, form]);

  const handleQuickAddCategory = async () => {
    if (!quickCatName.trim()) return;
    try {
      const created = await createCategory(shop.id, quickCatName);
      await onMetaChanged();
      form.setValue('category_id', created.id);
      setQuickCatName('');
      setShowQuickCat(false);
      showToast({ title: t('products.categoryAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    }
  };

  const handleQuickAddBrand = async () => {
    if (!quickBrandName.trim()) return;
    try {
      const created = await createBrand(shop.id, quickBrandName);
      await onMetaChanged();
      form.setValue('brand_id', created.id);
      setQuickBrandName('');
      setShowQuickBrand(false);
      showToast({ title: t('products.brandAdded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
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
      form.setValue('photo_urls', [...photoUrls, url]);
      showToast({ title: t('products.photoUploaded'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: err instanceof Error ? err.message : undefined,
        variant: 'error',
      });
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const onSubmit = async (values: ProductFormValues) => {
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
        description: err instanceof Error ? err.message : t('products.saveFailed'),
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
                  value={useWatch({ control: form.control, name: 'category_id' }) ?? ''}
                  onChange={(e) => form.setValue('category_id', e.target.value || null)}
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
                  value={useWatch({ control: form.control, name: 'brand_id' }) ?? ''}
                  onChange={(e) => form.setValue('brand_id', e.target.value || null)}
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

              {/* Unit */}
              <div className="space-y-1.5">
                <Label htmlFor="prod-unit">{t('products.unit')}</Label>
                <select
                  id="prod-unit"
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                  value={useWatch({ control: form.control, name: 'unit_id' }) ?? ''}
                  onChange={(e) => form.setValue('unit_id', e.target.value || null)}
                >
                  <option value="">—</option>
                  {meta.units.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.short_name})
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

            {/* Shop Custom Fields */}
            {meta.customFields.length > 0 ? (
              <div className="grid gap-3 sm:grid-cols-2">
                {meta.customFields.map((cf) => {
                  const val = customFieldsWatch[cf.field_key] ?? '';
                  const opts = Array.isArray(cf.options) ? (cf.options as string[]) : [];
                  return (
                    <div key={cf.id} className="space-y-1.5">
                      <Label htmlFor={`cf-${cf.field_key}`}>
                        {cf.label}
                        {cf.is_required ? ' *' : ''}
                      </Label>
                      {cf.field_type === 'dropdown' ? (
                        <select
                          id={`cf-${cf.field_key}`}
                          className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-base"
                          value={String(val)}
                          onChange={(e) =>
                            form.setValue('custom_fields', {
                              ...customFieldsWatch,
                              [cf.field_key]: e.target.value,
                            })
                          }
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
                            onChange={(e) =>
                              form.setValue('custom_fields', {
                                ...customFieldsWatch,
                                [cf.field_key]: e.target.checked,
                              })
                            }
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
                            form.setValue('custom_fields', {
                              ...customFieldsWatch,
                              [cf.field_key]:
                                cf.field_type === 'number' || cf.field_type === 'decimal'
                                  ? e.target.value === ''
                                    ? ''
                                    : Number(e.target.value)
                                  : e.target.value,
                            })
                          }
                        />
                      )}
                    </div>
                  );
                })}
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
                  {isClothingShop && !isEditing ? (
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
                        buying_price: 0,
                        retail_price: 0,
                        wholesale_price: 0,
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
                  onGenerate={(generated) => {
                    variantArray.replace(generated);
                    setShowVariantGrid(false);
                  }}
                />
              ) : null}

              <div className="space-y-3">
                {variantArray.fields.map((field, index) => (
                  <div key={field.id} className="border-border space-y-3 rounded-xl border p-4">
                    <div className="flex items-center justify-between gap-2">
                      <Input
                        placeholder={t('products.variantNamePlaceholder')}
                        {...form.register(`variants.${index}.variant_name`)}
                      />
                      {variantArray.fields.length > 1 && !field.id ? (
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

                    {!editingProduct ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label>{t('products.openingStock')}</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.001"
                            {...form.register(`variants.${index}.opening_stock`)}
                          />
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
                  </div>
                ))}
              </div>
            </div>

            {/* Collapsible Advanced Options (Section 4: keep screen uncluttered) */}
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
              <Button type="submit" disabled={form.formState.isSubmitting || uploadingPhoto}>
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
            form.setValue(`variants.${scanVariantIndex}.barcode`, code);
          }
        }}
      />
    </>
  );
}
