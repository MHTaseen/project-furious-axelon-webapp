import {
  getCorsHeaders,
  isStaffRole,
  isStrongPassword,
  jsonResponse,
  normalizeBDPhone,
  requireOwnerAal2,
  USERNAME_REGEX,
} from '../_shared/ownerGuard.ts';

interface CreateStaffPayload {
  username?: string;
  full_name?: string;
  phone?: string | null;
  password?: string;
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

  let payload: CreateStaffPayload;
  try {
    payload = (await req.json()) as CreateStaffPayload;
  } catch {
    return jsonResponse(req, { error: 'Invalid request body' }, 400);
  }

  const username = (payload.username ?? '').trim().toLowerCase();
  const fullName = (payload.full_name ?? '').trim();
  const password = payload.password ?? '';
  const role = payload.role;
  const shopIds = Array.isArray(payload.shop_ids)
    ? [
        ...new Set(
          payload.shop_ids.filter((id): id is string => typeof id === 'string' && id.length > 0),
        ),
      ]
    : [];

  if (!USERNAME_REGEX.test(username)) {
    return jsonResponse(
      req,
      { error: 'Username must be 3-32 lowercase letters, numbers, dots, underscores, or hyphens' },
      400,
    );
  }
  if (fullName.length < 1 || fullName.length > 120) {
    return jsonResponse(req, { error: 'Full name is required' }, 400);
  }
  if (!isStaffRole(role)) {
    return jsonResponse(req, { error: 'Role must be manager or cashier' }, 400);
  }
  if (!isStrongPassword(password)) {
    return jsonResponse(
      req,
      {
        error:
          'Password must be at least 10 characters and include lowercase, uppercase, a number, and a symbol',
      },
      400,
    );
  }
  if (shopIds.length === 0) {
    return jsonResponse(req, { error: 'Assign at least one shop to the staff member' }, 400);
  }

  const phone = normalizeBDPhone(payload.phone);
  if (phone === 'INVALID') {
    return jsonResponse(req, { error: 'Invalid Bangladeshi phone number' }, 400);
  }

  // Verify username is not already taken
  const { data: existingProfile } = await adminClient
    .from('profiles')
    .select('id')
    .eq('username', username)
    .maybeSingle();

  if (existingProfile) {
    return jsonResponse(req, { error: 'That username is already in use' }, 409);
  }

  // Verify all assigned shops exist and are active
  const { data: validShops, error: shopsError } = await adminClient
    .from('shops')
    .select('id')
    .in('id', shopIds)
    .is('deleted_at', null);

  if (shopsError || !validShops || validShops.length !== shopIds.length) {
    return jsonResponse(req, { error: 'One or more selected shops are invalid' }, 400);
  }

  const internalEmail = `${username}@staff.internal`;

  const { data: createdAuth, error: createAuthError } = await adminClient.auth.admin.createUser({
    email: internalEmail,
    password,
    email_confirm: true,
    user_metadata: {
      username,
      full_name: fullName,
    },
  });

  if (createAuthError || !createdAuth.user) {
    return jsonResponse(req, { error: 'Could not create staff login account' }, 400);
  }

  const newUserId = createdAuth.user.id;

  const { error: profileError } = await adminClient.from('profiles').insert({
    id: newUserId,
    username,
    full_name: fullName,
    phone,
    role,
    is_active: true,
    created_by: ownerId,
  });

  if (profileError) {
    await adminClient.auth.admin.deleteUser(newUserId);
    return jsonResponse(req, { error: 'Could not save staff profile' }, 400);
  }

  const membershipRows = shopIds.map((shopId) => ({
    shop_id: shopId,
    user_id: newUserId,
    created_by: ownerId,
  }));

  const { error: memberError } = await adminClient.from('shop_members').insert(membershipRows);
  if (memberError) {
    await adminClient.from('profiles').delete().eq('id', newUserId);
    await adminClient.auth.admin.deleteUser(newUserId);
    return jsonResponse(req, { error: 'Could not assign shops to staff member' }, 400);
  }

  return jsonResponse(
    req,
    {
      id: newUserId,
      username,
      full_name: fullName,
      role,
      shop_ids: shopIds,
    },
    201,
  );
});
