# Push to GitHub — Step by Step

## 1. Extract the zip
Unzip `ACADEMIC_SUPPORT_PLATFORM_FULL_BUILD.zip` — you get folder `academic-support-platform/`

## 2. Create GitHub repo
github.com → New Repository → name: `academic-support-platform` → Public/Private → Create (do NOT add README)

## 3. Push from your computer
```bash
cd academic-support-platform
git init
git add .
git commit -m "ACADEMIC SUPPORT PLATFORM — world-class build v1.0"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/academic-support-platform.git
git push -u origin main
```

## 4. Supabase (backend)
1. supabase.com → New Project `academic-support-platform`
2. SQL Editor → paste `supabase/schema.sql` → Run
3. SQL Editor → paste `supabase/seed.sql` → Run
4. Copy URL + anon key + service_role key

## 5. Vercel (frontend)
1. vercel.com → Add New Project → Import GitHub repo
2. Framework: Next.js
3. Env vars: add all from `.env.example`
4. Deploy → live at `https://academic-support-platform.vercel.app`

## 6. First admin + social links
1. Register at `/register`, verify email
2. Supabase SQL: `UPDATE profiles SET role='owner' WHERE email='you@example.com';`
3. Login → Admin → Settings → paste LinkedIn, TikTok, Facebook, GitHub, X, Instagram, YouTube, WhatsApp → Save
4. Check footer — your links are live!

## 7. Before launch (Phase 0 gates)
- Confirm legal entity, market, services, integrity policy, prices, payments, brand, languages (docs/)
- Accountant sign-off (docs/ACCOUNTANT_CHECKLIST.md)
- Keep payments/AI/similarity OFF until approved
