# Final Test Checklist — Project Furious Axelon

> **Owner's Master Runbook** for deploying and testing everything from Stage 3 through Stage 10.
> Updated automatically after every completed stage.

---

## A. SQL Files to Run in Supabase SQL Editor

> **STATUS (`0001`–`0014`): DONE.** Migrations `0001`–`0014` and tests `01`–`11` are already applied and passing. Do NOT edit or re-run `0001`–`0014`.
>
> **PENDING (Owner Settings — Lists & Templates):** Run the 3 files below in exact order in Supabase SQL Editor, then check **Security Advisor** (expected: **0 errors**, 49 expected warnings).
>
> **Never run `supabase db push`** unless earlier SQL-Editor migrations are first marked with `supabase migration repair`.

### Pending SQL (Run In Exact Order)

- [ ] **1.** `supabase/migrations/0015_owner_lists_and_templates.sql` — Locks `units`, `custom_field_definitions`, `expense_categories`, and `whatsapp_templates` mutations to owner (`aal2`) only; adds `is_active` & owner insert to `whatsapp_templates`; adds `delete_owner_list_item` (with in-use delete protection) and `get_owner_list_usage_counts`.
- [ ] **2.** `supabase/tests/01_verify_rls.sql` — Re-verify global RLS, grants, `private` schema, `anon` boundary, and `search_path` after `0015`.
- [ ] **3.** `supabase/tests/12_test_owner_lists_templates.sql` — Executes `delete_owner_list_item` (all 4 kinds, both used & unused) and `get_owner_list_usage_counts`, and verifies Owner AAL1, Manager, and Cashier are all blocked from modifying owner lists & templates.

### Step 1 — Previously Applied Migrations (`0001`–`0014`)

- [x] `supabase/migrations/0013_round3_fixes.sql` & `0014_fix_negative_cash_guard.sql` + `supabase/tests/11_test_round3_fixes.sql` — Applied & verified.

- [x] `supabase/migrations/0001_stage1_foundation.sql` through `0004_staff_delete_and_fixes.sql` (Stages 1–2)
- [x] `supabase/migrations/0005_stage3_purchases_and_stock.sql` — Duplicate product unique index, 12 Stage 3 tables, `private.validate_business_date`, cross-shop composite FKs, supplier credit balances, authoritative DB-derived return costs, PO validation, RLS (cashiers blocked), and 8 atomic RPCs.
- [x] `supabase/migrations/0006_stage4_selling_pos.sql` — Shared `customers`, `customer_shop_balances`, `offers`, `gift_vouchers`, `sales`, `sale_items`, restricted `sale_item_costs`, `sale_payments`, `held_bills`, `sale_returns`, `sale_return_items`, `exchanges`, `quotations`, `quotation_items`, loyalty settings, RLS, `offline_created_at` validation, `mark_sale_reviewed`, and atomic RPCs.
- [x] `supabase/migrations/0007_stage5_customers_whatsapp.sql` — `customer_payments`, `loyalty_transactions`, `installment_plans`, `installments`, bilingual `whatsapp_templates`, RLS, and 4 atomic RPCs.
- [x] `supabase/migrations/0008_stage6_money.sql` — `expense_categories`, `expenses`, `cash_accounts`, `cash_transactions` (auto-posting triggers including installments), `owner_withdrawals`, `daily_closings`, closed-day lock triggers (`enforce_day_not_closed`), strict RLS, and 6 atomic RPCs.
- [x] `supabase/migrations/0009_stage9_extras.sql` — `repair_jobs`, `repair_job_parts`, `warranty_claims`, single `anon`-callable `get_public_catalog` RPC (zero buying prices, zero exact stock counts, zero table grants to `anon`), and owner `aal2` Recycle Bin RPCs.
- [x] `supabase/migrations/0010_fix_create_sale_records.sql` — Fixed unassigned `offer`/`voucher` record access in `create_sale`.
- [x] `supabase/migrations/0011_fix_close_daily_cash.sql` — Fixed `FOUND` check in `close_daily_cash`.
- [x] `supabase/migrations/0012_fix_repair_warranty_doc_numbers.sql` — Fixed 3-argument `private.next_shop_doc_number` calls in `create_repair_job` and `create_warranty_claim`.

### Step 2 — Automated Security & Math Test Scripts (All Passed)

- [x] `supabase/tests/01_verify_rls.sql` — Global RLS, policy, table grant, `private` schema, PIN column, `anon` boundary, and `search_path` audit.
- [x] `supabase/tests/02_test_owner_aal1.sql` through `05_test_staff_delete_security.sql` — Stages 1–2 tests.
- [x] `supabase/tests/06_test_stage3_purchases_security.sql` — Stage 3 purchases, supplier credit, authoritative return costs, PO validation, backdating rules & cashier block.
- [x] `supabase/tests/07_test_stage4_selling_security.sql` — Stage 4 POS pricing, role discount caps, COGS hiding, returns/exchanges, offline timestamp/`needs_review` & cashier isolation.
- [x] `supabase/tests/08_test_stage5_customers_security.sql` — Stage 5 due collections, overpayment blocks, EMI schedules, date rules & cashier isolation.
- [x] `supabase/tests/09_test_stage6_money_security.sql` — Stage 6 auto-cashbook, manager cashbook exclusion, withdrawals separate from profit, closed-day transaction lock & daily closing reopen.
- [x] `supabase/tests/10_test_stage9_extras_security.sql` — Stage 9 repair part stock deduction, warranty permissions, `anon` public catalog isolation & AAL1 recycle-bin block.

### Step 3 — Supabase Security Advisor (Verified)

- [x] **0 errors** confirmed in Supabase Security Advisor (only expected warnings: 1 Pro-only `auth_leaked_password_protection` + intentional `public` RPCs).

---

## B. Edge Functions to Deploy (`--use-api`)

All 5 Edge Functions from Stages 1–2 (`create-staff`, `update-staff`, `deactivate-staff`, `reset-staff-password`, `delete-staff`) are **already deployed and tested**.

- **Stages 3–10:** **No new Edge Functions to deploy!** All business logic, atomic stock/cash ledgers, public catalog boundary, and recycle bin controls run directly inside PostgreSQL RPCs & RLS for maximum reliability and zero extra latency.

_(Any new Edge Functions added in later stages will be listed here with their exact `npx supabase functions deploy <name> --use-api` command.)_

---

## C. Manual Browser Test Checklist (Grouped by Stage)

Test at `https://furious-axelon.vercel.app` on both Desktop and 360px mobile width, and toggle **English / বাংলা**.

### Stage 3 — Purchases & Stock Control

**Owner View (2FA / AAL2):**

1. **Add Supplier:** Open **Purchases & Stock → Suppliers → Add Supplier**, enter name + BD phone `01712345678` → saves cleanly and formats as `+880 1712-345678`.
2. **Create PO & Share:** Open **Purchase Orders → Create PO**, add an item and save → click **PDF** (downloads clean A4 PDF with Dhaka date & BDT totals) and click **WhatsApp** (opens prefilled `wa.me` message and status changes to **Sent**).
3. **Convert PO to Purchase:** Click **Receive Goods** on the PO, pay a partial amount via **bKash** with a TrxID, and save → stock increases immediately in **Products**, supplier badge shows exact unpaid **Due**, PO status becomes **Received**.
4. **Supplier Statement & Pay Due:** Click **Statement** on the supplier → shows purchase + payment + running balance, downloads Statement PDF. Click **Pay Due**, try entering more than the due → friendly plain-language error toast appears **above** the modal. Enter a valid amount → due updates immediately.
5. **Return to Supplier & Credit Balance:** In **Purchases → Return to Supplier**, pick the supplier, product, and linked purchase (confirm unit cost is read-only from DB and cannot be forged). Return more value than remaining due → supplier badge turns to **"Supplier owes you ৳X"** (`সরবরাহকারীর কাছে পাওনা ৳X`). Try to **Delete** that supplier → blocked with friendly error. Record a new purchase for that supplier → credit banner appears and is automatically applied to the new balance.
6. **Damaged Goods:** Open **Stock Control → Damaged Goods**, record 1 damaged unit with a reason → stock deducts immediately and loss appears in Recent Damaged Goods.
7. **Stock Count Mode:** Open **Stock Control → Stock Count**, filter by All/Category/Brand, type a counted qty (or scan a barcode) → live Expected vs Counted diff badge shows; click **Approve & Apply Count** → product stock updates to match counted qty.
8. **Shop Transfer (Owner Only):** Open **Stock Control → Shop Transfers**, choose From Shop → To Shop and variants, transfer 1 unit → source decreases by 1 and destination increases by 1 atomically.
9. **Low-Stock & Expiring Alerts:** Open **Stock Control → Alerts** → confirms low/out-of-stock items and batches expiring within 30 days (Dhaka date).

**Manager View (Assigned to 1 Shop):** 10. Sign in as a **Manager** assigned to Bike Shop only → sees **Purchases & Stock** for Bike Shop ONLY; **Shop Transfers** sub-tab is NOT shown; **Delete Supplier** button is NOT shown.

**Cashier View (Assigned to 1 Shop):** 11. Sign in as a **Cashier** → **Purchases & Stock** does NOT appear in the sidebar or More screen; navigating directly to `/purchases` redirects back to Home; zero buying prices or supplier data visible anywhere.

### Stage 4 — Selling (POS)

**Owner & Manager View:**

1. **Fast Cash Sale & Receipt:** Open **Sell (POS)**, search or scan a product, tap to add to cart, click **Charge**, confirm Cash payment → sequential invoice (`INV-BK-0001`) created, stock drops immediately, receipt modal opens with **Thermal 58mm / 80mm / A4** print, **Download PDF**, **WhatsApp**, and **Share PDF**.
2. **Seasonal Offer Auto-Apply:** Open **Offers & Vouchers**, create an active 10% offer on All Products or a specific product → return to POS and add that item → offer discount applies automatically on the cart line and on the final invoice.
3. **Gift Voucher & Split Payment:** Create a Gift Voucher (e.g. `EID300` for ৳300). In POS Charge modal, click **Split Payment** → pay part with `Gift Voucher` (`EID300`) and remainder with `bKash` + TrxID → sale saves and voucher remaining balance drops to ৳0.
4. **Quick-Add Customer, Partial Payment & Credit Limit:** Click **+ Customer** inline, add a customer, pay less than the grand total → unpaid balance automatically adds to customer due. Try partial payment on a Walk-in sale → blocked with plain error. If customer has a credit limit, exceeding it is blocked unless Owner ticks **Owner override**.
5. **Hold & Resume Bill:** Add items to cart, tap **Hold** → cart clears and **Held Bills (1)** button appears → tap it and click **Resume** → exact cart restores.
6. **Return & Exchange:** Open **Sales & Returns**, click **Return** on an invoice → choose quantity, Good (Restock) or Damaged, refund method, and reason → stock & sale status update. Click **Exchange** → return 1 item and pick a replacement → creates replacement invoice and displays exact price difference.
7. **Quotations:** Open **Quotations → New Quotation**, add items, save → download PDF / send via WhatsApp → click **Convert to Sale** → loads directly into POS cart and marks quotation **Converted** once charged.

**Cashier View:** 8. Sign in as a **Cashier** → can sell in assigned shop, quick-add a retail customer, hold/resume bills, and create quotations. 9. Try entering a manual discount above `cashier_max_discount_percent` (e.g. 20%) → rejected with plain-language role-limit error. 10. Open **Sales & Returns** → sees ONLY their own sales from today; **Return**, **Exchange**, and **Offers & Vouchers** tab are hidden.

### Stage 5 — Customers & WhatsApp

**Owner & Manager View:**

1. **Shared Directory & Credit Limit:** Open **Customers & WhatsApp → Add Customer**, enter name, BD phone, birthday (set to today to test birthday wish), wholesale/retail, and credit limit → saves and is visible across both shops.
2. **Collect Due & Statement:** For a customer with due, click **Collect Due**, try entering more than due → blocked with plain error. Enter valid partial amount via bKash → due decreases immediately. Click **Statement** → shows favorite items, chronological ledger, downloads Statement PDF, and opens WhatsApp summary.
3. **Due Reminders:** Open **Due Reminders** tab → lists customers with dues sorted highest first → tap **Send Reminder** → opens prefilled WhatsApp link using the English/Bangla template.
4. **Installments (EMI):** Open **Installments (EMI) → New EMI Plan**, pick customer, total ৳10,000, down payment ৳2,000, 4 monthly installments → generates 4 scheduled installments of ৳2,000; tap **Mark Paid** on #1 (updates to Paid) and tap **WA** on #2 (opens prefilled installment reminder).
5. **Birthdays & Broadcast:** Open **Birthdays & Broadcast** → confirms today's birthday shows with one-tap **Send Wish**. Type an offer message under **Offer Broadcast Helper**, select audience, tap **Open WhatsApp** then **Next** to step through customers one by one.
6. **Templates & Loyalty (Owner Only):** Open **Templates & Loyalty** → enable Loyalty points (e.g. 1 pt per ৳100, ৳1/pt), edit a WhatsApp template in EN & বাংলা, save → next POS sale earns points and allows redeeming them.

**Cashier View:** 7. Sign in as a **Cashier** → can view/add customers, collect dues in assigned shop, send due reminders & birthday wishes; **Credit Limit** input, **New EMI Plan**, **Delete Customer**, and **Templates & Loyalty** tab are hidden.

### Stage 6 — Money

**Owner View (2FA / AAL2):**

1. **Expenses & Auto Cashbook:** Open **Money & Cashbook → Expenses**, add a custom category (e.g. `Packaging`), record a ৳500 cash expense → confirm Net Profit drops by ৳500 and **Cashbook → Cash in Hand** balance automatically decreases by ৳500 with an immutable ledger row.
2. **Cashbook Account Transfer:** Open **Cashbook**, transfer ৳1,000 from `Cash in Hand` to `Bank Account` → confirm both balances update atomically with `transfer_out` and `transfer_in` rows.
3. **Owner Withdrawals Separate from Profit:** Open **Owner Withdrawals**, record a ৳1,000 personal withdrawal → confirm **Cash in Hand** drops by ৳1,000 while **Gross Profit** and **Net Profit** remain completely unchanged!
4. **Daily Cash Closing & Owner Reopen:** Open **Daily Closing**, enter counted cash for today, click **Close & Lock Day** → shows expected vs counted vs difference and status `closed`. Try closing the same date again → blocked. Click **Reopen**, enter a reason → unlocks cleanly and logs to `audit_log`.

**Manager View:** 5. Sign in as a **Manager** → sees **Expenses** and **Daily Closing** for their assigned shop ONLY; **Cashbook** and **Owner Withdrawals** tabs are hidden, and **Reopen** button is hidden.

**Cashier View:** 6. Sign in as a **Cashier** → **Money & Cashbook** does NOT appear in sidebar or More screen; navigating directly to `/money` redirects to Home.

### Stage 7 — Reports & Dashboard

**Owner View:**

1. **Home Dashboard:** Open **Home** → confirms **Owner Daily Summary** card at top (today's net sales, net profit, expenses, low-stock), KPI cards (sales, profit, dues, alerts), Recent Sales, and Today's Birthdays.
2. **Reports & Charts:** Open **Reports** → test date presets (`Today`, `Last 7 Days`, `This Month`, `This Year`, custom dates) and toggle **This Shop Only / All Shops Combined**.
3. **All Tabs & Exports:** Check **Sales** (daily trend chart + payment methods + staff discounts), **Best Sellers & History** (search a product to see "how, what & when" it sold), **Peak Hours & Days** (hourly & weekday bar charts), **Profit & Loss**, and **Dues & Aging** (0–30 / 31–60 / 61–90 / 90+ days + supplier dues/credits). Click **Excel** and **PDF** → downloads clean reports with `Asia/Dhaka` date filenames.

**Manager View:** 4. Sign in as a **Manager** → can open **Reports** for assigned shop ONLY (no **All Shops Combined** toggle, no **Owner Withdrawals** shown).

**Cashier View:** 5. Sign in as a **Cashier** → Home dashboard shows Today's Sales (own sales only), Dues, Stock Alerts, and Birthdays — **Profit** cards and **Owner Daily Summary** are completely hidden; navigating to `/reports` redirects to Home.

### Stage 8 — Offline & PWA

**Owner / Manager / Cashier Views:**

1. **Installable PWA:** Open the deployed Vercel app in Chrome (Android or Desktop) → confirm the browser's **Install App** prompt/icon is available and opens cleanly in standalone mode with the Furious Axelon icon.
2. **Offline POS Sale:** Visit **Sell** once while online (caches shop products, customers, and active offers into IndexedDB — with zero buying prices). Turn on DevTools **Network → Offline** (or airplane mode) → confirm sidebar/header shows **Offline** pill, products & barcode search still work from cache, add an item and tap **Charge** → shows toast **"Saved offline — Pending sync"** and appears in the **Pending Offline Sales** card.
3. **Internet-Only Screen Notice:** While still offline, tap **Reports**, **Purchases**, or **Money** → confirms a friendly amber banner **"Needs internet connection. You can still make sales offline from the Sell screen."** appears.
4. **Automatic Reconnect Sync & Dashboard "Needs Review":** Turn internet back ON → status switches to **Online**, queued sale syncs automatically via `create_sale` (`is_offline_sync = true` with validated `offline_created_at`), pending count drops to 0, and the sale is **always** flagged `needs_review = true`. Open **Home** as **Owner** or **Manager** → confirm the amber **Needs Review** card lists the offline-synced sale with its original timestamp note and **Mark Reviewed** button (click **Mark Reviewed** → clears immediately). Confirm Cashiers do NOT see the **Needs Review** card.
5. **Backdating & Closed-Day Lock:**
   - As **Manager** or **Cashier**: try picking yesterday or tomorrow on a purchase, expense, or payment → blocked with plain error (`Only today's date is allowed for staff` / `Future dates are not allowed`).
   - As **Owner (2FA)**: verify past dates work on expenses/purchases, future dates are blocked, and once today's **Daily Cash Closing** is closed, trying to post a new sale, payment, refund, or expense on today's date is blocked until you click **Reopen** on that closing!
6. **Complete IndexedDB Wipe on Sign Out:** Open DevTools **Application → IndexedDB** → confirm `furious_axelon_offline_v1` exists while signed in. Click **Sign Out** → confirm `furious_axelon_offline_v1` is completely deleted!

### Stage 9 — Extras (Bike Repairs, Warranty, Public Catalog, Recycle Bin, Backup & Settings)

**Owner View (2FA / AAL2):**

1. **Bike Shop Repairs & Parts Deduction:** Switch to **Bike Parts & Accessories** → open **Repairs & Warranty → Repair Jobs → New Repair Job**, enter customer, bike model, problem, labor ৳300 → click **Add Part from Stock**, pick a part (qty 1) → confirm stock drops by 1 in the product ledger (`repair_part`) and job total updates automatically. Advance status `Received → In Progress → Ready → Delivered` and click **Service Bill PDF** → downloads clean service bill.
2. **Warranty Claims:** Switch to **Warranty Claims → New Warranty Claim**, select product, optional serial, defect → saves; update status through `Sent to Supplier → Replaced → Returned to Customer`.
3. **Public Online Catalog:** Open **Settings & Security → Shops & Catalog**, toggle **Public Online Catalog ON** for a shop, click **Save**, click **Open** (or copy `/catalog/<slug>` into an **Incognito / logged-out browser window**) → confirms products show with BDT retail prices, `In Stock` / `Out of Stock` badges (NO buying prices, NO exact stock counts), category filter, search, and **Ask on WhatsApp** prefilled link. Turn **Public Online Catalog OFF** → Incognito window now shows **"Catalog Not Available"**.
4. **Store Rules & Add Shop:** Open **Settings → Store Rules**, edit discount limits or alert thresholds and save. Open **Settings → Shops & Catalog → Add Shop** → test creating a 3rd shop (optional).
5. **Recycle Bin:** Soft-delete a test product/supplier/customer → open **Settings → Recycle Bin** → confirm item appears, test **Restore** (reappears in app) and **Delete Forever** (with confirmation dialog).
6. **Full Backup Download & Weekly Reminder:** Open **Settings → Backup** → click **Download Excel Backup (.xlsx)** and **Download JSON Backup (.json)** → downloads complete multi-sheet workbook / JSON with `Asia/Dhaka` date and clears the weekly backup reminder banner on **Home**.

**Cashier View:** 7. Sign in as a **Cashier** in the Bike Shop → can create Repair Jobs, add parts from stock, and log new Warranty Claims, but CANNOT change Warranty Claim resolution status; under **Settings & Security**, only the **Security & PIN** tab is visible (Shops, Rules, Recycle Bin, and Backup tabs are hidden).

### Stage 10 — Final Launch & Security Smoke Check

1. **Vercel Production Deploy:** Confirm the latest commit on `main` deployed cleanly on `https://furious-axelon.vercel.app` (green deployment in Vercel).
2. **Mobile & Desktop Responsive Check:** Open `https://furious-axelon.vercel.app` on a mobile phone (360px–390px) and desktop → verify zero horizontal scroll, readable typography, bottom 5-tab bar on mobile, and clean dark/light mode in both English and বাংলা.
3. **Security Headers Check:** Inspect network response headers on `https://furious-axelon.vercel.app` → confirm `Content-Security-Policy` (including `worker-src 'self'`), `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
4. **User Guide:** Review `docs/USER_GUIDE.md` for daily store workflows and staff onboarding.

### Round 3 — Polish, Cashbook Safety, FIFO Dues, Audit Log & Responsive Verification

1. **Customer Due Badges & "Has Due" Filter:** Open **Customers & WhatsApp** → confirm every customer card shows per-shop due & total due badges (`Shop due` / `Total due` / `No Due`). Click **Has Due** filter → shows only customers with unpaid dues.
2. **Collect Due FIFO & Reconciled Existing Data:** Open **Sell → Sales & Returns** → confirm `INV-BK-0002` (Rahim) now shows **Paid** (`due_amount = 0`) after `0013` reconciliation. Create 2 unpaid credit sales for a customer, then collect a partial due payment via **Customers → Collect Due** → confirm the oldest invoice clears to **Paid** first and the remainder reduces the second invoice's due badge.
3. **One-Time Opening Balance (Owner Only):** Open **Money & Cashbook → Cashbook** → click **Set Opening Balance** on `Cash in Hand`, `Bank Account`, `bKash`, and `Nagad`, enter amounts → balances update with an `opening_balance` cashbook entry and show an **Opening set** badge (button disappears; cannot be set a second time).
4. **No Negative Accounts & Logged Owner Override:** Try recording an expense, supplier payment, sale refund, withdrawal, or transfer larger than an account's available balance → refused with `"Not enough money in <account> (৳X available). Pay from another account?"` (in EN & বাংলা). As **Manager**, verify no override checkbox appears. As **Owner (2FA)**, tick **Owner override: allow negative account balance (logged)** and submit → succeeds and logs an explicit override entry in **Settings → Security & PIN → Audit Log**.
5. **Repair Job Customer Search & Quick Add:** Switch to **Bike Parts & Accessories → Repairs & Warranty → New Repair Job** → search an existing customer by name/phone and select them, OR click **+ Customer** to quick-add one inline → save repair job → open **Customers → Statement** for that customer and confirm the linked Repair Job appears in their history!
6. **Human-Readable Audit Log:** Open **Settings → Security & PIN** → scroll to **Recent Audit Activity** → confirm every entry displays a clear plain-language description in English and বাংলা with WHO did it (e.g., `"Store Owner processed sale return SR-BK-0001..."`) instead of raw `"INSERT sale_returns"`.
7. **Zero Untranslated Labels:** Toggle **English / বাংলা** across Customers, Products, Purchases, Sell, Money, Reports, Repairs, and Settings → confirm no raw keys like `customers.name` or `common.all` appear anywhere.
8. **Responsive Layout (`320px`–`1280px`):** Test on narrow mobile (`320px`, `360px`, `390px`, `412px`), tablet (`768px`), and desktop (`1280px`) in both English and বাংলা → confirm zero horizontal scrollbar, no clipped text, and no buttons extending outside cards or dialogs.

---

## D. Pending Verification Items from Earlier Stages

1. **Excel Import (Products → Import):**
   - Click **Download Excel Template** → opens valid `.xlsx` template with headers.
   - Put 1 invalid row (e.g., negative price or missing name) alongside 1 valid row and upload → preview shows the exact row-by-row error and **blocks import** (0 rows saved).
   - Fix the invalid row and import → all rows save atomically and appear immediately in the product list.
2. **Duplicate Product Block (Products → Add Product):**
   - Enter the exact name of an existing product with the same brand (or both blank) → amber warning banner appears: _"A product named '\<name\>' already exists in this shop. Open it instead?"_ with an **Open existing product** button (Save is disabled).
   - Clicking **Open existing product** closes the form and opens that existing product's detail dialog.
   - Changing to a different brand clears the warning and allows saving. Test in both English and বাংলা.
3. **Visible Opening Stock Field (Products → Add Product):**
   - Confirm every new variant row clearly displays the highlighted **Opening Stock** box with helper text _"Stock you already have right now"_ (`আপনার কাছে এখন যে পরিমাণ স্টক আছে`), and entering a quantity creates an `'opening'` movement in the stock ledger.
4. **Supplier Credit ("Supplier owes you"):**
   - Verified in Stage 3 test #5 above: returning goods beyond current due shows **"Supplier owes you ৳X"** in the supplier badge, summary card, statement dialog, PDF statement, and automatically offsets the next purchase.
