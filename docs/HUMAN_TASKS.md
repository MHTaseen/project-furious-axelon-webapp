# Human Tasks (Owner Action Checklist)

These are tasks that only **you** (the store owner) can do because they require your personal accounts, logins, or secret keys. Follow them one step at a time.

> **Important Security Reminder:** Never paste your Supabase **service_role / secret key** into chat, code, or Vercel's `VITE_` variables. Only the **Project URL** and **anon / publishable key** go into the frontend.

---

## Stage 0 — Accounts, Hosting & Security Setup (COMPLETED ✅)

- [x] GitHub repo made private + Dependabot & secret scanning enabled
- [x] Supabase project `furious-axelon` created in Singapore (Free plan)
- [x] Public sign-ups OFF, Email ON, Confirm Email ON, min password length 10 (lower/upper/digit/symbol)
- [x] Cloudflare Turnstile connected to Supabase Attack Protection
- [x] Vercel project `furious-axelon` live at `https://furious-axelon.vercel.app`
- [x] Local `.env.local` configured

---

## Stage 1 — Database Setup, Single Owner Account & Edge Functions

Follow these steps in order **before** testing Stage 1 in the browser.

### Step 1: Run the Stage 1 database migration in Supabase

1. Open your Supabase Dashboard: [https://supabase.com/dashboard/project/raicqdxgmnylwvqnjrdl](https://supabase.com/dashboard/project/raicqdxgmnylwvqnjrdl)
2. In the left sidebar, click **SQL Editor**.
3. Click **New query** (`+` button).
4. Open the file `supabase/migrations/0001_stage1_foundation.sql` in your project folder, select **ALL** text (`Ctrl+A`), and copy it (`Ctrl+C`).
5. Paste it into the Supabase SQL Editor and click **Run** (green button, or `Ctrl+Enter`).
6. Confirm you see **Success. No rows returned** (green checkmark).

---

### Step 2: Run the automated RLS & Grant verification SQL

1. In Supabase **SQL Editor**, click **New query**.
2. Open `supabase/tests/01_verify_rls.sql`, copy all of it, paste into SQL Editor, and click **Run**.
3. Confirm it succeeds with **Success** (in the Messages tab you will see `ALL RLS, POLICY, GRANT, AND SEARCH_PATH CHECKS PASSED.`).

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
6. _(Optional safety test)_ Click **Run** a **second time** — it MUST fail with `ABORTED: An owner account already exists. This bootstrap script can only run once.` That proves nobody can ever run it again!

---

### Step 5: Deploy the 4 Staff Management Edge Functions

You only need to do this once for Stage 1 (using the Supabase CLI from your terminal):

1. Open PowerShell in `E:\Project Furious Axelon Webapp`.
2. Log in to Supabase CLI (opens your browser to approve):
   ```powershell
   npx supabase login
   ```
3. Link your project:
   ```powershell
   npx supabase link --project-ref raicqdxgmnylwvqnjrdl
   ```
   _(Enter your database password when asked.)_
4. Deploy the 4 staff functions:
   ```powershell
   npx supabase functions deploy create-staff
   npx supabase functions deploy update-staff
   npx supabase functions deploy deactivate-staff
   npx supabase functions deploy reset-staff-password
   ```
   _(Supabase automatically injects `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` securely on the server — you do NOT need to paste any keys!)_

---

### Step 6: Check Supabase Security Advisor (Section 11.5)

1. In your Supabase Dashboard left sidebar, click **Advisors** → **Security Advisor**.
2. Click **Refresh** (top right).
3. Check the list of warnings/errors:
   - You should see **0 errors**.
   - _(Note: If it shows a single notice about "Leaked Password Protection Disabled", that is expected on the Free plan and is already recorded in `docs/DECISIONS.md`.)_
   - If you see **any other warning or error**, copy-paste it into chat so we can fix it before Stage 2!

---

## Upcoming Tasks (Later Stages)

- **Stage 9/10:** Backup restoration guide and final production Security Advisor verification.
