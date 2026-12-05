-- Applied to Supabase project ocknwfcojeltedzgdbxv as migration 20261205193717

-- 1. Lock down legacy public.site_settings (app reads workspace_settings instead)
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.site_settings FROM PUBLIC, anon;

DROP POLICY IF EXISTS "public read settings" ON public.site_settings;
DROP POLICY IF EXISTS "admin settings" ON public.site_settings;

CREATE POLICY "site_settings_active_owner_all"
  ON public.site_settings
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'owner'
        AND NOT COALESCE(p.is_suspended, false)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'owner'
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

-- 2. Tighten storage.objects policies on private-files bucket
DROP POLICY IF EXISTS "authenticated storage read" ON storage.objects;
DROP POLICY IF EXISTS "authenticated storage insert" ON storage.objects;

CREATE POLICY "private_files_self_or_owner_read"
  ON storage.objects
  FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'private-files'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role::text IN ('owner', 'admin')
          OR (
            owner = (SELECT auth.uid())
            AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
          )
        )
    )
  );

CREATE POLICY "private_files_active_staff_insert"
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'private-files'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('owner', 'admin')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

CREATE POLICY "private_files_active_owner_delete"
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'private-files'
    AND EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text = 'owner'
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

NOTIFY pgrst, 'reload schema';
