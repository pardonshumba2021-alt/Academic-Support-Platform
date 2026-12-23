-- Student discussions and private founder feedback. No direct messages.
create table public.community_groups (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id),
  name text not null check (char_length(btrim(name)) between 3 and 70),
  description text not null check (char_length(btrim(description)) between 8 and 500),
  created_at timestamptz not null default now(),
  hidden boolean not null default false
);
create unique index community_group_unique_name on public.community_groups (lower(btrim(name)));
create table public.community_memberships (
  group_id uuid not null references public.community_groups(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  primary key (student_id, group_id)
);
create table public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id),
  author_name text not null,
  author_is_founder boolean not null default false,
  scope text not null check (scope in ('general', 'experiences', 'questions', 'group', 'feedback')),
  group_id uuid references public.community_groups(id),
  parent_id uuid references public.community_posts(id),
  title text,
  body text not null check (char_length(btrim(body)) between 1 and 5000),
  attachment_key text unique,
  attachment_name text,
  attachment_type text,
  created_at timestamptz not null default now(),
  hidden boolean not null default false,
  check ((scope = 'group') = (group_id is not null)),
  check ((parent_id is null and title is not null and char_length(btrim(title)) between 3 and 140) or (parent_id is not null and title is null)),
  check ((attachment_key is null and attachment_name is null and attachment_type is null) or
         (attachment_key is not null and attachment_name is not null and attachment_type is not null))
);
create index community_posts_feed on public.community_posts (created_at desc, id) where parent_id is null;
create index community_posts_replies on public.community_posts (parent_id, created_at, id) where parent_id is not null;
create index community_posts_author on public.community_posts (author_id, created_at desc);
create index community_posts_group on public.community_posts (group_id, created_at desc) where group_id is not null;
create table public.community_follows (
  follower_id uuid not null references public.profiles(id) on delete cascade,
  followed_id uuid not null references public.profiles(id) on delete cascade,
  primary key (follower_id, followed_id),
  check (follower_id <> followed_id)
);

create function private.community_role() returns text
language sql stable security definer set search_path = '' as $$
  select p.role::text from public.profiles p join auth.users u on u.id = p.id
  where p.id = (select auth.uid()) and u.email_confirmed_at is not null
    and not coalesce(p.is_suspended, false) and p.role::text in ('student', 'owner');
$$;
create function private.community_can_read(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select (private.community_role() = 'owner') or
    (private.community_role() = 'student' and not p.hidden and not root.hidden and
      case root.scope
        when 'feedback' then root.author_id = (select auth.uid())
        when 'group' then exists (select 1 from public.community_memberships m join public.community_groups g on g.id = m.group_id where m.group_id = root.group_id and m.student_id = (select auth.uid()) and not g.hidden)
        else true
      end)
    from public.community_posts p join public.community_posts root on root.id = coalesce(p.parent_id, p.id)
    where p.id = p_id), false);
$$;
-- The same visibility rule protects files even if someone knows the object path.
create function private.community_file_access(p_key text, p_upload boolean default false) returns boolean
language sql stable security definer set search_path = '' as $$
  select case when p_upload then
    coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text
      and p_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      and (select count(*) from storage.objects o where o.bucket_id = 'student-community' and o.name like (select auth.uid())::text || '/%' and o.created_at > now() - interval '1 day') < 35, false)
  else coalesce((select private.community_can_read(p.id) from public.community_posts p where p.attachment_key = p_key),
    coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text, false)) end;
$$;
create function private.community_file_unpublished(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.community_role() in ('student','owner') and split_part(p_key, '/', 1) = (select auth.uid())::text
    and not exists (select 1 from public.community_posts p where p.attachment_key = p_key), false);
$$;
revoke all on function private.community_role(), private.community_can_read(uuid), private.community_file_access(text,boolean), private.community_file_unpublished(text) from public, anon;
grant execute on function private.community_role(), private.community_can_read(uuid), private.community_file_access(text,boolean), private.community_file_unpublished(text) to authenticated;

alter table public.community_groups enable row level security;
alter table public.community_memberships enable row level security;
alter table public.community_posts enable row level security;
alter table public.community_follows enable row level security;
revoke all on public.community_groups, public.community_memberships, public.community_posts, public.community_follows from public, anon, authenticated;
grant select on public.community_groups, public.community_memberships, public.community_posts, public.community_follows to authenticated;
create policy community_groups_read on public.community_groups for select to authenticated using ((select private.community_role()) = 'owner' or ((select private.community_role()) = 'student' and not hidden));
create policy community_members_read on public.community_memberships for select to authenticated
using ((select private.community_role()) = 'owner' or ((select private.community_role()) = 'student' and student_id = (select auth.uid())));
create policy community_posts_read on public.community_posts for select to authenticated using (private.community_can_read(id));
create policy community_follows_read on public.community_follows for select to authenticated
using ((select private.community_role()) = 'owner' or ((select private.community_role()) = 'student' and follower_id = (select auth.uid())));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('student-community','student-community',false,3145728,array['image/jpeg','image/png','image/webp','application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']);
-- Restrictive guards also protect this bucket if another permissive storage policy is later added.
create policy community_storage_read_guard on storage.objects as restrictive for select to authenticated using (bucket_id <> 'student-community' or private.community_file_access(name,false));
create policy community_storage_upload_guard on storage.objects as restrictive for insert to authenticated with check (bucket_id <> 'student-community' or private.community_file_access(name,true));
create policy community_storage_delete_guard on storage.objects as restrictive for delete to authenticated using (bucket_id <> 'student-community' or private.community_file_unpublished(name));
create policy community_storage_update_guard on storage.objects as restrictive for update to authenticated using (bucket_id <> 'student-community') with check (bucket_id <> 'student-community');
create policy community_storage_anon_guard on storage.objects as restrictive for all to anon using (bucket_id <> 'student-community') with check (bucket_id <> 'student-community');
create policy community_storage_read on storage.objects for select to authenticated using (bucket_id = 'student-community' and private.community_file_access(name,false));
create policy community_storage_upload on storage.objects for insert to authenticated with check (bucket_id = 'student-community' and private.community_file_access(name,true));
create policy community_storage_delete on storage.objects for delete to authenticated using (bucket_id = 'student-community' and private.community_file_unpublished(name));

create function public.community_create_group(p_name text, p_description text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_uid uuid := auth.uid();
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':community_groups', 0));
  if (select count(*) from public.community_groups where created_by = v_uid and created_at > now() - interval '1 day') >= 5 then
    raise exception 'Daily group creation limit reached' using errcode = '22023';
  end if;
  insert into public.community_groups(created_by,name,description) values (v_uid,btrim(p_name),btrim(p_description)) returning id into v_id;
  insert into public.community_memberships(group_id,student_id) values (v_id,v_uid);
  return v_id;
end;
$$;
create function public.community_join_group(p_group uuid, p_join boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if p_join then
    if not exists (select 1 from public.community_groups where id = p_group and not hidden) then raise exception 'Group unavailable' using errcode = '42501'; end if;
    insert into public.community_memberships(group_id,student_id) values (p_group,auth.uid()) on conflict do nothing;
  else
    delete from public.community_memberships where group_id = p_group and student_id = auth.uid();
  end if;
end;
$$;
create function public.community_publish(p_scope text, p_group uuid, p_parent uuid, p_title text, p_body text,
  p_file_key text default null, p_file_name text default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid(); v_role text := private.community_role(); v_root public.community_posts%rowtype;
  v_name text; v_id uuid; v_mime text; v_scope text := p_scope; v_group uuid := p_group;
begin
  if v_role is null then raise exception 'Community access required' using errcode = '42501'; end if;
  if p_parent is not null then
    select * into v_root from public.community_posts where id = p_parent and parent_id is null and not hidden;
    if not found or not private.community_can_read(p_parent) then raise exception 'This discussion is unavailable' using errcode = '42501'; end if;
    v_scope := v_root.scope; v_group := v_root.group_id;
  elsif v_role <> 'student' then
    raise exception 'Founders may reply but cannot create student posts' using errcode = '42501';
  end if;
  if v_scope = 'group' and (v_group is null or not exists (select 1 from public.community_groups where id = v_group and not hidden) or (v_role = 'student' and not exists (
    select 1 from public.community_memberships where group_id = v_group and student_id = v_uid
  ))) then raise exception 'Join this group before posting' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text || ':community_posts', 0));
  if (select count(*) from public.community_posts where author_id = v_uid and created_at > now() - interval '1 minute') >= 12 then
    raise exception 'Posting too quickly. Please wait a minute' using errcode = '22023';
  end if;
  if p_file_key is not null then
    if split_part(p_file_key, '/', 1) <> v_uid::text or p_file_key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      or p_file_name is null or char_length(p_file_name) not between 1 and 160 then
      raise exception 'Invalid attachment' using errcode = '22023';
    end if;
    select o.metadata->>'mimetype' into v_mime from storage.objects o where o.bucket_id = 'student-community' and o.name = p_file_key;
    if v_mime is null or v_mime not in ('image/jpeg','image/png','image/webp','application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') then
      raise exception 'Attachment type not supported' using errcode = '22023';
    end if;
  end if;
  select coalesce(nullif(btrim(full_name),''),'Student') into v_name from public.profiles where id = v_uid;
  insert into public.community_posts(author_id,author_name,author_is_founder,scope,group_id,parent_id,title,body,attachment_key,attachment_name,attachment_type)
  values(v_uid, case when v_role = 'owner' then 'Founders' else left(v_name,120) end, v_role = 'owner', v_scope,v_group,p_parent,
    case when p_parent is null then btrim(p_title) end,btrim(p_body),p_file_key,case when p_file_key is not null then p_file_name end,v_mime)
  returning id into v_id;
  return v_id;
end;
$$;
create function public.community_follow(p_post uuid, p_follow boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare v_author uuid; v_uid uuid := auth.uid();
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  select p.author_id into v_author from public.community_posts p join public.profiles u on u.id = p.author_id
  where p.id = p_post and p.scope <> 'feedback' and not p.hidden and u.role::text = 'student';
  if not found or v_author = v_uid or not private.community_can_read(p_post) then raise exception 'This profile is unavailable' using errcode = '42501'; end if;
  if p_follow then
    insert into public.community_follows(follower_id,followed_id) values (v_uid,v_author) on conflict do nothing;
  else
    delete from public.community_follows where follower_id = v_uid and followed_id = v_author;
  end if;
end;
$$;
create function public.community_moderate(p_post uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.community_role() is distinct from 'owner' then raise exception 'Founder access required' using errcode = '42501'; end if;
  update public.community_posts set hidden = p_hidden where id = p_post;
end;
$$;
create function public.community_moderate_group(p_group uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.community_role() is distinct from 'owner' then raise exception 'Founder access required' using errcode = '42501'; end if;
  update public.community_groups set hidden = p_hidden where id = p_group;
end;
$$;
create function public.community_feed(p_section text, p_group uuid, p_offset integer) returns setof public.community_posts
language sql stable security invoker set search_path = '' as $$
  select p.* from public.community_posts p
  where p.parent_id is null and case p_section
    when 'following' then p.scope <> 'feedback' and exists (select 1 from public.community_follows f where f.follower_id = (select auth.uid()) and f.followed_id = p.author_id)
    when 'all' then p.scope in ('general','experiences','questions')
    when 'group' then p.scope = 'group' and p.group_id = p_group
    else p.scope = p_section end
  order by p.created_at desc, p.id desc offset greatest(p_offset,0) limit 21;
$$;
revoke all on function public.community_create_group(text,text), public.community_join_group(uuid,boolean), public.community_publish(text,uuid,uuid,text,text,text,text), public.community_follow(uuid,boolean), public.community_moderate(uuid,boolean), public.community_moderate_group(uuid,boolean), public.community_feed(text,uuid,integer) from public, anon;
grant execute on function public.community_create_group(text,text), public.community_join_group(uuid,boolean), public.community_publish(text,uuid,uuid,text,text,text,text), public.community_follow(uuid,boolean), public.community_moderate(uuid,boolean), public.community_moderate_group(uuid,boolean), public.community_feed(text,uuid,integer) to authenticated;
