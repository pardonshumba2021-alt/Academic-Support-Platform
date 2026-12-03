-- Targeted repair for the repository schema. Run as postgres in Supabase SQL Editor.
-- Back up first. Keeps RLS ON. Never changes auth.users or passwords.
-- Replaces the FOUR named profiles policies from supabase/schema.sql.
-- Browser profile INSERT is intentionally removed; the signup trigger creates profiles.
begin;

-- Fail atomically if account provisioning must be fixed first.
do $$
begin
  if (select count(*) from auth.users where lower(email) in
      ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')) <> 2 then
    raise exception 'Expected both founder Auth users. Create missing accounts with the Auth Admin API, then rerun.';
  end if;
  if exists (select 1 from auth.users where lower(email) in
      ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')
      and email_confirmed_at is null) then
    raise exception 'Verify founder email ownership with Supabase Auth before running this repair.';
  end if;
end $$;

-- This function must be owned by postgres (BYPASSRLS), never authenticated.
-- It only checks the caller's role, accepts no arbitrary user ID, uses a fixed
-- search_path, and fails closed if the deployment does not bypass RLS.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;
create or replace function private.is_profile_admin()
returns boolean
language sql stable security definer
set search_path = ''
set row_security = off
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role in ('owner', 'admin')
      and not coalesce(p.is_suspended, false)
  );
$$;
alter function private.is_profile_admin() owner to postgres;
revoke all on function private.is_profile_admin() from public, anon;
grant execute on function private.is_profile_admin() to authenticated;

alter table public.profiles enable row level security;
drop policy if exists "own profile" on public.profiles;
drop policy if exists "admin all profiles" on public.profiles;
drop policy if exists "insert own profile" on public.profiles;
drop policy if exists "update own profile" on public.profiles;

create policy "own profile" on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "admin all profiles" on public.profiles for select to authenticated
  using ((select private.is_profile_admin()));
create policy "update own profile" on public.profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

-- A row policy alone does NOT prevent a student changing their own role.
-- Restrict browser writes to safe fields. Admin role changes must go through
-- trusted SQL or a server-only Auth/Admin workflow, not a browser service key.
revoke all on public.profiles from public, anon, authenticated;
-- Also revoke any pre-existing column-level INSERT/UPDATE privileges.
do $$
declare c record;
begin
  for c in select attname from pg_attribute
    where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped
  loop
    execute format('revoke insert (%I), update (%I), references (%I) on public.profiles from public, anon, authenticated', c.attname, c.attname, c.attname);
  end loop;
end $$;
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_url, conflict_declared) on public.profiles to authenticated;

-- Public signup can NEVER request owner/admin via email or metadata.
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(new.raw_user_meta_data->>'full_name', ''), split_part(new.email, '@', 1)),
    'student'::public.user_role
  ) on conflict (id) do nothing;
  return new;
end;
$$;
alter function public.handle_new_user() owner to postgres;
revoke all on function public.handle_new_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Only this trusted migration grants founder privileges, to existing verified IDs.
-- Does not recreate Auth users or change any credential.
insert into public.profiles (id, email, full_name, role)
select id, lower(email),
  case lower(email) when 'pardonshumba2021@gmail.com' then 'Pardon Shumba'
    else 'Tatenda Makuvaza' end,
  'owner'::public.user_role
from auth.users
where lower(email) in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')
on conflict (id) do update
  set email = excluded.email, role = excluded.role;

commit;

-- Both should be owner + confirmed. Suspension is NOT silently removed.
select p.email, p.role, p.is_suspended,
  u.email_confirmed_at is not null as email_confirmed
from public.profiles p join auth.users u on u.id = p.id
where lower(u.email) in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')
order by p.email;
