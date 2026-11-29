import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { RefreshCw } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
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
import {
  createStaffSchema,
  generateStrongPassword,
  updateStaffSchema,
  type CreateStaffFormInput,
  type CreateStaffFormValues,
  type UpdateStaffFormInput,
  type UpdateStaffFormValues,
} from '@/features/auth/schemas';
import type { StaffMemberWithShops } from '@/features/settings/api';
import type { ShopRow } from '@/lib/database.types';

interface StaffFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shops: ShopRow[];
  editingStaff: StaffMemberWithShops | null;
  onSubmitCreate: (values: CreateStaffFormValues) => Promise<void>;
  onSubmitEdit: (userId: string, values: UpdateStaffFormValues) => Promise<void>;
}

export function StaffFormDialog({
  open,
  onOpenChange,
  shops,
  editingStaff,
  onSubmitCreate,
  onSubmitEdit,
}: StaffFormDialogProps) {
  const { t } = useTranslation();
  const isEditing = editingStaff !== null;

  const createForm = useForm<CreateStaffFormInput, unknown, CreateStaffFormValues>({
    resolver: zodResolver(createStaffSchema),
    defaultValues: {
      username: '',
      full_name: '',
      phone: '',
      role: 'cashier',
      password: '',
      shop_ids: shops[0] ? [shops[0].id] : [],
    },
  });

  const editForm = useForm<UpdateStaffFormInput, unknown, UpdateStaffFormValues>({
    resolver: zodResolver(updateStaffSchema),
    defaultValues: {
      full_name: '',
      phone: '',
      role: 'cashier',
      shop_ids: [],
    },
  });

  React.useEffect(() => {
    if (!open) return;
    if (editingStaff) {
      editForm.reset({
        full_name: editingStaff.full_name,
        phone: editingStaff.phone ?? '',
        role: editingStaff.role === 'manager' ? 'manager' : 'cashier',
        shop_ids: editingStaff.shop_ids,
      });
    } else {
      createForm.reset({
        username: '',
        full_name: '',
        phone: '',
        role: 'cashier',
        password: generateStrongPassword(),
        shop_ids: shops[0] ? [shops[0].id] : [],
      });
    }
  }, [open, editingStaff, shops, createForm, editForm]);

  const toggleShopId = (currentIds: string[], shopId: string): string[] => {
    return currentIds.includes(shopId)
      ? currentIds.filter((id) => id !== shopId)
      : [...currentIds, shopId];
  };

  const handleCreate = async (values: CreateStaffFormValues) => {
    await onSubmitCreate(values);
    onOpenChange(false);
  };

  const handleEdit = async (values: UpdateStaffFormValues) => {
    if (!editingStaff) return;
    await onSubmitEdit(editingStaff.id, values);
    onOpenChange(false);
  };

  const createShopIds = useWatch({ control: createForm.control, name: 'shop_ids' });
  const editShopIds = useWatch({ control: editForm.control, name: 'shop_ids' });
  const selectedShopIds = isEditing ? (editShopIds ?? []) : (createShopIds ?? []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{isEditing ? t('staff.editTitle') : t('staff.createTitle')}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? t('staff.editDescription', { username: editingStaff.username })
              : t('staff.createDescription')}
          </DialogDescription>
        </DialogHeader>

        {isEditing ? (
          <form onSubmit={editForm.handleSubmit(handleEdit)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="edit-staff-name">{t('staff.fullName')}</Label>
              <Input id="edit-staff-name" {...editForm.register('full_name')} />
              {editForm.formState.errors.full_name ? (
                <p className="text-destructive text-sm">
                  {editForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-staff-phone">{t('staff.phoneOptional')}</Label>
              <Input
                id="edit-staff-phone"
                placeholder="017XXXXXXXX"
                {...editForm.register('phone')}
              />
              {editForm.formState.errors.phone ? (
                <p className="text-destructive text-sm">
                  {editForm.formState.errors.phone.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-staff-role">{t('staff.role')}</Label>
              <select
                id="edit-staff-role"
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3.5 text-base"
                {...editForm.register('role')}
              >
                <option value="cashier">{t('roles.cashier')}</option>
                <option value="manager">{t('roles.manager')}</option>
              </select>
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('staff.assignedShops')}</legend>
              <div className="space-y-2">
                {shops.map((shop) => {
                  const checked = selectedShopIds.includes(shop.id);
                  return (
                    <label
                      key={shop.id}
                      className="border-border flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2"
                    >
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={checked}
                        onChange={() =>
                          editForm.setValue('shop_ids', toggleShopId(selectedShopIds, shop.id), {
                            shouldValidate: true,
                          })
                        }
                      />
                      <span
                        className="size-3 rounded-full"
                        style={{ backgroundColor: shop.accent_color }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium">{shop.name}</span>
                    </label>
                  );
                })}
              </div>
              {editForm.formState.errors.shop_ids ? (
                <p className="text-destructive text-sm">
                  {editForm.formState.errors.shop_ids.message}
                </p>
              ) : null}
            </fieldset>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={editForm.formState.isSubmitting}>
                {editForm.formState.isSubmitting ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <form onSubmit={createForm.handleSubmit(handleCreate)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="create-staff-username">{t('staff.username')}</Label>
              <Input
                id="create-staff-username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="rahim_cashier"
                {...createForm.register('username')}
              />
              {createForm.formState.errors.username ? (
                <p className="text-destructive text-sm">
                  {createForm.formState.errors.username.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-staff-name">{t('staff.fullName')}</Label>
              <Input id="create-staff-name" {...createForm.register('full_name')} />
              {createForm.formState.errors.full_name ? (
                <p className="text-destructive text-sm">
                  {createForm.formState.errors.full_name.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-staff-phone">{t('staff.phoneOptional')}</Label>
              <Input
                id="create-staff-phone"
                placeholder="017XXXXXXXX"
                {...createForm.register('phone')}
              />
              {createForm.formState.errors.phone ? (
                <p className="text-destructive text-sm">
                  {createForm.formState.errors.phone.message}
                </p>
              ) : null}
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-staff-role">{t('staff.role')}</Label>
              <select
                id="create-staff-role"
                className="border-input bg-background flex min-h-11 w-full rounded-lg border px-3.5 text-base"
                {...createForm.register('role')}
              >
                <option value="cashier">{t('roles.cashier')}</option>
                <option value="manager">{t('roles.manager')}</option>
              </select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="create-staff-password">{t('auth.password')}</Label>
              <div className="flex gap-2">
                <Input
                  id="create-staff-password"
                  type="text"
                  autoComplete="new-password"
                  className="font-mono text-sm"
                  {...createForm.register('password')}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() =>
                    createForm.setValue('password', generateStrongPassword(), {
                      shouldValidate: true,
                    })
                  }
                  aria-label={t('staff.generatePassword')}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">{t('staff.passwordHint')}</p>
              {createForm.formState.errors.password ? (
                <p className="text-destructive text-sm">
                  {createForm.formState.errors.password.message}
                </p>
              ) : null}
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t('staff.assignedShops')}</legend>
              <div className="space-y-2">
                {shops.map((shop) => {
                  const checked = selectedShopIds.includes(shop.id);
                  return (
                    <label
                      key={shop.id}
                      className="border-border flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3.5 py-2"
                    >
                      <input
                        type="checkbox"
                        className="size-4"
                        checked={checked}
                        onChange={() =>
                          createForm.setValue('shop_ids', toggleShopId(selectedShopIds, shop.id), {
                            shouldValidate: true,
                          })
                        }
                      />
                      <span
                        className="size-3 rounded-full"
                        style={{ backgroundColor: shop.accent_color }}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium">{shop.name}</span>
                    </label>
                  );
                })}
              </div>
              {createForm.formState.errors.shop_ids ? (
                <p className="text-destructive text-sm">
                  {createForm.formState.errors.shop_ids.message}
                </p>
              ) : null}
            </fieldset>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={createForm.formState.isSubmitting}>
                {createForm.formState.isSubmitting ? t('common.saving') : t('staff.createButton')}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
