# Human Tasks (Owner Action Checklist)

These are tasks that only **you** (the store owner) can do because they require your personal accounts, logins, or secret keys. Follow them one step at a time.

> **Important Security Reminder:** Never paste your Supabase **service_role / secret key** into chat, code, or Vercel's `VITE_` variables. Only the **Project URL** and **anon / publishable key** go into the frontend.

---

## Stage 0 — Accounts, Hosting & Security Setup

Complete these before we start **Stage 1**.

### Task 1: Make your GitHub repository Private & enable security alerts

1. Open [https://github.com/MHTaseen/project-furious-axelon-webapp](https://github.com/MHTaseen/project-furious-axelon-webapp) in your browser and sign in.
2. Click **Settings** (top tab bar of the repository).
3. Scroll all the way down to the **Danger Zone** section.
4. Click **Change visibility** → select **Change to private** → follow the confirmation prompts.
5. In the left sidebar of **Settings**, click **Advanced Security** (or **Code security**).
6. Turn **ON**:
   - **Dependabot alerts**
   - **Dependabot security updates**
   - **Secret scanning** and **Push protection** (if available on your free plan)

---

### Task 2: Create your free Supabase project (Singapore region)

1. Go to [https://supabase.com](https://supabase.com) and click **Start your project** (sign in with GitHub or email).
2. Click **New project**.
3. Fill in:
   - **Name:** `furious-axelon`
   - **Database Password:** click **Generate a password** and save it safely in a password manager (you will need it later for database access/backups).
   - **Region:** select **Southeast Asia (Singapore)** (closest fast region to Bangladesh).
   - **Pricing Plan:** **Free**.
4. Click **Create new project** and wait ~2 minutes until the dashboard says it is ready.

---

### Task 3: Disable public sign-ups in Supabase (CRITICAL SECURITY STEP)

1. In your Supabase project dashboard, click **Authentication** in the left sidebar.
2. Click **Sign In / Providers** (or **Providers** → **Email**).
3. Find **Allow new users to sign up** and switch it **OFF**.
4. Scroll down and click **Save**.
5. Still under **Authentication** → click **Providers** → **Email**:
   - Ensure **Enable Email provider** is **ON** (staff login uses internal emails behind usernames).
   - Set **Minimum password length** to **10** (under Authentication → Settings / Attack Protection / Password Settings).
   - If **Prevent use of leaked passwords** is available on your plan, switch it **ON**.
   - Click **Save**.

---

### Task 4: Create a free Cloudflare Turnstile CAPTCHA widget

1. Go to [https://dash.cloudflare.com](https://dash.cloudflare.com) and create a free account (or sign in).
2. In the left sidebar, click **Turnstile**.
3. Click **Add widget** (or **Add site**).
4. Fill in:
   - **Widget name:** `Furious Axelon Login`
   - **Hostnames:** add:
     - `localhost`
     - `127.0.0.1`
     - _(After Task 5, come back and also add your Vercel domain, e.g. `project-furious-axelon-webapp.vercel.app`)_
   - **Widget Mode:** **Managed** (recommended).
5. Click **Create**.
6. You will see two keys:
   - **Site Key** (public — safe for frontend)
   - **Secret Key** (private — keep secret!)
7. Connect Turnstile to Supabase:
   - Go back to your **Supabase dashboard** → **Authentication** → **Attack Protection** (or **Bot and Abuse Protection**).
   - Turn **Enable Captcha protection** **ON**.
   - Choose **Cloudflare Turnstile**.
   - Paste the **Turnstile Secret Key** into the secret field and click **Save**.

---

### Task 5: Create your free Vercel project & add environment variables

1. Go to [https://vercel.com](https://vercel.com) and sign in with your **GitHub** account.
2. Click **Add New...** → **Project**.
3. Find `project-furious-axelon-webapp` in the list and click **Import**.
4. Leave the Framework Preset as **Vite** and Build Command as `npm run build` (Output Directory: `dist`).
5. Open the **Environment Variables** section and add these 3 keys (get the first two from **Supabase Dashboard → Project Settings → API**):
   - `VITE_SUPABASE_URL` = your Supabase **Project URL** (looks like `https://abcdefghijkl.supabase.co`)
   - `VITE_SUPABASE_ANON_KEY` = your Supabase **anon / public** key (or **Publishable key**)
   - `VITE_TURNSTILE_SITE_KEY` = your Cloudflare Turnstile **Site Key** (from Task 4)
     _(Do NOT add `service_role` or Turnstile Secret Key here!)_
6. Click **Deploy**.
7. Once deployed, copy your live `.vercel.app` domain and add it to your **Cloudflare Turnstile** widget's **Hostnames** list (from Task 4 step 4).

---

### Task 6: Create your local `.env.local` file (for testing on your computer)

1. In your project folder (`E:\Project Furious Axelon Webapp`), make a copy of `.env.example` and rename the copy to `.env.local`.
2. Open `.env.local` in Notepad or VS Code and paste the same 3 values you put into Vercel:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
   VITE_TURNSTILE_SITE_KEY=your-turnstile-site-key
   ```
3. Save the file. (`.env.local` is already in `.gitignore`, so it will never be uploaded to GitHub.)

---

## Upcoming Tasks (Will be filled in during later stages)

- **Stage 1:** Run `supabase/bootstrap_owner.sql` once to create your single owner account, set up Google Authenticator 2FA, and check Supabase Security Advisor.
- **Stage 9/10:** Backup restoration guide and final production Security Advisor verification.
