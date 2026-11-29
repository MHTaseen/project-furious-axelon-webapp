import * as React from 'react';
import { Languages, Moon, Store, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/app/providers/ThemeProvider';
import { Button } from '@/components/ui/button';

export function StageZeroLayout({ children }: { children: React.ReactNode }) {
  const { t, i18n } = useTranslation();
  const { theme, toggleTheme } = useTheme();

  const currentLang = i18n.language === 'bn' ? 'bn' : 'en';

  const handleToggleLanguage = () => {
    const nextLang = currentLang === 'en' ? 'bn' : 'en';
    void i18n.changeLanguage(nextLang);
  };

  return (
    <div className="bg-background text-foreground flex min-h-dvh flex-col">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground sr-only fixed top-4 left-4 z-50 rounded-lg px-4 py-2 focus:not-sr-only"
      >
        {t('app.skipToContent')}
      </a>

      <header className="bg-card/90 border-border sticky top-0 z-30 border-b backdrop-blur-sm">
        <div
          className="h-1 w-full"
          style={{ backgroundColor: 'var(--shop-accent)' }}
          aria-hidden="true"
        />
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div
              className="flex size-10 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: 'var(--shop-accent)' }}
              aria-hidden="true"
            >
              <Store className="size-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base leading-tight font-semibold">{t('app.name')}</p>
              <p className="text-muted-foreground truncate text-xs">{t('app.tagline')}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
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
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 sm:py-10"
      >
        {children}
      </main>
    </div>
  );
}
