import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY } from '@/app/providers/ThemeProvider';
import { App } from '@/App';
import i18n, { LANGUAGE_STORAGE_KEY } from '@/lib/i18n';

// Prevent real network calls during unit tests
vi.mock('@/lib/supabase', () => ({
  getSupabaseClient: () => null,
}));

describe('Stage 1 Login Gate & Core Controls', () => {
  beforeEach(async () => {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.classList.remove('dark');
    await i18n.changeLanguage('en');
  });

  it('shows the private login screen with no public sign-up option', () => {
    render(<App />);
    expect(screen.getByRole('heading', { name: 'Furious Axelon' })).toBeInTheDocument();
    expect(screen.getByLabelText('Username or Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByText(/sign up|register|create account/i)).not.toBeInTheDocument();
  });

  it('switches between English and Bangla live on the login screen', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Switch language' }));
    expect(screen.getByRole('heading', { name: 'ফিউরিয়াস অ্যাক্সেলন' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('bn');

    await user.click(screen.getByRole('button', { name: 'ভাষা পরিবর্তন করুন' }));
    expect(screen.getByRole('heading', { name: 'Furious Axelon' })).toBeInTheDocument();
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

  it('opens the owner forgot password screen and returns to sign in', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    expect(screen.getByText('Reset Owner Password')).toBeInTheDocument();
    expect(screen.getByLabelText('Owner Email Address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Send Reset Link' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to Sign in' }));
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
});
