-- Scope legacy staff/admin/authenticated RLS policies that inspect public.profiles
-- from TO public to TO authenticated so anonymous reads on public catalogue tables
-- (services, policies, content_posts, testimonials) do not fail privilege checks
-- on public.profiles while anon SELECT on public.profiles remains revoked.

ALTER POLICY "admin services" ON public.services TO authenticated;
ALTER POLICY "admin policies" ON public.policies TO authenticated;
ALTER POLICY "admin content" ON public.content_posts TO authenticated;
ALTER POLICY "admin all testimonials" ON public.testimonials TO authenticated;
ALTER POLICY "staff all orders" ON public.orders TO authenticated;
ALTER POLICY "admin audit read" ON public.audit_logs TO authenticated;
ALTER POLICY "admin chart write" ON public.chart_of_accounts TO authenticated;
ALTER POLICY "finance read chart" ON public.chart_of_accounts TO authenticated;
ALTER POLICY "finance all journal" ON public.journal_entries TO authenticated;
ALTER POLICY "finance all journal lines" ON public.journal_lines TO authenticated;
ALTER POLICY "order_files_insert_policy" ON public.order_files TO authenticated;
ALTER POLICY "staff read notification dispatches" ON public.notification_dispatches TO authenticated;
