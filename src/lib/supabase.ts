import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/lib/database.types';
import { getPublicEnv } from '@/lib/env';

let cachedClient: SupabaseClient<Database> | null = null;

/**
 * Returns the shared browser Supabase client using ONLY the public URL and anon key.
 * Returns null if VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not configured.
 */
export function getSupabaseClient(): SupabaseClient<Database> | null {
  if (cachedClient) {
    return cachedClient;
  }

  const env = getPublicEnv();
  if (!env.isSupabaseConfigured) {
    return null;
  }

  cachedClient = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });

  return cachedClient;
}
