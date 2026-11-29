import {
  getCorsHeaders,
  isStrongPassword,
  jsonResponse,
  requireOwnerAal2,
} from '../_shared/ownerGuard.ts';

interface ResetPasswordPayload {
  user_id?: string;
  new_password?: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: getCorsHeaders(req) });
  }
  if (req.method !== 'POST') {
    return jsonResponse(req, { error: 'Method not allowed' }, 405);
  }

  const guard = await requireOwnerAal2(req);
  if (!guard.ok) return guard.response;
  const { adminClient } = guard.context;

  let payload: ResetPasswordPayload;
  try {
    payload = (await req.json()) as ResetPasswordPayload;
  } catch {
    return jsonResponse(req, { error: 'Invalid request body' }, 400);
  }

  const userId = (payload.user_id ?? '').trim();
  const newPassword = payload.new_password ?? '';

  if (!userId) {
    return jsonResponse(req, { error: 'Staff user ID is required' }, 400);
  }
  if (!isStrongPassword(newPassword)) {
    return jsonResponse(
      req,
      {
        error:
          'Password must be at least 10 characters and include lowercase, uppercase, a number, and a symbol',
      },
      400,
    );
  }

  const { data: targetProfile } = await adminClient
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle();

  if (!targetProfile) {
    return jsonResponse(req, { error: 'Staff member not found' }, 404);
  }
  if (targetProfile.role === 'owner') {
    return jsonResponse(req, { error: 'Owner password cannot be reset via staff endpoint' }, 403);
  }

  const { error: resetError } = await adminClient.auth.admin.updateUserById(userId, {
    password: newPassword,
  });

  if (resetError) {
    return jsonResponse(req, { error: 'Could not reset staff password' }, 400);
  }

  // Force staff to re-login with the new password
  await adminClient.rpc('revoke_user_sessions', { p_user_id: userId });

  return jsonResponse(req, { id: userId, reset: true });
});
