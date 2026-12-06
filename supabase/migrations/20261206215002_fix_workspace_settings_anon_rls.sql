-- Split workspace_settings SELECT policy so anonymous (logged-out) visitors
-- do not fail with 42501 ("permission denied for schema private") when
-- PostgreSQL plans the private.workspace_can('configuration') check.
-- Keep schema `private` closed to `anon`, and strictly allowlist only the
-- public configuration keys read by publicConfig() (never `notifications`).

DROP POLICY IF EXISTS "workspace settings public read" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace settings anon public read" ON public.workspace_settings;
DROP POLICY IF EXISTS "workspace settings authenticated read" ON public.workspace_settings;

CREATE POLICY "workspace settings anon public read"
  ON public.workspace_settings
  FOR SELECT
  TO anon
  USING (
    key = ANY (ARRAY[
      'business'::text,
      'homepage'::text,
      'service_page'::text,
      'founders'::text,
      'commercial'::text,
      'payments'::text,
      'app_downloads'::text,
      'social'::text
    ])
  );

CREATE POLICY "workspace settings authenticated read"
  ON public.workspace_settings
  FOR SELECT
  TO authenticated
  USING (
    key = ANY (ARRAY[
      'business'::text,
      'homepage'::text,
      'service_page'::text,
      'founders'::text,
      'commercial'::text,
      'payments'::text,
      'app_downloads'::text,
      'social'::text
    ])
    OR private.workspace_can('configuration'::text)
    OR EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role = ANY (ARRAY['owner'::public.user_role, 'admin'::public.user_role])
        AND NOT COALESCE(p.is_suspended, false)
    )
  );
