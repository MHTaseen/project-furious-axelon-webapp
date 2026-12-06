import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Copy, LogOut, ShieldAlert } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/AuthProvider';
import { mfaCodeSchema, type MfaCodeFormValues } from '@/features/auth/schemas';
import { getSupabaseClient } from '@/lib/supabase';

interface EnrolledFactorState {
  factorId: string;
  qrCodeDataUri: string;
  secret: string;
}

/**
 * Forces the owner to enroll TOTP 2FA on first login and verify 2FA (aal2)
 * on every new session before accessing the store.
 */
export function MfaGatePage({ recoveryMode = false }: { recoveryMode?: boolean }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { needsMfaSetup, refreshAuth, signOut } = useAuth();
  const supabase = getSupabaseClient();

  const [enrolling, setEnrolling] = React.useState(false);
  const [enrolledFactor, setEnrolledFactor] = React.useState<EnrolledFactorState | null>(null);
  const [verifiedFactorId, setVerifiedFactorId] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<MfaCodeFormValues>({
    resolver: zodResolver(mfaCodeSchema),
    defaultValues: { code: '' },
  });

  // Load existing verified factor OR begin enrollment for first-time owner setup
  React.useEffect(() => {
    if (!supabase) return;
    let active = true;

    const initMfa = async () => {
      setErrorMessage(null);
      if (needsMfaSetup) {
        setEnrolling(true);
        // Clean up any abandoned unverified factors first
        const existing = await supabase.auth.mfa.listFactors();
        const unverified =
          existing.data?.all.filter((f) => f.factor_type === 'totp' && f.status !== 'verified') ??
          [];
        for (const factor of unverified) {
          await supabase.auth.mfa.unenroll({ factorId: factor.id });
        }

        const { data, error } = await supabase.auth.mfa.enroll({
          factorType: 'totp',
          friendlyName: 'Furious Axelon Owner Authenticator',
        });

        if (!active) return;
        setEnrolling(false);

        if (error || !data) {
          setErrorMessage(t('mfa.enrollError'));
          return;
        }

        // Supabase returns a safe SVG data URI; render via <img>, never dangerouslySetInnerHTML
        setEnrolledFactor({
          factorId: data.id,
          qrCodeDataUri: data.totp.qr_code,
          secret: data.totp.secret,
        });
      } else {
        const { data } = await supabase.auth.mfa.listFactors();
        if (!active) return;
        const verified = data?.totp.find((f) => f.status === 'verified');
        setVerifiedFactorId(verified?.id ?? null);
      }
    };

    void initMfa();
    return () => {
      active = false;
    };
  }, [supabase, needsMfaSetup, t]);

  const handleCopySecret = async () => {
    if (!enrolledFactor?.secret) return;
    try {
      await navigator.clipboard.writeText(enrolledFactor.secret);
      showToast({ title: t('mfa.secretCopied'), variant: 'success' });
    } catch {
      showToast({ title: t('mfa.copyFailed'), variant: 'error' });
    }
  };

  const onSubmit = async (values: MfaCodeFormValues) => {
    if (!supabase) return;
    setErrorMessage(null);

    const factorId = needsMfaSetup ? enrolledFactor?.factorId : verifiedFactorId;
    if (!factorId) {
      setErrorMessage(t('mfa.noFactor'));
      return;
    }

    const { error } = await supabase.auth.mfa.challengeAndVerify({
      factorId,
      code: values.code,
    });

    if (error) {
      setErrorMessage(t('mfa.invalidCode'));
      reset();
      return;
    }

    showToast({
      title: needsMfaSetup ? t('mfa.setupSuccess') : t('mfa.verifySuccess'),
      variant: 'success',
    });
    await refreshAuth();
  };

  return (
    <div className="bg-background text-foreground flex min-h-dvh items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md">
        <CardHeader>
          <div className="text-primary mb-2 flex items-center gap-2">
            <ShieldAlert className="size-6" aria-hidden="true" />
            <span className="text-sm font-semibold tracking-wide uppercase">{t('mfa.badge')}</span>
          </div>
          <CardTitle>{needsMfaSetup ? t('mfa.setupTitle') : t('mfa.verifyTitle')}</CardTitle>
          <CardDescription>
            {needsMfaSetup
              ? t('mfa.setupDescription')
              : recoveryMode
                ? t('mfa.verifyRecoveryDescription')
                : t('mfa.verifyDescription')}
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {errorMessage ? (
            <div
              role="alert"
              className="bg-destructive/10 text-destructive border-destructive/30 rounded-lg border p-3.5 text-sm"
            >
              {errorMessage}
            </div>
          ) : null}

          {needsMfaSetup ? (
            enrolling ? (
              <div className="flex flex-col items-center gap-3 py-4">
                <Skeleton className="size-48 rounded-xl" />
                <Skeleton className="h-4 w-48" />
              </div>
            ) : enrolledFactor ? (
              <div className="space-y-4">
                <div className="flex justify-center rounded-xl border bg-white p-4">
                  <img
                    src={enrolledFactor.qrCodeDataUri}
                    alt={t('mfa.qrAlt')}
                    className="size-48"
                  />
                </div>
                <div className="bg-muted/60 space-y-2 rounded-lg p-3.5">
                  <p className="text-muted-foreground text-xs font-medium">
                    {t('mfa.manualKeyLabel')}
                  </p>
                  <div className="flex items-center justify-between gap-2">
                    <code className="font-mono text-sm font-semibold break-all">
                      {enrolledFactor.secret}
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      onClick={() => void handleCopySecret()}
                      aria-label={t('mfa.copySecret')}
                    >
                      <Copy className="size-4" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              </div>
            ) : null
          ) : null}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="mfa-code">{t('mfa.codeLabel')}</Label>
              <Input
                id="mfa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                className="text-center font-mono text-xl tracking-[0.4em]"
                {...register('code')}
              />
              {errors.code ? (
                <p className="text-destructive text-sm">{errors.code.message}</p>
              ) : null}
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={isSubmitting || enrolling}>
              {isSubmitting ? t('mfa.verifying') : t('mfa.verifyButton')}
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
        </CardContent>
      </Card>
    </div>
  );
}
