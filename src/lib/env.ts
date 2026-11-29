import { z } from 'zod';

/**
 * Only public browser-safe environment variables belong here.
 * Never expose server-only credentials in Vite.
 */
const publicEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().url().optional().or(z.literal('')),
  VITE_SUPABASE_ANON_KEY: z.string().min(1).optional().or(z.literal('')),
  VITE_TURNSTILE_SITE_KEY: z.string().min(1).optional().or(z.literal('')),
});

export interface PublicEnv {
  supabaseUrl: string;
  supabaseAnonKey: string;
  turnstileSiteKey: string;
  isSupabaseConfigured: boolean;
  isTurnstileConfigured: boolean;
}

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_ANON_KEY: import.meta.env.VITE_SUPABASE_ANON_KEY,
    VITE_TURNSTILE_SITE_KEY: import.meta.env.VITE_TURNSTILE_SITE_KEY,
  });

  const supabaseUrl = parsed.success ? (parsed.data.VITE_SUPABASE_URL ?? '') : '';
  const supabaseAnonKey = parsed.success ? (parsed.data.VITE_SUPABASE_ANON_KEY ?? '') : '';
  const turnstileSiteKey = parsed.success ? (parsed.data.VITE_TURNSTILE_SITE_KEY ?? '') : '';

  return {
    supabaseUrl,
    supabaseAnonKey,
    turnstileSiteKey,
    isSupabaseConfigured: supabaseUrl.length > 0 && supabaseAnonKey.length > 0,
    isTurnstileConfigured: turnstileSiteKey.length > 0,
  };
}
