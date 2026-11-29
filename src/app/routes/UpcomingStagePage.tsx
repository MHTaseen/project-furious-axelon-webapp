import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface UpcomingStagePageProps {
  titleKey: string;
  stageLabel: string;
}

export function UpcomingStagePage({ titleKey, stageLabel }: UpcomingStagePageProps) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-lg py-6">
      <Card>
        <CardHeader>
          <Badge variant="secondary" className="w-fit">
            {stageLabel}
          </Badge>
          <CardTitle className="mt-2">{t(titleKey)}</CardTitle>
          <CardDescription>{t('upcoming.description', { stage: stageLabel })}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button asChild variant="outline">
            <Link to="/">{t('errors.goHome')}</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
