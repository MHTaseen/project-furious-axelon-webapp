import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Eye, EyeOff, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  changeOwnerEmailSchema,
  generateStrongPassword,
  resetPasswordSchema,
  type ChangeOwnerEmailFormValues,
  type ResetPasswordFormValues,
} from '@/features/auth/schemas';
import { getSupabaseClient } from '@/lib/supabase';

/**
 * Owner-only (aal2) account management card:
 * - Change owner login email (sends Supabase confirmation link(s))
 * - Change owner password directly while signed in
 */
export function OwnerAccountCard() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { user, emailChangeConfirmed, clearEmailChangeConfirmed, refreshAuth } = useAuth();
  const supabase = getSupabaseClient();

  const [emailSubmittedTo, setEmailSubmittedTo] = React.useState<string | null>(null);
  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [showPassword, setShowPassword] = React.useState(false);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);

  const emailForm = useForm<ChangeOwnerEmailFormValues>({
    resolver: zodResolver(changeOwnerEmailSchema),
    defaultValues: { new_email: '' },
  });

  const passwordForm = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: '', confirm_password: '' },
  });

  const currentEmail = user?.email ?? '';
  const pendingNewEmail = user?.new_email ?? emailSubmittedTo;

  const handleGeneratePassword = () => {
    const pwd = generateStrongPassword(14);
    passwordForm.setValue('new_password', pwd, { shouldValidate: true });
    passwordForm.setValue('confirm_password', pwd, { shouldValidate: true });
    setShowPassword(true);
  };

  const handleChangeEmail = async (values: ChangeOwnerEmailFormValues) => {
    setEmailError(null);
    if (!supabase) {
      setEmailError(t('auth.notConfigured'));
      return;
    }

    if (values.new_email === currentEmail.trim().toLowerCase()) {
      setEmailError(t('security.emailSameAsCurrent'));
      return;
    }

    const { error } = await supabase.auth.updateUser(
      { email: values.new_email },
      { emailRedirectTo: `${window.location.origin}/settings/security` },
    );

    if (error) {
      setEmailError(error.message || t('security.emailChangeFailed'));
      showToast({
        title: t('common.errorTitle'),
        description: error.message || t('security.emailChangeFailed'),
        variant: 'error',
      });
      return;
    }

    setEmailSubmittedTo(values.new_email);
    emailForm.reset({ new_email: '' });
    await refreshAuth();
    showToast({
      title: t('security.emailChangeRequestedTitle'),
      description: t('security.emailChangeRequestedDesc', { email: values.new_email }),
      variant: 'success',
    });
  };

  const handleChangePassword = async (values: ResetPasswordFormValues) => {
    setPasswordError(null);
    if (!supabase) {
      setPasswordError(t('auth.notConfigured'));
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: values.new_password,
    });

    if (error) {
      setPasswordError(error.message || t('auth.resetPasswordFailed'));
      showToast({
        title: t('common.errorTitle'),
        description: error.message || t('auth.resetPasswordFailed'),
        variant: 'error',
      });
      return;
    }

    passwordForm.reset({ new_password: '', confirm_password: '' });
    setShowPassword(false);
    showToast({ title: t('auth.passwordUpdatedSuccess'), variant: 'success' });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Mail className="size-5" aria-hidden="true" />
          <span>{t('security.ownerAccountTitle')}</span>
        </CardTitle>
        <CardDescription>{t('security.ownerAccountDescription')}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {emailChangeConfirmed ? (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('security.emailUpdatedNotice')}</span>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={clearEmailChangeConfirmed}>
              {t('common.close')}
            </Button>
          </div>
        ) : null}

        {/* Change Email Section */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="text-muted-foreground">{t('security.currentEmailLabel')}</span>
            <span className="font-mono font-semibold break-all">{currentEmail || '—'}</span>
          </div>

          {pendingNewEmail ? (
            <div
              role="status"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
            >
              {t('security.emailPendingNotice', { email: pendingNewEmail })}
            </div>
          ) : null}

          {emailError ? (
            <div
              role="alert"
              className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
            >
              {emailError}
            </div>
          ) : null}

          <form
            onSubmit={emailForm.handleSubmit(handleChangeEmail)}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
            noValidate
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="owner-new-email">{t('security.newEmailLabel')}</Label>
              <Input
                id="owner-new-email"
                type="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="new-owner@example.com"
                aria-invalid={Boolean(emailForm.formState.errors.new_email)}
                {...emailForm.register('new_email')}
              />
              {emailForm.formState.errors.new_email ? (
                <p className="text-destructive text-sm">
                  {emailForm.formState.errors.new_email.message}
                </p>
              ) : null}
            </div>
            <Button type="submit" disabled={emailForm.formState.isSubmitting}>
              <Mail className="size-4" aria-hidden="true" />
              <span>
                {emailForm.formState.isSubmitting
                  ? t('common.saving')
                  : t('security.changeEmailButton')}
              </span>
            </Button>
          </form>
        </div>

        {/* Change Password Section */}
        <div className="border-border space-y-3 border-t pt-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold">
                <ShieldCheck className="size-4" aria-hidden="true" />
                <span>{t('security.changePasswordTitle')}</span>
              </h3>
              <p className="text-muted-foreground text-xs">{t('staff.passwordHint')}</p>
            </div>
            <button
              type="button"
              onClick={handleGeneratePassword}
              className="text-primary inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
            >
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>{t('staff.generatePassword')}</span>
            </button>
          </div>

          {passwordError ? (
            <div
              role="alert"
              className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
            >
              {passwordError}
            </div>
          ) : null}

          <form
            onSubmit={passwordForm.handleSubmit(handleChangePassword)}
            className="space-y-3"
            noValidate
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="owner-new-password">{t('staff.newPassword')}</Label>
                <div className="relative">
                  <Input
                    id="owner-new-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    className="pr-12"
                    aria-invalid={Boolean(passwordForm.formState.errors.new_password)}
                    {...passwordForm.register('new_password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="text-muted-foreground hover:text-foreground absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-r-lg"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
                {passwordForm.formState.errors.new_password ? (
                  <p className="text-destructive text-sm">
                    {passwordForm.formState.errors.new_password.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="owner-confirm-password">{t('auth.confirmNewPassword')}</Label>
                <Input
                  id="owner-confirm-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  aria-invalid={Boolean(passwordForm.formState.errors.confirm_password)}
                  {...passwordForm.register('confirm_password')}
                />
                {passwordForm.formState.errors.confirm_password ? (
                  <p className="text-destructive text-sm">
                    {passwordForm.formState.errors.confirm_password.message}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={passwordForm.formState.isSubmitting}>
                {passwordForm.formState.isSubmitting
                  ? t('common.saving')
                  : t('auth.updatePasswordButton')}
              </Button>
            </div>
          </form>
        </div>
      </CardContent>
    </Card>
  );
}
