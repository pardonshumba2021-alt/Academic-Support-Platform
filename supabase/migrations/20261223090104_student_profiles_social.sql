-- Student profiles, 24-hour stories, likes/dislikes, follows from profiles, blocks,
-- relevance-ranked suggestions and in-app activity. No public counts of users are exposed.

create table public.community_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  bio text not null default '' check (char_length(bio) <= 160),
  study_area text check (study_area is null or char_length(btrim(study_area)) between 2 and 80),
  interests text[] not null default '{}' check (cardinality(interests) <= 5),
  photo_key text unique,
  photo_type text check (photo_type is null or photo_type in ('image/jpeg','image/png','image/webp')),
  updated_at timestamptz not null default now(),
  check ((photo_key is null) = (photo_type is null))
);

create table public.community_stories (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null default '' check (char_length(body) <= 280),
  image_key text unique,
  image_type text check (image_type is null or image_type in ('image/jpeg','image/png','image/webp')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  hidden boolean not null default false,
  check ((image_key is null) = (image_type is null)),
  check (char_length(btrim(body)) > 0 or image_key is not null),
  check (expires_at <= created_at + interval '24 hours')
);
create index community_stories_author on public.community_stories (author_id, expires_at desc);

create table public.community_reactions (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  value smallint not null check (value in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, student_id)
);

create table public.community_blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.community_suggestion_dismissals (
  student_id uuid not null references public.profiles(id) on delete cascade,
  dismissed_id uuid not null references public.profiles(id) on delete cascade,
  primary key (student_id, dismissed_id),
  check (student_id <> dismissed_id)
);

create table public.community_notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete cascade,
  actor_name text not null,
  kind text not null check (kind in ('followed','liked')),
  post_id uuid references public.community_posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  check ((kind = 'liked') = (post_id is not null)),
  check (recipient_id <> actor_id)
);
create index community_notifications_inbox on public.community_notifications (recipient_id, created_at desc);

-- A student or founder may see another person's profile only if that person is an active, confirmed,
-- non-suspended student or founder and neither side has blocked the other.
create function private.community_visible_student(p_target uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.community_role() is not null and exists (
    select 1 from public.profiles t join auth.users u on u.id = t.id
    where t.id = p_target and u.email_confirmed_at is not null and not coalesce(t.is_suspended, false)
      and t.role::text in ('student','owner')
      and not exists (select 1 from public.community_blocks b where
        (b.blocker_id = (select auth.uid()) and b.blocked_id = p_target) or
        (b.blocker_id = p_target and b.blocked_id = (select auth.uid())))
  );
$$;

-- Post visibility now also honours blocks and suspensions, while founders keep oversight.
create or replace function private.community_can_read(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (private.community_role() = 'owner') or
    (private.community_role() = 'student' and not p.hidden and not root.hidden and
      private.community_visible_student(p.author_id) and private.community_visible_student(root.author_id) and
      case root.scope
        when 'feedback' then root.author_id = (select auth.uid())
        when 'group' then exists (select 1 from public.community_memberships m join public.community_groups g on g.id = m.group_id where m.group_id = root.group_id and m.student_id = (select auth.uid()) and not g.hidden)
        else true
      end)
    from public.community_posts p join public.community_posts root on root.id = coalesce(p.parent_id, p.id)
    where p.id = p_id), false);
$$;

-- Profile photos and story images use the same private bucket and are checked on every read.
-- Stories are visible only to the author, founders and students who follow the author.
create or replace function private.community_file_access(p_key text, p_upload boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_upload then
    coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text
      and p_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      and (select count(*) from storage.objects o where o.bucket_id = 'student-community' and o.name like (select auth.uid())::text || '/%' and o.created_at > now() - interval '1 day') < 35, false)
  else (
    coalesce((select private.community_can_read(p.id) from public.community_posts p where p.attachment_key = p_key),
      coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text, false))
    or exists (select 1 from public.community_profiles c where c.photo_key = p_key
      and (private.community_role() = 'owner' or private.community_visible_student(c.user_id)))
    or exists (select 1 from public.community_stories s where s.image_key = p_key and
      (private.community_role() = 'owner' or s.author_id = (select auth.uid()) or
       (not s.hidden and s.expires_at > now() and private.community_visible_student(s.author_id)
        and exists (select 1 from public.community_follows f where f.follower_id = (select auth.uid()) and f.followed_id = s.author_id))))
  ) end;
$$;

create or replace function private.community_file_unpublished(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text
    and not exists (select 1 from public.community_posts p where p.attachment_key = p_key)
    and not exists (select 1 from public.community_profiles c where c.photo_key = p_key)
    and not exists (select 1 from public.community_stories s where s.image_key = p_key), false);
$$;

revoke all on function private.community_visible_student(uuid) from public, anon;
grant execute on function private.community_visible_student(uuid) to authenticated;

alter table public.community_profiles enable row level security;
alter table public.community_stories enable row level security;
alter table public.community_reactions enable row level security;
alter table public.community_blocks enable row level security;
alter table public.community_suggestion_dismissals enable row level security;
alter table public.community_notifications enable row level security;
revoke all on public.community_profiles, public.community_stories, public.community_reactions, public.community_blocks,
  public.community_suggestion_dismissals, public.community_notifications from public, anon, authenticated;
grant select on public.community_profiles, public.community_stories, public.community_reactions, public.community_blocks,
  public.community_suggestion_dismissals, public.community_notifications to authenticated;

create policy community_profiles_read on public.community_profiles for select to authenticated
using (user_id = (select auth.uid()) or (select private.community_role()) = 'owner' or private.community_visible_student(user_id));
create policy community_stories_read on public.community_stories for select to authenticated
using ((select private.community_role()) = 'owner' or (
  (select private.community_role()) = 'student' and (author_id = (select auth.uid()) or
  (not hidden and expires_at > now() and private.community_visible_student(author_id)
    and exists (select 1 from public.community_follows f where f.follower_id = (select auth.uid()) and f.followed_id = author_id)))));
create policy community_reactions_read on public.community_reactions for select to authenticated
using (student_id = (select auth.uid()) or (select private.community_role()) = 'owner');
create policy community_blocks_read on public.community_blocks for select to authenticated
using (blocker_id = (select auth.uid()) or (select private.community_role()) = 'owner');
create policy community_dismissals_read on public.community_suggestion_dismissals for select to authenticated
using (student_id = (select auth.uid()));
create policy community_notifications_read on public.community_notifications for select to authenticated
using (recipient_id = (select auth.uid()));

-- Profile functions

create function public.community_save_profile(p_bio text, p_study_area text, p_interests text[], p_photo_key text, p_photo_type text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_bio text := btrim(coalesce(p_bio, '')); v_tags text[];
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if char_length(v_bio) > 160 then raise exception 'Bio must be 160 characters or fewer' using errcode = '22023'; end if;
  if cardinality(coalesce(p_interests, '{}'::text[])) > 5 then raise exception 'Choose up to 5 interests' using errcode = '22023'; end if;
  v_tags := array(select distinct btrim(t) from unnest(coalesce(p_interests, '{}'::text[])) t where btrim(t) <> '');
  if exists (select 1 from unnest(v_tags) t where char_length(t) > 30) then raise exception 'Interests must be 30 characters or fewer' using errcode = '22023'; end if;
  if p_photo_key is not null then
    if split_part(p_photo_key, '/', 1) <> v_uid::text or p_photo_key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      or p_photo_type not in ('image/jpeg','image/png','image/webp') then
      raise exception 'Invalid profile photo' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'student-community' and o.name = p_photo_key and o.metadata->>'mimetype' = p_photo_type) then
      raise exception 'Profile photo upload not found' using errcode = '22023';
    end if;
  end if;
  insert into public.community_profiles(user_id, bio, study_area, interests, photo_key, photo_type, updated_at)
  values (v_uid, v_bio, nullif(btrim(coalesce(p_study_area, '')), ''), v_tags, p_photo_key, p_photo_type, now())
  on conflict (user_id) do update set bio = excluded.bio, study_area = excluded.study_area, interests = excluded.interests,
    photo_key = excluded.photo_key, photo_type = excluded.photo_type, updated_at = now();
end;
$$;

create function public.community_profile(p_student uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_role text := private.community_role(); v_profile public.profiles%rowtype; v_extra public.community_profiles%rowtype;
begin
  if v_role is null then raise exception 'Community access required' using errcode = '42501'; end if;
  if p_student is distinct from v_uid and not (v_role = 'owner' or private.community_visible_student(p_student)) then
    raise exception 'This profile is unavailable' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = p_student;
  if not found then raise exception 'This profile is unavailable' using errcode = '42501'; end if;
  select * into v_extra from public.community_profiles where user_id = p_student;
  return jsonb_build_object(
    'id', p_student,
    'name', case when v_profile.role::text = 'owner' then 'Founders' else coalesce(nullif(btrim(v_profile.full_name), ''), 'Student') end,
    'is_founder', v_profile.role::text = 'owner',
    'is_self', p_student = v_uid,
    'bio', coalesce(v_extra.bio, ''),
    'study_area', v_extra.study_area,
    'interests', coalesce(to_jsonb(v_extra.interests), '[]'::jsonb),
    'has_photo', v_extra.photo_key is not null,
    'following', exists (select 1 from public.community_follows f where f.follower_id = v_uid and f.followed_id = p_student),
    'blocked', exists (select 1 from public.community_blocks b where b.blocker_id = v_uid and b.blocked_id = p_student)
  );
end;
$$;

create function public.community_follow_student(p_student uuid, p_follow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_name text; v_rows integer;
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if p_student = v_uid or not private.community_visible_student(p_student) then raise exception 'This profile is unavailable' using errcode = '42501'; end if;
  if p_follow then
    insert into public.community_follows(follower_id, followed_id) values (v_uid, p_student) on conflict do nothing;
    get diagnostics v_rows = row_count;
    if v_rows = 1 then
      select coalesce(nullif(btrim(full_name), ''), 'Student') into v_name from public.profiles where id = v_uid;
      insert into public.community_notifications(recipient_id, actor_id, actor_name, kind) values (p_student, v_uid, left(v_name, 120), 'followed');
    end if;
  else
    delete from public.community_follows where follower_id = v_uid and followed_id = p_student;
  end if;
end;
$$;

create function public.community_block(p_student uuid, p_block boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if p_student = v_uid or not exists (select 1 from public.profiles where id = p_student) then raise exception 'This profile is unavailable' using errcode = '42501'; end if;
  if p_block then
    insert into public.community_blocks(blocker_id, blocked_id) values (v_uid, p_student) on conflict do nothing;
    delete from public.community_follows where (follower_id = v_uid and followed_id = p_student) or (follower_id = p_student and followed_id = v_uid);
  else
    delete from public.community_blocks where blocker_id = v_uid and blocked_id = p_student;
  end if;
end;
$$;

create function public.community_dismiss_suggestion(p_student uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if p_student = v_uid then raise exception 'Invalid suggestion' using errcode = '22023'; end if;
  insert into public.community_suggestion_dismissals(student_id, dismissed_id) values (v_uid, p_student) on conflict do nothing;
end;
$$;

-- Suggestions rank by relevance and never return totals. Founders are always offered first.
create function public.community_suggestions(p_limit integer default 10) returns table(user_id uuid, name text, study_area text, is_founder boolean, has_photo boolean, reason text)
language plpgsql stable security definer set search_path = '' as $$
#variable_conflict use_column
declare v_uid uuid := auth.uid(); v_area text;
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  select cp.study_area into v_area from public.community_profiles cp where cp.user_id = v_uid;
  return query
  with candidates as (
    select t.id as cid, t.role::text as crole, coalesce(nullif(btrim(t.full_name), ''), 'Student') as cname,
      cp.study_area as carea, cp.photo_key is not null as cphoto
    from public.profiles t
    join auth.users u on u.id = t.id
    left join public.community_profiles cp on cp.user_id = t.id
    where t.id <> v_uid and u.email_confirmed_at is not null and not coalesce(t.is_suspended, false)
      and t.role::text in ('student','owner')
      and not exists (select 1 from public.community_follows f where f.follower_id = v_uid and f.followed_id = t.id)
      and not exists (select 1 from public.community_blocks b where (b.blocker_id = v_uid and b.blocked_id = t.id) or (b.blocker_id = t.id and b.blocked_id = v_uid))
      and not exists (select 1 from public.community_suggestion_dismissals d where d.student_id = v_uid and d.dismissed_id = t.id)
  ), scored as (
    select c.*,
      (c.crole = 'owner') as is_staff,
      (v_area is not null and c.carea is not null and lower(c.carea) = lower(v_area)) as same_area,
      exists (select 1 from public.community_memberships m1
        join public.community_memberships m2 on m2.group_id = m1.group_id
        join public.community_groups g on g.id = m1.group_id
        where m1.student_id = v_uid and m2.student_id = c.cid and not g.hidden) as same_group,
      exists (select 1 from public.community_posts p where p.author_id = c.cid and p.parent_id is null
        and p.scope <> 'feedback' and not p.hidden and p.created_at > now() - interval '7 days') as active
    from candidates c
  )
  select s.cid, s.cname, s.carea, s.is_staff, s.cphoto,
    case when s.is_staff then 'Academic Support team'
         when s.same_area then 'Studies ' || s.carea
         when s.same_group then 'In your peer group'
         when s.active then 'Active this week'
         else 'Suggested for you' end
  from scored s
  order by ((case when s.is_staff then 100 else 0 end) + (case when s.same_area then 60 else 0 end)
    + (case when s.same_group then 50 else 0 end) + (case when s.active then 30 else 0 end)) desc,
    md5(v_uid::text || s.cid::text || current_date::text)
  limit least(greatest(coalesce(p_limit, 10), 1), 10);
end;
$$;

-- Reactions: likes are public as counts; dislikes are private and never counted or notified.
create function public.community_react(p_post uuid, p_value integer) returns void
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_author uuid; v_scope text; v_name text;
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if p_value not in (-1, 0, 1) then raise exception 'Invalid reaction' using errcode = '22023'; end if;
  select p.author_id, p.scope into v_author, v_scope from public.community_posts p where p.id = p_post and not p.hidden;
  if not found or v_scope = 'feedback' or not private.community_can_read(p_post) or not private.community_visible_student(v_author) then
    raise exception 'This post is unavailable' using errcode = '42501';
  end if;
  if p_value = 0 then
    delete from public.community_reactions where post_id = p_post and student_id = v_uid;
  else
    insert into public.community_reactions(post_id, student_id, value) values (p_post, v_uid, p_value)
    on conflict (post_id, student_id) do update set value = excluded.value, created_at = now();
    if p_value = 1 and v_author <> v_uid and not exists (select 1 from public.community_notifications n
      where n.recipient_id = v_author and n.actor_id = v_uid and n.kind = 'liked' and n.post_id = p_post) then
      select coalesce(nullif(btrim(full_name), ''), 'Student') into v_name from public.profiles where id = v_uid;
      insert into public.community_notifications(recipient_id, actor_id, actor_name, kind, post_id)
      values (v_author, v_uid, left(v_name, 120), 'liked', p_post);
    end if;
  end if;
end;
$$;

create function public.community_post_reactions(p_ids uuid[]) returns table(post_id uuid, likes bigint, mine integer)
language sql stable security definer set search_path = '' as $$
  select p.id, count(r.student_id) filter (where r.value = 1),
    (max(r.value) filter (where r.student_id = (select auth.uid())))::integer
  from public.community_posts p
  left join public.community_reactions r on r.post_id = p.id
  where p.id = any(p_ids) and private.community_can_read(p.id)
  group by p.id;
$$;

-- Stories: text and/or one image, visible for 24 hours to students who follow the author.
create function public.community_publish_story(p_body text, p_image_key text, p_image_type text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if (select count(*) from public.community_stories where author_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Daily story limit reached' using errcode = '22023';
  end if;
  if p_image_key is not null then
    if split_part(p_image_key, '/', 1) <> v_uid::text or p_image_key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      or p_image_type not in ('image/jpeg','image/png','image/webp') then
      raise exception 'Invalid story image' using errcode = '22023';
    end if;
    if not exists (select 1 from storage.objects o where o.bucket_id = 'student-community' and o.name = p_image_key and o.metadata->>'mimetype' = p_image_type) then
      raise exception 'Story image upload not found' using errcode = '22023';
    end if;
  end if;
  insert into public.community_stories(author_id, body, image_key, image_type)
  values (v_uid, v_body, p_image_key, p_image_type) returning id into v_id;
  return v_id;
end;
$$;

create function public.community_delete_story(p_story uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v_key text;
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  delete from public.community_stories where id = p_story and author_id = auth.uid() returning image_key into v_key;
  if not found then raise exception 'Story unavailable' using errcode = '42501'; end if;
  return v_key;
end;
$$;

create function public.community_moderate_story(p_story uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.community_role() is distinct from 'owner' then raise exception 'Founder access required' using errcode = '42501'; end if;
  update public.community_stories set hidden = p_hidden where id = p_story;
end;
$$;

-- Own stories plus stories from students the viewer follows. RLS still applies to every row.
create function public.community_stories_feed() returns setof public.community_stories
language sql stable security invoker set search_path = '' as $$
  select s.* from public.community_stories s
  where s.expires_at > now() and (s.author_id = (select auth.uid())
    or (not s.hidden and exists (select 1 from public.community_follows f where f.follower_id = (select auth.uid()) and f.followed_id = s.author_id)))
  order by s.created_at desc limit 30;
$$;

create function public.community_mark_notifications_read() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  update public.community_notifications set read_at = now() where recipient_id = auth.uid() and read_at is null;
end;
$$;

revoke all on function public.community_save_profile(text,text,text[],text,text), public.community_profile(uuid),
  public.community_follow_student(uuid,boolean), public.community_block(uuid,boolean), public.community_dismiss_suggestion(uuid),
  public.community_suggestions(integer), public.community_react(uuid,integer), public.community_post_reactions(uuid[]),
  public.community_publish_story(text,text,text), public.community_delete_story(uuid), public.community_moderate_story(uuid,boolean),
  public.community_stories_feed(), public.community_mark_notifications_read() from public, anon;
grant execute on function public.community_save_profile(text,text,text[],text,text), public.community_profile(uuid),
  public.community_follow_student(uuid,boolean), public.community_block(uuid,boolean), public.community_dismiss_suggestion(uuid),
  public.community_suggestions(integer), public.community_react(uuid,integer), public.community_post_reactions(uuid[]),
  public.community_publish_story(text,text,text), public.community_delete_story(uuid), public.community_moderate_story(uuid,boolean),
  public.community_stories_feed(), public.community_mark_notifications_read() to authenticated;
