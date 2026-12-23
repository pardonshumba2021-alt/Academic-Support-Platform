import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [founder, student, peer, staff, suspended, unverified, signedOut] = [1,2,3,4,5,6,7].map(id);
await db.exec(`
  create role anon; create role authenticated; create schema auth; create schema private; create schema storage;
  grant usage on schema auth, storage to authenticated, anon;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
  create table auth.users(id uuid primary key, email_confirmed_at timestamptz);
  create table public.profiles(id uuid primary key references auth.users(id), role text, full_name text, is_suspended boolean);
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
  create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text,metadata jsonb,created_at timestamptz default now());
  alter table storage.objects enable row level security;
  grant select,insert,delete,update on storage.objects to authenticated,anon;
  -- Existing broad storage policies must not open the new bucket.
  create policy storage_legacy_fixture on storage.objects for all using (true) with check (true);
  insert into auth.users values ('${founder}',now()),('${student}',now()),('${peer}',now()),('${staff}',now()),('${suspended}',now()),('${unverified}',null);
  insert into public.profiles values ('${founder}','owner','Founder One',false),('${student}','student','Student One',false),('${peer}','student','Student Two',false),('${staff}','admin','Staff Admin',false),('${suspended}','student','Suspended Student',true),('${unverified}','student','Unverified Student',false);
`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261223083546_student_community.sql',import.meta.url),'utf8'));

async function as(uid,sql,args=[],role='authenticated') {
  await db.exec(`begin; set local role ${role}; select set_config('request.jwt.claim.sub','${uid}',true);`);
  try { const out = await db.query(sql,args); await db.exec('commit'); return out.rows; }
  catch(e) { await db.exec('rollback'); throw e; }
}
async function post(who,scope,{group=null,parent=null,key=null}={}) {
  const [r] = await as(who,'select public.community_publish($1,$2,$3,$4,$5,$6,$7) id',[scope,group,parent,parent ? null : 'Example thread','Community test message',key,key ? 'fixture.pdf' : null]);
  return r.id;
}
const readPost = (who,postId) => as(who,'select * from public.community_posts where id=$1',[postId]);
const readFile = (who,key,role) => as(who,'select * from storage.objects where name=$1',[key],role);
const file = `${student}/${id(20)}`;
await as(student,`insert into storage.objects(bucket_id,name,metadata) values('student-community',$1,'{"mimetype":"application/pdf"}')`,[file]);
assert.equal((await readFile(student,file)).length,1);
assert.equal((await readFile(peer,file)).length,0);
await assert.rejects(as(peer,`insert into storage.objects(bucket_id,name,metadata) values('student-community',$1,'{}')`,[`${student}/${id(21)}`]),e=>e.code==='42501');
const thread = await post(student,'general');
const privateFeedback = await post(student,'feedback',{key:file});
const privateReply = await post(founder,'general',{parent:privateFeedback});
assert.equal((await readPost(student,privateReply))[0].scope,'feedback');
assert.equal((await readPost(student,privateReply))[0].author_name,'Founders');
assert.equal((await readPost(student,privateReply))[0].author_is_founder,true);
assert.equal((await readPost(founder,privateFeedback)).length,1);
assert.equal((await readFile(founder,file)).length,1);
assert.equal((await readFile(peer,file)).length,0);
assert.equal((await readPost(peer,privateFeedback)).length,0);
assert.equal((await readPost(peer,privateReply)).length,0);
assert.equal((await readFile(signedOut,file,'anon')).length,0);
await assert.rejects(post(peer,'general',{parent:privateFeedback}),e=>e.code==='42501');
await assert.rejects(post(founder,'general'),e=>e.code==='42501');
assert.equal((await as(student,'delete from storage.objects where name=$1 returning id',[file])).length,0);
assert.equal((await as(student,"update storage.objects set metadata='{}' where name=$1 returning id",[file])).length,0);
for (const blocked of [staff,suspended,unverified,signedOut]) {
  assert.equal((await readPost(blocked,thread)).length,0);
  assert.equal((await readFile(blocked,file)).length,0);
  await assert.rejects(post(blocked,'general'),e=>e.code==='42501');
}
await assert.rejects(as(signedOut,'select * from public.community_posts',[],'anon'),e=>e.code==='42501');
await assert.rejects(as(peer,"update public.community_posts set hidden=true where id=$1",[thread]),e=>e.code==='42501');
const [{ id: group }] = await as(student,"select public.community_create_group('Statistics Circle','Weekly practice discussions') id");
const groupFile = `${student}/${id(22)}`;
await as(student,`insert into storage.objects(bucket_id,name,metadata) values('student-community',$1,'{"mimetype":"application/pdf"}')`,[groupFile]);
const groupPost = await post(student,'group',{group,key:groupFile});
assert.equal((await as(peer,'select id from public.community_groups')).length,1);
assert.equal((await readPost(peer,groupPost)).length,0);
assert.equal((await readFile(peer,groupFile)).length,0);
await assert.rejects(post(peer,'group',{group}),e=>e.code==='42501');
await as(peer,'select public.community_join_group($1,true)',[group]);
assert.equal((await readPost(peer,groupPost)).length,1);
assert.equal((await readFile(peer,groupFile)).length,1);
assert.equal((await as(peer,'select student_id from public.community_memberships where group_id=$1',[group])).length,1);
const groupReply = await post(peer,'feedback',{parent:groupPost});
assert.equal((await readPost(peer,groupReply))[0].scope,'group');
assert.equal((await readPost(peer,groupReply))[0].group_id,group);
await assert.rejects(as(peer,'select public.community_moderate_group($1,true)',[group]),e=>e.code==='42501');
await as(founder,'select public.community_moderate_group($1,true)',[group]);
assert.equal((await readFile(peer,groupFile)).length,0);
assert.equal((await as(peer,'select id from public.community_groups')).length,0);
assert.equal((await readFile(founder,groupFile)).length,1);
await assert.rejects(post(peer,'group',{group}),e=>e.code==='42501');
await as(founder,'select public.community_moderate_group($1,false)',[group]);
assert.equal((await readFile(peer,groupFile)).length,1);
await assert.rejects(post(peer,'group',{parent:groupReply}),e=>e.code==='42501');
await as(peer,'select public.community_follow($1,true)',[groupPost]);
assert.equal((await as(peer,"select id from public.community_feed('following',null,0)")).length,2);
assert.equal((await as(student,'select * from public.community_follows')).length,0);
assert.equal((await as(founder,'select * from public.community_follows')).length,1);
await as(peer,'select public.community_join_group($1,false)',[group]);
assert.equal((await readFile(peer,groupFile)).length,0);
assert.equal((await as(peer,"select id from public.community_feed('following',null,0)")).length,1);
await assert.rejects(as(peer,'select public.community_moderate($1,true)',[thread]),e=>e.code==='42501');
const reply = await post(peer,'general',{parent:thread});
await as(founder,'select public.community_moderate($1,true)',[thread]);
assert.equal((await readPost(peer,thread)).length,0);
assert.equal((await readPost(peer,reply)).length,0);
assert.equal((await readPost(founder,reply)).length,1);
await as(founder,'select public.community_moderate($1,false)',[thread]);
assert.equal((await readPost(peer,reply)).length,1);
const orphan = `${student}/${id(23)}`;
await as(student,`insert into storage.objects(bucket_id,name,metadata) values('student-community',$1,'{"mimetype":"application/pdf"}')`,[orphan]);
assert.equal((await as(student,'delete from storage.objects where name=$1 returning id',[orphan])).length,1);
console.log('PASS: discussions, private feedback and replies, founder-only moderation, open group membership, file access before/after leaving, following, suspended/staff/anonymous denial, and restrictive storage guard.');
await db.close();
