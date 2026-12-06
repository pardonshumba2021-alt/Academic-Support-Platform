-- ============================================================================
-- Migration 2: Audited RPCs for Account Sub-Classification, Payroll & Employees,
-- Fixed Asset Register, Depreciation, and General Ledger Integration
-- ============================================================================

-- 1. Update save_accounting_account to support sub_classification
CREATE OR REPLACE FUNCTION public.save_accounting_account(p_values jsonb)
RETURNS public.accounting_accounts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_old public.accounting_accounts;
  v_new public.accounting_accounts;
  v_id uuid;
  v_cls text;
  v_sub text;
  v_code text;
  v_name text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner can edit the chart of accounts';
  END IF;

  v_id := nullif(trim(coalesce(p_values->>'id', '')), '')::uuid;
  v_code := trim(coalesce(p_values->>'account_code', ''));
  v_name := trim(coalesce(p_values->>'account_name', ''));
  v_cls := coalesce(p_values->>'classification', '');
  v_sub := nullif(trim(coalesce(p_values->>'sub_classification', '')), '');

  IF v_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.accounting_accounts WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Account not found';
    END IF;
    IF EXISTS (
      SELECT 1 FROM public.accounting_journal_lines l
      JOIN public.accounting_journals j ON j.id = l.journal_id
      WHERE l.account_id = v_id AND j.status = 'posted'
    ) AND (
      v_old.account_code IS DISTINCT FROM v_code
      OR v_old.account_name IS DISTINCT FROM v_name
      OR v_old.classification IS DISTINCT FROM v_cls
      OR v_old.intended_use IS DISTINCT FROM trim(coalesce(p_values->>'intended_use', ''))
      OR (v_old.is_reviewed AND NOT coalesce((p_values->>'is_reviewed')::boolean, false))
    ) THEN
      RAISE EXCEPTION 'Accounts in posted journals are immutable; deactivate and create a new account';
    END IF;
  END IF;

  IF length(v_code) NOT BETWEEN 1 AND 32
     OR length(v_name) NOT BETWEEN 1 AND 160
     OR length(trim(coalesce(p_values->>'intended_use', ''))) NOT BETWEEN 1 AND 1200
     OR v_cls NOT IN ('asset', 'liability', 'equity', 'revenue', 'expense') THEN
    RAISE EXCEPTION 'Account code, name, classification and intended use are required';
  END IF;

  -- Smart default for sub_classification if caller omits it
  IF v_sub IS NULL THEN
    IF v_cls = 'asset' THEN
      v_sub := CASE
        WHEN lower(v_name) ~ '(equipment|furniture|computer|vehicle|property|building|accumulated depreciation|intangible|software|patent|leasehold|long.?term|non.?current)' OR v_code ~ '^1[5-9]' THEN 'non_current'
        ELSE 'current'
      END;
    ELSIF v_cls = 'liability' THEN
      v_sub := CASE
        WHEN lower(v_name) ~ '(long.?term|non.?current|partner loan|mortgage|lease liability|deferred tax|debenture|bond)' OR v_code ~ '^2[4-9]' THEN 'non_current'
        ELSE 'current'
      END;
    ELSIF v_cls = 'equity' THEN
      v_sub := CASE
        WHEN lower(v_name) LIKE '%drawing%' THEN 'partner_drawings'
        WHEN lower(v_name) LIKE '%capital%' THEN 'partner_capital'
        WHEN lower(v_name) LIKE '%current account%' THEN 'partner_current'
        WHEN lower(v_name) LIKE '%reserve%' THEN 'other_reserve'
        ELSE 'retained_earnings'
      END;
    END IF;
  END IF;

  IF coalesce((p_values->>'is_active')::boolean, false) AND NOT coalesce((p_values->>'is_reviewed')::boolean, false) THEN
    RAISE EXCEPTION 'Review an account before activation';
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.accounting_accounts (
      account_code, account_name, classification, sub_classification, intended_use,
      is_active, is_reviewed, review_note, created_by, updated_by
    ) VALUES (
      v_code, v_name, v_cls, v_sub, trim(p_values->>'intended_use'),
      coalesce((p_values->>'is_active')::boolean, false),
      coalesce((p_values->>'is_reviewed')::boolean, false),
      nullif(trim(coalesce(p_values->>'review_note', '')), ''),
      v_uid, v_uid
    )
    RETURNING * INTO v_new;
  ELSE
    UPDATE public.accounting_accounts
    SET account_code = v_code,
        account_name = v_name,
        classification = v_cls,
        sub_classification = COALESCE(v_sub, v_old.sub_classification),
        intended_use = trim(p_values->>'intended_use'),
        is_active = coalesce((p_values->>'is_active')::boolean, false),
        is_reviewed = coalesce((p_values->>'is_reviewed')::boolean, false),
        review_note = nullif(trim(coalesce(p_values->>'review_note', '')), ''),
        updated_by = v_uid,
        updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_new;
  END IF;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, before_data, after_data)
  VALUES (
    v_uid,
    CASE WHEN v_id IS NULL THEN 'account_created' ELSE 'account_updated' END,
    'accounting_account',
    v_new.id::text,
    CASE WHEN v_id IS NULL THEN NULL ELSE to_jsonb(v_old) END,
    to_jsonb(v_new)
  );
  RETURN v_new;
END;
$$;

-- 2. Update seed_missing_partnership_accounts with Current/Non-Current + Payroll + Asset + Reserve accounts
CREATE OR REPLACE FUNCTION public.seed_missing_partnership_accounts()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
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

  WITH starter(code, name, cls, sub_cls, use_text) AS (
    VALUES
      -- Non-Current Assets (1500s)
      ('1510','Office Furniture & Fittings','asset','non_current','Desks, chairs, whiteboards, shelving, and workspace fittings (IAS 16).'),
      ('1520','Office Equipment & Solar/Power Backup','asset','non_current','Printers, inverters, lithium batteries, routers, and monitors (IAS 16).'),
      ('1530','Motor Vehicles','asset','non_current','Business-owned vehicles used for operations (IAS 16).'),
      ('1540','Software & Intangible Assets','asset','non_current','Capitalised software licences, trademarks, and platform IP (IAS 38).'),
      ('1590','Accumulated Depreciation - Office & Vehicles','asset','non_current','Contra-asset accumulating depreciation on furniture, equipment, and vehicles.'),
      -- Current Liabilities (2000-2399)
      ('2010','Accounts Payable - Suppliers','liability','current','Unpaid vendor bills for software, internet, marketing, or professional services.'),
      ('2020','Tutor & Reviewer Fees Payable','liability','current','Earned fees owed to external tutors or reviewers awaiting payout.'),
      ('2100','Customer Advances (Unearned Revenue)','liability','current','Student deposits and upfront payments received before service/milestone delivery (IFRS 15).'),
      ('2110','Student Refunds Payable','liability','current','Approved student refunds awaiting transfer back.'),
      ('2200','Accrued Expenses','liability','current','Expenses incurred in the current period awaiting supplier invoice.'),
      ('2210','Net Salaries & Wages Payable','liability','current','Approved net monthly employee payroll awaiting bank/mobile-money disbursement (IAS 19).'),
      ('2220','PAYE Income Tax Payable (ZIMRA)','liability','current','Employee PAYE tax deducted from monthly payroll awaiting remittance to ZIMRA.'),
      ('2230','AIDS Levy Payable (ZIMRA)','liability','current','Statutory 3% AIDS Levy calculated on PAYE awaiting remittance to ZIMRA.'),
      ('2240','NSSA Social Security Payable','liability','current','Combined employee and employer NSSA pension contributions payable monthly.'),
      ('2250','Medical Aid & Pension Payable','liability','current','Employee and employer medical aid and pension fund deductions awaiting remittance.'),
      ('2260','Staff Other Deductions Payable','liability','current','Other payroll deductions and third-party recoveries awaiting settlement.'),
      ('2300','VAT Control Account (Inactive until registered)','liability','current','Keep inactive while below ZIMRA compulsory VAT threshold (US$25,000/12 months).'),
      ('2310','Withholding Tax & Statutory Payables','liability','current','Statutory deductions payable to ZIMRA where applicable.'),
      ('2350','Short-Term Borrowings & Overdrafts','liability','current','Loans or credit facilities repayable within 12 months (IAS 1).'),
      -- Non-Current Liabilities (2400-2999)
      ('2400','Partner Loans Payable (Long-Term)','liability','non_current','Formal repayable loans advanced to the partnership by a partner (>12 months).'),
      ('2410','Long-Term Bank Loans','liability','non_current','Bank term loans repayable beyond 12 months after the reporting date (IAS 1).'),
      ('2420','Lease Liabilities (Non-Current)','liability','non_current','Long-term portion of office or equipment lease obligations (IFRS 16 / SMEs §20).'),
      ('2430','Deferred Tax Liability','liability','non_current','Taxable temporary differences payable in future periods (IAS 12).'),
      -- Partnership Equity (3000s)
      ('3010','Partner Capital - Pardon Shumba','equity','partner_capital','Permanent capital contributions made by Co-Founder Pardon Shumba.'),
      ('3020','Partner Capital - Tatenda Makuvaza','equity','partner_capital','Permanent capital contributions made by Co-Founder Tatenda Makuvaza.'),
      ('3110','Partner Current Account - Pardon Shumba','equity','partner_current','Profit share allocated to Pardon Shumba per the partnership agreement.'),
      ('3120','Partner Current Account - Tatenda Makuvaza','equity','partner_current','Profit share allocated to Tatenda Makuvaza per the partnership agreement.'),
      ('3210','Partner Drawings - Pardon Shumba','equity','partner_drawings','Contra-equity (debit balance) for personal withdrawals by Pardon Shumba; closed to 3110 at year end.'),
      ('3220','Partner Drawings - Tatenda Makuvaza','equity','partner_drawings','Contra-equity (debit balance) for personal withdrawals by Tatenda Makuvaza; closed to 3120 at year end.'),
      ('3300','Retained Partnership Earnings','equity','retained_earnings','Unallocated prior-period profits retained before partner distribution.'),
      ('3400','Revaluation & FX Translation Reserve','equity','other_reserve','Other comprehensive income reserve for IAS 16 revaluations and IAS 21 FX translation.'),
      -- Revenue & Other Income (4000s)
      ('4010','Tutoring & 1-on-1 Coaching Revenue','revenue','operating_revenue','Earned fees from online/in-person tutoring and module coaching sessions.'),
      ('4020','Research & Proposal Guidance Revenue','revenue','operating_revenue','Earned fees from research guidance, proposal mentoring, and methodology coaching.'),
      ('4030','Proofreading & Editing Revenue','revenue','operating_revenue','Earned fees from academic editing, formatting, and citation verification.'),
      ('4040','Statistical Analysis & Software Support Revenue','revenue','operating_revenue','Earned fees from SPSS, R, Stata, Python, and Excel guidance.'),
      ('4090','Student Discounts & Fee Waivers','revenue','contra_revenue','Contra-revenue (debit balance) for approved student fee discounts or scholarships.'),
      ('4910','Realised Foreign Exchange Gains','revenue','other_income','FX gains realised upon settlement of multi-currency balances/receipts at spot date (IAS 21).'),
      ('4920','Unrealised Foreign Exchange Gains','revenue','other_income','Period-end FX gains from retranslating open ZWG/foreign-currency monetary balances (IAS 21).'),
      ('4990','Other Miscellaneous Income','revenue','other_income','Non-operating income such as bank interest or forfeited cancellation fees.'),
      -- Direct Delivery & Payment Costs (5000s)
      ('5010','External Tutor & Reviewer Fees','expense','direct_cost','Direct fees paid to freelance tutors, subject specialists, or proofreaders.'),
      ('5020','Instructional Software & Research Tools','expense','direct_cost','Direct software used to deliver sessions (SPSS, Zoom/Meet, reference tools).'),
      ('5030','Platform Hosting, Domain & Cloud Costs','expense','direct_cost','Vercel, Supabase, domain renewals, email, and cloud storage subscriptions.'),
      ('5110','Bank Charges - POSB','expense','finance_fx_cost','Monthly maintenance, RTGS/ZIPIT fees, and cash deposit/withdrawal charges.'),
      ('5120','Mobile Money Fees','expense','finance_fx_cost','EcoCash, InnBucks, and OneMoney cash-out and transfer charges.'),
      ('5130','IMTT (Intermediated Money Transfer Tax)','expense','finance_fx_cost','Zimbabwe statutory transaction levy deducted on electronic bank and mobile-money transfers.'),
      -- Operating, Payroll & Admin Expenses (6000s)
      ('6010','Internet, Wi-Fi & Mobile Data','expense','operating_expense','Fibre, Starlink, mobile data bundles, and airtime for online tutoring and support.'),
      ('6020','Marketing & Social Media Advertising','expense','operating_expense','Social media ads, flyers, and brand design costs.'),
      ('6030','Office Rent & Utilities Allocation','expense','operating_expense','Office contribution, ZESA/solar power, and water (55 Beeston Avenue, Mandara Harare).'),
      ('6040','Printing, Stationery & Office Supplies','expense','operating_expense','Paper, ink, notebooks, and minor office supplies.'),
      ('6050','Transport, Fuel & Travel','expense','operating_expense','Business-related local transport, fuel, and travel.'),
      ('6060','Professional, Legal & Accounting Fees','expense','operating_expense','Bookkeeping, tax advisory, PAAB review, and legal drafting fees.'),
      ('6070','Business Registration & Licenses','expense','operating_expense','Partnership registration, council levies, and compliance fees.'),
      ('6080','Training & Professional Development','expense','operating_expense','Courses, books, and certifications for founder/staff development.'),
      ('6090','Repairs & Equipment Maintenance','expense','operating_expense','Computer repairs, accessories, and equipment upkeep.'),
      ('6100','Depreciation Expense','expense','depreciation','Periodic depreciation charge on IT equipment, furniture, and vehicles (IAS 16).'),
      ('6110','Bad Debts Expense','expense','operating_expense','Approved write-offs of uncollectible student receivables.'),
      ('6120','Staff Salaries & Basic Wages','expense','payroll_expense','Gross basic monthly salaries and wages paid to employees (IAS 19).'),
      ('6130','Staff Allowances (Housing, Transport & Other)','expense','payroll_expense','Monthly employee housing, transport, airtime, and recurring allowances (IAS 19).'),
      ('6140','Staff Bonuses, Overtime & Commissions','expense','payroll_expense','Overtime pay, performance bonuses, and staff commissions (IAS 19).'),
      ('6150','Employer NSSA & Statutory Contributions','expense','payroll_expense','Employer share of NSSA social security contributions (4.5% standard in Zimbabwe).'),
      ('6160','Employer Medical Aid & Pension Contributions','expense','payroll_expense','Employer-funded medical aid and pension fund contributions (IAS 19).'),
      ('6210','Realised Foreign Exchange Losses','expense','finance_fx_cost','FX losses realised upon settlement of multi-currency balances/receipts (IAS 21).'),
      ('6220','Unrealised Foreign Exchange Losses','expense','finance_fx_cost','Period-end FX losses from retranslating open monetary balances at RBZ closing rates (IAS 21).'),
      ('6230','Rounding Adjustments','expense','finance_fx_cost','Minor 0.01 half-up rounding variances on balanced multi-currency journal entries.')
  ), ins AS (
    INSERT INTO public.accounting_accounts (
      account_code, account_name, classification, sub_classification, intended_use,
      is_reviewed, is_active, review_note, created_by, updated_by
    )
    SELECT code, name, cls, sub_cls, use_text, false, false,
           'Starter template seeded — pending owner review before activation.', v_uid, v_uid
    FROM starter
    ON CONFLICT (account_code) DO NOTHING
    RETURNING id
  )
  SELECT count(*) INTO v_inserted FROM ins;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (v_uid, 'starter_accounts_seeded', 'accounting_accounts', 'batch', jsonb_build_object('inserted_count', v_inserted));

  RETURN v_inserted;
END;
$$;

-- 3. Update execute_accounting_journal to sync linked payroll runs & asset depreciation on post
CREATE OR REPLACE FUNCTION public.execute_accounting_journal(p_journal_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_cfg public.accounting_configuration;
  v_review public.accounting_professional_review;
  v_j public.accounting_journals;
  v_dr numeric;
  v_cr numeric;
  v_tx_dr numeric;
  v_tx_cr numeric;
  v_pr public.payroll_runs;
  v_log record;
BEGIN
  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  SELECT p.role::text INTO v_role
  FROM public.profiles p
  WHERE p.id = v_uid AND NOT COALESCE(p.is_suspended, false);

  IF v_uid IS NULL OR v_role IS NULL OR v_role NOT IN (v_cfg.executor_role, 'owner') THEN
    RAISE EXCEPTION 'Your active profile is not authorised to execute journals';
  END IF;
  IF NOT v_cfg.posting_enabled OR v_cfg.accounting_basis IS NULL OR v_cfg.reporting_currency IS NULL
     OR v_cfg.currency_precision IS NULL OR length(coalesce(v_cfg.rounding_rule, '')) < 10 THEN
    RAISE EXCEPTION 'Posting is disabled until the owner records and enables the approved accounting configuration';
  END IF;
  IF v_cfg.tax_status = 'unresolved' OR length(coalesce(v_cfg.tax_jurisdiction, '')) < 2
     OR length(coalesce(v_cfg.tax_treatment, '')) < 10 THEN
    RAISE EXCEPTION 'Resolve and document the tax treatment before posting';
  END IF;
  IF length(coalesce(v_cfg.fx_rate_source, '')) < 5 OR length(coalesce(v_cfg.fx_date_policy, '')) < 5
     OR length(coalesce(v_cfg.exchange_difference_treatment, '')) < 10 THEN
    RAISE EXCEPTION 'Record the approved foreign-exchange method before posting';
  END IF;

  SELECT * INTO v_review FROM public.accounting_professional_review WHERE id = 1;
  IF v_review.reviewer_name = '' OR v_review.qualification = '' OR v_review.relationship_to_partnership = ''
     OR v_review.scope_reviewed = '' OR v_review.reviewed_on IS NULL OR v_review.conclusions = ''
     OR v_review.supporting_document_reference = '' THEN
    RAISE EXCEPTION 'Record complete professional-review evidence before posting; an internal founder review must remain labelled internal';
  END IF;

  SELECT * INTO v_j FROM public.accounting_journals WHERE id = p_journal_id FOR UPDATE;
  IF NOT FOUND OR v_j.status <> 'approved' THEN
    RAISE EXCEPTION 'Only an approved draft journal can be executed';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('accounting-period:' || date_trunc('month', v_j.entry_date)::date::text, 0));

  IF v_cfg.require_distinct_approver AND v_j.prepared_by = v_j.approved_by THEN
    RAISE EXCEPTION 'The preparer and approver must be different authenticated users';
  END IF;
  IF v_cfg.require_distinct_executor AND v_uid IN (v_j.prepared_by, v_j.approved_by) THEN
    RAISE EXCEPTION 'The executor must be different from the preparer and approver';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.accounting_periods ap
    WHERE ap.period_start = date_trunc('month', v_j.entry_date)::date AND ap.is_closed
  ) THEN
    RAISE EXCEPTION 'This accounting period is closed';
  END IF;

  IF NOT (v_j.currency = ANY(v_cfg.transaction_currencies)) THEN
    RAISE EXCEPTION 'Currency % is not in the approved transaction-currency list', v_j.currency;
  END IF;

  IF v_j.currency <> v_cfg.reporting_currency THEN
    IF v_j.exchange_rate IS NULL OR v_j.exchange_rate <= 0
       OR length(trim(coalesce(v_j.fx_rate_source, ''))) < 3
       OR v_j.fx_rate_date IS NULL THEN
      RAISE EXCEPTION 'Foreign-currency journal requires a positive exchange rate, rate date, and documented source before posting';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.accounting_journal_lines l
    LEFT JOIN public.accounting_accounts a ON a.id = l.account_id
    WHERE l.journal_id = p_journal_id
      AND (
        a.id IS NULL
        OR (NOT a.is_active AND v_j.reversal_of IS NULL)
        OR NOT a.is_reviewed
        OR round(l.debit, v_cfg.currency_precision) <> l.debit
        OR round(l.credit, v_cfg.currency_precision) <> l.credit
      )
  ) THEN
    RAISE EXCEPTION 'A line uses an inactive/unreviewed account or violates the approved currency precision';
  END IF;

  SELECT COALESCE(sum(debit), 0), COALESCE(sum(credit), 0),
         COALESCE(sum(tx_debit), 0), COALESCE(sum(tx_credit), 0)
  INTO v_dr, v_cr, v_tx_dr, v_tx_cr
  FROM public.accounting_journal_lines
  WHERE journal_id = p_journal_id;

  IF v_dr = 0 OR v_dr <> v_cr THEN
    RAISE EXCEPTION 'Reporting-currency journal is not balanced (% Dr <> % Cr); no lines were posted', v_dr, v_cr;
  END IF;
  IF (v_tx_dr > 0 OR v_tx_cr > 0) AND v_tx_dr <> v_tx_cr THEN
    RAISE EXCEPTION 'Original-currency journal is not balanced (% Dr <> % Cr); no lines were posted', v_tx_dr, v_tx_cr;
  END IF;

  UPDATE public.accounting_journals
  SET status = 'posted',
      reporting_currency = COALESCE(reporting_currency, v_cfg.reporting_currency),
      executed_by = v_uid,
      executed_at = now()
  WHERE id = p_journal_id;

  -- Sync linked Payroll Run accrual posting
  IF v_j.source_entity = 'payroll' AND v_j.source_record_id IS NOT NULL THEN
    UPDATE public.payroll_runs
    SET status = CASE WHEN status IN ('draft', 'reviewed', 'approved') THEN 'posted' ELSE status END,
        posted_at = COALESCE(posted_at, now()),
        updated_at = now()
    WHERE id = v_j.source_record_id AND accrual_journal_id = p_journal_id;
  END IF;

  -- Sync linked Payroll Payment posting & notify linked employees
  IF v_j.source_entity = 'payroll_payment' AND v_j.source_record_id IS NOT NULL THEN
    UPDATE public.payroll_runs
    SET status = 'paid',
        paid_at = COALESCE(paid_at, now()),
        updated_at = now()
    WHERE id = v_j.source_record_id AND payment_journal_id = p_journal_id
    RETURNING * INTO v_pr;

    IF FOUND THEN
      UPDATE public.payroll_items
      SET payment_status = 'paid', updated_at = now()
      WHERE payroll_run_id = v_pr.id AND payment_status = 'pending';

      INSERT INTO public.notifications (user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata)
      SELECT e.profile_id,
             'payroll_paid',
             'Payslip paid: ' || v_pr.title,
             'Your ' || v_pr.period_month || ' payslip (' || pi.payslip_no || ') for net pay ' || v_pr.currency || ' ' || to_char(pi.net_pay, 'FM999,999,990.00') || ' has been posted and marked paid.',
             false, 'in_app', 'sent', '/manage/payslips',
             jsonb_build_object('payroll_run_id', v_pr.id, 'run_code', v_pr.run_code, 'payslip_no', pi.payslip_no)
      FROM public.payroll_items pi
      JOIN public.employees e ON e.id = pi.employee_id
      WHERE pi.payroll_run_id = v_pr.id AND e.profile_id IS NOT NULL;
    END IF;
  END IF;

  -- Apply linked Fixed Asset depreciation schedule rows strictly upon GL execution
  IF v_j.source_entity = 'asset_depreciation' THEN
    FOR v_log IN
      SELECT * FROM public.fixed_asset_depreciation_logs
      WHERE journal_id = p_journal_id AND NOT applied
      FOR UPDATE
    LOOP
      UPDATE public.fixed_assets
      SET accumulated_depreciation = LEAST(
            GREATEST(reporting_cost - residual_value, 0),
            accumulated_depreciation + v_log.charge_amount
          ),
          last_depreciation_date = GREATEST(COALESCE(last_depreciation_date, v_log.period_date), v_log.period_date),
          last_depr_journal_id = p_journal_id,
          status = CASE
            WHEN (reporting_cost - LEAST(GREATEST(reporting_cost - residual_value, 0), accumulated_depreciation + v_log.charge_amount)) <= residual_value + 0.005
              AND status = 'active'
            THEN 'fully_depreciated'
            ELSE status
          END,
          updated_at = now()
      WHERE id = v_log.asset_id;

      UPDATE public.fixed_asset_depreciation_logs
      SET applied = true, applied_at = now()
      WHERE id = v_log.id;
    END LOOP;
  END IF;

  INSERT INTO public.accounting_audit_events (actor_id, event_type, entity_type, entity_id, after_data)
  VALUES (
    v_uid, 'journal_posted', 'accounting_journal', p_journal_id::text,
    jsonb_build_object(
      'journal_no', v_j.journal_no,
      'source_entity', v_j.source_entity,
      'source_record_id', v_j.source_record_id,
      'currency', v_j.currency,
      'reporting_currency', COALESCE(v_j.reporting_currency, v_cfg.reporting_currency),
      'exchange_rate', v_j.exchange_rate,
      'fx_rate_quote', v_j.fx_rate_quote,
      'fx_rate_source', v_j.fx_rate_source,
      'debit_total', v_dr,
      'credit_total', v_cr,
      'tx_debit_total', v_tx_dr,
      'tx_credit_total', v_tx_cr
    )
  );
END;
$$;

-- 4. Employee Register RPCs
CREATE OR REPLACE FUNCTION public.workspace_save_employee(p_values jsonb)
RETURNS public.employees
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_id uuid := nullif(trim(coalesce(p_values->>'id', '')), '')::uuid;
  v_old public.employees;
  v_new public.employees;
  v_name text := trim(coalesce(p_values->>'full_name', ''));
  v_email text := lower(trim(coalesce(p_values->>'email', '')));
  v_role text := coalesce(nullif(trim(coalesce(p_values->>'assigned_role', '')), ''), 'employee');
  v_cur text := upper(coalesce(nullif(trim(coalesce(p_values->>'pay_currency', '')), ''), 'USD'));
  v_code text := nullif(upper(trim(coalesce(p_values->>'employee_code', ''))), '');
  v_profile_id uuid := nullif(trim(coalesce(p_values->>'profile_id', '')), '')::uuid;
  v_actor_role text;
BEGIN
  SELECT role::text INTO v_actor_role
  FROM public.profiles
  WHERE id = v_uid AND NOT COALESCE(is_suspended, false);

  IF v_actor_role IS NULL OR v_actor_role NOT IN ('owner', 'admin', 'finance', 'hr') THEN
    RAISE EXCEPTION 'Only authorised Owner, Admin, Finance, or HR accounts can manage the employee register';
  END IF;

  IF length(v_name) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'Employee full name must be between 2 and 160 characters';
  END IF;
  IF length(v_email) < 3 OR position('@' IN v_email) = 0 THEN
    RAISE EXCEPTION 'A valid employee email address is required';
  END IF;
  IF v_cur !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Pay currency must be a valid 3-letter ISO code (e.g. USD, ZWG)';
  END IF;

  IF v_id IS NOT NULL THEN
    SELECT * INTO v_old FROM public.employees WHERE id = v_id FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Employee record not found';
    END IF;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.employees (
      employee_code, profile_id, full_name, preferred_name, email,
      phone_country_code, phone, whatsapp_number, date_of_birth, gender,
      nationality, national_id_number, passport_number, tax_id_number, nssa_number,
      residential_address, city, country,
      emergency_contact_name, emergency_contact_relationship, emergency_contact_phone,
      department, job_title, employment_type, assigned_role,
      start_date, probation_end_date, end_date, status, work_location, reporting_to,
      pay_frequency, pay_currency, base_salary, housing_allowance, transport_allowance,
      other_allowance, default_bonus, overtime_hourly_rate,
      tax_exempt, paye_rate, paye_fixed, apply_aids_levy, aids_levy_rate,
      nssa_employee_rate, nssa_employer_rate, nssa_ceiling,
      medical_aid_employee, medical_aid_employer, pension_employee_rate, pension_employer_rate,
      loan_deduction, other_deduction,
      payment_method, bank_name, bank_branch, bank_account_name, bank_account_number,
      bank_swift_iban, mobile_money_number, notes, created_by, updated_by
    ) VALUES (
      COALESCE(v_code, ''),
      CASE WHEN v_actor_role = 'owner' THEN v_profile_id ELSE NULL END,
      v_name,
      nullif(trim(coalesce(p_values->>'preferred_name', '')), ''),
      v_email,
      COALESCE(nullif(trim(coalesce(p_values->>'phone_country_code', '')), ''), '+263'),
      nullif(trim(coalesce(p_values->>'phone', '')), ''),
      nullif(trim(coalesce(p_values->>'whatsapp_number', '')), ''),
      nullif(trim(coalesce(p_values->>'date_of_birth', '')), '')::date,
      nullif(trim(coalesce(p_values->>'gender', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'nationality', '')), ''), 'Zimbabwean'),
      nullif(trim(coalesce(p_values->>'national_id_number', '')), ''),
      nullif(trim(coalesce(p_values->>'passport_number', '')), ''),
      nullif(trim(coalesce(p_values->>'tax_id_number', '')), ''),
      nullif(trim(coalesce(p_values->>'nssa_number', '')), ''),
      nullif(trim(coalesce(p_values->>'residential_address', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'city', '')), ''), 'Harare'),
      COALESCE(nullif(trim(coalesce(p_values->>'country', '')), ''), 'Zimbabwe'),
      nullif(trim(coalesce(p_values->>'emergency_contact_name', '')), ''),
      nullif(trim(coalesce(p_values->>'emergency_contact_relationship', '')), ''),
      nullif(trim(coalesce(p_values->>'emergency_contact_phone', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'department', '')), ''), 'Operations'),
      COALESCE(nullif(trim(coalesce(p_values->>'job_title', '')), ''), 'Staff Member'),
      COALESCE(nullif(trim(coalesce(p_values->>'employment_type', '')), ''), 'full_time'),
      v_role::public.user_role,
      COALESCE(nullif(trim(coalesce(p_values->>'start_date', '')), '')::date, CURRENT_DATE),
      nullif(trim(coalesce(p_values->>'probation_end_date', '')), '')::date,
      nullif(trim(coalesce(p_values->>'end_date', '')), '')::date,
      COALESCE(nullif(trim(coalesce(p_values->>'status', '')), ''), 'active'),
      COALESCE(nullif(trim(coalesce(p_values->>'work_location', '')), ''), 'Harare / Hybrid'),
      nullif(trim(coalesce(p_values->>'reporting_to', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'pay_frequency', '')), ''), 'monthly'),
      v_cur,
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'base_salary', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'housing_allowance', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'transport_allowance', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_allowance', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'default_bonus', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'overtime_hourly_rate', '')), '')::numeric, 0), 2)),
      COALESCE((p_values->>'tax_exempt')::boolean, false),
      GREATEST(0, LEAST(60, COALESCE(nullif(trim(coalesce(p_values->>'paye_rate', '')), '')::numeric, 0))),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'paye_fixed', '')), '')::numeric, 0), 2)),
      COALESCE((p_values->>'apply_aids_levy')::boolean, true),
      GREATEST(0, LEAST(20, COALESCE(nullif(trim(coalesce(p_values->>'aids_levy_rate', '')), '')::numeric, 3))),
      GREATEST(0, LEAST(25, COALESCE(nullif(trim(coalesce(p_values->>'nssa_employee_rate', '')), '')::numeric, 4.5))),
      GREATEST(0, LEAST(25, COALESCE(nullif(trim(coalesce(p_values->>'nssa_employer_rate', '')), '')::numeric, 4.5))),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'nssa_ceiling', '')), '')::numeric, 700), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employee', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employer', '')), '')::numeric, 0), 2)),
      GREATEST(0, LEAST(30, COALESCE(nullif(trim(coalesce(p_values->>'pension_employee_rate', '')), '')::numeric, 0))),
      GREATEST(0, LEAST(30, COALESCE(nullif(trim(coalesce(p_values->>'pension_employer_rate', '')), '')::numeric, 0))),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'loan_deduction', '')), '')::numeric, 0), 2)),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_deduction', '')), '')::numeric, 0), 2)),
      COALESCE(nullif(trim(coalesce(p_values->>'payment_method', '')), ''), 'bank_transfer'),
      nullif(trim(coalesce(p_values->>'bank_name', '')), ''),
      nullif(trim(coalesce(p_values->>'bank_branch', '')), ''),
      nullif(trim(coalesce(p_values->>'bank_account_name', '')), ''),
      nullif(trim(coalesce(p_values->>'bank_account_number', '')), ''),
      nullif(trim(coalesce(p_values->>'bank_swift_iban', '')), ''),
      nullif(trim(coalesce(p_values->>'mobile_money_number', '')), ''),
      nullif(trim(coalesce(p_values->>'notes', '')), ''),
      v_uid, v_uid
    )
    RETURNING * INTO v_new;
  ELSE
    UPDATE public.employees SET
      employee_code = COALESCE(v_code, employee_code),
      full_name = v_name,
      preferred_name = nullif(trim(coalesce(p_values->>'preferred_name', '')), ''),
      email = v_email,
      phone_country_code = COALESCE(nullif(trim(coalesce(p_values->>'phone_country_code', '')), ''), '+263'),
      phone = nullif(trim(coalesce(p_values->>'phone', '')), ''),
      whatsapp_number = nullif(trim(coalesce(p_values->>'whatsapp_number', '')), ''),
      date_of_birth = nullif(trim(coalesce(p_values->>'date_of_birth', '')), '')::date,
      gender = nullif(trim(coalesce(p_values->>'gender', '')), ''),
      nationality = COALESCE(nullif(trim(coalesce(p_values->>'nationality', '')), ''), 'Zimbabwean'),
      national_id_number = nullif(trim(coalesce(p_values->>'national_id_number', '')), ''),
      passport_number = nullif(trim(coalesce(p_values->>'passport_number', '')), ''),
      tax_id_number = nullif(trim(coalesce(p_values->>'tax_id_number', '')), ''),
      nssa_number = nullif(trim(coalesce(p_values->>'nssa_number', '')), ''),
      residential_address = nullif(trim(coalesce(p_values->>'residential_address', '')), ''),
      city = COALESCE(nullif(trim(coalesce(p_values->>'city', '')), ''), 'Harare'),
      country = COALESCE(nullif(trim(coalesce(p_values->>'country', '')), ''), 'Zimbabwe'),
      emergency_contact_name = nullif(trim(coalesce(p_values->>'emergency_contact_name', '')), ''),
      emergency_contact_relationship = nullif(trim(coalesce(p_values->>'emergency_contact_relationship', '')), ''),
      emergency_contact_phone = nullif(trim(coalesce(p_values->>'emergency_contact_phone', '')), ''),
      department = COALESCE(nullif(trim(coalesce(p_values->>'department', '')), ''), 'Operations'),
      job_title = COALESCE(nullif(trim(coalesce(p_values->>'job_title', '')), ''), 'Staff Member'),
      employment_type = COALESCE(nullif(trim(coalesce(p_values->>'employment_type', '')), ''), 'full_time'),
      assigned_role = v_role::public.user_role,
      start_date = COALESCE(nullif(trim(coalesce(p_values->>'start_date', '')), '')::date, start_date),
      probation_end_date = nullif(trim(coalesce(p_values->>'probation_end_date', '')), '')::date,
      end_date = nullif(trim(coalesce(p_values->>'end_date', '')), '')::date,
      status = COALESCE(nullif(trim(coalesce(p_values->>'status', '')), ''), 'active'),
      work_location = COALESCE(nullif(trim(coalesce(p_values->>'work_location', '')), ''), 'Harare / Hybrid'),
      reporting_to = nullif(trim(coalesce(p_values->>'reporting_to', '')), ''),
      pay_frequency = COALESCE(nullif(trim(coalesce(p_values->>'pay_frequency', '')), ''), 'monthly'),
      pay_currency = v_cur,
      base_salary = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'base_salary', '')), '')::numeric, 0), 2)),
      housing_allowance = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'housing_allowance', '')), '')::numeric, 0), 2)),
      transport_allowance = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'transport_allowance', '')), '')::numeric, 0), 2)),
      other_allowance = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_allowance', '')), '')::numeric, 0), 2)),
      default_bonus = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'default_bonus', '')), '')::numeric, 0), 2)),
      overtime_hourly_rate = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'overtime_hourly_rate', '')), '')::numeric, 0), 2)),
      tax_exempt = COALESCE((p_values->>'tax_exempt')::boolean, false),
      paye_rate = GREATEST(0, LEAST(60, COALESCE(nullif(trim(coalesce(p_values->>'paye_rate', '')), '')::numeric, 0))),
      paye_fixed = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'paye_fixed', '')), '')::numeric, 0), 2)),
      apply_aids_levy = COALESCE((p_values->>'apply_aids_levy')::boolean, true),
      aids_levy_rate = GREATEST(0, LEAST(20, COALESCE(nullif(trim(coalesce(p_values->>'aids_levy_rate', '')), '')::numeric, 3))),
      nssa_employee_rate = GREATEST(0, LEAST(25, COALESCE(nullif(trim(coalesce(p_values->>'nssa_employee_rate', '')), '')::numeric, 4.5))),
      nssa_employer_rate = GREATEST(0, LEAST(25, COALESCE(nullif(trim(coalesce(p_values->>'nssa_employer_rate', '')), '')::numeric, 4.5))),
      nssa_ceiling = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'nssa_ceiling', '')), '')::numeric, 700), 2)),
      medical_aid_employee = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employee', '')), '')::numeric, 0), 2)),
      medical_aid_employer = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employer', '')), '')::numeric, 0), 2)),
      pension_employee_rate = GREATEST(0, LEAST(30, COALESCE(nullif(trim(coalesce(p_values->>'pension_employee_rate', '')), '')::numeric, 0))),
      pension_employer_rate = GREATEST(0, LEAST(30, COALESCE(nullif(trim(coalesce(p_values->>'pension_employer_rate', '')), '')::numeric, 0))),
      loan_deduction = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'loan_deduction', '')), '')::numeric, 0), 2)),
      other_deduction = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_deduction', '')), '')::numeric, 0), 2)),
      payment_method = COALESCE(nullif(trim(coalesce(p_values->>'payment_method', '')), ''), 'bank_transfer'),
      bank_name = nullif(trim(coalesce(p_values->>'bank_name', '')), ''),
      bank_branch = nullif(trim(coalesce(p_values->>'bank_branch', '')), ''),
      bank_account_name = nullif(trim(coalesce(p_values->>'bank_account_name', '')), ''),
      bank_account_number = nullif(trim(coalesce(p_values->>'bank_account_number', '')), ''),
      bank_swift_iban = nullif(trim(coalesce(p_values->>'bank_swift_iban', '')), ''),
      mobile_money_number = nullif(trim(coalesce(p_values->>'mobile_money_number', '')), ''),
      notes = nullif(trim(coalesce(p_values->>'notes', '')), ''),
      updated_by = v_uid,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_new;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    CASE WHEN v_id IS NULL THEN 'employee_created' ELSE 'employee_updated' END,
    'employee',
    v_new.id::text,
    jsonb_build_object('employee_code', v_new.employee_code, 'full_name', v_new.full_name, 'department', v_new.department, 'status', v_new.status, 'assigned_role', v_new.assigned_role)
  );
  RETURN v_new;
END;
$$;

-- Owner-only RPC linking an employee record to an authenticated profile & syncing platform role access
CREATE OR REPLACE FUNCTION public.workspace_link_employee_access(
  p_employee_id uuid,
  p_profile_id uuid,
  p_sync_role text DEFAULT NULL,
  p_suspend boolean DEFAULT NULL
)
RETURNS public.employees
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_emp public.employees;
  v_prof public.profiles;
  v_active_owners integer;
  v_target_role text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner can link employee records to platform user accounts or change access roles';
  END IF;

  SELECT * INTO v_emp FROM public.employees WHERE id = p_employee_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Employee record not found';
  END IF;

  IF p_profile_id IS NULL THEN
    UPDATE public.employees
    SET profile_id = NULL, updated_by = v_uid, updated_at = now()
    WHERE id = p_employee_id
    RETURNING * INTO v_emp;

    INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
    VALUES (v_uid, 'employee_access_unlinked', 'employee', v_emp.id::text, jsonb_build_object('employee_code', v_emp.employee_code));
    RETURN v_emp;
  END IF;

  SELECT * INTO v_prof FROM public.profiles WHERE id = p_profile_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user account not found';
  END IF;

  IF EXISTS (SELECT 1 FROM public.employees WHERE profile_id = p_profile_id AND id <> p_employee_id) THEN
    RAISE EXCEPTION 'This user account is already linked to another employee record';
  END IF;

  v_target_role := COALESCE(nullif(trim(coalesce(p_sync_role, '')), ''), v_emp.assigned_role::text);

  -- Protect the last active owner from demotion or suspension
  IF v_prof.role::text = 'owner' AND (v_target_role <> 'owner' OR COALESCE(p_suspend, false)) THEN
    SELECT count(*) INTO v_active_owners
    FROM public.profiles
    WHERE role::text = 'owner' AND NOT COALESCE(is_suspended, false) AND id <> p_profile_id;
    IF v_active_owners < 1 THEN
      RAISE EXCEPTION 'Cannot demote or suspend the last active owner account';
    END IF;
  END IF;

  UPDATE public.profiles
  SET role = v_target_role::public.user_role,
      is_suspended = COALESCE(p_suspend, is_suspended)
  WHERE id = p_profile_id;

  UPDATE public.employees
  SET profile_id = p_profile_id,
      assigned_role = v_target_role::public.user_role,
      updated_by = v_uid,
      updated_at = now()
  WHERE id = p_employee_id
  RETURNING * INTO v_emp;

  INSERT INTO public.notifications (user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata)
  VALUES (
    p_profile_id,
    'employee_access_linked',
    'Staff account & payslip portal linked',
    'Your account has been linked to employee record ' || v_emp.employee_code || ' (' || v_emp.job_title || ') with role: ' || v_target_role || '.',
    false, 'in_app', 'sent', '/manage/payslips',
    jsonb_build_object('employee_id', v_emp.id, 'employee_code', v_emp.employee_code, 'role', v_target_role)
  );

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid, 'employee_access_linked', 'employee', v_emp.id::text,
    jsonb_build_object('employee_code', v_emp.employee_code, 'profile_id', p_profile_id, 'previous_role', v_prof.role, 'new_role', v_target_role, 'suspended', p_suspend)
  );

  RETURN v_emp;
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_import_employees(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_row jsonb;
  v_existing_id uuid;
  v_code text;
  v_email text;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
BEGIN
  IF NOT public.payroll_active_staff() THEN
    RAISE EXCEPTION 'Not authorised to import employees';
  END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Provide between 1 and 500 employee rows per import';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_code := nullif(upper(trim(coalesce(v_row->>'employee_code', ''))), '');
    v_email := lower(trim(coalesce(v_row->>'email', '')));
    IF length(trim(coalesce(v_row->>'full_name', ''))) < 2 OR length(v_email) < 3 OR position('@' IN v_email) = 0 THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    v_existing_id := NULL;
    IF v_code IS NOT NULL THEN
      SELECT id INTO v_existing_id FROM public.employees WHERE employee_code = v_code LIMIT 1;
    END IF;
    IF v_existing_id IS NULL THEN
      SELECT id INTO v_existing_id FROM public.employees WHERE lower(email) = v_email LIMIT 1;
    END IF;

    IF v_existing_id IS NOT NULL THEN
      PERFORM public.workspace_save_employee(v_row || jsonb_build_object('id', v_existing_id::text));
      v_updated := v_updated + 1;
    ELSE
      PERFORM public.workspace_save_employee(v_row - 'id');
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_delete_employee(p_employee_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_emp public.employees;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner can delete an employee record';
  END IF;
  SELECT * INTO v_emp FROM public.employees WHERE id = p_employee_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Employee not found'; END IF;
  IF EXISTS (SELECT 1 FROM public.payroll_items WHERE employee_id = p_employee_id) THEN
    RAISE EXCEPTION 'Cannot delete an employee with payroll history; change their status to terminated instead';
  END IF;
  DELETE FROM public.employees WHERE id = p_employee_id;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'employee_deleted', 'employee', p_employee_id::text, jsonb_build_object('employee_code', v_emp.employee_code, 'full_name', v_emp.full_name));
END;
$$;

-- 5. Payroll Calculation & Run RPCs
CREATE OR REPLACE FUNCTION public.recompute_payroll_run_totals(p_run_id uuid)
RETURNS public.payroll_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_run public.payroll_runs;
  v_agg record;
BEGIN
  SELECT * INTO v_run FROM public.payroll_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;

  SELECT
    count(*)::integer AS cnt,
    COALESCE(sum(basic_salary), 0) AS basic,
    COALESCE(sum(housing_allowance + transport_allowance + other_allowance), 0) AS allow_tot,
    COALESCE(sum(overtime_pay + bonus + commission + reimbursements), 0) AS ot_bonus,
    COALESCE(sum(gross_pay), 0) AS gross,
    COALESCE(sum(paye_tax), 0) AS paye,
    COALESCE(sum(aids_levy), 0) AS aids,
    COALESCE(sum(nssa_employee), 0) AS nssa_ee,
    COALESCE(sum(medical_aid_employee), 0) AS med_ee,
    COALESCE(sum(pension_employee), 0) AS pen_ee,
    COALESCE(sum(loan_deduction + unpaid_leave_deduction + other_deduction), 0) AS oth_ded,
    COALESCE(sum(total_deductions), 0) AS ded_tot,
    COALESCE(sum(net_pay), 0) AS net,
    COALESCE(sum(nssa_employer), 0) AS nssa_er,
    COALESCE(sum(medical_aid_employer), 0) AS med_er,
    COALESCE(sum(pension_employer), 0) AS pen_er,
    COALESCE(sum(total_employer_contrib), 0) AS er_tot,
    COALESCE(sum(cost_to_company), 0) AS ctc
  INTO v_agg
  FROM public.payroll_items
  WHERE payroll_run_id = p_run_id;

  UPDATE public.payroll_runs SET
    employee_count = v_agg.cnt,
    total_basic = round(v_agg.basic, 2),
    total_allowances = round(v_agg.allow_tot, 2),
    total_overtime_bonus = round(v_agg.ot_bonus, 2),
    total_gross = round(v_agg.gross, 2),
    total_paye = round(v_agg.paye, 2),
    total_aids_levy = round(v_agg.aids, 2),
    total_nssa_employee = round(v_agg.nssa_ee, 2),
    total_medical_employee = round(v_agg.med_ee, 2),
    total_pension_employee = round(v_agg.pen_ee, 2),
    total_other_deductions = round(v_agg.oth_ded, 2),
    total_deductions = round(v_agg.ded_tot, 2),
    total_net = round(v_agg.net, 2),
    total_nssa_employer = round(v_agg.nssa_er, 2),
    total_medical_employer = round(v_agg.med_er, 2),
    total_pension_employer = round(v_agg.pen_er, 2),
    total_employer_cost = round(v_agg.er_tot, 2),
    total_cost_to_company = round(v_agg.ctc, 2),
    reporting_total_gross = private.accounting_translate_amount(v_agg.gross, currency, reporting_currency, exchange_rate, fx_rate_quote, 2),
    reporting_total_net = private.accounting_translate_amount(v_agg.net, currency, reporting_currency, exchange_rate, fx_rate_quote, 2),
    reporting_total_ctc = private.accounting_translate_amount(v_agg.ctc, currency, reporting_currency, exchange_rate, fx_rate_quote, 2),
    updated_at = now()
  WHERE id = p_run_id
  RETURNING * INTO v_run;

  RETURN v_run;
END;
$$;

CREATE OR REPLACE FUNCTION public.generate_monthly_payroll_run(p_input jsonb)
RETURNS public.payroll_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_cfg public.accounting_configuration;
  v_month text := trim(coalesce(p_input->>'period_month', to_char(CURRENT_DATE, 'YYYY-MM')));
  v_start date;
  v_end date;
  v_pay_date date;
  v_cur text;
  v_rep_cur text;
  v_rate numeric(20,8) := 1;
  v_quote text := 'tx_per_reporting';
  v_fx_source text;
  v_title text;
  v_run_code text;
  v_run_id uuid;
  v_emp record;
  v_gross numeric(14,2);
  v_nssa_base numeric(14,2);
  v_nssa_ee numeric(14,2);
  v_nssa_er numeric(14,2);
  v_pen_ee numeric(14,2);
  v_pen_er numeric(14,2);
  v_paye numeric(14,2);
  v_aids numeric(14,2);
  v_ded numeric(14,2);
  v_net numeric(14,2);
  v_er numeric(14,2);
  v_ctc numeric(14,2);
  v_include_all_active boolean := COALESCE((p_input->>'include_employees')::boolean, true);
  v_seq integer;
  v_run public.payroll_runs;
BEGIN
  IF NOT public.payroll_active_staff() THEN
    RAISE EXCEPTION 'Only authorised Owner, Admin, Finance, or HR accounts can create monthly payroll runs';
  END IF;
  IF v_month !~ '^\d{4}-(0[1-9]|1[0-2])$' THEN
    RAISE EXCEPTION 'Period month must be formatted as YYYY-MM (e.g. 2026-12)';
  END IF;

  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  v_rep_cur := upper(COALESCE(v_cfg.reporting_currency, 'USD'));
  v_cur := upper(COALESCE(nullif(trim(coalesce(p_input->>'currency', '')), ''), v_rep_cur));
  IF v_cur !~ '^[A-Z]{3}$' THEN
    RAISE EXCEPTION 'Invalid 3-letter payroll currency';
  END IF;

  v_start := to_date(v_month || '-01', 'YYYY-MM-DD');
  v_end := (v_start + interval '1 month - 1 day')::date;
  v_pay_date := COALESCE(nullif(trim(coalesce(p_input->>'pay_date', '')), '')::date, v_end);

  IF v_cur <> v_rep_cur THEN
    v_rate := nullif(trim(coalesce(p_input->>'exchange_rate', '')), '')::numeric;
    v_quote := COALESCE(nullif(trim(coalesce(p_input->>'fx_rate_quote', '')), ''), 'tx_per_reporting');
    v_fx_source := nullif(trim(coalesce(p_input->>'fx_rate_source', '')), '');
    IF v_rate IS NULL OR v_rate <= 0 THEN
      RAISE EXCEPTION 'Enter a positive spot exchange rate for % payroll', v_cur;
    END IF;
    IF v_fx_source IS NULL OR length(v_fx_source) < 3 THEN
      v_fx_source := 'RBZ official interbank mid-rate';
    END IF;
  END IF;

  v_title := COALESCE(
    nullif(trim(coalesce(p_input->>'title', '')), ''),
    'Monthly Payroll — ' || trim(to_char(v_start, 'FMMonth YYYY')) || ' (' || v_cur || ')'
  );

  SELECT count(*) + 1 INTO v_seq FROM public.payroll_runs WHERE period_month = v_month;
  v_run_code := 'ASP-PR-' || replace(v_month, '-', '') || '-' || lpad(v_seq::text, 2, '0');
  WHILE EXISTS (SELECT 1 FROM public.payroll_runs WHERE run_code = v_run_code) LOOP
    v_seq := v_seq + 1;
    v_run_code := 'ASP-PR-' || replace(v_month, '-', '') || '-' || lpad(v_seq::text, 2, '0');
  END LOOP;

  INSERT INTO public.payroll_runs (
    run_code, period_month, period_start, period_end, pay_date, title,
    currency, reporting_currency, exchange_rate, fx_rate_quote, fx_rate_source, fx_rate_date,
    status, prepared_by, notes
  ) VALUES (
    v_run_code, v_month, v_start, v_end, v_pay_date, v_title,
    v_cur, v_rep_cur, v_rate, v_quote, v_fx_source, v_pay_date,
    'draft', v_uid, nullif(trim(coalesce(p_input->>'notes', '')), '')
  )
  RETURNING id INTO v_run_id;

  IF v_include_all_active THEN
    FOR v_emp IN
      SELECT * FROM public.employees
      WHERE status = 'active'
        AND pay_currency = v_cur
        AND start_date <= v_end
        AND (end_date IS NULL OR end_date >= v_start)
      ORDER BY employee_code
    LOOP
      v_gross := round(
        v_emp.base_salary + v_emp.housing_allowance + v_emp.transport_allowance + v_emp.other_allowance + v_emp.default_bonus,
        2
      );
      v_nssa_base := CASE
        WHEN v_emp.nssa_ceiling > 0 THEN LEAST(v_emp.base_salary, v_emp.nssa_ceiling)
        ELSE v_emp.base_salary
      END;
      v_nssa_ee := round(v_nssa_base * v_emp.nssa_employee_rate / 100.0, 2);
      v_nssa_er := round(v_nssa_base * v_emp.nssa_employer_rate / 100.0, 2);
      v_pen_ee := round(v_emp.base_salary * v_emp.pension_employee_rate / 100.0, 2);
      v_pen_er := round(v_emp.base_salary * v_emp.pension_employer_rate / 100.0, 2);
      IF v_emp.tax_exempt THEN
        v_paye := 0;
        v_aids := 0;
      ELSE
        v_paye := CASE
          WHEN v_emp.paye_fixed > 0 THEN v_emp.paye_fixed
          ELSE round(GREATEST(0, v_gross - v_nssa_ee - v_pen_ee) * v_emp.paye_rate / 100.0, 2)
        END;
        v_aids := CASE
          WHEN v_emp.apply_aids_levy THEN round(v_paye * v_emp.aids_levy_rate / 100.0, 2)
          ELSE 0
        END;
      END IF;
      v_ded := round(v_paye + v_aids + v_nssa_ee + v_emp.medical_aid_employee + v_pen_ee + v_emp.loan_deduction + v_emp.other_deduction, 2);
      v_net := round(v_gross - v_ded, 2);
      v_er := round(v_nssa_er + v_emp.medical_aid_employer + v_pen_er, 2);
      v_ctc := round(v_gross + v_er, 2);

      INSERT INTO public.payroll_items (
        payroll_run_id, employee_id, payslip_no,
        employee_code, full_name, email, department, job_title, employment_type,
        national_id_number, tax_id_number, nssa_number,
        payment_method, bank_name, bank_account_name, bank_account_number, mobile_money_number,
        standard_days, days_worked,
        basic_salary, housing_allowance, transport_allowance, other_allowance,
        overtime_hours, overtime_pay, bonus, commission, reimbursements, gross_pay,
        paye_tax, aids_levy, nssa_employee, medical_aid_employee, pension_employee,
        loan_deduction, unpaid_leave_deduction, other_deduction, total_deductions, net_pay,
        nssa_employer, medical_aid_employer, pension_employer, total_employer_contrib, cost_to_company
      ) VALUES (
        v_run_id, v_emp.id,
        'PS-' || replace(v_month, '-', '') || '-' || regexp_replace(v_emp.employee_code, '^ASP-', ''),
        v_emp.employee_code, v_emp.full_name, v_emp.email, v_emp.department, v_emp.job_title, v_emp.employment_type,
        v_emp.national_id_number, v_emp.tax_id_number, v_emp.nssa_number,
        v_emp.payment_method, v_emp.bank_name, v_emp.bank_account_name, v_emp.bank_account_number, v_emp.mobile_money_number,
        22, 22,
        v_emp.base_salary, v_emp.housing_allowance, v_emp.transport_allowance, v_emp.other_allowance,
        0, 0, v_emp.default_bonus, 0, 0, v_gross,
        v_paye, v_aids, v_nssa_ee, v_emp.medical_aid_employee, v_pen_ee,
        v_emp.loan_deduction, 0, v_emp.other_deduction, v_ded, v_net,
        v_nssa_er, v_emp.medical_aid_employer, v_pen_er, v_er, v_ctc
      );
    END LOOP;
  END IF;

  v_run := public.recompute_payroll_run_totals(v_run_id);

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'payroll_run_created', 'payroll_run', v_run_id::text, jsonb_build_object('run_code', v_run.run_code, 'period_month', v_month, 'currency', v_cur, 'employee_count', v_run.employee_count, 'total_net', v_run.total_net));

  RETURN v_run;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_payroll_item(p_values jsonb)
RETURNS public.payroll_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_item_id uuid := nullif(trim(coalesce(p_values->>'id', '')), '')::uuid;
  v_run_id uuid := nullif(trim(coalesce(p_values->>'payroll_run_id', '')), '')::uuid;
  v_emp_id uuid := nullif(trim(coalesce(p_values->>'employee_id', '')), '')::uuid;
  v_run public.payroll_runs;
  v_emp public.employees;
  v_item public.payroll_items;
  v_basic numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'basic_salary', '')), '')::numeric, 0), 2));
  v_housing numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'housing_allowance', '')), '')::numeric, 0), 2));
  v_transport numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'transport_allowance', '')), '')::numeric, 0), 2));
  v_other_allow numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_allowance', '')), '')::numeric, 0), 2));
  v_ot_hrs numeric(8,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'overtime_hours', '')), '')::numeric, 0), 2));
  v_ot_pay numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'overtime_pay', '')), '')::numeric, 0), 2));
  v_bonus numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'bonus', '')), '')::numeric, 0), 2));
  v_comm numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'commission', '')), '')::numeric, 0), 2));
  v_reimb numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'reimbursements', '')), '')::numeric, 0), 2));
  v_paye numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'paye_tax', '')), '')::numeric, 0), 2));
  v_aids numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'aids_levy', '')), '')::numeric, 0), 2));
  v_nssa_ee numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'nssa_employee', '')), '')::numeric, 0), 2));
  v_med_ee numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employee', '')), '')::numeric, 0), 2));
  v_pen_ee numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'pension_employee', '')), '')::numeric, 0), 2));
  v_loan numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'loan_deduction', '')), '')::numeric, 0), 2));
  v_unpaid numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'unpaid_leave_deduction', '')), '')::numeric, 0), 2));
  v_other_ded numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'other_deduction', '')), '')::numeric, 0), 2));
  v_nssa_er numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'nssa_employer', '')), '')::numeric, 0), 2));
  v_med_er numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'medical_aid_employer', '')), '')::numeric, 0), 2));
  v_pen_er numeric(14,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'pension_employer', '')), '')::numeric, 0), 2));
  v_gross numeric(14,2);
  v_ded numeric(14,2);
  v_net numeric(14,2);
  v_er numeric(14,2);
  v_ctc numeric(14,2);
  v_emp_code text;
  v_full_name text;
BEGIN
  IF NOT public.payroll_active_staff() THEN
    RAISE EXCEPTION 'Not authorised to edit payroll lines';
  END IF;

  IF v_item_id IS NOT NULL THEN
    SELECT payroll_run_id INTO v_run_id FROM public.payroll_items WHERE id = v_item_id;
  END IF;

  SELECT * INTO v_run FROM public.payroll_runs WHERE id = v_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;
  IF v_run.status NOT IN ('draft', 'reviewed') THEN
    RAISE EXCEPTION 'Only draft or in-review payroll runs can be edited (current status: %)', v_run.status;
  END IF;

  v_gross := round(v_basic + v_housing + v_transport + v_other_allow + v_ot_pay + v_bonus + v_comm + v_reimb, 2);
  v_ded := round(v_paye + v_aids + v_nssa_ee + v_med_ee + v_pen_ee + v_loan + v_unpaid + v_other_ded, 2);
  v_net := round(v_gross - v_ded, 2);
  v_er := round(v_nssa_er + v_med_er + v_pen_er, 2);
  v_ctc := round(v_gross + v_er, 2);

  IF v_item_id IS NULL THEN
    IF v_emp_id IS NOT NULL THEN
      SELECT * INTO v_emp FROM public.employees WHERE id = v_emp_id;
    END IF;
    v_emp_code := upper(trim(COALESCE(nullif(trim(coalesce(p_values->>'employee_code', '')), ''), v_emp.employee_code, 'MANUAL-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))));
    v_full_name := trim(COALESCE(nullif(trim(coalesce(p_values->>'full_name', '')), ''), v_emp.full_name, ''));
    IF length(v_full_name) < 2 THEN
      RAISE EXCEPTION 'Employee full name is required';
    END IF;

    INSERT INTO public.payroll_items (
      payroll_run_id, employee_id, payslip_no,
      employee_code, full_name, email, department, job_title, employment_type,
      national_id_number, tax_id_number, nssa_number,
      payment_method, bank_name, bank_account_name, bank_account_number, mobile_money_number,
      standard_days, days_worked,
      basic_salary, housing_allowance, transport_allowance, other_allowance,
      overtime_hours, overtime_pay, bonus, commission, reimbursements, gross_pay,
      paye_tax, aids_levy, nssa_employee, medical_aid_employee, pension_employee,
      loan_deduction, unpaid_leave_deduction, other_deduction, total_deductions, net_pay,
      nssa_employer, medical_aid_employer, pension_employer, total_employer_contrib, cost_to_company,
      payment_status, payment_ref, notes
    ) VALUES (
      v_run_id, v_emp.id,
      'PS-' || replace(v_run.period_month, '-', '') || '-' || regexp_replace(v_emp_code, '^ASP-', ''),
      v_emp_code, v_full_name,
      COALESCE(nullif(trim(coalesce(p_values->>'email', '')), ''), v_emp.email),
      COALESCE(nullif(trim(coalesce(p_values->>'department', '')), ''), v_emp.department, 'Operations'),
      COALESCE(nullif(trim(coalesce(p_values->>'job_title', '')), ''), v_emp.job_title, 'Staff Member'),
      COALESCE(nullif(trim(coalesce(p_values->>'employment_type', '')), ''), v_emp.employment_type, 'full_time'),
      COALESCE(nullif(trim(coalesce(p_values->>'national_id_number', '')), ''), v_emp.national_id_number),
      COALESCE(nullif(trim(coalesce(p_values->>'tax_id_number', '')), ''), v_emp.tax_id_number),
      COALESCE(nullif(trim(coalesce(p_values->>'nssa_number', '')), ''), v_emp.nssa_number),
      COALESCE(nullif(trim(coalesce(p_values->>'payment_method', '')), ''), v_emp.payment_method, 'bank_transfer'),
      COALESCE(nullif(trim(coalesce(p_values->>'bank_name', '')), ''), v_emp.bank_name),
      COALESCE(nullif(trim(coalesce(p_values->>'bank_account_name', '')), ''), v_emp.bank_account_name),
      COALESCE(nullif(trim(coalesce(p_values->>'bank_account_number', '')), ''), v_emp.bank_account_number),
      COALESCE(nullif(trim(coalesce(p_values->>'mobile_money_number', '')), ''), v_emp.mobile_money_number),
      COALESCE(nullif(trim(coalesce(p_values->>'standard_days', '')), '')::numeric, 22),
      COALESCE(nullif(trim(coalesce(p_values->>'days_worked', '')), '')::numeric, 22),
      v_basic, v_housing, v_transport, v_other_allow,
      v_ot_hrs, v_ot_pay, v_bonus, v_comm, v_reimb, v_gross,
      v_paye, v_aids, v_nssa_ee, v_med_ee, v_pen_ee,
      v_loan, v_unpaid, v_other_ded, v_ded, v_net,
      v_nssa_er, v_med_er, v_pen_er, v_er, v_ctc,
      COALESCE(nullif(trim(coalesce(p_values->>'payment_status', '')), ''), 'pending'),
      nullif(trim(coalesce(p_values->>'payment_ref', '')), ''),
      nullif(trim(coalesce(p_values->>'notes', '')), '')
    )
    ON CONFLICT (payroll_run_id, employee_code) DO UPDATE SET
      full_name = EXCLUDED.full_name,
      standard_days = EXCLUDED.standard_days,
      days_worked = EXCLUDED.days_worked,
      basic_salary = EXCLUDED.basic_salary,
      housing_allowance = EXCLUDED.housing_allowance,
      transport_allowance = EXCLUDED.transport_allowance,
      other_allowance = EXCLUDED.other_allowance,
      overtime_hours = EXCLUDED.overtime_hours,
      overtime_pay = EXCLUDED.overtime_pay,
      bonus = EXCLUDED.bonus,
      commission = EXCLUDED.commission,
      reimbursements = EXCLUDED.reimbursements,
      gross_pay = EXCLUDED.gross_pay,
      paye_tax = EXCLUDED.paye_tax,
      aids_levy = EXCLUDED.aids_levy,
      nssa_employee = EXCLUDED.nssa_employee,
      medical_aid_employee = EXCLUDED.medical_aid_employee,
      pension_employee = EXCLUDED.pension_employee,
      loan_deduction = EXCLUDED.loan_deduction,
      unpaid_leave_deduction = EXCLUDED.unpaid_leave_deduction,
      other_deduction = EXCLUDED.other_deduction,
      total_deductions = EXCLUDED.total_deductions,
      net_pay = EXCLUDED.net_pay,
      nssa_employer = EXCLUDED.nssa_employer,
      medical_aid_employer = EXCLUDED.medical_aid_employer,
      pension_employer = EXCLUDED.pension_employer,
      total_employer_contrib = EXCLUDED.total_employer_contrib,
      cost_to_company = EXCLUDED.cost_to_company,
      notes = EXCLUDED.notes,
      updated_at = now()
    RETURNING * INTO v_item;
  ELSE
    UPDATE public.payroll_items SET
      standard_days = COALESCE(nullif(trim(coalesce(p_values->>'standard_days', '')), '')::numeric, standard_days),
      days_worked = COALESCE(nullif(trim(coalesce(p_values->>'days_worked', '')), '')::numeric, days_worked),
      basic_salary = v_basic,
      housing_allowance = v_housing,
      transport_allowance = v_transport,
      other_allowance = v_other_allow,
      overtime_hours = v_ot_hrs,
      overtime_pay = v_ot_pay,
      bonus = v_bonus,
      commission = v_comm,
      reimbursements = v_reimb,
      gross_pay = v_gross,
      paye_tax = v_paye,
      aids_levy = v_aids,
      nssa_employee = v_nssa_ee,
      medical_aid_employee = v_med_ee,
      pension_employee = v_pen_ee,
      loan_deduction = v_loan,
      unpaid_leave_deduction = v_unpaid,
      other_deduction = v_other_ded,
      total_deductions = v_ded,
      net_pay = v_net,
      nssa_employer = v_nssa_er,
      medical_aid_employer = v_med_er,
      pension_employer = v_pen_er,
      total_employer_contrib = v_er,
      cost_to_company = v_ctc,
      payment_status = COALESCE(nullif(trim(coalesce(p_values->>'payment_status', '')), ''), payment_status),
      payment_ref = COALESCE(nullif(trim(coalesce(p_values->>'payment_ref', '')), ''), payment_ref),
      notes = nullif(trim(coalesce(p_values->>'notes', '')), ''),
      updated_at = now()
    WHERE id = v_item_id
    RETURNING * INTO v_item;
  END IF;

  PERFORM public.recompute_payroll_run_totals(v_run_id);
  RETURN v_item;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_payroll_item(p_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_run_id uuid;
  v_status text;
BEGIN
  IF NOT public.payroll_active_staff() THEN RAISE EXCEPTION 'Not authorised'; END IF;
  SELECT pi.payroll_run_id, pr.status INTO v_run_id, v_status
  FROM public.payroll_items pi
  JOIN public.payroll_runs pr ON pr.id = pi.payroll_run_id
  WHERE pi.id = p_item_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payslip line not found'; END IF;
  IF v_status NOT IN ('draft', 'reviewed') THEN
    RAISE EXCEPTION 'Cannot remove lines from an approved, posted, or paid payroll run';
  END IF;
  DELETE FROM public.payroll_items WHERE id = p_item_id;
  PERFORM public.recompute_payroll_run_totals(v_run_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_payroll_items(p_run_id uuid, p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_row jsonb;
  v_emp_id uuid;
  v_code text;
  v_email text;
  v_count integer := 0;
  v_skipped integer := 0;
BEGIN
  IF NOT public.payroll_active_staff() THEN RAISE EXCEPTION 'Not authorised to import payroll items'; END IF;
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Provide between 1 and 500 rows per payroll import';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_code := nullif(upper(trim(coalesce(v_row->>'employee_code', ''))), '');
    v_email := nullif(lower(trim(coalesce(v_row->>'email', ''))), '');
    v_emp_id := NULL;
    IF v_code IS NOT NULL THEN
      SELECT id INTO v_emp_id FROM public.employees WHERE employee_code = v_code LIMIT 1;
    END IF;
    IF v_emp_id IS NULL AND v_email IS NOT NULL THEN
      SELECT id INTO v_emp_id FROM public.employees WHERE lower(email) = v_email LIMIT 1;
    END IF;
    IF v_emp_id IS NULL AND length(trim(coalesce(v_row->>'full_name', ''))) < 2 THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;

    PERFORM public.save_payroll_item(
      (v_row - 'id') || jsonb_build_object(
        'payroll_run_id', p_run_id::text,
        'employee_id', COALESCE(v_emp_id::text, '')
      )
    );
    v_count := v_count + 1;
  END LOOP;

  RETURN jsonb_build_object('imported', v_count, 'skipped', v_skipped);
END;
$$;

CREATE OR REPLACE FUNCTION public.transition_payroll_run(
  p_run_id uuid,
  p_action text,
  p_note text DEFAULT NULL
)
RETURNS public.payroll_runs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_run public.payroll_runs;
  v_has_posted_journal boolean := false;
BEGIN
  SELECT role::text INTO v_role FROM public.profiles WHERE id = v_uid AND NOT COALESCE(is_suspended, false);
  IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'finance', 'hr') THEN
    RAISE EXCEPTION 'Not authorised to manage payroll runs';
  END IF;

  SELECT * INTO v_run FROM public.payroll_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;

  IF p_action = 'submit_review' THEN
    IF v_run.status <> 'draft' THEN RAISE EXCEPTION 'Only draft runs can be submitted for review'; END IF;
    IF v_run.employee_count = 0 THEN RAISE EXCEPTION 'Add at least one employee payslip before submitting'; END IF;
    UPDATE public.payroll_runs
    SET status = 'reviewed', reviewed_by = v_uid, reviewed_at = now(),
        notes = COALESCE(nullif(trim(coalesce(p_note, '')), ''), notes), updated_at = now()
    WHERE id = p_run_id RETURNING * INTO v_run;

  ELSIF p_action = 'approve' THEN
    IF v_role <> 'owner' THEN RAISE EXCEPTION 'Only an active owner can approve a monthly payroll run'; END IF;
    IF v_run.status NOT IN ('draft', 'reviewed') THEN RAISE EXCEPTION 'Run must be draft or reviewed before approval'; END IF;
    IF v_run.employee_count = 0 THEN RAISE EXCEPTION 'Cannot approve an empty payroll run'; END IF;
    UPDATE public.payroll_runs
    SET status = 'approved', approved_by = v_uid, approved_at = now(),
        notes = COALESCE(nullif(trim(coalesce(p_note, '')), ''), notes), updated_at = now()
    WHERE id = p_run_id RETURNING * INTO v_run;

    -- Notify linked employees that their payslip is approved and available
    INSERT INTO public.notifications (user_id, type, title, body, is_read, channel, delivery_status, action_url, metadata)
    SELECT e.profile_id,
           'payroll_approved',
           'Payslip ready: ' || v_run.title,
           'Your ' || v_run.period_month || ' payslip (' || pi.payslip_no || ') is approved. Net pay: ' || v_run.currency || ' ' || to_char(pi.net_pay, 'FM999,999,990.00') || '.',
           false, 'in_app', 'sent', '/manage/payslips',
           jsonb_build_object('payroll_run_id', v_run.id, 'run_code', v_run.run_code, 'payslip_no', pi.payslip_no)
    FROM public.payroll_items pi
    JOIN public.employees e ON e.id = pi.employee_id
    WHERE pi.payroll_run_id = v_run.id AND e.profile_id IS NOT NULL;

  ELSIF p_action = 'return_draft' THEN
    IF v_role NOT IN ('owner', 'finance') THEN RAISE EXCEPTION 'Only owner or finance can return a run to draft'; END IF;
    IF v_run.status NOT IN ('reviewed', 'approved') THEN RAISE EXCEPTION 'Posted, paid, or voided runs cannot be returned to draft'; END IF;
    UPDATE public.payroll_runs
    SET status = 'draft', approved_by = NULL, approved_at = NULL,
        notes = COALESCE(nullif(trim(coalesce(p_note, '')), ''), notes), updated_at = now()
    WHERE id = p_run_id RETURNING * INTO v_run;

  ELSIF p_action = 'mark_paid_manual' THEN
    IF v_role <> 'owner' THEN RAISE EXCEPTION 'Only an owner can mark payroll as paid'; END IF;
    IF v_run.status NOT IN ('approved', 'posted') THEN RAISE EXCEPTION 'Approve or post payroll before marking paid'; END IF;
    UPDATE public.payroll_runs
    SET status = 'paid', paid_at = now(),
        payment_reference = COALESCE(nullif(trim(coalesce(p_note, '')), ''), payment_reference), updated_at = now()
    WHERE id = p_run_id RETURNING * INTO v_run;
    UPDATE public.payroll_items SET payment_status = 'paid', updated_at = now()
    WHERE payroll_run_id = p_run_id AND payment_status = 'pending';

  ELSIF p_action = 'void' THEN
    IF v_role <> 'owner' THEN RAISE EXCEPTION 'Only an owner can void a payroll run'; END IF;
    SELECT EXISTS (
      SELECT 1 FROM public.accounting_journals
      WHERE id IN (v_run.accrual_journal_id, v_run.payment_journal_id) AND status = 'posted'
    ) INTO v_has_posted_journal;
    IF v_has_posted_journal THEN
      RAISE EXCEPTION 'This payroll run has a posted GL journal. Post a linked journal reversal under Accounting first.';
    END IF;
    UPDATE public.payroll_runs
    SET status = 'voided',
        notes = COALESCE(nullif(trim(coalesce(p_note, '')), ''), notes), updated_at = now()
    WHERE id = p_run_id RETURNING * INTO v_run;
  ELSE
    RAISE EXCEPTION 'Unknown payroll action: %', p_action;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'payroll_run_' || p_action, 'payroll_run', p_run_id::text, jsonb_build_object('run_code', v_run.run_code, 'status', v_run.status, 'note', p_note));

  RETURN v_run;
END;
$$;

-- Prepare balanced IAS 19 monthly payroll accrual journal in accounting_journals
CREATE OR REPLACE FUNCTION public.prepare_payroll_accrual_journal(p_run_id uuid, p_accounts jsonb)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_run public.payroll_runs;
  v_sal_acct uuid := nullif(trim(coalesce(p_accounts->>'salary_expense_account_id', '')), '')::uuid;
  v_allow_acct uuid := nullif(trim(coalesce(p_accounts->>'allowance_expense_account_id', '')), '')::uuid;
  v_er_acct uuid := nullif(trim(coalesce(p_accounts->>'employer_contrib_expense_account_id', '')), '')::uuid;
  v_net_acct uuid := nullif(trim(coalesce(p_accounts->>'net_pay_liability_account_id', '')), '')::uuid;
  v_paye_acct uuid := nullif(trim(coalesce(p_accounts->>'paye_liability_account_id', '')), '')::uuid;
  v_nssa_acct uuid := nullif(trim(coalesce(p_accounts->>'nssa_liability_account_id', '')), '')::uuid;
  v_oth_acct uuid := nullif(trim(coalesce(p_accounts->>'other_deductions_liability_account_id', '')), '')::uuid;
  v_lines jsonb := '[]'::jsonb;
  v_sal_plus_ot numeric(16,2);
  v_paye_plus_aids numeric(16,2);
  v_nssa_total numeric(16,2);
  v_other_total numeric(16,2);
  v_journal_id uuid;
BEGIN
  SELECT * INTO v_run FROM public.payroll_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;
  IF v_run.status NOT IN ('approved', 'reviewed') THEN
    RAISE EXCEPTION 'Approve the payroll run before preparing its General Ledger accrual journal';
  END IF;
  IF v_run.accrual_journal_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.accounting_journals WHERE id = v_run.accrual_journal_id AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'An active payroll accrual journal is already linked to this run';
  END IF;
  IF v_run.total_gross <= 0 THEN
    RAISE EXCEPTION 'Payroll run gross total must be greater than zero';
  END IF;
  IF v_sal_acct IS NULL OR v_net_acct IS NULL THEN
    RAISE EXCEPTION 'Select active reviewed accounts for Salary Expense and Net Salaries Payable';
  END IF;

  v_allow_acct := COALESCE(v_allow_acct, v_sal_acct);
  v_er_acct := COALESCE(v_er_acct, v_sal_acct);
  v_paye_acct := COALESCE(v_paye_acct, v_net_acct);
  v_nssa_acct := COALESCE(v_nssa_acct, v_paye_acct);
  v_oth_acct := COALESCE(v_oth_acct, v_net_acct);

  -- DEBITS (Total Cost to Company = Gross + Employer Contributions)
  IF v_allow_acct = v_sal_acct THEN
    v_sal_plus_ot := v_run.total_gross;
    v_lines := v_lines || jsonb_build_object('account_id', v_sal_acct, 'debit', v_sal_plus_ot, 'credit', 0, 'memo', 'Gross salaries, allowances & bonuses — ' || v_run.run_code);
  ELSE
    v_sal_plus_ot := round(v_run.total_basic + v_run.total_overtime_bonus, 2);
    IF v_sal_plus_ot > 0 THEN
      v_lines := v_lines || jsonb_build_object('account_id', v_sal_acct, 'debit', v_sal_plus_ot, 'credit', 0, 'memo', 'Basic salaries, overtime & bonuses — ' || v_run.run_code);
    END IF;
    IF v_run.total_allowances > 0 THEN
      v_lines := v_lines || jsonb_build_object('account_id', v_allow_acct, 'debit', v_run.total_allowances, 'credit', 0, 'memo', 'Staff allowances — ' || v_run.run_code);
    END IF;
  END IF;

  IF v_run.total_employer_cost > 0 THEN
    v_lines := v_lines || jsonb_build_object('account_id', v_er_acct, 'debit', v_run.total_employer_cost, 'credit', 0, 'memo', 'Employer NSSA, medical & pension contributions — ' || v_run.run_code);
  END IF;

  -- CREDITS (Net Pay + PAYE/AIDS Levy + NSSA EE/ER + Medical/Pension/Other Deductions)
  IF v_run.total_net > 0 THEN
    v_lines := v_lines || jsonb_build_object('account_id', v_net_acct, 'debit', 0, 'credit', v_run.total_net, 'memo', 'Net salaries payable (' || v_run.employee_count || ' staff) — ' || v_run.run_code);
  END IF;

  v_paye_plus_aids := round(v_run.total_paye + v_run.total_aids_levy, 2);
  IF v_paye_plus_aids > 0 THEN
    v_lines := v_lines || jsonb_build_object('account_id', v_paye_acct, 'debit', 0, 'credit', v_paye_plus_aids, 'memo', 'PAYE & AIDS Levy payable (ZIMRA) — ' || v_run.run_code);
  END IF;

  v_nssa_total := round(v_run.total_nssa_employee + v_run.total_nssa_employer, 2);
  IF v_nssa_total > 0 THEN
    v_lines := v_lines || jsonb_build_object('account_id', v_nssa_acct, 'debit', 0, 'credit', v_nssa_total, 'memo', 'NSSA contributions payable (EE + ER) — ' || v_run.run_code);
  END IF;

  v_other_total := round(
    v_run.total_medical_employee + v_run.total_medical_employer +
    v_run.total_pension_employee + v_run.total_pension_employer +
    v_run.total_other_deductions,
    2
  );
  IF v_other_total > 0 THEN
    v_lines := v_lines || jsonb_build_object('account_id', v_oth_acct, 'debit', 0, 'credit', v_other_total, 'memo', 'Medical aid, pension & other payroll deductions — ' || v_run.run_code);
  END IF;

  v_journal_id := public.prepare_accounting_journal(jsonb_build_object(
    'entry_date', v_run.period_end,
    'currency', v_run.currency,
    'exchange_rate', v_run.exchange_rate,
    'fx_rate_quote', v_run.fx_rate_quote,
    'fx_rate_source', v_run.fx_rate_source,
    'fx_rate_date', v_run.fx_rate_date,
    'narration', 'Payroll accrual: ' || v_run.title || ' [' || v_run.run_code || '] (' || v_run.employee_count || ' employees)',
    'source_entity', 'payroll',
    'source_record_id', v_run.id,
    'lines', v_lines
  ));

  UPDATE public.payroll_runs SET
    salary_expense_account_id = v_sal_acct,
    allowance_expense_account_id = v_allow_acct,
    employer_contrib_expense_account_id = v_er_acct,
    net_pay_liability_account_id = v_net_acct,
    paye_liability_account_id = v_paye_acct,
    nssa_liability_account_id = v_nssa_acct,
    other_deductions_liability_account_id = v_oth_acct,
    accrual_journal_id = v_journal_id,
    updated_at = now()
  WHERE id = p_run_id;

  RETURN v_journal_id;
END;
$$;

-- Prepare balanced salary disbursement journal (Dr Net Salaries Payable, Cr Bank/Cash/Wallet)
CREATE OR REPLACE FUNCTION public.prepare_payroll_payment_journal(
  p_run_id uuid,
  p_cash_account_id uuid,
  p_payment_date date DEFAULT NULL,
  p_payment_ref text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_run public.payroll_runs;
  v_net_acct uuid;
  v_journal_id uuid;
  v_date date;
BEGIN
  SELECT * INTO v_run FROM public.payroll_runs WHERE id = p_run_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Payroll run not found'; END IF;
  IF v_run.status NOT IN ('approved', 'posted') THEN
    RAISE EXCEPTION 'Approve or post the payroll accrual before drafting the salary disbursement journal';
  END IF;
  IF v_run.payment_journal_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.accounting_journals WHERE id = v_run.payment_journal_id AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'An active salary disbursement journal is already linked to this run';
  END IF;
  IF p_cash_account_id IS NULL THEN
    RAISE EXCEPTION 'Select an active reviewed bank, cash, or mobile-money account for payout';
  END IF;
  v_net_acct := v_run.net_pay_liability_account_id;
  IF v_net_acct IS NULL THEN
    SELECT id INTO v_net_acct FROM public.accounting_accounts
    WHERE is_active AND is_reviewed AND classification = 'liability' AND lower(account_name) ~ '(net salar|payroll payable|wages payable)'
    ORDER BY account_code LIMIT 1;
  END IF;
  IF v_net_acct IS NULL THEN
    RAISE EXCEPTION 'Draft the payroll accrual journal first (or activate a Net Salaries Payable liability account)';
  END IF;
  IF v_run.total_net <= 0 THEN
    RAISE EXCEPTION 'Net payroll payable must be greater than zero';
  END IF;

  v_date := COALESCE(p_payment_date, v_run.pay_date, CURRENT_DATE);

  v_journal_id := public.prepare_accounting_journal(jsonb_build_object(
    'entry_date', v_date,
    'currency', v_run.currency,
    'exchange_rate', v_run.exchange_rate,
    'fx_rate_quote', v_run.fx_rate_quote,
    'fx_rate_source', v_run.fx_rate_source,
    'fx_rate_date', v_date,
    'narration', 'Payroll disbursement: ' || v_run.title || ' [' || v_run.run_code || ']' || COALESCE(' · Ref: ' || nullif(trim(coalesce(p_payment_ref, '')), ''), ''),
    'source_entity', 'payroll_payment',
    'source_record_id', v_run.id,
    'lines', jsonb_build_array(
      jsonb_build_object('account_id', v_net_acct, 'debit', v_run.total_net, 'credit', 0, 'memo', 'Settle net salaries payable — ' || v_run.run_code),
      jsonb_build_object('account_id', p_cash_account_id, 'debit', 0, 'credit', v_run.total_net, 'memo', 'Salary payout (' || v_run.employee_count || ' staff) — ' || v_run.run_code)
    )
  ));

  UPDATE public.payroll_runs SET
    payment_cash_account_id = p_cash_account_id,
    payment_journal_id = v_journal_id,
    payment_reference = COALESCE(nullif(trim(coalesce(p_payment_ref, '')), ''), payment_reference),
    updated_at = now()
  WHERE id = p_run_id;

  RETURN v_journal_id;
END;
$$;

-- 6. Fixed & Business Asset Register RPCs
CREATE OR REPLACE FUNCTION public.workspace_save_fixed_asset(p_values jsonb)
RETURNS public.fixed_assets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_role text;
  v_cfg public.accounting_configuration;
  v_id uuid := nullif(trim(coalesce(p_values->>'id', '')), '')::uuid;
  v_code text := nullif(upper(trim(coalesce(p_values->>'asset_code', ''))), '');
  v_name text := trim(coalesce(p_values->>'asset_name', ''));
  v_cur text := upper(COALESCE(nullif(trim(coalesce(p_values->>'currency', '')), ''), 'USD'));
  v_rep_cur text;
  v_rate numeric(20,8) := GREATEST(0.00000001, COALESCE(nullif(trim(coalesce(p_values->>'exchange_rate', '')), '')::numeric, 1));
  v_quote text := COALESCE(nullif(trim(coalesce(p_values->>'fx_rate_quote', '')), ''), 'tx_per_reporting');
  v_cost numeric(16,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'purchase_cost', '')), '')::numeric, 0), 2));
  v_rep_cost numeric(16,2);
  v_open_depr numeric(16,2) := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'opening_acc_depreciation', '')), '')::numeric, 0), 2));
  v_acc_depr numeric(16,2);
  v_cust_id uuid := nullif(trim(coalesce(p_values->>'custodian_employee_id', '')), '')::uuid;
  v_cust_name text := nullif(trim(coalesce(p_values->>'custodian_name', '')), '');
  v_asset public.fixed_assets;
BEGIN
  SELECT role::text INTO v_role FROM public.profiles WHERE id = v_uid AND NOT COALESCE(is_suspended, false);
  IF v_role IS NULL OR v_role NOT IN ('owner', 'admin', 'finance', 'operations') THEN
    RAISE EXCEPTION 'Only authorised Owner, Admin, Finance, or Operations accounts can manage the asset register';
  END IF;
  IF length(v_name) NOT BETWEEN 2 AND 160 THEN
    RAISE EXCEPTION 'Asset name must be between 2 and 160 characters';
  END IF;

  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  v_rep_cur := upper(COALESCE(v_cfg.reporting_currency, 'USD'));
  IF v_cur = v_rep_cur THEN v_rate := 1; END IF;
  v_rep_cost := COALESCE(
    nullif(trim(coalesce(p_values->>'reporting_cost', '')), '')::numeric,
    private.accounting_translate_amount(v_cost, v_cur, v_rep_cur, v_rate, v_quote, 2)
  );
  v_acc_depr := GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'accumulated_depreciation', '')), '')::numeric, v_open_depr), 2));

  IF v_cust_id IS NOT NULL AND v_cust_name IS NULL THEN
    SELECT full_name INTO v_cust_name FROM public.employees WHERE id = v_cust_id;
  END IF;

  IF v_id IS NULL THEN
    INSERT INTO public.fixed_assets (
      asset_code, asset_name, category, balance_class, description,
      serial_number, tag_number, manufacturer_model, location,
      custodian_employee_id, custodian_name, supplier_name, invoice_ref,
      acquisition_date, in_service_date, currency, exchange_rate, fx_rate_quote,
      purchase_cost, reporting_cost, residual_value, useful_life_months,
      depreciation_method, annual_depr_rate, opening_acc_depreciation, accumulated_depreciation,
      last_depreciation_date, condition, warranty_expiry, insurance_ref, status,
      disposal_date, disposal_proceeds, disposal_notes,
      asset_account_id, acc_depr_account_id, depr_expense_account_id,
      notes, created_by, updated_by
    ) VALUES (
      COALESCE(v_code, ''),
      v_name,
      COALESCE(nullif(trim(coalesce(p_values->>'category', '')), ''), 'Computer & IT Equipment'),
      CASE WHEN lower(coalesce(p_values->>'balance_class', 'non_current')) = 'current' THEN 'current' ELSE 'non_current' END,
      nullif(trim(coalesce(p_values->>'description', '')), ''),
      nullif(trim(coalesce(p_values->>'serial_number', '')), ''),
      nullif(trim(coalesce(p_values->>'tag_number', '')), ''),
      nullif(trim(coalesce(p_values->>'manufacturer_model', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'location', '')), ''), '55 Beeston Avenue, Mandara, Harare'),
      v_cust_id, v_cust_name,
      nullif(trim(coalesce(p_values->>'supplier_name', '')), ''),
      nullif(trim(coalesce(p_values->>'invoice_ref', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'acquisition_date', '')), '')::date, CURRENT_DATE),
      nullif(trim(coalesce(p_values->>'in_service_date', '')), '')::date,
      v_cur, v_rate, v_quote,
      v_cost, round(v_rep_cost, 2),
      GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'residual_value', '')), '')::numeric, 0), 2)),
      GREATEST(0, LEAST(1200, COALESCE(nullif(trim(coalesce(p_values->>'useful_life_months', '')), '')::integer, 36))),
      COALESCE(nullif(trim(coalesce(p_values->>'depreciation_method', '')), ''), 'straight_line'),
      GREATEST(0, LEAST(100, COALESCE(nullif(trim(coalesce(p_values->>'annual_depr_rate', '')), '')::numeric, 0))),
      v_open_depr, LEAST(round(v_rep_cost, 2), v_acc_depr),
      nullif(trim(coalesce(p_values->>'last_depreciation_date', '')), '')::date,
      COALESCE(nullif(trim(coalesce(p_values->>'condition', '')), ''), 'good'),
      nullif(trim(coalesce(p_values->>'warranty_expiry', '')), '')::date,
      nullif(trim(coalesce(p_values->>'insurance_ref', '')), ''),
      COALESCE(nullif(trim(coalesce(p_values->>'status', '')), ''), 'active'),
      nullif(trim(coalesce(p_values->>'disposal_date', '')), '')::date,
      nullif(trim(coalesce(p_values->>'disposal_proceeds', '')), '')::numeric,
      nullif(trim(coalesce(p_values->>'disposal_notes', '')), ''),
      nullif(trim(coalesce(p_values->>'asset_account_id', '')), '')::uuid,
      nullif(trim(coalesce(p_values->>'acc_depr_account_id', '')), '')::uuid,
      nullif(trim(coalesce(p_values->>'depr_expense_account_id', '')), '')::uuid,
      nullif(trim(coalesce(p_values->>'notes', '')), ''),
      v_uid, v_uid
    )
    RETURNING * INTO v_asset;
  ELSE
    UPDATE public.fixed_assets SET
      asset_code = COALESCE(v_code, asset_code),
      asset_name = v_name,
      category = COALESCE(nullif(trim(coalesce(p_values->>'category', '')), ''), category),
      balance_class = CASE WHEN lower(coalesce(p_values->>'balance_class', balance_class)) = 'current' THEN 'current' ELSE 'non_current' END,
      description = nullif(trim(coalesce(p_values->>'description', '')), ''),
      serial_number = nullif(trim(coalesce(p_values->>'serial_number', '')), ''),
      tag_number = nullif(trim(coalesce(p_values->>'tag_number', '')), ''),
      manufacturer_model = nullif(trim(coalesce(p_values->>'manufacturer_model', '')), ''),
      location = COALESCE(nullif(trim(coalesce(p_values->>'location', '')), ''), location),
      custodian_employee_id = v_cust_id,
      custodian_name = v_cust_name,
      supplier_name = nullif(trim(coalesce(p_values->>'supplier_name', '')), ''),
      invoice_ref = nullif(trim(coalesce(p_values->>'invoice_ref', '')), ''),
      acquisition_date = COALESCE(nullif(trim(coalesce(p_values->>'acquisition_date', '')), '')::date, acquisition_date),
      in_service_date = nullif(trim(coalesce(p_values->>'in_service_date', '')), '')::date,
      currency = v_cur,
      exchange_rate = v_rate,
      fx_rate_quote = v_quote,
      purchase_cost = v_cost,
      reporting_cost = round(v_rep_cost, 2),
      residual_value = GREATEST(0, round(COALESCE(nullif(trim(coalesce(p_values->>'residual_value', '')), '')::numeric, 0), 2)),
      useful_life_months = GREATEST(0, LEAST(1200, COALESCE(nullif(trim(coalesce(p_values->>'useful_life_months', '')), '')::integer, 36))),
      depreciation_method = COALESCE(nullif(trim(coalesce(p_values->>'depreciation_method', '')), ''), depreciation_method),
      annual_depr_rate = GREATEST(0, LEAST(100, COALESCE(nullif(trim(coalesce(p_values->>'annual_depr_rate', '')), '')::numeric, 0))),
      opening_acc_depreciation = v_open_depr,
      accumulated_depreciation = LEAST(round(v_rep_cost, 2), v_acc_depr),
      last_depreciation_date = COALESCE(nullif(trim(coalesce(p_values->>'last_depreciation_date', '')), '')::date, last_depreciation_date),
      condition = COALESCE(nullif(trim(coalesce(p_values->>'condition', '')), ''), condition),
      warranty_expiry = nullif(trim(coalesce(p_values->>'warranty_expiry', '')), '')::date,
      insurance_ref = nullif(trim(coalesce(p_values->>'insurance_ref', '')), ''),
      status = COALESCE(nullif(trim(coalesce(p_values->>'status', '')), ''), status),
      disposal_date = nullif(trim(coalesce(p_values->>'disposal_date', '')), '')::date,
      disposal_proceeds = nullif(trim(coalesce(p_values->>'disposal_proceeds', '')), '')::numeric,
      disposal_notes = nullif(trim(coalesce(p_values->>'disposal_notes', '')), ''),
      asset_account_id = nullif(trim(coalesce(p_values->>'asset_account_id', '')), '')::uuid,
      acc_depr_account_id = nullif(trim(coalesce(p_values->>'acc_depr_account_id', '')), '')::uuid,
      depr_expense_account_id = nullif(trim(coalesce(p_values->>'depr_expense_account_id', '')), '')::uuid,
      notes = nullif(trim(coalesce(p_values->>'notes', '')), ''),
      updated_by = v_uid,
      updated_at = now()
    WHERE id = v_id
    RETURNING * INTO v_asset;
  END IF;

  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (
    v_uid,
    CASE WHEN v_id IS NULL THEN 'asset_created' ELSE 'asset_updated' END,
    'fixed_asset',
    v_asset.id::text,
    jsonb_build_object('asset_code', v_asset.asset_code, 'asset_name', v_asset.asset_name, 'balance_class', v_asset.balance_class, 'reporting_cost', v_asset.reporting_cost, 'status', v_asset.status)
  );
  RETURN v_asset;
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_import_fixed_assets(p_rows jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_row jsonb;
  v_code text;
  v_existing_id uuid;
  v_inserted integer := 0;
  v_updated integer := 0;
  v_skipped integer := 0;
BEGIN
  IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) > 500 THEN
    RAISE EXCEPTION 'Provide between 1 and 500 asset rows per import';
  END IF;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    IF length(trim(coalesce(v_row->>'asset_name', ''))) < 2 THEN
      v_skipped := v_skipped + 1;
      CONTINUE;
    END IF;
    v_code := nullif(upper(trim(coalesce(v_row->>'asset_code', ''))), '');
    v_existing_id := NULL;
    IF v_code IS NOT NULL THEN
      SELECT id INTO v_existing_id FROM public.fixed_assets WHERE asset_code = v_code LIMIT 1;
    END IF;
    IF v_existing_id IS NOT NULL THEN
      PERFORM public.workspace_save_fixed_asset(v_row || jsonb_build_object('id', v_existing_id::text));
      v_updated := v_updated + 1;
    ELSE
      PERFORM public.workspace_save_fixed_asset(v_row - 'id');
      v_inserted := v_inserted + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object('inserted', v_inserted, 'updated', v_updated, 'skipped', v_skipped);
END;
$$;

CREATE OR REPLACE FUNCTION public.workspace_delete_fixed_asset(p_asset_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_asset public.fixed_assets;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = v_uid AND p.role::text = 'owner' AND NOT COALESCE(p.is_suspended, false)
  ) THEN
    RAISE EXCEPTION 'Only an active owner can delete an asset record';
  END IF;
  SELECT * INTO v_asset FROM public.fixed_assets WHERE id = p_asset_id;
  IF NOT FOUND THEN RAISE EXCEPTION 'Asset not found'; END IF;
  IF EXISTS (
    SELECT 1 FROM public.accounting_journals
    WHERE id IN (v_asset.acquisition_journal_id, v_asset.last_depr_journal_id) AND status = 'posted'
  ) THEN
    RAISE EXCEPTION 'Cannot delete an asset linked to a posted GL journal; mark it as disposed or written_off instead';
  END IF;
  DELETE FROM public.fixed_assets WHERE id = p_asset_id;
  INSERT INTO public.audit_logs (user_id, action, entity_type, entity_id, details)
  VALUES (v_uid, 'asset_deleted', 'fixed_asset', p_asset_id::text, jsonb_build_object('asset_code', v_asset.asset_code, 'asset_name', v_asset.asset_name));
END;
$$;

-- Draft balanced asset acquisition journal (Dr Asset Account, Cr Bank/Payable/Partner Capital)
CREATE OR REPLACE FUNCTION public.prepare_asset_acquisition_journal(
  p_asset_id uuid,
  p_asset_account_id uuid,
  p_credit_account_id uuid,
  p_fx jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_asset public.fixed_assets;
  v_journal_id uuid;
  v_dr_acct uuid;
BEGIN
  SELECT * INTO v_asset FROM public.fixed_assets WHERE id = p_asset_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Asset not found'; END IF;
  IF v_asset.purchase_cost <= 0 THEN RAISE EXCEPTION 'Asset purchase cost must be greater than zero'; END IF;
  IF v_asset.acquisition_journal_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.accounting_journals WHERE id = v_asset.acquisition_journal_id AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'An active acquisition journal is already linked to this asset';
  END IF;

  v_dr_acct := COALESCE(p_asset_account_id, v_asset.asset_account_id);
  IF v_dr_acct IS NULL OR p_credit_account_id IS NULL THEN
    RAISE EXCEPTION 'Select both the Asset account (Debit) and the funding account (Credit)';
  END IF;

  v_journal_id := public.prepare_accounting_journal(jsonb_build_object(
    'entry_date', v_asset.acquisition_date,
    'currency', v_asset.currency,
    'exchange_rate', COALESCE(nullif(trim(coalesce(p_fx->>'exchange_rate', '')), '')::numeric, v_asset.exchange_rate, 1),
    'fx_rate_quote', COALESCE(nullif(trim(coalesce(p_fx->>'fx_rate_quote', '')), ''), v_asset.fx_rate_quote, 'tx_per_reporting'),
    'fx_rate_source', COALESCE(nullif(trim(coalesce(p_fx->>'fx_rate_source', '')), ''), 'RBZ official interbank mid-rate'),
    'fx_rate_date', v_asset.acquisition_date,
    'narration', 'Asset acquisition: ' || v_asset.asset_name || ' [' || v_asset.asset_code || ']' || COALESCE(' · Supplier: ' || v_asset.supplier_name, ''),
    'source_entity', 'asset_acquisition',
    'source_record_id', v_asset.id,
    'lines', jsonb_build_array(
      jsonb_build_object('account_id', v_dr_acct, 'debit', v_asset.purchase_cost, 'credit', 0, 'memo', v_asset.asset_code || ' — ' || v_asset.asset_name),
      jsonb_build_object('account_id', p_credit_account_id, 'debit', 0, 'credit', v_asset.purchase_cost, 'memo', 'Acquisition funding — ' || COALESCE(v_asset.invoice_ref, v_asset.asset_code))
    )
  ));

  UPDATE public.fixed_assets
  SET asset_account_id = v_dr_acct,
      acquisition_journal_id = v_journal_id,
      updated_at = now()
  WHERE id = p_asset_id;

  RETURN v_journal_id;
END;
$$;

-- Draft monthly IAS 16 depreciation journal for all active depreciable assets (or selected subset)
CREATE OR REPLACE FUNCTION public.prepare_asset_depreciation_journal(
  p_period_date date,
  p_depr_expense_account_id uuid,
  p_acc_depr_account_id uuid,
  p_asset_ids uuid[] DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
DECLARE
  v_cfg public.accounting_configuration;
  v_rep_cur text;
  v_asset record;
  v_nbv numeric(16,2);
  v_depreciable numeric(16,2);
  v_charge numeric(16,2);
  v_total numeric(16,2) := 0;
  v_count integer := 0;
  v_lines jsonb := '[]'::jsonb;
  v_entries jsonb := '[]'::jsonb;
  v_item jsonb;
  v_journal_id uuid;
  v_exp_acct uuid;
  v_acc_acct uuid;
BEGIN
  IF p_period_date IS NULL THEN RAISE EXCEPTION 'Provide a valid period end date for depreciation'; END IF;
  IF p_depr_expense_account_id IS NULL OR p_acc_depr_account_id IS NULL THEN
    RAISE EXCEPTION 'Select active reviewed accounts for Depreciation Expense and Accumulated Depreciation';
  END IF;

  SELECT * INTO v_cfg FROM public.accounting_configuration WHERE id = 1;
  v_rep_cur := upper(COALESCE(v_cfg.reporting_currency, 'USD'));

  FOR v_asset IN
    SELECT * FROM public.fixed_assets
    WHERE status = 'active'
      AND balance_class = 'non_current'
      AND depreciation_method <> 'none'
      AND COALESCE(in_service_date, acquisition_date) <= p_period_date
      AND (p_asset_ids IS NULL OR id = ANY(p_asset_ids))
      AND (last_depreciation_date IS NULL OR date_trunc('month', last_depreciation_date) < date_trunc('month', p_period_date))
    ORDER BY asset_code
    FOR UPDATE
  LOOP
    v_nbv := round(v_asset.reporting_cost - v_asset.accumulated_depreciation, 2);
    v_depreciable := round(v_nbv - v_asset.residual_value, 2);
    IF v_depreciable <= 0 THEN CONTINUE; END IF;

    IF v_asset.depreciation_method = 'straight_line' THEN
      IF v_asset.useful_life_months <= 0 THEN CONTINUE; END IF;
      v_charge := round(GREATEST(0, v_asset.reporting_cost - v_asset.residual_value) / v_asset.useful_life_months::numeric, 2);
    ELSIF v_asset.depreciation_method = 'reducing_balance' THEN
      IF v_asset.annual_depr_rate <= 0 THEN CONTINUE; END IF;
      v_charge := round(v_nbv * (v_asset.annual_depr_rate / 100.0) / 12.0, 2);
    ELSE
      CONTINUE;
    END IF;

    v_charge := LEAST(v_charge, v_depreciable);
    IF v_charge <= 0 THEN CONTINUE; END IF;

    v_exp_acct := COALESCE(v_asset.depr_expense_account_id, p_depr_expense_account_id);
    v_acc_acct := COALESCE(v_asset.acc_depr_account_id, p_acc_depr_account_id);

    v_entries := v_entries || jsonb_build_object(
      'asset_id', v_asset.id,
      'asset_code', v_asset.asset_code,
      'asset_name', v_asset.asset_name,
      'charge', v_charge,
      'nbv_before', v_nbv,
      'nbv_after', round(v_nbv - v_charge, 2),
      'exp_acct', v_exp_acct,
      'acc_acct', v_acc_acct
    );
    v_total := round(v_total + v_charge, 2);
    v_count := v_count + 1;
  END LOOP;

  IF v_count = 0 OR v_total <= 0 THEN
    RAISE EXCEPTION 'No eligible active depreciable assets have pending depreciation for %', to_char(p_period_date, 'FMMonth YYYY');
  END IF;

  -- Aggregate journal lines cleanly by account
  SELECT jsonb_agg(line_obj) INTO v_lines FROM (
    SELECT jsonb_build_object(
      'account_id', e->>'exp_acct',
      'debit', round(sum((e->>'charge')::numeric), 2),
      'credit', 0,
      'memo', 'Monthly depreciation (' || to_char(p_period_date, 'YYYY-MM') || ') — ' || count(*) || ' asset(s)'
    ) AS line_obj
    FROM jsonb_array_elements(v_entries) e
    GROUP BY e->>'exp_acct'
    UNION ALL
    SELECT jsonb_build_object(
      'account_id', e->>'acc_acct',
      'debit', 0,
      'credit', round(sum((e->>'charge')::numeric), 2),
      'memo', 'Accumulated depreciation (' || to_char(p_period_date, 'YYYY-MM') || ') — ' || count(*) || ' asset(s)'
    ) AS line_obj
    FROM jsonb_array_elements(v_entries) e
    GROUP BY e->>'acc_acct'
  ) t;

  v_journal_id := public.prepare_accounting_journal(jsonb_build_object(
    'entry_date', p_period_date,
    'currency', v_rep_cur,
    'narration', 'Monthly IAS 16 depreciation run — ' || trim(to_char(p_period_date, 'FMMonth YYYY')) || ' (' || v_count || ' assets)',
    'source_entity', 'asset_depreciation',
    'lines', v_lines
  ));

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_entries) LOOP
    INSERT INTO public.fixed_asset_depreciation_logs (
      asset_id, journal_id, period_date, charge_amount, nbv_before, nbv_after, applied
    ) VALUES (
      (v_item->>'asset_id')::uuid,
      v_journal_id,
      p_period_date,
      (v_item->>'charge')::numeric,
      (v_item->>'nbv_before')::numeric,
      (v_item->>'nbv_after')::numeric,
      false
    );
  END LOOP;

  RETURN jsonb_build_object('journal_id', v_journal_id, 'asset_count', v_count, 'total_charge', v_total, 'currency', v_rep_cur);
END;
$$;

-- Restrict RPC execute permissions explicitly to authenticated users
REVOKE ALL ON FUNCTION public.workspace_save_employee(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_link_employee_access(uuid, uuid, text, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_import_employees(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_delete_employee(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.recompute_payroll_run_totals(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.generate_monthly_payroll_run(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_payroll_item(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.delete_payroll_item(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.import_payroll_items(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.transition_payroll_run(uuid, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_payroll_accrual_journal(uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_payroll_payment_journal(uuid, uuid, date, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_save_fixed_asset(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_import_fixed_assets(jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.workspace_delete_fixed_asset(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_asset_acquisition_journal(uuid, uuid, uuid, jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.prepare_asset_depreciation_journal(date, uuid, uuid, uuid[]) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.workspace_save_employee(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_link_employee_access(uuid, uuid, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_import_employees(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_delete_employee(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.generate_monthly_payroll_run(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_payroll_item(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_payroll_item(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_payroll_items(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.transition_payroll_run(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_payroll_accrual_journal(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_payroll_payment_journal(uuid, uuid, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_save_fixed_asset(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_import_fixed_assets(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.workspace_delete_fixed_asset(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_asset_acquisition_journal(uuid, uuid, uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.prepare_asset_depreciation_journal(date, uuid, uuid, uuid[]) TO authenticated;
