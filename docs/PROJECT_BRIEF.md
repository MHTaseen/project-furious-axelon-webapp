# MASTER PROMPT — Project Furious Axelon (Store Management Web App)

> **To the AI agent reading this:** You are the lead engineer for this project. This entire message is the project brief. Read all of it before writing any code. Follow it exactly. Where something is unclear, choose the most secure and simplest option, and write your decision in `docs/DECISIONS.md`.

---

## 0. FIRST ACTIONS (do these before anything else)

1. Save this entire brief, unchanged, as `docs/PROJECT_BRIEF.md` in the repository. It is the single source of truth. Re-read it at the start of every new session.
2. Create `docs/PROGRESS.md` with a checklist of every stage and step in Section 12. Tick items only when they are built **and** verified.
3. Create `docs/DECISIONS.md` (log of technical decisions) and `docs/HUMAN_TASKS.md` (things only the owner can do, such as creating accounts or pasting keys).
4. Git repository: `https://github.com/MHTaseen/project-furious-axelon-webapp` (currently empty, branch `main`).

## 1. HOW YOU MUST WORK (rules for every session)

1. **Work one stage at a time** (Section 12). Never start the next stage until the current one passes all checks.
2. At the end of every stage:
   - Run: `npm run lint`, `npm run typecheck`, `npm run test`, `npm run build`. All must pass with **zero errors and zero warnings**.
   - Run the stage's security checks (Section 11).
   - Update `docs/PROGRESS.md`.
   - Commit with a clear message (e.g. `stage-2: products, variants, barcodes`) and push to `main`.
   - **Stop** and give the owner: (a) what was built, (b) a simple numbered checklist to test it in the browser, (c) any HUMAN_TASKS they must do. Then wait for the owner to reply **"continue"**.
3. When a new session starts, read `docs/PROJECT_BRIEF.md`, `docs/PROGRESS.md` and `docs/DECISIONS.md`, then continue from the first unticked item.
4. Never delete or rewrite working features to "simplify" them. Never remove a security rule to make something work. Fix the real cause.
5. Never invent requirements. Never skip requirements. If a requirement cannot be done for free, say so and propose the closest free option.
6. Write code that a non-programmer owner can maintain: clear names, small files (under ~300 lines), comments on business rules.
7. Never put any secret into the code, the repo, logs, or the chat. Only `.env.local` (git-ignored) and the hosting provider's environment settings hold keys.
8. Explain every human step to the owner in **very simple English**, one step at a time, with exactly where to click.

## 2. THE BUSINESS

- One owner, **two shops**:
  1. **Bike parts & accessories shop**
  2. **Clothing shop**
- More shops may be added later (must work without code changes).
- Location: Bangladesh. Currency: **BDT (৳)**, format `৳1,25,000.00` (South-Asian grouping). Timezone: **Asia/Dhaka**. Phone numbers: Bangladeshi format, stored as `+8801XXXXXXXXX`.
- Languages: **English and Bangla** (switchable, every screen).
- Payment methods: **Cash, bKash, Nagad, Card, Bank**.

## 3. TECH STACK (use exactly this; latest stable versions)

| Purpose | Tool |
|---|---|
| Frontend | **React + TypeScript (strict mode) + Vite** |
| Styling / UI | **Tailwind CSS + shadcn/ui**, icons: **lucide-react** |
| Routing | React Router |
| Server data | **TanStack Query** |
| Forms + validation | **react-hook-form + zod** (same zod schemas reused everywhere) |
| Backend, DB, auth, storage | **Supabase** (PostgreSQL, Auth, Storage, Edge Functions, RLS) — free plan |
| DB changes | SQL migration files in `supabase/migrations/` (numbered, never edited after applied) |
| Offline | **Dexie (IndexedDB)** for local cache + an **outbox** of pending sales; **vite-plugin-pwa** (Workbox) for the installable app |
| Charts | Recharts |
| Barcode scan (camera) | `@zxing/browser` (or another actively maintained library) |
| Barcode label generation | JsBarcode |
| PDF (invoices, reports, labels) | jsPDF + jspdf-autotable (or @react-pdf/renderer) |
| Excel import/export | **ExcelJS** (do NOT use the outdated `xlsx` npm package) |
| Dates | date-fns (with Asia/Dhaka) |
| i18n | react-i18next (all text in `src/locales/en.json` and `bn.json`; no hard-coded UI text) |
| Tests | Vitest + React Testing Library (unit), Playwright (end-to-end) |
| Code quality | ESLint + Prettier, `npm audit` |
| Hosting | **Vercel** (free), connected to the GitHub repo |
| Bot protection | **Cloudflare Turnstile** (free) via Supabase Auth CAPTCHA |

No paid services. No other backend. No Firebase.

## 4. DESIGN RULES — CLEAN AND SPACIOUS (very important to the owner)

- Lots of white space. Nothing crowded. Generous padding (minimum 16px on mobile, 24px+ on desktop).
- **One main task per screen.** Advanced options hidden behind "More", collapsible sections, or Settings.
- Large tap targets (min 44×44px). Large readable text (base 16px).
- Mobile first. Mobile: **bottom navigation with 5 items**: Home, Sell, Products, Reports, More. Desktop: a clean left sidebar.
- Soft neutral colors. Each shop has its own **accent color** (owner can change it), shown in the header so staff always know which shop they are in.
- **Light and dark mode.**
- Every list: search, filters (in a slide-out panel, not cluttering the screen), sorting, pagination or infinite scroll.
- Every form: clear labels, helpful errors in plain language, confirm before destructive actions.
- Empty states with a friendly message and one clear action button.
- Loading skeletons, never frozen screens. Toast messages for success/failure.
- Fully accessible (keyboard navigation, labels, contrast).
- Must look and work perfectly on: small Android phones (360px), iPhones (Safari), tablets, and desktop browsers (Chrome, Edge, Safari, Firefox).

## 5. SECURITY REQUIREMENTS (TOP PRIORITY — never weaken these)

The owner's reputation depends on this. Treat every rule as mandatory.

### 5.1 Accounts and the single owner
1. **Public sign-up is disabled** in Supabase Auth. Nobody can create an account from the website. There is no sign-up page.
2. There is **exactly ONE owner (admin) account, ever**. Enforce in the database, not only in the app:
   - `profiles.role` is an enum: `owner`, `manager`, `cashier`.
   - A **unique partial index** guarantees at most one row with `role = 'owner'`.
   - A trigger blocks: changing anyone's role to `owner`, changing the owner's role, deactivating or deleting the owner.
   - The owner account is created **once** by the owner in the Supabase dashboard, then promoted by a one-time SQL script (write it in `supabase/bootstrap_owner.sql`, with simple instructions in HUMAN_TASKS). After that, the script must refuse to run again.
3. **Staff accounts** (manager/cashier) are created **only by the owner**, through a Supabase **Edge Function** (`create-staff`) that:
   - verifies the caller is the owner with MFA (aal2),
   - refuses role `owner`,
   - uses the service-role key **only on the server**,
   - creates the user, the profile, and the shop assignment.
   Same pattern for `update-staff`, `deactivate-staff`, `reset-staff-password`.
4. Staff log in with a **username + password**. (Internally map username to a hidden email like `username@staff.internal`; staff never need a real email.)
5. **Owner must use 2-factor authentication (TOTP, e.g. Google Authenticator)**. The app forces MFA setup on first owner login. Owner-only actions require `aal2`, checked in RLS policies and Edge Functions.
6. Password rules: minimum 10 characters, enable Supabase leaked-password protection if available on the plan. CAPTCHA (Turnstile) on the login form. Use Supabase's built-in login rate limits.
7. Deactivated staff are signed out immediately and cannot log in (check `is_active` in RLS and on app load).
8. Sessions: app auto-locks after **10 minutes** of inactivity (re-enter a 4–6 digit app PIN or password); full sign-out after 12 hours. "Sign out of all devices" button for the owner.

### 5.2 Database (Row Level Security everywhere)
1. **RLS enabled on every table**, deny by default. No table without policies. Add an automated check that fails if any table in `public` has RLS disabled.
2. Users only see shops they are assigned to (`shop_members`). The owner sees all shops.
3. **Cost / buying prices and profit are hidden from cashiers at the database level**: keep cost data in separate tables (`variant_costs`, `sale_item_costs`, purchase tables) whose RLS allows only owner and manager (manager only for their shop). Never rely on hiding things in the UI alone.
4. **All money and stock changes happen inside PostgreSQL functions (RPC), never computed by the browser**:
   - `create_sale`, `return_sale`, `exchange_sale`, `collect_payment`, `receive_purchase`, `transfer_stock`, `apply_stock_count`, `adjust_stock`, etc.
   - Each runs in **one transaction** (all-or-nothing), recalculates prices/totals/discounts/VAT from the database (ignore prices sent by the client), checks permissions, checks credit limits and discount limits, writes the stock movement ledger, and writes the audit log.
   - Use `SECURITY DEFINER` only where needed, always with `SET search_path = ''` and fully-qualified names, and always check `auth.uid()` and role inside.
5. Stock quantity can **only** change through `stock_movements` (a ledger). Direct updates to stock columns are blocked by permissions/trigger.
6. **Audit log** (`audit_log`) written by database triggers on every insert/update/delete of important tables: who, what, when, old value, new value. Nobody (not even the owner through the app) can edit or delete audit rows.
7. **Recycle bin**: important records are soft-deleted (`deleted_at`, `deleted_by`). Managers/cashiers cannot delete at all. Only the owner can restore or permanently delete, with confirmation.
8. Constraints in the DB: quantities and prices `>= 0` where appropriate, unique barcodes per shop, unique invoice numbers per shop, foreign keys everywhere, `NOT NULL` where required. Use `numeric(14,2)` for money (never floating point) and `numeric(14,3)` for quantities (for meters/liters).
9. Idempotency: every sale has a client-generated `client_uuid` (unique) so an offline sale retried twice is never saved twice.

### 5.3 Frontend and hosting
1. Only the Supabase **URL and anon/publishable key** may be in the frontend. The **service-role/secret key must never** appear in frontend code, the repo, or Vercel's public env vars.
2. `.env.local`, `.env*` (except `.env.example`) in `.gitignore` from the very first commit. Provide `.env.example` with empty values.
3. Validate every input with zod on the client **and** validate again in the database/RPC.
4. Never use `dangerouslySetInnerHTML`. Escape everything. Sanitize text placed into PDFs and WhatsApp messages.
5. `vercel.json` security headers: strict **Content-Security-Policy** (self + Supabase + Turnstile only, `frame-ancestors 'none'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera allowed only for self).
6. File uploads (product photos): images only (jpg/png/webp), max 2 MB, resized/compressed in the browser, random file names, Storage policies allow upload only for owner/manager.
7. The **public catalog** page exposes only: product name, photo, selling price, size/color, and "In stock / Out of stock". It never exposes stock counts, cost prices, customers or anything else. Serve it through a dedicated database view or Edge Function with no access to other tables. Owner can turn the catalog on/off per shop.
8. Offline data on devices: only the data that user is allowed to see is cached. All local data (IndexedDB) is **wiped on sign-out** and when the account is deactivated.
9. Error messages to users never reveal technical details. Log technical errors safely (no personal data, no keys).
10. Dependencies: only well-known, maintained packages. Run `npm audit` each stage; fix high/critical issues. Enable GitHub Dependabot and secret scanning.

### 5.4 Backups
- Owner-only "Download full backup" button (exports all data to an Excel/JSON file).
- Weekly reminder on the owner dashboard to download a backup.
- Document in HUMAN_TASKS how to restore.

## 6. USER ROLES AND PERMISSIONS

| Action | Owner | Manager (own shop) | Cashier (own shop) |
|---|---|---|---|
| See both shops / combined reports | ✅ | ❌ | ❌ |
| Sell, create invoices, collect dues | ✅ | ✅ | ✅ |
| Give discount | ✅ any | ✅ up to limit set by owner | ✅ up to smaller limit set by owner |
| See buying price, profit, cost reports | ✅ | ✅ (own shop) | ❌ |
| Add/edit products, categories, brands | ✅ | ✅ | ❌ (view only) |
| Change selling prices | ✅ | ✅ | ❌ |
| Purchases, suppliers, stock count, transfers | ✅ | ✅ | ❌ |
| Expenses | ✅ | ✅ | ❌ |
| Cashbook, owner withdrawals | ✅ | ❌ | ❌ |
| Daily cash closing | ✅ | ✅ | ✅ (own drawer) |
| Delete / restore anything | ✅ | ❌ | ❌ |
| Staff accounts, settings, audit log, backups | ✅ | ❌ | ❌ |

Owner can adjust the manager/cashier discount limits in Settings.

## 7. FEATURES (build ALL of these)

### 7.1 Shops
- Two shops pre-configured (Bike Parts, Clothing); owner can add more.
- Per shop: name, type, address, phone, logo, accent color, invoice prefix (e.g. `BK-`, `CL-`), default VAT %, receipt footer text.
- Shop switcher in the header (owner); staff are locked to their assigned shop(s).

### 7.2 Products and stock
- Fields: name, category, brand, unit, description, photo(s), barcode, SKU, low-stock alert level, notes, active/inactive.
- **Prices per item**: buying price (hidden from cashiers), **retail** selling price, **wholesale** selling price.
- **Categories** (with sub-categories) and **brands** per shop; add new ones on the fly from the product form.
- **Units**: pieces, pairs, sets, dozens, meters, liters, kg, plus custom units. Decimal quantities allowed for meters/liters/kg.
- **Variants**: one product can have many variants (e.g. Size × Color). Each variant has its own stock, barcode, prices. Every product has at least one variant internally (keep the data model uniform).
- **Custom fields**: owner can define extra fields per shop with type: text, alphanumeric, number, decimal, date, yes/no, dropdown. Required or optional. They appear in the product form, list filters, and Excel import/export.
- **Clothing shop default fields**: size, color, fabric (as variant attributes).
- **Bike shop default fields**: part number, compatible bike models (multi-value, searchable, e.g. "Yamaha FZ", "Bajaj Pulsar 150"), warranty period (months).
- **Combos / bundles**: a sellable item made of other items (e.g. Helmet + Gloves); selling it reduces stock of each component.
- **Serial number tracking** (optional per product, e.g. batteries, helmets): record serials on purchase, pick serial on sale, search by serial.
- **Expiry dates** (optional per product): stock batches with expiry; alert before expiry (owner sets days); sell oldest-expiry first (FEFO).
- **Stock per product and total stock** (per shop and across shops), with total stock value at cost (owner/manager only) and at selling price.
- **Low-stock alerts**, **dead-stock report** (no sales in 30/60/90 days), **reorder suggestions** (based on average daily sales and current stock).
- **Price history** for each variant (buying, retail, wholesale), recorded automatically.
- **Barcodes**:
  - Barcode field is **optional**. Products without barcodes work perfectly.
  - **Manual way (default)**: find products by typing name, part number, brand, category, size/color — fast search with results as you type.
  - **Phone camera scanning** (button in Sell, Products, Purchases, Stock Count).
  - **USB/Bluetooth scanners** work automatically (they type like a keyboard): the search box in Sell/Stock Count detects a fast barcode entry + Enter and adds the item instantly.
  - **Generate barcodes** (Code128) for items without one, and **print barcode labels** (choose label size, quantity per item, show name + price).
- **Bulk import products from Excel** with a downloadable template, a preview screen, row-by-row error messages, and no partial imports on error. **Export** products to Excel.
- **Product photos** for quick recognition.

### 7.3 Purchases and suppliers
- Suppliers: name, phone, address, notes, balance.
- Record purchases (supplier, date, items, quantities, buying prices, serials, expiry, paid amount). Stock increases automatically.
- **Supplier dues**: what the owner owes each supplier; record payments to suppliers; supplier statement.
- **Purchase orders**: create, send to supplier via WhatsApp or PDF, then convert into a received purchase.
- **Purchase returns** to supplier.

### 7.4 Selling (Point of Sale) — must be FAST and simple
- Sell screen: search/scan box at top, cart in the middle, big totals and a big "Charge" button.
- Choose customer (optional; walk-in by default) — quick-add a new customer inline.
- **Price tier**: retail or wholesale (auto from customer type, can be changed by owner/manager).
- Per-line and whole-bill **discounts** (percent or fixed), limited by role.
- **VAT** per shop (can be 0).
- Active **seasonal offers** applied automatically and shown on the line.
- **Split payments** (e.g. part cash, part bKash), with reference number for bKash/Nagad/card/bank.
- **Partial payments**: unpaid amount automatically becomes customer due. Requires a selected customer. Blocked if it exceeds the customer's **credit limit** (owner can override).
- **Gift vouchers** and **loyalty points** can be redeemed as payment.
- **Hold/park a bill** and resume later.
- After sale: show receipt with options **Print** (thermal 58mm/80mm and A4), **Download PDF**, **Send on WhatsApp**.
- **Invoice numbers**: per shop, sequential, never duplicated, generated by the database.
- **Returns** (full/partial, refund method chosen, stock back, or mark as damaged) and **exchanges** (e.g. swap size/color; price difference charged or refunded).
- **Damaged goods**: record and remove from stock with reason.
- **Quotations/estimates**: create, share by WhatsApp/PDF, convert to sale later.
- **Installment (EMI) sales**: down payment, number of installments, due dates, amount each; track paid/overdue; reminders.

### 7.5 Customers and dues
- One customer list **shared across both shops**: name, phone (unique), email (optional), address, birthday, type (retail/wholesale), credit limit, notes, custom fields.
- Dues tracked **per shop and in total**. Customer ledger/statement (all purchases, payments, returns) — downloadable PDF and shareable on WhatsApp.
- **Collect due** screen (any payment method; can pay against specific invoices or general balance).
- **Loyalty points**: owner sets the earn rate (e.g. 1 point per ৳100) and redeem value; can turn off.
- **Customer purchase history** and favorite items.

### 7.6 WhatsApp (free method, the ONLY messaging method)
- Use WhatsApp click-to-chat links (`https://wa.me/8801XXXXXXXXX?text=...`, properly URL-encoded). The app prepares the message; the user taps once to open WhatsApp and send. No paid APIs, no SMS, no email sending.
- Message templates (editable by owner, English and Bangla) for: invoice/receipt, due reminder, installment reminder, offer announcement, birthday wish, quotation, purchase order to supplier, customer statement.
- **Due reminder screen**: list of customers with dues (sort by amount/age) with one-tap "Send reminder" per customer.
- **Birthdays screen/widget**: today's and upcoming birthdays with one-tap "Send wish".
- **Offer broadcast helper**: select customers (all / by shop / by type / by purchase history), then send one by one with a "Next" button. (Be honest in the UI that WhatsApp requires one tap per message.)
- Invoices sent on WhatsApp include a short summary message; offer the PDF to share via the phone's share sheet (Web Share API) where supported.

### 7.7 Money
- **Expenses**: category (rent, salary, electricity, transport, other + custom), amount, payment method, date, note, per shop.
- **Cashbook**: accounts per shop (Cash in hand, Bank, bKash, Nagad); running balance; every sale payment, due collection, expense, supplier payment, refund and withdrawal is recorded automatically; manual transfers between accounts.
- **Owner withdrawals**: money taken out for personal use (owner only), shown separately so profit stays correct.
- **Daily cash closing**: expected cash (calculated) vs counted cash (entered), difference highlighted, note, who closed. Cannot be edited after closing (owner can reopen with a reason, logged).
- **Profit**: gross profit (sales − cost of goods sold using buying price at time of sale), net profit (gross profit − expenses). Owner withdrawals are not expenses.

### 7.8 Reports and analysis (owner: per shop and combined; manager: own shop)
- Dashboard (home): today's sales, profit (hidden for cashiers), number of bills, dues outstanding, low-stock count, expiring-soon count, today's birthdays, recent sales — clean cards, not crowded.
- Sales reports: by day / week / month / year / custom range; by product, variant, category, brand, staff, payment method, customer.
- **Best sellers**: today, this month, this year, custom — by quantity and by revenue.
- **How, what and when** each product sold: product sales history with date/time, customer, price, quantity, payment method, staff.
- Hourly and weekday sales patterns (busiest times).
- Profit & loss report, expense report, cashbook report.
- Stock reports: current stock, stock value, low stock, dead stock, expiring items, stock movement history, stock count differences.
- Customer reports: top customers, dues aging (0–30, 31–60, 61–90, 90+ days), installment status.
- Supplier reports: purchases, supplier dues.
- Returns, damages, discounts given (by staff).
- Charts (Recharts) + tables. Every report exports to **Excel and PDF**.
- **Nightly summary**: an in-app "Daily summary" for the owner (sales, profit, dues collected, expenses, low stock) shown at the top of the dashboard each morning. (Push notifications are optional and only if they can be done free and reliably; otherwise skip and note it in DECISIONS.md.)

### 7.9 Stock control tools
- **Stock count mode**: choose category/brand or all; count by scanning or typing; app shows expected vs counted; owner/manager approves; differences become adjustments with reasons.
- **Stock transfer between shops** (owner only): select items and quantities; stock leaves one shop and enters the other atomically.

### 7.10 Bike shop extras
- **Repair/service jobs**: customer, bike model, registration number, problem, mechanic name (text), parts used (from stock), labor charge, status (received → in progress → ready → delivered), one bill for parts + labor.
- **Warranty claims**: link to sale/serial; status (received from customer → sent to supplier → replaced/repaired/rejected → returned to customer).

### 7.11 Clothing shop extras
- Size/color variant grid when adding a product (e.g. tick sizes S–XXL and colors → creates all variants).
- Easy exchange flow (Section 7.4).
- **Seasonal offers**: name (Eid, Puja, Pohela Boishakh, custom), percent or fixed, applies to all / category / brand / specific products, start and end date-time, auto on/off.

### 7.12 Online catalog
- Shareable public link per shop (e.g. `/catalog/clothing`) showing products for Facebook/WhatsApp sharing, following Section 5.3 rule 7. Each item has a "Ask on WhatsApp" button to the shop's number.

### 7.13 Offline mode
- The app installs on phones (PWA: name, icons, splash, standalone mode).
- When offline: products, customers and prices load from the local cache; **selling works**; sales are saved to a local outbox and shown as "Pending sync".
- When back online: outbox sales are sent through `create_sale` with their `client_uuid` (no duplicates). If stock went negative or a price changed, the sale is still saved but flagged for owner/manager review.
- Clear online/offline indicator and pending count. Other features (reports, purchases, settings) show a friendly "needs internet" message when offline.

### 7.14 Settings (owner)
- Shops, staff accounts, role discount limits, VAT, invoice prefixes, receipt layout, units, custom fields, expense categories, WhatsApp templates, loyalty, credit-limit defaults, low-stock defaults, expiry alert days, language default, theme, catalog on/off, backup download, audit log viewer, recycle bin, sign out all devices.

## 8. DATA MODEL (guide — refine as needed, record changes in DECISIONS.md)

`profiles`, `shops`, `shop_members`, `app_settings`, `categories`, `brands`, `units`, `custom_field_definitions`, `products`, `product_variants`, `variant_costs` (cost, restricted), `combo_items`, `stock_batches` (expiry), `serial_numbers`, `stock_movements` (ledger), `price_history`, `suppliers`, `purchases`, `purchase_items`, `purchase_returns`, `supplier_payments`, `purchase_orders`, `purchase_order_items`, `customers`, `sales`, `sale_items`, `sale_item_costs` (restricted), `payments`, `held_bills`, `sale_returns`, `sale_return_items`, `exchanges`, `damages`, `quotations`, `quotation_items`, `installment_plans`, `installments`, `gift_vouchers`, `loyalty_transactions`, `offers`, `expenses`, `expense_categories`, `cash_accounts`, `cash_transactions`, `owner_withdrawals`, `daily_closings`, `stock_counts`, `stock_count_items`, `stock_transfers`, `stock_transfer_items`, `repair_jobs`, `repair_job_parts`, `warranty_claims`, `whatsapp_templates`, `audit_log`, `notifications`.

All tables: `id uuid` primary key, `created_at`, `updated_at`, `created_by`; shop-owned tables have `shop_id`. Index foreign keys and searched columns (name, barcode, phone, part number). Use PostgreSQL full-text or trigram search for fast product search.

## 9. PROJECT STRUCTURE

```
src/
  app/            (routes, layout, providers)
  features/       (one folder per feature: auth, shops, products, sell, customers, purchases, money, reports, settings, catalog, repairs ...)
    <feature>/components, hooks, api.ts, schemas.ts, types.ts
  components/ui/  (shadcn)
  lib/            (supabase client, formatting: money/date/phone, i18n, offline db)
  locales/        (en.json, bn.json)
supabase/
  migrations/     (numbered SQL)
  functions/      (edge functions)
  tests/          (RLS/security test scripts)
docs/             (PROJECT_BRIEF, PROGRESS, DECISIONS, HUMAN_TASKS, USER_GUIDE)
tests/e2e/        (Playwright)
```

## 10. QUALITY BAR ("no errors")
- TypeScript strict, no `any`, no ignored errors, no console errors in the browser.
- Generate TypeScript types from the Supabase schema.
- Every RPC/business rule has unit or SQL tests (totals, discounts, VAT, dues, credit limit, stock changes, returns, transfers, profit).
- Playwright end-to-end tests for: login, add product, sell (cash, split, partial), return, collect due, offline sale sync.
- Test on 360px mobile width and desktop.
- Graceful handling of: no internet, slow internet, expired session, duplicate clicks (disable buttons while saving), wrong input.
- Fast: Sell screen interactive under 2 seconds on a mid-range phone; product search results under 300ms from cache.

## 11. SECURITY CHECKS (run at the end of every stage; record results in PROGRESS.md)
1. Script/SQL check: every table in `public` has RLS enabled and at least one policy.
2. Automated security tests using real test accounts (owner, manager, cashier) against the database proving:
   - a cashier **cannot** read cost/profit tables, delete anything, change prices, create staff, or see the other shop;
   - a manager **cannot** see the other shop, cash book, withdrawals, staff, settings, or audit log;
   - **nobody can create a second owner** (via SQL from the client, via Edge Function, or via profile update);
   - sign-up is impossible;
   - the public catalog cannot read any other table.
3. Search the repo and build output for secrets (`service_role`, `secret`, private keys). Must find none.
4. `npm audit` — no high/critical issues.
5. Supabase Security Advisor (dashboard) — ask the owner to check it and paste the result; fix every warning.

## 12. STAGES (build in this order; stop after each one — see Section 1)

- **Stage 0 — Setup**: docs files; Vite + React + TS + Tailwind + shadcn + ESLint/Prettier + Vitest + Playwright; `.gitignore` and `.env.example`; folder structure; i18n setup; theme (light/dark); vercel.json with security headers; first push. HUMAN_TASKS: create Supabase project (region closest to Bangladesh, e.g. Singapore), disable sign-ups, add Turnstile keys, create Vercel project from the GitHub repo, fill env vars, make the GitHub repo **private**.
- **Stage 1 — Foundation & security core**: profiles, roles, single-owner enforcement, shops, shop_members, audit log, soft delete, RLS framework; owner bootstrap script; login (username/password + Turnstile), owner MFA, auto-lock, staff Edge Functions and staff management screen; app layout (bottom nav / sidebar, shop switcher, accent colors). Security tests from Section 11 start here.
- **Stage 2 — Products**: categories, brands, units, custom fields, products, variants (size/color grid), costs table, photos, shop-specific fields, combos, serial numbers, expiry batches, price history, stock ledger, barcode field, manual search, camera scan, USB scanner support, barcode label printing, Excel import/export.
- **Stage 3 — Purchases & stock control**: suppliers, purchases, supplier payments/dues, purchase orders, purchase returns, damages, stock count mode, stock transfers, low-stock/expiry alerts.
- **Stage 4 — Selling**: POS screen, price tiers, discounts with limits, VAT, offers, split & partial payments, hold bills, invoices (print/PDF/WhatsApp), returns, exchanges, quotations, gift vouchers.
- **Stage 5 — Customers & WhatsApp**: customers, dues per shop/total, credit limits, ledger/statement, collect due, loyalty, installments (EMI), WhatsApp templates, due reminders, birthdays, offer broadcast helper.
- **Stage 6 — Money**: expenses, cashbook, account transfers, owner withdrawals, daily cash closing, profit calculations.
- **Stage 7 — Reports & dashboard**: all reports in 7.8, charts, best sellers, exports, daily summary, dashboard.
- **Stage 8 — Offline & PWA**: install, caching, outbox, sync, conflict flags, local data wipe on sign-out.
- **Stage 9 — Extras**: repair jobs, warranty claims, online catalog, full Bangla translation review, recycle bin screen, backup download, settings completion.
- **Stage 10 — Final hardening & launch**: full security review (Section 5 and 11), performance pass, accessibility pass, all tests green, Supabase Security Advisor clean, write `docs/USER_GUIDE.md` (simple English, with how to do daily tasks), deploy to production on Vercel, final checklist for the owner.

## 13. WHEN YOU REPORT PROBLEMS
If anything fails or is impossible for free, stop and tell the owner in simple English: what failed, why, and 2 options to fix it. Never silently skip or fake a feature (no fake data, no placeholder buttons left in the final app).

**Start now with Section 0, then Stage 0.**
