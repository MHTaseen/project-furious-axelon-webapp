import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { getPublicEnv } from '@/lib/env';

let cachedClient: SupabaseClient | null = null;

/**
 * Returns the shared browser Supabase client using ONLY the public URL and anon key.
 * Returns null if the owner has not yet added VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY.
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (cachedClient) {
    return cachedClient;
  }

  const env = getPublicEnv();
  if (!env.isSupabaseConfigured) {
    return null;
  }

  cachedClient = createClient(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}
