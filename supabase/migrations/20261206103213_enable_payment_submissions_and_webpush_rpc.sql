-- ============================================================================
-- Migration: Student Payment Proof Submissions (ASP-PAY-YYYY-NNNN),
--            Payment Notifications (payment_submitted / payment_verified),
--            and Authenticated Server-Side Web Push RPCs
-- ============================================================================

-- 1. Sequential ASP Payment Submission ID sequence
CREATE SEQUENCE IF NOT EXISTS public.asp_payment_seq
  START WITH 1 INCREMENT BY 1 NO MINVALUE NO MAXVALUE CACHE 1;

-- 2. Student Payment Proof Submissions table
CREATE TABLE IF NOT EXISTS public.payment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submission_code text NOT NULL,
  student_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  student_code text,
  student_full_name text,
  student_email text,
  student_whatsapp text,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  order_code text,
  invoice_id uuid REFERENCES public.invoices(id) ON DELETE SET NULL,
  invoice_no text,
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency IN ('USD','ZWG','ZAR','GBP','EUR','BWP','AUD','CAD')),
  method text NOT NULL,
  transaction_reference text NOT NULL,
  payment_date date NOT NULL DEFAULT CURRENT_DATE,
  proof_file_name text,
  proof_file_path text,
  proof_file_size bigint CHECK (proof_file_size IS NULL OR (proof_file_size >= 0 AND proof_file_size <= 52428800)),
  proof_mime_type text,
  notes text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','under_review','verified','rejected')),
  review_note text,
  reviewed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT payment_submissions_safe_ext_check CHECK (
    proof_file_name IS NULL
    OR proof_file_name !~* '\.(exe|bat|cmd|msi|dll|scr|vbs|ps1|sh|com|pif|jar|php|jsp|asp|aspx|hta|cpl)$'
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS payment_submissions_code_uidx
  ON public.payment_submissions (submission_code);
CREATE INDEX IF NOT EXISTS payment_submissions_student_idx
  ON public.payment_submissions (student_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_submissions_status_idx
  ON public.payment_submissions (status, created_at DESC);

CREATE OR REPLACE FUNCTION public.payment_submissions_before_write()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_yr text;
  v_n bigint;
  v_prof record;
  v_ord record;
  v_inv record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_uid IS NULL THEN
      RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
    END IF;
    NEW.student_id := v_uid;
    NEW.status := 'submitted';
    NEW.reviewed_by := NULL;
    NEW.reviewed_at := NULL;
    NEW.review_note := NULL;

    v_yr := to_char(coalesce(NEW.created_at, now()) AT TIME ZONE 'UTC', 'YYYY');
    v_n := nextval('public.asp_payment_seq');
    NEW.submission_code := format('ASP-PAY-%s-%s', v_yr, lpad(v_n::text, 4, '0'));

    SELECT student_code, full_name, email,
           COALESCE(NULLIF(trim(whatsapp_number), ''), phone) AS wa
    INTO v_prof
    FROM public.profiles
    WHERE id = v_uid;

    IF FOUND THEN
      NEW.student_code := v_prof.student_code;
      NEW.student_full_name := COALESCE(NULLIF(trim(NEW.student_full_name), ''), v_prof.full_name);
      NEW.student_email := COALESCE(NULLIF(trim(NEW.student_email), ''), v_prof.email);
      NEW.student_whatsapp := COALESCE(NULLIF(trim(NEW.student_whatsapp), ''), v_prof.wa);
    END IF;

    IF NEW.order_id IS NOT NULL THEN
      SELECT id, order_code, student_id INTO v_ord
      FROM public.orders WHERE id = NEW.order_id;
      IF NOT FOUND OR v_ord.student_id <> v_uid THEN
        RAISE EXCEPTION 'Selected order does not belong to your account' USING ERRCODE = '42501';
      END IF;
      NEW.order_code := v_ord.order_code;
    END IF;

    IF NEW.invoice_id IS NOT NULL THEN
      SELECT id, invoice_no, student_id, order_id INTO v_inv
      FROM public.invoices WHERE id = NEW.invoice_id;
      IF NOT FOUND OR (v_inv.student_id IS NOT NULL AND v_inv.student_id <> v_uid) THEN
        RAISE EXCEPTION 'Selected invoice does not belong to your account' USING ERRCODE = '42501';
      END IF;
      NEW.invoice_no := v_inv.invoice_no;
      IF NEW.order_id IS NULL AND v_inv.order_id IS NOT NULL THEN
        SELECT order_code INTO NEW.order_code FROM public.orders WHERE id = v_inv.order_id;
        NEW.order_id := v_inv.order_id;
      END IF;
    END IF;

    NEW.method := left(trim(coalesce(NEW.method, '')), 100);
    NEW.transaction_reference := left(trim(coalesce(NEW.transaction_reference, '')), 160);
    IF length(NEW.method) < 2 OR length(NEW.transaction_reference) < 2 THEN
      RAISE EXCEPTION 'Payment method and transaction reference are required' USING ERRCODE = '22023';
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.submission_code := OLD.submission_code;
    NEW.student_id := OLD.student_id;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS payment_submissions_before_write_trg ON public.payment_submissions;
CREATE TRIGGER payment_submissions_before_write_trg
  BEFORE INSERT OR UPDATE ON public.payment_submissions
  FOR EACH ROW
  EXECUTE FUNCTION public.payment_submissions_before_write();

ALTER TABLE public.payment_submissions ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT ON public.payment_submissions TO authenticated;

DROP POLICY IF EXISTS "payment_submissions_select" ON public.payment_submissions;
CREATE POLICY "payment_submissions_select" ON public.payment_submissions
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (p.role IN ('owner','admin','finance') OR private.workspace_can('finance'))
    )
  );

DROP POLICY IF EXISTS "payment_submissions_insert" ON public.payment_submissions;
CREATE POLICY "payment_submissions_insert" ON public.payment_submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    student_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

-- Extend private-files storage helper to support payments/{student_uuid}/{filename}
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
  v_owner_id uuid;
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

  IF array_length(v_parts, 1) >= 3 AND v_parts[1] = 'payments' THEN
    BEGIN
      v_owner_id := v_parts[2]::uuid;
    EXCEPTION WHEN invalid_text_representation THEN
      RETURN false;
    END;
    IF v_owner_id = v_uid THEN
      RETURN true;
    END IF;
    IF NOT p_write AND (v_role = 'finance' OR private.workspace_can('finance')) THEN
      RETURN true;
    END IF;
    RETURN false;
  END IF;

  IF NOT p_write AND array_length(v_parts, 1) >= 2 AND v_parts[1] = v_uid::text THEN
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

-- Staff review RPC for payment proofs (owner, admin, finance)
CREATE OR REPLACE FUNCTION public.workspace_review_payment_submission(
  p_submission_id uuid,
  p_status text,
  p_review_note text DEFAULT NULL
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
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;
  SELECT role::text, COALESCE(is_suspended, false) INTO v_role, v_susp
  FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_susp OR NOT (v_role IN ('owner','admin','finance') OR private.workspace_can('finance')) THEN
    RAISE EXCEPTION 'Finance, admin, or owner permission required' USING ERRCODE = '42501';
  END IF;
  IF p_status NOT IN ('under_review','verified','rejected') THEN
    RAISE EXCEPTION 'Invalid payment submission status' USING ERRCODE = '22023';
  END IF;

  SELECT to_jsonb(ps.*) INTO v_before
  FROM public.payment_submissions ps WHERE ps.id = p_submission_id FOR UPDATE;
  IF v_before IS NULL THEN
    RAISE EXCEPTION 'Payment submission not found' USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.payment_submissions
  SET status = p_status,
      review_note = NULLIF(left(trim(coalesce(p_review_note, '')), 1000), ''),
      reviewed_by = v_uid,
      reviewed_at = now(),
      updated_at = now()
  WHERE id = p_submission_id
  RETURNING to_jsonb(payment_submissions.*) INTO v_after;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_uid, 'payment_submission_' || p_status, 'payment_submissions', p_submission_id::text, v_before, v_after);

  RETURN v_after;
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_review_payment_submission(uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_review_payment_submission(uuid, text, text) TO authenticated;

-- 3. Extend notification_dispatches event_type check constraint + RLS for finance
ALTER TABLE public.notification_dispatches
  DROP CONSTRAINT IF EXISTS notification_dispatches_event_type_check;
ALTER TABLE public.notification_dispatches
  ADD CONSTRAINT notification_dispatches_event_type_check
  CHECK (event_type IN (
    'new_order','deliverable_uploaded','student_file_uploaded',
    'order_status_changed','manual_message','payment_submitted','payment_verified'
  ));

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
          OR (p.role = 'finance' AND notification_dispatches.event_type IN ('payment_submitted','payment_verified'))
          OR (p.role = 'tutor' AND EXISTS (
            SELECT 1 FROM public.orders o WHERE o.id = notification_dispatches.order_id AND o.assigned_to = p.id
          ))
        )
    )
  );

-- Add notify_team_on_payment_submitted default key into notifications setting
UPDATE public.workspace_settings
SET value = value || jsonb_build_object('notify_team_on_payment_submitted', true)
WHERE key = 'notifications'
  AND NOT (value ? 'notify_team_on_payment_submitted');

-- Update workspace_save_setting allowlist for notifications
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
        'notify_team_on_payment_submitted',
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

-- 4. Payment Notification Context RPC (includes owner, admin, AND finance team)
CREATE OR REPLACE FUNCTION public.get_payment_notification_context(
  p_submission_id uuid,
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
  v_pay record;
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

  IF p_event_type NOT IN ('payment_submitted','payment_verified') THEN
    RAISE EXCEPTION 'Unsupported payment notification event' USING ERRCODE = '22023';
  END IF;

  SELECT ps.*,
         p.student_code AS prof_student_code,
         p.full_name AS prof_full_name,
         p.email AS prof_email,
         COALESCE(NULLIF(trim(p.whatsapp_number), ''), p.phone) AS prof_whatsapp
  INTO v_pay
  FROM public.payment_submissions ps
  LEFT JOIN public.profiles p ON p.id = ps.student_id
  WHERE ps.id = p_submission_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payment submission not found' USING ERRCODE = 'P0002';
  END IF;

  IF p_event_type = 'payment_submitted' THEN
    IF v_pay.student_id <> v_uid AND v_role NOT IN ('owner','admin','finance') THEN
      RAISE EXCEPTION 'Not authorized to dispatch this payment alert' USING ERRCODE = '42501';
    END IF;
  ELSIF p_event_type = 'payment_verified' THEN
    IF v_role NOT IN ('owner','admin','finance') AND NOT private.workspace_can('finance') THEN
      RAISE EXCEPTION 'Finance, admin, or owner permission required' USING ERRCODE = '42501';
    END IF;
  END IF;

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
    AND sp.role IN ('owner','admin','finance');

  RETURN jsonb_build_object(
    'payment', jsonb_build_object(
      'id', v_pay.id,
      'submission_code', v_pay.submission_code,
      'student_id', v_pay.student_id,
      'student_code', COALESCE(v_pay.student_code, v_pay.prof_student_code),
      'student_full_name', COALESCE(v_pay.student_full_name, v_pay.prof_full_name),
      'student_email', COALESCE(v_pay.student_email, v_pay.prof_email),
      'student_whatsapp', COALESCE(v_pay.student_whatsapp, v_pay.prof_whatsapp),
      'order_id', v_pay.order_id,
      'order_code', v_pay.order_code,
      'invoice_id', v_pay.invoice_id,
      'invoice_no', v_pay.invoice_no,
      'amount', v_pay.amount,
      'currency', v_pay.currency,
      'method', v_pay.method,
      'transaction_reference', v_pay.transaction_reference,
      'payment_date', v_pay.payment_date,
      'proof_file_name', v_pay.proof_file_name,
      'notes', v_pay.notes,
      'status', v_pay.status,
      'review_note', v_pay.review_note
    ),
    'settings', COALESCE(v_cfg_notif, '{}'::jsonb),
    'founders', COALESCE(v_cfg_founders, '{}'::jsonb),
    'business', COALESCE(v_cfg_business, '{}'::jsonb),
    'staff_users', v_staff_users
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_payment_notification_context(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_payment_notification_context(uuid, text) TO authenticated;

-- Update record_notification_results so students can record payment_submitted (even without order_id)
-- and finance can record payment_verified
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

  IF p_event_type = 'payment_submitted' THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.payment_submissions ps
      WHERE (ps.student_id = v_uid OR v_role IN ('owner','admin','finance'))
        AND ps.created_at >= now() - interval '15 minutes'
    ) AND v_role NOT IN ('owner','admin','finance') THEN
      RAISE EXCEPTION 'No recent payment submission found for this account' USING ERRCODE = '42501';
    END IF;
  ELSIF p_event_type = 'payment_verified' THEN
    IF v_role NOT IN ('owner','admin','finance') AND NOT private.workspace_can('finance') THEN
      RAISE EXCEPTION 'Finance, admin, or owner permission required' USING ERRCODE = '42501';
    END IF;
  ELSIF p_order_id IS NOT NULL THEN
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

  IF p_order_id IS NOT NULL AND v_order.id IS NULL THEN
    SELECT id, order_code, student_id, assigned_to INTO v_order
    FROM public.orders WHERE id = p_order_id;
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
      COALESCE(NULLIF(trim(coalesce(v_item->>'order_code', '')), ''), v_order.order_code),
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

-- Allow finance to mark manual payment dispatches sent too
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
      AND p.role IN ('owner','admin','reviewer','tutor','finance')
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

-- 5. Least-privilege Web Push subscription fetch & expired-endpoint cleanup RPCs
CREATE OR REPLACE FUNCTION public.get_push_subscriptions_for_users(p_user_ids uuid[])
RETURNS TABLE (user_id uuid, endpoint text, p256dh text, auth text, device_label text)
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
BEGIN
  IF v_uid IS NULL OR p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN;
  END IF;
  SELECT role::text, COALESCE(is_suspended, false) INTO v_role, v_susp
  FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_susp THEN
    RETURN;
  END IF;

  RETURN QUERY
  SELECT ps.user_id, ps.endpoint, ps.p256dh, ps.auth, ps.device_label
  FROM public.push_subscriptions ps
  JOIN public.profiles tp ON tp.id = ps.user_id AND NOT COALESCE(tp.is_suspended, false)
  WHERE ps.user_id = ANY(p_user_ids)
    AND (
      v_role IN ('owner','admin','finance','reviewer')
      OR ps.user_id = v_uid
      OR tp.role IN ('owner','admin','finance')
      OR (v_role = 'tutor' AND EXISTS (
        SELECT 1 FROM public.orders o WHERE o.assigned_to = v_uid AND o.student_id = ps.user_id
      ))
      OR (v_role = 'student' AND EXISTS (
        SELECT 1 FROM public.orders o WHERE o.student_id = v_uid AND o.assigned_to = ps.user_id
      ))
    )
  LIMIT 100;
END;
$$;

REVOKE ALL ON FUNCTION public.get_push_subscriptions_for_users(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_push_subscriptions_for_users(uuid[]) TO authenticated;

CREATE OR REPLACE FUNCTION public.prune_expired_push_subscription(p_endpoint text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
BEGIN
  IF v_uid IS NULL OR trim(coalesce(p_endpoint, '')) = '' THEN
    RETURN;
  END IF;
  SELECT role::text INTO v_role FROM public.profiles WHERE id = v_uid AND NOT COALESCE(is_suspended, false);
  IF v_role IS NULL THEN
    RETURN;
  END IF;

  DELETE FROM public.push_subscriptions ps
  WHERE ps.endpoint = p_endpoint
    AND (
      ps.user_id = v_uid
      OR v_role IN ('owner','admin','finance','reviewer','tutor')
      OR EXISTS (
        SELECT 1 FROM public.profiles tp WHERE tp.id = ps.user_id AND tp.role IN ('owner','admin','finance')
      )
    );
END;
$$;

REVOKE ALL ON FUNCTION public.prune_expired_push_subscription(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.prune_expired_push_subscription(text) TO authenticated;
