/**
 * Legacy filename retained for compatibility. This tool ONLY promotes the two
 * existing, email-verified founder Auth users. It never creates Auth users,
 * sets passwords, or logs credentials. Normally use repair_founder_access.sql.
 * Run only on a trusted machine with a SERVER-ONLY service-role key.
 */
const { createClient } = require("@supabase/supabase-js");
const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !serviceKey) {
  console.error("Set SUPABASE_URL and the server-only SUPABASE_SERVICE_ROLE_KEY locally. Never commit them.");
  process.exit(1);
}
const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const founders = [
  { email: "pardonshumba2021@gmail.com", name: "Pardon Shumba" },
  { email: "tatendamakuvaza3@gmail.com", name: "Tatenda Makuvaza" },
];
async function main() {
  const matches = new Map();
  for (let page = 1; ; page++) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("Auth user listing failed. Check your server-only project configuration.");
    for (const user of data.users) {
      if (founders.some(f => f.email === user.email?.toLowerCase())) matches.set(user.email.toLowerCase(), user);
    }
    if (data.users.length < 1000) break;
  }
  // Validate both users before making profile changes.
  for (const founder of founders) {
    const user = matches.get(founder.email);
    if (!user?.email_confirmed_at) throw new Error(`An existing verified Auth user is required for ${founder.email}. Use supported Supabase Auth provisioning and email verification first.`);
  }
  const rows = founders.map(f => ({ id: matches.get(f.email).id, email: f.email, full_name: f.name, role: "owner" }));
  const { error } = await supabase.from("profiles").upsert(rows, { onConflict: "id" });
  if (error) throw new Error(`Profile promotion failed (${error.code || "unknown"}). Check schema/policies in the project administrator console.`);
  console.log("Both existing, verified founders promoted. No passwords changed. Apply the RLS repair if not already applied.");
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
