-- Keep professional-review identity/evidence within owner-only access, including audit history.
begin;
drop policy if exists accounting_audit_staff_read on public.accounting_audit_events;
create policy accounting_audit_staff_read on public.accounting_audit_events
for select to authenticated
using (
  public.accounting_active_staff()
  and (
    entity_type <> 'accounting_professional_review'
    or exists (
      select 1 from public.profiles p
      where p.id=(select auth.uid())
        and p.role::text='owner'
        and not coalesce(p.is_suspended,false)
    )
  )
);
commit;
