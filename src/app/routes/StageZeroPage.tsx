import { CheckCircle2, Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getPublicEnv } from '@/lib/env';
import { formatBDPhoneDisplay, formatBDT, formatDhakaDate, normalizeBDPhone } from '@/lib/format';

export function StageZeroPage() {
  const { t, i18n } = useTranslation();
  const env = getPublicEnv();
  const locale = i18n.language === 'bn' ? 'bn' : 'en';

  const readinessItems = [
    { label: t('stage0.checks.frontend'), ready: true },
    { label: t('stage0.checks.i18n'), ready: true },
    { label: t('stage0.checks.theme'), ready: true },
    { label: t('stage0.checks.formatting'), ready: true },
    { label: t('stage0.checks.supabase'), ready: env.isSupabaseConfigured },
  ];

  const samplePhone = normalizeBDPhone('01712345678') ?? '+8801712345678';
  const sampleDate = formatDhakaDate(new Date('2026-11-29T10:30:00Z'), locale);

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="space-y-3">
        <Badge variant="success">{t('stage0.badge')}</Badge>
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{t('stage0.title')}</h1>
        <p className="text-muted-foreground max-w-2xl text-base leading-relaxed">
          {t('stage0.subtitle')}
        </p>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t('stage0.checksTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3.5">
              {readinessItems.map((item) => (
                <li
                  key={item.label}
                  className="flex items-start justify-between gap-3 text-sm sm:text-base"
                >
                  <span className="flex items-start gap-2.5">
                    {item.ready ? (
                      <CheckCircle2
                        className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock
                        className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400"
                        aria-hidden="true"
                      />
                    )}
                    <span>{item.label}</span>
                  </span>
                  <Badge variant={item.ready ? 'success' : 'warning'} className="shrink-0">
                    {item.ready ? t('common.ready') : t('common.notConfigured')}
                  </Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t('stage0.previewTitle')}</CardTitle>
            <CardDescription>{t('stage0.previewDescription')}</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="space-y-4">
              <div className="bg-muted/60 rounded-lg p-3.5">
                <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {t('stage0.labels.currency')}
                </dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{formatBDT(125000)}</dd>
              </div>

              <div className="bg-muted/60 rounded-lg p-3.5">
                <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {t('stage0.labels.date')}
                </dt>
                <dd className="mt-1 text-base font-medium">{sampleDate}</dd>
              </div>

              <div className="bg-muted/60 rounded-lg p-3.5">
                <dt className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
                  {t('stage0.labels.phone')}
                </dt>
                <dd className="mt-1 font-mono text-base font-medium">
                  {formatBDPhoneDisplay(samplePhone)}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t('stage0.nextStepTitle')}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-base leading-relaxed">
            {t('stage0.nextStepBody')}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
