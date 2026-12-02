# Supabase Setup
1. Create project at supabase.com
2. SQL Editor → run schema.sql → run seed.sql
3. Auth → Providers → Email enabled (verify email ON)
4. Storage buckets created by schema: private-files (private), public-assets (public)
5. Promote first user: UPDATE profiles SET role='owner' WHERE email='you@example.com';
6. Edge Functions (optional, Phase 4): deploy only after provider verification. Webhooks must verify signatures + idempotency.
