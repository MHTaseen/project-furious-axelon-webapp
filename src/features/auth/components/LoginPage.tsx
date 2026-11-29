import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Languages, Moon, ShieldCheck, Store, Sun } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/features/auth/AuthProvider';
import { TurnstileWidget } from '@/features/auth/components/TurnstileWidget';
import { loginSchema, resolveLoginEmail, type LoginFormValues } from '@/features/auth/schemas';
import { getPublicEnv } from '@/lib/env';
import { getSupabaseClient } from '@/lib/supabase';

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();
  const { markLoginTimestamp, deactivatedReason, clearDeactivatedReason } = useAuth();
  const { isTurnstileConfigured } = getPublicEnv();
  const supabase = getSupabaseClient();

  const [showPassword, setShowPassword] = React.useState(false);
  const [captchaToken, setCaptchaToken] = React.useState('');
  const [captchaResetKey, setCaptchaResetKey] = React.useState(0);
  const [formError, setFormError] = React.useState<string | null>(null);

  const currentLang = i18n.language === 'bn' ? 'bn' : 'en';

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: '', password: '' },
  });

  const handleToggleLanguage = () => {
    void i18n.changeLanguage(currentLang === 'en' ? 'bn' : 'en');
  };

  const onSubmit = async (values: LoginFormValues) => {
    setFormError(null);
    clearDeactivatedReason();

    if (!supabase) {
      setFormError(t('auth.notConfigured'));
      return;
    }
    if (isTurnstileConfigured && !captchaToken) {
      setFormError(t('auth.captchaRequired'));
      return;
    }

    const email = resolveLoginEmail(values.identifier);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password: values.password,
      options: captchaToken ? { captchaToken } : undefined,
    });

    if (error) {
      setCaptchaToken('');
      setCaptchaResetKey((k) => k + 1);
      setFormError(t('auth.invalidCredentials'));
      return;
    }

    markLoginTimestamp();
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
            <CardTitle>{t('auth.signInTitle')}</CardTitle>
            <CardDescription>{t('auth.signInSubtitle')}</CardDescription>
          </CardHeader>
          <CardContent>
            {deactivatedReason ? (
              <div
                role="alert"
                className="bg-destructive/10 text-destructive border-destructive/30 mb-4 rounded-lg border p-3.5 text-sm"
              >
                {t('auth.accountDeactivated')}
              </div>
            ) : null}

            {formError ? (
              <div
                role="alert"
                className="bg-destructive/10 text-destructive border-destructive/30 mb-4 rounded-lg border p-3.5 text-sm"
              >
                {formError}
              </div>
            ) : null}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
              <div className="space-y-2">
                <Label htmlFor="login-identifier">{t('auth.usernameOrEmail')}</Label>
                <Input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder={t('auth.usernamePlaceholder')}
                  aria-invalid={Boolean(errors.identifier)}
                  {...register('identifier')}
                />
                {errors.identifier ? (
                  <p className="text-destructive text-sm">{errors.identifier.message}</p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="login-password">{t('auth.password')}</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    className="pr-12"
                    aria-invalid={Boolean(errors.password)}
                    {...register('password')}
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
                {errors.password ? (
                  <p className="text-destructive text-sm">{errors.password.message}</p>
                ) : null}
              </div>

              {isTurnstileConfigured ? (
                <div className="pt-1">
                  <TurnstileWidget
                    theme={theme}
                    resetTrigger={captchaResetKey}
                    onVerify={(token) => {
                      setCaptchaToken(token);
                      setFormError(null);
                    }}
                    onExpire={() => setCaptchaToken('')}
                  />
                </div>
              ) : null}

              <Button type="submit" className="w-full" size="lg" disabled={isSubmitting}>
                {isSubmitting ? t('auth.signingIn') : t('auth.signInButton')}
              </Button>
            </form>

            <div className="text-muted-foreground mt-6 flex items-center justify-center gap-2 text-xs">
              <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
              <span>{t('auth.privateStoreNotice')}</span>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
