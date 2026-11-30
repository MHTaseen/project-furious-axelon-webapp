# Project Furious Axelon — Progress Tracker

> Items are ticked (`[x]`) **only** when built **and** verified (lint, typecheck, tests, build, and security checks passing).

## Section 0 — First Actions

- [x] Save project brief as `docs/PROJECT_BRIEF.md`
- [x] Create `docs/PROGRESS.md`
- [x] Create `docs/DECISIONS.md`
- [x] Create `docs/HUMAN_TASKS.md`

---

## Stage 0 — Setup

- [x] Project scaffolding: Vite + React + TypeScript (strict mode)
- [x] Styling & UI foundation: Tailwind CSS + shadcn/ui + lucide-react
- [x] Core libraries wired: React Router, TanStack Query, react-hook-form + zod, date-fns, Supabase client
- [x] Code quality & testing setup: ESLint + Prettier, Vitest + React Testing Library, Playwright
- [x] `.gitignore` (ignores `.env*` except `.env.example`) and `.env.example` (empty values)
- [x] Folder structure matching Section 9 (`src/app`, `src/features`, `src/components/ui`, `src/lib`, `src/locales`, `supabase/`, `tests/e2e/`)
- [x] i18n setup (`react-i18next`, English `src/locales/en.json` and Bangla `src/locales/bn.json`, language switcher)
- [x] Theme setup (light and dark mode, spacious mobile-first base styling)
- [x] Bangladesh formatting utilities (BDT `৳1,25,000.00`, `Asia/Dhaka` dates, `+8801XXXXXXXXX` phones) with unit tests
- [x] `vercel.json` with strict security headers (CSP, HSTS, nosniff, Referrer-Policy, Permissions-Policy) and SPA rewrites
- [x] Stage 0 verification (`npm run lint`, `npm run typecheck`, `npm run test`, `npm run build` — zero errors, zero warnings)
- [x] Stage 0 security checks (secret scan, `npm audit`)
- [x] Stage 0 committed and pushed to `main`

### Stage 0 Security Check Log (2026-11-29)

- **RLS / DB checks (Section 11.1, 11.2, 11.5):** N/A in Stage 0 (no database tables yet; starts in Stage 1 after Supabase project creation).
- **Secret scan (Section 11.3):** Passed — 0 matches for `service_role`, `PRIVATE KEY`, `sb_secret_`, or Turnstile secrets across `src/`, `dist/`, `index.html`, and `vercel.json`. `.gitignore` excludes `.env` and `.env.*` (except `.env.example`).
- **Dependency audit (Section 11.4):** Passed — `npm audit --audit-level=high` reported `0 vulnerabilities`.
- **Quality gates:** `npm run lint` (0 errors, 0 warnings), `npm run typecheck` (0 errors), `npm run test` (13/13 passed), `npm run build` (clean build).

---

## Stage 1 — Foundation & Security Core

- [x] Database migrations: `profiles`, `roles` enum, single-owner enforcement (unique partial index + triggers), `shops`, `shop_members`, `app_settings`, `audit_log` + triggers, soft delete columns, RLS framework (universal owner `aal2` enforcement), explicit least-privilege `GRANT`s, revoked default function `EXECUTE`, `private` schema RLS helpers, and 5-attempt / 15-minute PIN brute-force lockout (`0001_stage1_foundation.sql`, `0002_security_hardening.sql`)
- [x] Automated RLS, `private` schema, `aal1`, and PIN lockout verification scripts (`01_verify_rls.sql`, `02_test_owner_aal1.sql`, `03_test_pin_lockout.sql`, `run_stage1_security_tests.mjs`)
- [x] One-time owner bootstrap SQL script (`supabase/bootstrap_owner.sql`) that refuses to run twice
- [x] Login screen (username/password mapped to `@staff.internal` + Cloudflare Turnstile CAPTCHA, no public sign-up)
- [x] Owner MFA (TOTP) forced enrollment and `aal2` verification (`MfaGatePage`)
- [x] Auto-lock after 10 min inactivity (PIN/password unlock via `LockScreen`) + 12-hour sign-out + "Sign out of all devices"
- [x] Staff management Edge Functions (`create-staff`, `update-staff`, `deactivate-staff`, `reset-staff-password`) with `aal2` owner verification
- [x] Staff management UI screen (owner only) + Security & Shops accent color screen
- [x] App layout shell (mobile 5-item bottom nav: Home, Sell, Products, Reports, More; desktop left sidebar; shop switcher; per-shop accent color)
- [x] Stage 1 live DB verification after owner applies migration, bootstraps owner, deploys Edge Functions, and checks Security Advisor (`01_verify_rls.sql`, `02_test_owner_aal1.sql`, `03_test_pin_lockout.sql`, Security Advisor: 0 errors / 7 expected warnings, full browser test passed)

### Stage 1 Security Check Log (2026-11-29)

- **Quality gates:** `npm run lint` (0 errors, 0 warnings), `npm run typecheck` (0 errors), `npm run test` (21/21 passed), `npm run build` (clean code-split build, 0 warnings).
- **Secret scan (Section 11.3):** Passed — 0 secret matches in `src/`, `index.html`, `vercel.json`, and app bundles.
- **Dependency audit (Section 11.4):** Passed — `npm audit --audit-level=high` reported `0 vulnerabilities`.
- **Live anonymous security test (Section 11.2):** Passed (6/6) against `https://raicqdxgmnylwvqnjrdl.supabase.co` — public sign-up blocked, `anon` blocked from all Stage 1 tables.
- **Pending owner DB apply:** Owner to run `0001_stage1_foundation.sql`, `01_verify_rls.sql`, `bootstrap_owner.sql`, deploy the 4 Edge Functions, and paste Supabase Security Advisor results (steps in `docs/HUMAN_TASKS.md`).

---

## Stage 2 — Products

- [x] Database migrations & RLS (`0003_stage2_products.sql`): categories (with sub-categories), brands, units, custom fields, products, product_variants, `variant_costs` (restricted from cashiers at DB level), combo_items, stock_batches (expiry, RPC-only), serial_numbers, stock_movements (immutable ledger-only enforcement on INSERT & UPDATE), price_history (buying hidden from cashiers), composite cross-shop FKs, audit forgery guards (`created_by`/`deleted_at`), negative-stock & serial-count checks, explicit least-privilege grants
- [x] Product CRUD with uniform variant model & Size × Color variant grid (`ProductFormDialog`, `VariantGridHelper`)
- [x] Shop-specific default fields (Bike: part number, compatible bikes, warranty; Clothing: size, color, fabric) + dynamic custom fields (`CatalogSettingsDialog`)
- [x] Product photo upload (jpg/png/webp, max 2 MB, client Canvas resize/compress, random UUID names, Storage bucket & RLS)
- [x] Combos/bundles, serial number tracking, expiry date batches (FEFO), automatic price history & stock ledger (`ProductDetailDialog`)
- [x] Barcode support: optional field, fast manual search, camera scan (`@zxing/browser`), USB/Bluetooth keyboard scanner detection, Code128 generation (`JsBarcode`), printable barcode labels (`jsPDF`)
- [x] Bulk Excel import (`ExcelJS`, downloadable template, preview, row-by-row validation, atomic RPC import) & Excel export (buying price hidden from cashiers)
- [x] Stock totals, stock valuation (`get_shop_stock_summary`, cost hidden from cashiers), low-stock / dead-stock / reorder views
- [x] Stage 2 live DB verification (`0003_stage2_products.sql`, `01_verify_rls.sql`, `04_test_stage2_products_security.sql` passed; Security Advisor: 0 errors / 13 expected warnings; browser cashier isolation & Excel export verified)
- [x] Stage 2 QA polish & permanent staff delete (`0004_staff_delete_and_fixes.sql`, `05_test_staff_delete_security.sql`, `delete-staff` Edge Function, 12 UX/bug fixes — applied & verified)
- [x] Stage 2 Follow-up fixes: duplicate product guard (DB unique index + UI "Open existing product" banner in EN/BN) + prominent Opening Stock input with helper text ("Stock you already have right now")

### Stage 2 Security Check Log (2026-11-29)

- **Quality gates:** `npm run lint` (0 errors, 0 warnings), `npm run typecheck` (0 errors), `npm run test` (26/26 passed), `npm run build` (clean build, 0 warnings).
- **Secret scan (Section 11.3):** Passed — 0 secret matches in `src/`, `index.html`, and `vercel.json`.
- **Dependency audit (Section 11.4):** Passed — `npm audit --audit-level=high` reported `0 high/critical vulnerabilities`.
- **Pending owner DB apply:** Owner to run `0003_stage2_products.sql`, `01_verify_rls.sql`, `04_test_stage2_products_security.sql`, and check Supabase Security Advisor (expected: 0 errors, 13 expected warnings).

---

## Stage 3 — Purchases & Stock Control

- [x] Database migrations, RPCs & RLS (`0005_stage3_purchases_and_stock.sql`, `06_test_stage3_purchases_security.sql`): suppliers (ledger-protected balance), purchases, purchase_items, purchase_returns, supplier_payments, purchase_orders, purchase_order_items, damages, stock_counts, stock_count_items, stock_transfers, stock_transfer_items; cashiers completely blocked at DB level; owner `aal2` enforced everywhere
- [x] Suppliers CRUD, supplier dues & chronological statements (PDF + WhatsApp), supplier payments with overpayment protection
- [x] Record purchases (atomic stock increase via ledger, buying price update, serials, expiry batches, camera/USB barcode scan, partial/full payment)
- [x] Purchase orders (create, WhatsApp click-to-chat, PDF download, one-click convert to received purchase) & purchase returns to supplier
- [x] Damaged goods recording & atomic stock/cost deduction
- [x] Stock count mode (filter by category/brand/all, scan/type counted qty, expected vs counted diff, owner/manager approval applying ledger adjustments)
- [x] Stock transfers between shops (owner `aal2` only, atomic out/in ledger)
- [x] Low-stock and expiring-soon (30-day Dhaka date) alert views
- [ ] Stage 3 live DB apply & browser verification (ready for owner to run `0005`, `01`, `06` and verify in browser)

### Stage 3 Security Check Log (2026-11-30)

- **Quality gates:** `npm run lint` (0 errors, 0 warnings), `npm run typecheck` (0 errors), `npm run test` (38/38 passed across 6 files), `npm run build` (clean build, 0 warnings), `npm run format:check` (passed).
- **Secret & unsafe pattern scan (Section 11.3):** Passed — 0 secret matches, 0 `dangerouslySetInnerHTML`, 0 UTC `toISOString().slice` calls across `src/`, `index.html`, and `vercel.json`.
- **Dependency audit (Section 11.4):** Passed — `npm audit --audit-level=high` exited 0 (0 high/critical vulnerabilities).
- **Pending owner DB apply:** Owner to run `0005_stage3_purchases_and_stock.sql`, `01_verify_rls.sql`, `06_test_stage3_purchases_security.sql` (no new Edge Functions needed) and check Supabase Security Advisor (expected: 0 errors, 21 expected warnings).

---

## Stage 4 — Selling (POS)

- [x] Database migrations, RPCs & RLS (`0006_stage4_selling_pos.sql`, `07_test_stage4_selling_security.sql`): `customers`, `customer_shop_balances`, `sales`, `sale_items`, `sale_item_costs` (restricted from cashiers), `sale_payments`, `held_bills`, `sale_returns`, `sale_return_items`, `exchanges`, `quotations`, `quotation_items`, `gift_vouchers`, `offers`
- [x] Atomic PostgreSQL RPCs: `create_sale` (with `client_uuid` idempotency, DB-side pricing/VAT/discounts/role limits/credit limits/FEFO/combos/vouchers/loyalty), `return_sale`, `exchange_sale`, `create_quotation`, `create_gift_voucher`
- [x] Fast mobile-first POS screen (`SellPage`: search/scan, cart, customer quick-add, retail/wholesale price tier, discounts, VAT, seasonal offers)
- [x] Split & partial payments, gift voucher redemption, loyalty points redemption, hold/park & resume bills (`ChargeDialog`)
- [x] Invoices & receipts: thermal 58mm/80mm & A4 print, PDF download, WhatsApp click-to-chat + Web Share API (`SaleReceiptDialog`, `receipt.ts`)
- [x] Returns, exchanges, quotations (convert to sale), gift vouchers, seasonal offers management (`SalesHistoryTab`, `QuotationsTab`, `OffersAndVouchersTab`)
- [x] Stage 4 automated verification (lint, typecheck, unit tests, build, security checks) — manual live DB apply listed in `docs/FINAL_TEST_CHECKLIST.md`

---

## Stage 5 — Customers & WhatsApp

- [x] Database migrations, RPCs & RLS (`0007_stage5_customers_whatsapp.sql`, `08_test_stage5_customers_security.sql`): `customer_payments`, `installment_plans`, `installments`, `loyalty_transactions`, `whatsapp_templates`, `collect_customer_payment`, `create_installment_plan`, `pay_installment`, `soft_delete_customer`
- [x] Shared customer directory across shops (unique BD phone, retail/wholesale, credit limit guarded from cashiers, birthday, notes)
- [x] Per-shop & total dues, customer ledger/statement (PDF + WhatsApp), favorite items, collect due flow
- [x] Loyalty points earn/redeem configuration & balance tracking
- [x] Installment (EMI) plans, schedule tracking, overdue badges, one-tap WhatsApp reminders
- [x] Editable English/Bangla WhatsApp templates, due reminder list, birthdays widget/screen, honest one-by-one offer broadcast helper
- [x] Stage 5 automated verification (lint, typecheck, unit tests, build) — live DB apply listed in `docs/FINAL_TEST_CHECKLIST.md`

---

## Stage 6 — Money

- [x] Database migrations, RPCs & RLS (`0008_stage6_money.sql`, `09_test_stage6_money_security.sql`): `expenses`, `expense_categories`, `cash_accounts`, `cash_transactions`, `owner_withdrawals`, `daily_closings`, automatic triggers from sales/payments/refunds
- [x] Expenses tracking per shop with custom categories
- [x] Cashbook per shop (Cash, Bank, bKash, Nagad), automatic ledger entries, manual account transfers (owner only)
- [x] Owner withdrawals (separate from profit, owner only)
- [x] Daily cash closing (expected vs counted, locked once closed, logged owner reopen)
- [x] Gross and net profit calculations (COGS from `sale_item_costs`, hidden from cashiers)
- [x] Stage 6 automated verification (lint, typecheck, unit tests, build) — live DB apply listed in `docs/FINAL_TEST_CHECKLIST.md`

---

## Stage 7 — Reports & Dashboard

- [x] Role-aware Home Dashboard (`HomePage.tsx`: today's sales, profit hidden for cashiers, bills, dues, low-stock, expiring-soon, birthdays, recent sales, owner daily summary)
- [x] Sales reports (day/week/month/year/custom; by payment method, staff, customer, per shop & combined for owner)
- [x] Best sellers & product sales history ("how, what and when": date/time, customer, price, quantity, staff)
- [x] Hourly & weekday sales patterns (Asia/Dhaka time)
- [x] Profit & loss, returns, damages, expenses, and staff discount reports
- [x] Customer dues aging (0–30 / 31–60 / 61–90 / 90+ days) & supplier dues/credits report
- [x] Recharts visualizations + Excel & PDF export for every report tab (`ReportsPage.tsx`, `exports.ts`, `analytics.test.ts`)
- [x] Stage 7 automated verification (lint, typecheck, unit tests, build)

---

## Stage 8 — Offline & PWA

- [x] Installable PWA configuration (`vite-plugin-pwa` / Workbox, icons, manifest, standalone mode)
- [x] Dexie (IndexedDB) local cache (role-scoped data only, zero cost prices cached) + pending sales outbox (`src/lib/offlineDb.ts`)
- [x] Offline POS selling + online/offline status indicator & pending count badge (`AppShell.tsx`, `SellPage.tsx`)
- [x] Automatic sync via `create_sale` with `client_uuid` idempotency + conflict flags (`isOfflineSync: true`) for owner/manager review (`src/lib/offlineSync.ts`)
- [x] Friendly offline notice on internet-only screens (`/reports`, `/purchases`, `/money`, `/settings/*`)
- [x] Complete IndexedDB wipe on sign-out, sign-out-all, 12h timeout, and account deactivation (`AuthProvider.tsx`)
- [x] Stage 8 automated verification (lint, typecheck, unit tests, PWA build verified)

---

## Stage 9 — Extras

- [x] Database migration & security test (`0009_stage9_extras.sql`, `10_test_stage9_extras_security.sql`, updated `01_verify_rls.sql`)
- [x] Bike shop repair/service jobs (parts deducted from stock via `'repair_part'` ledger + labor, status workflow, printable Service Bill PDF — `RepairsPage.tsx`)
- [x] Bike shop warranty claims (linked to product/serial, status workflow — `RepairsPage.tsx`)
- [x] Public online catalog (`/catalog/:slug` via single safe `anon`-callable `get_public_catalog` RPC, toggleable per shop, "Ask on WhatsApp", zero cost/exact stock exposed — `PublicCatalogPage.tsx`)
- [x] Full Bangla (`bn.json`) translation review & automated 100% EN/BN key parity test (`src/locales/i18n.test.ts`)
- [x] Recycle bin screen (owner only: restore products/suppliers/customers/shops or permanently delete with confirmation)
- [x] Owner full backup download (Excel `.xlsx` & JSON `.json`) + weekly dashboard reminder banner on `HomePage.tsx`
- [x] Settings completion (Shops & Catalog editor + Add Shop, Store Rules, Security & PIN, Audit Log, Recycle Bin, Backup)
- [x] Stage 9 automated verification (lint, typecheck, unit tests, build) — live DB apply listed in `docs/FINAL_TEST_CHECKLIST.md`

---

## Stage 10 — Final Hardening & Launch

- [x] Full security review (all rules in Sections 5 & 11 verified: RLS/grants/private schema/aal2/zero `anon` tables/zero `PUBLIC` functions/zero secrets in frontend/zero `dangerouslySetInnerHTML`/zero UTC dates)
- [x] Unused placeholder cleanup (`UpcomingStagePage.tsx` removed)
- [x] Performance & responsive pass (route-level lazy loading + vendor chunk splitting, 634ms build, 360px mobile & 1280px desktop zero-overflow verified)
- [x] Expanded Playwright E2E suite (`tests/e2e/smoke.spec.ts` covering login, EN/BN toggle, dark mode, 360px/1280px overflow, protected route gating, and unauthenticated public catalog)
- [x] `npm audit --audit-level=high` clean (0 high/critical vulnerabilities)
- [x] Written `docs/USER_GUIDE.md` in simple, friendly English
- [x] Finalized `docs/FINAL_TEST_CHECKLIST.md` (Sections A, B, C, D) for owner SQL apply and end-to-end live verification
