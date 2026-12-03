import { PGlite } from '@electric-sql/pglite';
import { readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const db = new PGlite();
const results = [];
const owner1='11111111-1111-4111-8111-111111111111';
const owner2='22222222-2222-4222-8222-222222222222';
const student='33333333-3333-4333-8333-333333333333';
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as $$
 select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;
grant usage on schema auth, public to authenticated, anon;
grant execute on function auth.uid() to authenticated, anon;
create table auth.users(id uuid primary key, email text unique, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}');
create type public.user_role as enum ('student','tutor','reviewer','admin','finance','owner');
create table public.profiles (
 id uuid primary key references auth.users(id), email text unique not null,
 full_name text not null, role public.user_role not null default 'student',
 phone text, avatar_url text, is_suspended boolean default false,
 conflict_declared text, created_at timestamptz default now(), updated_at timestamptz default now()
);
insert into auth.users(id,email,email_confirmed_at) values
 ('${owner1}','pardonshumba2021@gmail.com',now()),
 ('${owner2}','tatendamakuvaza3@gmail.com',now()),
 ('${student}','student@example.test',now());
insert into public.profiles(id,email,full_name,role) select id,email,email,
 case when id='${student}' then 'student'::public.user_role else 'owner'::public.user_role end from auth.users;
alter table public.profiles enable row level security;
grant all on public.profiles to authenticated;
create policy "own profile" on public.profiles for select using (auth.uid() = id);
create policy "admin all profiles" on public.profiles for select using (exists (select 1 from public.profiles p where p.id=auth.uid() and p.role in ('admin','owner')));
create policy "insert own profile" on public.profiles for insert with check(auth.uid()=id);
create policy "update own profile" on public.profiles for update using(auth.uid()=id);
`);
async function asUser(id, query) {
 await db.exec(`begin; set local role authenticated; select set_config('request.jwt.claim.sub','${id}',true);`);
 try { const result=await db.query(query); await db.exec('commit'); return result; }
 catch(e) {await db.exec('rollback'); throw e;}
}
async function expectFailure(fn, code, label) {
 await assert.rejects(fn, e=>e.code===code); results.push('PASS: '+label);
}
await expectFailure(()=>asUser(owner1,'select role from public.profiles'), '42P17','Original repository policy reproduces infinite recursion (42P17)');
const migration=readFileSync(new URL('../../supabase/repair_founder_access.sql',import.meta.url),'utf8');
await db.exec(migration); results.push('PASS: Repair migration executes');
await db.exec(migration); results.push('PASS: Repair can be run a second time');
for (const id of [owner1, owner2]) {
 const res=await asUser(id,`select role from public.profiles where id='${id}'`);
 assert.equal(res.rows[0].role,'owner');
 const all=await asUser(id,'select * from public.profiles'); assert.equal(all.rows.length,3);
 results.push('PASS: Founder reads own owner role and all profiles: '+id);
}
let res=await asUser(student,'select * from public.profiles'); assert.equal(res.rows.length,1);
results.push('PASS: Student sees only own profile');
await expectFailure(()=>asUser(student,`update public.profiles set role='owner' where id='${student}'`),'42501','Student cannot self-promote');
await expectFailure(()=>asUser(student,`update public.profiles set is_suspended=false where id='${student}'`),'42501','Student cannot change suspension');
await expectFailure(()=>asUser(student,`update public.profiles set email='pardonshumba2021@gmail.com' where id='${student}'`),'42501','Student cannot change profile identity');
await asUser(student,`update public.profiles set full_name='Student Updated' where id='${student}'`);
res=await asUser(student,'select full_name from public.profiles'); assert.equal(res.rows[0].full_name,'Student Updated');
results.push('PASS: Student can update permitted own fields');
res=await asUser(student,`update public.profiles set full_name='Intruder' where id='${owner1}' returning id`); assert.equal(res.rows.length,0);
results.push('PASS: Student cannot edit another profile');
await db.exec(`update public.profiles set is_suspended=true where id='${owner1}'`);
res=await asUser(owner1,'select * from public.profiles');assert.equal(res.rows.length,1);
results.push('PASS: Suspended owner loses all-profiles visibility');
await db.exec(`update public.profiles set is_suspended=false where id='${owner1}'`);
await db.exec(`begin; set local role anon;`);
await assert.rejects(()=>db.query('select * from public.profiles'),e=>e.code==='42501');await db.exec('rollback');
results.push('PASS: Anonymous cannot read profiles');
await db.exec(`insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
values ('44444444-4444-4444-8444-444444444444','new@example.test',null,'{"role":"owner","full_name":"New Student"}');`);
res=await db.query(`select role,full_name from public.profiles where email='new@example.test'`);
assert.equal(res.rows[0].role,'student');assert.equal(res.rows[0].full_name,'New Student');
results.push('PASS: Signup trigger creates student profile and ignores requested owner metadata');

await db.exec(`create table public.enquiries(id uuid primary key, name text, message text); alter table public.enquiries enable row level security;
insert into public.enquiries values ('55555555-5555-4555-8555-555555555555','Example learner','Private enquiry');`);
const readerMigration=readFileSync(new URL('../../supabase/workspace_read_access.sql',import.meta.url),'utf8');
await db.exec(readerMigration);await db.exec(readerMigration);
results.push('PASS: Workspace enquiry reader migration executes and is rerunnable');
res=await asUser(owner1,'select * from public.enquiries');assert.equal(res.rows.length,1);
results.push('PASS: Owner can read enquiries');
res=await asUser(student,'select * from public.enquiries');assert.equal(res.rows.length,0);
results.push('PASS: Student cannot read enquiries');
await db.exec(`update public.profiles set is_suspended=true where id='${owner1}'`);
res=await asUser(owner1,'select * from public.enquiries');assert.equal(res.rows.length,0);
results.push('PASS: Suspended owner cannot read enquiries');
await db.exec(`update public.profiles set is_suspended=false where id='${owner1}'`);
const summary='Local PostgreSQL-engine regression tests (PGlite). Not a live Supabase login test.\n\n'+results.join('\n')+'\n';
console.log(summary);
await db.close();
