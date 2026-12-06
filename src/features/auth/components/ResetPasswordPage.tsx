import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Languages,
  LogOut,
  Moon,
  Sparkles,
  Store,
  Sun,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import {
  generateStrongPassword,
  resetPasswordSchema,
  type ResetPasswordFormValues,
} from '@/features/auth/schemas';
import { getSupabaseClient } from '@/lib/supabase';

interface ResetPasswordPageProps {
  invalidLink?: boolean;
}

/**
 * Allows an authenticated recovery session (after 2FA verification for the owner)
 * to set a new strong password, or shows a clear expired-link fallback.
 */
export function ResetPasswordPage({ invalidLink = false }: ResetPasswordPageProps) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const { user, clearPasswordRecovery, markLoginTimestamp, refreshAuth, signOut } = useAuth();
  const supabase = getSupabaseClient();

  const [showPassword, setShowPassword] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  const currentLang = i18n.language === 'bn' ? 'bn' : 'en';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { new_password: '', confirm_password: '' },
  });

  const handleToggleLanguage = () => {
    void i18n.changeLanguage(currentLang === 'en' ? 'bn' : 'en');
  };

  const handleGenerate = () => {
    const pwd = generateStrongPassword(14);
    setValue('new_password', pwd, { shouldValidate: true });
    setValue('confirm_password', pwd, { shouldValidate: true });
    setShowPassword(true);
  };

  const handleBackToLogin = () => {
    clearPasswordRecovery();
    navigate('/', { replace: true });
  };

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setFormError(null);
    if (!supabase) {
      setFormError(t('auth.notConfigured'));
      return;
    }

    const { error } = await supabase.auth.updateUser({
      password: values.new_password,
    });

    if (error) {
      setFormError(error.message || t('auth.resetPasswordFailed'));
      return;
    }

    clearPasswordRecovery();
    markLoginTimestamp();
    await refreshAuth();
    showToast({ title: t('auth.passwordUpdatedSuccess'), variant: 'success' });
    navigate('/', { replace: true });
  };

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-md items-center justify-end gap-2 px-4 pt-4">
        <Button
          type="button"
          variant="outline"
          size="sm"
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
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <div
            className="mb-3 flex size-14 items-center justify-center rounded-2xl text-white shadow-sm"
            style={{ backgroundColor: 'var(--shop-accent)' }}
            aria-hidden="true"
          >
            <Store className="size-7" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">{t('app.name')}</h1>
          <p className="text-muted-foreground mt-1 text-sm">{t('app.tagline')}</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5" aria-hidden="true" />
              <span>{t('auth.resetPasswordTitle')}</span>
            </CardTitle>
            <CardDescription>
              {invalidLink
                ? t('auth.resetLinkInvalidDesc')
                : t('auth.resetPasswordSubtitle', { email: user?.email ?? '' })}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {invalidLink ? (
              <Button type="button" className="w-full" size="lg" onClick={handleBackToLogin}>
                <ArrowLeft className="size-4" aria-hidden="true" />
                <span>{t('auth.backToSignIn')}</span>
              </Button>
            ) : (
              <>
                {formError ? (
                  <div
                    role="alert"
                    className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3.5 text-sm"
                  >
                    {formError}
                  </div>
                ) : null}

                <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="reset-new-password">{t('staff.newPassword')}</Label>
                      <button
                        type="button"
                        onClick={handleGenerate}
                        className="text-primary inline-flex cursor-pointer items-center gap-1 text-xs font-medium hover:underline"
                      >
                        <Sparkles className="size-3.5" aria-hidden="true" />
                        <span>{t('staff.generatePassword')}</span>
                      </button>
                    </div>
                    <div className="relative">
                      <Input
                        id="reset-new-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        className="pr-12"
                        aria-invalid={Boolean(errors.new_password)}
                        {...register('new_password')}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="text-muted-foreground hover:text-foreground absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-r-lg"
                        aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                      >
                        {showPassword ? (
                          <EyeOff className="size-5" aria-hidden="true" />
                        ) : (
                          <Eye className="size-5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    <p className="text-muted-foreground text-xs">{t('staff.passwordHint')}</p>
                    {errors.new_password ? (
                      <p className="text-destructive text-sm">{errors.new_password.message}</p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="reset-confirm-password">{t('auth.confirmNewPassword')}</Label>
                    <Input
                      id="reset-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      aria-invalid={Boolean(errors.confirm_password)}
                      {...register('confirm_password')}
                    />
                    {errors.confirm_password ? (
                      <p className="text-destructive text-sm">{errors.confirm_password.message}</p>
                    ) : null}
                  </div>

                  <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
                    {isSubmitting ? t('common.saving') : t('auth.updatePasswordButton')}
                  </Button>
                </form>

                <Button
                  type="button"
                  variant="ghost"
                  className="text-muted-foreground w-full"
                  onClick={() => void signOut()}
                >
                  <LogOut className="size-4" aria-hidden="true" />
                  <span>{t('auth.signOut')}</span>
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
