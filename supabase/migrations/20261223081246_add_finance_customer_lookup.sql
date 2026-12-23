-- Finance-only customer lookup: no new grants on profiles and no contact details.
CREATE OR REPLACE FUNCTION public.workspace_finance_customers(
  p_query text DEFAULT '', p_linked_ids uuid[] DEFAULT ARRAY[]::uuid[]
)
RETURNS TABLE (id uuid, full_name text, student_code text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
  WITH lookup AS (SELECT left(btrim(coalesce(p_query, '')), 100) AS term)
  SELECT p.id, p.full_name, p.student_code
  FROM public.profiles p CROSS JOIN lookup q
  WHERE (SELECT auth.uid()) IS NOT NULL
    AND private.workspace_can('finance')
    AND CASE WHEN cardinality(p_linked_ids) > 0 THEN
      p.id = ANY(p_linked_ids[1:100]) AND (
        EXISTS (SELECT 1 FROM public.invoices i WHERE i.student_id = p.id)
        OR EXISTS (SELECT 1 FROM public.quotes i WHERE i.student_id = p.id)
      )
    ELSE
      p.role = 'student' AND NOT coalesce(p.is_suspended, false)
      AND (q.term = ''
        OR strpos(lower(p.full_name), lower(q.term)) > 0
        OR strpos(lower(p.student_code), lower(q.term)) > 0
        OR p.id::text = lower(q.term))
    END
  ORDER BY p.full_name NULLS LAST, p.student_code NULLS LAST, p.id
  LIMIT CASE WHEN cardinality(p_linked_ids) > 0 THEN 100 ELSE 30 END;
$function$;
REVOKE ALL ON FUNCTION public.workspace_finance_customers(text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.workspace_finance_customers(text, uuid[]) TO authenticated;
