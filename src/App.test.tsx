import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n, { LANGUAGE_STORAGE_KEY } from '@/lib/i18n';
import { THEME_STORAGE_KEY } from '@/app/providers/ThemeProvider';
import { App } from '@/App';

describe('Stage 0 App Shell', () => {
  beforeEach(async () => {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove('dark');
    await i18n.changeLanguage('en');
  });

  it('renders the Stage 0 readiness view and BDT preview', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Welcome to Furious Axelon' })).toBeInTheDocument();
    expect(screen.getByText('৳1,25,000.00')).toBeInTheDocument();
    expect(screen.getByText('+880 1712-345678')).toBeInTheDocument();
  });

  it('switches between English and Bangla live', async () => {
    const user = userEvent.setup();
    render(<App />);

    const langButton = screen.getByRole('button', { name: 'Switch language' });
    await user.click(langButton);

    expect(screen.getByRole('heading', { name: 'ফিউরিয়াস অ্যাক্সেলনে স্বাগতম' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('bn');

    await user.click(screen.getByRole('button', { name: 'ভাষা পরিবর্তন করুন' }));
    expect(screen.getByRole('heading', { name: 'Welcome to Furious Axelon' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');
  });

  it('toggles light and dark theme', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    await user.click(screen.getByRole('button', { name: 'Switch to dark mode' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
  });
});
