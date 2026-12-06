-- =============================================================================
-- Migration: Fix Live Command Center telemetry RLS/grants (42501 & 42P17),
-- harden stray default table privileges, and enable full Enquiries triage +
-- governed Appointments & Scheduling workflows.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Break mutual RLS recursion (42P17) between payroll_runs and payroll_items
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION private.user_has_payroll_run(p_run_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.payroll_items pi
    JOIN public.employees e ON e.id = pi.employee_id
    WHERE pi.payroll_run_id = p_run_id
      AND e.profile_id = (SELECT auth.uid())
  );
$$;

CREATE OR REPLACE FUNCTION private.payroll_run_is_published(p_run_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.payroll_runs r
    WHERE r.id = p_run_id
      AND r.status IN ('approved', 'posted', 'paid')
  );
$$;

REVOKE ALL ON FUNCTION private.user_has_payroll_run(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.user_has_payroll_run(uuid) TO authenticated;

REVOKE ALL ON FUNCTION private.payroll_run_is_published(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.payroll_run_is_published(uuid) TO authenticated;

DROP POLICY IF EXISTS payroll_runs_staff_read ON public.payroll_runs;
CREATE POLICY payroll_runs_staff_read ON public.payroll_runs
  FOR SELECT TO authenticated
  USING (
    public.payroll_active_staff()
    OR (
      status IN ('approved', 'posted', 'paid')
      AND private.user_has_payroll_run(id)
    )
  );

DROP POLICY IF EXISTS payroll_items_read ON public.payroll_items;
CREATE POLICY payroll_items_read ON public.payroll_items
  FOR SELECT TO authenticated
  USING (
    public.payroll_active_staff()
    OR (
      private.payroll_run_is_published(payroll_run_id)
      AND EXISTS (
        SELECT 1
        FROM public.employees e
        WHERE e.id = payroll_items.employee_id
          AND e.profile_id = (SELECT auth.uid())
      )
    )
  );

-- -----------------------------------------------------------------------------
-- 2. Revoke unintended default TRUNCATE / REFERENCES / TRIGGER grants
-- -----------------------------------------------------------------------------
REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE
  public.employees,
  public.payroll_runs,
  public.payroll_items,
  public.fixed_assets,
  public.fixed_asset_depreciation_logs,
  public.accounting_reconciliations,
  public.notification_dispatches,
  public.payment_submissions,
  public.push_subscriptions
FROM anon, authenticated;

-- -----------------------------------------------------------------------------
-- 3. Explicit least-privilege SELECT grants + RLS policies for telemetry tables
--    (all tables keep RLS ENABLED; writes stay strictly inside SECURITY DEFINER RPCs)
-- -----------------------------------------------------------------------------
GRANT SELECT ON TABLE
  public.service_pricing_rules,
  public.refunds,
  public.credit_notes,
  public.fixed_assets,
  public.fixed_asset_depreciation_logs,
  public.employees,
  public.payroll_runs,
  public.payroll_items,
  public.time_logs,
  public.messages,
  public.appointments,
  public.reviews,
  public.assignments,
  public.policy_acknowledgements,
  public.milestones,
  public.progress_notes
TO authenticated;

-- service_pricing_rules
DROP POLICY IF EXISTS pricing_rules_staff_read ON public.service_pricing_rules;
CREATE POLICY pricing_rules_staff_read ON public.service_pricing_rules
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('content')
    OR private.workspace_can('finance')
    OR private.workspace_can('operations')
  );

-- refunds
DROP POLICY IF EXISTS refunds_staff_or_own_read ON public.refunds;
CREATE POLICY refunds_staff_or_own_read ON public.refunds
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR public.accounting_active_staff()
    OR private.workspace_can('finance')
    OR requested_by = (SELECT auth.uid())
  );

-- credit_notes
DROP POLICY IF EXISTS credit_notes_staff_read ON public.credit_notes;
CREATE POLICY credit_notes_staff_read ON public.credit_notes
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR public.accounting_active_staff()
    OR private.workspace_can('finance')
  );

-- time_logs
DROP POLICY IF EXISTS time_logs_staff_or_tutor_read ON public.time_logs;
CREATE POLICY time_logs_staff_or_tutor_read ON public.time_logs
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR tutor_id = (SELECT auth.uid())
  );

-- messages (keeps existing participant SELECT/INSERT policies intact)
DROP POLICY IF EXISTS messages_staff_read ON public.messages;
CREATE POLICY messages_staff_read ON public.messages
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
  );

-- reviews
DROP POLICY IF EXISTS reviews_staff_or_participant_read ON public.reviews;
CREATE POLICY reviews_staff_or_participant_read ON public.reviews
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR reviewer_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = reviews.order_id
        AND o.assigned_to = (SELECT auth.uid())
    )
  );

-- assignments
DROP POLICY IF EXISTS assignments_staff_or_tutor_read ON public.assignments;
CREATE POLICY assignments_staff_or_tutor_read ON public.assignments
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR tutor_id = (SELECT auth.uid())
  );

-- policy_acknowledgements (keeps existing own acks policy intact)
DROP POLICY IF EXISTS policy_acks_staff_read ON public.policy_acknowledgements;
CREATE POLICY policy_acks_staff_read ON public.policy_acknowledgements
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('governance')
  );

-- milestones
DROP POLICY IF EXISTS milestones_staff_or_participant_read ON public.milestones;
CREATE POLICY milestones_staff_or_participant_read ON public.milestones
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = milestones.order_id
        AND (
          o.student_id = (SELECT auth.uid())
          OR o.assigned_to = (SELECT auth.uid())
        )
    )
  );

-- progress_notes
DROP POLICY IF EXISTS progress_notes_staff_or_tutor_read ON public.progress_notes;
CREATE POLICY progress_notes_staff_or_tutor_read ON public.progress_notes
  FOR SELECT TO authenticated
  USING (
    public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR tutor_id = (SELECT auth.uid())
  );

-- complaints fallback for owner/admin
DROP POLICY IF EXISTS complaints_founder_read ON public.complaints;
CREATE POLICY complaints_founder_read ON public.complaints
  FOR SELECT TO authenticated
  USING (public.founder_analytics_staff());

-- -----------------------------------------------------------------------------
-- 4. Enrich public.enquiries for full lead/enquiry triage & auditability
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.enquiry_code_seq START 1;

ALTER TABLE public.enquiries
  ADD COLUMN IF NOT EXISTS enquiry_code text,
  ADD COLUMN IF NOT EXISTS phone text,
  ADD COLUMN IF NOT EXISTS whatsapp_number text,
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS academic_level text,
  ADD COLUMN IF NOT EXISTS preferred_contact text NOT NULL DEFAULT 'email',
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'website_contact',
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS internal_notes text,
  ADD COLUMN IF NOT EXISTS response_summary text,
  ADD COLUMN IF NOT EXISTS responded_at timestamptz,
  ADD COLUMN IF NOT EXISTS responded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS follow_up_at timestamptz,
  ADD COLUMN IF NOT EXISTS converted_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS converted_appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS submitted_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS privacy_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS privacy_policy_id uuid REFERENCES public.policies(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION private.assign_enquiry_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NEW.enquiry_code IS NULL OR btrim(NEW.enquiry_code) = '' THEN
    NEW.enquiry_code := 'ENQ-' || to_char(COALESCE(NEW.created_at, now()), 'YYYY') || '-' ||
      lpad(nextval('public.enquiry_code_seq')::text, 4, '0');
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enquiries_assign_code ON public.enquiries;
CREATE TRIGGER trg_enquiries_assign_code
  BEFORE INSERT ON public.enquiries
  FOR EACH ROW
  EXECUTE FUNCTION private.assign_enquiry_code();

-- Backfill any existing rows missing enquiry_code
UPDATE public.enquiries
SET enquiry_code = 'ENQ-' || to_char(COALESCE(created_at, now()), 'YYYY') || '-' ||
  lpad(nextval('public.enquiry_code_seq')::text, 4, '0')
WHERE enquiry_code IS NULL OR btrim(enquiry_code) = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_enquiries_enquiry_code ON public.enquiries (enquiry_code);
CREATE INDEX IF NOT EXISTS idx_enquiries_status_created ON public.enquiries (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_enquiries_assigned_to ON public.enquiries (assigned_to) WHERE assigned_to IS NOT NULL;

ALTER TABLE public.enquiries DROP CONSTRAINT IF EXISTS enquiries_status_check;
ALTER TABLE public.enquiries ADD CONSTRAINT enquiries_status_check
  CHECK (status IN (
    'new', 'in_review', 'awaiting_client', 'responded', 'quoted',
    'converted', 'resolved', 'closed', 'spam', 'archived'
  ));

ALTER TABLE public.enquiries DROP CONSTRAINT IF EXISTS enquiries_priority_check;
ALTER TABLE public.enquiries ADD CONSTRAINT enquiries_priority_check
  CHECK (priority IN ('low', 'normal', 'high', 'urgent'));

ALTER TABLE public.enquiries DROP CONSTRAINT IF EXISTS enquiries_preferred_contact_check;
ALTER TABLE public.enquiries ADD CONSTRAINT enquiries_preferred_contact_check
  CHECK (preferred_contact IN ('email', 'whatsapp', 'phone', 'either'));

DROP POLICY IF EXISTS enquiries_assigned_read ON public.enquiries;
CREATE POLICY enquiries_assigned_read ON public.enquiries
  FOR SELECT TO authenticated
  USING (assigned_to = (SELECT auth.uid()));

-- Public enquiry submission RPC (returns reference code, notifies staff, writes audit log)
CREATE OR REPLACE FUNCTION public.submit_public_enquiry(p_input jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_name text := btrim(COALESCE(p_input->>'name', ''));
  v_email text := lower(btrim(COALESCE(p_input->>'email', '')));
  v_phone text := NULLIF(btrim(COALESCE(p_input->>'phone', '')), '');
  v_whatsapp text := NULLIF(btrim(COALESCE(p_input->>'whatsapp_number', v_phone, '')), '');
  v_subject text := btrim(COALESCE(p_input->>'subject', ''));
  v_message text := btrim(COALESCE(p_input->>'message', ''));
  v_category text := lower(btrim(COALESCE(NULLIF(p_input->>'category', ''), 'general')));
  v_level text := NULLIF(btrim(COALESCE(p_input->>'academic_level', '')), '');
  v_pref text := lower(btrim(COALESCE(NULLIF(p_input->>'preferred_contact', ''), 'email')));
  v_consent boolean := COALESCE((p_input->>'consent')::boolean, false);
  v_honeypot text := btrim(COALESCE(p_input->>'website', ''));
  v_policy_raw text := NULLIF(btrim(COALESCE(p_input->>'policy_id', '')), '');
  v_policy_id uuid := NULL;
  v_uid uuid := (SELECT auth.uid());
  v_row public.enquiries;
  v_staff record;
BEGIN
  -- Silent honeypot trap for spam bots
  IF v_honeypot <> '' THEN
    RETURN jsonb_build_object('ok', true, 'enquiry_code', 'ENQ-RECEIVED');
  END IF;

  IF NOT v_consent THEN
    RAISE EXCEPTION 'Privacy consent is required before sending an enquiry.';
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_name) > 160 THEN
    RAISE EXCEPTION 'Please enter your name (2 to 160 characters).';
  END IF;

  IF char_length(v_email) < 5 OR char_length(v_email) > 254 OR v_email !~ '^\S+@\S+\.\S+$' THEN
    RAISE EXCEPTION 'Please enter a valid email address.';
  END IF;

  IF char_length(v_subject) < 2 OR char_length(v_subject) > 200 THEN
    RAISE EXCEPTION 'Please enter a subject (2 to 200 characters).';
  END IF;

  IF char_length(v_message) < 10 OR char_length(v_message) > 5000 THEN
    RAISE EXCEPTION 'Please describe your enquiry in 10 to 5,000 characters.';
  END IF;

  IF v_phone IS NOT NULL AND char_length(v_phone) > 40 THEN
    RAISE EXCEPTION 'Phone number is too long.';
  END IF;

  IF v_category NOT IN (
    'general', 'tutoring', 'research_coaching', 'editing_proofreading',
    'data_analysis', 'quotation', 'payment_help', 'partnership', 'other'
  ) THEN
    v_category := 'general';
  END IF;

  IF v_pref NOT IN ('email', 'whatsapp', 'phone', 'either') THEN
    v_pref := 'email';
  END IF;

  IF v_policy_raw IS NOT NULL AND v_policy_raw ~* '^[0-9a-f-]{36}$' THEN
    SELECT id INTO v_policy_id FROM public.policies WHERE id = v_policy_raw::uuid LIMIT 1;
  END IF;

  -- Verify auth uid exists in profiles before storing FK
  IF v_uid IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    v_uid := NULL;
  END IF;

  INSERT INTO public.enquiries (
    name, email, phone, whatsapp_number, subject, message,
    category, academic_level, preferred_contact, source, priority, status,
    submitted_by, privacy_consent_at, privacy_policy_id
  )
  VALUES (
    v_name, v_email, v_phone, v_whatsapp, v_subject, v_message,
    v_category, left(v_level, 80), v_pref, 'website_contact', 'normal', 'new',
    v_uid, now(), v_policy_id
  )
  RETURNING * INTO v_row;

  -- Notify active founders, admins, managers, operations & support staff
  FOR v_staff IN
    SELECT p.id, p.role::text AS role
    FROM public.profiles p
    WHERE NOT COALESCE(p.is_suspended, false)
      AND (
        p.role IN ('owner', 'admin', 'manager', 'operations', 'support')
        OR EXISTS (
          SELECT 1 FROM public.workspace_role_permissions rp
          WHERE rp.role = p.role AND rp.permission = 'operations' AND rp.enabled
        )
      )
  LOOP
    INSERT INTO public.notifications (
      user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata
    ) VALUES (
      v_staff.id,
      'enquiry_received',
      'New enquiry ' || v_row.enquiry_code || ' from ' || left(v_row.name, 60),
      left(v_row.subject, 120) || ' — ' || left(v_row.message, 140),
      false,
      'in_app',
      'sent',
      CASE WHEN v_staff.role IN ('owner', 'admin') THEN '/admin/enquiries' ELSE '/manage/enquiries' END,
      jsonb_build_object(
        'enquiry_id', v_row.id,
        'enquiry_code', v_row.enquiry_code,
        'category', v_row.category,
        'preferred_contact', v_row.preferred_contact
      )
    );
  END LOOP;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    'enquiry_submitted',
    'enquiries',
    v_row.id::text,
    jsonb_build_object(
      'enquiry_code', v_row.enquiry_code,
      'category', v_row.category,
      'source', 'website_contact'
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'id', v_row.id,
    'enquiry_code', v_row.enquiry_code,
    'created_at', v_row.created_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_enquiry(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_public_enquiry(jsonb) TO anon, authenticated;

-- Staff manual enquiry logging RPC (WhatsApp, phone, email, walk-in, referral)
CREATE OR REPLACE FUNCTION public.workspace_create_enquiry(p_input jsonb)
RETURNS public.enquiries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_name text := btrim(COALESCE(p_input->>'name', ''));
  v_email text := lower(btrim(COALESCE(p_input->>'email', '')));
  v_phone text := NULLIF(btrim(COALESCE(p_input->>'phone', '')), '');
  v_whatsapp text := NULLIF(btrim(COALESCE(p_input->>'whatsapp_number', v_phone, '')), '');
  v_subject text := btrim(COALESCE(p_input->>'subject', ''));
  v_message text := btrim(COALESCE(p_input->>'message', ''));
  v_category text := lower(btrim(COALESCE(NULLIF(p_input->>'category', ''), 'general')));
  v_level text := NULLIF(btrim(COALESCE(p_input->>'academic_level', '')), '');
  v_pref text := lower(btrim(COALESCE(NULLIF(p_input->>'preferred_contact', ''), 'whatsapp')));
  v_source text := lower(btrim(COALESCE(NULLIF(p_input->>'source', ''), 'whatsapp_manual')));
  v_priority text := lower(btrim(COALESCE(NULLIF(p_input->>'priority', ''), 'normal')));
  v_status text := lower(btrim(COALESCE(NULLIF(p_input->>'status', ''), 'new')));
  v_notes text := NULLIF(btrim(COALESCE(p_input->>'internal_notes', '')), '');
  v_assigned_raw text := NULLIF(btrim(COALESCE(p_input->>'assigned_to', '')), '');
  v_assigned uuid := NULL;
  v_follow_raw text := NULLIF(btrim(COALESCE(p_input->>'follow_up_at', '')), '');
  v_follow timestamptz := NULL;
  v_row public.enquiries;
BEGIN
  IF v_actor IS NULL OR NOT (public.founder_analytics_staff() OR private.workspace_can('operations')) THEN
    RAISE EXCEPTION 'Operations permission is required to log enquiries.';
  END IF;

  IF char_length(v_name) < 2 OR char_length(v_name) > 160 THEN
    RAISE EXCEPTION 'Enter the contact name (2 to 160 characters).';
  END IF;

  IF v_email = '' AND v_phone IS NULL AND v_whatsapp IS NULL THEN
    RAISE EXCEPTION 'Provide at least an email address or phone/WhatsApp number.';
  END IF;

  IF v_email <> '' AND v_email !~ '^\S+@\S+\.\S+$' THEN
    RAISE EXCEPTION 'Enter a valid email address or leave it blank when logging a phone/WhatsApp lead.';
  END IF;

  IF char_length(v_subject) < 2 OR char_length(v_subject) > 200 THEN
    RAISE EXCEPTION 'Enter a subject (2 to 200 characters).';
  END IF;

  IF char_length(v_message) < 5 OR char_length(v_message) > 5000 THEN
    RAISE EXCEPTION 'Enter enquiry details (5 to 5,000 characters).';
  END IF;

  IF v_category NOT IN (
    'general', 'tutoring', 'research_coaching', 'editing_proofreading',
    'data_analysis', 'quotation', 'payment_help', 'partnership', 'other'
  ) THEN
    v_category := 'general';
  END IF;

  IF v_pref NOT IN ('email', 'whatsapp', 'phone', 'either') THEN
    v_pref := 'either';
  END IF;

  IF v_source NOT IN (
    'website_contact', 'whatsapp_manual', 'phone_manual', 'email_manual',
    'referral', 'student_portal', 'walk_in'
  ) THEN
    v_source := 'whatsapp_manual';
  END IF;

  IF v_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    v_priority := 'normal';
  END IF;

  IF v_status NOT IN (
    'new', 'in_review', 'awaiting_client', 'responded', 'quoted',
    'converted', 'resolved', 'closed', 'spam', 'archived'
  ) THEN
    v_status := 'new';
  END IF;

  IF v_assigned_raw IS NOT NULL AND v_assigned_raw ~* '^[0-9a-f-]{36}$' THEN
    SELECT id INTO v_assigned FROM public.profiles
    WHERE id = v_assigned_raw::uuid AND NOT COALESCE(is_suspended, false) LIMIT 1;
  END IF;

  IF v_follow_raw IS NOT NULL THEN
    v_follow := v_follow_raw::timestamptz;
  END IF;

  INSERT INTO public.enquiries (
    name, email, phone, whatsapp_number, subject, message,
    category, academic_level, preferred_contact, source, priority, status,
    assigned_to, internal_notes, follow_up_at,
    responded_at, responded_by, resolved_at
  ) VALUES (
    v_name, NULLIF(v_email, ''), v_phone, v_whatsapp, v_subject, v_message,
    v_category, left(v_level, 80), v_pref, v_source, v_priority, v_status,
    v_assigned, v_notes, v_follow,
    CASE WHEN v_status IN ('responded', 'quoted') THEN now() ELSE NULL END,
    CASE WHEN v_status IN ('responded', 'quoted') THEN v_actor ELSE NULL END,
    CASE WHEN v_status IN ('converted', 'resolved', 'closed', 'archived') THEN now() ELSE NULL END
  )
  RETURNING * INTO v_row;

  IF v_assigned IS NOT NULL AND v_assigned <> v_actor THEN
    INSERT INTO public.notifications (
      user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata
    )
    SELECT
      p.id,
      'enquiry_assigned',
      'Enquiry ' || v_row.enquiry_code || ' assigned to you',
      left(v_row.name || ' — ' || v_row.subject, 180),
      false, 'in_app', 'sent',
      CASE WHEN p.role IN ('owner', 'admin') THEN '/admin/enquiries' ELSE '/manage/enquiries' END,
      jsonb_build_object('enquiry_id', v_row.id, 'enquiry_code', v_row.enquiry_code)
    FROM public.profiles p WHERE p.id = v_assigned;
  END IF;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'create', 'enquiries', v_row.id::text, NULL, to_jsonb(v_row));

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, 'enquiry_created_manual', 'enquiries', v_row.id::text,
    jsonb_build_object('enquiry_code', v_row.enquiry_code, 'source', v_row.source, 'status', v_row.status)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_create_enquiry(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_create_enquiry(jsonb) TO authenticated;

-- Staff enquiry update/triage RPC (with revision check, notifications & history)
CREATE OR REPLACE FUNCTION public.workspace_update_enquiry(
  p_id uuid,
  p_values jsonb,
  p_expected_revision integer DEFAULT NULL
)
RETURNS public.enquiries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_before public.enquiries;
  v_after public.enquiries;
  v_status text;
  v_priority text;
  v_category text;
  v_pref text;
  v_assigned uuid;
  v_order_id uuid;
  v_follow timestamptz;
BEGIN
  IF v_actor IS NULL OR NOT (public.founder_analytics_staff() OR private.workspace_can('operations')) THEN
    RAISE EXCEPTION 'Operations permission is required to update enquiries.';
  END IF;

  SELECT * INTO v_before FROM public.enquiries WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enquiry record not found.';
  END IF;

  IF p_expected_revision IS NOT NULL AND v_before.workspace_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'This enquiry was updated by another teammate (expected rev %, current rev %). Refresh and try again.',
      p_expected_revision, v_before.workspace_revision;
  END IF;

  v_status := COALESCE(NULLIF(lower(btrim(p_values->>'status')), ''), v_before.status);
  IF v_status NOT IN (
    'new', 'in_review', 'awaiting_client', 'responded', 'quoted',
    'converted', 'resolved', 'closed', 'spam', 'archived'
  ) THEN
    RAISE EXCEPTION 'Invalid enquiry status: %', v_status;
  END IF;

  v_priority := COALESCE(NULLIF(lower(btrim(p_values->>'priority')), ''), v_before.priority);
  IF v_priority NOT IN ('low', 'normal', 'high', 'urgent') THEN
    RAISE EXCEPTION 'Invalid priority level.';
  END IF;

  v_category := COALESCE(NULLIF(lower(btrim(p_values->>'category')), ''), v_before.category);
  IF v_category NOT IN (
    'general', 'tutoring', 'research_coaching', 'editing_proofreading',
    'data_analysis', 'quotation', 'payment_help', 'partnership', 'other'
  ) THEN
    v_category := v_before.category;
  END IF;

  v_pref := COALESCE(NULLIF(lower(btrim(p_values->>'preferred_contact')), ''), v_before.preferred_contact);
  IF v_pref NOT IN ('email', 'whatsapp', 'phone', 'either') THEN
    v_pref := v_before.preferred_contact;
  END IF;

  IF p_values ? 'assigned_to' THEN
    IF NULLIF(btrim(COALESCE(p_values->>'assigned_to', '')), '') IS NULL THEN
      v_assigned := NULL;
    ELSE
      v_assigned := (p_values->>'assigned_to')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_assigned AND NOT COALESCE(is_suspended, false)) THEN
        RAISE EXCEPTION 'Assigned staff member not found or suspended.';
      END IF;
    END IF;
  ELSE
    v_assigned := v_before.assigned_to;
  END IF;

  IF p_values ? 'converted_order_id' THEN
    IF NULLIF(btrim(COALESCE(p_values->>'converted_order_id', '')), '') IS NULL THEN
      v_order_id := NULL;
    ELSE
      v_order_id := (p_values->>'converted_order_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.orders WHERE id = v_order_id) THEN
        RAISE EXCEPTION 'Linked order not found.';
      END IF;
    END IF;
  ELSE
    v_order_id := v_before.converted_order_id;
  END IF;

  IF p_values ? 'follow_up_at' THEN
    IF NULLIF(btrim(COALESCE(p_values->>'follow_up_at', '')), '') IS NULL THEN
      v_follow := NULL;
    ELSE
      v_follow := (p_values->>'follow_up_at')::timestamptz;
    END IF;
  ELSE
    v_follow := v_before.follow_up_at;
  END IF;

  UPDATE public.enquiries
  SET
    status = v_status,
    priority = v_priority,
    category = v_category,
    preferred_contact = v_pref,
    assigned_to = v_assigned,
    converted_order_id = v_order_id,
    follow_up_at = v_follow,
    phone = CASE WHEN p_values ? 'phone' THEN NULLIF(btrim(COALESCE(p_values->>'phone', '')), '') ELSE phone END,
    whatsapp_number = CASE WHEN p_values ? 'whatsapp_number' THEN NULLIF(btrim(COALESCE(p_values->>'whatsapp_number', '')), '') ELSE whatsapp_number END,
    academic_level = CASE WHEN p_values ? 'academic_level' THEN NULLIF(left(btrim(COALESCE(p_values->>'academic_level', '')), 80), '') ELSE academic_level END,
    internal_notes = CASE WHEN p_values ? 'internal_notes' THEN NULLIF(left(btrim(COALESCE(p_values->>'internal_notes', '')), 5000), '') ELSE internal_notes END,
    response_summary = CASE WHEN p_values ? 'response_summary' THEN NULLIF(left(btrim(COALESCE(p_values->>'response_summary', '')), 5000), '') ELSE response_summary END,
    responded_at = CASE
      WHEN v_before.responded_at IS NULL AND v_status IN ('responded', 'quoted', 'awaiting_client', 'converted', 'resolved') THEN now()
      ELSE v_before.responded_at
    END,
    responded_by = CASE
      WHEN v_before.responded_by IS NULL AND v_status IN ('responded', 'quoted', 'awaiting_client', 'converted', 'resolved') THEN v_actor
      ELSE v_before.responded_by
    END,
    resolved_at = CASE
      WHEN v_status IN ('converted', 'resolved', 'closed', 'archived', 'spam') THEN COALESCE(v_before.resolved_at, now())
      ELSE NULL
    END,
    updated_at = now(),
    workspace_revision = v_before.workspace_revision + 1
  WHERE id = p_id
  RETURNING * INTO v_after;

  IF v_assigned IS NOT NULL AND v_assigned IS DISTINCT FROM v_before.assigned_to AND v_assigned <> v_actor THEN
    INSERT INTO public.notifications (
      user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata
    )
    SELECT
      p.id,
      'enquiry_assigned',
      'Enquiry ' || v_after.enquiry_code || ' assigned to you',
      left(COALESCE(v_after.name, 'Prospect') || ' — ' || COALESCE(v_after.subject, ''), 180),
      false, 'in_app', 'sent',
      CASE WHEN p.role IN ('owner', 'admin') THEN '/admin/enquiries' ELSE '/manage/enquiries' END,
      jsonb_build_object('enquiry_id', v_after.id, 'enquiry_code', v_after.enquiry_code, 'priority', v_after.priority)
    FROM public.profiles p WHERE p.id = v_assigned;
  END IF;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'update', 'enquiries', p_id::text, to_jsonb(v_before), to_jsonb(v_after));

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, 'enquiry_updated', 'enquiries', p_id::text,
    jsonb_build_object(
      'enquiry_code', v_after.enquiry_code,
      'from_status', v_before.status,
      'to_status', v_after.status,
      'assigned_to', v_after.assigned_to
    )
  );

  RETURN v_after;
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_update_enquiry(uuid, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_update_enquiry(uuid, jsonb, integer) TO authenticated;

-- Owner/Admin delete enquiry RPC (for spam/test cleanup with full audit snapshot)
CREATE OR REPLACE FUNCTION public.workspace_delete_enquiry(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_before public.enquiries;
BEGIN
  IF v_actor IS NULL OR NOT public.founder_analytics_staff() THEN
    RAISE EXCEPTION 'Only an active owner or admin may delete an enquiry record.';
  END IF;

  SELECT * INTO v_before FROM public.enquiries WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enquiry record not found.';
  END IF;

  DELETE FROM public.enquiries WHERE id = p_id;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'delete', 'enquiries', p_id::text, to_jsonb(v_before), NULL);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, 'enquiry_deleted', 'enquiries', p_id::text,
    jsonb_build_object('enquiry_code', v_before.enquiry_code, 'status', v_before.status)
  );

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.workspace_delete_enquiry(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.workspace_delete_enquiry(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- 5. Enrich public.appointments + governed appointment_notes & RPCs
--    Blueprint rule: NO appointment time is ever confirmed before staff accepts.
-- -----------------------------------------------------------------------------
CREATE SEQUENCE IF NOT EXISTS public.appointment_code_seq START 1;

ALTER TABLE public.appointments
  ALTER COLUMN status SET DEFAULT 'requested';

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS appointment_code text,
  ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT 'Academic Coaching Session',
  ADD COLUMN IF NOT EXISTS session_type text NOT NULL DEFAULT 'tutoring',
  ADD COLUMN IF NOT EXISTS agenda text,
  ADD COLUMN IF NOT EXISTS timezone text NOT NULL DEFAULT 'Africa/Harare',
  ADD COLUMN IF NOT EXISTS meeting_mode text NOT NULL DEFAULT 'video',
  ADD COLUMN IF NOT EXISTS meeting_provider text,
  ADD COLUMN IF NOT EXISTS meeting_location text,
  ADD COLUMN IF NOT EXISTS proposed_scheduled_at timestamptz,
  ADD COLUMN IF NOT EXISTS proposed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS proposed_note text,
  ADD COLUMN IF NOT EXISTS reschedule_policy text NOT NULL DEFAULT 'Reschedule or cancel at least 12 hours before a confirmed session. Times remain tentative until accepted by assigned staff.',
  ADD COLUMN IF NOT EXISTS reschedule_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS session_summary text,
  ADD COLUMN IF NOT EXISTS enquiry_id uuid REFERENCES public.enquiries(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS requested_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS confirmed_at timestamptz,
  ADD COLUMN IF NOT EXISTS confirmed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_at timestamptz,
  ADD COLUMN IF NOT EXISTS cancelled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cancellation_reason text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS workspace_revision integer NOT NULL DEFAULT 1;

CREATE OR REPLACE FUNCTION private.assign_appointment_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NEW.appointment_code IS NULL OR btrim(NEW.appointment_code) = '' THEN
    NEW.appointment_code := 'APT-' || to_char(COALESCE(NEW.created_at, now()), 'YYYY') || '-' ||
      lpad(nextval('public.appointment_code_seq')::text, 4, '0');
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_appointments_assign_code ON public.appointments;
CREATE TRIGGER trg_appointments_assign_code
  BEFORE INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION private.assign_appointment_code();

UPDATE public.appointments
SET appointment_code = 'APT-' || to_char(COALESCE(created_at, now()), 'YYYY') || '-' ||
  lpad(nextval('public.appointment_code_seq')::text, 4, '0')
WHERE appointment_code IS NULL OR btrim(appointment_code) = '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_appointments_code ON public.appointments (appointment_code);
CREATE INDEX IF NOT EXISTS idx_appointments_student_time ON public.appointments (student_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_tutor_time ON public.appointments (tutor_id, scheduled_at DESC);
CREATE INDEX IF NOT EXISTS idx_appointments_status_time ON public.appointments (status, scheduled_at ASC);

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_status_check
  CHECK (status IN (
    'requested', 'proposed', 'reschedule_requested',
    'confirmed', 'scheduled', 'completed',
    'cancelled', 'declined', 'no_show'
  ));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_session_type_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_session_type_check
  CHECK (session_type IN (
    'tutoring', 'research_coaching', 'dissertation_supervision',
    'editing_walkthrough', 'data_analysis', 'consultation', 'onboarding', 'follow_up'
  ));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_meeting_mode_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_meeting_mode_check
  CHECK (meeting_mode IN ('video', 'whatsapp_call', 'phone_call', 'in_person', 'in_app_message'));

ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_duration_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_duration_check
  CHECK (duration_minutes >= 15 AND duration_minutes <= 240);

DROP POLICY IF EXISTS appointments_participant_or_staff_read ON public.appointments;
CREATE POLICY appointments_participant_or_staff_read ON public.appointments
  FOR SELECT TO authenticated
  USING (
    student_id = (SELECT auth.uid())
    OR tutor_id = (SELECT auth.uid())
    OR public.founder_analytics_staff()
    OR private.workspace_can('operations')
  );

-- Appointment notes table (keeps internal staff notes strictly invisible to students)
CREATE TABLE IF NOT EXISTS public.appointment_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(btrim(body)) >= 1 AND char_length(body) <= 3000),
  is_internal boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_appointment_notes_appt ON public.appointment_notes (appointment_id, created_at ASC);

ALTER TABLE public.appointment_notes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.appointment_notes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.appointment_notes TO authenticated;

DROP POLICY IF EXISTS appointment_notes_read ON public.appointment_notes;
CREATE POLICY appointment_notes_read ON public.appointment_notes
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.id = appointment_notes.appointment_id
        AND (
          public.founder_analytics_staff()
          OR private.workspace_can('operations')
          OR a.tutor_id = (SELECT auth.uid())
          OR (a.student_id = (SELECT auth.uid()) AND NOT appointment_notes.is_internal)
        )
    )
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'appointment_notes'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.appointment_notes;
  END IF;
END $$;

-- URL sanitizer helper for manual meeting links
CREATE OR REPLACE FUNCTION private.clean_meeting_link(p_url text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO ''
AS $$
DECLARE
  v_clean text := NULLIF(btrim(COALESCE(p_url, '')), '');
BEGIN
  IF v_clean IS NULL THEN
    RETURN NULL;
  END IF;
  IF char_length(v_clean) > 500 THEN
    RAISE EXCEPTION 'Meeting link must be 500 characters or fewer.';
  END IF;
  IF v_clean !~* '^https?://[^\s<>"]+$' THEN
    RAISE EXCEPTION 'Meeting link must start with https:// or http:// (no spaces or scripts).';
  END IF;
  RETURN v_clean;
END;
$$;

-- Request / create appointment RPC
CREATE OR REPLACE FUNCTION public.request_appointment(p_input jsonb)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_actor_role text;
  v_is_ops boolean := false;
  v_is_delivery boolean := false;
  v_student_id uuid := NULL;
  v_tutor_id uuid := NULL;
  v_order_id uuid := NULL;
  v_enquiry_id uuid := NULL;
  v_order record;
  v_title text := btrim(COALESCE(NULLIF(p_input->>'title', ''), 'Academic Coaching Session'));
  v_type text := lower(btrim(COALESCE(NULLIF(p_input->>'session_type', ''), 'tutoring')));
  v_mode text := lower(btrim(COALESCE(NULLIF(p_input->>'meeting_mode', ''), 'video')));
  v_tz text := btrim(COALESCE(NULLIF(p_input->>'timezone', ''), 'Africa/Harare'));
  v_duration int := COALESCE(NULLIF(p_input->>'duration_minutes', '')::int, 60);
  v_scheduled_at timestamptz;
  v_agenda text := NULLIF(left(btrim(COALESCE(p_input->>'agenda', '')), 3000), '');
  v_provider text := NULLIF(left(btrim(COALESCE(p_input->>'meeting_provider', '')), 80), '');
  v_location text := NULLIF(left(btrim(COALESCE(p_input->>'meeting_location', '')), 250), '');
  v_link text := NULL;
  v_policy text := btrim(COALESCE(
    NULLIF(p_input->>'reschedule_policy', ''),
    'Reschedule or cancel at least 12 hours before a confirmed session. Times remain tentative until accepted by assigned staff.'
  ));
  v_confirm_now boolean := COALESCE((p_input->>'already_agreed')::boolean, false);
  v_status text := 'requested';
  v_row public.appointments;
  v_staff record;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Please sign in to request or schedule an appointment.';
  END IF;

  SELECT role::text INTO v_actor_role
  FROM public.profiles
  WHERE id = v_actor AND NOT COALESCE(is_suspended, false);

  IF v_actor_role IS NULL THEN
    RAISE EXCEPTION 'Active user profile required.';
  END IF;

  v_is_ops := public.founder_analytics_staff() OR private.workspace_can('operations');
  v_is_delivery := v_actor_role IN ('tutor', 'editor', 'researcher');

  IF NULLIF(btrim(COALESCE(p_input->>'scheduled_at', '')), '') IS NULL THEN
    RAISE EXCEPTION 'Please choose a preferred date and time.';
  END IF;
  v_scheduled_at := (p_input->>'scheduled_at')::timestamptz;

  IF v_scheduled_at < (now() - interval '5 minutes') THEN
    RAISE EXCEPTION 'Please choose a future date and time.';
  END IF;

  IF v_duration < 15 OR v_duration > 240 THEN
    RAISE EXCEPTION 'Session duration must be between 15 and 240 minutes.';
  END IF;

  IF char_length(v_title) < 3 OR char_length(v_title) > 160 THEN
    RAISE EXCEPTION 'Session title must be between 3 and 160 characters.';
  END IF;

  IF char_length(v_tz) < 2 OR char_length(v_tz) > 64 THEN
    v_tz := 'Africa/Harare';
  END IF;

  IF v_type NOT IN (
    'tutoring', 'research_coaching', 'dissertation_supervision',
    'editing_walkthrough', 'data_analysis', 'consultation', 'onboarding', 'follow_up'
  ) THEN
    v_type := 'tutoring';
  END IF;

  IF v_mode NOT IN ('video', 'whatsapp_call', 'phone_call', 'in_person', 'in_app_message') THEN
    v_mode := 'video';
  END IF;

  -- Optional linked order validation
  IF NULLIF(btrim(COALESCE(p_input->>'order_id', '')), '') IS NOT NULL THEN
    v_order_id := (p_input->>'order_id')::uuid;
    SELECT id, student_id, assigned_to, order_code INTO v_order
    FROM public.orders WHERE id = v_order_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Linked order not found.';
    END IF;
  END IF;

  -- Determine mode: student request vs staff/tutor scheduling
  IF (v_is_ops OR v_is_delivery) AND COALESCE((p_input->>'as_student')::boolean, false) = false THEN
    -- Staff-initiated appointment
    IF v_order_id IS NOT NULL THEN
      IF NOT v_is_ops AND v_order.assigned_to IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'Tutors can only schedule sessions on orders assigned to them.';
      END IF;
      v_student_id := v_order.student_id;
      v_tutor_id := COALESCE(v_order.assigned_to, CASE WHEN v_is_delivery THEN v_actor ELSE NULL END);
    END IF;

    IF NULLIF(btrim(COALESCE(p_input->>'student_id', '')), '') IS NOT NULL THEN
      v_student_id := (p_input->>'student_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_student_id) THEN
        RAISE EXCEPTION 'Selected learner account was not found.';
      END IF;
    END IF;

    IF v_is_ops AND NULLIF(btrim(COALESCE(p_input->>'tutor_id', '')), '') IS NOT NULL THEN
      v_tutor_id := (p_input->>'tutor_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_tutor_id AND NOT COALESCE(is_suspended, false)) THEN
        RAISE EXCEPTION 'Selected advisor/tutor was not found or is suspended.';
      END IF;
    ELSIF v_is_delivery AND v_tutor_id IS NULL THEN
      v_tutor_id := v_actor;
    END IF;

    IF v_is_ops AND NULLIF(btrim(COALESCE(p_input->>'enquiry_id', '')), '') IS NOT NULL THEN
      v_enquiry_id := (p_input->>'enquiry_id')::uuid;
      IF NOT EXISTS (SELECT 1 FROM public.enquiries WHERE id = v_enquiry_id) THEN
        RAISE EXCEPTION 'Linked enquiry not found.';
      END IF;
    END IF;

    IF v_student_id IS NULL AND v_enquiry_id IS NULL THEN
      RAISE EXCEPTION 'Select a student, linked order, or enquiry for this appointment.';
    END IF;

    v_link := private.clean_meeting_link(p_input->>'meeting_link_placeholder');
    -- Staff defaults to 'proposed' unless explicitly marked already agreed with learner
    IF v_confirm_now THEN
      v_status := 'confirmed';
    ELSE
      v_status := 'proposed';
    END IF;
  ELSE
    -- Student / learner request: STRICTLY tentative ('requested'), NEVER auto-confirmed!
    v_student_id := v_actor;
    IF v_order_id IS NOT NULL THEN
      IF v_order.student_id IS DISTINCT FROM v_actor THEN
        RAISE EXCEPTION 'You can only link appointments to your own orders.';
      END IF;
      v_tutor_id := v_order.assigned_to;
    END IF;
    v_status := 'requested';
    v_link := NULL;
    v_provider := NULL;
    v_location := NULL;
  END IF;

  INSERT INTO public.appointments (
    order_id, student_id, tutor_id, enquiry_id,
    title, session_type, agenda, scheduled_at, duration_minutes,
    timezone, meeting_mode, meeting_provider, meeting_location, meeting_link_placeholder,
    status, reschedule_policy, requested_by,
    proposed_scheduled_at, proposed_by, proposed_note,
    confirmed_at, confirmed_by
  ) VALUES (
    v_order_id, v_student_id, v_tutor_id, v_enquiry_id,
    v_title, v_type, v_agenda, v_scheduled_at, v_duration,
    v_tz, v_mode, v_provider, v_location, v_link,
    v_status, left(v_policy, 600), v_actor,
    CASE WHEN v_status = 'proposed' THEN v_scheduled_at ELSE NULL END,
    CASE WHEN v_status = 'proposed' THEN v_actor ELSE NULL END,
    CASE WHEN v_status = 'proposed' THEN NULLIF(left(btrim(COALESCE(p_input->>'proposed_note', '')), 1000), '') ELSE NULL END,
    CASE WHEN v_status = 'confirmed' THEN now() ELSE NULL END,
    CASE WHEN v_status = 'confirmed' THEN v_actor ELSE NULL END
  )
  RETURNING * INTO v_row;

  -- Link back to enquiry when scheduling a consultation from an enquiry
  IF v_enquiry_id IS NOT NULL THEN
    UPDATE public.enquiries
    SET converted_appointment_id = v_row.id, updated_at = now()
    WHERE id = v_enquiry_id;
  END IF;

  -- Emit targeted in-app notifications
  IF v_status = 'requested' THEN
    FOR v_staff IN
      SELECT DISTINCT p.id, p.role::text AS role
      FROM public.profiles p
      WHERE NOT COALESCE(p.is_suspended, false)
        AND p.id <> v_actor
        AND (
          p.id = v_tutor_id
          OR p.role IN ('owner', 'admin', 'manager', 'operations', 'support')
          OR EXISTS (
            SELECT 1 FROM public.workspace_role_permissions rp
            WHERE rp.role = p.role AND rp.permission = 'operations' AND rp.enabled
          )
        )
    LOOP
      INSERT INTO public.notifications (
        user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata
      ) VALUES (
        v_staff.id,
        'appointment_requested',
        'Session request ' || v_row.appointment_code || ' (pending confirmation)',
        left(v_row.title, 100) || ' · ' || to_char(v_row.scheduled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI') || ' UTC (' || v_row.timezone || ')',
        false, 'in_app', 'sent', v_row.order_id,
        CASE
          WHEN v_staff.role IN ('owner', 'admin') THEN '/admin/appointments'
          WHEN v_staff.id = v_tutor_id AND v_staff.role IN ('tutor', 'editor', 'researcher') THEN '/tutor/schedule'
          ELSE '/manage/appointments'
        END,
        jsonb_build_object('appointment_id', v_row.id, 'appointment_code', v_row.appointment_code, 'status', v_row.status)
      );
    END LOOP;
  ELSE
    -- Staff proposed or confirmed: notify student and assigned tutor
    IF v_student_id IS NOT NULL AND v_student_id <> v_actor THEN
      INSERT INTO public.notifications (
        user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata
      ) VALUES (
        v_student_id,
        CASE WHEN v_status = 'confirmed' THEN 'appointment_confirmed' ELSE 'appointment_proposed' END,
        CASE WHEN v_status = 'confirmed'
          THEN 'Session ' || v_row.appointment_code || ' confirmed'
          ELSE 'Proposed session time ' || v_row.appointment_code || ' — please confirm'
        END,
        left(v_row.title, 100) || ' · ' || v_row.duration_minutes || ' min (' || v_row.timezone || ')',
        false, 'in_app', 'sent', v_row.order_id,
        '/dashboard/appointments',
        jsonb_build_object('appointment_id', v_row.id, 'appointment_code', v_row.appointment_code, 'status', v_row.status)
      );
    END IF;

    IF v_tutor_id IS NOT NULL AND v_tutor_id <> v_actor THEN
      INSERT INTO public.notifications (
        user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata
      )
      SELECT
        p.id, 'appointment_assigned',
        'Session ' || v_row.appointment_code || ' assigned to you',
        left(v_row.title, 100) || ' · status: ' || v_row.status,
        false, 'in_app', 'sent', v_row.order_id,
        CASE WHEN p.role IN ('owner', 'admin') THEN '/admin/appointments'
             WHEN p.role IN ('tutor', 'editor', 'researcher') THEN '/tutor/schedule'
             ELSE '/manage/appointments' END,
        jsonb_build_object('appointment_id', v_row.id, 'appointment_code', v_row.appointment_code)
      FROM public.profiles p WHERE p.id = v_tutor_id;
    END IF;
  END IF;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'create', 'appointments', v_row.id::text, NULL, to_jsonb(v_row));

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, 'appointment_' || v_status, 'appointments', v_row.id::text,
    jsonb_build_object('appointment_code', v_row.appointment_code, 'status', v_row.status, 'timezone', v_row.timezone)
  );

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.request_appointment(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_appointment(jsonb) TO authenticated;

-- Governed state-transition RPC for appointments
CREATE OR REPLACE FUNCTION public.respond_appointment(
  p_id uuid,
  p_action text,
  p_payload jsonb DEFAULT '{}'::jsonb,
  p_expected_revision integer DEFAULT NULL
)
RETURNS public.appointments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_is_ops boolean := false;
  v_is_student boolean := false;
  v_is_tutor boolean := false;
  v_action text := lower(btrim(COALESCE(p_action, '')));
  v_before public.appointments;
  v_after public.appointments;
  v_new_time timestamptz;
  v_new_tutor uuid;
  v_new_link text;
  v_new_mode text;
  v_new_duration int;
  v_note text := NULLIF(left(btrim(COALESCE(p_payload->>'note', p_payload->>'reason', '')), 1000), '');
  v_summary text := NULLIF(left(btrim(COALESCE(p_payload->>'session_summary', '')), 4000), '');
  v_notify_user record;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  SELECT * INTO v_before FROM public.appointments WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found.';
  END IF;

  IF p_expected_revision IS NOT NULL AND v_before.workspace_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'This appointment was updated elsewhere (expected rev %, current rev %). Please refresh.',
      p_expected_revision, v_before.workspace_revision;
  END IF;

  v_is_ops := public.founder_analytics_staff() OR private.workspace_can('operations');
  v_is_student := (v_before.student_id = v_actor);
  v_is_tutor := (v_before.tutor_id = v_actor);

  IF NOT (v_is_ops OR v_is_student OR v_is_tutor) THEN
    RAISE EXCEPTION 'You do not have access to this appointment.';
  END IF;

  -- Action-level authorization & state transitions
  IF v_action = 'confirm' THEN
    IF v_is_ops OR v_is_tutor THEN
      IF v_before.status NOT IN ('requested', 'reschedule_requested', 'proposed', 'scheduled') THEN
        RAISE EXCEPTION 'Cannot confirm an appointment in status "%".', v_before.status;
      END IF;
      v_new_time := COALESCE(
        NULLIF(btrim(COALESCE(p_payload->>'scheduled_at', '')), '')::timestamptz,
        v_before.proposed_scheduled_at,
        v_before.scheduled_at
      );
      v_new_tutor := v_before.tutor_id;
      IF v_is_ops AND (p_payload ? 'tutor_id') THEN
        v_new_tutor := NULLIF(btrim(COALESCE(p_payload->>'tutor_id', '')), '')::uuid;
        IF v_new_tutor IS NOT NULL AND NOT EXISTS (
          SELECT 1 FROM public.profiles WHERE id = v_new_tutor AND NOT COALESCE(is_suspended, false)
        ) THEN
          RAISE EXCEPTION 'Selected tutor/advisor not found or suspended.';
        END IF;
      ELSIF v_new_tutor IS NULL THEN
        v_new_tutor := v_actor;
      END IF;
      v_new_link := CASE
        WHEN p_payload ? 'meeting_link_placeholder' THEN private.clean_meeting_link(p_payload->>'meeting_link_placeholder')
        ELSE v_before.meeting_link_placeholder
      END;
      v_new_mode := COALESCE(NULLIF(lower(btrim(p_payload->>'meeting_mode')), ''), v_before.meeting_mode);
      v_new_duration := COALESCE(NULLIF(p_payload->>'duration_minutes', '')::int, v_before.duration_minutes);

      UPDATE public.appointments SET
        status = 'confirmed',
        scheduled_at = v_new_time,
        duration_minutes = v_new_duration,
        tutor_id = v_new_tutor,
        meeting_mode = v_new_mode,
        meeting_provider = CASE WHEN p_payload ? 'meeting_provider' THEN NULLIF(left(btrim(COALESCE(p_payload->>'meeting_provider', '')), 80), '') ELSE meeting_provider END,
        meeting_location = CASE WHEN p_payload ? 'meeting_location' THEN NULLIF(left(btrim(COALESCE(p_payload->>'meeting_location', '')), 250), '') ELSE meeting_location END,
        meeting_link_placeholder = v_new_link,
        reschedule_policy = CASE WHEN NULLIF(btrim(COALESCE(p_payload->>'reschedule_policy', '')), '') IS NOT NULL THEN left(btrim(p_payload->>'reschedule_policy'), 600) ELSE reschedule_policy END,
        proposed_scheduled_at = NULL,
        proposed_by = NULL,
        proposed_note = NULL,
        confirmed_at = now(),
        confirmed_by = v_actor,
        updated_at = now(),
        workspace_revision = v_before.workspace_revision + 1
      WHERE id = p_id RETURNING * INTO v_after;

    ELSIF v_is_student THEN
      -- Student can ONLY accept a time already proposed by staff (never self-confirm a student request!)
      IF v_before.status <> 'proposed' OR v_before.proposed_by = v_actor THEN
        RAISE EXCEPTION 'Only assigned staff can confirm a pending session request. Please wait for staff acceptance.';
      END IF;
      UPDATE public.appointments SET
        status = 'confirmed',
        scheduled_at = COALESCE(v_before.proposed_scheduled_at, v_before.scheduled_at),
        proposed_scheduled_at = NULL,
        proposed_by = NULL,
        proposed_note = NULL,
        confirmed_at = now(),
        confirmed_by = COALESCE(v_before.proposed_by, v_actor),
        updated_at = now(),
        workspace_revision = v_before.workspace_revision + 1
      WHERE id = p_id RETURNING * INTO v_after;
    END IF;

  ELSIF v_action = 'propose_time' THEN
    IF NOT (v_is_ops OR v_is_tutor) THEN
      RAISE EXCEPTION 'Use request_reschedule to suggest a different time.';
    END IF;
    IF v_before.status IN ('completed', 'cancelled', 'declined', 'no_show') THEN
      RAISE EXCEPTION 'Cannot propose a new time for a closed appointment.';
    END IF;
    IF NULLIF(btrim(COALESCE(p_payload->>'proposed_scheduled_at', '')), '') IS NULL THEN
      RAISE EXCEPTION 'Select a proposed date and time.';
    END IF;
    v_new_time := (p_payload->>'proposed_scheduled_at')::timestamptz;
    IF v_new_time < (now() - interval '5 minutes') THEN
      RAISE EXCEPTION 'Proposed time must be in the future.';
    END IF;

    UPDATE public.appointments SET
      status = 'proposed',
      proposed_scheduled_at = v_new_time,
      proposed_by = v_actor,
      proposed_note = v_note,
      duration_minutes = COALESCE(NULLIF(p_payload->>'duration_minutes', '')::int, duration_minutes),
      timezone = COALESCE(NULLIF(btrim(p_payload->>'timezone'), ''), timezone),
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'request_reschedule' THEN
    IF NOT (v_is_student OR v_is_ops) THEN
      RAISE EXCEPTION 'Only the learner or operations staff can request a reschedule.';
    END IF;
    IF v_before.status IN ('completed', 'cancelled', 'declined', 'no_show') THEN
      RAISE EXCEPTION 'Closed appointments cannot be rescheduled. Submit a new session request instead.';
    END IF;
    IF NULLIF(btrim(COALESCE(p_payload->>'proposed_scheduled_at', '')), '') IS NULL THEN
      RAISE EXCEPTION 'Choose your preferred new date and time.';
    END IF;
    v_new_time := (p_payload->>'proposed_scheduled_at')::timestamptz;
    IF v_new_time < (now() - interval '5 minutes') THEN
      RAISE EXCEPTION 'Requested new time must be in the future.';
    END IF;

    UPDATE public.appointments SET
      status = 'reschedule_requested',
      proposed_scheduled_at = v_new_time,
      proposed_by = v_actor,
      proposed_note = v_note,
      timezone = COALESCE(NULLIF(btrim(p_payload->>'timezone'), ''), timezone),
      reschedule_count = v_before.reschedule_count + 1,
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'assign' THEN
    IF NOT v_is_ops THEN
      RAISE EXCEPTION 'Operations permission is required to assign or reassign staff.';
    END IF;
    v_new_tutor := NULLIF(btrim(COALESCE(p_payload->>'tutor_id', '')), '')::uuid;
    IF v_new_tutor IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM public.profiles WHERE id = v_new_tutor AND NOT COALESCE(is_suspended, false)
    ) THEN
      RAISE EXCEPTION 'Selected staff member not found or suspended.';
    END IF;
    UPDATE public.appointments SET
      tutor_id = v_new_tutor,
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'update_details' THEN
    IF NOT (v_is_ops OR v_is_tutor) THEN
      RAISE EXCEPTION 'Only assigned staff or operations can edit meeting details.';
    END IF;
    v_new_link := CASE
      WHEN p_payload ? 'meeting_link_placeholder' THEN private.clean_meeting_link(p_payload->>'meeting_link_placeholder')
      ELSE v_before.meeting_link_placeholder
    END;
    UPDATE public.appointments SET
      title = COALESCE(NULLIF(left(btrim(p_payload->>'title'), 160), ''), title),
      agenda = CASE WHEN p_payload ? 'agenda' THEN NULLIF(left(btrim(COALESCE(p_payload->>'agenda', '')), 3000), '') ELSE agenda END,
      meeting_mode = COALESCE(NULLIF(lower(btrim(p_payload->>'meeting_mode')), ''), meeting_mode),
      meeting_provider = CASE WHEN p_payload ? 'meeting_provider' THEN NULLIF(left(btrim(COALESCE(p_payload->>'meeting_provider', '')), 80), '') ELSE meeting_provider END,
      meeting_location = CASE WHEN p_payload ? 'meeting_location' THEN NULLIF(left(btrim(COALESCE(p_payload->>'meeting_location', '')), 250), '') ELSE meeting_location END,
      meeting_link_placeholder = v_new_link,
      duration_minutes = COALESCE(NULLIF(p_payload->>'duration_minutes', '')::int, duration_minutes),
      timezone = COALESCE(NULLIF(btrim(p_payload->>'timezone'), ''), timezone),
      reschedule_policy = COALESCE(NULLIF(left(btrim(p_payload->>'reschedule_policy'), 600), ''), reschedule_policy),
      session_summary = CASE WHEN p_payload ? 'session_summary' THEN v_summary ELSE session_summary END,
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'complete' THEN
    IF NOT (v_is_ops OR v_is_tutor) THEN
      RAISE EXCEPTION 'Only staff can mark a session completed.';
    END IF;
    IF v_before.status NOT IN ('confirmed', 'scheduled') THEN
      RAISE EXCEPTION 'Confirm the session before marking it completed.';
    END IF;
    UPDATE public.appointments SET
      status = 'completed',
      completed_at = now(),
      session_summary = COALESCE(v_summary, v_note, session_summary),
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'no_show' THEN
    IF NOT (v_is_ops OR v_is_tutor) THEN
      RAISE EXCEPTION 'Only staff can mark a session as no-show.';
    END IF;
    IF v_before.status NOT IN ('confirmed', 'scheduled') THEN
      RAISE EXCEPTION 'Only confirmed sessions can be marked no-show.';
    END IF;
    UPDATE public.appointments SET
      status = 'no_show',
      cancellation_reason = COALESCE(v_note, 'Participant did not attend confirmed session.'),
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'decline' THEN
    IF NOT (v_is_ops OR v_is_tutor) THEN
      RAISE EXCEPTION 'Only staff can decline a request.';
    END IF;
    IF v_before.status IN ('completed', 'cancelled', 'declined') THEN
      RAISE EXCEPTION 'Appointment is already closed.';
    END IF;
    UPDATE public.appointments SET
      status = 'declined',
      cancelled_at = now(),
      cancelled_by = v_actor,
      cancellation_reason = COALESCE(v_note, 'Requested time unavailable; please submit another slot.'),
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSIF v_action = 'cancel' THEN
    IF v_before.status IN ('completed', 'cancelled', 'declined') THEN
      RAISE EXCEPTION 'Appointment is already closed.';
    END IF;
    UPDATE public.appointments SET
      status = 'cancelled',
      cancelled_at = now(),
      cancelled_by = v_actor,
      cancellation_reason = COALESCE(v_note, 'Cancelled by participant.'),
      updated_at = now(),
      workspace_revision = v_before.workspace_revision + 1
    WHERE id = p_id RETURNING * INTO v_after;

  ELSE
    RAISE EXCEPTION 'Unsupported appointment action: %', v_action;
  END IF;

  -- Targeted notifications to affected counterparties
  FOR v_notify_user IN
    SELECT DISTINCT p.id, p.role::text AS role
    FROM public.profiles p
    WHERE NOT COALESCE(p.is_suspended, false)
      AND p.id <> v_actor
      AND (
        (p.id = v_after.student_id AND v_action IN ('confirm', 'propose_time', 'complete', 'decline', 'cancel', 'no_show'))
        OR (p.id = v_after.tutor_id AND v_action IN ('confirm', 'request_reschedule', 'assign', 'cancel'))
        OR (
          v_action IN ('request_reschedule', 'cancel', 'confirm')
          AND v_is_student
          AND p.role IN ('owner', 'admin', 'manager', 'operations', 'support')
        )
      )
  LOOP
    INSERT INTO public.notifications (
      user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata
    ) VALUES (
      v_notify_user.id,
      'appointment_' || v_action,
      'Session ' || v_after.appointment_code || ' — ' || replace(v_after.status, '_', ' '),
      left(
        v_after.title || COALESCE(' · ' || COALESCE(v_note, v_summary), ''),
        190
      ),
      false, 'in_app', 'sent', v_after.order_id,
      CASE
        WHEN v_notify_user.id = v_after.student_id THEN '/dashboard/appointments'
        WHEN v_notify_user.role IN ('owner', 'admin') THEN '/admin/appointments'
        WHEN v_notify_user.role IN ('tutor', 'editor', 'researcher') THEN '/tutor/schedule'
        ELSE '/manage/appointments'
      END,
      jsonb_build_object(
        'appointment_id', v_after.id,
        'appointment_code', v_after.appointment_code,
        'action', v_action,
        'status', v_after.status
      )
    );
  END LOOP;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'appointment_' || v_action, 'appointments', p_id::text, to_jsonb(v_before), to_jsonb(v_after));

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, 'appointment_' || v_action, 'appointments', p_id::text,
    jsonb_build_object(
      'appointment_code', v_after.appointment_code,
      'from_status', v_before.status,
      'to_status', v_after.status
    )
  );

  RETURN v_after;
END;
$$;

REVOKE ALL ON FUNCTION public.respond_appointment(uuid, text, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.respond_appointment(uuid, text, jsonb, integer) TO authenticated;

-- Add note to appointment (internal flag forced false for students)
CREATE OR REPLACE FUNCTION public.add_appointment_note(
  p_appointment_id uuid,
  p_body text,
  p_is_internal boolean DEFAULT false
)
RETURNS public.appointment_notes
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_appt public.appointments;
  v_is_staff boolean := false;
  v_clean text := btrim(COALESCE(p_body, ''));
  v_internal boolean := false;
  v_note public.appointment_notes;
  v_target uuid;
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'Sign in required.';
  END IF;

  IF char_length(v_clean) < 1 OR char_length(v_clean) > 3000 THEN
    RAISE EXCEPTION 'Note must be between 1 and 3,000 characters.';
  END IF;

  SELECT * INTO v_appt FROM public.appointments WHERE id = p_appointment_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Appointment not found.';
  END IF;

  v_is_staff := public.founder_analytics_staff()
    OR private.workspace_can('operations')
    OR v_appt.tutor_id = v_actor;

  IF NOT (v_is_staff OR v_appt.student_id = v_actor) THEN
    RAISE EXCEPTION 'You do not have access to post notes on this appointment.';
  END IF;

  v_internal := CASE WHEN v_is_staff THEN COALESCE(p_is_internal, false) ELSE false END;

  INSERT INTO public.appointment_notes (appointment_id, author_id, body, is_internal)
  VALUES (p_appointment_id, v_actor, v_clean, v_internal)
  RETURNING * INTO v_note;

  -- Notify counterparty for shared notes
  IF NOT v_internal THEN
    IF v_actor = v_appt.student_id AND v_appt.tutor_id IS NOT NULL THEN
      v_target := v_appt.tutor_id;
    ELSIF v_is_staff AND v_appt.student_id IS NOT NULL AND v_appt.student_id <> v_actor THEN
      v_target := v_appt.student_id;
    END IF;

    IF v_target IS NOT NULL THEN
      INSERT INTO public.notifications (
        user_id, type, title, body, is_read, channel, delivery_status, order_id, action_url, metadata
      )
      SELECT
        p.id, 'appointment_note',
        'New note on session ' || v_appt.appointment_code,
        left(v_clean, 180),
        false, 'in_app', 'sent', v_appt.order_id,
        CASE
          WHEN p.id = v_appt.student_id THEN '/dashboard/appointments'
          WHEN p.role IN ('owner', 'admin') THEN '/admin/appointments'
          WHEN p.role IN ('tutor', 'editor', 'researcher') THEN '/tutor/schedule'
          ELSE '/manage/appointments'
        END,
        jsonb_build_object('appointment_id', v_appt.id, 'appointment_code', v_appt.appointment_code)
      FROM public.profiles p WHERE p.id = v_target AND NOT COALESCE(p.is_suspended, false);
    END IF;
  END IF;

  RETURN v_note;
END;
$$;

REVOKE ALL ON FUNCTION public.add_appointment_note(uuid, text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.add_appointment_note(uuid, text, boolean) TO authenticated;

-- Minimal scoped participant directory for rendering names & linking dropdowns
CREATE OR REPLACE FUNCTION public.get_appointment_directory()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_role text;
  v_is_ops boolean;
  v_staff jsonb := '[]'::jsonb;
  v_students jsonb := '[]'::jsonb;
  v_orders jsonb := '[]'::jsonb;
  v_people jsonb := '[]'::jsonb;
BEGIN
  IF v_actor IS NULL THEN
    RETURN jsonb_build_object('staff', '[]'::jsonb, 'students', '[]'::jsonb, 'orders', '[]'::jsonb, 'people', '[]'::jsonb);
  END IF;

  SELECT role::text INTO v_role FROM public.profiles
  WHERE id = v_actor AND NOT COALESCE(is_suspended, false);

  v_is_ops := public.founder_analytics_staff() OR private.workspace_can('operations');

  IF v_is_ops THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'email', p.email, 'role', p.role::text
    ) ORDER BY p.role, p.full_name), '[]'::jsonb)
    INTO v_staff
    FROM public.profiles p
    WHERE NOT COALESCE(p.is_suspended, false)
      AND p.role IN ('owner','admin','manager','operations','support','tutor','editor','researcher','reviewer');

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'student_code', p.student_code,
      'email', p.email, 'whatsapp_number', COALESCE(p.whatsapp_number, p.phone), 'role', p.role::text
    ) ORDER BY p.full_name), '[]'::jsonb)
    INTO v_students
    FROM public.profiles p
    WHERE NOT COALESCE(p.is_suspended, false)
      AND p.role IN ('student', 'partner', 'owner', 'admin');

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id, 'order_code', o.order_code, 'subject', o.subject,
      'student_id', o.student_id, 'student_full_name', o.student_full_name,
      'assigned_to', o.assigned_to, 'status', o.status::text
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_orders
    FROM (SELECT * FROM public.orders ORDER BY created_at DESC LIMIT 300) o;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'role', p.role::text,
      'email', p.email, 'student_code', p.student_code,
      'whatsapp_number', COALESCE(p.whatsapp_number, p.phone)
    )), '[]'::jsonb)
    INTO v_people
    FROM public.profiles p;

  ELSIF v_role IN ('tutor', 'editor', 'researcher') THEN
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id, 'order_code', o.order_code, 'subject', o.subject,
      'student_id', o.student_id, 'student_full_name', o.student_full_name,
      'assigned_to', o.assigned_to, 'status', o.status::text
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_orders
    FROM public.orders o WHERE o.assigned_to = v_actor;

    SELECT COALESCE(jsonb_agg(DISTINCT jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'student_code', p.student_code,
      'email', p.email, 'whatsapp_number', COALESCE(p.whatsapp_number, p.phone), 'role', p.role::text
    )), '[]'::jsonb)
    INTO v_students
    FROM public.profiles p
    WHERE p.id IN (
      SELECT o.student_id FROM public.orders o WHERE o.assigned_to = v_actor AND o.student_id IS NOT NULL
      UNION
      SELECT a.student_id FROM public.appointments a WHERE a.tutor_id = v_actor AND a.student_id IS NOT NULL
    );

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'role', p.role::text,
      'email', p.email, 'student_code', p.student_code,
      'whatsapp_number', COALESCE(p.whatsapp_number, p.phone)
    )), '[]'::jsonb)
    INTO v_people
    FROM public.profiles p
    WHERE p.id = v_actor
      OR p.id IN (
        SELECT a.student_id FROM public.appointments a WHERE a.tutor_id = v_actor AND a.student_id IS NOT NULL
        UNION
        SELECT an.author_id FROM public.appointment_notes an
        JOIN public.appointments a ON a.id = an.appointment_id
        WHERE a.tutor_id = v_actor
      );
  ELSE
    -- Student / learner: only own orders & minimal display names of assigned contacts
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', o.id, 'order_code', o.order_code, 'subject', o.subject,
      'student_id', o.student_id, 'assigned_to', o.assigned_to, 'status', o.status::text
    ) ORDER BY o.created_at DESC), '[]'::jsonb)
    INTO v_orders
    FROM public.orders o WHERE o.student_id = v_actor;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'role', p.role::text
    )), '[]'::jsonb)
    INTO v_people
    FROM public.profiles p
    WHERE p.id = v_actor
      OR p.id IN (
        SELECT a.tutor_id FROM public.appointments a WHERE a.student_id = v_actor AND a.tutor_id IS NOT NULL
        UNION
        SELECT a.confirmed_by FROM public.appointments a WHERE a.student_id = v_actor AND a.confirmed_by IS NOT NULL
        UNION
        SELECT o.assigned_to FROM public.orders o WHERE o.student_id = v_actor AND o.assigned_to IS NOT NULL
        UNION
        SELECT an.author_id FROM public.appointment_notes an
        JOIN public.appointments a ON a.id = an.appointment_id
        WHERE a.student_id = v_actor AND NOT an.is_internal
      );
  END IF;

  RETURN jsonb_build_object(
    'staff', v_staff,
    'students', v_students,
    'orders', v_orders,
    'people', v_people
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_appointment_directory() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_appointment_directory() TO authenticated;
