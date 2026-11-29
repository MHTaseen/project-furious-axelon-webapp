import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2.49.4';

const ALLOWED_ORIGINS = new Set([
  'https://furious-axelon.vercel.app',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
]);

export function getCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('origin') ?? '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://furious-axelon.vercel.app';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(req: Request, body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...getCorsHeaders(req),
      'Content-Type': 'application/json',
    },
  });
}

export interface VerifiedOwnerContext {
  ownerId: string;
  adminClient: SupabaseClient;
}

/**
 * Verifies the caller is the active single owner with MFA (aal2) verified.
 * Uses the caller's JWT against PostgREST (`is_owner_aal2` RPC) + `auth.getUser()`,
 * and only creates the server-side admin client after verification succeeds.
 */
export async function requireOwnerAal2(
  req: Request,
): Promise<{ ok: true; context: VerifiedOwnerContext } | { ok: false; response: Response }> {
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'Server configuration error' }, 500),
    };
  }

  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'Authentication required' }, 401),
    };
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return {
      ok: false,
      response: jsonResponse(req, { error: 'Invalid or expired session' }, 401),
    };
  }

  const { data: isOwnerAal2, error: rpcError } = await userClient.rpc('is_owner_aal2');
  if (rpcError || isOwnerAal2 !== true) {
    return {
      ok: false,
      response: jsonResponse(
        req,
        { error: 'Owner account with 2-factor authentication is required' },
        403,
      ),
    };
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    ok: true,
    context: {
      ownerId: userData.user.id,
      adminClient,
    },
  };
}

export const USERNAME_REGEX = /^[a-z0-9._-]{3,32}$/;
export const BD_PHONE_REGEX = /^\+8801[3-9][0-9]{8}$/;

export function isStrongPassword(password: string): boolean {
  if (password.length < 10 || password.length > 128) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  if (!/[^a-zA-Z0-9]/.test(password)) return false;
  return true;
}

export function isStaffRole(role: unknown): role is 'manager' | 'cashier' {
  return role === 'manager' || role === 'cashier';
}

export function normalizeBDPhone(input: string | null | undefined): string | null {
  if (!input || !input.trim()) return null;
  const cleaned = input.replace(/[\s()-]/g, '');
  if (/^01[3-9][0-9]{8}$/.test(cleaned)) return `+88${cleaned}`;
  if (/^8801[3-9][0-9]{8}$/.test(cleaned)) return `+${cleaned}`;
  if (BD_PHONE_REGEX.test(cleaned)) return cleaned;
  return 'INVALID';
}
