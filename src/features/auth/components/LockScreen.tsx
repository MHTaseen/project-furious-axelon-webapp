import * as React from 'react';
import { Lock, LogOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAuth } from '@/features/auth/AuthProvider';
import { TurnstileWidget } from '@/features/auth/components/TurnstileWidget';
import { getPublicEnv } from '@/lib/env';

/**
 * Displayed automatically after 10 minutes of inactivity (or manual lock).
 * Allows unlocking with 4-6 digit App PIN (if set) or account password.
 */
export function LockScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { profile, hasPin, pinLockedOut, unlockWithPin, unlockWithPassword, signOut } = useAuth();
  const { isTurnstileConfigured } = getPublicEnv();

  const [preferPassword, setPreferPassword] = React.useState(false);
  const mode: 'pin' | 'password' = hasPin && !preferPassword ? 'pin' : 'password';
  const [pin, setPin] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [captchaToken, setCaptchaToken] = React.useState('');
  const [captchaResetKey, setCaptchaResetKey] = React.useState(0);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    if (mode === 'pin') {
      const ok = await unlockWithPin(pin.trim());
      setSubmitting(false);
      if (!ok) {
        setError(t('lock.invalidPin'));
        setPin('');
      }
      return;
    }

    if (isTurnstileConfigured && !captchaToken) {
      setSubmitting(false);
      setError(t('auth.captchaRequired'));
      return;
    }

    const ok = await unlockWithPassword(password, captchaToken || undefined);
    setSubmitting(false);
    if (!ok) {
      setError(t('lock.invalidPassword'));
      setPassword('');
      setCaptchaToken('');
      setCaptchaResetKey((k) => k + 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lock-screen-title"
      className="bg-background/95 fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
    >
      <Card className="w-full max-w-md shadow-xl">
        <CardHeader className="text-center">
          <div className="bg-primary/10 text-primary mx-auto mb-2 flex size-14 items-center justify-center rounded-full">
            <Lock className="size-7" aria-hidden="true" />
          </div>
          <CardTitle id="lock-screen-title">{t('lock.title')}</CardTitle>
          <CardDescription>
            {t('lock.subtitle', { name: profile?.full_name ?? '' })}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {pinLockedOut ? (
            <div
              role="alert"
              className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              {t('lock.pinLockedOut')}
            </div>
          ) : null}

          {error ? (
            <div
              role="alert"
              className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3 text-sm"
            >
              {error}
            </div>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {mode === 'pin' ? (
              <div className="space-y-2">
                <Label htmlFor="unlock-pin">{t('lock.pinLabel')}</Label>
                <Input
                  id="unlock-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/[^0-9]/g, ''))}
                  placeholder="••••"
                  className="text-center font-mono text-2xl tracking-[0.5em]"
                  autoFocus
                />
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <Label htmlFor="unlock-password">{t('auth.password')}</Label>
                  <Input
                    id="unlock-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoFocus
                  />
                </div>
                {isTurnstileConfigured ? (
                  <TurnstileWidget
                    theme={theme}
                    resetTrigger={captchaResetKey}
                    onVerify={(token) => {
                      setCaptchaToken(token);
                      setError(null);
                    }}
                    onExpire={() => setCaptchaToken('')}
                  />
                ) : null}
              </>
            )}

            <Button type="submit" className="w-full" size="lg" disabled={submitting}>
              {submitting ? t('lock.unlocking') : t('lock.unlockButton')}
            </Button>
          </form>

          {hasPin ? (
            <Button
              type="button"
              variant="ghost"
              className="w-full"
              onClick={() => {
                setError(null);
                setPreferPassword((prev) => !prev);
              }}
            >
              {mode === 'pin' ? t('lock.usePasswordInstead') : t('lock.usePinInstead')}
            </Button>
          ) : null}

          <Button type="button" variant="outline" className="w-full" onClick={() => void signOut()}>
            <LogOut className="size-4" aria-hidden="true" />
            <span>{t('auth.signOut')}</span>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
