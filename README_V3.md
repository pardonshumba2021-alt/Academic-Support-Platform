# ACADEMIC SUPPORT PLATFORM — v3

## New in v3
1. **9 Services with Editable Prices** — Research & Methodology, Tutoring/Module Coaching, Statistics/Data Analysis, Proofreading/Editing Research, Citation/Referencing, Study Skills/Academic Writing, O/A Level Projects, Topic Formulation, Proposal Writing. Edit prices in Admin → Services & Prices (price display, amount, currency, turnaround).
2. **Plagiarism Checker** — `/plagiarism-checker` — DISABLED until licensed (explains why, offers manual citation guidance). Flag in Admin Settings stays OFF.
3. **Testimonials Page** — `/testimonials` public + Admin → Testimonials CRUD (add/edit/publish/delete real consented testimonials). Seed has placeholders marked.
4. **Founder Portfolios & Socials (real links)**
   - Pardon: Portfolio https://pardon2010.vercel.app/ | LinkedIn https://www.linkedin.com/in/pardon-shumba | Facebook https://www.facebook.com/pardon.shumba.369973 | Email pardonshumba2021@gmail.com
   - Tatenda: Portfolio https://tatmaqdatanalyticsacademy.vercel.app | LinkedIn https://www.linkedin.com/in/tatenda-makuvaza-27744527b | Facebook https://www.facebook.com/share/1Fk9XyAFqj/ | TikTok https://www.tiktok.com/@tatmansinghmaxhal
   - ⚠️ Tatenda portfolio is hosted on Tatmaq domain — Tatmaq Data Analytics Academy is separate/unrelated. Disclaimer shown on founders page.
5. **Payment Accounts (real, as provided)**
   - POSB Zig: 500008277419 | POSB USD: 500008277435 | InnBucks: 0787700388 | EcoCash: +263782514255 | OneMoney: 0715879061
   - Shown on `/payments` with copy buttons. Confirm these are official business accounts before publishing.
6. **Emails** — pardonshumba2021@gmail.com (platform) + tatendamakuvaza3@gmail.com. Note: tatmaqinnovations@gmail.com was provided but is Tatmaq-affiliated — recommend NOT using as ASP official email to avoid implying affiliation. Editable in Admin Settings.

## Deploy v3 to existing site
1. GitHub: replace files with this zip → commit → push (Vercel auto-deploys)
2. Supabase SQL Editor (in order):
   - `supabase/schema_v3_addition.sql` (creates testimonials table)
   - `supabase/seed_v3.sql` (9 services, testimonials placeholders, real socials/payments/founders)
3. Admin → Services & Prices → set your real prices
4. Admin → Testimonials → replace placeholders with real consented testimonials
5. Admin → Settings → verify WhatsApp, socials, portfolio URLs

## Fresh install
Run schema.sql → schema_v3_addition.sql → seed.sql → seed_v3.sql
