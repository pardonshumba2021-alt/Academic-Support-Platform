/**
 * ACADEMIC SUPPORT PLATFORM — Create Founder Accounts (with default passwords)
 * ⚠️ CHANGE PASSWORDS AFTER FIRST LOGIN. DELETE CREDENTIALS FILE AFTER USE.
 * Usage:
 *   export SUPABASE_URL=https://your-project.supabase.co
 *   export SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
 *   node scripts/create-founders.js
 */
const { createClient } = require("@supabase/supabase-js");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) { console.error("❌ Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY env vars"); process.exit(1); }
const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const founders = [
  { email: "pardonshumba2021@gmail.com", name: "Pardon Shumba", password: "Pardon@2026!ASP" },
  { email: "tatendamakuvaza3@gmail.com", name: "Tatenda Makuvaza", password: "Tatenda@2026!ASP" },
];
async function main() {
  console.log("👑 Creating founder accounts with default passwords…\n");
  for (const f of founders) {
    const { data, error } = await supabase.auth.admin.createUser({ email: f.email, password: f.password, email_confirm: true, user_metadata: { full_name: f.name } });
    if (error) {
      console.log(`⚠️  ${f.email}: ${error.message} (may already exist — promoting to owner…)`);
      const { data: list } = await supabase.auth.admin.listUsers();
      const existing = list?.users?.find(u => u.email === f.email);
      if (existing) { await supabase.from("profiles").upsert({ id: existing.id, email: f.email, full_name: f.name, role: "owner" }); console.log(`✅ ${f.email} promoted to OWNER`); }
    } else {
      await supabase.from("profiles").upsert({ id: data.user.id, email: f.email, full_name: f.name, role: "owner" });
      console.log(`✅ Created OWNER: ${f.email} (${f.name})`);
    }
  }
  console.log("\n🎉 Done! Login at https://academic-support-platform.vercel.app/founder-login");
  console.log("⚠️  CHANGE PASSWORDS IMMEDIATELY: Supabase → Authentication → Users → Reset password");
}
main();
