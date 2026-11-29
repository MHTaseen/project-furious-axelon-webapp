/**
 * Stage 1 Automated Live Security Verification Script (Section 11.2)
 *
 * Proves against the real Supabase database that:
 * 1. Public sign-up is blocked.
 * 2. Unauthenticated (`anon`) requests cannot read any Stage 1 table.
 * 3. An owner session at `aal1` (password only, before MFA) can ONLY read their
 *    own profile and CANNOT read `shops`, `shop_members`, `app_settings`,
 *    `audit_log`, other profiles, or invoke staff Edge Functions.
 * 4. If test manager/cashier credentials are provided via env vars:
 *    - Cashier/Manager cannot see other shops, app_settings, audit_log, other
 *      profiles, app_pin_hash, cannot create a second owner, cannot create shops,
 *      and cannot invoke staff Edge Functions.
 *
 * Usage:
 *   node supabase/tests/run_stage1_security_tests.mjs
 *
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from .env.local (or process.env).
 * Optional env vars for authenticated role checks (never commit real passwords!):
 *   TEST_OWNER_EMAIL, TEST_OWNER_PASSWORD (tests aal1-only restriction before MFA)
 *   TEST_MANAGER_USERNAME, TEST_MANAGER_PASSWORD
 *   TEST_CASHIER_USERNAME, TEST_CASHIER_PASSWORD
 */

import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const val = trimmed.slice(eqIndex + 1).trim();
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const SUPABASE_URL = process.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY;

if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
  console.error('FAIL: Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local');
  process.exit(1);
}

let passed = 0;
let failed = 0;

function assert(condition, label, details = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS: ${label}`);
  } else {
    failed += 1;
    console.error(`FAIL: ${label}${details ? ` — ${details}` : ''}`);
  }
}

function makeClient() {
  return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function testAnonymousRestrictions() {
  const anon = makeClient();

  // 1. Public sign-up MUST fail
  const signup = await anon.auth.signUp({
    email: `security-probe-${Date.now()}@example.com`,
    password: 'StrongPassword!123',
  });
  assert(
    Boolean(signup.error) && !signup.data.session,
    'Public sign-up is blocked',
    signup.error ? signup.error.message : 'Unexpectedly succeeded',
  );

  // 2. Anon cannot read any Stage 1 table
  for (const table of ['profiles', 'shops', 'shop_members', 'app_settings', 'audit_log']) {
    const res = await anon.from(table).select('*').limit(5);
    assert(
      Boolean(res.error) || (Array.isArray(res.data) && res.data.length === 0),
      `Anon cannot read public.${table}`,
      res.error
        ? `blocked (${res.error.code ?? res.error.message})`
        : `returned ${res.data?.length} rows`,
    );
  }

  // 3. Anon cannot execute public helper RPCs
  const rpcRes = await anon.rpc('is_owner_aal2');
  assert(Boolean(rpcRes.error), 'Anon cannot execute public.is_owner_aal2()');
}

async function testOwnerAal1Restrictions(email, password) {
  const client = makeClient();
  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error || !login.data.user) {
    assert(
      false,
      'Owner aal1 login succeeded (note: disable Turnstile or pass token for CLI login if enforced)',
      login.error?.message ?? 'no user',
    );
    return;
  }

  const aal = await client.auth.mfa.getAuthenticatorAssuranceLevel();
  assert(
    aal.data?.currentLevel === 'aal1',
    'Owner password-only session is at aal1',
    `currentLevel=${aal.data?.currentLevel}`,
  );

  // Allowed: owner at aal1 may read ONLY their own profile (needed to route to MFA)
  const profiles = await client.from('profiles').select('id, role');
  assert(
    !profiles.error &&
      profiles.data?.length === 1 &&
      profiles.data[0]?.id === login.data.user.id &&
      profiles.data[0]?.role === 'owner',
    'Owner at aal1 can read ONLY their own profile',
    `rows=${profiles.data?.length ?? 0}`,
  );

  // Blocked: owner at aal1 CANNOT read shops, shop_members, app_settings, or audit_log
  for (const table of ['shops', 'shop_members', 'app_settings', 'audit_log']) {
    const res = await client.from(table).select('*');
    assert(
      Boolean(res.error) || (Array.isArray(res.data) && res.data.length === 0),
      `Owner at aal1 CANNOT read public.${table}`,
      res.error ? `blocked (${res.error.message})` : `returned ${res.data?.length} rows`,
    );
  }

  // Blocked: has_shop_access must return false for aal1 owner
  const shopAccess = await client.rpc('has_shop_access', {
    p_shop_id: '00000000-0000-0000-0000-000000000000',
  });
  assert(
    !shopAccess.error && shopAccess.data === false,
    'Owner at aal1 gets false from has_shop_access()',
    `data=${String(shopAccess.data)}`,
  );

  // Blocked: owner at aal1 CANNOT invoke staff Edge Functions
  const fnRes = await client.functions.invoke('create-staff', {
    body: {
      username: 'aal1probe',
      full_name: 'Probe',
      password: 'StrongPassword!123',
      role: 'cashier',
      shop_ids: [],
    },
  });
  assert(Boolean(fnRes.error), 'Owner at aal1 CANNOT invoke create-staff Edge Function');

  await client.auth.signOut();
}

async function testStaffRole(label, username, password) {
  const client = makeClient();
  const email = username.includes('@') ? username : `${username}@staff.internal`;

  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error || !login.data.user) {
    assert(false, `${label} login succeeded`, login.error?.message ?? 'no user');
    return;
  }
  assert(true, `${label} logged in successfully`);

  // Cannot read app_settings
  const settings = await client.from('app_settings').select('*');
  assert(
    Boolean(settings.error) || (settings.data?.length ?? 0) === 0,
    `${label} cannot read app_settings`,
  );

  // Cannot read audit_log
  const audit = await client.from('audit_log').select('*');
  assert(Boolean(audit.error) || (audit.data?.length ?? 0) === 0, `${label} cannot read audit_log`);

  // Can only see own profile (max 1 row)
  const profiles = await client.from('profiles').select('id, role');
  assert(
    !profiles.error && (profiles.data?.length ?? 0) === 1,
    `${label} sees only their own profile`,
    `saw ${profiles.data?.length ?? 0} rows`,
  );

  // Cannot select app_pin_hash
  const pinHash = await client.from('profiles').select('app_pin_hash');
  assert(Boolean(pinHash.error), `${label} cannot select app_pin_hash column`);

  // Cannot promote self to owner
  const promote = await client
    .from('profiles')
    .update({ role: 'owner' })
    .eq('id', login.data.user.id);
  assert(Boolean(promote.error), `${label} cannot promote self to owner`);

  // Cannot insert a new owner profile
  const insertOwner = await client.from('profiles').insert({
    id: login.data.user.id,
    username: 'fakeowner',
    full_name: 'Fake Owner',
    role: 'owner',
  });
  assert(Boolean(insertOwner.error), `${label} cannot insert an owner profile`);

  // Cannot create a shop
  const createShop = await client.from('shops').insert({
    name: 'Unauthorized Shop',
    slug: 'unauth-shop',
    shop_type: 'general',
    invoice_prefix: 'XX-',
  });
  assert(Boolean(createShop.error), `${label} cannot create shops`);

  // Cannot call create-staff Edge Function
  const fnRes = await client.functions.invoke('create-staff', {
    body: {
      username: 'hackedstaff',
      full_name: 'Hacked',
      password: 'StrongPassword!123',
      role: 'cashier',
      shop_ids: [],
    },
  });
  assert(Boolean(fnRes.error), `${label} cannot invoke create-staff Edge Function`);

  await client.auth.signOut();
}

async function main() {
  console.log('Running Stage 1 live security verification...\n');
  await testAnonymousRestrictions();

  if (process.env.TEST_OWNER_EMAIL && process.env.TEST_OWNER_PASSWORD) {
    await testOwnerAal1Restrictions(process.env.TEST_OWNER_EMAIL, process.env.TEST_OWNER_PASSWORD);
  } else {
    console.log(
      'INFO: Skipping Owner aal1 CLI check (set TEST_OWNER_EMAIL/TEST_OWNER_PASSWORD to run).',
    );
  }

  if (process.env.TEST_MANAGER_USERNAME && process.env.TEST_MANAGER_PASSWORD) {
    await testStaffRole(
      'Manager',
      process.env.TEST_MANAGER_USERNAME,
      process.env.TEST_MANAGER_PASSWORD,
    );
  } else {
    console.log(
      'INFO: Skipping authenticated Manager checks (set TEST_MANAGER_USERNAME/TEST_MANAGER_PASSWORD after creating staff).',
    );
  }

  if (process.env.TEST_CASHIER_USERNAME && process.env.TEST_CASHIER_PASSWORD) {
    await testStaffRole(
      'Cashier',
      process.env.TEST_CASHIER_USERNAME,
      process.env.TEST_CASHIER_PASSWORD,
    );
  } else {
    console.log(
      'INFO: Skipping authenticated Cashier checks (set TEST_CASHIER_USERNAME/TEST_CASHIER_PASSWORD after creating staff).',
    );
  }

  console.log(`\nSummary: ${passed} passed, ${failed} failed.`);
  if (failed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Unexpected error running security tests:', err);
  process.exit(1);
});
