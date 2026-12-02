# ACADEMIC SUPPORT PLATFORM — v2 Improvements

## What's New in v2
1. **Founder Super-Access** — `/founder-login` (secure, owner-only) → `/admin/founder` dashboard monitors EVERYTHING: users, orders, invoices, audit logs, enquiries. Owners have full access to admin, finance, tutor & reviewer views.
2. **AI Chatbot** — Floating navy chat button on every page. Welcomes users, explains services, pricing, EcoCash/InnBucks/bank payments, global access, contact. Rule-based (no external AI, no personal data sent out). Refuses ghostwriting. Admin disable in Settings.
3. **WhatsApp Buttons** — Floating green button + header + homepage + contact + founders + AI escalation. Number editable in Admin → Settings (default 263787700388 [CONFIRM]).
4. **Social Links Everywhere** — Header (desktop icons + mobile menu), Footer, Contact, Founders, Homepage. Edit in Admin → Settings: LinkedIn, TikTok, Facebook, GitHub, X, Instagram, YouTube, WhatsApp.
5. **Payments Page** — `/payments`: EcoCash, InnBucks, OneMoney, Bank Transfer (USD/ZWL/EUR/GBP), Card/PayPal disabled until verified. Manual reference workflow explained.
6. **Founder Profiles** — `/founders`: full backgrounds, education, experience, expertise, reported figures (with disclaimer), research, clickable LinkedIn + Portfolio Website + Email + Call buttons. Portfolio URLs editable in Admin → Settings.
7. **Global Accessibility** — Language selector (English/Shona/Kiswahili/Chinese), currency selector (USD/ZWL/EUR/GBP/ZAR), `/accessibility` page, WCAG 2.2 AA target.

## Founder Setup (do this once)
```bash
# Option A — Script (recommended)
export SUPABASE_URL=https://your-project.supabase.co
export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
export FOUNDER_PASSWORD=YourStrongPassword2026!
node scripts/create-founders.js

# Option B — SQL (after registering via /register)
UPDATE profiles SET role='owner' WHERE email='pardonshumba2021@gmail.com';
UPDATE profiles SET role='owner' WHERE email='tatendamakuvaza3@gmail.com';
```
Then login at `/founder-login` → Founder Dashboard.

## Update Socials / WhatsApp / Portfolio Links
Admin → Settings → paste URLs → Save. Live instantly.

## Deploy Update to GitHub
```bash
git add .
git commit -m "v2: founder access, AI chatbot, WhatsApp, payments, socials, global"
git push origin main
# Vercel auto-deploys
```
