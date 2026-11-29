import { getCorsHeaders, jsonResponse, requireOwnerAal2 } from '../_shared/ownerGuard.ts';

interface DeleteStaffPayload {
  user_id?: string;
  confirm_username?: string;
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
  const { ownerId, adminClient } = guard.context;

  let payload: DeleteStaffPayload;
  try {
    payload = (await req.json()) as DeleteStaffPayload;
  } catch {
    return jsonResponse(req, { error: 'Invalid request body' }, 400);
  }

  const userId = (payload.user_id ?? '').trim();
  const confirmUsername = (payload.confirm_username ?? '').trim().toLowerCase();

  if (!userId || !confirmUsername) {
    return jsonResponse(
      req,
      { error: 'Staff user ID and username confirmation are required' },
      400,
    );
  }

  // Verify target exists, is not owner, and matches exact typed username
  const { data: targetProfile, error: lookupError } = await adminClient
    .from('profiles')
    .select('id, username, full_name, role, deleted_at')
    .eq('id', userId)
    .maybeSingle();

  if (lookupError || !targetProfile || targetProfile.deleted_at !== null) {
    return jsonResponse(req, { error: 'Staff member not found' }, 404);
  }
  if (targetProfile.role === 'owner') {
    return jsonResponse(req, { error: 'Owner account cannot be deleted' }, 403);
  }
  if (targetProfile.username.toLowerCase() !== confirmUsername) {
    return jsonResponse(
      req,
      { error: 'Username confirmation does not match this staff member' },
      400,
    );
  }

  // Prepare profile & shop_members (hard delete if no history, anonymize if history exists)
  const { data: prepResult, error: prepError } = await adminClient.rpc(
    'prepare_staff_permanent_delete',
    {
      p_user_id: userId,
      p_owner_id: ownerId,
    },
  );

  if (prepError || !prepResult) {
    return jsonResponse(req, { error: 'Could not delete staff records' }, 400);
  }

  // Permanently delete the Supabase Auth login so credentials & internal email are gone
  const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(userId);
  if (authDeleteError) {
    // Even if auth user was already removed, treat non-404 errors as failure
    const status = (authDeleteError as { status?: number }).status;
    if (status !== 404) {
      return jsonResponse(req, { error: 'Could not permanently remove staff login' }, 500);
    }
  }

  const mode =
    typeof prepResult === 'object' && 'mode' in prepResult
      ? String((prepResult as { mode?: string }).mode)
      : 'hard_deleted';

  return jsonResponse(req, { id: userId, mode });
});
