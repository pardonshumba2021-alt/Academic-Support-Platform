-- Applied to Supabase project ocknwfcojeltedzgdbxv as migration 20261205211042
-- 1. Extend workspace_save_setting RPC so 'founders' supports direct contact & social fields for both founders
CREATE OR REPLACE FUNCTION public.workspace_save_setting(
  p_key text,
  p_values jsonb,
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
      v_allowed := ARRAY['name','legal_name','structure','target_markets','public_email','phone','whatsapp','canonical_url'];
    WHEN 'homepage' THEN
      v_allowed := ARRAY['eyebrow','headline','description','pricing_note','how_title','step1_title','step1_body','step2_title','step2_body','step3_title','step3_body'];
    WHEN 'service_page' THEN
      v_allowed := ARRAY['title','description'];
    WHEN 'founders' THEN
      v_allowed := ARRAY[
        'pardon_name','pardon_role','pardon_bio','pardon_email','pardon_phone','pardon_whatsapp','pardon_linkedin','pardon_facebook',
        'tatenda_name','tatenda_role','tatenda_bio','tatenda_email','tatenda_phone','tatenda_whatsapp','tatenda_linkedin','tatenda_facebook','tatenda_tiktok'
      ];
    WHEN 'commercial' THEN
      v_allowed := ARRAY['quote_validity_days','deposit_mode','turnaround_rule','refund_rule','revision_rule'];
    WHEN 'payments' THEN
      v_allowed := ARRAY[
        'headline','intro','currencies','instructions','account_holder_note',
        'posb_usd_account','posb_zwg_account','ecocash_account','innbucks_account','onemoney_account','other_methods'
      ];
    ELSE
      RAISE EXCEPTION 'Unknown setting key' USING ERRCODE = '22023';
  END CASE;

  FOR v_key IN SELECT jsonb_object_keys(p_values) LOOP
    IF NOT (v_key = ANY(v_allowed)) THEN
      RAISE EXCEPTION 'Unknown setting field' USING ERRCODE = '22023';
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
  ELSIF p_key = 'founders' AND (length(trim(coalesce(p_values->>'pardon_name',''))) < 2 OR length(trim(coalesce(p_values->>'tatenda_name',''))) < 2) THEN
    RAISE EXCEPTION 'Both founder names are required' USING ERRCODE = '22023';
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
$function$;

REVOKE ALL ON FUNCTION public.workspace_save_setting(text, jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_save_setting(text, jsonb, integer) TO authenticated;

-- 2. Populate dual founder contact fields in workspace_settings.founders (preserving existing bios)
DO $$
DECLARE
  v_old jsonb;
  v_old_rev int;
  v_new jsonb;
  v_new_rev int;
  v_defaults jsonb := jsonb_build_object(
    'pardon_name', 'Pardon Shumba',
    'pardon_role', 'Co-Founder — Social Work & Development',
    'pardon_bio', '',
    'pardon_email', 'pardonshumba2021@gmail.com',
    'pardon_phone', '+263 787 700 388',
    'pardon_whatsapp', '263787700388',
    'pardon_linkedin', 'https://www.linkedin.com/in/pardon-shumba',
    'pardon_facebook', 'https://www.facebook.com/pardon.shumba.369973',
    'tatenda_name', 'Tatenda Makuvaza',
    'tatenda_role', 'Co-Founder — Forensic Accounting & Data Analysis',
    'tatenda_bio', '',
    'tatenda_email', 'tatendamakuvaza3@gmail.com',
    'tatenda_phone', '+263 782 514 255',
    'tatenda_whatsapp', '263782514255',
    'tatenda_linkedin', 'https://www.linkedin.com/in/tatenda-makuvaza-27744527b',
    'tatenda_facebook', 'https://www.facebook.com/share/1Fk9XyAFqj/?mibextid=wwXIfr',
    'tatenda_tiktok', 'https://www.tiktok.com/@tatmansinghmaxhal?_r=1&_t=ZS-9BttAQ8yBV6'
  );
BEGIN
  SELECT value, workspace_revision INTO v_old, v_old_rev
  FROM public.workspace_settings
  WHERE key = 'founders'
  FOR UPDATE;

  IF FOUND THEN
    v_new := v_defaults || v_old;
    UPDATE public.workspace_settings
    SET value = v_new,
        updated_at = now()
    WHERE key = 'founders'
    RETURNING value, workspace_revision INTO v_new, v_new_rev;

    INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
    VALUES (
      NULL,
      'founders_contact_updated',
      'workspace_settings',
      'founders',
      jsonb_build_object('value', v_old, 'workspace_revision', v_old_rev),
      jsonb_build_object('value', v_new, 'workspace_revision', v_new_rev)
    );
  ELSE
    INSERT INTO public.workspace_settings (key, value, workspace_revision)
    VALUES ('founders', v_defaults, 1);
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
