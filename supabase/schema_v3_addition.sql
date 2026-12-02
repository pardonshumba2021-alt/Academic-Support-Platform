-- ACADEMIC SUPPORT PLATFORM — v3 Addition: Testimonials (editable by admin)
create table if not exists public.testimonials (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  role text,
  service text,
  quote text not null,
  rating int default 5 check (rating between 1 and 5),
  is_active boolean default true,
  is_placeholder boolean default true,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.testimonials enable row level security;
create policy "public read testimonials" on public.testimonials for select using (is_active = true);
create policy "admin all testimonials" on public.testimonials for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
-- Also ensure services price editing: price_placeholder + currency already exist; add price_amount for numeric editing
alter table public.services add column if not exists price_amount numeric(12,2);
alter table public.services add column if not exists deposit_percent numeric(5,2);
