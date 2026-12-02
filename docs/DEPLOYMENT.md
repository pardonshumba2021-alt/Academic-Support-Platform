# Deployment Guide
## Vercel (Frontend)
1. Push to GitHub → Vercel → Import → Next.js auto-detected
2. Env vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL
3. Deploy. Custom domain: Vercel → Settings → Domains [CONFIRM]
## Supabase (Backend)
1. Create project → SQL Editor → schema.sql → seed.sql
2. Auth → Email ON, verify email ON, MFA for privileged roles
3. Storage: private-files (private), public-assets (public)
4. Promote owner: UPDATE profiles SET role='owner' WHERE email='you@example.com';
## Social Links
Admin → Settings → Social Links → paste LinkedIn/TikTok/Facebook/GitHub/etc → Save. Live in footer instantly.
## Rollback
Vercel → Deployments → ... → Rollback to previous. Supabase: keep schema migrations versioned; test restore from backups.
## Feature Flags
Keep payments/ai/similarity OFF until Phase 4/5 gates. See site_settings.feature_flags.
