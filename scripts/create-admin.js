// Usage: node scripts/create-admin.js you@example.com
// Prints a safe SQL snippet to run in the Supabase SQL Editor (does not modify the DB directly).
const email = (process.argv[2] || "").trim().toLowerCase();
if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
  console.log("Usage: node scripts/create-admin.js you@example.com");
  process.exit(1);
}
const escaped = email.replace(/'/g, "''");
console.log(`Promote ${email} to owner in Supabase SQL Editor:`);
console.log(`UPDATE public.profiles SET role = 'owner' WHERE lower(email) = '${escaped}';`);
console.log("Or use Supabase Dashboard -> Table Editor -> profiles -> edit role.");
