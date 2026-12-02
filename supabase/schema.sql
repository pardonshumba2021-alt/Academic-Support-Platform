-- ACADEMIC SUPPORT PLATFORM — Supabase Schema
-- Founded by Pardon Shumba & Tatenda Makuvaza. No Tatmaq affiliation.
-- Run in Supabase SQL Editor. All tables have RLS. Payments/AI/Similarity DISABLED by flag.

create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";

-- ============ ENUMS ============
do $$ begin create type user_role as enum ('student','tutor','reviewer','admin','finance','owner'); exception when duplicate_object then null; end $$;
do $$ begin create type order_status as enum ('submitted','under_review','quoted','accepted','in_progress','awaiting_review','completed','paused_integrity','cancelled'); exception when duplicate_object then null; end $$;
do $$ begin create type doc_status as enum ('draft','sent','paid','overdue','cancelled','verified','pending','approved','rejected'); exception when duplicate_object then null; end $$;

-- ============ PROFILES ============
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text not null,
  role user_role not null default 'student',
  phone text, avatar_url text,
  is_suspended boolean default false,
  conflict_declared text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ============ SITE SETTINGS (social links, brand, flags) ============
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz default now()
);

-- ============ SERVICES & PRICING ============
create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  category text not null,
  description text,
  learning_purpose text not null,
  inclusions text not null,
  exclusions text not null,
  format text default 'Online',
  prerequisites text,
  turnaround_placeholder text default '[PLACEHOLDER — OWNER TO CONFIRM]',
  price_placeholder text default '[PLACEHOLDER — OWNER TO CONFIRM]',
  currency text default 'USD',
  is_active boolean default true,
  sort_order int default 0,
  created_at timestamptz default now()
);
create table if not exists public.service_pricing_rules (
  id uuid primary key default gen_random_uuid(),
  service_id uuid references public.services(id) on delete cascade,
  version int not null default 1,
  currency text not null default 'USD',
  amount numeric(12,2),
  deposit_percent numeric(5,2),
  validity_days int default 14,
  is_active boolean default false,
  created_at timestamptz default now()
);

-- ============ POLICIES ============
create table if not exists public.policies (
  id uuid primary key default gen_random_uuid(),
  type text not null, -- integrity | privacy | terms
  version text not null,
  title text not null,
  content text not null,
  is_active boolean default true,
  effective_date date default current_date,
  created_at timestamptz default now(),
  unique(type, version)
);
create table if not exists public.policy_acknowledgements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  policy_id uuid references public.policies(id),
  version text not null,
  acknowledged_at timestamptz default now(),
  ip_hash text
);

-- ============ ORDERS ============
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.profiles(id) on delete cascade,
  service_id uuid references public.services(id),
  academic_level text,
  subject text,
  requested_support text,
  deadline date,
  referencing_style text,
  instructions text,
  status order_status default 'submitted',
  assigned_to uuid references public.profiles(id),
  integrity_flag boolean default false,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
create table if not exists public.order_files (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  file_name text not null, file_path text not null,
  file_size bigint, mime_type text,
  uploaded_by uuid references public.profiles(id),
  scan_status text default 'pending', -- pending | clean | flagged
  created_at timestamptz default now()
);
create table if not exists public.milestones (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  title text not null, description text,
  status text default 'pending', due_date date,
  created_at timestamptz default now()
);
create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  tutor_id uuid references public.profiles(id),
  student_id uuid references public.profiles(id),
  scheduled_at timestamptz not null,
  duration_minutes int default 60,
  status text default 'scheduled',
  meeting_link_placeholder text,
  created_at timestamptz default now()
);
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  sender_id uuid references public.profiles(id),
  receiver_id uuid references public.profiles(id),
  body text not null, is_read boolean default false,
  created_at timestamptz default now()
);
create table if not exists public.assignments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  tutor_id uuid references public.profiles(id),
  status text default 'pending', -- pending | accepted | declined | conflict
  conflict_declared boolean default false,
  created_at timestamptz default now()
);
create table if not exists public.progress_notes (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  tutor_id uuid references public.profiles(id),
  note text not null, created_at timestamptz default now()
);
create table if not exists public.time_logs (
  id uuid primary key default gen_random_uuid(),
  tutor_id uuid references public.profiles(id),
  order_id uuid references public.orders(id) on delete cascade,
  started_at timestamptz, ended_at timestamptz,
  duration_minutes int, notes text,
  created_at timestamptz default now()
);
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete cascade,
  reviewer_id uuid references public.profiles(id),
  decision text, -- approved | returned
  reason text, version_link text,
  created_at timestamptz default now()
);

-- ============ FINANCE ============
create table if not exists public.chart_of_accounts (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  type text not null, -- asset | liability | equity | revenue | expense
  balance numeric(14,2) default 0,
  is_active boolean default true,
  created_at timestamptz default now()
);
create table if not exists public.quotes (
  id uuid primary key default gen_random_uuid(),
  quote_no text unique not null,
  order_id uuid references public.orders(id),
  student_id uuid references public.profiles(id),
  amount numeric(12,2), currency text default 'USD',
  validity_until date, status doc_status default 'draft',
  version int default 1, created_at timestamptz default now()
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_no text unique not null,
  quote_id uuid references public.quotes(id),
  order_id uuid references public.orders(id),
  student_id uuid references public.profiles(id),
  amount numeric(12,2), currency text default 'USD',
  deposit_amount numeric(12,2), balance_amount numeric(12,2),
  due_date date, status doc_status default 'sent',
  created_at timestamptz default now()
);
create table if not exists public.receipts (
  id uuid primary key default gen_random_uuid(),
  receipt_no text unique not null,
  invoice_id uuid references public.invoices(id) on delete cascade,
  amount numeric(12,2), currency text default 'USD',
  method text, -- EcoCash | Bank | OneMoney | Innbucks | Card | PayPal — all DISABLED until verified
  transaction_reference text,
  payment_date date,
  verified_by uuid references public.profiles(id),
  verified_at timestamptz,
  status doc_status default 'pending',
  created_at timestamptz default now()
);
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  expense_no text unique not null,
  expense_date date default current_date,
  category text, description text,
  amount numeric(12,2), currency text default 'USD',
  paid_from text, receipt_path text,
  status doc_status default 'pending',
  approved_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
create table if not exists public.journal_entries (
  id uuid primary key default gen_random_uuid(),
  journal_no text unique not null,
  entry_date date default current_date,
  narration text,
  source_type text, -- invoice | receipt | expense | refund | adjustment
  source_id uuid,
  created_by uuid references public.profiles(id),
  status text default 'posted',
  period text, -- YYYY-MM
  is_reversal boolean default false,
  reversal_of uuid references public.journal_entries(id),
  created_at timestamptz default now()
);
create table if not exists public.journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_entry_id uuid references public.journal_entries(id) on delete cascade,
  account_id uuid references public.chart_of_accounts(id),
  debit numeric(14,2) default 0,
  credit numeric(14,2) default 0,
  created_at timestamptz default now()
);
create table if not exists public.refunds (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.invoices(id) on delete cascade,
  amount numeric(12,2), reason text,
  status doc_status default 'pending',
  requested_by uuid references public.profiles(id),
  approved_by uuid references public.profiles(id),
  created_at timestamptz default now()
);
create table if not exists public.credit_notes (
  id uuid primary key default gen_random_uuid(),
  credit_no text unique not null,
  invoice_id uuid references public.invoices(id) on delete cascade,
  amount numeric(12,2), reason text,
  status doc_status default 'draft',
  created_at timestamptz default now()
);

-- ============ CONTENT ============
create table if not exists public.content_posts (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null, title text not null,
  excerpt text, body text,
  status text default 'draft', -- draft | review | approved | published | archived
  author_id uuid references public.profiles(id),
  published_at timestamptz,
  seo_title text, seo_description text,
  created_at timestamptz default now(), updated_at timestamptz default now()
);
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null, answer text not null,
  category text, sort_order int default 0, is_active boolean default true
);
create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  name text, email text, subject text, message text,
  status text default 'new', created_at timestamptz default now()
);
create table if not exists public.complaints (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  order_id uuid references public.orders(id),
  subject text, description text,
  status text default 'open', resolution text,
  created_at timestamptz default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  type text, title text, body text,
  is_read boolean default false,
  channel text default 'in_app',
  delivery_status text default 'sent',
  created_at timestamptz default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id),
  action text not null, entity_type text, entity_id text,
  details jsonb, ip_hash text,
  created_at timestamptz default now()
);

-- ============ TRIGGERS ============
create or replace function public.handle_updated_at() returns trigger as $$ begin new.updated_at = now(); return new; end; $$ language plpgsql;
create or replace function public.check_journal_balanced() returns trigger as $$
declare total_d numeric; total_c numeric;
begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0) into total_d, total_c from public.journal_lines where journal_entry_id = coalesce(new.journal_entry_id, old.journal_entry_id);
  if total_d <> total_c then raise exception 'Journal not balanced: debits % != credits %', total_d, total_c; end if;
  return new;
end; $$ language plpgsql;
create trigger journal_balance_check after insert or update on public.journal_lines for each row execute function public.check_journal_balanced();

create or replace function public.audit_trigger() returns trigger as $$
begin
  insert into public.audit_logs(user_id, action, entity_type, entity_id, details)
  values (auth.uid(), tg_op, tg_table_name, coalesce(new.id::text, old.id::text), to_jsonb(coalesce(new, old)));
  return coalesce(new, old);
end; $$ language plpgsql;

-- ============ STORAGE BUCKETS ============
insert into storage.buckets (id, name, public) values ('private-files','private-files', false), ('public-assets','public-assets', true) on conflict (id) do nothing;

-- ============ ROW LEVEL SECURITY ============
alter table public.profiles enable row level security;
alter table public.site_settings enable row level security;
alter table public.services enable row level security;
alter table public.service_pricing_rules enable row level security;
alter table public.policies enable row level security;
alter table public.policy_acknowledgements enable row level security;
alter table public.orders enable row level security;
alter table public.order_files enable row level security;
alter table public.milestones enable row level security;
alter table public.appointments enable row level security;
alter table public.messages enable row level security;
alter table public.assignments enable row level security;
alter table public.progress_notes enable row level security;
alter table public.time_logs enable row level security;
alter table public.reviews enable row level security;
alter table public.chart_of_accounts enable row level security;
alter table public.quotes enable row level security;
alter table public.invoices enable row level security;
alter table public.receipts enable row level security;
alter table public.expenses enable row level security;
alter table public.journal_entries enable row level security;
alter table public.journal_lines enable row level security;
alter table public.refunds enable row level security;
alter table public.credit_notes enable row level security;
alter table public.content_posts enable row level security;
alter table public.faqs enable row level security;
alter table public.enquiries enable row level security;
alter table public.complaints enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_logs enable row level security;

-- Public read: services, policies, faqs, published posts, site_settings (social links)
create policy "public read services" on public.services for select using (is_active = true);
create policy "public read policies" on public.policies for select using (is_active = true);
create policy "public read faqs" on public.faqs for select using (is_active = true);
create policy "public read posts" on public.content_posts for select using (status = 'published');
create policy "public read settings" on public.site_settings for select using (true);
create policy "public insert enquiries" on public.enquiries for insert with check (true);

-- Profiles: users see own, admin/owner see all
create policy "own profile" on public.profiles for select using (auth.uid() = id);
create policy "admin all profiles" on public.profiles for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "insert own profile" on public.profiles for insert with check (auth.uid() = id);
create policy "update own profile" on public.profiles for update using (auth.uid() = id);

-- Orders: student own, tutor assigned, admin/finance/owner all (finance only invoices, not files — enforced in app + file policies below)
create policy "student own orders" on public.orders for select using (auth.uid() = student_id);
create policy "tutor assigned orders" on public.orders for select using (auth.uid() = assigned_to);
create policy "staff all orders" on public.orders for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner','reviewer')));
create policy "student insert orders" on public.orders for insert with check (auth.uid() = student_id);
create policy "student update own orders" on public.orders for update using (auth.uid() = student_id);
create policy "tutor update assigned" on public.orders for update using (auth.uid() = assigned_to);

-- Messages/files: participants only
create policy "order participants messages" on public.messages for select using (exists (select 1 from public.orders o where o.id = order_id and (o.student_id = auth.uid() or o.assigned_to = auth.uid())));
create policy "order participants insert messages" on public.messages for insert with check (exists (select 1 from public.orders o where o.id = order_id and (o.student_id = auth.uid() or o.assigned_to = auth.uid())));
create policy "order participants files" on public.order_files for select using (exists (select 1 from public.orders o where o.id = order_id and (o.student_id = auth.uid() or o.assigned_to = auth.uid())));
create policy "order participants insert files" on public.order_files for insert with check (exists (select 1 from public.orders o where o.id = order_id and (o.student_id = auth.uid() or o.assigned_to = auth.uid())));

-- Finance: finance/admin/owner only
create policy "finance read invoices" on public.invoices for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "student own invoices" on public.invoices for select using (auth.uid() = student_id);
create policy "finance all quotes" on public.quotes for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "student own quotes" on public.quotes for select using (auth.uid() = student_id);
create policy "finance all receipts" on public.receipts for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "finance all expenses" on public.expenses for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "finance all journal" on public.journal_entries for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "finance all journal lines" on public.journal_lines for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner')));
create policy "finance read chart" on public.chart_of_accounts for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('finance','admin','owner','tutor','student')));
create policy "admin chart write" on public.chart_of_accounts for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));

-- Admin/owner: services, policies, content, settings, audit
create policy "admin services" on public.services for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "admin policies" on public.policies for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "admin content" on public.content_posts for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "admin settings" on public.site_settings for all using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "admin audit read" on public.audit_logs for select using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role in ('admin','owner')));
create policy "own notifications" on public.notifications for select using (auth.uid() = user_id);
create policy "own acks" on public.policy_acknowledgements for all using (auth.uid() = user_id);

-- Storage policies (private-files: participants only via order_files check in app; here restrict to authenticated)
create policy "authenticated storage read" on storage.objects for select using (bucket_id = 'private-files' and auth.role() = 'authenticated');
create policy "authenticated storage insert" on storage.objects for insert with check (bucket_id = 'private-files' and auth.role() = 'authenticated');
create policy "public assets read" on storage.objects for select using (bucket_id = 'public-assets');
