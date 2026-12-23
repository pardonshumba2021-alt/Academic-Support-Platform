import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const db = new PGlite();
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const [founder, student, peer, staff, suspended, unverified, signedOut, thirdStudent] = [1,2,3,4,5,6,7,8].map(id);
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
  create policy storage_legacy_fixture on storage.objects for all using (true) with check (true);
  insert into auth.users values ('${founder}',now()),('${student}',now()),('${peer}',now()),('${staff}',now()),('${suspended}',now()),('${unverified}',null),('${thirdStudent}',now());
  insert into public.profiles values ('${founder}','owner','Founder One',false),('${student}','student','Student One',false),('${peer}','student','Student Two',false),('${staff}','admin','Staff Admin',false),('${suspended}','student','Suspended Student',true),('${unverified}','student','Unverified Student',false),('${thirdStudent}','student','Student Three',false);
`);
await db.exec(readFileSync(new URL('../../supabase/migrations/20261223083546_student_community.sql',import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261223090104_student_profiles_social.sql',import.meta.url),'utf8'));
await db.exec(readFileSync(new URL('../../supabase/migrations/20261223092222_student_video_sharing.sql',import.meta.url),'utf8'));

async function as(uid,sql,args=[],role='authenticated') {
  await db.exec(`begin; set local role ${role}; select set_config('request.jwt.claim.sub','${uid}',true);`);
  try { const out = await db.query(sql,args); await db.exec('commit'); return out.rows; }
  catch(e) { await db.exec('rollback'); throw e; }
}
const fileRow = (who,key,role) => as(who,'select * from storage.objects where name=$1',[key],role);
const insertFile = (who,key,mime) => as(who,`insert into storage.objects(bucket_id,name,metadata) values('student-community',$1,$2)`,[key,JSON.stringify({mimetype:mime})]);
const post = async (who,scope,{group=null,parent=null}={}) => {
  const [r] = await as(who,'select public.community_publish($1,$2,$3,$4,$5,$6,$7) id',[scope,group,parent,parent ? null : 'Profile thread','Profile test message',null,null]);
  return r.id;
};
const readPost = (who,postId) => as(who,'select * from public.community_posts where id=$1',[postId]);
const notifications = (who) => as(who,'select kind, actor_name, post_id, read_at from public.community_notifications order by created_at');

// Profile photo
const photo = `${student}/${id(30)}`;
await insertFile(student,photo,'image/jpeg');
await as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['Accounting student who loves spreadsheets','Accounting',['Excel','Budgets'],photo,'image/jpeg']);
assert.equal((await fileRow(student,photo)).length,1);
assert.equal((await fileRow(peer,photo)).length,1, 'peers can view profile photos of visible students');
assert.equal((await fileRow(suspended,photo)).length,0);
assert.equal((await fileRow(signedOut,photo,'anon')).length,0);
assert.equal((await fileRow(unverified,photo)).length,0);
const [profileForPeer] = await as(peer,'select public.community_profile($1) p',[student]);
assert.equal(profileForPeer.p.name,'Student One');
assert.equal(profileForPeer.p.has_photo,true);
assert.equal(profileForPeer.p.following,false);
assert.equal(profileForPeer.p.bio,'Accounting student who loves spreadsheets');
assert.equal(profileForPeer.p.study_area,'Accounting');
assert.deepEqual(profileForPeer.p.interests,['Excel','Budgets']);
await assert.rejects(as(peer,'select public.community_profile($1)',[unverified]),e=>e.code==='42501');
await assert.rejects(as(peer,'select public.community_profile($1)',[suspended]),e=>e.code==='42501');
await assert.rejects(as(peer,'select public.community_profile($1)',[staff]),e=>e.code==='42501');
await assert.rejects(as(signedOut,'select public.community_profile($1)',[student],'anon'),e=>e.code==='42501');
assert.equal((await as(student,'select user_id from public.community_profiles')).length,1);
assert.equal((await as(peer,'select user_id from public.community_profiles')).length,1, 'peers see only visible student profiles');
await assert.rejects(as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['x'.repeat(161),'Accounting',[],null,null]),e=>e.code==='22023');
await assert.rejects(as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['ok',null,['a','b','c','d','e','f'],null,null]),e=>e.code==='22023');
await assert.rejects(as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['ok',null,[],`${peer}/${id(31)}`,'image/jpeg']),e=>e.code==='22023');
await assert.rejects(as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['ok',null,[],photo,'image/png']),e=>e.code==='22023');

// Founders can view profiles for oversight; staff cannot.
assert.equal((await as(founder,'select public.community_profile($1) p',[student]))[0].p.id,student);
assert.equal((await fileRow(founder,photo)).length,1);

// Following from profile sends a notification once; unfollow stops feed inclusion.
await as(peer,'select public.community_follow_student($1,true)',[student]);
await as(peer,'select public.community_follow_student($1,true)',[student]);
assert.equal((await as(student,'select kind, actor_name from public.community_notifications')).length,1);
assert.equal((await as(student,'select kind from public.community_notifications'))[0].kind,'followed');
assert.equal((await as(peer,'select kind from public.community_notifications')).length,0, 'notifications stay private to recipients');
assert.equal((await as(peer,'select public.community_profile($1) p',[student]))[0].p.following,true);
await assert.rejects(as(peer,'select public.community_follow_student($1,true)',[staff]),e=>e.code==='42501');
await assert.rejects(as(peer,'select public.community_follow_student($1,true)',[suspended]),e=>e.code==='42501');
await assert.rejects(as(peer,'select public.community_follow_student($1,true)',[peer]),e=>e.code==='42501');

// Stories: follow-only visibility, 24-hour expiry, image access and deletion.
const storyImage = `${student}/${id(32)}`;
await insertFile(student,storyImage,'image/png');
const storyText = await as(student,'select public.community_publish_story($1,null,null) id',['Finished my first NGO report today']);
const storyPic = await as(student,'select public.community_publish_story($1,$2,$3) id',['With a photo',storyImage,'image/png']);
assert.equal((await as(peer,'select id from public.community_stories')).length,2, 'followers see stories');
assert.equal((await as(peer,'select id from public.community_stories_feed()')).length,2);
assert.equal((await fileRow(peer,storyImage)).length,1);
assert.equal((await as(thirdStudent,'select id from public.community_stories')).length,0, 'non-followers do not see stories');
assert.equal((await fileRow(thirdStudent,storyImage)).length,0);
await as(founder,'select public.community_moderate_story($1,true)',[storyPic[0].id]);
assert.equal((await as(peer,'select id from public.community_stories')).length,1);
assert.equal((await fileRow(peer,storyImage)).length,0);
assert.equal((await as(founder,'select id from public.community_stories')).length,2);
await as(founder,'select public.community_moderate_story($1,false)',[storyPic[0].id]);
await db.exec(`update public.community_stories set expires_at = now() - interval '1 minute' where id = '${storyPic[0].id}'`);
assert.equal((await as(peer,'select id from public.community_stories')).length,1, 'expired stories disappear');
assert.equal((await fileRow(peer,storyImage)).length,0, 'expired story images disappear');
await assert.rejects(as(student,'select public.community_publish_story($1,$2,$3)',['',`${peer}/${id(33)}`,'image/png']),e=>e.code==='22023');
await assert.rejects(as(student,'select public.community_publish_story($1,null,null)',['   ']),e=>e.code==='23514');
const deletedKey = await as(student,'select public.community_delete_story($1) key',[storyPic[0].id]);
assert.equal(deletedKey[0].key,storyImage);
assert.equal((await as(student,'delete from storage.objects where name=$1 returning id',[storyImage])).length,1, 'unreferenced story image can be deleted');
await assert.rejects(as(peer,'select public.community_delete_story($1)',[storyText[0].id]),e=>e.code==='42501');

// Likes and dislikes: likes are counted, dislikes are private and never notify.
const thread = await post(student,'general');
const reply = await post(peer,'general',{parent:thread});
await as(thirdStudent,'select public.community_react($1,1)',[thread]);
await as(peer,'select public.community_react($1,1)',[thread]);
await as(peer,'select public.community_react($1,-1)',[reply]);
await as(student,'select public.community_react($1,-1)',[reply]);
assert.equal(Number((await as(student,'select * from public.community_post_reactions($1)',[[thread]]))[0].likes),2);
assert.equal((await as(student,'select * from public.community_post_reactions($1)',[[thread]]))[0].mine,null);
assert.equal((await as(peer,'select * from public.community_post_reactions($1)',[[thread]]))[0].mine,1);
const replyStats = await as(student,'select * from public.community_post_reactions($1)',[[reply]]);
assert.equal(Number(replyStats[0].likes),0, 'dislikes are not counted publicly');
assert.equal((await as(student,'select kind from public.community_notifications where kind = $1',['liked'])).length,2, 'likes notify once per liker');
assert.equal((await as(peer,'select kind from public.community_notifications')).length,0);
await as(thirdStudent,'select public.community_react($1,0)',[thread]);
assert.equal(Number((await as(student,'select * from public.community_post_reactions($1)',[[thread]]))[0].likes),1);
await as(student,'select public.community_react($1,1)',[thread]);
assert.equal((await as(student,'select kind from public.community_notifications where kind = $1',['liked'])).length,2, 'self-likes do not notify');
await assert.rejects(as(peer,'select public.community_react($1,1)',[await post(student,'feedback')]),e=>e.code==='42501');
await assert.rejects(as(peer,'select public.community_react($1,2)',[thread]),e=>e.code==='22023');
await assert.rejects(as(signedOut,'select public.community_react($1,1)',[thread],'anon'),e=>e.code==='42501');
await as(founder,'select public.community_moderate($1,true)',[thread]);
await assert.rejects(as(peer,'select public.community_react($1,1)',[thread]),e=>e.code==='42501');
await as(founder,'select public.community_moderate($1,false)',[thread]);

// Blocks: hide profile, posts, photos, follows and suggestions in both directions.
await as(student,'select public.community_block($1,true)',[peer]);
await assert.rejects(as(peer,'select public.community_profile($1)',[student]),e=>e.code==='42501');
assert.equal((await readPost(peer,thread)).length,0);
assert.equal((await fileRow(peer,photo)).length,0);
assert.equal((await as(peer,'select id from public.community_stories')).length,0);
assert.equal((await as(peer,'select * from public.community_follows')).length,0);
assert.equal((await as(student,'select * from public.community_follows')).length,0);
assert.equal((await as(student,'select user_id from public.community_suggestions()')).some((row) => row.user_id === peer),false);
await assert.rejects(as(peer,'select public.community_follow_student($1,true)',[student]),e=>e.code==='42501');
await as(student,'select public.community_block($1,false)',[peer]);
assert.equal((await readPost(peer,thread)).length,1);
assert.equal((await fileRow(peer,photo)).length,1);

// Suggestions: founders first, relevance next, no counts, no blocked, followed, dismissed, unverified or suspended users.
await as(student,'select public.community_follow_student($1,false)',[peer]);
const suggestions = await as(thirdStudent,'select * from public.community_suggestions(10)');
assert.equal(suggestions[0].is_founder,true);
assert.equal(suggestions[0].reason,'Academic Support team');
assert.equal(suggestions.some((row) => row.user_id === thirdStudent),false, 'never suggest self');
assert.equal(suggestions.some((row) => row.user_id === unverified || row.user_id === suspended || row.user_id === staff),false);
assert.equal(Object.keys(suggestions[0]).includes('count'),false);
const beforeDismiss = await as(peer,'select * from public.community_suggestions(10)');
assert.ok(beforeDismiss.some((row) => row.user_id === thirdStudent), 'suggestions include students who are in the same discoverable context');
await as(peer,'select public.community_dismiss_suggestion($1)',[thirdStudent]);
assert.equal((await as(peer,'select * from public.community_suggestions(10)')).some((row) => row.user_id === thirdStudent),false);
assert.equal((await as(peer,'select * from public.community_suggestions(1)')).length,1);
await assert.rejects(as(signedOut,'select * from public.community_suggestions(10)',[],'anon'),e=>e.code==='42501');

// Profile photo replacement: old photo is deletable only after it is no longer referenced.
const newPhoto = `${student}/${id(34)}`;
await insertFile(student,newPhoto,'image/webp');
await as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['Updated bio','Accounting',['Excel'],newPhoto,'image/webp']);
assert.equal((await as(student,'delete from storage.objects where name=$1 returning id',[photo])).length,1);
assert.equal((await fileRow(peer,newPhoto)).length,1);

// Notifications can be marked read by the recipient only.
await as(student,'select public.community_mark_notifications_read()');
assert.equal((await notifications(student)).every((row) => row.read_at !== null),true);


// Short video: posts and stories accept MP4/WebM, reject other types, and follow the same visibility rules.
const videoPost = `${student}/${id(40)}`;
await insertFile(student,videoPost,'video/mp4');
const videoThread = await as(student,'select public.community_publish($1,$2,$3,$4,$5,$6,$7) id',['general',null,null,'Two-minute video tip','Watch this short walkthrough',videoPost,'walkthrough.mp4']);
assert.equal((await readPost(peer,videoThread[0].id)).length,1,'peers can read video posts they can access');
assert.equal((await readPost(peer,videoThread[0].id))[0].attachment_type,'video/mp4');
assert.equal((await fileRow(peer,videoPost)).length,1,'video attachments follow post visibility');
assert.equal((await fileRow(thirdStudent,videoPost)).length,1,'video attachments on open threads are visible to students');
const badVideo = `${student}/${id(41)}`;
await insertFile(student,badVideo,'video/quicktime');
await assert.rejects(as(student,'select public.community_publish($1,$2,$3,$4,$5,$6,$7) id',['general',null,null,'Unsupported format','Body',badVideo,'clip.mov']),e=>e.code==='22023');
const storyVideo = `${student}/${id(42)}`;
await insertFile(student,storyVideo,'video/webm');
await as(peer,'select public.community_follow_student($1,true)',[student]);
await as(student,'select public.community_publish_story($1,$2,$3) id',['',storyVideo,'video/webm']);
assert.equal((await as(peer,'select id from public.community_stories where image_key=$1',[storyVideo])).length,1,'followers see video stories');
assert.equal((await fileRow(peer,storyVideo)).length,1,'followers can stream story video');
assert.equal((await fileRow(thirdStudent,storyVideo)).length,0,'non-followers cannot stream story video');
await assert.rejects(as(student,'select public.community_publish_story($1,$2,$3) id',['',badVideo,'video/quicktime']),e=>e.code==='22023');
await assert.rejects(as(student,'select public.community_save_profile($1,$2,$3,$4,$5)',['Bio',null,[],storyVideo,'video/webm']),e=>e.code==='22023','profile photos stay images only');
console.log('PASS: student profiles, photo visibility, follow notifications, 24-hour stories, likes and private dislikes, blocks, suggestions and profile photo lifecycle.');
await db.close();
