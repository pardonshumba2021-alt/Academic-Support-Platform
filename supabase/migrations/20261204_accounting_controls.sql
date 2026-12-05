-- Additive accounting controls. Apply after the existing Supabase baseline and
-- founder-access repair. This does not seed or certify the accountant's chart.
-- Journal entry lines are accepted only as a complete JSON array in one RPC;
-- prepare, approve, and execute are separately attributable actions.
begin;

create table if not exists public.accounting_configuration (
  id smallint primary key default 1 check (id = 1),
  accounting_basis text check (accounting_basis in ('cash','accrual')),
  basis_rationale text,
  reporting_currency text check (reporting_currency is null or reporting_currency ~ '^[A-Z]{3}$'),
  transaction_currencies text[] not null default '{}',
  currency_precision smallint check (currency_precision between 0 and 6),
  rounding_rule text,
  fx_rate_source text,
  fx_date_policy text,
  exchange_difference_treatment text,
  customer_deposit_policy text,
  deposit_earning_rule text,
  tax_status text not null default 'unresolved' check (tax_status in ('unresolved','registered','not_registered')),
  tax_jurisdiction text,
  tax_registration_reference text,
  tax_rate numeric(9,6) check (tax_rate is null or tax_rate between 0 and 100),
  tax_treatment text,
  preparer_role text not null default 'finance' check (preparer_role in ('finance','owner')),
  approver_role text not null default 'owner' check (approver_role in ('finance','owner')),
  executor_role text not null default 'owner' check (executor_role in ('finance','owner')),
  require_distinct_approver boolean not null default true,
  require_distinct_executor boolean not null default true,
  period_close_policy text,
  correction_authority text,
  posting_enabled boolean not null default false,
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.accounting_configuration (id) values (1) on conflict (id) do nothing;

create table if not exists public.accounting_accounts (
  id uuid primary key default gen_random_uuid(),
  account_code text not null unique check (length(trim(account_code)) between 1 and 32),
  account_name text not null check (length(trim(account_name)) between 1 and 160),
  classification text not null check (classification in ('asset','liability','equity','revenue','expense')),
  intended_use text not null check (length(trim(intended_use)) between 1 and 1200),
  is_active boolean not null default false,
  is_reviewed boolean not null default false,
  review_note text,
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.accounting_professional_review (
  id smallint primary key default 1 check (id = 1),
  review_type text not null default 'internal_founder' check (review_type in ('internal_founder','independent_external')),
  reviewer_name text not null default '',
  qualification text not null default '',
  relationship_to_partnership text not null default '',
  scope_reviewed text not null default '',
  reviewed_on date,
  conclusions text not null default '',
  supporting_document_reference text not null default '',
  updated_by uuid references auth.users(id),
  updated_at timestamptz not null default now()
);
insert into public.accounting_professional_review (id) values (1) on conflict (id) do nothing;

create table if not exists public.accounting_periods (
  period_start date primary key check (extract(day from period_start) = 1),
  is_closed boolean not null default false,
  close_note text,
  changed_by uuid references auth.users(id),
  changed_at timestamptz not null default now()
);

create table if not exists public.accounting_journals (
  id uuid primary key default gen_random_uuid(),
  journal_no text not null unique,
  entry_date date not null,
  narration text not null check (length(trim(narration)) between 3 and 1000),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null default 'draft' check (status in ('draft','approved','posted','cancelled')),
  reversal_of uuid references public.accounting_journals(id),
  cancellation_note text,
  prepared_by uuid not null references auth.users(id),
  prepared_at timestamptz not null default now(),
  approved_by uuid references auth.users(id),
  approved_at timestamptz,
  executed_by uuid references auth.users(id),
  executed_at timestamptz,
  created_at timestamptz not null default now(),
  check ((status = 'draft' and approved_by is null and executed_by is null and cancellation_note is null)
      or (status = 'approved' and approved_by is not null and executed_by is null and cancellation_note is null)
      or (status = 'posted' and approved_by is not null and executed_by is not null and cancellation_note is null)
      or (status = 'cancelled' and executed_by is null and cancellation_note is not null))
);
create unique index if not exists accounting_journal_one_reversal_per_original
  on public.accounting_journals(reversal_of) where reversal_of is not null;

create table if not exists public.accounting_journal_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.accounting_journals(id),
  line_no smallint not null check (line_no > 0),
  account_id uuid not null references public.accounting_accounts(id),
  debit numeric(20,6) not null default 0 check (debit >= 0),
  credit numeric(20,6) not null default 0 check (credit >= 0),
  memo text not null default '',
  unique (journal_id,line_no),
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);

create table if not exists public.accounting_audit_events (
  id bigint generated always as identity primary key,
  actor_id uuid references auth.users(id),
  event_type text not null,
  entity_type text not null,
  entity_id text not null,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.accounting_active_staff()
returns boolean language sql stable security definer
set search_path = '' set row_security = off
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role::text in ('owner','finance')
      and not coalesce(p.is_suspended,false)
  );
$$;
alter function public.accounting_active_staff() owner to postgres;
revoke all on function public.accounting_active_staff() from public, anon;
grant execute on function public.accounting_active_staff() to authenticated;

create or replace function public.save_accounting_configuration(p_values jsonb)
returns public.accounting_configuration
language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_role text; v_old public.accounting_configuration; v_new public.accounting_configuration;
begin
  select p.role::text into v_role from public.profiles p where p.id=v_uid and not coalesce(p.is_suspended,false);
  if v_uid is null or v_role <> 'owner' then raise exception 'Only an active owner can change accounting configuration'; end if;
  select * into v_old from public.accounting_configuration where id=1 for update;
  update public.accounting_configuration set
    accounting_basis = nullif(p_values->>'accounting_basis',''),
    basis_rationale = nullif(trim(p_values->>'basis_rationale'),''),
    reporting_currency = nullif(upper(trim(p_values->>'reporting_currency')),''),
    transaction_currencies = coalesce(array(select distinct upper(trim(value)) from jsonb_array_elements_text(coalesce(p_values->'transaction_currencies','[]'::jsonb)) as currency(value) where trim(value) <> ''), '{}'),
    currency_precision = nullif(p_values->>'currency_precision','')::smallint,
    rounding_rule = nullif(trim(p_values->>'rounding_rule'),''),
    fx_rate_source = nullif(trim(p_values->>'fx_rate_source'),''),
    fx_date_policy = nullif(trim(p_values->>'fx_date_policy'),''),
    exchange_difference_treatment = nullif(trim(p_values->>'exchange_difference_treatment'),''),
    customer_deposit_policy = nullif(trim(p_values->>'customer_deposit_policy'),''),
    deposit_earning_rule = nullif(trim(p_values->>'deposit_earning_rule'),''),
    tax_status = coalesce(nullif(p_values->>'tax_status',''),'unresolved'),
    tax_jurisdiction = nullif(trim(p_values->>'tax_jurisdiction'),''),
    tax_registration_reference = nullif(trim(p_values->>'tax_registration_reference'),''),
    tax_rate = nullif(p_values->>'tax_rate','')::numeric,
    tax_treatment = nullif(trim(p_values->>'tax_treatment'),''),
    preparer_role = coalesce(nullif(p_values->>'preparer_role',''),'finance'),
    approver_role = coalesce(nullif(p_values->>'approver_role',''),'owner'),
    executor_role = coalesce(nullif(p_values->>'executor_role',''),'owner'),
    require_distinct_approver = coalesce((p_values->>'require_distinct_approver')::boolean,true),
    require_distinct_executor = coalesce((p_values->>'require_distinct_executor')::boolean,true),
    period_close_policy = nullif(trim(p_values->>'period_close_policy'),''),
    correction_authority = nullif(trim(p_values->>'correction_authority'),''),
    posting_enabled = coalesce((p_values->>'posting_enabled')::boolean,false),
    updated_by = v_uid, updated_at = now()
  where id=1 returning * into v_new;
  if exists(select 1 from unnest(v_new.transaction_currencies) as c(code) where code !~ '^[A-Z]{3}$') then
    raise exception 'Use three-letter ISO currency codes in the supported transaction-currency list';
  end if;
  if v_new.posting_enabled and (
      v_new.accounting_basis is null or length(coalesce(v_new.basis_rationale,'')) < 10
      or v_new.reporting_currency is null or cardinality(v_new.transaction_currencies)=0
      or not (v_new.reporting_currency = any(v_new.transaction_currencies))
      or v_new.currency_precision is null or length(coalesce(v_new.rounding_rule,'')) < 10
      or length(coalesce(v_new.fx_rate_source,'')) < 5 or length(coalesce(v_new.fx_date_policy,'')) < 5
      or length(coalesce(v_new.exchange_difference_treatment,'')) < 10
      or length(coalesce(v_new.customer_deposit_policy,'')) < 10 or length(coalesce(v_new.deposit_earning_rule,'')) < 10
      or v_new.tax_status = 'unresolved' or length(coalesce(v_new.tax_jurisdiction,'')) < 2
      or length(coalesce(v_new.tax_treatment,'')) < 10
      or (v_new.tax_status='registered' and (v_new.tax_rate is null or v_new.tax_registration_reference is null))
      or length(coalesce(v_new.period_close_policy,'')) < 10 or length(coalesce(v_new.correction_authority,'')) < 10
    ) then
    raise exception 'Posting cannot be enabled: complete the accountant decisions first, including currency, exchange, customer advances, tax, approvals, and closure';
  end if;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,before_data,after_data)
  values(v_uid,'configuration_saved','accounting_configuration','1',to_jsonb(v_old),to_jsonb(v_new));
  return v_new;
end;
$$;
alter function public.save_accounting_configuration(jsonb) owner to postgres;
revoke all on function public.save_accounting_configuration(jsonb) from public, anon;
grant execute on function public.save_accounting_configuration(jsonb) to authenticated;

create or replace function public.save_accounting_account(p_values jsonb)
returns public.accounting_accounts
language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_old public.accounting_accounts; v_new public.accounting_accounts; v_id uuid;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.role::text='owner' and not coalesce(p.is_suspended,false)) then
    raise exception 'Only an active owner can edit the chart of accounts';
  end if;
  v_id := nullif(p_values->>'id','')::uuid;
  if v_id is not null then
    select * into v_old from public.accounting_accounts where id=v_id for update;
    if not found then raise exception 'Account not found'; end if;
    if exists(select 1 from public.accounting_journal_lines l join public.accounting_journals j on j.id=l.journal_id where l.account_id=v_id and j.status='posted')
       and (v_old.account_code is distinct from trim(coalesce(p_values->>'account_code',''))
         or v_old.account_name is distinct from trim(coalesce(p_values->>'account_name',''))
         or v_old.classification is distinct from coalesce(p_values->>'classification','')
         or v_old.intended_use is distinct from trim(coalesce(p_values->>'intended_use',''))
         or (v_old.is_reviewed and not coalesce((p_values->>'is_reviewed')::boolean,false))) then
      raise exception 'An account used in a posted journal is immutable; deactivate it and create a new account instead';
    end if;
  end if;
  if length(trim(coalesce(p_values->>'account_code','')))  not between 1 and 32
     or length(trim(coalesce(p_values->>'account_name',''))) not between 1 and 160
     or length(trim(coalesce(p_values->>'intended_use',''))) not between 1 and 1200
     or coalesce(p_values->>'classification','') not in ('asset','liability','equity','revenue','expense') then
    raise exception 'Account code, name, classification and intended use are required';
  end if;
  if coalesce((p_values->>'is_active')::boolean,false) and not coalesce((p_values->>'is_reviewed')::boolean,false) then
    raise exception 'An account must be reviewed before it can be activated for posting';
  end if;
  if v_id is null then
    insert into public.accounting_accounts(account_code,account_name,classification,intended_use,is_active,is_reviewed,review_note,created_by,updated_by)
    values(trim(p_values->>'account_code'),trim(p_values->>'account_name'),p_values->>'classification',trim(p_values->>'intended_use'),coalesce((p_values->>'is_active')::boolean,false),coalesce((p_values->>'is_reviewed')::boolean,false),nullif(trim(p_values->>'review_note'),''),v_uid,v_uid) returning * into v_new;
  else
    update public.accounting_accounts set account_code=trim(p_values->>'account_code'),account_name=trim(p_values->>'account_name'),classification=p_values->>'classification',intended_use=trim(p_values->>'intended_use'),is_active=coalesce((p_values->>'is_active')::boolean,false),is_reviewed=coalesce((p_values->>'is_reviewed')::boolean,false),review_note=nullif(trim(p_values->>'review_note'),''),updated_by=v_uid,updated_at=now() where id=v_id returning * into v_new;
  end if;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,before_data,after_data)
  values(v_uid,case when v_id is null then 'account_created' else 'account_updated' end,'accounting_account',v_new.id::text,case when v_id is null then null else to_jsonb(v_old) end,to_jsonb(v_new));
  return v_new;
end;
$$;
alter function public.save_accounting_account(jsonb) owner to postgres;
revoke all on function public.save_accounting_account(jsonb) from public, anon;
grant execute on function public.save_accounting_account(jsonb) to authenticated;

create or replace function public.save_accounting_professional_review(p_values jsonb)
returns public.accounting_professional_review
language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_old public.accounting_professional_review; v_new public.accounting_professional_review;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.role::text='owner' and not coalesce(p.is_suspended,false)) then
    raise exception 'Only an active owner can record professional-review evidence';
  end if;
  select * into v_old from public.accounting_professional_review where id=1 for update;
  update public.accounting_professional_review set
    review_type=coalesce(nullif(p_values->>'review_type',''),'internal_founder'),
    reviewer_name=trim(coalesce(p_values->>'reviewer_name','')),
    qualification=trim(coalesce(p_values->>'qualification','')),
    relationship_to_partnership=trim(coalesce(p_values->>'relationship_to_partnership','')),
    scope_reviewed=trim(coalesce(p_values->>'scope_reviewed','')),
    reviewed_on=nullif(p_values->>'reviewed_on','')::date,
    conclusions=trim(coalesce(p_values->>'conclusions','')),
    supporting_document_reference=trim(coalesce(p_values->>'supporting_document_reference','')),
    updated_by=v_uid,updated_at=now()
  where id=1 returning * into v_new;
  if v_new.review_type='independent_external' and (v_new.reviewer_name='' or v_new.qualification='' or v_new.relationship_to_partnership='' or v_new.scope_reviewed='' or v_new.reviewed_on is null or v_new.conclusions='' or v_new.supporting_document_reference='') then
    raise exception 'Independent external review requires identity, qualification, relationship, scope, date, conclusions and evidence';
  end if;
  if v_new.review_type='internal_founder' and (v_new.reviewer_name='' or v_new.qualification='' or v_new.relationship_to_partnership='' or v_new.scope_reviewed='' or v_new.reviewed_on is null or v_new.conclusions='' or v_new.supporting_document_reference='') then
    raise exception 'Internal review requires actual name, actual qualification (or an honest statement that none is held), relationship, scope, date, conclusions and a supporting-document reference';
  end if;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,before_data,after_data)
  values(v_uid,'professional_review_saved','accounting_professional_review','1',to_jsonb(v_old),to_jsonb(v_new));
  return v_new;
end;
$$;
alter function public.save_accounting_professional_review(jsonb) owner to postgres;
revoke all on function public.save_accounting_professional_review(jsonb) from public, anon;
grant execute on function public.save_accounting_professional_review(jsonb) to authenticated;

create or replace function public.prepare_accounting_journal(p_entry jsonb)
returns uuid language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_role text; v_cfg public.accounting_configuration; v_journal_id uuid; v_date date; v_currency text; v_line jsonb; v_i integer:=0; v_debit numeric:=0; v_credit numeric:=0; v_d numeric; v_c numeric; v_account uuid;
begin
  select p.role::text into v_role from public.profiles p where p.id=v_uid and not coalesce(p.is_suspended,false);
  select * into v_cfg from public.accounting_configuration where id=1;
  if v_uid is null or v_role is null or v_role not in (v_cfg.preparer_role,'owner') then raise exception 'Your active profile is not authorised to prepare journals'; end if;
  if jsonb_typeof(p_entry->'lines') is distinct from 'array' or jsonb_array_length(p_entry->'lines') not between 2 and 100 then raise exception 'A journal must contain between 2 and 100 complete lines'; end if;
  v_date := (p_entry->>'entry_date')::date;
  perform pg_advisory_xact_lock(hashtextextended('accounting-period:'||date_trunc('month',v_date)::date::text,0));
  v_currency := upper(trim(coalesce(p_entry->>'currency','')));
  if v_currency !~ '^[A-Z]{3}$' then raise exception 'Enter a valid three-letter transaction currency'; end if;
  if length(trim(coalesce(p_entry->>'narration',''))) not between 3 and 1000 then raise exception 'A meaningful journal narration is required'; end if;
  if exists(select 1 from public.accounting_periods ap where ap.period_start=date_trunc('month',v_date)::date and ap.is_closed) then raise exception 'This accounting period is closed'; end if;
  for v_line in select value from jsonb_array_elements(p_entry->'lines') loop
    v_i:=v_i+1;
    v_account:=(v_line->>'account_id')::uuid;
    v_d:=coalesce(nullif(v_line->>'debit','')::numeric,0);
    v_c:=coalesce(nullif(v_line->>'credit','')::numeric,0);
    if v_d<0 or v_c<0 or not ((v_d>0 and v_c=0) or (v_c>0 and v_d=0)) then raise exception 'Each line must contain exactly one positive debit or credit'; end if;
    if v_d>99999999999999.999999 or v_c>99999999999999.999999 then raise exception 'Journal amount exceeds supported precision'; end if;
    if not exists(select 1 from public.accounting_accounts a where a.id=v_account and a.is_active and a.is_reviewed) then raise exception 'Every journal line must reference an active, reviewed account'; end if;
    if length(coalesce(v_line->>'memo',''))>500 then raise exception 'Line memo exceeds 500 characters'; end if;
    v_debit:=v_debit+v_d; v_credit:=v_credit+v_c;
  end loop;
  if v_debit=0 or v_debit<>v_credit then raise exception 'Journal is not balanced: total debits must equal total credits'; end if;
  insert into public.accounting_journals(journal_no,entry_date,narration,currency,status,prepared_by)
  values('JRN-'||to_char(v_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),v_date,trim(p_entry->>'narration'),v_currency,'draft',v_uid)
  returning id into v_journal_id;
  v_i:=0;
  for v_line in select value from jsonb_array_elements(p_entry->'lines') loop
    v_i:=v_i+1;
    insert into public.accounting_journal_lines(journal_id,line_no,account_id,debit,credit,memo)
    values(v_journal_id,v_i,(v_line->>'account_id')::uuid,coalesce(nullif(v_line->>'debit','')::numeric,0),coalesce(nullif(v_line->>'credit','')::numeric,0),coalesce(v_line->>'memo',''));
  end loop;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,after_data)
  values(v_uid,'journal_prepared','accounting_journal',v_journal_id::text,jsonb_build_object('journal_no','JRN-'||to_char(v_date,'YYYYMMDD'),'currency',v_currency,'debit_total',v_debit,'credit_total',v_credit,'line_count',v_i));
  return v_journal_id;
end;
$$;
alter function public.prepare_accounting_journal(jsonb) owner to postgres;
revoke all on function public.prepare_accounting_journal(jsonb) from public, anon;
grant execute on function public.prepare_accounting_journal(jsonb) to authenticated;

create or replace function public.cancel_accounting_journal(p_journal_id uuid,p_reason text)
returns void language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_j public.accounting_journals;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.role::text='owner' and not coalesce(p.is_suspended,false)) then raise exception 'Only an active owner may cancel a draft or approved journal'; end if;
  if length(trim(coalesce(p_reason,'')))<10 then raise exception 'Provide a meaningful cancellation reason'; end if;
  select * into v_j from public.accounting_journals where id=p_journal_id for update;
  if not found or v_j.status not in ('draft','approved') then raise exception 'Only an unposted journal can be cancelled; posted journals require a linked reversal'; end if;
  update public.accounting_journals set status='cancelled',cancellation_note=trim(p_reason) where id=p_journal_id;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,before_data,after_data)
  values(v_uid,'journal_cancelled','accounting_journal',p_journal_id::text,to_jsonb(v_j),jsonb_build_object('reason',trim(p_reason)));
end;
$$;
alter function public.cancel_accounting_journal(uuid,text) owner to postgres;
revoke all on function public.cancel_accounting_journal(uuid,text) from public, anon;
grant execute on function public.cancel_accounting_journal(uuid,text) to authenticated;

create or replace function public.prepare_accounting_reversal(p_journal_id uuid,p_reversal_date date,p_reason text)
returns uuid language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_original public.accounting_journals; v_new_id uuid; v_cfg public.accounting_configuration;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.role::text='owner' and not coalesce(p.is_suspended,false)) then raise exception 'Only an active owner may authorise a correction reversal'; end if;
  if length(trim(coalesce(p_reason,'')))<10 then raise exception 'Provide a meaningful correction reason'; end if;
  select * into v_cfg from public.accounting_configuration where id=1;
  if length(coalesce(v_cfg.correction_authority,''))<5 then raise exception 'Record who may authorise corrections before preparing a reversal'; end if;
  select * into v_original from public.accounting_journals where id=p_journal_id for update;
  if not found or v_original.status<>'posted' then raise exception 'Only a posted journal can be reversed'; end if;
  if exists(select 1 from public.accounting_journals j where j.reversal_of=p_journal_id) then raise exception 'This posted journal already has a linked reversal'; end if;
  perform pg_advisory_xact_lock(hashtextextended('accounting-period:'||date_trunc('month',p_reversal_date)::date::text,0));
  if exists(select 1 from public.accounting_periods ap where ap.period_start=date_trunc('month',p_reversal_date)::date and ap.is_closed) then raise exception 'The reversal date is in a closed accounting period'; end if;
  insert into public.accounting_journals(journal_no,entry_date,narration,currency,status,reversal_of,prepared_by)
  values('REV-'||to_char(p_reversal_date,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),p_reversal_date,'Reversal of '||v_original.journal_no||': '||trim(p_reason),v_original.currency,'draft',p_journal_id,v_uid)
  returning id into v_new_id;
  insert into public.accounting_journal_lines(journal_id,line_no,account_id,debit,credit,memo)
  select v_new_id,l.line_no,l.account_id,l.credit,l.debit,'Reversal of '||v_original.journal_no
  from public.accounting_journal_lines l where l.journal_id=p_journal_id order by l.line_no;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,after_data)
  values(v_uid,'journal_reversal_prepared','accounting_journal',v_new_id::text,jsonb_build_object('reversal_of',p_journal_id,'original_journal_no',v_original.journal_no,'reason',trim(p_reason)));
  return v_new_id;
end;
$$;
alter function public.prepare_accounting_reversal(uuid,date,text) owner to postgres;
revoke all on function public.prepare_accounting_reversal(uuid,date,text) from public, anon;
grant execute on function public.prepare_accounting_reversal(uuid,date,text) to authenticated;

create or replace function public.approve_accounting_journal(p_journal_id uuid)
returns void language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_role text; v_cfg public.accounting_configuration; v_j public.accounting_journals;
begin
  select * into v_cfg from public.accounting_configuration where id=1;
  select p.role::text into v_role from public.profiles p where p.id=v_uid and not coalesce(p.is_suspended,false);
  if v_uid is null or v_role is null or v_role not in (v_cfg.approver_role,'owner') then raise exception 'Your active profile is not authorised to approve journals'; end if;
  select * into v_j from public.accounting_journals where id=p_journal_id for update;
  if not found or v_j.status<>'draft' then raise exception 'Only an unapproved draft journal can be approved'; end if;
  perform pg_advisory_xact_lock(hashtextextended('accounting-period:'||date_trunc('month',v_j.entry_date)::date::text,0));
  if v_cfg.require_distinct_approver and v_uid=v_j.prepared_by then raise exception 'The journal preparer cannot approve their own journal'; end if;
  if exists(select 1 from public.accounting_periods ap where ap.period_start=date_trunc('month',v_j.entry_date)::date and ap.is_closed) then raise exception 'This accounting period is closed'; end if;
  update public.accounting_journals set status='approved',approved_by=v_uid,approved_at=now() where id=p_journal_id;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,after_data) values(v_uid,'journal_approved','accounting_journal',p_journal_id::text,jsonb_build_object('approved_by',v_uid));
end;
$$;
alter function public.approve_accounting_journal(uuid) owner to postgres;
revoke all on function public.approve_accounting_journal(uuid) from public, anon;
grant execute on function public.approve_accounting_journal(uuid) to authenticated;

create or replace function public.execute_accounting_journal(p_journal_id uuid)
returns void language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_role text; v_cfg public.accounting_configuration; v_review public.accounting_professional_review; v_j public.accounting_journals; v_dr numeric; v_cr numeric;
begin
  select * into v_cfg from public.accounting_configuration where id=1;
  select p.role::text into v_role from public.profiles p where p.id=v_uid and not coalesce(p.is_suspended,false);
  if v_uid is null or v_role is null or v_role not in (v_cfg.executor_role,'owner') then raise exception 'Your active profile is not authorised to execute journals'; end if;
  if not v_cfg.posting_enabled or v_cfg.accounting_basis is null or v_cfg.reporting_currency is null or v_cfg.currency_precision is null or length(coalesce(v_cfg.rounding_rule,''))<10 then raise exception 'Posting is disabled until the owner records and enables the approved accounting configuration'; end if;
  if v_cfg.tax_status='unresolved' or length(coalesce(v_cfg.tax_jurisdiction,''))<2 or length(coalesce(v_cfg.tax_treatment,''))<10 then raise exception 'Resolve and document the tax treatment before posting'; end if;
  if length(coalesce(v_cfg.fx_rate_source,''))<5 or length(coalesce(v_cfg.fx_date_policy,''))<5 or length(coalesce(v_cfg.exchange_difference_treatment,''))<10 then raise exception 'Record the approved foreign-exchange method before posting'; end if;
  select * into v_review from public.accounting_professional_review where id=1;
  if v_review.reviewer_name='' or v_review.qualification='' or v_review.relationship_to_partnership='' or v_review.scope_reviewed='' or v_review.reviewed_on is null or v_review.conclusions='' or v_review.supporting_document_reference='' then
    raise exception 'Record complete professional-review evidence before posting; an internal founder review must remain labelled internal';
  end if;
  select * into v_j from public.accounting_journals where id=p_journal_id for update;
  if not found or v_j.status<>'approved' then raise exception 'Only an approved draft journal can be executed'; end if;
  perform pg_advisory_xact_lock(hashtextextended('accounting-period:'||date_trunc('month',v_j.entry_date)::date::text,0));
  if v_cfg.require_distinct_approver and v_j.prepared_by=v_j.approved_by then raise exception 'The preparer and approver must be different authenticated users'; end if;
  if v_cfg.require_distinct_executor and v_uid in (v_j.prepared_by,v_j.approved_by) then raise exception 'The executor must be different from the preparer and approver'; end if;
  if exists(select 1 from public.accounting_periods ap where ap.period_start=date_trunc('month',v_j.entry_date)::date and ap.is_closed) then raise exception 'This accounting period is closed'; end if;
  if v_j.currency<>v_cfg.reporting_currency then raise exception 'Foreign-currency journal posting is disabled. Record only the reporting currency until a tested, accountant-approved exchange workflow is implemented.'; end if;
  if not (v_j.currency=any(v_cfg.transaction_currencies)) then raise exception 'This currency is not in the approved transaction-currency list'; end if;
  if exists(select 1 from public.accounting_journal_lines l left join public.accounting_accounts a on a.id=l.account_id where l.journal_id=p_journal_id and (a.id is null or (not a.is_active and v_j.reversal_of is null) or not a.is_reviewed or round(l.debit,v_cfg.currency_precision)<>l.debit or round(l.credit,v_cfg.currency_precision)<>l.credit)) then raise exception 'A line uses an inactive/unreviewed account or violates the approved currency precision'; end if;
  select coalesce(sum(debit),0),coalesce(sum(credit),0) into v_dr,v_cr from public.accounting_journal_lines where journal_id=p_journal_id;
  if v_dr=0 or v_dr<>v_cr then raise exception 'Journal is not balanced; no lines were posted'; end if;
  update public.accounting_journals set status='posted',executed_by=v_uid,executed_at=now() where id=p_journal_id;
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,after_data) values(v_uid,'journal_posted','accounting_journal',p_journal_id::text,jsonb_build_object('journal_no',v_j.journal_no,'currency',v_j.currency,'debit_total',v_dr,'credit_total',v_cr));
end;
$$;
alter function public.execute_accounting_journal(uuid) owner to postgres;
revoke all on function public.execute_accounting_journal(uuid) from public, anon;
grant execute on function public.execute_accounting_journal(uuid) to authenticated;

create or replace function public.set_accounting_period(p_period_start date,p_close boolean,p_note text default null)
returns void language plpgsql security definer
set search_path = '' set row_security = off
as $$
declare v_uid uuid := (select auth.uid()); v_month date:=date_trunc('month',p_period_start)::date;
begin
  if not exists(select 1 from public.profiles p where p.id=v_uid and p.role::text='owner' and not coalesce(p.is_suspended,false)) then raise exception 'Only an active owner can close or reopen an accounting period'; end if;
  perform pg_advisory_xact_lock(hashtextextended('accounting-period:'||v_month::text,0));
  if p_close and exists(select 1 from public.accounting_journals j where date_trunc('month',j.entry_date)::date=v_month and j.status in ('draft','approved')) then raise exception 'Resolve every draft/approved journal before closing this period'; end if;
  insert into public.accounting_periods(period_start,is_closed,close_note,changed_by,changed_at) values(v_month,p_close,nullif(trim(p_note),''),v_uid,now())
  on conflict(period_start) do update set is_closed=excluded.is_closed,close_note=excluded.close_note,changed_by=excluded.changed_by,changed_at=now();
  insert into public.accounting_audit_events(actor_id,event_type,entity_type,entity_id,after_data) values(v_uid,case when p_close then 'period_closed' else 'period_reopened' end,'accounting_period',v_month::text,jsonb_build_object('closed',p_close,'note',p_note));
end;
$$;
alter function public.set_accounting_period(date,boolean,text) owner to postgres;
revoke all on function public.set_accounting_period(date,boolean,text) from public, anon;
grant execute on function public.set_accounting_period(date,boolean,text) to authenticated;

alter table public.accounting_configuration enable row level security;
alter table public.accounting_accounts enable row level security;
alter table public.accounting_professional_review enable row level security;
alter table public.accounting_periods enable row level security;
alter table public.accounting_journals enable row level security;
alter table public.accounting_journal_lines enable row level security;
alter table public.accounting_audit_events enable row level security;
revoke all on public.accounting_configuration,public.accounting_accounts,public.accounting_professional_review,public.accounting_periods,public.accounting_journals,public.accounting_journal_lines,public.accounting_audit_events from public,anon,authenticated;
grant select on public.accounting_configuration,public.accounting_accounts,public.accounting_periods,public.accounting_journals,public.accounting_journal_lines,public.accounting_audit_events to authenticated;
grant select on public.accounting_professional_review to authenticated;
create policy accounting_config_staff_read on public.accounting_configuration for select to authenticated using (public.accounting_active_staff());
create policy accounting_accounts_staff_read on public.accounting_accounts for select to authenticated using (public.accounting_active_staff());
create policy accounting_review_owner_read on public.accounting_professional_review for select to authenticated using (exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role::text='owner' and not coalesce(p.is_suspended,false)));
create policy accounting_period_staff_read on public.accounting_periods for select to authenticated using (public.accounting_active_staff());
create policy accounting_journal_staff_read on public.accounting_journals for select to authenticated using (public.accounting_active_staff());
create policy accounting_lines_staff_read on public.accounting_journal_lines for select to authenticated using (public.accounting_active_staff());
create policy accounting_audit_staff_read on public.accounting_audit_events for select to authenticated using (public.accounting_active_staff());

commit;
notify pgrst, 'reload schema';
