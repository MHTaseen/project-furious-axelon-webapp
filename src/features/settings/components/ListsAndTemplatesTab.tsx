import * as React from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ListChecks,
  MessageSquareText,
  Pencil,
  Plus,
  Power,
  Ruler,
  SlidersHorizontal,
  Tag,
  Trash2,
} from 'lucide-react';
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
import { parseCommaList, parseDropdownOptions } from '@/features/products/schemas';
import {
  deleteOwnerListItem,
  fetchOwnerListsBundle,
  saveOwnerCustomField,
  saveOwnerExpenseCategory,
  saveOwnerUnit,
  saveOwnerWhatsappTemplate,
} from '@/features/settings/api';
import type {
  CustomFieldDefinitionRow,
  CustomFieldType,
  ExpenseCategoryRow,
  ShopRow,
  UnitRow,
  WhatsappTemplateRow,
} from '@/lib/database.types';
import { mapDatabaseError } from '@/lib/errors';

const BUILTIN_TEMPLATE_KEYS = new Set([
  'invoice',
  'due_reminder',
  'installment_reminder',
  'offer_broadcast',
  'birthday_wish',
  'quotation',
  'purchase_order',
  'customer_statement',
]);

const CUSTOM_FIELD_TYPES: CustomFieldType[] = [
  'text',
  'alphanumeric',
  'number',
  'decimal',
  'date',
  'boolean',
  'dropdown',
];

type SubTab = 'units' | 'custom_fields' | 'expense_categories' | 'whatsapp_templates';

type DeleteTarget = {
  kind: 'unit' | 'custom_field' | 'expense_category' | 'whatsapp_template';
  id: string;
  label: string;
  usageCount: number;
  isBuiltInTemplate?: boolean;
  isActive: boolean;
  onDeactivate: () => Promise<void>;
};

export function ListsAndTemplatesTab({
  shops,
  defaultShopId,
}: {
  shops: ShopRow[];
  defaultShopId: string | null;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [selectedShopId, setSelectedShopId] = React.useState<string>(
    defaultShopId ?? shops[0]?.id ?? '',
  );
  const [subTab, setSubTab] = React.useState<SubTab>('units');

  const effectiveShopId = shops.some((s) => s.id === selectedShopId)
    ? selectedShopId
    : (shops[0]?.id ?? '');

  const bundleQuery = useQuery({
    queryKey: ['owner-lists-bundle', effectiveShopId],
    enabled: Boolean(effectiveShopId),
    queryFn: () => fetchOwnerListsBundle(effectiveShopId),
  });

  const refreshAll = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['owner-lists-bundle', effectiveShopId] }),
      queryClient.invalidateQueries({ queryKey: ['shop-catalog-meta', effectiveShopId] }),
      queryClient.invalidateQueries({ queryKey: ['expense-categories', effectiveShopId] }),
      queryClient.invalidateQueries({ queryKey: ['whatsapp-templates'] }),
    ]);
  }, [effectiveShopId, queryClient]);

  // Unit dialog
  const [unitModalOpen, setUnitModalOpen] = React.useState(false);
  const [editingUnit, setEditingUnit] = React.useState<UnitRow | null>(null);
  const [unitName, setUnitName] = React.useState('');
  const [unitShort, setUnitShort] = React.useState('');
  const [unitDecimal, setUnitDecimal] = React.useState(false);

  // Custom field dialog
  const [cfModalOpen, setCfModalOpen] = React.useState(false);
  const [editingCf, setEditingCf] = React.useState<CustomFieldDefinitionRow | null>(null);
  const [cfLabel, setCfLabel] = React.useState('');
  const [cfType, setCfType] = React.useState<CustomFieldType>('text');
  const [cfOptions, setCfOptions] = React.useState('');
  const [cfRequired, setCfRequired] = React.useState(false);
  const [cfOrder, setCfOrder] = React.useState('0');

  // Expense category dialog
  const [ecModalOpen, setEcModalOpen] = React.useState(false);
  const [editingEc, setEditingEc] = React.useState<ExpenseCategoryRow | null>(null);
  const [ecName, setEcName] = React.useState('');

  // WhatsApp template dialog
  const [tplModalOpen, setTplModalOpen] = React.useState(false);
  const [editingTpl, setEditingTpl] = React.useState<WhatsappTemplateRow | null>(null);
  const [tplKey, setTplKey] = React.useState('');
  const [tplTitle, setTplTitle] = React.useState('');
  const [tplEn, setTplEn] = React.useState('');
  const [tplBn, setTplBn] = React.useState('');

  // Shared busy & delete confirmation dialog
  const [busy, setBusy] = React.useState(false);
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget | null>(null);
  const [deleteError, setDeleteError] = React.useState<string | null>(null);

  const openUnitForm = (unit: UnitRow | null) => {
    setEditingUnit(unit);
    setUnitName(unit?.name ?? '');
    setUnitShort(unit?.short_name ?? '');
    setUnitDecimal(unit?.allow_decimal ?? false);
    setUnitModalOpen(true);
  };

  const openCfForm = (cf: CustomFieldDefinitionRow | null) => {
    setEditingCf(cf);
    setCfLabel(cf?.label ?? '');
    setCfType(cf?.field_type ?? 'text');
    setCfOptions(cf ? parseDropdownOptions(cf.options).join(', ') : '');
    setCfRequired(cf?.is_required ?? false);
    setCfOrder(String(cf?.sort_order ?? bundleQuery.data?.customFields.length ?? 0));
    setCfModalOpen(true);
  };

  const openEcForm = (ec: ExpenseCategoryRow | null) => {
    setEditingEc(ec);
    setEcName(ec?.name ?? '');
    setEcModalOpen(true);
  };

  const openTplForm = (tpl: WhatsappTemplateRow | null) => {
    setEditingTpl(tpl);
    setTplKey(tpl?.template_key ?? '');
    setTplTitle(tpl?.title ?? '');
    setTplEn(tpl?.body_en ?? '');
    setTplBn(tpl?.body_bn ?? '');
    setTplModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveShopId || !unitName.trim() || !unitShort.trim()) return;
    setBusy(true);
    try {
      await saveOwnerUnit(effectiveShopId, {
        id: editingUnit?.id,
        name: unitName,
        short_name: unitShort,
        allow_decimal: unitDecimal,
      });
      await refreshAll();
      setUnitModalOpen(false);
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveCf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveShopId || !cfLabel.trim()) return;
    setBusy(true);
    try {
      await saveOwnerCustomField(effectiveShopId, {
        id: editingCf?.id,
        label: cfLabel,
        field_type: cfType,
        options: cfType === 'dropdown' ? parseCommaList(cfOptions) : [],
        is_required: cfRequired,
        sort_order: Math.max(0, Math.round(Number(cfOrder) || 0)),
      });
      await refreshAll();
      setCfModalOpen(false);
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveShopId || !ecName.trim()) return;
    setBusy(true);
    try {
      await saveOwnerExpenseCategory(effectiveShopId, {
        id: editingEc?.id,
        name: ecName,
      });
      await refreshAll();
      setEcModalOpen(false);
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveTpl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim() || !tplEn.trim() || !tplBn.trim()) return;
    setBusy(true);
    try {
      await saveOwnerWhatsappTemplate({
        id: editingTpl?.id,
        template_key: editingTpl ? undefined : tplKey,
        title: tplTitle,
        body_en: tplEn,
        body_bn: tplBn,
      });
      await refreshAll();
      setTplModalOpen(false);
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await refreshAll();
      showToast({ title: t('common.saved'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    setDeleteError(null);
    try {
      await deleteOwnerListItem(deleteTarget.kind, deleteTarget.id);
      await refreshAll();
      setDeleteTarget(null);
      showToast({ title: t('lists.deletedSuccess'), variant: 'success' });
    } catch (err) {
      const friendly = mapDatabaseError(err, t);
      setDeleteError(friendly);
      showToast({
        title: t('common.errorTitle'),
        description: friendly,
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivateFromModal = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await deleteTarget.onDeactivate();
      await refreshAll();
      setDeleteTarget(null);
      setDeleteError(null);
      showToast({ title: t('lists.deactivatedSuccess'), variant: 'success' });
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  const bundle = bundleQuery.data;
  const units = bundle?.units ?? [];
  const customFields = bundle?.customFields ?? [];
  const expenseCategories = bundle?.expenseCategories ?? [];
  const templates = bundle?.templates ?? [];
  const usage = bundle?.usage ?? { units: {}, custom_fields: {}, expense_categories: {} };

  const inUseBlocked = Boolean(
    deleteTarget &&
    (deleteTarget.usageCount > 0 || deleteTarget.isBuiltInTemplate || Boolean(deleteError)),
  );

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <ListChecks className="size-5" aria-hidden="true" />
                <span>{t('lists.title')}</span>
              </CardTitle>
              <CardDescription className="mt-1">{t('lists.subtitle')}</CardDescription>
            </div>
            {subTab !== 'whatsapp_templates' && shops.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor="lists-shop-select" className="text-xs font-medium">
                  {t('lists.shopScope')}:
                </Label>
                <select
                  id="lists-shop-select"
                  value={effectiveShopId}
                  onChange={(e) => setSelectedShopId(e.target.value)}
                  className="border-input bg-background min-h-10 rounded-lg border px-3 text-sm"
                >
                  {shops.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'units', icon: Ruler, labelKey: 'lists.tabUnits' },
                { id: 'custom_fields', icon: SlidersHorizontal, labelKey: 'lists.tabCustomFields' },
                { id: 'expense_categories', icon: Tag, labelKey: 'lists.tabExpenseCategories' },
                {
                  id: 'whatsapp_templates',
                  icon: MessageSquareText,
                  labelKey: 'lists.tabTemplates',
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <Button
                  key={item.id}
                  type="button"
                  size="sm"
                  variant={subTab === item.id ? 'default' : 'outline'}
                  onClick={() => setSubTab(item.id)}
                >
                  <Icon className="size-4" aria-hidden="true" />
                  <span>{t(item.labelKey)}</span>
                </Button>
              );
            })}
          </div>

          {bundleQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-16 w-full" />
            </div>
          ) : null}

          {/* Units Section */}
          {!bundleQuery.isLoading && subTab === 'units' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">{t('lists.unitsHint')}</p>
                <Button type="button" size="sm" onClick={() => openUnitForm(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t('products.addUnit')}</span>
                </Button>
              </div>
              {units.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">{t('lists.empty')}</p>
              ) : (
                <div className="divide-border divide-y rounded-xl border">
                  {units.map((u) => {
                    const cnt = Number(usage.units[u.id] ?? 0);
                    return (
                      <div
                        key={u.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold break-words">{u.name}</span>
                            <Badge variant="outline">{u.short_name}</Badge>
                            {u.allow_decimal ? (
                              <Badge variant="secondary">{t('lists.decimalAllowed')}</Badge>
                            ) : null}
                            {!u.is_active ? (
                              <Badge variant="warning">{t('lists.inactiveBadge')}</Badge>
                            ) : null}
                          </div>
                          <p className="text-muted-foreground text-xs">
                            {cnt > 0
                              ? t('lists.usedByProducts', { count: cnt })
                              : t('lists.unused')}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openUnitForm(u)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void handleToggleActive(() =>
                                saveOwnerUnit(effectiveShopId, {
                                  id: u.id,
                                  name: u.name,
                                  short_name: u.short_name,
                                  allow_decimal: u.allow_decimal,
                                  is_active: !u.is_active,
                                }),
                              )
                            }
                          >
                            {u.is_active ? (
                              <>
                                <Power className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.deactivate')}</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.reactivate')}</span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'unit',
                                id: u.id,
                                label: `${u.name} (${u.short_name})`,
                                usageCount: cnt,
                                isActive: u.is_active,
                                onDeactivate: async () => {
                                  await saveOwnerUnit(effectiveShopId, {
                                    id: u.id,
                                    name: u.name,
                                    short_name: u.short_name,
                                    allow_decimal: u.allow_decimal,
                                    is_active: false,
                                  });
                                },
                              });
                            }}
                          >
                            <Trash2 className="text-destructive size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Custom Fields Section */}
          {!bundleQuery.isLoading && subTab === 'custom_fields' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">{t('lists.customFieldsHint')}</p>
                <Button type="button" size="sm" onClick={() => openCfForm(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t('products.addCustomField')}</span>
                </Button>
              </div>
              {customFields.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">{t('lists.empty')}</p>
              ) : (
                <div className="divide-border divide-y rounded-xl border">
                  {customFields.map((cf) => {
                    const cnt = Number(usage.custom_fields[cf.id] ?? 0);
                    const opts = parseDropdownOptions(cf.options);
                    return (
                      <div
                        key={cf.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold break-words">{cf.label}</span>
                            <Badge variant="secondary">
                              {t(`lists.fieldType_${cf.field_type}`)}
                            </Badge>
                            {cf.is_required ? (
                              <Badge variant="outline">{t('lists.requiredBadge')}</Badge>
                            ) : null}
                            <Badge variant="outline">
                              {t('lists.orderShort')}: {cf.sort_order}
                            </Badge>
                            {!cf.is_active ? (
                              <Badge variant="warning">{t('lists.inactiveBadge')}</Badge>
                            ) : null}
                          </div>
                          {opts.length > 0 ? (
                            <p className="text-muted-foreground text-xs break-words">
                              {t('products.dropdownOptions')}: {opts.join(', ')}
                            </p>
                          ) : null}
                          <p className="text-muted-foreground text-xs">
                            {cnt > 0
                              ? t('lists.usedByProducts', { count: cnt })
                              : t('lists.unused')}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openCfForm(cf)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void handleToggleActive(() =>
                                saveOwnerCustomField(effectiveShopId, {
                                  id: cf.id,
                                  label: cf.label,
                                  field_type: cf.field_type,
                                  options: opts,
                                  is_required: cf.is_required,
                                  sort_order: cf.sort_order,
                                  is_active: !cf.is_active,
                                }),
                              )
                            }
                          >
                            {cf.is_active ? (
                              <>
                                <Power className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.deactivate')}</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.reactivate')}</span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'custom_field',
                                id: cf.id,
                                label: cf.label,
                                usageCount: cnt,
                                isActive: cf.is_active,
                                onDeactivate: async () => {
                                  await saveOwnerCustomField(effectiveShopId, {
                                    id: cf.id,
                                    label: cf.label,
                                    field_type: cf.field_type,
                                    options: opts,
                                    is_required: cf.is_required,
                                    sort_order: cf.sort_order,
                                    is_active: false,
                                  });
                                },
                              });
                            }}
                          >
                            <Trash2 className="text-destructive size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Expense Categories Section */}
          {!bundleQuery.isLoading && subTab === 'expense_categories' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">{t('lists.expenseCategoriesHint')}</p>
                <Button type="button" size="sm" onClick={() => openEcForm(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t('lists.addExpenseCategory')}</span>
                </Button>
              </div>
              {expenseCategories.length === 0 ? (
                <p className="text-muted-foreground py-6 text-center text-sm">{t('lists.empty')}</p>
              ) : (
                <div className="divide-border divide-y rounded-xl border">
                  {expenseCategories.map((ec) => {
                    const cnt = Number(usage.expense_categories[ec.id] ?? 0);
                    return (
                      <div
                        key={ec.id}
                        className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold break-words">{ec.name}</span>
                            {!ec.is_active ? (
                              <Badge variant="warning">{t('lists.inactiveBadge')}</Badge>
                            ) : null}
                          </div>
                          <p className="text-muted-foreground text-xs">
                            {cnt > 0
                              ? t('lists.usedByExpenses', { count: cnt })
                              : t('lists.unused')}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openEcForm(ec)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void handleToggleActive(() =>
                                saveOwnerExpenseCategory(effectiveShopId, {
                                  id: ec.id,
                                  name: ec.name,
                                  is_active: !ec.is_active,
                                }),
                              )
                            }
                          >
                            {ec.is_active ? (
                              <>
                                <Power className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.deactivate')}</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.reactivate')}</span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'expense_category',
                                id: ec.id,
                                label: ec.name,
                                usageCount: cnt,
                                isActive: ec.is_active,
                                onDeactivate: async () => {
                                  await saveOwnerExpenseCategory(effectiveShopId, {
                                    id: ec.id,
                                    name: ec.name,
                                    is_active: false,
                                  });
                                },
                              });
                            }}
                          >
                            <Trash2 className="text-destructive size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* WhatsApp Templates Section */}
          {!bundleQuery.isLoading && subTab === 'whatsapp_templates' ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-muted-foreground text-xs">{t('lists.templatesHint')}</p>
                <Button type="button" size="sm" onClick={() => openTplForm(null)}>
                  <Plus className="size-4" aria-hidden="true" />
                  <span>{t('lists.addTemplate')}</span>
                </Button>
              </div>
              <div className="divide-border divide-y rounded-xl border">
                {templates.map((tpl) => {
                  const isBuiltIn = BUILTIN_TEMPLATE_KEYS.has(tpl.template_key);
                  const active = tpl.is_active !== false;
                  return (
                    <div key={tpl.id} className="space-y-2 p-3 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold break-words">{tpl.title}</span>
                            <Badge variant="outline" className="font-mono text-[11px]">
                              {tpl.template_key}
                            </Badge>
                            {isBuiltIn ? (
                              <Badge variant="secondary">{t('lists.builtInBadge')}</Badge>
                            ) : null}
                            {!active ? (
                              <Badge variant="warning">{t('lists.inactiveBadge')}</Badge>
                            ) : null}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => openTplForm(tpl)}
                          >
                            <Pencil className="size-3.5" aria-hidden="true" />
                            <span>{t('common.edit')}</span>
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              void handleToggleActive(() =>
                                saveOwnerWhatsappTemplate({
                                  id: tpl.id,
                                  title: tpl.title,
                                  body_en: tpl.body_en,
                                  body_bn: tpl.body_bn,
                                  is_active: !active,
                                }),
                              )
                            }
                          >
                            {active ? (
                              <>
                                <Power className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.deactivate')}</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                                <span>{t('staff.reactivate')}</span>
                              </>
                            )}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={t('common.delete')}
                            onClick={() => {
                              setDeleteError(null);
                              setDeleteTarget({
                                kind: 'whatsapp_template',
                                id: tpl.id,
                                label: tpl.title,
                                usageCount: isBuiltIn ? 1 : 0,
                                isBuiltInTemplate: isBuiltIn,
                                isActive: active,
                                onDeactivate: async () => {
                                  await saveOwnerWhatsappTemplate({
                                    id: tpl.id,
                                    title: tpl.title,
                                    body_en: tpl.body_en,
                                    body_bn: tpl.body_bn,
                                    is_active: false,
                                  });
                                },
                              });
                            }}
                          >
                            <Trash2 className="text-destructive size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                      <div className="text-muted-foreground grid gap-1.5 text-xs sm:grid-cols-2">
                        <p className="break-words">
                          <strong className="text-foreground">EN:</strong> {tpl.body_en}
                        </p>
                        <p className="break-words">
                          <strong className="text-foreground">বাংলা:</strong> {tpl.body_bn}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Unit Add / Edit Dialog */}
      <Dialog open={unitModalOpen} onOpenChange={setUnitModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingUnit ? t('lists.editUnit') : t('products.addUnit')}</DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveUnit(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('lists.unitName')} *</Label>
                <Input
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder={t('products.unitNamePlaceholder')}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('lists.unitShortName')} *</Label>
                <Input
                  required
                  value={unitShort}
                  onChange={(e) => setUnitShort(e.target.value)}
                  placeholder={t('products.unitShortPlaceholder')}
                />
              </div>
            </div>
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={unitDecimal}
                onChange={(e) => setUnitDecimal(e.target.checked)}
                className="size-4"
              />
              <span>{t('products.allowDecimalQty')}</span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setUnitModalOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Custom Field Add / Edit Dialog */}
      <Dialog open={cfModalOpen} onOpenChange={setCfModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingCf ? t('lists.editCustomField') : t('products.addCustomField')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveCf(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('products.customFieldLabel')} *</Label>
                <Input
                  required
                  value={cfLabel}
                  onChange={(e) => setCfLabel(e.target.value)}
                  placeholder="e.g. Fabric, Part Grade"
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('products.customFieldType')}</Label>
                <select
                  value={cfType}
                  onChange={(e) => setCfType(e.target.value as CustomFieldType)}
                  className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3 text-sm"
                >
                  {CUSTOM_FIELD_TYPES.map((typeKey) => (
                    <option key={typeKey} value={typeKey}>
                      {t(`lists.fieldType_${typeKey}`)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            {cfType === 'dropdown' ? (
              <div className="space-y-1.5">
                <Label>{t('products.dropdownOptions')}</Label>
                <Input
                  value={cfOptions}
                  onChange={(e) => setCfOptions(e.target.value)}
                  placeholder="Cotton, Linen, Denim"
                />
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('lists.sortOrder')}</Label>
                <Input
                  type="number"
                  min={0}
                  step={1}
                  value={cfOrder}
                  onChange={(e) => setCfOrder(e.target.value)}
                />
              </div>
              <div className="flex items-end">
                <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={cfRequired}
                    onChange={(e) => setCfRequired(e.target.checked)}
                    className="size-4"
                  />
                  <span>{t('products.requiredField')}</span>
                </label>
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setCfModalOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Expense Category Add / Edit Dialog */}
      <Dialog open={ecModalOpen} onOpenChange={setEcModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editingEc ? t('lists.editExpenseCategory') : t('lists.addExpenseCategory')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveEc(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label>{t('lists.categoryName')} *</Label>
              <Input
                required
                value={ecName}
                onChange={(e) => setEcName(e.target.value)}
                placeholder={t('money.newCategoryPlaceholder')}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEcModalOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* WhatsApp Template Add / Edit Dialog */}
      <Dialog open={tplModalOpen} onOpenChange={setTplModalOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>
              {editingTpl ? t('lists.editTemplate') : t('lists.addTemplate')}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={(e) => void handleSaveTpl(e)} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>{t('lists.templateTitle')} *</Label>
                <Input
                  required
                  value={tplTitle}
                  onChange={(e) => setTplTitle(e.target.value)}
                  placeholder="e.g. Eid Greeting"
                />
              </div>
              {!editingTpl ? (
                <div className="space-y-1.5">
                  <Label>{t('lists.templateKey')}</Label>
                  <Input
                    value={tplKey}
                    onChange={(e) => setTplKey(e.target.value)}
                    placeholder="eid_greeting"
                    className="font-mono"
                  />
                </div>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label>{t('lists.templateBodyEn')} *</Label>
              <textarea
                required
                rows={3}
                value={tplEn}
                onChange={(e) => setTplEn(e.target.value)}
                className="border-input bg-background w-full rounded-lg border p-3 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <Label>{t('lists.templateBodyBn')} *</Label>
              <textarea
                required
                rows={3}
                value={tplBn}
                onChange={(e) => setTplBn(e.target.value)}
                className="border-input bg-background w-full rounded-lg border p-3 text-sm"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setTplModalOpen(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Safe Delete / In-Use Offer-Deactivate Dialog */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null);
            setDeleteError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('lists.deleteConfirmTitle')}</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? inUseBlocked
                  ? deleteError
                    ? deleteError
                    : deleteTarget.isBuiltInTemplate
                      ? t('errors.templateBuiltInCannotDelete')
                      : deleteTarget.kind === 'expense_category'
                        ? t('errors.itemUsedByExpenses', { count: deleteTarget.usageCount })
                        : t('errors.itemUsedByProducts', { count: deleteTarget.usageCount })
                  : t('lists.deleteConfirmUnused', { name: deleteTarget.label })
                : null}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteError(null);
              }}
            >
              {t('common.cancel')}
            </Button>
            {inUseBlocked ? (
              deleteTarget?.isActive ? (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleDeactivateFromModal()}
                >
                  {busy ? t('common.saving') : t('lists.deactivateInstead')}
                </Button>
              ) : null
            ) : (
              <Button
                type="button"
                variant="destructive"
                disabled={busy}
                onClick={() => void handleConfirmDelete()}
              >
                {busy ? t('common.saving') : t('common.delete')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
