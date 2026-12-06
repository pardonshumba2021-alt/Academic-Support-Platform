-- Applied to Supabase project ocknwfcojeltedzgdbxv as migrations:
--   20261205230538_enable_multicurrency_fx_and_integrated_ledger
--   20261205230617_fix_workspace_save_record_after_value
-- See live PostgreSQL definitions verified via rolled-back smoke test (6/6 PASS).

-- 1. Multi-currency & sub-ledger linkage columns on accounting_journals
ALTER TABLE public.accounting_journals
  ADD COLUMN IF NOT EXISTS reporting_currency text,
  ADD COLUMN IF NOT EXISTS exchange_rate numeric(20,8) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS fx_rate_quote text NOT NULL DEFAULT 'tx_per_reporting',
  ADD COLUMN IF NOT EXISTS fx_rate_source text,
  ADD COLUMN IF NOT EXISTS fx_rate_date date,
  ADD COLUMN IF NOT EXISTS fx_rate_reference text,
  ADD COLUMN IF NOT EXISTS source_entity text,
  ADD COLUMN IF NOT EXISTS source_record_id uuid;

ALTER TABLE public.accounting_journals
  DROP CONSTRAINT IF EXISTS accounting_journals_exchange_rate_check,
  ADD CONSTRAINT accounting_journals_exchange_rate_check CHECK (exchange_rate > 0),
  DROP CONSTRAINT IF EXISTS accounting_journals_fx_rate_quote_check,
  ADD CONSTRAINT accounting_journals_fx_rate_quote_check CHECK (fx_rate_quote IN ('tx_per_reporting','reporting_per_tx')),
  DROP CONSTRAINT IF EXISTS accounting_journals_source_entity_check,
  ADD CONSTRAINT accounting_journals_source_entity_check CHECK (
    source_entity IS NULL OR source_entity IN ('invoice','receipt','expense','quote','reconciliation','manual')
  );

DROP INDEX IF EXISTS accounting_journals_unique_active_source;
CREATE UNIQUE INDEX accounting_journals_unique_active_source
  ON public.accounting_journals (source_entity, source_record_id)
  WHERE source_entity IS NOT NULL
    AND source_record_id IS NOT NULL
    AND status <> 'cancelled'
    AND reversal_of IS NULL;

-- 2. Original transaction-currency columns on accounting_journal_lines
ALTER TABLE public.accounting_journal_lines
  ADD COLUMN IF NOT EXISTS tx_debit numeric(20,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tx_credit numeric(20,6) NOT NULL DEFAULT 0;

ALTER TABLE public.accounting_journal_lines
  DROP CONSTRAINT IF EXISTS accounting_journal_lines_tx_debit_check,
  ADD CONSTRAINT accounting_journal_lines_tx_debit_check CHECK (tx_debit >= 0),
  DROP CONSTRAINT IF EXISTS accounting_journal_lines_tx_credit_check,
  ADD CONSTRAINT accounting_journal_lines_tx_credit_check CHECK (tx_credit >= 0);

UPDATE public.accounting_journal_lines
SET tx_debit = debit, tx_credit = credit
WHERE tx_debit = 0 AND tx_credit = 0 AND (debit > 0 OR credit > 0);

-- 3. Connect sub-ledger tables to Chart of Accounts & Journals
ALTER TABLE public.invoices
  ADD COLUMN IF NOT EXISTS debit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS credit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS journal_id uuid REFERENCES public.accounting_journals(id);

ALTER TABLE public.receipts
  ADD COLUMN IF NOT EXISTS debit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS credit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS journal_id uuid REFERENCES public.accounting_journals(id);

ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS debit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS credit_account_id uuid REFERENCES public.accounting_accounts(id),
  ADD COLUMN IF NOT EXISTS journal_id uuid REFERENCES public.accounting_journals(id);

-- 4. Bank & mobile-wallet statement reconciliations table (RLS protected)
CREATE TABLE IF NOT EXISTS public.accounting_reconciliations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounting_accounts(id),
  statement_date date NOT NULL,
  statement_currency text NOT NULL CHECK (statement_currency ~ '^[A-Z]{3}$'),
  statement_balance numeric(20,6) NOT NULL,
  fx_rate_used numeric(20,8) NOT NULL DEFAULT 1 CHECK (fx_rate_used > 0),
  fx_rate_quote text NOT NULL DEFAULT 'tx_per_reporting' CHECK (fx_rate_quote IN ('tx_per_reporting','reporting_per_tx')),
  fx_rate_source text,
  statement_balance_reporting numeric(20,6) NOT NULL,
  outstanding_deposits numeric(20,6) NOT NULL DEFAULT 0,
  outstanding_payments numeric(20,6) NOT NULL DEFAULT 0,
  adjusted_statement_reporting numeric(20,6) NOT NULL,
  ledger_balance_reporting numeric(20,6) NOT NULL,
  difference numeric(20,6) NOT NULL,
  reference_note text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','reconciled')),
  prepared_by uuid NOT NULL REFERENCES auth.users(id),
  approved_by uuid REFERENCES auth.users(id),
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.accounting_reconciliations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS accounting_reconciliations_staff_select ON public.accounting_reconciliations;
CREATE POLICY accounting_reconciliations_staff_select
  ON public.accounting_reconciliations
  FOR SELECT TO authenticated
  USING (public.accounting_active_staff());

REVOKE INSERT, UPDATE, DELETE ON public.accounting_reconciliations FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.accounting_reconciliations TO authenticated;

-- 5. Helper: translate positive amount to reporting currency rounded half-up
CREATE OR REPLACE FUNCTION private.accounting_translate_amount(
  p_amount numeric, p_tx_currency text, p_rep_currency text, p_rate numeric, p_quote text, p_precision integer
)
RETURNS numeric LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
BEGIN
  IF p_amount IS NULL OR p_amount = 0 THEN RETURN 0; END IF;
  IF upper(p_tx_currency) = upper(p_rep_currency) THEN RETURN round(p_amount, p_precision); END IF;
  IF p_quote = 'reporting_per_tx' THEN RETURN round(p_amount * p_rate, p_precision);
  ELSE RETURN round(p_amount / p_rate, p_precision); END IF;
END;
$$;

-- 6. Upgrade prepare_accounting_journal for IAS 21 FX + automatic rounding adjustments line
CREATE OR REPLACE FUNCTION public.prepare_accounting_journal(p_entry jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid()); v_role text; v_cfg public.accounting_configuration;
  v_journal_id uuid; v_journal_no text; v_date date; v_currency text; v_rep_currency text;
  v_prec integer; v_is_fx boolean; v_rate numeric(20,8) := 1; v_quote text := 'tx_per_reporting';
  v_fx_source text; v_fx_date date; v_fx_ref text; v_source_entity text; v_source_id uuid;
  v_rounding_acct uuid; v_line jsonb; v_i integer := 0; v_line_count integer := 0;
  v_tx_debit numeric := 0; v_tx_credit numeric := 0; v_base_debit numeric := 0; v_base_credit numeric := 0;
  v_d numeric; v_c numeric; v_bd numeric; v_bc numeric; v_diff numeric; v_tol numeric; v_account uuid;
BEGIN
  SELECT p.role::text INTO v_role FROM public.profiles p WHERE p.id = v_uid AND NOT COALESCE(p.is_suspended, false);
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  IF v_uid IS NULL OR v_role IS NULL OR v_role NOT IN (v_cfg.preparer_role, 'owner') THEN
    RAISE EXCEPTION 'Your active profile is not authorised to prepare journals';
  END IF;
  IF v_cfg.reporting_currency IS NULL THEN RAISE EXCEPTION 'Set and save your reporting currency before preparing journals'; END IF;
  v_rep_currency := upper(v_cfg.reporting_currency);
  v_prec := COALESCE(v_cfg.currency_precision, 2);
  IF jsonb_typeof(p_entry->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(p_entry->'lines') NOT BETWEEN 2 AND 100 THEN
    RAISE EXCEPTION 'A journal must contain between 2 and 100 complete lines';
  END IF;
  v_line_count := jsonb_array_length(p_entry->'lines');
  v_date := (p_entry->>'entry_date')::date;
  IF v_date IS NULL THEN RAISE EXCEPTION 'Enter a valid journal entry date'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('accounting-period:' || date_trunc('month', v_date)::date::text, 0));
  v_currency := upper(trim(coalesce(p_entry->>'currency', '')));
  IF v_currency !~ '^[A-Z]{3}$' THEN RAISE EXCEPTION 'Enter a valid three-letter ISO transaction currency'; END IF;
  IF cardinality(v_cfg.transaction_currencies) > 0 AND NOT (v_currency = ANY(v_cfg.transaction_currencies)) THEN
    RAISE EXCEPTION 'Currency % is not in your approved transaction currencies (%)', v_currency, array_to_string(v_cfg.transaction_currencies, ', ');
  END IF;
  IF length(trim(coalesce(p_entry->>'narration', ''))) NOT BETWEEN 3 AND 1000 THEN
    RAISE EXCEPTION 'A meaningful journal narration (3–1000 characters) is required';
  END IF;
  IF EXISTS (SELECT 1 FROM public.accounting_periods ap WHERE ap.period_start = date_trunc('month', v_date)::date AND ap.is_closed) THEN
    RAISE EXCEPTION 'This accounting period is closed';
  END IF;

  v_is_fx := (v_currency <> v_rep_currency);
  IF v_is_fx THEN
    v_quote := COALESCE(NULLIF(trim(coalesce(p_entry->>'fx_rate_quote', '')), ''), 'tx_per_reporting');
    IF v_quote NOT IN ('tx_per_reporting', 'reporting_per_tx') THEN RAISE EXCEPTION 'Invalid FX rate direction'; END IF;
    v_rate := NULLIF(trim(coalesce(p_entry->>'exchange_rate', '')), '')::numeric;
    IF v_rate IS NULL OR v_rate <= 0 THEN RAISE EXCEPTION 'Foreign-currency journals require a positive spot exchange rate (%)', v_currency; END IF;
    v_fx_source := trim(coalesce(p_entry->>'fx_rate_source', ''));
    IF length(v_fx_source) < 3 THEN RAISE EXCEPTION 'Foreign-currency journals require the exchange-rate source (e.g. RBZ daily interbank mid-rate)'; END IF;
    v_fx_date := COALESCE(NULLIF(trim(coalesce(p_entry->>'fx_rate_date', '')), '')::date, v_date);
    v_fx_ref := NULLIF(trim(coalesce(p_entry->>'fx_rate_reference', '')), '');
  ELSE
    v_rate := 1; v_quote := 'tx_per_reporting'; v_fx_source := NULL; v_fx_date := v_date; v_fx_ref := NULL;
  END IF;

  v_source_entity := NULLIF(trim(coalesce(p_entry->>'source_entity', '')), '');
  v_source_id := NULLIF(trim(coalesce(p_entry->>'source_record_id', '')), '')::uuid;

  FOR v_line IN SELECT value FROM jsonb_array_elements(p_entry->'lines') LOOP
    v_i := v_i + 1;
    v_account := NULLIF(trim(coalesce(v_line->>'account_id', '')), '')::uuid;
    IF v_account IS NULL THEN RAISE EXCEPTION 'Line % must select a reviewed, active account', v_i; END IF;
    v_d := COALESCE(NULLIF(trim(coalesce(v_line->>'debit', '')), '')::numeric, 0);
    v_c := COALESCE(NULLIF(trim(coalesce(v_line->>'credit', '')), '')::numeric, 0);
    IF v_d < 0 OR v_c < 0 OR NOT ((v_d > 0 AND v_c = 0) OR (v_c > 0 AND v_d = 0)) THEN
      RAISE EXCEPTION 'Line % must contain exactly one positive debit or credit', v_i;
    END IF;
    IF v_d > 99999999999999.999999 OR v_c > 99999999999999.999999 THEN RAISE EXCEPTION 'Journal amount exceeds supported precision'; END IF;
    IF round(v_d, v_prec) <> v_d OR round(v_c, v_prec) <> v_c THEN
      RAISE EXCEPTION 'Line % exceeds the approved % decimal places', v_i, v_prec;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.accounting_accounts a WHERE a.id = v_account AND a.is_active AND a.is_reviewed) THEN
      RAISE EXCEPTION 'Line % must reference an active, reviewed account on the Chart of Accounts', v_i;
    END IF;
    IF length(coalesce(v_line->>'memo', '')) > 500 THEN RAISE EXCEPTION 'Line % memo exceeds 500 characters', v_i; END IF;
    v_bd := private.accounting_translate_amount(v_d, v_currency, v_rep_currency, v_rate, v_quote, v_prec);
    v_bc := private.accounting_translate_amount(v_c, v_currency, v_rep_currency, v_rate, v_quote, v_prec);
    IF (v_d > 0 AND v_bd <= 0) OR (v_c > 0 AND v_bc <= 0) THEN
      RAISE EXCEPTION 'Line % translated amount rounds to 0.00 in %; verify the exchange rate and direction', v_i, v_rep_currency;
    END IF;
    v_tx_debit := v_tx_debit + v_d; v_tx_credit := v_tx_credit + v_c;
    v_base_debit := v_base_debit + v_bd; v_base_credit := v_base_credit + v_bc;
  END LOOP;

  IF v_tx_debit = 0 OR v_tx_debit <> v_tx_credit THEN
    RAISE EXCEPTION 'Journal is not balanced in %: total debits (%) must equal total credits (%)', v_currency, v_tx_debit, v_tx_credit;
  END IF;

  v_diff := v_base_debit - v_base_credit;
  IF v_diff <> 0 THEN
    v_tol := power(10::numeric, -v_prec) * GREATEST(2, v_line_count);
    IF abs(v_diff) > v_tol THEN
      RAISE EXCEPTION 'Translated % totals differ by % (exceeds rounding tolerance %)', v_rep_currency, v_diff, v_tol;
    END IF;
    v_rounding_acct := NULLIF(trim(coalesce(p_entry->>'rounding_account_id', '')), '')::uuid;
    IF v_rounding_acct IS NULL THEN
      SELECT id INTO v_rounding_acct FROM public.accounting_accounts
      WHERE is_active AND is_reviewed AND lower(account_name) LIKE '%rounding%' ORDER BY account_code LIMIT 1;
    END IF;
    IF v_rounding_acct IS NULL OR NOT EXISTS (SELECT 1 FROM public.accounting_accounts WHERE id = v_rounding_acct AND is_active AND is_reviewed) THEN
      RAISE EXCEPTION 'FX translation produced a minor rounding variance of % %. Add and activate a "Rounding Adjustments" account (e.g. code 6230) so debits strictly equal credits.', v_rep_currency, abs(v_diff);
    END IF;
  END IF;

  v_journal_no := 'JRN-' || to_char(v_date, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
  INSERT INTO public.accounting_journals (
    journal_no, entry_date, narration, currency, reporting_currency,
    exchange_rate, fx_rate_quote, fx_rate_source, fx_rate_date, fx_rate_reference,
    source_entity, source_record_id, status, prepared_by
  ) VALUES (
    v_journal_no, v_date, trim(p_entry->>'narration'), v_currency, v_rep_currency,
    v_rate, v_quote, v_fx_source, v_fx_date, v_fx_ref,
    v_source_entity, v_source_id, 'draft', v_uid
  ) RETURNING id INTO v_journal_id;

  v_i := 0;
  FOR v_line IN SELECT value FROM jsonb_array_elements(p_entry->'lines') LOOP
    v_i := v_i + 1;
    v_d := COALESCE(NULLIF(trim(coalesce(v_line->>'debit', '')), '')::numeric, 0);
    v_c := COALESCE(NULLIF(trim(coalesce(v_line->>'credit', '')), '')::numeric, 0);
    v_bd := private.accounting_translate_amount(v_d, v_currency, v_rep_currency, v_rate, v_quote, v_prec);
    v_bc := private.accounting_translate_amount(v_c, v_currency, v_rep_currency, v_rate, v_quote, v_prec);
    INSERT INTO public.accounting_journal_lines (journal_id, line_no, account_id, debit, credit, tx_debit, tx_credit, memo)
    VALUES (v_journal_id, v_i, (v_line->>'account_id')::uuid, v_bd, v_bc, v_d, v_c, coalesce(v_line->>'memo', ''));
  END LOOP;

  IF v_diff <> 0 THEN
    v_i := v_i + 1;
    INSERT INTO public.accounting_journal_lines (journal_id, line_no, account_id, debit, credit, tx_debit, tx_credit, memo)
    VALUES (
      v_journal_id, v_i, v_rounding_acct,
      CASE WHEN v_diff < 0 THEN abs(v_diff) ELSE 0 END,
      CASE WHEN v_diff > 0 THEN abs(v_diff) ELSE 0 END,
      0, 0, 'IAS 21 half-up FX translation rounding adjustment (' || v_currency || ' -> ' || v_rep_currency || ')'
    );
  END IF;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'journal_prepared', 'accounting_journal', v_journal_id::text,
    jsonb_build_object('journal_no', v_journal_no, 'currency', v_currency, 'reporting_currency', v_rep_currency, 'exchange_rate', v_rate, 'fx_rate_quote', v_quote, 'fx_rate_source', v_fx_source, 'fx_rate_date', v_fx_date, 'tx_total', v_tx_debit, 'reporting_total', GREATEST(v_base_debit, v_base_credit), 'rounding_variance', v_diff, 'source_entity', v_source_entity, 'source_record_id', v_source_id, 'line_count', v_i));
  RETURN v_journal_id;
END;
$$;
REVOKE ALL ON FUNCTION public.prepare_accounting_journal(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_accounting_journal(jsonb) TO authenticated;

-- 7. cancel_accounting_journal unlinks sub-ledger documents
CREATE OR REPLACE FUNCTION public.cancel_accounting_journal(p_journal_id uuid, p_reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off AS $$
DECLARE v_uid uuid := (SELECT auth.uid()); v_j public.accounting_journals;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)) THEN
    RAISE EXCEPTION 'Only an active owner may cancel a draft or approved journal';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'Provide a meaningful cancellation reason (min 10 characters)'; END IF;
  SELECT * INTO v_j FROM public.accounting_journals WHERE id = p_journal_id FOR UPDATE;
  IF NOT FOUND OR v_j.status NOT IN ('draft', 'approved') THEN
    RAISE EXCEPTION 'Only an unposted journal can be cancelled; posted journals require a linked reversal';
  END IF;
  UPDATE public.accounting_journals SET status = 'cancelled', cancellation_note = trim(p_reason) WHERE id = p_journal_id;
  IF v_j.source_entity = 'invoice' AND v_j.source_record_id IS NOT NULL THEN
    UPDATE public.invoices SET journal_id = NULL WHERE id = v_j.source_record_id AND journal_id = p_journal_id;
  ELSIF v_j.source_entity = 'receipt' AND v_j.source_record_id IS NOT NULL THEN
    UPDATE public.receipts SET journal_id = NULL WHERE id = v_j.source_record_id AND journal_id = p_journal_id;
  ELSIF v_j.source_entity = 'expense' AND v_j.source_record_id IS NOT NULL THEN
    UPDATE public.expenses SET journal_id = NULL WHERE id = v_j.source_record_id AND journal_id = p_journal_id;
  END IF;
  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, before_data, after_data)
  VALUES (v_uid, 'journal_cancelled', 'accounting_journal', p_journal_id::text, to_jsonb(v_j), jsonb_build_object('reason', trim(p_reason)));
END;
$$;
REVOKE ALL ON FUNCTION public.cancel_accounting_journal(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_accounting_journal(uuid, text) TO authenticated;

-- 8. prepare_accounting_reversal preserves FX metadata & tx_debit/tx_credit
CREATE OR REPLACE FUNCTION public.prepare_accounting_reversal(p_journal_id uuid, p_reversal_date date, p_reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off AS $$
DECLARE v_uid uuid := (SELECT auth.uid()); v_original public.accounting_journals; v_new_id uuid; v_cfg public.accounting_configuration;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)) THEN
    RAISE EXCEPTION 'Only an active owner may authorise a correction reversal';
  END IF;
  IF length(trim(coalesce(p_reason, ''))) < 10 THEN RAISE EXCEPTION 'Provide a meaningful correction reason (min 10 characters)'; END IF;
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  IF length(coalesce(v_cfg.correction_authority, '')) < 5 THEN RAISE EXCEPTION 'Record who may authorise corrections before preparing a reversal'; END IF;
  SELECT * INTO v_original FROM public.accounting_journals WHERE id = p_journal_id FOR UPDATE;
  IF NOT FOUND OR v_original.status <> 'posted' THEN RAISE EXCEPTION 'Only a posted journal can be reversed'; END IF;
  IF EXISTS (SELECT 1 FROM public.accounting_journals j WHERE j.reversal_of = p_journal_id) THEN RAISE EXCEPTION 'This posted journal already has a linked reversal'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('accounting-period:' || date_trunc('month', p_reversal_date)::date::text, 0));
  IF EXISTS (SELECT 1 FROM public.accounting_periods ap WHERE ap.period_start = date_trunc('month', p_reversal_date)::date AND ap.is_closed) THEN
    RAISE EXCEPTION 'The reversal date is in a closed accounting period';
  END IF;
  INSERT INTO public.accounting_journals (
    journal_no, entry_date, narration, currency, reporting_currency,
    exchange_rate, fx_rate_quote, fx_rate_source, fx_rate_date, fx_rate_reference,
    source_entity, source_record_id, status, reversal_of, prepared_by
  ) VALUES (
    'REV-' || to_char(p_reversal_date, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
    p_reversal_date, 'Reversal of ' || v_original.journal_no || ': ' || trim(p_reason),
    v_original.currency, COALESCE(v_original.reporting_currency, v_cfg.reporting_currency),
    v_original.exchange_rate, v_original.fx_rate_quote, v_original.fx_rate_source, v_original.fx_rate_date, v_original.fx_rate_reference,
    v_original.source_entity, v_original.source_record_id, 'draft', p_journal_id, v_uid
  ) RETURNING id INTO v_new_id;
  INSERT INTO public.accounting_journal_lines (journal_id, line_no, account_id, debit, credit, tx_debit, tx_credit, memo)
  SELECT v_new_id, l.line_no, l.account_id, l.credit, l.debit, l.tx_credit, l.tx_debit, 'Reversal of ' || v_original.journal_no
  FROM public.accounting_journal_lines l WHERE l.journal_id = p_journal_id ORDER BY l.line_no;
  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'journal_reversal_prepared', 'accounting_journal', v_new_id::text, jsonb_build_object('reversal_of', p_journal_id, 'original_journal_no', v_original.journal_no, 'reason', trim(p_reason)));
  RETURN v_new_id;
END;
$$;
REVOKE ALL ON FUNCTION public.prepare_accounting_reversal(uuid, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_accounting_reversal(uuid, date, text) TO authenticated;

-- 9. execute_accounting_journal authorises IAS 21 multi-currency posting
CREATE OR REPLACE FUNCTION public.execute_accounting_journal(p_journal_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' SET row_security = off AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid()); v_role text; v_cfg public.accounting_configuration;
  v_review public.accounting_professional_review; v_j public.accounting_journals;
  v_dr numeric; v_cr numeric; v_tx_dr numeric; v_tx_cr numeric;
BEGIN
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  SELECT p.role::text INTO v_role FROM public.profiles p WHERE p.id = v_uid AND NOT COALESCE(p.is_suspended, false);
  IF v_uid IS NULL OR v_role IS NULL OR v_role NOT IN (v_cfg.executor_role, 'owner') THEN RAISE EXCEPTION 'Your active profile is not authorised to execute journals'; END IF;
  IF NOT v_cfg.posting_enabled OR v_cfg.accounting_basis IS NULL OR v_cfg.reporting_currency IS NULL OR v_cfg.currency_precision IS NULL OR length(coalesce(v_cfg.rounding_rule, '')) < 10 THEN
    RAISE EXCEPTION 'Posting is disabled until the owner records and enables the approved accounting configuration';
  END IF;
  IF v_cfg.tax_status = 'unresolved' OR length(coalesce(v_cfg.tax_jurisdiction, '')) < 2 OR length(coalesce(v_cfg.tax_treatment, '')) < 10 THEN
    RAISE EXCEPTION 'Resolve and document the tax treatment before posting';
  END IF;
  IF length(coalesce(v_cfg.fx_rate_source, '')) < 5 OR length(coalesce(v_cfg.fx_date_policy, '')) < 5 OR length(coalesce(v_cfg.exchange_difference_treatment, '')) < 10 THEN
    RAISE EXCEPTION 'Record the approved foreign-exchange method before posting';
  END IF;
  SELECT * INTO v_review FROM public.accounting_professional_review WHERE id = 1;
  IF v_review.reviewer_name = '' OR v_review.qualification = '' OR v_review.relationship_to_partnership = '' OR v_review.scope_reviewed = '' OR v_review.reviewed_on IS NULL OR v_review.conclusions = '' OR v_review.supporting_document_reference = '' THEN
    RAISE EXCEPTION 'Record complete professional-review evidence before posting; an internal founder review must remain labelled internal';
  END IF;
  SELECT * INTO v_j FROM public.accounting_journals WHERE id = p_journal_id FOR UPDATE;
  IF NOT FOUND OR v_j.status <> 'approved' THEN RAISE EXCEPTION 'Only an approved draft journal can be executed'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('accounting-period:' || date_trunc('month', v_j.entry_date)::date::text, 0));
  IF v_cfg.require_distinct_approver AND v_j.prepared_by = v_j.approved_by THEN RAISE EXCEPTION 'The preparer and approver must be different authenticated users'; END IF;
  IF v_cfg.require_distinct_executor AND v_uid IN (v_j.prepared_by, v_j.approved_by) THEN RAISE EXCEPTION 'The executor must be different from the preparer and approver'; END IF;
  IF EXISTS (SELECT 1 FROM public.accounting_periods ap WHERE ap.period_start = date_trunc('month', v_j.entry_date)::date AND ap.is_closed) THEN RAISE EXCEPTION 'This accounting period is closed'; END IF;
  IF NOT (v_j.currency = ANY(v_cfg.transaction_currencies)) THEN RAISE EXCEPTION 'Currency % is not in the approved transaction-currency list', v_j.currency; END IF;
  IF v_j.currency <> v_cfg.reporting_currency THEN
    IF v_j.exchange_rate IS NULL OR v_j.exchange_rate <= 0 OR length(trim(coalesce(v_j.fx_rate_source, ''))) < 3 OR v_j.fx_rate_date IS NULL THEN
      RAISE EXCEPTION 'Foreign-currency journal requires a positive exchange rate, rate date, and documented source before posting';
    END IF;
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.accounting_journal_lines l LEFT JOIN public.accounting_accounts a ON a.id = l.account_id
    WHERE l.journal_id = p_journal_id AND (a.id IS NULL OR (NOT a.is_active AND v_j.reversal_of IS NULL) OR NOT a.is_reviewed OR round(l.debit, v_cfg.currency_precision) <> l.debit OR round(l.credit, v_cfg.currency_precision) <> l.credit)
  ) THEN RAISE EXCEPTION 'A line uses an inactive/unreviewed account or violates the approved currency precision'; END IF;
  SELECT COALESCE(sum(debit), 0), COALESCE(sum(credit), 0), COALESCE(sum(tx_debit), 0), COALESCE(sum(tx_credit), 0)
  INTO v_dr, v_cr, v_tx_dr, v_tx_cr FROM public.accounting_journal_lines WHERE journal_id = p_journal_id;
  IF v_dr = 0 OR v_dr <> v_cr THEN RAISE EXCEPTION 'Reporting-currency journal is not balanced (% Dr <> % Cr); no lines were posted', v_dr, v_cr; END IF;
  IF (v_tx_dr > 0 OR v_tx_cr > 0) AND v_tx_dr <> v_tx_cr THEN RAISE EXCEPTION 'Original-currency journal is not balanced (% Dr <> % Cr); no lines were posted', v_tx_dr, v_tx_cr; END IF;
  UPDATE public.accounting_journals SET status = 'posted', reporting_currency = COALESCE(reporting_currency, v_cfg.reporting_currency), executed_by = v_uid, executed_at = now() WHERE id = p_journal_id;
  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'journal_posted', 'accounting_journal', p_journal_id::text, jsonb_build_object('journal_no', v_j.journal_no, 'currency', v_j.currency, 'reporting_currency', COALESCE(v_j.reporting_currency, v_cfg.reporting_currency), 'exchange_rate', v_j.exchange_rate, 'fx_rate_quote', v_j.fx_rate_quote, 'fx_rate_source', v_j.fx_rate_source, 'debit_total', v_dr, 'credit_total', v_cr, 'tx_debit_total', v_tx_dr, 'tx_credit_total', v_tx_cr));
END;
$$;
REVOKE ALL ON FUNCTION public.execute_accounting_journal(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.execute_accounting_journal(uuid) TO authenticated;

-- 10. Prepare a balanced GL journal directly from an invoice, receipt, or expense
CREATE OR REPLACE FUNCTION public.prepare_subledger_journal(
  p_entity text,
  p_record_id uuid,
  p_fx jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_norm text;
  v_date date;
  v_currency text;
  v_amount numeric;
  v_dr_acct uuid;
  v_cr_acct uuid;
  v_existing_j uuid;
  v_doc_no text;
  v_status text;
  v_narration text;
  v_memo text;
  v_entry jsonb;
  v_journal_id uuid;
BEGIN
  v_norm := CASE lower(trim(coalesce(p_entity, '')))
    WHEN 'invoice' THEN 'invoice'
    WHEN 'invoices' THEN 'invoice'
    WHEN 'receipt' THEN 'receipt'
    WHEN 'receipts' THEN 'receipt'
    WHEN 'expense' THEN 'expense'
    WHEN 'expenses' THEN 'expense'
    ELSE NULL
  END;
  IF v_norm IS NULL THEN
    RAISE EXCEPTION 'Unsupported sub-ledger document type';
  END IF;

  IF v_norm = 'invoice' THEN
    SELECT invoice_no, COALESCE(due_date, created_at::date), upper(trim(currency)), amount, status,
           COALESCE(NULLIF(p_fx->>'debit_account_id', '')::uuid, debit_account_id),
           COALESCE(NULLIF(p_fx->>'credit_account_id', '')::uuid, credit_account_id),
           journal_id
    INTO v_doc_no, v_date, v_currency, v_amount, v_status, v_dr_acct, v_cr_acct, v_existing_j
    FROM public.invoices WHERE id = p_record_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Invoice not found'; END IF;
    IF v_status NOT IN ('sent', 'paid', 'overdue') THEN
      RAISE EXCEPTION 'Only sent, paid, or overdue invoices can generate a journal entry (current status: %)', v_status;
    END IF;
    v_narration := COALESCE(NULLIF(trim(p_fx->>'narration'), ''), 'Invoice ' || v_doc_no || ' recognised (' || v_status || ')');
    v_memo := 'Sub-ledger Invoice ' || v_doc_no;
  ELSIF v_norm = 'receipt' THEN
    SELECT receipt_no, COALESCE(payment_date, created_at::date), upper(trim(currency)), amount, status,
           COALESCE(NULLIF(p_fx->>'debit_account_id', '')::uuid, debit_account_id),
           COALESCE(NULLIF(p_fx->>'credit_account_id', '')::uuid, credit_account_id),
           journal_id
    INTO v_doc_no, v_date, v_currency, v_amount, v_status, v_dr_acct, v_cr_acct, v_existing_j
    FROM public.receipts WHERE id = p_record_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Receipt not found'; END IF;
    IF v_status <> 'verified' THEN
      RAISE EXCEPTION 'Only verified receipts can generate a journal entry (current status: %)', v_status;
    END IF;
    v_narration := COALESCE(NULLIF(trim(p_fx->>'narration'), ''), 'Verified manual receipt ' || v_doc_no);
    v_memo := 'Sub-ledger Receipt ' || v_doc_no;
  ELSE
    SELECT expense_no, COALESCE(expense_date, created_at::date), upper(trim(currency)), amount, status,
           COALESCE(NULLIF(p_fx->>'debit_account_id', '')::uuid, debit_account_id),
           COALESCE(NULLIF(p_fx->>'credit_account_id', '')::uuid, credit_account_id),
           journal_id
    INTO v_doc_no, v_date, v_currency, v_amount, v_status, v_dr_acct, v_cr_acct, v_existing_j
    FROM public.expenses WHERE id = p_record_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;
    IF v_status NOT IN ('approved', 'paid') THEN
      RAISE EXCEPTION 'Only approved or paid expenses can generate a journal entry (current status: %)', v_status;
    END IF;
    v_narration := COALESCE(NULLIF(trim(p_fx->>'narration'), ''), 'Expense ' || v_doc_no || ' (' || v_status || ')');
    v_memo := 'Sub-ledger Expense ' || v_doc_no;
  END IF;

  IF v_existing_j IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.accounting_journals WHERE id = v_existing_j AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'This % already has a linked journal entry. Cancel the unposted draft or prepare a reversal instead of double-posting.', v_norm;
  END IF;

  IF v_amount IS NULL OR v_amount <= 0 THEN
    RAISE EXCEPTION 'Document amount must be greater than zero to prepare a journal';
  END IF;
  IF v_dr_acct IS NULL OR v_cr_acct IS NULL THEN
    RAISE EXCEPTION 'Select both a Debit Account and a Credit Account from your Chart of Accounts first';
  END IF;
  IF v_dr_acct = v_cr_acct THEN
    RAISE EXCEPTION 'Debit Account and Credit Account cannot be the same account';
  END IF;

  v_date := COALESCE(NULLIF(trim(coalesce(p_fx->>'entry_date', '')), '')::date, v_date);

  v_entry := jsonb_build_object(
    'entry_date', v_date::text,
    'currency', v_currency,
    'narration', v_narration,
    'exchange_rate', p_fx->>'exchange_rate',
    'fx_rate_quote', COALESCE(NULLIF(p_fx->>'fx_rate_quote', ''), 'tx_per_reporting'),
    'fx_rate_source', p_fx->>'fx_rate_source',
    'fx_rate_date', COALESCE(NULLIF(p_fx->>'fx_rate_date', ''), v_date::text),
    'fx_rate_reference', p_fx->>'fx_rate_reference',
    'rounding_account_id', p_fx->>'rounding_account_id',
    'source_entity', v_norm,
    'source_record_id', p_record_id::text,
    'lines', jsonb_build_array(
      jsonb_build_object('account_id', v_dr_acct::text, 'debit', v_amount::text, 'credit', '0', 'memo', v_memo || ' (Debit)'),
      jsonb_build_object('account_id', v_cr_acct::text, 'debit', '0', 'credit', v_amount::text, 'memo', v_memo || ' (Credit)')
    )
  );

  v_journal_id := public.prepare_accounting_journal(v_entry);

  IF v_norm = 'invoice' THEN
    UPDATE public.invoices SET debit_account_id = v_dr_acct, credit_account_id = v_cr_acct, journal_id = v_journal_id WHERE id = p_record_id;
  ELSIF v_norm = 'receipt' THEN
    UPDATE public.receipts SET debit_account_id = v_dr_acct, credit_account_id = v_cr_acct, journal_id = v_journal_id WHERE id = p_record_id;
  ELSE
    UPDATE public.expenses SET debit_account_id = v_dr_acct, credit_account_id = v_cr_acct, journal_id = v_journal_id WHERE id = p_record_id;
  END IF;

  RETURN v_journal_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.prepare_subledger_journal(text, uuid, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_subledger_journal(text, uuid, jsonb) TO authenticated;

-- 11. Bank & mobile-wallet statement reconciliation RPCs
CREATE OR REPLACE FUNCTION public.save_accounting_reconciliation(p_values jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_cfg public.accounting_configuration;
  v_acct public.accounting_accounts;
  v_stmt_date date;
  v_stmt_cur text;
  v_stmt_bal numeric;
  v_rate numeric(20,8) := 1;
  v_quote text := 'tx_per_reporting';
  v_fx_source text;
  v_prec integer;
  v_stmt_rep numeric;
  v_out_dep numeric;
  v_out_pay numeric;
  v_adj_stmt numeric;
  v_ledger_bal numeric;
  v_diff numeric;
  v_id uuid;
BEGIN
  SELECT p.role::text INTO v_role
  FROM public.profiles p WHERE p.id = v_uid AND NOT COALESCE(p.is_suspended, false);
  IF v_uid IS NULL OR v_role NOT IN ('owner', 'finance') THEN
    RAISE EXCEPTION 'Only active owner or finance accounts may record reconciliations';
  END IF;
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  v_prec := COALESCE(v_cfg.currency_precision, 2);

  SELECT * INTO v_acct FROM public.accounting_accounts
  WHERE id = NULLIF(p_values->>'account_id', '')::uuid AND is_active AND is_reviewed;
  IF NOT FOUND OR v_acct.classification <> 'asset' THEN
    RAISE EXCEPTION 'Select an active, reviewed asset cash/bank/wallet account';
  END IF;

  v_stmt_date := (p_values->>'statement_date')::date;
  IF v_stmt_date IS NULL THEN RAISE EXCEPTION 'Statement date is required'; END IF;

  v_stmt_cur := upper(trim(coalesce(p_values->>'statement_currency', v_cfg.reporting_currency, 'USD')));
  v_stmt_bal := (p_values->>'statement_balance')::numeric;
  IF v_stmt_bal IS NULL THEN RAISE EXCEPTION 'Statement balance is required'; END IF;

  IF v_stmt_cur <> COALESCE(v_cfg.reporting_currency, 'USD') THEN
    v_rate := NULLIF(p_values->>'fx_rate_used', '')::numeric;
    IF v_rate IS NULL OR v_rate <= 0 THEN
      RAISE EXCEPTION 'Enter a positive closing FX rate for % statement reconciliation', v_stmt_cur;
    END IF;
    v_quote := COALESCE(NULLIF(p_values->>'fx_rate_quote', ''), 'tx_per_reporting');
    v_fx_source := trim(coalesce(p_values->>'fx_rate_source', ''));
    IF v_quote = 'reporting_per_tx' THEN
      v_stmt_rep := round(v_stmt_bal * v_rate, v_prec);
    ELSE
      v_stmt_rep := round(v_stmt_bal / v_rate, v_prec);
    END IF;
  ELSE
    v_rate := 1;
    v_stmt_rep := round(v_stmt_bal, v_prec);
  END IF;

  v_out_dep := round(COALESCE(NULLIF(p_values->>'outstanding_deposits', '')::numeric, 0), v_prec);
  v_out_pay := round(COALESCE(NULLIF(p_values->>'outstanding_payments', '')::numeric, 0), v_prec);
  v_adj_stmt := round(v_stmt_rep + v_out_dep - v_out_pay, v_prec);

  SELECT COALESCE(sum(l.debit - l.credit), 0) INTO v_ledger_bal
  FROM public.accounting_journal_lines l
  JOIN public.accounting_journals j ON j.id = l.journal_id
  WHERE l.account_id = v_acct.id AND j.status = 'posted' AND j.entry_date <= v_stmt_date;
  v_ledger_bal := round(v_ledger_bal, v_prec);

  v_diff := round(v_adj_stmt - v_ledger_bal, v_prec);

  INSERT INTO public.accounting_reconciliations (
    account_id, statement_date, statement_currency, statement_balance,
    fx_rate_used, fx_rate_quote, fx_rate_source, statement_balance_reporting,
    outstanding_deposits, outstanding_payments, adjusted_statement_reporting,
    ledger_balance_reporting, difference, reference_note, status, prepared_by
  )
  VALUES (
    v_acct.id, v_stmt_date, v_stmt_cur, v_stmt_bal,
    v_rate, v_quote, v_fx_source, v_stmt_rep,
    v_out_dep, v_out_pay, v_adj_stmt,
    v_ledger_bal, v_diff, trim(coalesce(p_values->>'reference_note', '')),
    'draft', v_uid
  )
  RETURNING id INTO v_id;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (
    v_uid, 'reconciliation_prepared', 'accounting_reconciliation', v_id::text,
    jsonb_build_object('account_code', v_acct.account_code, 'statement_date', v_stmt_date, 'adjusted_statement', v_adj_stmt, 'ledger_balance', v_ledger_bal, 'difference', v_diff)
  );
  RETURN v_id;
END;
$function$;
REVOKE ALL ON FUNCTION public.save_accounting_reconciliation(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_accounting_reconciliation(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.approve_accounting_reconciliation(p_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_rec public.accounting_reconciliations;
  v_cfg public.accounting_configuration;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner may approve a reconciliation';
  END IF;
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  SELECT * INTO v_rec FROM public.accounting_reconciliations WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Reconciliation not found'; END IF;
  IF v_rec.status = 'reconciled' THEN RAISE EXCEPTION 'Already approved as reconciled'; END IF;
  IF v_rec.difference <> 0 THEN
    RAISE EXCEPTION 'Cannot mark reconciled while a difference of % remains. Post missing transactions/fees/FX adjustments first.', v_rec.difference;
  END IF;
  IF v_cfg.require_distinct_approver AND v_rec.prepared_by = v_uid THEN
    RAISE EXCEPTION 'Per segregation-of-duties policy, a different owner must approve this reconciliation';
  END IF;

  UPDATE public.accounting_reconciliations
  SET status = 'reconciled', approved_by = v_uid, approved_at = now(), updated_at = now()
  WHERE id = p_id;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'reconciliation_approved', 'accounting_reconciliation', p_id::text, jsonb_build_object('approved_by', v_uid, 'statement_date', v_rec.statement_date));
END;
$function$;
REVOKE ALL ON FUNCTION public.approve_accounting_reconciliation(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approve_accounting_reconciliation(uuid) TO authenticated;

-- 12. Owner-only safe seeding of missing Zimbabwe partnership starter accounts (unreviewed drafts)
CREATE OR REPLACE FUNCTION public.seed_missing_partnership_accounts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_inserted integer := 0;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner can seed starter accounts';
  END IF;

  WITH starter(code, name, cls, use_text) AS (
    VALUES
      -- Liabilities (2000s)
      ('2010','Accounts Payable - Suppliers','liability','Unpaid vendor bills for software, internet, marketing, or professional services.'),
      ('2020','Tutor & Reviewer Fees Payable','liability','Earned fees owed to external tutors or reviewers awaiting payout.'),
      ('2100','Customer Advances (Unearned Revenue)','liability','Student deposits and upfront payments received before service/milestone delivery (IFRS 15). Not income until earned.'),
      ('2110','Student Refunds Payable','liability','Approved student refunds awaiting transfer back.'),
      ('2200','Accrued Expenses','liability','Expenses incurred in the current period awaiting supplier invoice (electricity, internet, accounting fees).'),
      ('2300','VAT Control Account (Inactive until registered)','liability','Keep inactive while below ZIMRA compulsory VAT threshold (US$25,000/12 months). Activate only after TaRMS registration.'),
      ('2310','Withholding Tax & Statutory Payables','liability','Statutory deductions payable to ZIMRA/NSSA where applicable.'),
      ('2400','Partner Loans Payable','liability','Formal repayable loans advanced to the partnership by a partner.'),
      -- Partnership Equity (3000s)
      ('3010','Partner Capital - Pardon Shumba','equity','Permanent capital contributions made by Co-Founder Pardon Shumba.'),
      ('3020','Partner Capital - Tatenda Makuvaza','equity','Permanent capital contributions made by Co-Founder Tatenda Makuvaza.'),
      ('3110','Partner Current Account - Pardon Shumba','equity','Profit share allocated to Pardon Shumba per the partnership agreement.'),
      ('3120','Partner Current Account - Tatenda Makuvaza','equity','Profit share allocated to Tatenda Makuvaza per the partnership agreement.'),
      ('3210','Partner Drawings - Pardon Shumba','equity','Contra-equity (debit balance) for personal withdrawals by Pardon Shumba; closed to 3110 at year end.'),
      ('3220','Partner Drawings - Tatenda Makuvaza','equity','Contra-equity (debit balance) for personal withdrawals by Tatenda Makuvaza; closed to 3120 at year end.'),
      ('3300','Retained Partnership Earnings','equity','Unallocated prior-period profits retained before partner distribution.'),
      -- Revenue & Other Income (4000s)
      ('4010','Tutoring & 1-on-1 Coaching Revenue','revenue','Earned fees from online/in-person tutoring and module coaching sessions.'),
      ('4020','Research & Proposal Guidance Revenue','revenue','Earned fees from topic formulation, methodology coaching, and proposal review.'),
      ('4030','Statistics & Data Analysis Coaching Revenue','revenue','Earned fees for SPSS, STATA, Python, SQL, and Excel instruction.'),
      ('4040','Proofreading & Referencing Coaching Revenue','revenue','Earned fees for editing feedback, structure review, and APA/Harvard citation coaching.'),
      ('4050','O / A Level Project Support Revenue','revenue','Earned fees for secondary-school academic project coaching.'),
      ('4060','Workshops & Other Learning Support Revenue','revenue','Study skills sessions, group workshops, and other approved support fees.'),
      ('4090','Fee Discounts & Waivers','revenue','Contra-revenue (debit balance) recording approved student discounts or credit notes.'),
      ('4910','Realised Foreign Exchange Gains','revenue','FX gains realised when settling invoices/wallets between transaction date and settlement date (IAS 21).'),
      ('4920','Unrealised Foreign Exchange Gains','revenue','Period-end FX gains from retranslating open ZWG/foreign-currency monetary balances at RBZ closing rates (IAS 21).'),
      ('4990','Other Miscellaneous Income','revenue','Non-operating income such as bank interest or non-refundable forfeited cancellation fees.'),
      -- Direct Delivery & Payment Costs (5000s)
      ('5010','External Tutor & Reviewer Fees','expense','Direct fees paid to freelance tutors, subject specialists, or proofreaders.'),
      ('5020','Instructional Software & Research Tools','expense','Direct software used to deliver sessions (SPSS, Zoom/Meet, reference tools).'),
      ('5030','Platform Hosting, Domain & Cloud Costs','expense','Vercel, Supabase, domain renewals, email, and cloud storage subscriptions.'),
      ('5110','Bank Charges - POSB','expense','Monthly maintenance, RTGS/ZIPIT fees, and cash deposit/withdrawal charges.'),
      ('5120','Mobile Money Fees','expense','EcoCash, InnBucks, and OneMoney cash-out and transfer charges.'),
      ('5130','IMTT (Intermediated Money Transfer Tax)','expense','Zimbabwe statutory transaction levy deducted on electronic bank and mobile-money transfers.'),
      -- Operating & Admin Expenses (6000s)
      ('6010','Internet, Wi-Fi & Mobile Data','expense','Fibre, Starlink, mobile data bundles, and airtime for online tutoring and support.'),
      ('6020','Marketing & Social Media Advertising','expense','Social media ads, flyers, and brand design costs.'),
      ('6030','Office Rent & Utilities Allocation','expense','Office contribution, ZESA/solar power, and water (55 Beeston Avenue, Mandara Harare Zimbabwe).'),
      ('6040','Printing, Stationery & Office Supplies','expense','Paper, ink, notebooks, and minor office supplies.'),
      ('6050','Transport, Fuel & Travel','expense','Business-related local transport, fuel, and travel.'),
      ('6060','Professional, Legal & Accounting Fees','expense','Bookkeeping, tax advisory, PAAB review, and legal drafting fees.'),
      ('6070','Business Registration & Licenses','expense','Partnership registration, council levies, and compliance fees.'),
      ('6080','Training & Professional Development','expense','Courses, books, and certifications for founder/tutor development.'),
      ('6090','Repairs & Equipment Maintenance','expense','Computer repairs, accessories, and equipment upkeep.'),
      ('6100','Depreciation Expense','expense','Periodic depreciation charge on IT equipment and office furniture.'),
      ('6110','Bad Debts Expense','expense','Approved write-offs of uncollectible student receivables.'),
      ('6210','Realised Foreign Exchange Losses','expense','FX losses realised upon settlement of multi-currency balances/receipts (IAS 21).'),
      ('6220','Unrealised Foreign Exchange Losses','expense','Period-end FX losses from retranslating open monetary balances at RBZ closing rates (IAS 21).'),
      ('6230','Rounding Adjustments','expense','Minor 0.01 half-up rounding variances on balanced multi-currency journal entries.')
  ), ins AS (
    INSERT INTO public.accounting_accounts (account_code, account_name, classification, intended_use, is_reviewed, is_active, review_note, created_by, updated_by)
    SELECT code, name, cls, use_text, false, false, 'Starter template seeded — pending owner review before activation.', v_uid, v_uid
    FROM starter
    ON CONFLICT (account_code) DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO v_inserted FROM ins;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'starter_accounts_seeded', 'accounting_accounts', 'batch', jsonb_build_object('inserted_count', v_inserted));

  RETURN v_inserted;
END;
$function$;
REVOKE ALL ON FUNCTION public.seed_missing_partnership_accounts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.seed_missing_partnership_accounts() TO authenticated;

NOTIFY pgrst, 'reload schema';
