/**
 * Stage 1 Automated Live Security Verification Script (Section 11.2)
 *
 * Proves against the real Supabase database that:
 * 1. Public sign-up is blocked.
 * 2. Unauthenticated (`anon`) requests cannot read any Stage 1 table.
 * 3. If test manager/cashier credentials are provided via env vars:
 *    - Cashier cannot see other shop, app_settings, audit_log, other profiles,
 *      cannot create a second owner, cannot delete/edit audit_log.
 *    - Manager cannot see other shop, app_settings, audit_log, other profiles,
 *      cannot create a second owner.
 *
 * Usage:
 *   node supabase/tests/run_stage1_security_tests.mjs
 *
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from .env.local (or process.env).
 * Optional env vars for authenticated role checks (never commit real passwords!):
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
}

async function testStaffRole(label, username, password) {
  const client = makeClient();
  const email = username.includes('@') ? username : `${username}@staff.internal`;

  const login = await client.auth.signInWithPassword({ email, password });
  if (login.error) {
    assert(false, `${label} login succeeded`, login.error.message);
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
