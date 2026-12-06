-- ============================================================================
-- Migration: Sequential ASP Student & Order IDs, Extended Student Contact &
--            Institution Profiles, Multi-Format Private Order File Exchange,
--            Staff Order Workflow RPC, and Multi-Channel Notifications
-- ============================================================================

-- 1. Sequential sequences for ASP Student IDs and Order IDs
CREATE SEQUENCE IF NOT EXISTS public.asp_student_seq START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;
CREATE SEQUENCE IF NOT EXISTS public.asp_order_seq START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

-- Helper: format E.164 WhatsApp phone safely
CREATE OR REPLACE FUNCTION private.normalize_whatsapp_e164(p_country_code text, p_raw text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  v_raw text := trim(coalesce(p_raw, ''));
  v_cc text := regexp_replace(coalesce(p_country_code, ''), '[^0-9]', '', 'g');
  v_digits text;
BEGIN
  IF v_raw = '' THEN
    RETURN NULL;
  END IF;
  IF left(v_raw, 1) = '+' THEN
    v_digits := regexp_replace(v_raw, '[^0-9]', '', 'g');
    IF length(v_digits) >= 7 THEN
      RETURN '+' || v_digits;
    END IF;
    RETURN NULL;
  END IF;
  IF left(v_raw, 2) = '00' THEN
    v_digits := regexp_replace(substring(v_raw from 3), '[^0-9]', '', 'g');
    IF length(v_digits) >= 7 THEN
      RETURN '+' || v_digits;
    END IF;
    RETURN NULL;
  END IF;
  v_digits := regexp_replace(v_raw, '[^0-9]', '', 'g');
  IF v_digits = '' THEN
    RETURN NULL;
  END IF;
  IF v_cc <> '' THEN
    IF left(v_digits, length(v_cc)) = v_cc AND length(v_digits) >= length(v_cc) + 7 THEN
      RETURN '+' || v_digits;
    END IF;
    v_digits := ltrim(v_digits, '0');
    IF v_digits = '' THEN
      RETURN NULL;
    END IF;
    RETURN '+' || v_cc || v_digits;
  END IF;
  IF length(v_digits) >= 8 THEN
    RETURN '+' || v_digits;
  END IF;
  RETURN v_raw;
END;
$$;

-- 2. Extend public.profiles with ASP Student ID & full contact / academic fields
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS student_code text,
  ADD COLUMN IF NOT EXISTS phone_country_code text,
  ADD COLUMN IF NOT EXISTS whatsapp_number text,
  ADD COLUMN IF NOT EXISTS country text,
  ADD COLUMN IF NOT EXISTS city text,
  ADD COLUMN IF NOT EXISTS institution_type text,
  ADD COLUMN IF NOT EXISTS institution_name text;

-- Backfill founder contact phones from workspace_settings if currently blank
UPDATE public.profiles p
SET
  phone_country_code = COALESCE(p.phone_country_code, '+263'),
  phone = COALESCE(NULLIF(trim(p.phone), ''), '+263 787 700 388'),
  whatsapp_number = COALESCE(NULLIF(trim(p.whatsapp_number), ''), '+263787700388'),
  country = COALESCE(NULLIF(trim(p.country), ''), 'Zimbabwe'),
  city = COALESCE(NULLIF(trim(p.city), ''), 'Harare')
WHERE lower(p.email) = 'pardonshumba2021@gmail.com';

UPDATE public.profiles p
SET
  phone_country_code = COALESCE(p.phone_country_code, '+263'),
  phone = COALESCE(NULLIF(trim(p.phone), ''), '+263 782 514 255'),
  whatsapp_number = COALESCE(NULLIF(trim(p.whatsapp_number), ''), '+263782514255'),
  country = COALESCE(NULLIF(trim(p.country), ''), 'Zimbabwe'),
  city = COALESCE(NULLIF(trim(p.city), ''), 'Harare')
WHERE lower(p.email) = 'tatendamakuvaza3@gmail.com';

-- Backfill deterministic sequential ASP Student IDs for all existing profiles
DO $$
DECLARE
  r record;
  v_yr text;
  v_n bigint;
BEGIN
  FOR r IN
    SELECT id, created_at
    FROM public.profiles
    WHERE student_code IS NULL OR trim(student_code) = ''
    ORDER BY created_at ASC, id ASC
  LOOP
    v_yr := to_char(coalesce(r.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
    v_n := nextval('public.asp_student_seq');
    UPDATE public.profiles
    SET student_code = format('ASP-STU-%s-%s', v_yr, lpad(v_n::text, 4, '0'))
    WHERE id = r.id;
  END LOOP;
END;
$$;

ALTER TABLE public.profiles
  ALTER COLUMN student_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS profiles_student_code_uidx ON public.profiles (student_code);

-- Trigger: auto-assign immutable ASP Student ID and normalize WhatsApp E.164
CREATE OR REPLACE FUNCTION public.profiles_assign_student_code()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_yr text;
  v_n bigint;
  v_norm text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.student_code IS NULL OR trim(NEW.student_code) = '' THEN
      v_yr := to_char(coalesce(NEW.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
      v_n := nextval('public.asp_student_seq');
      NEW.student_code := format('ASP-STU-%s-%s', v_yr, lpad(v_n::text, 4, '0'));
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.student_code := OLD.student_code;
  END IF;

  v_norm := private.normalize_whatsapp_e164(
    NEW.phone_country_code,
    COALESCE(NULLIF(trim(NEW.whatsapp_number), ''), NEW.phone)
  );
  IF v_norm IS NOT NULL THEN
    NEW.whatsapp_number := v_norm;
    IF NEW.phone IS NULL OR trim(NEW.phone) = '' THEN
      NEW.phone := v_norm;
    END IF;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS profiles_assign_student_code_trg ON public.profiles;
CREATE TRIGGER profiles_assign_student_code_trg
  BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_assign_student_code();

-- Update auth signup trigger to capture registration metadata fields
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_cc text := NULLIF(trim(coalesce(new.raw_user_meta_data->>'phone_country_code', '')), '');
  v_phone text := NULLIF(trim(coalesce(new.raw_user_meta_data->>'phone', '')), '');
  v_wa text := NULLIF(trim(coalesce(new.raw_user_meta_data->>'whatsapp_number', '')), '');
BEGIN
  INSERT INTO public.profiles (
    id, email, full_name, role,
    phone_country_code, phone, whatsapp_number,
    country, city, institution_type, institution_name
  )
  VALUES (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data->>'full_name'), ''), split_part(new.email, '@', 1)),
    'student'::public.user_role,
    v_cc,
    COALESCE(v_phone, v_wa),
    private.normalize_whatsapp_e164(v_cc, COALESCE(v_wa, v_phone)),
    NULLIF(trim(coalesce(new.raw_user_meta_data->>'country', '')), ''),
    NULLIF(trim(coalesce(new.raw_user_meta_data->>'city', '')), ''),
    NULLIF(trim(coalesce(new.raw_user_meta_data->>'institution_type', '')), ''),
    NULLIF(trim(coalesce(new.raw_user_meta_data->>'institution_name', '')), '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$;

-- Respect column-level GRANT discipline on public.profiles
GRANT SELECT (student_code, phone_country_code, whatsapp_number, country, city, institution_type, institution_name)
  ON public.profiles TO authenticated;
GRANT UPDATE (phone_country_code, whatsapp_number, country, city, institution_type, institution_name)
  ON public.profiles TO authenticated;

-- 3. Extend public.orders with sequential ASP Order ID + student snapshot fields
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS order_code text,
  ADD COLUMN IF NOT EXISTS student_code text,
  ADD COLUMN IF NOT EXISTS student_full_name text,
  ADD COLUMN IF NOT EXISTS student_email text,
  ADD COLUMN IF NOT EXISTS student_phone_country_code text,
  ADD COLUMN IF NOT EXISTS student_whatsapp text,
  ADD COLUMN IF NOT EXISTS student_country text,
  ADD COLUMN IF NOT EXISTS student_city text,
  ADD COLUMN IF NOT EXISTS student_institution_type text,
  ADD COLUMN IF NOT EXISTS student_institution_name text,
  ADD COLUMN IF NOT EXISTS delivery_notes text;

-- Backfill existing orders deterministically
DO $$
DECLARE
  r record;
  v_yr text;
  v_n bigint;
BEGIN
  FOR r IN
    SELECT o.id, o.created_at,
           p.student_code, p.full_name, p.email, p.phone_country_code,
           COALESCE(NULLIF(trim(p.whatsapp_number), ''), p.phone) AS wa,
           p.country, p.city, p.institution_type, p.institution_name
    FROM public.orders o
    LEFT JOIN public.profiles p ON p.id = o.student_id
    ORDER BY o.created_at ASC, o.id ASC
  LOOP
    v_yr := to_char(coalesce(r.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
    IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id = r.id AND order_code IS NOT NULL AND trim(order_code) <> '') THEN
      v_n := nextval('public.asp_order_seq');
      UPDATE public.orders
      SET order_code = format('ASP-ORD-%s-%s', v_yr, lpad(v_n::text, 4, '0'))
      WHERE id = r.id;
    END IF;
    UPDATE public.orders
    SET
      student_code = COALESCE(NULLIF(trim(student_code), ''), r.student_code),
      student_full_name = COALESCE(NULLIF(trim(student_full_name), ''), r.full_name),
      student_email = COALESCE(NULLIF(trim(student_email), ''), r.email),
      student_phone_country_code = COALESCE(NULLIF(trim(student_phone_country_code), ''), r.phone_country_code),
      student_whatsapp = COALESCE(NULLIF(trim(student_whatsapp), ''), r.wa),
      student_country = COALESCE(NULLIF(trim(student_country), ''), r.country),
      student_city = COALESCE(NULLIF(trim(student_city), ''), r.city),
      student_institution_type = COALESCE(NULLIF(trim(student_institution_type), ''), r.institution_type),
      student_institution_name = COALESCE(NULLIF(trim(student_institution_name), ''), r.institution_name)
    WHERE id = r.id;
  END LOOP;
END;
$$;

ALTER TABLE public.orders
  ALTER COLUMN order_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS orders_order_code_uidx ON public.orders (order_code);
CREATE INDEX IF NOT EXISTS orders_student_code_idx ON public.orders (student_code);
CREATE INDEX IF NOT EXISTS orders_created_at_idx ON public.orders (created_at DESC);

-- Trigger: auto-assign ASP-ORD-YYYY-NNNN, snapshot student fields & backfill blank profile fields
CREATE OR REPLACE FUNCTION public.orders_assign_code_and_snapshot()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_yr text;
  v_n bigint;
  v_prof record;
  v_norm_wa text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_yr := to_char(coalesce(NEW.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
    v_n := nextval('public.asp_order_seq');
    NEW.order_code := format('ASP-ORD-%s-%s', v_yr, lpad(v_n::text, 4, '0'));

    SELECT student_code, full_name, email, phone_country_code, whatsapp_number, phone,
           country, city, institution_type, institution_name
    INTO v_prof
    FROM public.profiles
    WHERE id = NEW.student_id;

    IF FOUND THEN
      NEW.student_code := v_prof.student_code;
      NEW.student_full_name := COALESCE(NULLIF(trim(NEW.student_full_name), ''), v_prof.full_name);
      NEW.student_email := COALESCE(NULLIF(trim(NEW.student_email), ''), v_prof.email);
      NEW.student_phone_country_code := COALESCE(NULLIF(trim(NEW.student_phone_country_code), ''), v_prof.phone_country_code);
      v_norm_wa := private.normalize_whatsapp_e164(
        NEW.student_phone_country_code,
        COALESCE(NULLIF(trim(NEW.student_whatsapp), ''), NULLIF(trim(v_prof.whatsapp_number), ''), v_prof.phone)
      );
      NEW.student_whatsapp := v_norm_wa;
      NEW.student_country := COALESCE(NULLIF(trim(NEW.student_country), ''), v_prof.country);
      NEW.student_city := COALESCE(NULLIF(trim(NEW.student_city), ''), v_prof.city);
      NEW.student_institution_type := COALESCE(NULLIF(trim(NEW.student_institution_type), ''), v_prof.institution_type);
      NEW.student_institution_name := COALESCE(NULLIF(trim(NEW.student_institution_name), ''), v_prof.institution_name);

      UPDATE public.profiles
      SET
        phone_country_code = COALESCE(NULLIF(trim(phone_country_code), ''), NEW.student_phone_country_code),
        whatsapp_number = COALESCE(NULLIF(trim(whatsapp_number), ''), NEW.student_whatsapp),
        phone = COALESCE(NULLIF(trim(phone), ''), NEW.student_whatsapp),
        country = COALESCE(NULLIF(trim(country), ''), NEW.student_country),
        city = COALESCE(NULLIF(trim(city), ''), NEW.student_city),
        institution_type = COALESCE(NULLIF(trim(institution_type), ''), NEW.student_institution_type),
        institution_name = COALESCE(NULLIF(trim(institution_name), ''), NEW.student_institution_name)
      WHERE id = NEW.student_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.order_code := OLD.order_code;
    NEW.student_code := COALESCE(OLD.student_code, NEW.student_code);
    IF NEW.student_whatsapp IS NOT NULL AND trim(NEW.student_whatsapp) <> '' THEN
      NEW.student_whatsapp := COALESCE(
        private.normalize_whatsapp_e164(NEW.student_phone_country_code, NEW.student_whatsapp),
        trim(NEW.student_whatsapp)
      );
    END IF;
    NEW.updated_at := now();
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS orders_assign_code_and_snapshot_trg ON public.orders;
CREATE TRIGGER orders_assign_code_and_snapshot_trg
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.orders_assign_code_and_snapshot();

GRANT SELECT, INSERT, UPDATE ON public.orders TO authenticated;

-- 4. Multi-format Private Order Files metadata + Storage policies (up to 50 MB)
UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = NULL
WHERE id = 'private-files';

ALTER TABLE public.order_files
  ADD COLUMN IF NOT EXISTS file_category text NOT NULL DEFAULT 'student_brief',
  ADD COLUMN IF NOT EXISTS uploader_role text,
  ADD COLUMN IF NOT EXISTS uploader_name text,
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS is_deliverable boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notified_at timestamptz;

ALTER TABLE public.order_files DROP CONSTRAINT IF EXISTS order_files_category_check;
ALTER TABLE public.order_files
  ADD CONSTRAINT order_files_category_check
  CHECK (file_category IN (
    'student_brief','student_draft','student_data',
    'completed_work','feedback_review','supporting_media','other'
  ));

ALTER TABLE public.order_files DROP CONSTRAINT IF EXISTS order_files_safe_ext_check;
ALTER TABLE public.order_files
  ADD CONSTRAINT order_files_safe_ext_check
  CHECK (file_name !~* '\.(exe|bat|cmd|msi|dll|scr|vbs|ps1|sh|com|pif|jar|php|jsp|asp|aspx|hta|cpl)$');

ALTER TABLE public.order_files DROP CONSTRAINT IF EXISTS order_files_size_check;
ALTER TABLE public.order_files
  ADD CONSTRAINT order_files_size_check
  CHECK (file_size IS NULL OR (file_size >= 0 AND file_size <= 52428800));

CREATE INDEX IF NOT EXISTS order_files_order_id_idx ON public.order_files (order_id, created_at DESC);

CREATE OR REPLACE FUNCTION public.order_files_before_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_prof record;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  SELECT role::text AS role, full_name, is_suspended
  INTO v_prof
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND OR coalesce(v_prof.is_suspended, false) THEN
    RAISE EXCEPTION 'Active profile required' USING ERRCODE = '42501';
  END IF;

  NEW.uploaded_by := v_uid;
  NEW.uploader_role := v_prof.role;
  NEW.uploader_name := v_prof.full_name;
  NEW.scan_status := COALESCE(NULLIF(trim(NEW.scan_status), ''), 'stored_private');

  IF v_prof.role = 'student' THEN
    NEW.is_deliverable := false;
    IF NEW.file_category IN ('completed_work', 'feedback_review') THEN
      NEW.file_category := 'student_draft';
    END IF;
  ELSIF NEW.file_category = 'completed_work' THEN
    NEW.is_deliverable := true;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS order_files_before_insert_trg ON public.order_files;
CREATE TRIGGER order_files_before_insert_trg
  BEFORE INSERT ON public.order_files
  FOR EACH ROW
  EXECUTE FUNCTION public.order_files_before_insert();

GRANT SELECT, INSERT, DELETE ON public.order_files TO authenticated;

DROP POLICY IF EXISTS "order participants files" ON public.order_files;
DROP POLICY IF EXISTS "order participants insert files" ON public.order_files;
DROP POLICY IF EXISTS "order_files_select_policy" ON public.order_files;
DROP POLICY IF EXISTS "order_files_insert_policy" ON public.order_files;
DROP POLICY IF EXISTS "order_files_delete_policy" ON public.order_files;

CREATE POLICY "order_files_select_policy" ON public.order_files
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner', 'admin', 'reviewer', 'finance')
          OR private.workspace_can('operations')
          OR EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_files.order_id
              AND (o.student_id = p.id OR o.assigned_to = p.id)
          )
        )
    )
  );

CREATE POLICY "order_files_insert_policy" ON public.order_files
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner', 'admin', 'reviewer')
          OR EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_files.order_id
              AND (o.student_id = p.id OR o.assigned_to = p.id)
          )
        )
    )
  );

CREATE POLICY "order_files_delete_policy" ON public.order_files
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner', 'admin')
          OR order_files.uploaded_by = p.id
        )
    )
  );

CREATE OR REPLACE FUNCTION private.can_access_private_order_object(p_object_name text, p_write boolean DEFAULT false)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_susp boolean;
  v_parts text[];
  v_order_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RETURN false;
  END IF;
  SELECT role::text, COALESCE(is_suspended, false)
  INTO v_role, v_susp
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND OR v_susp THEN
    RETURN false;
  END IF;

  IF v_role IN ('owner', 'admin') THEN
    RETURN true;
  END IF;

  v_parts := string_to_array(p_object_name, '/');
  IF array_length(v_parts, 1) >= 3 AND v_parts[1] = 'orders' THEN
    BEGIN
      v_order_id := v_parts[2]::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RETURN false;
    END;

    IF v_role = 'reviewer' THEN
      RETURN EXISTS (SELECT 1 FROM public.orders o WHERE o.id = v_order_id);
    END IF;
    IF NOT p_write AND v_role = 'finance' THEN
      RETURN EXISTS (SELECT 1 FROM public.orders o WHERE o.id = v_order_id);
    END IF;
    RETURN EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = v_order_id
        AND (o.student_id = v_uid OR o.assigned_to = v_uid)
    );
  END IF;

  IF NOT p_write AND array_length(v_parts, 1) >= 2 AND v_parts[1] = v_uid::text THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

DROP POLICY IF EXISTS "private_files_self_or_owner_read" ON storage.objects;
DROP POLICY IF EXISTS "private_files_active_staff_insert" ON storage.objects;
DROP POLICY IF EXISTS "private_files_active_owner_delete" ON storage.objects;
DROP POLICY IF EXISTS "private_files_order_or_staff_read" ON storage.objects;
DROP POLICY IF EXISTS "private_files_order_or_staff_insert" ON storage.objects;
DROP POLICY IF EXISTS "private_files_order_or_staff_delete" ON storage.objects;

CREATE POLICY "private_files_order_or_staff_read" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'private-files'
    AND private.can_access_private_order_object(name, false)
  );

CREATE POLICY "private_files_order_or_staff_insert" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'private-files'
    AND name !~* '\.(exe|bat|cmd|msi|dll|scr|vbs|ps1|sh|com|pif|jar|php|jsp|asp|aspx|hta|cpl)$'
    AND private.can_access_private_order_object(name, true)
  );

CREATE POLICY "private_files_order_or_staff_delete" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'private-files'
    AND (
      owner = (SELECT auth.uid())
      OR EXISTS (
        SELECT 1 FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.role IN ('owner', 'admin')
          AND NOT COALESCE(p.is_suspended, false)
      )
    )
  );

-- 5. Staff Order Workflow RPC
CREATE OR REPLACE FUNCTION public.workspace_update_order(
  p_order_id uuid,
  p_values jsonb,
  p_expected_revision integer DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_susp boolean;
  v_order public.orders%ROWTYPE;
  v_before jsonb;
  v_after jsonb;
  v_status text;
  v_assigned uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT role::text, COALESCE(is_suspended, false)
  INTO v_role, v_susp
  FROM public.profiles
  WHERE id = v_uid;

  IF NOT FOUND OR v_susp THEN
    RAISE EXCEPTION 'Active profile required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    v_role IN ('owner', 'admin', 'reviewer')
    OR private.workspace_can('operations')
    OR (v_role = 'tutor' AND v_order.assigned_to = v_uid)
  ) THEN
    RAISE EXCEPTION 'Permission required to update this order' USING ERRCODE = '42501';
  END IF;

  IF p_expected_revision IS NOT NULL AND v_order.workspace_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'Order changed by someone else; refresh before saving' USING ERRCODE = '40001';
  END IF;

  v_before := to_jsonb(v_order);

  v_status := NULLIF(trim(coalesce(p_values->>'status', '')), '');
  IF v_status IS NOT NULL AND v_status NOT IN (
    'submitted','under_review','quoted','accepted','in_progress',
    'awaiting_review','completed','paused_integrity','cancelled'
  ) THEN
    RAISE EXCEPTION 'Invalid order status: %', v_status USING ERRCODE = '22023';
  END IF;

  IF p_values ? 'assigned_to' THEN
    IF v_role NOT IN ('owner', 'admin') THEN
      RAISE EXCEPTION 'Only owners or admins can reassign orders' USING ERRCODE = '42501';
    END IF;
    IF trim(coalesce(p_values->>'assigned_to', '')) = '' THEN
      v_assigned := NULL;
    ELSE
      v_assigned := (p_values->>'assigned_to')::uuid;
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = v_assigned AND role IN ('tutor','reviewer','admin','owner') AND NOT COALESCE(is_suspended, false)
      ) THEN
        RAISE EXCEPTION 'Selected assignee must be an active staff member' USING ERRCODE = '22023';
      END IF;
    END IF;
  ELSE
    v_assigned := v_order.assigned_to;
  END IF;

  UPDATE public.orders
  SET
    status = COALESCE(v_status::public.order_status, status),
    assigned_to = v_assigned,
    integrity_flag = CASE WHEN p_values ? 'integrity_flag' THEN COALESCE((p_values->>'integrity_flag')::boolean, false) ELSE integrity_flag END,
    delivery_notes = CASE WHEN p_values ? 'delivery_notes' THEN NULLIF(trim(coalesce(p_values->>'delivery_notes','')), '') ELSE delivery_notes END,
    student_full_name = CASE WHEN p_values ? 'student_full_name' AND v_role IN ('owner','admin') THEN COALESCE(NULLIF(trim(p_values->>'student_full_name'),''), student_full_name) ELSE student_full_name END,
    student_email = CASE WHEN p_values ? 'student_email' AND v_role IN ('owner','admin') THEN COALESCE(NULLIF(trim(p_values->>'student_email'),''), student_email) ELSE student_email END,
    student_phone_country_code = CASE WHEN p_values ? 'student_phone_country_code' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_phone_country_code','')), '') ELSE student_phone_country_code END,
    student_whatsapp = CASE WHEN p_values ? 'student_whatsapp' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_whatsapp','')), '') ELSE student_whatsapp END,
    student_country = CASE WHEN p_values ? 'student_country' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_country','')), '') ELSE student_country END,
    student_city = CASE WHEN p_values ? 'student_city' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_city','')), '') ELSE student_city END,
    student_institution_type = CASE WHEN p_values ? 'student_institution_type' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_institution_type','')), '') ELSE student_institution_type END,
    student_institution_name = CASE WHEN p_values ? 'student_institution_name' AND v_role IN ('owner','admin') THEN NULLIF(trim(coalesce(p_values->>'student_institution_name','')), '') ELSE student_institution_name END
  WHERE id = p_order_id
  RETURNING to_jsonb(orders.*) INTO v_after;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_uid, 'order_updated', 'orders', p_order_id::text, v_before, v_after);

  RETURN v_after;
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_update_order(uuid, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_update_order(uuid, jsonb, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_assignable_staff()
RETURNS TABLE (id uuid, full_name text, email text, role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
  SELECT p.id, p.full_name, p.email, p.role::text
  FROM public.profiles p
  WHERE NOT COALESCE(p.is_suspended, false)
    AND p.role IN ('owner','admin','tutor','reviewer')
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      WHERE me.id = (SELECT auth.uid())
        AND NOT COALESCE(me.is_suspended, false)
        AND me.role IN ('owner','admin','reviewer','tutor')
    )
  ORDER BY p.role, p.full_name;
$$;

REVOKE ALL ON FUNCTION public.get_assignable_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_assignable_staff() TO authenticated;

-- 6. Real-Time Multi-Channel Notifications
ALTER TABLE public.notifications
  ADD COLUMN IF NOT EXISTS order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS action_url text,
  ADD COLUMN IF NOT EXISTS metadata jsonb DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

GRANT SELECT (order_id, action_url, metadata) ON public.notifications TO authenticated;
GRANT UPDATE (is_read) ON public.notifications TO authenticated;
GRANT DELETE ON public.notifications TO authenticated;

DROP POLICY IF EXISTS "update own notifications" ON public.notifications;
CREATE POLICY "update own notifications" ON public.notifications
  FOR UPDATE TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "delete own notifications" ON public.notifications;
CREATE POLICY "delete own notifications" ON public.notifications
  FOR DELETE TO authenticated
  USING ((SELECT auth.uid()) = user_id);

CREATE TABLE IF NOT EXISTS public.notification_dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN (
    'new_order','deliverable_uploaded','student_file_uploaded','order_status_changed','manual_message'
  )),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  order_code text,
  channel text NOT NULL CHECK (channel IN ('whatsapp','email','in_app','web_push')),
  recipient_label text,
  recipient_target text NOT NULL,
  subject text,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'queued_manual' CHECK (status IN (
    'sent','queued_manual','failed','provider_not_configured','skipped'
  )),
  provider text,
  provider_response text,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notification_dispatches_created_idx ON public.notification_dispatches (created_at DESC);
CREATE INDEX IF NOT EXISTS notification_dispatches_order_idx ON public.notification_dispatches (order_id, created_at DESC);

ALTER TABLE public.notification_dispatches ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.notification_dispatches TO authenticated;

DROP POLICY IF EXISTS "staff read notification dispatches" ON public.notification_dispatches;
CREATE POLICY "staff read notification dispatches" ON public.notification_dispatches
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner', 'admin', 'reviewer')
          OR (p.role = 'tutor' AND EXISTS (
            SELECT 1 FROM public.orders o WHERE o.id = notification_dispatches.order_id AND o.assigned_to = p.id
          ))
        )
    )
  );

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  device_label text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, DELETE ON public.push_subscriptions TO authenticated;

DROP POLICY IF EXISTS "own push subscriptions" ON public.push_subscriptions;
CREATE POLICY "own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 7. Extend workspace_settings key check, lock `notifications` SELECT to staff, add public `app_downloads`
ALTER TABLE public.workspace_settings DROP CONSTRAINT IF EXISTS workspace_settings_key_check;
ALTER TABLE public.workspace_settings
  ADD CONSTRAINT workspace_settings_key_check
  CHECK (key = ANY (ARRAY[
    'business'::text, 'homepage'::text, 'service_page'::text,
    'founders'::text, 'commercial'::text, 'payments'::text,
    'notifications'::text, 'app_downloads'::text
  ]));

DROP POLICY IF EXISTS "workspace settings public read" ON public.workspace_settings;
CREATE POLICY "workspace settings public read" ON public.workspace_settings
  FOR SELECT TO anon, authenticated
  USING (
    key <> 'notifications'
    OR private.workspace_can('configuration')
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role IN ('owner','admin')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

INSERT INTO public.workspace_settings (key, value, workspace_revision)
VALUES (
  'notifications',
  jsonb_build_object(
    'team_whatsapp_numbers', E'+263787700388 (Pardon Shumba)\n+263782514255 (Tatenda Makuvaza)',
    'team_emails', E'pardonshumba2021@gmail.com\ntatendamakuvaza3@gmail.com\ntatmaqinnovations@gmail.com',
    'notify_team_on_new_order', true,
    'notify_team_on_student_upload', true,
    'notify_student_on_deliverable', true,
    'notify_student_on_status_change', true
  ),
  1
)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.workspace_settings (key, value, workspace_revision)
VALUES (
  'app_downloads',
  jsonb_build_object(
    'android_apk_url', '',
    'ios_store_url', '',
    'windows_installer_url', '',
    'macos_installer_url', ''
  ),
  1
)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.workspace_save_setting(p_key text, p_values jsonb, p_expected_revision integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_allowed text[];
  v_key text;
  v_old jsonb;
  v_value jsonb;
  v_current_revision integer;
  v_revision integer;
BEGIN
  IF NOT private.workspace_can('configuration') THEN
    RAISE EXCEPTION 'Configuration permission required' USING ERRCODE = '42501';
  END IF;
  IF p_values IS NULL OR jsonb_typeof(p_values) <> 'object' THEN
    RAISE EXCEPTION 'Setting values must be a JSON object' USING ERRCODE = '22023';
  END IF;

  CASE p_key
    WHEN 'business' THEN
      v_allowed := ARRAY['name','legal_name','structure','address','target_markets','public_email','phone','whatsapp','canonical_url'];
    WHEN 'homepage' THEN
      v_allowed := ARRAY['eyebrow','headline','description','pricing_note','how_title','step1_title','step1_body','step2_title','step2_body','step3_title','step3_body'];
    WHEN 'service_page' THEN
      v_allowed := ARRAY['title','description'];
    WHEN 'founders' THEN
      v_allowed := ARRAY[
        'pardon_name','pardon_role','pardon_bio','pardon_email','pardon_phone','pardon_whatsapp',
        'pardon_photo_url','pardon_video_url','pardon_gallery','pardon_videos',
        'pardon_linkedin','pardon_facebook','pardon_instagram','pardon_x','pardon_tiktok','pardon_youtube','pardon_github','pardon_website','pardon_links',
        'tatenda_name','tatenda_role','tatenda_bio','tatenda_email','tatenda_phone','tatenda_whatsapp',
        'tatenda_photo_url','tatenda_video_url','tatenda_gallery','tatenda_videos',
        'tatenda_linkedin','tatenda_facebook','tatenda_instagram','tatenda_x','tatenda_tiktok','tatenda_youtube','tatenda_github','tatenda_website','tatenda_links'
      ];
    WHEN 'commercial' THEN
      v_allowed := ARRAY['quote_validity_days','deposit_mode','turnaround_rule','refund_rule','revision_rule'];
    WHEN 'payments' THEN
      v_allowed := ARRAY[
        'headline','intro','currencies','instructions','account_holder_note',
        'posb_usd_account','posb_zwg_account','ecocash_account','innbucks_account','onemoney_account','other_methods'
      ];
    WHEN 'notifications' THEN
      v_allowed := ARRAY[
        'team_whatsapp_numbers','team_emails',
        'notify_team_on_new_order','notify_team_on_student_upload',
        'notify_student_on_deliverable','notify_student_on_status_change'
      ];
    WHEN 'app_downloads' THEN
      v_allowed := ARRAY['android_apk_url','ios_store_url','windows_installer_url','macos_installer_url'];
    ELSE
      RAISE EXCEPTION 'Unknown setting key' USING ERRCODE = '22023';
  END CASE;

  FOR v_key IN SELECT jsonb_object_keys(p_values) LOOP
    IF NOT (v_key = ANY(v_allowed)) THEN
      RAISE EXCEPTION 'Unknown setting field: %', v_key USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF p_key = 'business' AND (length(trim(coalesce(p_values->>'name',''))) < 2 OR length(trim(coalesce(p_values->>'legal_name',''))) < 2) THEN
    RAISE EXCEPTION 'Display and legal names are required' USING ERRCODE = '22023';
  ELSIF p_key = 'homepage' AND (length(trim(coalesce(p_values->>'headline',''))) < 3 OR length(trim(coalesce(p_values->>'description',''))) < 10) THEN
    RAISE EXCEPTION 'Homepage headline and description are required' USING ERRCODE = '22023';
  ELSIF p_key = 'service_page' AND (length(trim(coalesce(p_values->>'title',''))) < 3 OR length(trim(coalesce(p_values->>'description',''))) < 10) THEN
    RAISE EXCEPTION 'Service page title and description are required' USING ERRCODE = '22023';
  ELSIF p_key = 'commercial' THEN
    IF coalesce(p_values->>'quote_validity_days','') !~ '^[0-9]{1,3}$' THEN
      RAISE EXCEPTION 'Quote validity must be a whole number from 1 to 365' USING ERRCODE = '22023';
    END IF;
    IF (p_values->>'quote_validity_days')::integer NOT BETWEEN 1 AND 365 THEN
      RAISE EXCEPTION 'Quote validity must be a whole number from 1 to 365' USING ERRCODE = '22023';
    END IF;
  ELSIF p_key = 'payments' AND length(trim(coalesce(p_values->>'headline',''))) < 3 THEN
    RAISE EXCEPTION 'Payments headline is required' USING ERRCODE = '22023';
  ELSIF p_key = 'founders' THEN
    IF length(trim(coalesce(p_values->>'pardon_name',''))) < 2 OR length(trim(coalesce(p_values->>'tatenda_name',''))) < 2 THEN
      RAISE EXCEPTION 'Both founder names are required' USING ERRCODE = '22023';
    END IF;
    IF octet_length(p_values::text) > 100000 THEN
      RAISE EXCEPTION 'Founder settings payload is too large (max 100 KB metadata; upload large files to storage)' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_expected_revision IS NULL OR p_expected_revision < 0 THEN
    RAISE EXCEPTION 'Invalid setting revision' USING ERRCODE = '22023';
  END IF;

  SELECT value, workspace_revision INTO v_old, v_current_revision
  FROM public.workspace_settings WHERE key = p_key FOR UPDATE;
  IF FOUND THEN
    IF p_expected_revision IS DISTINCT FROM v_current_revision THEN
      RAISE EXCEPTION 'Setting changed; refresh before saving' USING ERRCODE = '40001';
    END IF;
    UPDATE public.workspace_settings
    SET value = p_values, updated_by = v_actor, updated_at = now()
    WHERE key = p_key
    RETURNING value, workspace_revision INTO v_value, v_revision;
  ELSE
    IF p_expected_revision <> 0 THEN
      RAISE EXCEPTION 'Setting no longer exists; refresh before saving' USING ERRCODE = '40001';
    END IF;
    INSERT INTO public.workspace_settings (key, value, workspace_revision, updated_by)
    VALUES (p_key, p_values, 1, v_actor)
    RETURNING value, workspace_revision INTO v_value, v_revision;
  END IF;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (
    v_actor, 'setting_saved', 'workspace_settings', p_key,
    CASE WHEN v_old IS NULL THEN NULL ELSE jsonb_build_object('value', v_old, 'workspace_revision', v_current_revision) END,
    jsonb_build_object('value', v_value, 'workspace_revision', v_revision)
  );
  RETURN jsonb_build_object('key', p_key, 'value', v_value, 'workspace_revision', v_revision);
END;
$$;

-- 8. Notification Orchestration RPCs
CREATE OR REPLACE FUNCTION public.get_notification_dispatch_context(
  p_order_id uuid,
  p_event_type text
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_susp boolean;
  v_order record;
  v_svc_title text;
  v_cfg_notif jsonb;
  v_cfg_founders jsonb;
  v_cfg_business jsonb;
  v_staff_users jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  SELECT role::text, COALESCE(is_suspended, false) INTO v_role, v_susp
  FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_susp THEN
    RAISE EXCEPTION 'Active profile required' USING ERRCODE = '42501';
  END IF;

  IF p_event_type NOT IN ('new_order','deliverable_uploaded','student_file_uploaded','order_status_changed','manual_message') THEN
    RAISE EXCEPTION 'Unsupported notification event type' USING ERRCODE = '22023';
  END IF;

  SELECT o.*,
         p.student_code AS prof_student_code,
         p.full_name AS prof_full_name,
         p.email AS prof_email,
         COALESCE(NULLIF(trim(p.whatsapp_number), ''), p.phone) AS prof_whatsapp,
         p.country AS prof_country,
         p.city AS prof_city,
         p.institution_type AS prof_institution_type,
         p.institution_name AS prof_institution_name
  INTO v_order
  FROM public.orders o
  LEFT JOIN public.profiles p ON p.id = o.student_id
  WHERE o.id = p_order_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
  END IF;

  IF v_role = 'student' THEN
    IF v_order.student_id <> v_uid OR p_event_type NOT IN ('new_order','student_file_uploaded') THEN
      RAISE EXCEPTION 'Not authorized to dispatch this notification' USING ERRCODE = '42501';
    END IF;
  ELSIF v_role = 'tutor' THEN
    IF v_order.assigned_to <> v_uid AND v_order.student_id <> v_uid THEN
      RAISE EXCEPTION 'Not authorized for this order' USING ERRCODE = '42501';
    END IF;
  ELSIF v_role NOT IN ('owner','admin','reviewer') THEN
    IF v_order.student_id <> v_uid OR p_event_type NOT IN ('new_order','student_file_uploaded') THEN
      RAISE EXCEPTION 'Not authorized for this notification' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT title INTO v_svc_title FROM public.services WHERE id = v_order.service_id;
  SELECT value INTO v_cfg_notif FROM public.workspace_settings WHERE key = 'notifications';
  SELECT value INTO v_cfg_founders FROM public.workspace_settings WHERE key = 'founders';
  SELECT value INTO v_cfg_business FROM public.workspace_settings WHERE key = 'business';

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', sp.id,
    'full_name', sp.full_name,
    'email', sp.email,
    'role', sp.role::text,
    'whatsapp', COALESCE(NULLIF(trim(sp.whatsapp_number), ''), sp.phone)
  )), '[]'::jsonb)
  INTO v_staff_users
  FROM public.profiles sp
  WHERE NOT COALESCE(sp.is_suspended, false)
    AND (
      sp.role IN ('owner','admin')
      OR (v_order.assigned_to IS NOT NULL AND sp.id = v_order.assigned_to)
    );

  RETURN jsonb_build_object(
    'order', jsonb_build_object(
      'id', v_order.id,
      'order_code', v_order.order_code,
      'student_id', v_order.student_id,
      'student_code', COALESCE(v_order.student_code, v_order.prof_student_code),
      'student_full_name', COALESCE(v_order.student_full_name, v_order.prof_full_name),
      'student_email', COALESCE(v_order.student_email, v_order.prof_email),
      'student_whatsapp', COALESCE(v_order.student_whatsapp, v_order.prof_whatsapp),
      'student_country', COALESCE(v_order.student_country, v_order.prof_country),
      'student_city', COALESCE(v_order.student_city, v_order.prof_city),
      'student_institution_type', COALESCE(v_order.student_institution_type, v_order.prof_institution_type),
      'student_institution_name', COALESCE(v_order.student_institution_name, v_order.prof_institution_name),
      'service_title', COALESCE(v_svc_title, ''),
      'subject', v_order.subject,
      'academic_level', v_order.academic_level,
      'requested_support', v_order.requested_support,
      'deadline', v_order.deadline,
      'status', v_order.status::text,
      'assigned_to', v_order.assigned_to
    ),
    'settings', COALESCE(v_cfg_notif, '{}'::jsonb),
    'founders', COALESCE(v_cfg_founders, '{}'::jsonb),
    'business', COALESCE(v_cfg_business, '{}'::jsonb),
    'staff_users', v_staff_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_notification_dispatch_context(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_notification_dispatch_context(uuid, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.record_notification_results(
  p_order_id uuid,
  p_event_type text,
  p_in_app jsonb DEFAULT '[]'::jsonb,
  p_dispatches jsonb DEFAULT '[]'::jsonb
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_susp boolean;
  v_order record;
  v_item jsonb;
  v_count integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  SELECT role::text, COALESCE(is_suspended, false) INTO v_role, v_susp
  FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_susp THEN
    RAISE EXCEPTION 'Active profile required' USING ERRCODE = '42501';
  END IF;

  IF p_order_id IS NOT NULL THEN
    SELECT id, order_code, student_id, assigned_to INTO v_order
    FROM public.orders WHERE id = p_order_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Order not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_role NOT IN ('owner','admin','reviewer') THEN
      IF NOT (
        (v_order.student_id = v_uid AND p_event_type IN ('new_order','student_file_uploaded'))
        OR (v_role = 'tutor' AND v_order.assigned_to = v_uid)
      ) THEN
        RAISE EXCEPTION 'Not authorized to record notifications for this order' USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSIF v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Owner or admin permission required for direct notifications' USING ERRCODE = '42501';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_in_app, '[]'::jsonb)) LOOP
    INSERT INTO public.notifications (user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata)
    VALUES (
      (v_item->>'user_id')::uuid,
      p_event_type,
      left(coalesce(v_item->>'title', 'Notification'), 200),
      left(coalesce(v_item->>'body', ''), 2000),
      false,
      'in_app',
      'delivered',
      p_order_id,
      NULLIF(trim(coalesce(v_item->>'action_url', '')), ''),
      COALESCE(v_item->'metadata', '{}'::jsonb)
    );
    v_count := v_count + 1;
  END LOOP;

  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_dispatches, '[]'::jsonb)) LOOP
    INSERT INTO public.notification_dispatches (
      event_type, order_id, order_code, channel,
      recipient_label, recipient_target, subject, message,
      status, provider, provider_response, created_by
    )
    VALUES (
      p_event_type,
      p_order_id,
      COALESCE(v_order.order_code, NULLIF(trim(coalesce(v_item->>'order_code', '')), '')),
      v_item->>'channel',
      left(coalesce(v_item->>'recipient_label', ''), 160),
      left(coalesce(v_item->>'recipient_target', ''), 250),
      NULLIF(left(coalesce(v_item->>'subject', ''), 250), ''),
      left(coalesce(v_item->>'message', ''), 4000),
      COALESCE(NULLIF(trim(v_item->>'status'), ''), 'queued_manual'),
      NULLIF(left(coalesce(v_item->>'provider', ''), 80), ''),
      NULLIF(left(coalesce(v_item->>'provider_response', ''), 500), ''),
      v_uid
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.record_notification_results(uuid, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_notification_results(uuid, text, jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.mark_dispatch_sent_manual(p_dispatch_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid
      AND NOT COALESCE(p.is_suspended, false)
      AND p.role IN ('owner','admin','reviewer','tutor')
  ) THEN
    RAISE EXCEPTION 'Staff permission required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.notification_dispatches
  SET status = 'sent',
      provider = COALESCE(provider, 'manual_link'),
      provider_response = format('Opened & confirmed by user %s at %s', v_uid, to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS UTC'))
  WHERE id = p_dispatch_id;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_dispatch_sent_manual(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mark_dispatch_sent_manual(uuid) TO authenticated;
