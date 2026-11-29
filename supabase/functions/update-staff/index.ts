import {
  getCorsHeaders,
  isStaffRole,
  jsonResponse,
  normalizeBDPhone,
  requireOwnerAal2,
} from '../_shared/ownerGuard.ts';

interface UpdateStaffPayload {
  user_id?: string;
  full_name?: string;
  phone?: string | null;
  role?: string;
  shop_ids?: string[];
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

  let payload: UpdateStaffPayload;
  try {
    payload = (await req.json()) as UpdateStaffPayload;
  } catch {
    return jsonResponse(req, { error: 'Invalid request body' }, 400);
  }

  const userId = (payload.user_id ?? '').trim();
  const fullName = (payload.full_name ?? '').trim();
  const role = payload.role;
  const shopIds = Array.isArray(payload.shop_ids)
    ? [
        ...new Set(
          payload.shop_ids.filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ]
    : [];

  if (!userId) {
    return jsonResponse(req, { error: 'Staff user ID is required' }, 400);
  }
  if (fullName.length < 1 || fullName.length > 120) {
    return jsonResponse(req, { error: 'Full name is required' }, 400);
  }
  if (!isStaffRole(role)) {
    return jsonResponse(req, { error: 'Role must be manager or cashier' }, 400);
  }
  if (shopIds.length === 0) {
    return jsonResponse(req, { error: 'Assign at least one shop to the staff member' }, 400);
  }

  const phone = normalizeBDPhone(payload.phone);
  if (phone === 'INVALID') {
    return jsonResponse(req, { error: 'Invalid Bangladeshi phone number' }, 400);
  }

  // Ensure target is an existing non-owner staff account
  const { data: targetProfile, error: targetError } = await adminClient
    .from('profiles')
    .select('id, role')
    .eq('id', userId)
    .maybeSingle();

  if (targetError || !targetProfile) {
    return jsonResponse(req, { error: 'Staff member not found' }, 404);
  }
  if (targetProfile.role === 'owner') {
    return jsonResponse(req, { error: 'Owner account cannot be modified via staff endpoint' }, 403);
  }

  // Verify shops exist
  const { data: validShops } = await adminClient
    .from('shops')
    .select('id')
    .in('id', shopIds)
    .is('deleted_at', null);

  if (!validShops || validShops.length !== shopIds.length) {
    return jsonResponse(req, { error: 'One or more selected shops are invalid' }, 400);
  }

  const { error: updateError } = await adminClient
    .from('profiles')
    .update({
      full_name: fullName,
      phone,
      role,
    })
    .eq('id', userId);

  if (updateError) {
    return jsonResponse(req, { error: 'Could not update staff profile' }, 400);
  }

  // Sync shop memberships
  const { error: deleteMembersError } = await adminClient
    .from('shop_members')
    .delete()
    .eq('user_id', userId);

  if (deleteMembersError) {
    return jsonResponse(req, { error: 'Could not update shop assignments' }, 400);
  }

  const { error: insertMembersError } = await adminClient.from('shop_members').insert(
    shopIds.map((shopId) => ({
      shop_id: shopId,
      user_id: userId,
      created_by: ownerId,
    })),
  );

  if (insertMembersError) {
    return jsonResponse(req, { error: 'Could not save new shop assignments' }, 400);
  }

  return jsonResponse(req, { id: userId, full_name: fullName, role, shop_ids: shopIds });
});
