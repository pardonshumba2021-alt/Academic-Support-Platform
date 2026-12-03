-- Additive workspace reader. Apply AFTER repair_founder_access.sql.
-- Existing schema has public INSERT on enquiries but no founder SELECT policy.
-- No public access, payment processing, role mutation, or audit write is added.
begin;
grant select on public.enquiries to authenticated;
drop policy if exists "workspace staff read enquiries" on public.enquiries;
create policy "workspace staff read enquiries" on public.enquiries
 for select to authenticated using (
  exists (select 1 from public.profiles p where p.id=(select auth.uid())
   and p.role in ('owner','admin') and not coalesce(p.is_suspended,false))
 );
commit;
