# ACADEMIC SUPPORT PLATFORM

**Founded by Pardon Shumba & Tatenda Makuvaza — Harare, Zimbabwe**
**No affiliation with Tatmaq Data Analytics Academy.**

A world-class, mobile-first academic support platform: public website, student dashboard, tutor/reviewer workflows, admin console, and proper double-entry finance — built for Vercel (frontend) + Supabase (backend).

> **Phase 0–3 build.** Payments, AI assistant, and similarity checking are **DISABLED** by feature flag until owners approve providers, licensing, and legal review. All prices, services, and policies marked `[PLACEHOLDER — OWNER TO CONFIRM]` must be confirmed before launch. No legal/tax compliance is claimed.

## Tech Stack
- **Frontend:** Next.js 14 (App Router, TypeScript), Tailwind CSS, accessible (WCAG 2.2 AA target)
- **Backend:** Supabase (Postgres, Auth, Storage, Row Level Security, Edge Functions-ready)
- **Hosting:** Vercel (frontend) + Supabase Cloud (backend)
- **Social Links:** Fully editable in Admin → Settings (LinkedIn, TikTok, Facebook, GitHub, X, Instagram, YouTube, WhatsApp) + footer/header rendering

## Quick Start (5 minutes)

### 1. Create Supabase project
1. Go to https://supabase.com → New Project → name `academic-support-platform`
2. Copy Project URL + anon key + service_role key (Settings → API)

### 2. Run database schema
1. Supabase Dashboard → SQL Editor → New Query
2. Paste `supabase/schema.sql` → Run
3. Paste `supabase/seed.sql` → Run
4. Storage → Create buckets: `private-files` (private), `public-assets` (public) — or run the SQL in schema (already creates them)

### 3. Create first Owner admin
```bash
# 1. Sign up via the app /register (or Supabase Auth)
# 2. In Supabase SQL Editor, promote to owner:
UPDATE profiles SET role='owner' WHERE email='you@example.com';
# Or run: node scripts/create-admin.js you@example.com
```

### 4. Deploy to Vercel
1. Push this folder to GitHub (see below)
2. Vercel → Add New Project → Import GitHub repo
3. Framework: Next.js (auto-detected)
4. Environment Variables (add all from `.env.example`):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only, never expose)
   - `NEXT_PUBLIC_SITE_URL` (your Vercel URL)
5. Deploy → your platform is live 🎉

### 5. Configure social links (no code needed)
Admin → Settings → Social Links → paste your LinkedIn, TikTok, Facebook, GitHub, etc. → Save. Footer + header update instantly. You can also set defaults in `supabase/seed.sql` (`site_settings` key `social_links`).

## Project Structure
```
app/                  Next.js pages (public, auth, dashboard, tutor, reviewer, admin, finance)
components/           Header, Footer (social links), UI components
lib/                  Supabase clients, types, utils, constants
supabase/
  schema.sql          Full DB: 30+ tables, RLS, triggers, audit, journal balancing
  seed.sql            Services, FAQs, policies, chart of accounts, social links defaults
  README.md           Supabase setup guide
docs/
  PERMISSION_MATRIX.md
  DEPLOYMENT.md
  ACCOUNTANT_CHECKLIST.md
  INTEGRITY_POLICY.md
  PRIVACY_RETENTION.md
scripts/
  create-admin.js
public/
  favicon.svg, manifest.json, robots.txt
```

## Feature Flags (all OFF by default)
In `site_settings` → `feature_flags`:
```json
{ "payments_enabled": false, "ai_enabled": false, "similarity_enabled": false, "notifications_enabled": false }
```
Enable only after Phase 4/5 gates (provider verification, licensing, legal review).

## Roles
Visitor, Student, Tutor/Analyst, Reviewer, Admin, Finance, Owner — server-enforced via Supabase RLS + app checks. See `docs/PERMISSION_MATRIX.md`.

## Security
- RLS on every table, least-privilege, audit logs for privileged actions
- Private file storage + malware-scan status field + expiring links (app logic)
- No PINs/passwords/OTPs/full card numbers stored. Ever.
- Secrets only in env vars, never in code

## Accessibility & Performance
- Semantic HTML, keyboard nav, visible focus, ARIA labels, contrast, reduced-motion
- Mobile-first, low-bandwidth friendly, compressed images, SEO metadata per page

## License
Proprietary — © 2026 Academic Support Platform (Pardon Shumba & Tatenda Makuvaza). All rights reserved.

## v2 Improvements (Founder Access, AI, WhatsApp, Payments, Socials)
See README_V2.md — Founder Login (/founder-login), Founder Dashboard (/admin/founder), AI Chatbot (floating), WhatsApp buttons, /payments (EcoCash/InnBucks/Bank), expanded /founders with portfolio links, global language/currency selectors.
