-- Short video (MP4 or WebM, up to 25 MB, 60 seconds checked in the browser) for posts and stories.
-- Profile photos remain images only.

update storage.buckets
set file_size_limit = 26214400,
    allowed_mime_types = array['image/jpeg','image/png','image/webp','video/mp4','video/webm','application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
where id = 'student-community';

alter table public.community_stories drop constraint community_stories_image_type_check;
alter table public.community_stories add constraint community_stories_media_type_check
  check (image_type is null or image_type in ('image/jpeg','image/png','image/webp','video/mp4','video/webm'));

create or replace function public.community_publish(p_scope text, p_group uuid, p_parent uuid, p_title text, p_body text,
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
    if v_mime is null or v_mime not in ('image/jpeg','image/png','image/webp','video/mp4','video/webm','application/pdf',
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

create or replace function public.community_publish_story(p_body text, p_image_key text, p_image_type text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_body text := btrim(coalesce(p_body, ''));
begin
  if private.community_role() is distinct from 'student' then raise exception 'Student access required' using errcode = '42501'; end if;
  if (select count(*) from public.community_stories where author_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Daily story limit reached' using errcode = '22023';
  end if;
  if p_image_key is not null then
    if split_part(p_image_key, '/', 1) <> v_uid::text or p_image_key !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'
      or p_image_type not in ('image/jpeg','image/png','image/webp','video/mp4','video/webm') then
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
