-- Seed least-privilege default permissions for the 14 new employee & growth roles
-- without modifying any existing owner-configured rows in workspace_role_permissions.
INSERT INTO public.workspace_role_permissions (role, permission, enabled)
SELECT r.role::public.user_role, c.permission,
  CASE
    WHEN r.role = 'manager' AND c.permission IN ('operations', 'services', 'content') THEN true
    WHEN r.role = 'operations' AND c.permission = 'operations' THEN true
    WHEN r.role = 'support' AND c.permission = 'operations' THEN true
    WHEN r.role = 'content_manager' AND c.permission IN ('services', 'content') THEN true
    WHEN r.role = 'marketing' AND c.permission = 'content' THEN true
    WHEN r.role = 'it_support' AND c.permission = 'configuration' THEN true
    ELSE false
  END AS enabled
FROM (
  VALUES
    ('manager'),
    ('operations'),
    ('support'),
    ('marketing'),
    ('content_manager'),
    ('hr'),
    ('it_support'),
    ('compliance'),
    ('employee'),
    ('intern'),
    ('editor'),
    ('researcher'),
    ('auditor'),
    ('partner')
) AS r(role)
CROSS JOIN (
  VALUES
    ('configuration'),
    ('services'),
    ('content'),
    ('operations'),
    ('finance'),
    ('governance')
) AS c(permission)
ON CONFLICT (role, permission) DO NOTHING;

-- 1) Update workspace_set_person to allow assigning all 20 roles (preserving last-owner lock)
CREATE OR REPLACE FUNCTION public.workspace_set_person(
  p_person_id uuid,
  p_role text,
  p_is_suspended boolean,
  p_expected_revision integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_before jsonb;
  v_after jsonb;
  v_old_role text;
  v_old_suspended boolean;
  v_revision integer;
  v_active_owners integer;
BEGIN
  IF private.workspace_actor_role() IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only an active owner can change account access' USING ERRCODE = '42501';
  END IF;
  IF p_role IS NULL OR p_role NOT IN (
    'student','tutor','editor','researcher','reviewer',
    'admin','manager','operations','support','finance',
    'marketing','content_manager','hr','it_support','compliance',
    'employee','intern','auditor','partner','owner'
  )
     OR p_is_suspended IS NULL OR p_expected_revision IS NULL OR p_expected_revision < 1 THEN
    RAISE EXCEPTION 'Invalid account access update' USING ERRCODE = '22023';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('workspace_active_owner_management')::bigint);
  SELECT jsonb_build_object(
           'id',id,'full_name',full_name,'email',email,'role',role::text,
           'is_suspended',coalesce(is_suspended,false),'workspace_revision',workspace_revision
         ), role::text, coalesce(is_suspended,false), workspace_revision
  INTO v_before, v_old_role, v_old_suspended, v_revision
  FROM public.profiles
  WHERE id = p_person_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Account not found' USING ERRCODE = 'P0002';
  END IF;
  IF v_revision <> p_expected_revision THEN
    RAISE EXCEPTION 'Account changed; refresh before saving' USING ERRCODE = '40001';
  END IF;
  IF v_old_role = 'owner' AND NOT v_old_suspended AND (p_role <> 'owner' OR p_is_suspended) THEN
    SELECT count(*) INTO v_active_owners
    FROM public.profiles
    WHERE role = 'owner'::public.user_role AND NOT coalesce(is_suspended,false);
    IF v_active_owners <= 1 THEN
      RAISE EXCEPTION 'The last active owner cannot be suspended or demoted' USING ERRCODE = '42501';
    END IF;
  END IF;
  UPDATE public.profiles
  SET role = p_role::public.user_role,
      is_suspended = p_is_suspended,
      workspace_revision = workspace_revision + 1,
      updated_at = now()
  WHERE id = p_person_id
  RETURNING jsonb_build_object(
    'id',id,'full_name',full_name,'email',email,'role',role::text,
    'is_suspended',coalesce(is_suspended,false),'workspace_revision',workspace_revision
  ) INTO v_after;
  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'account_access_saved', 'profiles', p_person_id::text, v_before, v_after);
  RETURN v_after;
END;
$function$;

-- 2) Update workspace_set_role_permission to allow toggling all 19 non-owner roles
CREATE OR REPLACE FUNCTION public.workspace_set_role_permission(
  p_role text,
  p_permission text,
  p_enabled boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_actor uuid := (SELECT auth.uid());
  v_before jsonb;
  v_after jsonb;
BEGIN
  IF private.workspace_actor_role() IS DISTINCT FROM 'owner' THEN
    RAISE EXCEPTION 'Only an active owner can change role permissions' USING ERRCODE = '42501';
  END IF;
  IF p_role IS NULL OR p_role NOT IN (
    'student','tutor','editor','researcher','reviewer',
    'admin','manager','operations','support','finance',
    'marketing','content_manager','hr','it_support','compliance',
    'employee','intern','auditor','partner'
  )
     OR p_permission IS NULL OR p_permission NOT IN ('configuration','services','content','operations','finance','governance')
     OR p_enabled IS NULL THEN
    RAISE EXCEPTION 'Invalid role permission' USING ERRCODE = '22023';
  END IF;
  SELECT to_jsonb(rp) INTO v_before
  FROM public.workspace_role_permissions AS rp
  WHERE rp.role = p_role::public.user_role
    AND rp.permission = p_permission
  FOR UPDATE;
  INSERT INTO public.workspace_role_permissions (role, permission, enabled, updated_by, updated_at)
  VALUES (p_role::public.user_role, p_permission, p_enabled, v_actor, now())
  ON CONFLICT (role, permission) DO UPDATE
    SET enabled = EXCLUDED.enabled, updated_by = EXCLUDED.updated_by, updated_at = now();
  SELECT to_jsonb(rp) INTO v_after
  FROM public.workspace_role_permissions AS rp
  WHERE rp.role = p_role::public.user_role
    AND rp.permission = p_permission;
  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, 'role_permission_saved', 'workspace_role_permissions', p_role || ':' || p_permission, v_before, v_after);
  RETURN v_after;
END;
$function$;

-- 3) Update get_assignable_staff so tutors, editors, researchers, reviewers, operations & managers can be assigned orders
CREATE OR REPLACE FUNCTION public.get_assignable_staff()
RETURNS TABLE(id uuid, full_name text, email text, role text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
  SELECT p.id, p.full_name, p.email, p.role::text
  FROM public.profiles p
  WHERE NOT COALESCE(p.is_suspended, false)
    AND p.role IN ('owner','admin','manager','operations','tutor','editor','researcher','reviewer')
    AND EXISTS (
      SELECT 1 FROM public.profiles me
      WHERE me.id = (SELECT auth.uid())
        AND NOT COALESCE(me.is_suspended, false)
        AND (
          me.role IN ('owner','admin','manager','operations','reviewer','tutor','editor','researcher')
          OR private.workspace_can('operations')
        )
    )
  ORDER BY p.role, p.full_name;
$function$;

-- 4) Update workspace_update_order for editor/researcher assigned work & manager/operations reassignment
CREATE OR REPLACE FUNCTION public.workspace_update_order(
  p_order_id uuid,
  p_values jsonb,
  p_expected_revision integer DEFAULT NULL::integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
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
    OR (v_role IN ('tutor', 'editor', 'researcher') AND v_order.assigned_to = v_uid)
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
    IF v_role NOT IN ('owner', 'admin', 'manager', 'operations') THEN
      RAISE EXCEPTION 'Only owners, admins, managers, or operations coordinators can reassign orders' USING ERRCODE = '42501';
    END IF;
    IF trim(coalesce(p_values->>'assigned_to', '')) = '' THEN
      v_assigned := NULL;
    ELSE
      v_assigned := (p_values->>'assigned_to')::uuid;
      IF NOT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = v_assigned
          AND role IN ('tutor','editor','researcher','reviewer','operations','manager','admin','owner')
          AND NOT COALESCE(is_suspended, false)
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
    student_full_name = CASE WHEN p_values ? 'student_full_name' AND v_role IN ('owner','admin','manager') THEN COALESCE(NULLIF(trim(p_values->>'student_full_name'),''), student_full_name) ELSE student_full_name END,
    student_email = CASE WHEN p_values ? 'student_email' AND v_role IN ('owner','admin','manager') THEN COALESCE(NULLIF(trim(p_values->>'student_email'),''), student_email) ELSE student_email END,
    student_phone_country_code = CASE WHEN p_values ? 'student_phone_country_code' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_phone_country_code','')), '') ELSE student_phone_country_code END,
    student_whatsapp = CASE WHEN p_values ? 'student_whatsapp' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_whatsapp','')), '') ELSE student_whatsapp END,
    student_country = CASE WHEN p_values ? 'student_country' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_country','')), '') ELSE student_country END,
    student_city = CASE WHEN p_values ? 'student_city' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_city','')), '') ELSE student_city END,
    student_institution_type = CASE WHEN p_values ? 'student_institution_type' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_institution_type','')), '') ELSE student_institution_type END,
    student_institution_name = CASE WHEN p_values ? 'student_institution_name' AND v_role IN ('owner','admin','manager') THEN NULLIF(trim(coalesce(p_values->>'student_institution_name','')), '') ELSE student_institution_name END
  WHERE id = p_order_id
  RETURNING to_jsonb(orders.*) INTO v_after;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_uid, 'order_updated', 'orders', p_order_id::text, v_before, v_after);

  RETURN v_after;
END;
$function$;

-- 5) Align private storage order file access with delegated operations capability
CREATE OR REPLACE FUNCTION private.can_access_private_order_object(
  p_object_name text,
  p_write boolean DEFAULT false
)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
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

    IF v_role = 'reviewer' OR private.workspace_can('operations') THEN
      RETURN EXISTS (SELECT 1 FROM public.orders o WHERE o.id = v_order_id);
    END IF;
    IF NOT p_write AND (v_role = 'finance' OR private.workspace_can('finance')) THEN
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
$function$;

-- 6) Align order_files INSERT policy & notification_dispatches SELECT policy with delegated operations & editor/researcher
DROP POLICY IF EXISTS order_files_insert_policy ON public.order_files;
CREATE POLICY order_files_insert_policy ON public.order_files
  FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner'::public.user_role, 'admin'::public.user_role, 'reviewer'::public.user_role)
          OR private.workspace_can('operations')
          OR EXISTS (
            SELECT 1 FROM public.orders o
            WHERE o.id = order_files.order_id
              AND (o.student_id = p.id OR o.assigned_to = p.id)
          )
        )
    )
  );

DROP POLICY IF EXISTS "staff read notification dispatches" ON public.notification_dispatches;
CREATE POLICY "staff read notification dispatches" ON public.notification_dispatches
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND NOT COALESCE(p.is_suspended, false)
        AND (
          p.role IN ('owner'::public.user_role, 'admin'::public.user_role, 'reviewer'::public.user_role)
          OR private.workspace_can('operations')
          OR ((p.role = 'finance'::public.user_role OR private.workspace_can('finance'))
              AND notification_dispatches.event_type IN ('payment_submitted', 'payment_verified'))
          OR (p.role IN ('tutor'::public.user_role, 'editor'::public.user_role, 'researcher'::public.user_role)
              AND EXISTS (
                SELECT 1 FROM public.orders o
                WHERE o.id = notification_dispatches.order_id
                  AND o.assigned_to = p.id
              ))
        )
    )
  );

-- 7) Align notification helper RPCs for editor/researcher & delegated operations staff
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
AS $function$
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

  IF v_role IN ('owner','admin','reviewer') OR private.workspace_can('operations') THEN
    NULL;
  ELSIF v_role IN ('tutor','editor','researcher') THEN
    IF v_order.assigned_to <> v_uid AND v_order.student_id <> v_uid THEN
      RAISE EXCEPTION 'Not authorized for this order' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF v_order.student_id <> v_uid OR p_event_type NOT IN ('new_order','student_file_uploaded') THEN
      RAISE EXCEPTION 'Not authorized to dispatch this notification' USING ERRCODE = '42501';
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
      sp.role IN ('owner','admin','manager','operations')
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
$function$;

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
AS $function$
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
      WHERE (ps.student_id = v_uid OR v_role IN ('owner','admin','finance') OR private.workspace_can('finance'))
        AND ps.created_at >= now() - interval '15 minutes'
    ) AND v_role NOT IN ('owner','admin','finance') AND NOT private.workspace_can('finance') THEN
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
    IF NOT (v_role IN ('owner','admin','reviewer') OR private.workspace_can('operations')) THEN
      IF NOT (
        (v_order.student_id = v_uid AND p_event_type IN ('new_order','student_file_uploaded'))
        OR (v_role IN ('tutor','editor','researcher') AND v_order.assigned_to = v_uid)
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
$function$;

CREATE OR REPLACE FUNCTION public.mark_dispatch_sent_manual(p_dispatch_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid
      AND NOT COALESCE(p.is_suspended, false)
      AND (
        p.role IN ('owner','admin','reviewer','tutor','editor','researcher','finance','manager','operations','support')
        OR private.workspace_can('operations')
        OR private.workspace_can('finance')
      )
  ) THEN
    RAISE EXCEPTION 'Staff permission required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.notification_dispatches
  SET status = 'sent',
      provider = COALESCE(provider, 'manual_link'),
      provider_response = format('Opened & confirmed by user %s at %s', v_uid, to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS UTC'))
  WHERE id = p_dispatch_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_push_subscriptions_for_users(p_user_ids uuid[])
RETURNS TABLE(user_id uuid, endpoint text, p256dh text, auth text, device_label text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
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
      v_role IN ('owner','admin','finance','reviewer','manager','operations')
      OR private.workspace_can('operations')
      OR private.workspace_can('finance')
      OR ps.user_id = v_uid
      OR tp.role IN ('owner','admin','finance','manager','operations')
      OR (v_role IN ('tutor','editor','researcher') AND EXISTS (
        SELECT 1 FROM public.orders o WHERE o.assigned_to = v_uid AND o.student_id = ps.user_id
      ))
      OR (v_role = 'student' AND EXISTS (
        SELECT 1 FROM public.orders o WHERE o.student_id = v_uid AND o.assigned_to = ps.user_id
      ))
    )
  LIMIT 100;
END;
$function$;
