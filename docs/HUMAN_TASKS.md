# Human Tasks (Owner Action Checklist)

These are tasks that only **you** (the store owner) can do because they require your personal accounts, logins, or secret keys. Follow them one step at a time.

> **Important Security Reminder:** Never paste your Supabase **service_role / secret key** into chat, code, or Vercel's `VITE_` variables. Only the **Project URL** and **anon / publishable key** go into the frontend.

> **Important Migration Note:** We apply SQL migrations by pasting them into the **Supabase SQL Editor**. Do **NOT** run `npx supabase db push` later unless we first mark earlier migrations as applied using `npx supabase migration repair --status applied <version>`.

---

## Stage 0 — Accounts, Hosting & Security Setup (COMPLETED ✅)

- [x] GitHub repo made private + Dependabot & secret scanning enabled
- [x] Supabase project `furious-axelon` created in Singapore (Free plan)
- [x] Public sign-ups OFF, Email ON, Confirm Email ON, min password length 10 (lower/upper/digit/symbol)
- [x] Cloudflare Turnstile connected to Supabase Attack Protection
- [x] Vercel project `furious-axelon` live at `https://furious-axelon.vercel.app`
- [x] Local `.env.local` configured

---

## Stage 1 — Database Setup, Single Owner Account & Edge Functions (COMPLETED ✅)

- [x] Applied `0001_stage1_foundation.sql` and `0002_security_hardening.sql`
- [x] Passed `01_verify_rls.sql`, `02_test_owner_aal1.sql`, and `03_test_pin_lockout.sql`
- [x] Bootstrapped single owner (`owner`) and confirmed second bootstrap aborts
- [x] Deployed all 4 Staff Edge Functions (`--use-api`)
- [x] Confirmed Supabase Security Advisor: 0 errors, 7 expected warnings
- [x] Passed full Stage 1 browser verification

---

## Stage 3 — Purchases & Stock Control Migration & Security Verification

Run these SQL files in **Supabase Dashboard → SQL Editor** in this **exact order**:

1. **`supabase/migrations/0005_stage3_purchases_and_stock.sql`** — adds the duplicate product guard (`products_unique_name_brand_idx`), all 12 Stage 3 tables (suppliers, purchase orders, purchases, returns, supplier payments, damages, stock counts, inter-shop stock transfers), composite cross-shop FKs, ledger-only supplier balance trigger, RLS policies (completely blocking cashiers), explicit least-privilege grants, and 8 atomic RPCs. Confirm **Success**.
2. **`supabase/tests/01_verify_rls.sql`** — verifies EVERY table in `public` has RLS + policies, zero `anon` grants, `private` helpers stay in `private`, `suppliers.balance` and Stage 3 financial/ledger tables cannot be written directly by clients, explicit `search_path`, and zero `PUBLIC`/`anon` function `EXECUTE`. Confirm **Success**.
3. **`supabase/tests/06_test_stage3_purchases_security.sql`** — proves duplicate product guard rules (same shop+name+brand blocked, different brand allowed), `suppliers.balance` protection, full PO → Purchase → Payment → Overpayment-block → Return → Damage → Stock Count → Transfer math & ledger, `aal1` owner isolation, total cashier isolation across all Stage 3 tables & RPCs, and manager shop isolation / no transfer / no delete (rolls back cleanly). Confirm **Success**.
4. **No Edge Functions need to be deployed for Stage 3** — all Stage 3 operations run as atomic PostgreSQL RPCs.
5. **Check Supabase Security Advisor** (Advisors → Security Advisor → **Refresh**):
   - Expected: **0 errors** and **21 expected warnings** (1 Pro-only leaked-password + 20 intentional `public` RPCs documented in `docs/DECISIONS.md` D-013, D-016, D-023). Paste any unexpected warning/error so we can fix it immediately.

---

## Stage 2 Follow-up — Permanent Staff Delete Migration & Edge Function (COMPLETED ✅)

Run these SQL files in **Supabase Dashboard → SQL Editor** in this **exact order**:

1. **`supabase/migrations/0004_staff_delete_and_fixes.sql`** — enables permanent staff deletion with history preservation (`"Name (deleted)"`) and repoints `created_by`/`deleted_by` FKs to `public.profiles`. Confirm **Success**.
2. **`supabase/tests/01_verify_rls.sql`** — confirms RLS, policies, zero `anon` grants, `private` helpers, and zero `PUBLIC`/`anon` function `EXECUTE`. Confirm **Success**.
3. **`supabase/tests/05_test_staff_delete_security.sql`** — proves owner cannot be deleted, client roles cannot call the delete helper, clean staff are hard-deleted, and staff with history are anonymized as `"Name (deleted)"` with reusable usernames (rolls back cleanly). Confirm **Success**.

Then deploy the new Edge Function (in PowerShell inside `E:\Project Furious Axelon Webapp`):

```powershell
npx supabase functions deploy delete-staff --use-api
```

Check **Advisors → Security Advisor → Refresh**: still **0 errors** and the exact same **13 expected warnings** (zero new warnings!).

---

## Stage 2 — Products Migration & Security Verification (COMPLETED ✅)

Run these SQL files in **Supabase Dashboard → SQL Editor** in this **exact order**:

1. **`supabase/migrations/0003_stage2_products.sql`** — creates all Stage 2 product, variant, restricted cost, combo, expiry batch, serial number, stock ledger, and price history tables, RLS policies, grants, `product-photos` storage bucket + policies, and default units/custom fields. Confirm **Success**.
2. **`supabase/tests/01_verify_rls.sql`** — verifies EVERY table in `public` has RLS + policies, zero `anon` grants, `private` helpers stay in `private`, `product_variants.stock_qty` cannot be directly updated, hidden PIN columns, explicit `search_path`, and zero `PUBLIC`/`anon` function `EXECUTE`. Confirm **Success**.
3. **`supabase/tests/04_test_stage2_products_security.sql`** — verifies cashier cost isolation (`variant_costs` = 0 rows, `buying` price history = 0 rows, `total_cost_value` = NULL), manager shop isolation & no delete, `aal1` owner isolation, ledger-only stock updates, and owner-only soft-delete/restore (rolls back all test data cleanly). Confirm **Success**.
4. **Check Supabase Security Advisor** (Advisors → Security Advisor → **Refresh**):
   - Expected: **0 errors** and **13 expected warnings** (1 Pro-only leaked-password + 12 intentional `public` RPCs documented in `docs/DECISIONS.md` D-013 and D-016). Paste any unexpected warning/error here so we can fix it immediately.

---

## Archive: Stage 1 Detailed Steps (Reference)

### Step 1: Run the Stage 1 database migration in Supabase

1. Open your Supabase Dashboard: [https://supabase.com/dashboard/project/raicqdxgmnylwvqnjrdl](https://supabase.com/dashboard/project/raicqdxgmnylwvqnjrdl)
2. In the left sidebar, click **SQL Editor**.
3. Click **New query** (`+` button).
4. Open the file `supabase/migrations/0001_stage1_foundation.sql` in your project folder, select **ALL** text (`Ctrl+A`), and copy it (`Ctrl+C`).
5. Paste it into the Supabase SQL Editor and click **Run** (green button, or `Ctrl+Enter`).
6. Confirm you see **Success. No rows returned** (green checkmark).

---

### Step 2: Run the automated RLS, Grant & Function EXECUTE verification SQL

1. In Supabase **SQL Editor**, click **New query**.
2. Open `supabase/tests/01_verify_rls.sql`, copy all of it, paste into SQL Editor, and click **Run**.
3. Confirm it succeeds with **Success** (proving every `public` table has RLS + policies, `anon` has zero table grants, every function has an explicit `search_path`, and neither `PUBLIC` nor `anon` can execute any function in `public`).

---

### Step 3: Create your single Owner login user safely

1. In the Supabase Dashboard left sidebar, click **Authentication** → **Users**.
2. Click the green **Add user** button → select **Create new user**.
3. Fill in:
   - **Email address:** your personal email address (this is what you will use to sign in as Owner).
   - **Password:** choose a **strong password** (at least 10 characters, with lowercase, uppercase, a number, and a symbol — save it safely in a password manager!).
   - **Auto Confirm User:** make sure this checkbox is **TICKED** (very important because Confirm Email is ON!).
4. Click **Create user**.
5. In the Users table, find your new user row and click the **Copy** icon next to **User UID** (it looks like `a1b2c3d4-e5f6-...`).

---

### Step 4: Promote your user to the single Owner (one-time script)

1. In Supabase Dashboard, click **SQL Editor** → **New query**.
2. Open `supabase/bootstrap_owner.sql` from your project folder and copy all of it into the SQL Editor.
3. Replace ONLY these 3 values inside the script:
   - Replace `REPLACE_WITH_OWNER_USER_UUID` with the **User UID** you copied in Step 3 (keep the single quotes around it).
   - Optionally change `'owner'` to your preferred lowercase username (e.g. `'taseen'`).
   - Optionally change `'Store Owner'` to your real name.
4. Click **Run**.
5. Confirm you see **Success** (`SUCCESS: Single owner profile created...`).
6. _(Safety check)_ Click **Run** a **second time** — it MUST fail with `ABORTED: An owner account already exists. This bootstrap script can only run once.`

---

### Step 5: Verify Owner `aal1` vs `aal2` isolation in SQL Editor

1. In Supabase **SQL Editor**, click **New query**.
2. Open `supabase/tests/02_test_owner_aal1.sql`, copy all of it, paste into SQL Editor, and click **Run**.
3. Confirm it succeeds with **Success** (proving an owner with password only at `aal1` can read ONLY their own profile and 0 shops/settings/audit rows, while `aal2` sees both shops).

---

### Step 6: Deploy the 4 Staff Management Edge Functions

Open PowerShell in `E:\Project Furious Axelon Webapp`:

1. Log in to Supabase CLI (opens your browser to approve):
   ```powershell
   npx supabase login
   ```
2. Link your project:
   ```powershell
   npx supabase link --project-ref raicqdxgmnylwvqnjrdl
   ```
   _(Enter your database password when asked. Do NOT run `supabase db push`.)_
3. Deploy the 4 staff functions:
   ```powershell
   npx supabase functions deploy create-staff
   npx supabase functions deploy update-staff
   npx supabase functions deploy deactivate-staff
   npx supabase functions deploy reset-staff-password
   ```
   > **If Docker is not installed (or deploy fails with a Docker error):** run the exact same commands with `--use-api` at the end (no Docker needed):
   ```powershell
   npx supabase functions deploy create-staff --use-api
   npx supabase functions deploy update-staff --use-api
   npx supabase functions deploy deactivate-staff --use-api
   npx supabase functions deploy reset-staff-password --use-api
   ```
   _(Supabase automatically injects `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` securely on the server — you do NOT need to paste any keys!)_

---

### Step 7: Apply Stage 1 Security Hardening (`0002`) & Re-run Security Checks

Run these SQL files in **Supabase Dashboard → SQL Editor** in this **exact order**:

1. `supabase/migrations/0002_security_hardening.sql` — moves internal RLS helpers to the `private` schema and adds 5-attempt / 15-minute PIN brute-force lockout. Confirm **Success**.
2. `supabase/tests/01_verify_rls.sql` — verifies RLS, policies, zero `anon` grants, `private` schema separation, hidden PIN columns, explicit `search_path`, and zero `PUBLIC`/`anon` function `EXECUTE`. Confirm **Success**.
3. `supabase/tests/02_test_owner_aal1.sql` — verifies an `aal1` owner can read ONLY their own profile and 0 shops/settings/audit rows, while `aal2` sees both shops. Confirm **Success**.
4. `supabase/tests/03_test_pin_lockout.sql` — verifies 5 wrong PINs trigger the 15-minute lockout and a 6th attempt (even with the correct PIN) returns `false`, then restores your PIN state. Confirm **Success**.

---

### Step 8: Check Supabase Security Advisor (Section 11.5)

1. In your Supabase Dashboard left sidebar, click **Advisors** → **Security Advisor**.
2. Click **Refresh** (top right).
3. Expected result: **0 errors** and **7 expected warnings** (1 for Pro-only `auth_leaked_password_protection` + 6 for our intentional `public` RPCs: `is_owner_aal2`, `set_app_pin`, `verify_app_pin`, `has_app_pin`, `soft_delete_shop`, `restore_shop` — all documented in `docs/DECISIONS.md` D-013).
4. If you see **any other warning or error**, copy-paste it into chat so we can fix it before Stage 2!

---

## Upcoming Tasks (Later Stages)

- **Stage 9/10:** Backup restoration guide and final production Security Advisor verification.
