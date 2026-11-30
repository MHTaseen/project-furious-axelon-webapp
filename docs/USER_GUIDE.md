# Furious Axelon — Store Owner & Staff User Guide

Welcome to **Furious Axelon**, your multi-shop store management web app built for Bangladesh (**BDT ৳**, **Asia/Dhaka time**, **English & বাংলা**, mobile-first & installable on phones and desktops).

---

## 1. Signing In & Security

- **Owner Sign-In:** Sign in with your username (`owner`) or email and password, complete the Turnstile check, and enter your 6-digit **Google Authenticator / 2FA code**.
- **Staff Sign-In:** Staff sign in with the username and password created by the Owner.
- **Quick Screen Lock (PIN):** Go to **Settings & Security → Security & PIN** to set a 4–6 digit PIN. Your screen locks automatically after 10 minutes of inactivity (full sign-out happens after 12 hours). After 5 wrong PIN tries, PIN unlock locks for 15 minutes and requires your password.
- **Switching Shops:** The Owner can switch between **Bike Parts & Accessories** (`BK-`), **Clothing Shop** (`CL-`), or any new shop using the color-coded shop switcher at the top. Staff only see the shop(s) assigned to them.
- **Language & Dark Mode:** Use the **বাংলা / EN** and **Sun / Moon** buttons in the header or sidebar anytime.

---

## 2. Managing Staff (Owner Only)

Open **More → Staff Management**:

1. Click **Add Staff** to create a **Manager** or **Cashier**, choose their assigned shop(s), and set their initial password.
2. **Roles at a glance:**
   - **Owner:** Full access to all shops, profit, cashbook, withdrawals, staff, settings, recycle bin, and backups.
   - **Manager:** Manages products, buying prices, purchases, suppliers, sales, customers, expenses, daily closing, and reports for their assigned shop(s) ONLY. Cannot see the cashbook, owner withdrawals, or other shops.
   - **Cashier:** Fast selling (POS), barcode scanning, customer lookup/due collection, and viewing their own sales for today ONLY. Cannot see buying prices, profit, suppliers, purchases, money, or reports.
3. **Deactivate / Delete:** Deactivating a staff member signs them out immediately across all devices. You can also reset their password or permanently delete an account (history is preserved safely if they already created records).

---

## 3. Products, Variants, Barcodes & Excel Import

Open **Products**:

1. **Add Product:** Enter the product name, category, brand, and unit (defaults to **Pieces**). Add one or more variants — or use **Size × Color Grid** for clothing. Enter **Opening Stock** ("Stock you already have right now") if you already have units on the shelf.
2. **Duplicate Protection:** If the same product name + brand already exists in the shop, the app warns you and lets you open the existing product directly.
3. **Barcodes & Labels:** Scan with your phone camera or a USB/Bluetooth scanner. Open any product to generate a Code128 barcode and print thermal/A4 barcode stickers.
4. **Stock Adjustments:** Managers and the Owner can adjust stock in/out with a note — every change is saved permanently in the stock ledger.
5. **Excel Import / Export:** Click **Import** to download the `.xlsx` template, fill it out, preview row-by-row checks, and import all rows safely at once. Click **Export** to download your catalog (buying prices are automatically hidden from cashiers).

---

## 4. Purchases, Suppliers & Stock Control (Owner & Manager)

Open **More → Purchases & Stock**:

1. **Suppliers:** Add suppliers with Bangladesh phone numbers (`01XXXXXXXXX`). Track what you owe them, or see **"Supplier owes you ৳X"** in green whenever you have supplier credit from returns. Download PDF statements or share via WhatsApp.
2. **Purchase Orders (PO):** Create a PO, send it directly to the supplier on WhatsApp or as PDF, and convert it to a received Purchase in one tap when goods arrive.
3. **Receive Purchase:** Scan or select items, enter quantities, buying costs, optional expiry dates or serial numbers, and initial payment. Stock and supplier balance update automatically.
4. **Returns & Damages:** Record goods returned to a supplier (priced automatically from the purchase or current cost) and damaged/broken stock losses.
5. **Stock Count Mode:** Filter by category/brand or full shop, scan or type physical counts, review differences, and approve to update stock.
6. **Shop Transfers (Owner Only):** Move stock cleanly between shops in a single atomic transaction.

---

## 5. Fast Selling / POS

Open **Sell**:

1. **Build the Cart:** Search by name, SKU, part number, bike model, or scan a barcode. Switch between **Retail** and **Wholesale** pricing, add line or bill discounts (within role limits), or tap **Hold Bill** to park a customer's cart and resume later.
2. **Charge & Split Payments:** Tap **Charge** to accept Cash, bKash, Nagad, Card, Bank, Gift Voucher, Loyalty Points, or Partial / Credit (Due) payment.
3. **Receipts & Invoices:** Print **58mm / 80mm thermal receipts** or **A4 invoices**, download PDF, or send immediately via **WhatsApp**.
4. **Returns, Exchanges & Quotations:** Use the **Sales History** tab to process returns or exchanges, **Quotations** to create estimates and convert them to sales, and **Offers & Vouchers** to manage seasonal sales and gift vouchers.

---

## 6. Selling Offline & Installing the App (PWA)

- **Install on Phone/PC:** Open the app in Chrome (Android/Desktop) or Safari (iPhone → Share → Add to Home Screen) and install it like a native app.
- **Offline POS:** Whenever internet drops, the status indicator switches to **Offline**. You can continue searching products, scanning barcodes, and completing sales on the **Sell** screen. Sales are saved safely on the device as **Pending sync** and upload automatically as soon as internet returns.
- **Automatic Cleanup:** Signing out completely wipes all local offline cache from the device.

---

## 7. Customers, Dues, Installments & WhatsApp

Open **More → Customers & WhatsApp**:

- Customers are shared across all your shops, while dues are tracked both **per shop** and **combined**.
- **Collect Due:** Record partial or full payments and print/share statements (including each customer's favorite items).
- **Due Reminders & Birthdays:** Tap **Send Reminder** or **Send Wish** to open a prefilled English or বাংলা WhatsApp message for free (no API fees).
- **Installments (EMI):** Create monthly installment plans, track overdue installments, and send one-tap reminders.
- **Offer Broadcast Helper:** Compose a message and step through selected customers one by one on WhatsApp.

---

## 8. Money, Expenses, Cashbook & Daily Closing

Open **More → Money & Cashbook**:

- **Expenses (Owner & Manager):** Record rent, electricity, transport, tea/snacks, or custom categories — automatically reflected in Net Profit and the Cashbook.
- **Daily Cash Closing (Owner & Manager):** At the end of each day, count your physical cash, compare expected vs counted, and lock the day. Only the Owner can reopen a closed day (with a logged reason).
- **Cashbook & Owner Withdrawals (Owner Only):** View live Cash, Bank, bKash, and Nagad balances updated automatically from every sale, payment, refund, and expense. Transfer money between accounts, and record personal Owner Withdrawals separately without distorting shop profit.

---

## 9. Reports & Dashboard

Open **Home** and **Reports**:

- **Home Dashboard:** Shows the Owner Daily Summary, today's sales & profit (profit hidden from cashiers), customer dues, low-stock & expiring-soon alerts, today's birthdays, and recent sales.
- **Reports (Owner & Manager):** Analyze Daily Sales Trends, Payment Methods, Staff Discounts, Best Sellers, Product Sales History ("how, what & when"), Peak Hours & Weekdays, Profit & Loss, and Customer Dues Aging (0–30 / 31–60 / 61–90 / 90+ days). Export every report to **Excel** or **PDF** in one click.

---

## 10. Bike Repairs, Online Catalog, Recycle Bin & Backups

- **Repairs & Warranty (Bike Shop):** Open **Repairs & Warranty** to track service jobs, add parts directly from stock, print Service Bill PDFs, and manage warranty claims.
- **Public Online Catalog (Owner):** Open **Settings & Security → Shops & Catalog**, turn **Public Online Catalog ON**, and share `/catalog/<shop-slug>` with customers so they can browse prices & stock availability and message you on WhatsApp (buying prices and exact stock counts are never shown).
- **Recycle Bin (Owner):** Restore accidentally deleted products, suppliers, customers, or shops — or delete permanently with confirmation.
- **Weekly Backups (Owner):** Open **Settings & Security → Backup** to download a complete Excel (`.xlsx`) or JSON backup of your entire business anytime.
