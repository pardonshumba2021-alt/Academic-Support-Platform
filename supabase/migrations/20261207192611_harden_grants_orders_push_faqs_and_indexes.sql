-- 1. Fix Web Push subscription UPSERT (42501 permission denied on conflict update).
--    Existing RLS policy "own push subscriptions" enforces auth.uid() = user_id on USING & WITH CHECK.
GRANT UPDATE (user_id, endpoint, p256dh, auth, device_label)
  ON public.push_subscriptions
  TO authenticated;

-- 2. Close direct client UPDATE on public.orders (prevents students/tutors from tampering with
--    status, assigned_to, integrity_flag, student_id, or delivery_notes via PostgREST).
--    All authorized staff order updates use SECURITY DEFINER RPCs (workspace_update_order / workspace_save_record).
REVOKE UPDATE ON public.orders FROM authenticated, anon;
DROP POLICY IF EXISTS "student update own orders" ON public.orders;
DROP POLICY IF EXISTS "tutor update assigned" ON public.orders;

--    Also harden orders_assign_code_and_snapshot() BEFORE INSERT so non-staff callers cannot
--    inject pre-completed status, arbitrary assigned_to, integrity_flag, or another student_id.
CREATE OR REPLACE FUNCTION public.orders_assign_code_and_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
DECLARE
  v_yr text;
  v_n bigint;
  v_prof record;
  v_norm_wa text;
  v_uid uuid := (SELECT auth.uid());
  v_caller_role text;
  v_is_staff boolean := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF v_uid IS NOT NULL THEN
      SELECT role::text INTO v_caller_role
      FROM public.profiles
      WHERE id = v_uid AND NOT COALESCE(is_suspended, false);
      v_is_staff := COALESCE(v_caller_role IN ('owner', 'admin'), false)
        OR private.workspace_can('operations');
      IF NOT v_is_staff THEN
        NEW.student_id := v_uid;
        NEW.status := 'submitted'::public.order_status;
        NEW.assigned_to := NULL;
        NEW.integrity_flag := false;
        NEW.delivery_notes := NULL;
      END IF;
    END IF;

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
$function$;

-- 3. Close direct unvalidated INSERT on public.enquiries (all legitimate submissions go
--    through SECURITY DEFINER RPCs submit_public_enquiry() and workspace_create_enquiry()).
REVOKE INSERT ON public.enquiries FROM anon, authenticated;
DROP POLICY IF EXISTS "public insert enquiries" ON public.enquiries;

-- 4. Remove unnecessary anon SELECT table grant on public.profiles (defense-in-depth).
REVOKE SELECT ON public.profiles FROM anon;

-- 5. Lock search_path on legacy trigger functions (eliminates mutable search_path warnings).
ALTER FUNCTION public.audit_trigger() SET search_path TO '';
ALTER FUNCTION public.check_journal_balanced() SET search_path TO '';
ALTER FUNCTION public.handle_updated_at() SET search_path TO '';

-- 6. Revoke direct PUBLIC/anon EXECUTE on trigger-only functions.
REVOKE EXECUTE ON FUNCTION public.order_files_before_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.orders_assign_code_and_snapshot() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.payment_submissions_before_write() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.profiles_assign_student_code() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assign_asset_code() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.assign_employee_code() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.audit_trigger() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.check_journal_balanced() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_updated_at() FROM PUBLIC, anon, authenticated;

-- 7. Add high-value missing foreign-key indexes on core operational & financial tables.
CREATE INDEX IF NOT EXISTS idx_orders_student_id ON public.orders (student_id);
CREATE INDEX IF NOT EXISTS idx_orders_assigned_to ON public.orders (assigned_to);
CREATE INDEX IF NOT EXISTS idx_orders_service_id ON public.orders (service_id);
CREATE INDEX IF NOT EXISTS idx_invoices_student_id ON public.invoices (student_id);
CREATE INDEX IF NOT EXISTS idx_invoices_order_id ON public.invoices (order_id);
CREATE INDEX IF NOT EXISTS idx_quotes_student_id ON public.quotes (student_id);
CREATE INDEX IF NOT EXISTS idx_quotes_order_id ON public.quotes (order_id);
CREATE INDEX IF NOT EXISTS idx_receipts_invoice_id ON public.receipts (invoice_id);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_order_id ON public.payment_submissions (order_id);
CREATE INDEX IF NOT EXISTS idx_payment_submissions_invoice_id ON public.payment_submissions (invoice_id);
CREATE INDEX IF NOT EXISTS idx_accounting_journal_lines_account_id ON public.accounting_journal_lines (account_id);
CREATE INDEX IF NOT EXISTS idx_accounting_reconciliations_account_id ON public.accounting_reconciliations (account_id);
CREATE INDEX IF NOT EXISTS idx_appointments_order_id ON public.appointments (order_id);
CREATE INDEX IF NOT EXISTS idx_appointments_enquiry_id ON public.appointments (enquiry_id);
CREATE INDEX IF NOT EXISTS idx_messages_order_id ON public.messages (order_id);
CREATE INDEX IF NOT EXISTS idx_complaints_order_id ON public.complaints (order_id);
CREATE INDEX IF NOT EXISTS idx_reviews_order_id ON public.reviews (order_id);
CREATE INDEX IF NOT EXISTS idx_time_logs_tutor_id ON public.time_logs (tutor_id);
CREATE INDEX IF NOT EXISTS idx_time_logs_order_id ON public.time_logs (order_id);

-- 8. Clean raw legacy [CONFIRM] / [PLACEHOLDER] tags & contradictory payment note in active public FAQs.
UPDATE public.faqs
SET answer = 'Tutoring and subject coaching, research and methodology guidance, statistics and data analysis instruction, academic writing instruction, proofreading and editing within institutional rules, citation and referencing guidance, study skills, research topic/proposal guidance, and O/A Level project guidance. View the complete active list on our Services page.'
WHERE id = '7899a92a-4629-4fb7-9752-f1acf441be1b'
  AND answer ILIKE '%[CONFIRM]%';

UPDATE public.faqs
SET answer = 'Every engagement is quoted in writing after our team reviews your learning goals and scope — no fixed price is charged upfront. Written quotes remain valid for 14 days.'
WHERE id = 'd35a76a6-05f5-4636-9877-9805999ebd34'
  AND answer ILIKE '%[PLACEHOLDER%';

UPDATE public.faqs
SET answer = 'Payments are accepted via manual reference only after you receive a written quote and official invoice. Accepted channels include POSB Bank Transfer (USD and ZWG/ZiG), EcoCash, InnBucks, OneMoney, and approved international transfers (USD, ZWG/ZiG, ZAR, EUR, GBP). Use your invoice number as your payment reference, then share proof of payment via WhatsApp or email for verification and an official receipt.'
WHERE id = 'e660e9bd-ac5e-4d37-b984-ffc5f25fb419'
  AND answer ILIKE '%[CONFIRM]%';
