-- Applied to Supabase project ocknwfcojeltedzgdbxv as migration 20261205220159
-- Allow 'address' in workspace_save_setting('business', ...) and seed the partnership's physical address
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
$function$;

REVOKE ALL ON FUNCTION public.workspace_save_setting(text, jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_save_setting(text, jsonb, integer) TO authenticated;

-- Update live workspace_settings.business with the official physical address
UPDATE public.workspace_settings
SET
  value = jsonb_set(
    COALESCE(value, '{}'::jsonb),
    '{address}',
    to_jsonb('55 Beeston Avenue, Mandara Harare Zimbabwe'::text),
    true
  ),
  updated_at = now()
WHERE key = 'business';

NOTIFY pgrst, 'reload schema';
