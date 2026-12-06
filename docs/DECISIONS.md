# Technical Decisions Log — Project Furious Axelon

This document records architectural, tooling, security, and implementation decisions made during the project.

---

## Stage 0 — Setup

### D-001: Vite + React 19 + TypeScript (Strict) + Tailwind CSS v4 + shadcn/ui Architecture

- **Context:** Section 3 specifies React + TypeScript (strict mode) + Vite, Tailwind CSS + shadcn/ui, and `lucide-react`.
- **Decision:** Use latest stable Vite, React 19, TypeScript with `strict: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`, `noUnusedParameters: true`, Tailwind CSS v4 (via `@tailwindcss/vite`), and shadcn/ui component primitives (`class-variance-authority`, `clsx`, `tailwind-merge`, Radix UI primitives) configured with CSS custom properties for light/dark themes and dynamic per-shop accent colors.
- **Reason:** Zero-warning strict TypeScript catches bugs early; Tailwind CSS v4 + CSS variables makes per-shop accent colors and light/dark mode clean and fast without runtime overhead.

### D-002: ESLint Flat Config + Prettier + TypeScript Typechecking

- **Context:** Section 1 requires `npm run lint`, `npm run typecheck`, `npm run test`, and `npm run build` to pass with zero errors and zero warnings.
- **Decision:** Configure ESLint 9 flat config with `@eslint/js`, `typescript-eslint` (strict type-aware rules including disallowing explicit `any`), `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, and `eslint-config-prettier`. Run `eslint . --max-warnings=0` so any warning fails CI/checks.
- **Reason:** Enforces the "no `any`, zero errors, zero warnings" quality bar automatically.

### D-003: Environment Variable Validation & Safe Supabase Client Initialization

- **Context:** Section 5.3 requires only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (plus `VITE_TURNSTILE_SITE_KEY` for Cloudflare Turnstile) in the frontend, with `.env.example` empty and `.env.local` git-ignored.
- **Decision:** Validate frontend environment variables using `zod` in `src/lib/env.ts`. In Stage 0 (before the owner creates the Supabase project), `getSupabaseClient()` gracefully reports unconfigured status rather than crashing the setup screen, while strictly forbidding any `service_role` or secret key references anywhere in `src/`.
- **Reason:** Allows Stage 0 UI verification immediately in the browser before the owner completes Supabase account creation in `HUMAN_TASKS.md`.

### D-004: Bangladesh Formatting Standards (`src/lib/format.ts`)

- **Context:** Section 2 specifies BDT (`৳`) with South-Asian grouping (`৳1,25,000.00`), `Asia/Dhaka` timezone, and Bangladeshi phone numbers stored as `+8801XXXXXXXXX`.
- **Decision:** Implement pure, deterministic helper functions in `src/lib/format.ts`:
  - `formatBDT(amount)` using explicit South-Asian grouping (`3` digits from right, then groups of `2`) with `৳` prefix and 2 decimal places so formatting is 100% consistent across all browsers/OS locales (never relying on inconsistent `Intl` implementations on older Android WebViews).
  - `formatDhakaDate` / `formatDhakaDateTime` using `Intl.DateTimeFormat` locked to `timeZone: 'Asia/Dhaka'` (with `date-fns` for date math).
  - `normalizeBDPhone(input)` accepting `01XXXXXXXXX`, `8801XXXXXXXXX`, `+8801XXXXXXXXX` (with optional spaces/dashes) and normalizing to `+8801[3-9]\d{8}` (valid BD mobile prefixes `013`–`019`), validated via a reusable `zod` schema.
- **Reason:** Guarantees identical currency, date, and phone formatting on Android phones, iPhones, and desktops.

### D-005: `vercel.json` Strict Security Headers

- **Context:** Section 5.3 rule 5 requires strict CSP (self + Supabase + Turnstile only, `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, and `Permissions-Policy` (camera allowed only for self).
- **Decision:** Configure `vercel.json` with:
  - `Content-Security-Policy`: `default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.supabase.co; font-src 'self' data:; connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests`
  - `Strict-Transport-Security`: `max-age=63072000; includeSubDomains; preload`
  - `X-Content-Type-Options`: `nosniff`
  - `Referrer-Policy`: `strict-origin-when-cross-origin`
  - `Permissions-Policy`: `camera=(self), microphone=(), geolocation=(), payment=(), usb=()`
  - SPA fallback rewrite to `/index.html` for React Router routes.
- **Note:** `style-src 'self' 'unsafe-inline'` is required by Radix UI / shadcn positioning styles and Tailwind CSS dynamic accent color CSS variables; no inline scripts are permitted.

---

## Stage 1 — Foundation & Security Core

### D-006: Leaked-Password Protection Unavailable on Supabase Free Plan

- **Context:** Section 5.1 rule 6 asks to enable Supabase leaked-password protection if available on the plan.
- **Decision:** Confirmed that HaveIBeenPwned leaked-password protection requires the Supabase Pro plan. Keep on the Free plan as required, and enforce strong password complexity in both Supabase Auth and Zod/Edge Function validation: minimum **10 characters** requiring **lowercase, uppercase, digits, and symbols**, plus Turnstile CAPTCHA and owner TOTP 2FA.
- **Reason:** Stays 100% free while maintaining strong credential hygiene.

### D-007: Explicit Least-Privilege `GRANT`s & Revoked Default Function Privileges (ALL Stages)

- **Context:** The owner created the Supabase project (`raicqdxgmnylwvqnjrdl`) with **"Grant API access to new tables automatically" UNTICKED** and **"Enable RLS on new tables automatically" TICKED**. In PostgreSQL, newly created functions still receive `EXECUTE` granted to `PUBLIC` by default.
- **Decision:**
  - `0001_stage1_foundation.sql` executes `ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;`, revokes default table/function privileges, and explicitly `REVOKE`s then selectively `GRANT`s table, column, and function privileges to `authenticated` (and `service_role` where server-only).
  - **Rule for ALL future migrations:** Every new table must have explicit minimal `GRANT`s; every new function must explicitly `REVOKE EXECUTE ... FROM PUBLIC, anon, authenticated` and then `GRANT EXECUTE` only to the exact role(s) that need it. Zero privileges are granted to `anon` except the Stage 9 public catalog view/function.
  - `supabase/tests/01_verify_rls.sql` fails if `anon` or `PUBLIC` can execute any function in `public`.
  - On `public.profiles`, `app_pin_hash` is excluded from `GRANT SELECT (...)` so no client can ever query the hash.
- **Reason:** Provides strict defense-in-depth alongside Row Level Security.

### D-008: Single-Owner Enforcement & Strict Universal `aal2` Rule (ALL Stages)

- **Context:** Section 5.1 requires exactly ONE owner account ever, forced TOTP MFA on first owner login, and `aal2` verification for owner-only actions.
- **Decision:**
  - Enforced in PostgreSQL with both `profiles_single_owner_idx` (unique partial index `WHERE role = 'owner'`) and `enforce_single_owner_rules()` trigger blocking client-API owner creation, promotion to owner, role change, deactivation, soft-delete, or hard-delete of the owner.
  - **Rule for ALL stages:** Owner privileges in ANY RLS policy, RPC, helper function (including `public.has_shop_access()`), or Edge Function **ALWAYS require `aal2`** (`public.is_owner_aal2()`). An owner session at `aal1` (password only, before MFA) may **ONLY** read its own row in `public.profiles` and complete MFA enrollment/verification — it cannot read `shops`, business data, settings, audit logs, or execute privileged RPCs/Edge Functions.
  - Verified by `supabase/tests/02_test_owner_aal1.sql` and `supabase/tests/run_stage1_security_tests.mjs`.
- **Reason:** Prevents lockouts during initial owner login while ensuring a stolen owner password without the 2FA authenticator grants zero access to business data.

### D-011: SQL Migration Workflow (SQL Editor vs `supabase db push`)

- **Context:** Migrations are being applied manually by pasting SQL files into the Supabase Dashboard **SQL Editor**.
- **Decision:** Keep applying numbered migrations (`supabase/migrations/0001_...`, `0002_...`, etc.) in order via the Supabase SQL Editor. **Do NOT** run `supabase db push` later unless all previously applied migrations are first recorded in Supabase's migration history table via `npx supabase migration repair --status applied <version>`.
- **Reason:** Running `supabase db push` against a database where migrations were pasted in the SQL Editor would attempt to re-apply already-run migrations and fail or conflict.

### D-012: `private` Schema for RLS Helpers — Rule for ALL Future Stages

- **Context:** Supabase Security Advisor flagged internal `SECURITY DEFINER` RLS helper functions in `public` with `authenticated_security_definer_function_executable`.
- **Decision:** Created non-exposed schema `private` in `0002_security_hardening.sql` (with `GRANT USAGE ON SCHEMA private TO authenticated, service_role`, `ALTER DEFAULT PRIVILEGES IN SCHEMA private REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated;`, and selective `GRANT EXECUTE ... TO authenticated` only for RLS evaluation). Moved `current_user_role`, `is_active_user`, `is_owner`, and `has_shop_access` into `private` (alongside `private.is_owner_aal2`) and dropped their `public` copies.
- **Rule for ALL future stages:** All internal RLS helper functions MUST live in `private`. Only intentional client/Edge-Function RPCs live in `public`. `01_verify_rls.sql` enforces this automatically.
- **Reason:** Keeps internal helpers off the PostgREST Data API surface and reduces Security Advisor warnings strictly to intentional RPCs.

### D-013: Accepted Remaining Security Advisor Warnings (Intentional `public` RPCs)

- **Context:** After `0002_security_hardening.sql`, Supabase Security Advisor reports 0 errors and 7 expected warnings: 1 for `auth_leaked_password_protection` (Pro-only, see D-006) plus 6 `authenticated_security_definer_function_executable` warnings for the 6 intentional `public` RPCs.
- **Decision:** Accept those 6 `authenticated_security_definer_function_executable` warnings because each function is intentionally callable by `authenticated` (never `anon`/`PUBLIC`), sets `SET search_path = ''`, and enforces strict internal permission checks:
  1. `public.is_owner_aal2()` — called by staff Edge Functions (`userClient.rpc('is_owner_aal2')`); delegates to `private.is_owner_aal2()` and returns boolean only for caller's JWT.
  2. `public.set_app_pin(p_pin text)` — requires `private.is_active_user()`, rejects `aal1` owner (`private.is_owner() AND NOT private.is_owner_aal2()`), validates 4–6 digits, updates ONLY `WHERE id = auth.uid()`.
  3. `public.verify_app_pin(p_pin text)` — requires `private.is_active_user()`, rejects `aal1` owner, reads/updates ONLY `WHERE id = auth.uid()`, enforces 5-attempt / 15-minute lockout, returns boolean only.
  4. `public.has_app_pin()` — rejects `aal1` owner (returns `false`), checks ONLY `WHERE id = auth.uid()`, returns `true` only if PIN exists and is not currently locked out.
  5. `public.soft_delete_shop(p_shop_id uuid)` — requires `private.is_owner_aal2()`, otherwise raises exception.
  6. `public.restore_shop(p_shop_id uuid)` — requires `private.is_owner_aal2()`, otherwise raises exception.
- **Reason:** Every business-critical security check is verified server-side inside PostgreSQL with zero `anon`/`PUBLIC` exposure.

### D-014: PIN Brute-Force Lockout Protection

- **Context:** A 4–6 digit auto-lock PIN is convenient for rapid unlock but has a small keyspace (`10^4`–`10^6`) and must resist brute-force guessing on an unattended device.
- **Decision:** Added `pin_failed_attempts` and `pin_locked_until` on `public.profiles` (explicitly revoked from `SELECT`/`UPDATE` for `PUBLIC`, `anon`, and `authenticated`, and stripped from `audit_log`). `verify_app_pin` uses `FOR UPDATE` row locking on `WHERE id = auth.uid()`, increments failed attempts on any mismatch, locks PIN unlock for **15 minutes** on the 5th failed attempt, rejects all attempts (even the correct PIN) during lockout, and resets the counter on valid PIN unlock or `set_app_pin`. `has_app_pin()` returns `false` while locked so `LockScreen` immediately forces full password unlock without revealing PIN existence for any other user.
- **Reason:** Eliminates online brute-force attacks against 4–6 digit PINs while keeping UX smooth for legitimate users.

---

## Stage 2 — Products

### D-015: Database-Level Cost Isolation & Ledger-Only Stock Enforcement

- **Context:** Section 5.2 rules 3 and 5 require buying/cost prices to be hidden from cashiers at the database level and stock quantities to change ONLY through `stock_movements`.
- **Decision:**
  - `public.variant_costs` has RLS policies allowing ONLY `private.is_shop_manager_or_owner(shop_id)` (owner `aal2` or assigned shop manager). Cashiers receive 0 rows and cannot write.
  - `public.price_history` RLS allows cashiers ONLY rows where `price_type <> 'buying'`.
  - `public.get_shop_stock_summary()` returns `NULL` for `total_cost_value` when the caller is not `private.is_shop_manager_or_owner(shop_id)`.
  - `product_variants.stock_qty` is omitted from `GRANT UPDATE (...) TO authenticated` AND guarded by a `BEFORE UPDATE` trigger (`block_direct_stock_qty_update`) that rejects any change unless `app.stock_ledger_write = 'true'` is set inside the `stock_movements` `BEFORE INSERT` ledger trigger. `stock_movements` itself is append-only (`prevent_stock_movements_mutation`).
- **Reason:** Even a direct API call from a compromised cashier browser cannot read cost prices or tamper with stock quantities.

### D-016: Stage 2 Intentional `public` RPCs (Expected Security Advisor Warnings)

- **Context:** In addition to the 6 Stage 1 intentional RPCs (`D-013`), Stage 2 adds 6 intentional `public` `SECURITY DEFINER` RPCs (with `SET search_path = ''`, revoked from `PUBLIC`/`anon`, granted only to `authenticated`):
  1. `public.save_product_with_variants(p_payload jsonb)` — requires `private.is_shop_manager_or_owner(shop_id)`.
  2. `public.adjust_stock(...)` — requires `private.is_shop_manager_or_owner(shop_id)`.
  3. `public.bulk_import_products(p_shop_id uuid, p_items jsonb)` — atomic all-or-nothing import; requires `private.is_shop_manager_or_owner(p_shop_id)`.
  4. `public.soft_delete_product(p_product_id uuid)` — requires `private.is_owner_aal2()`.
  5. `public.restore_product(p_product_id uuid)` — requires `private.is_owner_aal2()`.
  6. `public.get_shop_stock_summary(p_shop_id uuid)` — requires `private.has_shop_access(p_shop_id)` (or `private.is_owner_aal2()` for combined totals) and returns `NULL` for `total_cost_value` for cashiers.
- **Reason:** All multi-table writes, stock ledger movements, and cost-filtered aggregations execute atomically server-side. Expected Security Advisor warnings after `0003`: 0 errors, 13 expected warnings (1 Pro-only leaked password + 12 intentional `public` RPCs).

### D-017: Product Photos Storage Bucket (`product-photos`)

- **Context:** Section 5.3 rule 6 requires images only (`jpg`/`png`/`webp`), max 2 MB, resized/compressed in browser, random filenames, and upload restricted to owner/manager.
- **Decision:** Configured `product-photos` bucket (`file_size_limit = 2097152`, `allowed_mime_types = ['image/jpeg','image/png','image/webp']`, public read for Stage 9 catalog display) with `storage.objects` RLS requiring `private.is_shop_manager_or_owner(folder_shop_id)` for INSERT/UPDATE and `private.is_owner_aal2()` for DELETE. Client compresses via Canvas to `.webp` with `crypto.randomUUID()` names.
- **Reason:** Enforces file type, size, and shop-scoped role restrictions on both client and Supabase Storage server.

### D-018: Database-Enforced Cross-Shop Integrity, Insert Ledger Protection & Audit Forgery Guards (ALL Stages)

- **Context:** Security review of Stage 2 migration `0003_stage2_products.sql` identified four invariants that must hold across Stage 2 and **all future stages**:
  1. **Cross-shop integrity:** Every shop-scoped parent table carries `UNIQUE (shop_id, id)`, and every child table enforces `FOREIGN KEY (shop_id, <parent_id>) REFERENCES <parent>(shop_id, id)` so no child row can ever reference a parent in another shop.
  2. **Ledger bypass protection on INSERT and UPDATE:** `product_variants.stock_qty` is omitted from BOTH `INSERT` and `UPDATE` column grants and guarded by `BEFORE INSERT OR UPDATE` trigger `enforce_variant_stock_ledger()` (opening stock must always enter via `stock_movements`). `stock_batches` is `SELECT`-only for `authenticated` and guarded by `enforce_stock_batch_ledger()` so batches are written only inside authorized stock RPCs.
  3. **Audit forgery prevention on INSERT:** Reusable `BEFORE INSERT` triggers `enforce_insert_created_by()` (overwrites `NEW.created_by := auth.uid()` whenever `auth.uid() IS NOT NULL`) and `enforce_insert_not_deleted()` (forces `NEW.deleted_at := NULL; NEW.deleted_by := NULL;`) are attached to every Stage 2 table and MUST be attached to every future table.
  4. **Manual stock adjustment guards (`adjust_stock`):** Blocks manual negative adjustments that would drop `stock_qty` below zero, and when `products.track_serials = true`, requires whole-number quantity and an exact match between serial count and added quantity.
- **Reason:** Eliminates cross-tenant relational corruption, stock ledger spoofing, fake audit attribution, and invalid serial/negative manual adjustments directly inside PostgreSQL.

### D-019: Permanent Staff Deletion with History Preservation (`0004_staff_delete_and_fixes.sql` + `delete-staff`)

- **Context:** The owner needs the ability to permanently delete a staff account (owner `aal2` only, confirmed by typing the staff username) while never losing historical attribution if that staff member already created records.
- **Decision:**
  - Dropped `ON DELETE CASCADE` on `public.profiles(id) -> auth.users(id)` and repointed `created_by` / `deleted_by` foreign keys on all Stage 1 and Stage 2 tables from `auth.users(id)` to `public.profiles(id) ON DELETE SET NULL`.
  - Added `service_role`-only function `public.prepare_staff_permanent_delete(p_user_id, p_owner_id)` (revoked from `PUBLIC`, `anon`, and `authenticated` — adds **zero** Security Advisor warnings) and new `delete-staff` Edge Function (guarded by `requireOwnerAal2`, refusing `role = 'owner'`, requiring exact `confirm_username` match):
    - If staff has **no** business/audit records: hard-deletes `shop_members`, `profiles`, and `auth.users`.
    - If staff **has** records: removes `shop_members`, permanently deletes `auth.users` login, renames `username` to `deleted_<id_prefix>` so the original username is immediately reusable, marks `full_name = '<Name> (deleted)'`, clears phone/PIN, sets `is_active = false` and `deleted_at = now()`.
  - **Rule for all future stages:** Every new table's `created_by` and `deleted_by` columns MUST reference `public.profiles(id) ON DELETE SET NULL` (and `prepare_staff_permanent_delete` will be extended in later stages to include sales/purchases/expenses tables before hard-deleting).
- **Reason:** Guarantees zero orphaned foreign keys, immediate username reuse, permanent login removal, and intact historical records.

### D-020: Strict `Asia/Dhaka` Date Policy Across All Exports, Labels, Filenames, and Filters

- **Context:** JavaScript `Date.toISOString()` uses UTC, which showed the previous calendar day between 12:00 AM and 6:00 AM Bangladesh time (`UTC+6`).
- **Decision:** Added `getDhakaISODate()` and `getDhakaCompactDate()` in `src/lib/format.ts` using `Intl.DateTimeFormat` locked to `Asia/Dhaka`. Every export filename, barcode date, report date, receipt, label, and ledger timestamp MUST use these helpers and NEVER `.toISOString().slice(0, 10)`.
- **Reason:** Ensures Bangladesh local dates are always accurate 24/7 regardless of device timezone or time of day.

---

## Stage 3 — Purchases & Stock Control

### D-021: Duplicate Product Guard (`products_unique_name_brand_idx`)

- **Context:** Prevent accidental duplicate entries of the same product inside a shop while still allowing the same product name under a different brand.
- **Decision:** Added partial unique index `products_unique_name_brand_idx` on `public.products (shop_id, lower(trim(name)), COALESCE(brand_id, '00000000-0000-0000-0000-000000000000'::uuid)) WHERE deleted_at IS NULL` in `0005_stage3_purchases_and_stock.sql`, paired with a live UI warning banner in `ProductFormDialog` offering a one-click **"Open existing product"** button (English & Bangla).
- **Reason:** Enforces uniqueness at both database and UI levels without blocking multi-brand products or soft-deleted items.

### D-022: Stage 3 Database-Level Cashier Isolation, Ledger-Only Supplier Balance & Server-Calculated Totals

- **Context:** Buying prices, supplier accounts, purchase dues, damages, stock counts, and inter-shop transfers are sensitive business/cost data that cashiers must never read or modify, and money/stock totals must never be trusted from the browser.
- **Decision:**
  - All 12 Stage 3 tables enforce RLS restricting access strictly to `private.is_shop_manager_or_owner(shop_id)` (owner `aal2` or assigned shop manager), and `stock_transfers` / `stock_transfer_items` require `private.is_owner_aal2()` exclusively. Cashiers receive **0 rows** on every Stage 3 table and are rejected by every Stage 3 RPC.
  - `suppliers.balance` is omitted from client `INSERT`/`UPDATE` column grants AND guarded by `BEFORE INSERT OR UPDATE` trigger `enforce_supplier_balance_ledger()` so balances only change inside `receive_purchase`, `pay_supplier`, and `return_purchase`.
  - Financial, ledger, count, and transfer tables (`purchases`, `purchase_items`, `purchase_order_items`, `purchase_returns`, `supplier_payments`, `damages`, `stock_counts`, `stock_count_items`, `stock_transfers`, `stock_transfer_items`) are `SELECT`-only for `authenticated` — all writes execute strictly through atomic PostgreSQL RPCs.
  - Sequential per-shop document numbers (`PO-BK-0001`, `PUR-BK-0001`, `PR-BK-0001`, `SC-BK-0001`, `TRF-BK-0001`) are generated atomically by internal helper `private.next_shop_doc_number()` (lives in `private` schema, never exposed to PostgREST).
  - Updated `service_role`-only `prepare_staff_permanent_delete` to check all Stage 3 tables before hard-deleting staff.
- **Reason:** Guarantees airtight financial integrity, stock ledger consistency, and complete cashier cost/supplier isolation.

### D-023: Stage 3 Intentional `public` RPCs (Expected Security Advisor Warnings)

- **Context:** In addition to the 12 intentional `public` RPCs from Stages 1–2 (`D-013`, `D-016`), `0005_stage3_purchases_and_stock.sql` adds 8 intentional `public` `SECURITY DEFINER` RPCs (all with `SET search_path = ''`, revoked from `PUBLIC`/`anon`, granted only to `authenticated`):
  1. `public.create_purchase_order(p_payload jsonb)` — requires `private.is_shop_manager_or_owner(shop_id)`.
  2. `public.receive_purchase(p_payload jsonb)` — requires `private.is_shop_manager_or_owner(shop_id)`; if `purchase_order_id` is supplied, locks and verifies the PO belongs to the same shop & supplier and is neither `cancelled` nor already `received`; computes line totals, total, due, stock movements, buying cost, batches, serials, and initial payment atomically, automatically consuming any negative supplier credit balance.
  3. `public.pay_supplier(...)` — requires `private.is_shop_manager_or_owner(shop_id)`; blocks overpayment (`balance <= 0` or `amount > balance`).
  4. `public.return_purchase(...)` — requires `private.is_shop_manager_or_owner(shop_id)`; NEVER trusts client unit cost (uses `purchase_items.unit_cost` when `p_purchase_id` is given — verifying same shop, same supplier, variant membership, and cumulative returned qty ≤ purchased qty — or `variant_costs.buying_price` otherwise); deducts stock (blocking negative) and subtracts return value from `suppliers.balance` without clamping at 0 (negative balance = supplier owes us credit).
  5. `public.record_damage(...)` — requires `private.is_shop_manager_or_owner(shop_id)`; deducts stock and records authoritative buying cost loss.
  6. `public.apply_stock_count(p_payload jsonb)` — requires `private.is_shop_manager_or_owner(shop_id)`; computes expected vs counted on server and posts `stock_count` movements.
  7. `public.transfer_stock(...)` — requires `private.is_owner_aal2()` ONLY; atomically posts `transfer_out` and `transfer_in` across two distinct shops.
  8. `public.soft_delete_supplier(p_supplier_id uuid)` — requires `private.is_owner_aal2()` ONLY; refuses deletion while `balance <> 0` (either unpaid due or supplier credit).
- **Reason:** Expected Supabase Security Advisor result after `0005`: **0 errors** and **21 expected warnings** (1 Pro-only leaked password + 20 intentional `public` RPCs across Stages 1–3).

---

## Stage 4 — Selling (POS)

### D-024: Stage 4 POS Architecture, Authoritative Server-Side Pricing & COGS Isolation

- **Context:** Section 5.2 & 7.4 require all sale prices, offers, discounts, role discount caps, VAT, COGS snapshots, dues, credit limits, voucher redemptions, and loyalty points to be computed authoritatively inside PostgreSQL, with COGS (`sale_item_costs`) strictly hidden from cashiers and cashiers restricted to viewing ONLY their own sales of today (`Asia/Dhaka`).
- **Decision:**
  - Created shared `customers` directory + `customer_shop_balances` in `0006_stage4_selling_pos.sql` alongside `offers`, `gift_vouchers`, `sales`, `sale_items`, `sale_item_costs`, `sale_payments`, `held_bills`, `sale_returns`, `sale_return_items`, `exchanges`, `quotations`, and `quotation_items`, plus loyalty settings columns on `app_settings`.
  - Added 5 intentional `public` `SECURITY DEFINER` RPCs (`create_sale`, `return_sale`, `exchange_sale`, `create_quotation`, `create_gift_voucher` — all with `SET search_path = ''`, revoked from `PUBLIC`/`anon`, granted to `authenticated` only) plus `private.deduct_fefo_batches`.
  - `create_sale` enforces `client_uuid` idempotency, ignores client prices, auto-applies active seasonal offers, enforces role discount caps, deducts standard & combo component stock + FEFO batches + serials, snapshots COGS into restricted `sale_item_costs`, enforces customer credit limits (with owner `aal2` override), and supports offline negative-stock flagging (`needs_review = true`).
  - Expected Supabase Security Advisor warnings after `0006`: **0 errors, 26 expected warnings** (1 Pro-only leaked password + 25 intentional `public` RPCs across Stages 1–4).

---

## Stage 5 — Customers & WhatsApp

### D-025: Stage 5 Due Collections, Installments (EMI), Loyalty & Free Click-to-Chat WhatsApp

- **Context:** Sections 7.5 & 7.6 require shared customer management across shops, per-shop & combined dues, customer statements, due collections, EMI schedules, loyalty configuration, and 100% free WhatsApp click-to-chat (`https://wa.me/...`) templates.
- **Decision:**
  - Added `customer_payments`, `loyalty_transactions`, `installment_plans`, `installments`, and seeded bilingual `whatsapp_templates` in `0007_stage5_customers_whatsapp.sql`.
  - Added 4 intentional `public` `SECURITY DEFINER` RPCs (`collect_customer_payment`, `create_installment_plan`, `pay_installment`, `soft_delete_customer`).
  - Expected Supabase Security Advisor warnings after `0007`: **0 errors, 30 expected warnings** (1 Pro-only leaked password + 29 intentional `public` RPCs across Stages 1–5).

---

## Stage 6 — Money

### D-026: Automatic Ledger Cashbook, Strict Manager Cashbook Exclusion & True Profit Math

- **Context:** Sections 7.7 and 11.2 require automatic cashbook posting from every payment/refund/expense/withdrawal, separate tracking of owner withdrawals from profit, locked daily closings with logged owner reopen, and strict isolation blocking both cashiers AND managers from `cash_accounts`, `cash_transactions`, and `owner_withdrawals`.
- **Decision:**
  - Created `expense_categories`, `expenses`, `cash_accounts`, `cash_transactions` (append-only), `owner_withdrawals`, and `daily_closings` in `0008_stage6_money.sql`.
  - Added automatic `AFTER INSERT` / `AFTER UPDATE` triggers on `sale_payments`, `customer_payments`, `supplier_payments`, and `sale_returns` calling `private.post_cash_entry(...)` so every real cash/bKash/Nagad/card/bank movement updates the cashbook automatically.
  - Added 6 intentional `public` `SECURITY DEFINER` RPCs (`record_expense`, `record_owner_withdrawal`, `transfer_cash_between_accounts`, `close_daily_cash`, `reopen_daily_closing`, `get_profit_summary`).
  - Expected Supabase Security Advisor warnings after `0008`: **0 errors, 36 expected warnings** (1 Pro-only leaked password + 35 intentional `public` RPCs across Stages 1–6).

---

## Stage 7 — Reports & Dashboard

### D-027: In-App Owner Daily Summary Banner (No Paid Push Notification Service)

- **Context:** Section 7.8 asks for an in-app "Daily summary" banner at the top of the owner's dashboard and marks web push notifications optional only if 100% free and reliable.
- **Decision:** Implemented the live **Owner Daily Summary** card at the top of `HomePage` (showing today's net sales, net profit, expenses, and low-stock count in `Asia/Dhaka` time) and skipped web push notifications to avoid unreliable iOS Safari push requirements and third-party notification services. All reports in `ReportsPage` use Recharts and export to both Excel (`ExcelJS`) and PDF (`jsPDF`). No new database migration was needed for Stage 7.

---

## Stage 8 — Offline & PWA

### D-028: Role-Scoped Dexie IndexedDB Cache, Idempotent Outbox Sync & Full Logout Wipe

- **Context:** Section 8 requires installable PWA support, offline POS selling with automatic idempotent sync via `client_uuid`, zero sensitive cost data cached for cashiers, friendly offline notices on internet-only screens, and complete IndexedDB deletion on sign-out or deactivation.
- **Decision:**
  - Configured `vite-plugin-pwa` (Workbox `autoUpdate`, `maximumFileSizeToCacheInBytes: 4 MB`, SVG standard + maskable app icons, `worker-src 'self'` CSP header).
  - Created `src/lib/offlineDb.ts` (Dexie `furious_axelon_offline_v1`) caching only `PosProductOption` (explicitly excluding buying/cost prices), customers, active offers, and queued `pendingSales`.
  - Created `src/lib/offlineSync.ts` with a module-level concurrency mutex (`globalSyncInFlight`) that automatically replays queued sales via `createSaleRpc({ ..., isOfflineSync: true })` on reconnect (leveraging `client_uuid` idempotency and server-side `needs_review` negative-stock flagging) and supports manual Sync Now / Discard.
  - Wired `void wipeOfflineDatabase()` inside `AuthProvider.resetAuthState()` so Sign Out, Sign Out All Devices, 12-hour session expiration, and deactivated account detection always wipe IndexedDB completely. No new database migration was needed for Stage 8.

---

## Stage 9 — Extras

### D-029: Stage 9 Public Online Catalog (`anon` Single-RPC Boundary), Bike Repairs, Warranty & Recycle Bin

- **Context:** Sections 5.3 rule 7, 7.9, 7.10, 7.13, 7.14, and 11.2 rule 5 require a toggleable public catalog accessible without login while keeping every business table 100% locked against `anon`, plus bike repair jobs deducting parts from stock, warranty claims, owner recycle bin, and full owner backup.
- **Decision:**
  - Created `0009_stage9_extras.sql` with `repair_jobs`, `repair_job_parts`, `warranty_claims` (all `SELECT`-only for `authenticated`, composite cross-shop FKs, audit/created_by/soft-delete triggers) and 9 intentional `public` `SECURITY DEFINER` RPCs (`create_repair_job`, `add_repair_job_part`, `update_repair_job`, `create_warranty_claim`, `update_warranty_claim`, `get_public_catalog`, `restore_supplier`, `restore_customer`, `permanently_delete_soft_deleted`).
  - Granted `USAGE ON SCHEMA public TO anon` and `EXECUTE` to `anon` on **ONLY** `public.get_public_catalog(text)` (NEVER `PUBLIC`, and still **ZERO** table privileges for `anon`!). `get_public_catalog` returns strictly public showcase fields (`name`, `description`, `photo_url`, `retail_price`, `in_stock` boolean) only when `shops.catalog_enabled = true`, exposing ZERO buying/cost prices, ZERO exact stock quantities, and ZERO customer/sale/staff data.
  - Updated `01_verify_rls.sql` to enforce that `anon` can execute ONLY `public.get_public_catalog`, `PUBLIC` executes ZERO functions, and `anon` has ZERO table grants.
  - Expected Supabase Security Advisor warnings after `0009`: **0 errors, 45 expected warnings** (1 Pro-only leaked password + 44 intentional `public` RPCs across Stages 1–9).

---

## Pre-Apply Security Hardening (`0005`–`0008`)

### D-030: Business Date Backdating Controls, Closed-Day Lock & Mandatory Offline Sync Review

- **Context:** Final security audit before applying `0005`–`0009` identified three financial integrity rules that must be enforced strictly inside PostgreSQL:
  1. **Business date enforcement (`private.validate_business_date` in `0005`):** Cashiers and managers may ONLY post entries with today's `Asia/Dhaka` date (except validated offline-synced sales within the last 3 days). Owner (`aal2`) may backdate entries. **Nobody** may set future business dates on purchases, sales, returns, payments, damages, transfers, expenses, withdrawals, or daily closings.
  2. **Closed-day transaction lock (`private.assert_day_not_closed` + `BEFORE INSERT`/`UPDATE` triggers in `0008`):** Once a shop's `daily_closings` row for a date has `status = 'closed'`, **nobody** (not even the owner) may post a sale, payment, refund, installment payment, expense, withdrawal, or cashbook transfer on that date until the owner explicitly reopens the day via `reopen_daily_closing`.
  3. **Offline sync timestamp validation & mandatory review (`create_sale` + `mark_sale_reviewed` in `0006`):** `is_offline_sync = true` is accepted ONLY when `offline_created_at` is present, strictly earlier than server `now()`, and within the last 3 days. Such sales keep their original `Asia/Dhaka` date and are **always** flagged `needs_review = true`, surfaced on the Dashboard's owner/manager **Needs Review** card with one-tap `mark_sale_reviewed`.
- **Reason:** Prevents staff backdating/future-dating, guarantees closed days remain immutable financial snapshots, and ensures offline-synced sales can never spoof timestamps or escape owner/manager review. Updated Security Advisor expected count after `0009`: **0 errors, 46 expected warnings** (1 Pro-only leaked password + 45 intentional `public` RPCs including `public.mark_sale_reviewed`).

---

## Live SQL Apply Fixes & Mandatory SQL Execution Testing Rule (`0010`–`0012`)

### D-031: Live Migration Fixes (`0010`–`0012`) & Mandatory Real Execution Testing for All Future SQL Functions

- **Context:** While applying `0005`–`0009` and executing all SQL tests (`01`–`10`) against live PostgreSQL in Supabase, three runtime PL/pgSQL bugs and one `RAISE` placeholder bug were caught and fixed via new migrations (without editing already-applied migrations):
  1. `0010_fix_create_sale_records.sql` (`9ffef0d`): `create_sale` previously read fields on unassigned `v_offer` / `v_voucher` `RECORD` variables when no offer/voucher matched, causing every sale without an offer or voucher to fail. Fixed by tracking explicit IDs/flags instead of reading unassigned `RECORD` fields.
  2. `0011_fix_close_daily_cash.sql` (`442a735`): `close_daily_cash` checked `IF FOUND` after querying `cash_accounts` instead of after querying `daily_closings`, so new daily closings were never inserted. Fixed with an explicit `v_existing_id` check.
  3. `0012_fix_repair_warranty_doc_numbers.sql` (`84d2133`): `create_repair_job` and `create_warranty_claim` called `private.next_shop_doc_number` with 2 arguments instead of 3 (`shop_id, doc_type, prefix`). Fixed to use the 3-argument signature.
  4. Also fixed the `RAISE` placeholder count in `0006_stage4_selling_pos.sql` (`f1c1303`) and test script variable/return types in `07` (`4892e59`) and `10` (`2f3cc4b`).
- **Status:** Migrations `0001`–`0012` are all applied in Supabase, all SQL security tests `01`–`10` pass, and Supabase Security Advisor reports **0 errors**.
- **Rule for ALL future work:** **Every new or modified SQL function MUST be validated by actually executing it in a live/local test before it is considered done** — static SQL review alone is not sufficient.

---

## Round 3 Fixes & Production Polish (`0013`)

### D-032: FIFO Due Allocation, One-Time Opening Balances, No-Negative Cashbook Guard & Automated Quality Gates

- **Context:** Final owner testing confirmed core flows work end-to-end and surfaced 8 targeted Round 3 improvements (customer due badges + Has Due filter, FIFO due allocation + historical reconciliation, one-time opening balances, no-negative cashbook guard with logged owner override, searchable/quick-add customer picker in Repair Jobs, human-readable EN/BN Audit Log with actor names, automated i18n key coverage check, and strict responsive layout across `320px`–`1280px`), plus 3 moderate npm Dependabot advisories (`glob`, `minimatch`, `uuid`).
- **Decision:**
  - Created `supabase/migrations/0013_round3_fixes.sql` (without touching applied `0001`–`0012`) and `supabase/tests/11_test_round3_fixes.sql` (which executes every new and modified SQL function in an isolated rolled-back temporary shop):
    1. Added `'opening_balance'` to `cash_transactions_type_valid` and added owner-only (`aal2`) one-time RPC `public.set_account_opening_balance(uuid, uuid, numeric, text)`.
    2. Updated `public.apply_cash_transaction_ledger()` to block any outflow taking a cashbook account below zero with `"Not enough money in <account> (৳X available). Pay from another account?"`, unless `app.allow_negative_cash_override = 'true' AND private.is_owner_aal2()`, in which case an explicit override record is inserted into `public.audit_log`. Wired optional `allow_negative_override` across `record_expense`, `record_owner_withdrawal`, `transfer_cash_between_accounts`, `pay_supplier`, `receive_purchase`, `return_sale`, and `exchange_sale` (and dropped replaced signatures cleanly so no stale overloads remain).
    3. Updated `public.collect_customer_payment(...)` to allocate general due payments automatically across the customer's oldest unpaid invoices first (FIFO), updating `sales.paid_amount` and `sales.due_amount`, and ran a one-time idempotent reconciliation DO block so existing historical due payments (such as Rahim's `INV-BK-0002`) match invoice `due_amount`.
  - Resolved all 3 moderate Dependabot npm advisories safely using targeted `package.json` `overrides` (`workbox-build` → `glob@^14.0.2`, `minimatch@^11.0.9`; `exceljs` → `uuid@^11.1.1`) verified with `npm audit` (`0 vulnerabilities`), a real ExcelJS `.xlsx` round-trip unit test (`src/features/products/excel.test.ts`), and full Vite PWA build.
  - Added automated source-scanning i18n test (`src/locales/i18n.test.ts`) failing if any `t('...')` key in `src/` is missing from `en.json` or `bn.json`, and automated Playwright responsive overflow tests (`tests/e2e/smoke.spec.ts`) checking `320px`, `360px`, `390px`, `412px`, `768px`, and `1280px` in both English and বাংলা.
  - Expected Supabase Security Advisor count after `0013`: **0 errors, 47 expected warnings** (1 Pro-only leaked password + 46 intentional `public` RPCs including `public.set_account_opening_balance`).

---

## Owner Settings Hub — Lists & Templates (`0014`–`0015`)

### D-033: Owner-Only Lists & Templates Hub, Safe In-Use Delete Guard, Full Shop Editing & Polish

- **Context:** Following `0014_fix_negative_cash_guard.sql` (NULL-safe `COALESCE` fix on `apply_cash_transaction_ledger`), the owner requested a dedicated **Lists & Templates** settings hub (owner `aal2` only) for Units, Custom Fields, Expense Categories, and WhatsApp Templates with in-use delete protection + Deactivate fallback, full shop editing (including invoice prefix & logo upload), plain-language cashbook `tx_type` labels, and polished Audit Log (deduplicated intermediate `sale_returns` rows + clear stock change descriptions).
- **Decision:**
  - Created `supabase/migrations/0015_owner_lists_and_templates.sql` (never editing applied `0001`–`0014`) and `supabase/tests/12_test_owner_lists_templates.sql`:
    1. Restricted INSERT/UPDATE RLS policies on `units` and `expense_categories` to `private.is_owner_aal2()` ONLY (matching `custom_field_definitions` and `whatsapp_templates`, so managers and cashiers cannot modify any of these lists).
    2. Added `is_active` and flexible `template_key` format + owner `INSERT` policy/grant to `whatsapp_templates`.
    3. Added two owner-only (`aal2`) `SECURITY DEFINER SET search_path = ''` RPCs: `public.delete_owner_list_item(p_kind, p_id)` (blocks deletion with exact in-use counts or built-in template notice; permanently deletes unused items) and `public.get_owner_list_usage_counts(p_shop_id)` (returns live per-item usage counts).
  - Deactivated units, custom fields, expense categories, and WhatsApp templates are hidden from new entries while historical records remain intact and editable.
  - Expected Supabase Security Advisor count after `0015`: **0 errors, 49 expected warnings** (1 Pro-only leaked password + 48 intentional `public` RPCs).

---

## Owner Account Self-Service (Change Email & Forgot/Reset Password)

### D-034: Native Supabase Auth Owner Email Change & MFA-Aware Password Recovery

- **Context:** The store owner ("admin") needs to be able to change their login email and reset their password if forgotten, without weakening MFA (`aal2`) or adding unnecessary privileged endpoints.
- **Decision:**
  - Enabled `detectSessionInUrl: true` in `src/lib/supabase.ts` and added URL callback / `PASSWORD_RECOVERY` / `token_hash` handling in `AuthProvider.tsx` (also refreshing `fa_session_started_at` on recovery so stale 12h timestamps never drop a fresh recovery session).
  - Added a **Forgot password?** flow on `LoginPage.tsx` (Turnstile-protected, rejects `@staff.internal`, neutral anti-enumeration notice, redirects to `/reset-password`).
  - Added `ResetPasswordPage.tsx` and MFA-aware routing in `AppRoutes.tsx`: when the owner opens the recovery link, they verify their TOTP 2FA code first (`MfaGatePage recoveryMode`) to reach `aal2`, then set a new strong password via `supabase.auth.updateUser({ password })`.
  - Added `OwnerAccountCard.tsx` (owner-only in `SecuritySettingsPage.tsx`) allowing the owner to change their login email via `supabase.auth.updateUser({ email }, { emailRedirectTo })` (with pending confirmation banner & `@staff.internal` guard) and update their password directly while logged in.
  - Zero new database migrations or Edge Functions needed; requires `https://furious-axelon.vercel.app/**` (and `http://localhost:5173/**` for local dev) in **Supabase Dashboard → Authentication → URL Configuration → Redirect URLs**.

### D-009: Immediate Session Revocation on Staff Deactivation / Password Reset

- **Context:** Section 5.1 rule 7 requires deactivated staff to be signed out immediately and blocked from logging in.
- **Decision:** `deactivate-staff` sets `profiles.is_active = false` (enforced by RLS on every query and checked on app load), bans the user in Supabase Auth (`ban_duration: '876000h'`), and calls a `service_role`-only SQL helper `public.revoke_user_sessions(uuid)` to remove active rows from `auth.sessions`. `reset-staff-password` also revokes existing sessions.
- **Reason:** Guarantees immediate lockout across all devices without needing the staff member's JWT.

### D-010: App Auto-Lock PIN Storage & Verification

- **Context:** Section 5.1 rule 8 requires 10-minute inactivity auto-lock unlockable with a 4–6 digit PIN or password, and full sign-out after 12 hours.
- **Decision:** Store the PIN hashed with bcrypt (`extensions.crypt` + `extensions.gen_salt('bf', 10)`) in `profiles.app_pin_hash` (excluded from `audit_log` and excluded from `SELECT` grants). Users set and verify their PIN exclusively through `set_app_pin` and `verify_app_pin` RPCs.
- **Reason:** PINs never travel back to the browser and cannot be read from logs or API responses.
