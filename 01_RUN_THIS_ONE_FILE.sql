-- ============================================================
-- ACADEMIC SUPPORT PLATFORM — FIX FOUNDER LOGIN ONCE AND FOR ALL
-- Run this ENTIRE file in Supabase SQL Editor → Run (ONE click)
-- What it does:
--  1. Creates missing profiles for founders
--  2. Confirms their emails (so login doesn't fail)
--  3. Resets passwords to known defaults (change after login!)
--  4. Makes them OWNER (full access)
--  5. Creates trigger so future signups auto-create profiles
-- ============================================================

-- 1) Ensure pgcrypto for password hashing
create extension if not exists "pgcrypto";

-- 2) Create trigger function: auto-create profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    case
      when new.email in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com') then 'owner'::public.user_role
      else 'student'::public.user_role
    end
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 3) Backfill profiles for EXISTING founders (if missing)
insert into public.profiles (id, email, full_name, role)
select id, email,
  case when email = 'pardonshumba2021@gmail.com' then 'Pardon Shumba'
       when email = 'tatendamakuvaza3@gmail.com' then 'Tatenda Makuvaza'
       else split_part(email, '@', 1) end,
  'owner'::public.user_role
from auth.users
where email in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')
on conflict (id) do update set email = excluded.email, full_name = excluded.full_name;

-- 4) Confirm emails (so login doesn't say invalid / not confirmed)
update auth.users
set email_confirmed_at = now(),
    confirmed_at = now(),
    confirmation_sent_at = null
where email in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com');

-- 5) Reset passwords to known defaults (CHANGE AFTER FIRST LOGIN!)
-- Pardon: Pardon@2026!ASP
update auth.users
set encrypted_password = crypt('Pardon@2026!ASP', gen_salt('bf')),
    updated_at = now()
where email = 'pardonshumba2021@gmail.com';

-- Tatenda: Tatenda@2026!ASP
update auth.users
set encrypted_password = crypt('Tatenda@2026!ASP', gen_salt('bf')),
    updated_at = now()
where email = 'tatendamakuvaza3@gmail.com';

-- 6) Make them OWNER (full access to everything)
update public.profiles
set role = 'owner'::public.user_role
where email in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com');

-- 7) Verify — you should see 2 rows, both owner, emails confirmed
select p.email, p.full_name, p.role, u.email_confirmed_at is not null as email_confirmed
from public.profiles p
join auth.users u on u.id = p.id
where p.email in ('pardonshumba2021@gmail.com','tatendamakuvaza3@gmail.com')
order by p.email;
