import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [finance, student1, student2, former, suspended, suspendedFinance] = [1, 2, 3, 4, 5, 6].map(id);
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema private;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
  create table public.profiles(id uuid primary key, full_name text, student_code text, role text, is_suspended boolean);
  alter table public.profiles enable row level security;
  create function private.workspace_can(permission text) returns boolean language sql stable security definer as $$
    select permission = 'finance' and exists (select 1 from public.profiles where id = auth.uid() and role in ('owner','finance') and not is_suspended)
  $$;
  create table public.invoices(id uuid primary key default gen_random_uuid(), invoice_no text, student_id uuid references public.profiles(id), currency text, status text, due_date date, amount numeric, workspace_revision int);
  create table public.quotes(id uuid primary key default gen_random_uuid(), quote_no text, student_id uuid references public.profiles(id), currency text, status text, validity_until date, amount numeric, workspace_revision int);
  create table public.workspace_history(actor_id uuid, action text, entity text, record_id text, before_value jsonb, after_value jsonb);
  insert into public.profiles values
    ('${finance}','Finance User',null,'finance',false), ('${student1}','Example Student','ASP-0002','student',false),
    ('${student2}','Example Student','ASP-0003','student',false), ('${former}','Former Customer','ASP-0004','tutor',false),
    ('${suspended}','Suspended Student','ASP-0005','student',true), ('${suspendedFinance}','Suspended Finance',null,'finance',true);
  insert into public.invoices(invoice_no, student_id) values ('old', '${former}');
`);
const migration = (filename) => readFileSync(new URL(`../../supabase/migrations/${filename}`, import.meta.url), 'utf8');
await db.exec(migration('20261205230617_fix_workspace_save_record_after_value.sql'));
await db.exec(migration('20261223081246_add_finance_customer_lookup.sql'));
async function as(role, user, query, args = []) {
  await db.exec(`begin; set local role ${role}; select set_config('request.jwt.claim.sub','${user}',true);`);
  try { return (await db.query(query, args)).rows; }
  finally { await db.exec('rollback'); }
}
const search = (who, query, ids = []) => as('authenticated', who, 'select * from public.workspace_finance_customers($1,$2::uuid[])', [query, `{${ids.join(',')}}`]);
assert.deepEqual((await search(finance, 'example')).map((p) => p.student_code), ['ASP-0002', 'ASP-0003']);
assert.deepEqual((await search(finance, 'asp-0003')).map((p) => p.id), [student2]);
assert.deepEqual((await search(finance, student1)).map((p) => Object.keys(p).sort()), [['full_name', 'id', 'student_code']]);
assert.deepEqual((await search(finance, '', [former, finance, suspended])).map((p) => p.id), [former]);
for (const who of [student1, suspendedFinance, '']) assert.deepEqual(await search(who, ''), []);
await assert.rejects(as('anon', '', 'select * from public.workspace_finance_customers()'), (e) => e.code === '42501');
for (const [entity, key] of [['invoices','invoice_no'], ['quotes','quote_no']]) {
  for (const student_id of [student1, null]) {
    const [result] = await as('authenticated', finance, 'select public.workspace_save_record($1, null, $2::jsonb, 0) as saved', [entity, JSON.stringify({ [key]: 'T-1', status: 'draft', currency: 'USD', student_id })]);
    assert.equal(result.saved.student_id, student_id);
    assert.equal(result.saved.workspace_revision, 1);
  }
}
await db.close();
console.log('PASS: finance-only directory, name/code/UUID search, duplicate names, legacy links, and invoice/quote saves with linked or blank customer.');
