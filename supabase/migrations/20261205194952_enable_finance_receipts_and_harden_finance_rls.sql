-- Applied to Supabase project ocknwfcojeltedzgdbxv as migration 20261205194952
-- 1. Extend workspace_save_record to support audited manual receipt verification ('receipts')
CREATE OR REPLACE FUNCTION public.workspace_save_record(
  p_entity text,
  p_record_id uuid,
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
  v_table text;
  v_permission text;
  v_allowed text[];
  v_key text;
  v_values jsonb := p_values;
  v_columns text;
  v_select_values text;
  v_assignments text;
  v_before jsonb;
  v_after jsonb;
  v_action text;
BEGIN
  IF p_values IS NULL OR jsonb_typeof(p_values) <> 'object' THEN
    RAISE EXCEPTION 'Record values must be a JSON object' USING ERRCODE = '22023';
  END IF;
  CASE p_entity
    WHEN 'services' THEN
      v_table := 'services'; v_permission := 'services';
      v_allowed := ARRAY['slug','title','category','description','learning_purpose','inclusions','exclusions','format','prerequisites','turnaround_placeholder','price_placeholder','currency','is_active','sort_order'];
    WHEN 'policies' THEN
      v_table := 'policies'; v_permission := 'content';
      v_allowed := ARRAY['type','version','title','content','effective_date','is_active'];
    WHEN 'content' THEN
      v_table := 'content_posts'; v_permission := 'content';
      v_allowed := ARRAY['slug','title','excerpt','body','status'];
    WHEN 'faqs' THEN
      v_table := 'faqs'; v_permission := 'content';
      v_allowed := ARRAY['question','answer','category','sort_order','is_active'];
    WHEN 'testimonials' THEN
      v_table := 'testimonials'; v_permission := 'content';
      v_allowed := ARRAY['name','role','quote','is_active'];
    WHEN 'decisions' THEN
      v_table := 'workspace_decisions'; v_permission := 'governance';
      v_allowed := ARRAY['title','description','decision_text','responsible_party','required_approvals','workflow_state'];
    WHEN 'invoices' THEN
      v_table := 'invoices'; v_permission := 'finance';
      v_allowed := ARRAY['invoice_no','student_id','amount','currency','due_date','status'];
    WHEN 'quotes' THEN
      v_table := 'quotes'; v_permission := 'finance';
      v_allowed := ARRAY['quote_no','student_id','amount','currency','validity_until','status'];
    WHEN 'expenses' THEN
      v_table := 'expenses'; v_permission := 'finance';
      v_allowed := ARRAY['expense_no','expense_date','category','description','amount','currency','paid_from','status'];
    WHEN 'receipts' THEN
      v_table := 'receipts'; v_permission := 'finance';
      v_allowed := ARRAY['receipt_no','invoice_id','amount','currency','method','transaction_reference','payment_date','status'];
    ELSE
      RAISE EXCEPTION 'Record type is not editable through this interface' USING ERRCODE = '22023';
  END CASE;

  IF NOT private.workspace_can(v_permission) THEN
    RAISE EXCEPTION 'Management permission required' USING ERRCODE = '42501';
  END IF;

  FOR v_key IN SELECT jsonb_object_keys(p_values) LOOP
    IF NOT (v_key = ANY(v_allowed)) THEN
      RAISE EXCEPTION 'Unknown record field' USING ERRCODE = '22023';
    END IF;
  END LOOP;

  IF p_entity = 'services' AND (
       length(trim(coalesce(p_values->>'slug',''))) < 1 OR length(trim(coalesce(p_values->>'title',''))) < 1
       OR length(trim(coalesce(p_values->>'category',''))) < 1 OR length(trim(coalesce(p_values->>'learning_purpose',''))) < 1
       OR length(trim(coalesce(p_values->>'inclusions',''))) < 1 OR length(trim(coalesce(p_values->>'exclusions',''))) < 1
     ) THEN
    RAISE EXCEPTION 'Required service fields are missing' USING ERRCODE = '22023';
  ELSIF p_entity = 'policies' AND (
       length(trim(coalesce(p_values->>'type',''))) < 1 OR length(trim(coalesce(p_values->>'version',''))) < 1
       OR length(trim(coalesce(p_values->>'title',''))) < 1 OR length(trim(coalesce(p_values->>'content',''))) < 1
     ) THEN
    RAISE EXCEPTION 'Required policy fields are missing' USING ERRCODE = '22023';
  ELSIF p_entity = 'content' AND (
       length(trim(coalesce(p_values->>'slug',''))) < 1 OR length(trim(coalesce(p_values->>'title',''))) < 1
       OR length(trim(coalesce(p_values->>'body',''))) < 1
       OR coalesce(p_values->>'status','') NOT IN ('draft','review','approved','published','archived')
     ) THEN
    RAISE EXCEPTION 'Required content fields or status are invalid' USING ERRCODE = '22023';
  ELSIF p_entity = 'faqs' AND (length(trim(coalesce(p_values->>'question',''))) < 1 OR length(trim(coalesce(p_values->>'answer',''))) < 1) THEN
    RAISE EXCEPTION 'Question and answer are required' USING ERRCODE = '22023';
  ELSIF p_entity = 'testimonials' AND (length(trim(coalesce(p_values->>'name',''))) < 1 OR length(trim(coalesce(p_values->>'quote',''))) < 1) THEN
    RAISE EXCEPTION 'Testimonial name and quote are required' USING ERRCODE = '22023';
  ELSIF p_entity = 'decisions' AND (
       length(trim(coalesce(p_values->>'title',''))) < 1 OR length(trim(coalesce(p_values->>'description',''))) < 1
       OR length(trim(coalesce(p_values->>'decision_text',''))) < 1 OR length(trim(coalesce(p_values->>'responsible_party',''))) < 1
       OR coalesce(p_values->>'workflow_state','') NOT IN ('pending','in_review','blocked')
       OR coalesce(p_values->>'required_approvals','') !~ '^[12]$'
     ) THEN
    RAISE EXCEPTION 'Required decision fields or workflow state are invalid' USING ERRCODE = '22023';
  ELSIF p_entity = 'invoices' AND (
       length(trim(coalesce(p_values->>'invoice_no',''))) < 1 OR length(trim(coalesce(p_values->>'currency',''))) < 1
       OR coalesce(p_values->>'status','') NOT IN ('draft','sent','paid','overdue','cancelled')
     ) THEN
    RAISE EXCEPTION 'Invoice number, currency, or status is invalid' USING ERRCODE = '22023';
  ELSIF p_entity = 'quotes' AND (
       length(trim(coalesce(p_values->>'quote_no',''))) < 1 OR length(trim(coalesce(p_values->>'currency',''))) < 1
       OR coalesce(p_values->>'status','') NOT IN ('draft','sent','cancelled')
     ) THEN
    RAISE EXCEPTION 'Quote number, currency, or status is invalid' USING ERRCODE = '22023';
  ELSIF p_entity = 'expenses' AND (
       length(trim(coalesce(p_values->>'expense_no',''))) < 1 OR length(trim(coalesce(p_values->>'category',''))) < 1
       OR length(trim(coalesce(p_values->>'description',''))) < 1 OR length(trim(coalesce(p_values->>'currency',''))) < 1
       OR coalesce(p_values->>'status','') NOT IN ('pending','approved','paid','rejected')
     ) THEN
    RAISE EXCEPTION 'Required expense fields or status are invalid' USING ERRCODE = '22023';
  ELSIF p_entity = 'receipts' AND (
       length(trim(coalesce(p_values->>'receipt_no',''))) < 1 OR length(trim(coalesce(p_values->>'currency',''))) < 1
       OR coalesce(p_values->>'status','') NOT IN ('pending','verified','rejected','cancelled')
     ) THEN
    RAISE EXCEPTION 'Receipt number, currency, or status is invalid' USING ERRCODE = '22023';
  END IF;

  IF p_entity IN ('invoices','quotes') AND v_values->>'student_id' = '' THEN
    v_values := jsonb_set(v_values, '{student_id}', 'null'::jsonb, true);
  END IF;
  IF p_entity = 'receipts' THEN
    IF v_values->>'invoice_id' = '' THEN
      v_values := jsonb_set(v_values, '{invoice_id}', 'null'::jsonb, true);
    END IF;
    IF v_values->>'payment_date' = '' THEN
      v_values := jsonb_set(v_values, '{payment_date}', 'null'::jsonb, true);
    END IF;
    IF v_values->>'method' = '' THEN
      v_values := jsonb_set(v_values, '{method}', 'null'::jsonb, true);
    END IF;
    IF v_values->>'transaction_reference' = '' THEN
      v_values := jsonb_set(v_values, '{transaction_reference}', 'null'::jsonb, true);
    END IF;
    IF coalesce(v_values->>'amount','') <> '' AND (v_values->>'amount')::numeric < 0 THEN
      RAISE EXCEPTION 'Receipt amount cannot be negative' USING ERRCODE = '22023';
    END IF;
    IF v_values->>'status' = 'verified' THEN
      v_values := v_values || jsonb_build_object('verified_by', v_actor, 'verified_at', now());
    ELSE
      v_values := v_values || jsonb_build_object('verified_by', null, 'verified_at', null);
    END IF;
  END IF;

  IF p_entity = 'policies' AND v_values->>'effective_date' = '' THEN
    v_values := jsonb_set(v_values, '{effective_date}', 'null'::jsonb, true);
  ELSIF p_entity = 'invoices' AND v_values->>'due_date' = '' THEN
    v_values := jsonb_set(v_values, '{due_date}', 'null'::jsonb, true);
  ELSIF p_entity = 'quotes' AND v_values->>'validity_until' = '' THEN
    v_values := jsonb_set(v_values, '{validity_until}', 'null'::jsonb, true);
  ELSIF p_entity = 'expenses' AND v_values->>'expense_date' = '' THEN
    v_values := jsonb_set(v_values, '{expense_date}', 'null'::jsonb, true);
  END IF;
  IF p_entity IN ('invoices','quotes','expenses','receipts') AND v_values->>'amount' = '' THEN
    v_values := jsonb_set(v_values, '{amount}', 'null'::jsonb, true);
  END IF;
  IF p_entity IN ('services','faqs') AND v_values->>'sort_order' = '' THEN
    v_values := jsonb_set(v_values, '{sort_order}', 'null'::jsonb, true);
  END IF;

  IF p_record_id IS NULL THEN
    IF p_expected_revision IS DISTINCT FROM 0 THEN
      RAISE EXCEPTION 'New records must start at revision zero' USING ERRCODE = '22023';
    END IF;
    IF p_entity = 'decisions' THEN
      v_values := v_values || jsonb_build_object('created_by', v_actor);
    ELSIF p_entity = 'testimonials' THEN
      v_values := v_values || jsonb_build_object('is_placeholder', false);
    END IF;
    SELECT string_agg(format('%I', key), ', ' ORDER BY key),
           string_agg(format('r.%I', key), ', ' ORDER BY key)
    INTO v_columns, v_select_values
    FROM jsonb_object_keys(v_values) AS fields(key);
    IF v_columns IS NULL THEN
      RAISE EXCEPTION 'No record fields were supplied' USING ERRCODE = '22023';
    END IF;
    EXECUTE format(
      'INSERT INTO public.%I AS t (%s, workspace_revision) SELECT %s, 1 FROM jsonb_populate_record(NULL::public.%I, $1) AS r RETURNING to_jsonb(t)',
      v_table, v_columns, v_select_values, v_table
    ) INTO v_after USING v_values;
    v_action := 'record_created';
  ELSE
    IF p_expected_revision IS NULL OR p_expected_revision < 1 THEN
      RAISE EXCEPTION 'Invalid record revision' USING ERRCODE = '22023';
    END IF;
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I AS t WHERE t.id = $1 FOR UPDATE', v_table)
      INTO v_before USING p_record_id;
    IF v_before IS NULL THEN
      RAISE EXCEPTION 'Record not found' USING ERRCODE = 'P0002';
    END IF;
    IF (v_before->>'workspace_revision')::integer <> p_expected_revision THEN
      RAISE EXCEPTION 'Record changed; refresh before saving' USING ERRCODE = '40001';
    END IF;
    SELECT string_agg(format('%I = r.%I', key, key), ', ' ORDER BY key)
    INTO v_assignments
    FROM jsonb_object_keys(v_values) AS fields(key);
    IF v_assignments IS NULL THEN
      RAISE EXCEPTION 'No record fields were supplied' USING ERRCODE = '22023';
    END IF;
    EXECUTE format(
      'UPDATE public.%I AS t SET %s, workspace_revision = t.workspace_revision + 1 FROM jsonb_populate_record(NULL::public.%I, $1) AS r WHERE t.id = $2 AND t.workspace_revision = $3 RETURNING to_jsonb(t)',
      v_table, v_assignments, v_table
    ) INTO v_after USING v_values, p_record_id, p_expected_revision;
    IF v_after IS NULL THEN
      RAISE EXCEPTION 'Record changed; refresh before saving' USING ERRCODE = '40001';
    END IF;
    v_action := 'record_updated';
  END IF;

  INSERT INTO public.workspace_history (actor_id, action, entity, record_id, before_value, after_value)
  VALUES (v_actor, v_action, p_entity, v_after->>'id', v_before, v_after);
  RETURN v_after;
END;
$function$;

REVOKE ALL ON FUNCTION public.workspace_save_record(text, uuid, jsonb, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_save_record(text, uuid, jsonb, integer) TO authenticated;

-- 2. Tighten legacy finance table RLS policies so suspended accounts are blocked immediately
DROP POLICY IF EXISTS "finance all expenses" ON public.expenses;
DROP POLICY IF EXISTS "finance read invoices" ON public.invoices;
DROP POLICY IF EXISTS "finance all quotes" ON public.quotes;
DROP POLICY IF EXISTS "finance all receipts" ON public.receipts;

CREATE POLICY "finance_active_read_expenses"
  ON public.expenses FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('finance','admin','owner')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

CREATE POLICY "finance_active_read_invoices"
  ON public.invoices FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('finance','admin','owner')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

CREATE POLICY "finance_active_read_quotes"
  ON public.quotes FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('finance','admin','owner')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

CREATE POLICY "finance_active_read_receipts"
  ON public.receipts FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('finance','admin','owner')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

UPDATE public.workspace_role_permissions
SET enabled = true
WHERE role::text = 'finance' AND permission = 'finance' AND enabled IS DISTINCT FROM true;

NOTIFY pgrst, 'reload schema';
