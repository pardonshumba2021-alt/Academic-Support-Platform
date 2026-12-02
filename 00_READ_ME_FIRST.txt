====================================================================
FIX FOUNDER LOGIN — ONCE AND FOR ALL (Layman Guide)
====================================================================

WHY LOGIN WAS FAILING:
- Your SQL files created TABLES, but login accounts are separate.
- Your accounts exist in Supabase (we saw them), but:
  1. Password in Supabase ≠ password you typed on website, OR
  2. Email not confirmed, OR
  3. Profile missing / role not "owner"
- This ONE file fixes ALL THREE at once.

====================================================================
DO THIS — 3 STEPS, 2 MINUTES
====================================================================

STEP 1 — Run the fix file (ONE click)
1. Supabase Dashboard → SQL Editor → New Query
2. Open file: 01_RUN_THIS_ONE_FILE.sql
3. Ctrl+A (Select All) → Ctrl+C (Copy)
4. Paste into Supabase white box (Ctrl+V)
5. Click green "Run" button
6. Wait for Success. At bottom you should see 2 rows:
   pardonshumba2021@gmail.com | Pardon Shumba | owner | true
   tatendamakuvaza3@gmail.com | Tatenda Makuvaza | owner | true
   ✅ If you see that — FIXED!

STEP 2 — Check Vercel env vars match THIS project (30 seconds)
1. Vercel → your project → Settings → Environment Variables
2. NEXT_PUBLIC_SUPABASE_URL must be:
   https://nlgppudzjzunrirvgtfj.supabase.co
   (matches db.nlgppudzjzunrirvgtfj from your screenshot)
3. If it's different → update it, then Redeploy (Deployments → ... → Redeploy)
4. Do NOT put postgresql:// database string on Vercel. Use API keys only:
   Supabase → Settings → API → copy Project URL + anon key + service_role key

STEP 3 — Login again
1. Go to https://academic-support-platform.vercel.app/founder-login
2. Pardon: pardonshumba2021@gmail.com / Pardon@2026!ASP
3. Tatenda: tatendamakuvaza3@gmail.com / Tatenda@2026!ASP
4. Click Secure Founder Login → Founder Dashboard ✅

====================================================================
AFTER YOU LOGIN — DO THESE TODAY
====================================================================
[ ] Change passwords (Supabase → Authentication → Users → Reset Password)
[ ] Delete FOUNDER_CREDENTIALS.txt from GitHub (it's public with passwords!)
[ ] Make GitHub repo Private (Settings → Danger Zone → Change visibility)
[ ] Enable MFA: Supabase → Authentication → Providers → MFA

====================================================================
IF IT STILL FAILS — TELL ME THESE 2 THINGS:
====================================================================
1. What does the bottom of Step 1 show? (2 rows owner/true, or error?)
2. In Vercel Env Vars, what is NEXT_PUBLIC_SUPABASE_URL? (copy it here)
====================================================================
