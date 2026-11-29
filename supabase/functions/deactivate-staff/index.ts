import { getCorsHeaders, jsonResponse, requireOwnerAal2 } from '../_shared/ownerGuard.ts';

interface DeactivateStaffPayload {
  user_id?: string;
  is_active?: boolean;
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

  let payload: DeactivateStaffPayload;
  try {
    payload = (await req.json()) as DeactivateStaffPayload;
  } catch {
    return jsonResponse(req, { error: 'Invalid request body' }, 400);
  }

  const userId = (payload.user_id ?? '').trim();
  const nextActive = payload.is_active === true;

  if (!userId) {
    return jsonResponse(req, { error: 'Staff user ID is required' }, 400);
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
    return jsonResponse(req, { error: 'Owner account cannot be deactivated' }, 403);
  }

  const { error: profileError } = await adminClient
    .from('profiles')
    .update({ is_active: nextActive })
    .eq('id', userId);

  if (profileError) {
    return jsonResponse(req, { error: 'Could not update staff status' }, 400);
  }

  // Ban or unban at Supabase Auth level so deactivated staff cannot log in
  const { error: authUpdateError } = await adminClient.auth.admin.updateUserById(userId, {
    ban_duration: nextActive ? 'none' : '876000h',
  });

  if (authUpdateError) {
    return jsonResponse(req, { error: 'Could not update login status' }, 500);
  }

  // Immediately revoke all active sessions when deactivating
  if (!nextActive) {
    await adminClient.rpc('revoke_user_sessions', { p_user_id: userId });
  }

  return jsonResponse(req, { id: userId, is_active: nextActive });
});
