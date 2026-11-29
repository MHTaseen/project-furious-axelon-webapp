import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  KeyRound,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import {
  generateStrongPassword,
  resetStaffPasswordSchema,
  type CreateStaffFormValues,
  type ResetStaffPasswordValues,
  type UpdateStaffFormValues,
} from '@/features/auth/schemas';
import {
  createStaffAccount,
  deleteStaffAccount,
  fetchStaffList,
  resetStaffPassword,
  setStaffActiveStatus,
  updateStaffAccount,
  type StaffMemberWithShops,
} from '@/features/settings/api';
import { StaffFormDialog } from '@/features/settings/components/StaffFormDialog';
import { useShop } from '@/features/shops/ShopProvider';
import { mapDatabaseError } from '@/lib/errors';
import { formatBDPhoneDisplay } from '@/lib/format';

export function StaffManagementPage() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { shops } = useShop();
  const queryClient = useQueryClient();

  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'all' | 'manager' | 'cashier'>('all');
  const [formOpen, setFormOpen] = React.useState(false);
  const [editingStaff, setEditingStaff] = React.useState<StaffMemberWithShops | null>(null);
  const [toggleTarget, setToggleTarget] = React.useState<StaffMemberWithShops | null>(null);
  const [resetTarget, setResetTarget] = React.useState<StaffMemberWithShops | null>(null);
  const [deleteTarget, setDeleteTarget] = React.useState<StaffMemberWithShops | null>(null);
  const [deleteConfirmInput, setDeleteConfirmInput] = React.useState('');
  const [deletingStaff, setDeletingStaff] = React.useState(false);
  const [statusUpdating, setStatusUpdating] = React.useState(false);

  const staffQuery = useQuery({
    queryKey: ['staff-list'],
    queryFn: fetchStaffList,
  });

  const resetForm = useForm<ResetStaffPasswordValues>({
    resolver: zodResolver(resetStaffPasswordSchema),
    defaultValues: { new_password: '' },
  });

  React.useEffect(() => {
    if (resetTarget) {
      resetForm.reset({ new_password: generateStrongPassword() });
    }
  }, [resetTarget, resetForm]);

  const shopNameById = React.useMemo(() => {
    const map = new Map<string, { name: string; color: string }>();
    for (const shop of shops) {
      map.set(shop.id, { name: shop.name, color: shop.accent_color });
    }
    return map;
  }, [shops]);

  const filteredStaff = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return (staffQuery.data ?? []).filter((member) => {
      if (roleFilter !== 'all' && member.role !== roleFilter) return false;
      if (!q) return true;
      return (
        member.full_name.toLowerCase().includes(q) ||
        member.username.toLowerCase().includes(q) ||
        (member.phone ?? '').includes(q)
      );
    });
  }, [staffQuery.data, search, roleFilter]);

  const refreshList = async () => {
    await queryClient.invalidateQueries({ queryKey: ['staff-list'] });
    await queryClient.refetchQueries({ queryKey: ['staff-list'] });
  };

  const handleCreate = async (values: CreateStaffFormValues) => {
    try {
      await createStaffAccount(values);
      showToast({ title: t('staff.createSuccess'), variant: 'success' });
      await refreshList();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
      throw err;
    }
  };

  const handleEdit = async (userId: string, values: UpdateStaffFormValues) => {
    try {
      await updateStaffAccount({ user_id: userId, ...values });
      showToast({ title: t('staff.updateSuccess'), variant: 'success' });
      await refreshList();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
      throw err;
    }
  };

  const handleConfirmToggleStatus = async () => {
    if (!toggleTarget) return;
    setStatusUpdating(true);
    try {
      await setStaffActiveStatus({
        user_id: toggleTarget.id,
        is_active: !toggleTarget.is_active,
      });
      showToast({
        title: toggleTarget.is_active ? t('staff.deactivateSuccess') : t('staff.reactivateSuccess'),
        variant: 'success',
      });
      setToggleTarget(null);
      await refreshList();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleConfirmResetPassword = async (values: ResetStaffPasswordValues) => {
    if (!resetTarget) return;
    try {
      await resetStaffPassword({
        user_id: resetTarget.id,
        new_password: values.new_password,
      });
      showToast({ title: t('staff.resetSuccess'), variant: 'success' });
      setResetTarget(null);
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    }
  };

  const handleConfirmDeleteStaff = async () => {
    if (!deleteTarget) return;
    if (deleteConfirmInput.trim().toLowerCase() !== deleteTarget.username.toLowerCase()) {
      showToast({
        title: t('common.errorTitle'),
        description: t('staff.deleteUsernameMismatch'),
        variant: 'error',
      });
      return;
    }
    setDeletingStaff(true);
    try {
      const res = await deleteStaffAccount({
        user_id: deleteTarget.id,
        confirm_username: deleteConfirmInput.trim().toLowerCase(),
      });
      showToast({
        title:
          res.mode === 'anonymized_deleted'
            ? t('staff.deleteSuccessHistoryPreserved', { name: deleteTarget.full_name })
            : t('staff.deleteSuccessClean'),
        variant: 'success',
      });
      setDeleteTarget(null);
      setDeleteConfirmInput('');
      await refreshList();
    } catch (err) {
      showToast({
        title: t('common.errorTitle'),
        description: mapDatabaseError(err, t),
        variant: 'error',
      });
    } finally {
      setDeletingStaff(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t('staff.title')}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t('staff.subtitle')}</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditingStaff(null);
            setFormOpen(true);
          }}
        >
          <UserPlus className="size-4" aria-hidden="true" />
          <span>{t('staff.addStaff')}</span>
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t('staff.searchPlaceholder')}
            className="pl-10"
            aria-label={t('staff.searchPlaceholder')}
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | 'manager' | 'cashier')}
          aria-label={t('staff.filterByRole')}
          className="border-input bg-card min-h-11 rounded-lg border px-3.5 text-base"
        >
          <option value="all">{t('staff.allRoles')}</option>
          <option value="manager">{t('roles.manager')}</option>
          <option value="cashier">{t('roles.cashier')}</option>
        </select>
      </div>

      {staffQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : filteredStaff.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-muted-foreground">{t('staff.empty')}</p>
            <Button
              type="button"
              onClick={() => {
                setEditingStaff(null);
                setFormOpen(true);
              }}
            >
              <UserPlus className="size-4" aria-hidden="true" />
              <span>{t('staff.addStaff')}</span>
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredStaff.map((member) => {
            const isOwnerRow = member.role === 'owner';
            return (
              <Card key={member.id}>
                <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-base font-semibold">{member.full_name}</p>
                      <Badge variant="secondary">{t(`roles.${member.role}`)}</Badge>
                      <Badge variant={member.is_active ? 'success' : 'warning'}>
                        {member.is_active ? t('staff.active') : t('staff.inactive')}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-sm">
                      @{member.username}
                      {member.phone ? ` · ${formatBDPhoneDisplay(member.phone)}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {isOwnerRow ? (
                        <Badge variant="outline">{t('staff.allShopsAccess')}</Badge>
                      ) : (
                        member.shop_ids.map((shopId) => {
                          const info = shopNameById.get(shopId);
                          if (!info) return null;
                          return (
                            <Badge key={shopId} variant="outline">
                              <span
                                className="size-2 rounded-full"
                                style={{ backgroundColor: info.color }}
                                aria-hidden="true"
                              />
                              <span>{info.name}</span>
                            </Badge>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {!isOwnerRow ? (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingStaff(member);
                          setFormOpen(true);
                        }}
                      >
                        <Pencil className="size-4" aria-hidden="true" />
                        <span>{t('common.edit')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setResetTarget(member)}
                      >
                        <KeyRound className="size-4" aria-hidden="true" />
                        <span>{t('staff.resetPassword')}</span>
                      </Button>
                      <Button
                        type="button"
                        variant={member.is_active ? 'outline' : 'secondary'}
                        size="sm"
                        onClick={() => setToggleTarget(member)}
                      >
                        {member.is_active ? (
                          <UserX className="size-4" aria-hidden="true" />
                        ) : (
                          <UserCheck className="size-4" aria-hidden="true" />
                        )}
                        <span>
                          {member.is_active ? t('staff.deactivate') : t('staff.reactivate')}
                        </span>
                      </Button>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          setDeleteTarget(member);
                          setDeleteConfirmInput('');
                        }}
                      >
                        <Trash2 className="size-4" aria-hidden="true" />
                        <span>{t('staff.deletePermanent')}</span>
                      </Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <StaffFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        shops={shops}
        editingStaff={editingStaff}
        onSubmitCreate={handleCreate}
        onSubmitEdit={handleEdit}
      />

      {/* Confirm Deactivate / Reactivate Dialog */}
      <Dialog open={toggleTarget !== null} onOpenChange={(o) => !o && setToggleTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {toggleTarget?.is_active
                ? t('staff.confirmDeactivateTitle')
                : t('staff.confirmReactivateTitle')}
            </DialogTitle>
            <DialogDescription>
              {toggleTarget?.is_active
                ? t('staff.confirmDeactivateBody', { name: toggleTarget.full_name })
                : t('staff.confirmReactivateBody', { name: toggleTarget?.full_name ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setToggleTarget(null)}>
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant={toggleTarget?.is_active ? 'destructive' : 'default'}
              disabled={statusUpdating}
              onClick={() => void handleConfirmToggleStatus()}
            >
              {statusUpdating ? t('common.saving') : t('common.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Staff Password Dialog */}
      <Dialog open={resetTarget !== null} onOpenChange={(o) => !o && setResetTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('staff.resetPasswordTitle')}</DialogTitle>
            <DialogDescription>
              {t('staff.resetPasswordBody', { name: resetTarget?.full_name ?? '' })}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={resetForm.handleSubmit(handleConfirmResetPassword)}
            className="space-y-4"
            noValidate
          >
            <div className="space-y-2">
              <Label htmlFor="reset-staff-pwd">{t('staff.newPassword')}</Label>
              <div className="flex gap-2">
                <Input
                  id="reset-staff-pwd"
                  type="text"
                  className="font-mono text-sm"
                  {...resetForm.register('new_password')}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() =>
                    resetForm.setValue('new_password', generateStrongPassword(), {
                      shouldValidate: true,
                    })
                  }
                  aria-label={t('staff.generatePassword')}
                >
                  <RefreshCw className="size-4" aria-hidden="true" />
                </Button>
              </div>
              <p className="text-muted-foreground text-xs">{t('staff.passwordHint')}</p>
              {resetForm.formState.errors.new_password ? (
                <p className="text-destructive text-sm">
                  {resetForm.formState.errors.new_password.message}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setResetTarget(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={resetForm.formState.isSubmitting}>
                {resetForm.formState.isSubmitting ? t('common.saving') : t('common.save')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Permanent Delete Staff Dialog (requires typing exact username) */}
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(o) => {
          if (!o) {
            setDeleteTarget(null);
            setDeleteConfirmInput('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('staff.deletePermanentTitle')}</DialogTitle>
            <DialogDescription>
              {t('staff.deletePermanentBody', {
                name: deleteTarget?.full_name ?? '',
                username: deleteTarget?.username ?? '',
              })}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label htmlFor="delete-staff-confirm">
              {t('staff.typeUsernameToConfirm', { username: deleteTarget?.username ?? '' })}
            </Label>
            <Input
              id="delete-staff-confirm"
              autoCapitalize="none"
              spellCheck={false}
              value={deleteConfirmInput}
              onChange={(e) => setDeleteConfirmInput(e.target.value)}
              placeholder={deleteTarget?.username ?? ''}
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeleteTarget(null);
                setDeleteConfirmInput('');
              }}
            >
              {t('common.cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={
                deletingStaff ||
                deleteConfirmInput.trim().toLowerCase() !==
                  (deleteTarget?.username ?? '').toLowerCase()
              }
              onClick={() => void handleConfirmDeleteStaff()}
            >
              {deletingStaff ? t('common.saving') : t('staff.deletePermanentConfirmButton')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
