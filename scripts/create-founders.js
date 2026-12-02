/**
 * Create Founder (Owner) accounts via Supabase Auth Admin API
 * Usage:
 *   1. Set env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 *   2. node scripts/create-founders.js
 * Creates: pardonshumba2021@gmail.com (Pardon Shumba, owner)
 *          tatendamakuvaza3@gmail.com (Tatenda Makuvaza, owner)
 * You will be prompted to set passwords, OR set FOUNDER_PASSWORD env var.
 * After creation, founders login at /founder-login with full access.
 */
const { createClient } = require("@supabase/supabase-js");

const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) { console.error("❌ Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"); process.exit(1); }

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });

const founders = [
  { email: process.env.FOUNDER_PARDON_EMAIL || "pardonshumba2021@gmail.com", name: "Pardon Shumba", password: process.env.FOUNDER_PASSWORD || "ChangeMe2026!Founder" },
  { email: process.env.FOUNDER_TATENDA_EMAIL || "tatendamakuvaza3@gmail.com", name: "Tatenda Makuvaza", password: process.env.FOUNDER_PASSWORD || "ChangeMe2026!Founder" },
];

async function main() {
  console.log("👑 Creating founder accounts…\n");
  for (const f of founders) {
    const { data, error } = await supabase.auth.admin.createUser({ email: f.email, password: f.password, email_confirm: true, user_metadata: { full_name: f.name } });
    if (error) {
      console.log(`⚠️  ${f.email}: ${error.message} (may already exist — promoting to owner…)`);
      // Try to find existing user via list
      const { data: list } = await supabase.auth.admin.listUsers();
      const existing = list?.users?.find(u => u.email === f.email);
      if (existing) {
        await supabase.from("profiles").upsert({ id: existing.id, email: f.email, full_name: f.name, role: "owner" });
        console.log(`✅ ${f.email} promoted to OWNER`);
      }
    } else {
      await supabase.from("profiles").upsert({ id: data.user.id, email: f.email, full_name: f.name, role: "owner" });
      console.log(`✅ Created OWNER: ${f.email} (${f.name}) — password: ${f.password} — CHANGE IT AFTER FIRST LOGIN!`);
    }
  }
  console.log("\n🎉 Done! Founders login at /founder-login → full Founder Dashboard at /admin/founder");
  console.log("⚠️  IMPORTANT: Change passwords immediately after first login. Enable MFA in Supabase Auth settings.");
}
main();
