// Usage: node scripts/create-admin.js you@example.com
// Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY env vars
const email = process.argv[2];
if (!email) { console.log("Usage: node scripts/create-admin.js you@example.com"); process.exit(1); }
console.log(`Promote ${email} to owner in Supabase SQL Editor:`);
console.log(`UPDATE profiles SET role='owner' WHERE email='${email}';`);
console.log("Or use Supabase Dashboard → Table Editor → profiles → edit role.");
