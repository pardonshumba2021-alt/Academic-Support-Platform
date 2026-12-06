-- ============================================================================
-- Migration 1: Current / Non-Current Account Sub-Classification,
-- Employee Register, Monthly Payroll Runs & Items, and Fixed Asset Register
-- Standards: IAS 1, IAS 7, IAS 16, IAS 19, IAS 21, IFRS for SMEs
-- ============================================================================

-- 1. Add explicit sub_classification to public.accounting_accounts
ALTER TABLE public.accounting_accounts
  ADD COLUMN IF NOT EXISTS sub_classification text;

ALTER TABLE public.accounting_accounts
  DROP CONSTRAINT IF EXISTS accounting_accounts_sub_classification_check;

ALTER TABLE public.accounting_accounts
  ADD CONSTRAINT accounting_accounts_sub_classification_check CHECK (
    sub_classification IS NULL
    OR (classification IN ('asset', 'liability') AND sub_classification IN ('current', 'non_current'))
    OR (classification = 'equity' AND sub_classification IN (
      'partner_capital', 'partner_current', 'partner_drawings', 'retained_earnings', 'other_reserve'
    ))
    OR (classification = 'revenue' AND sub_classification IN ('operating_revenue', 'other_income', 'contra_revenue'))
    OR (classification = 'expense' AND sub_classification IN ('direct_cost', 'payroll_expense', 'operating_expense', 'depreciation', 'finance_fx_cost'))
  );

-- Backfill existing accounting_accounts accurately
UPDATE public.accounting_accounts
SET sub_classification = CASE
  WHEN classification = 'asset' AND (
    lower(account_name) ~ '(equipment|furniture|computer|vehicle|property|building|accumulated depreciation|intangible|software|patent|leasehold|long.?term|non.?current)'
    OR account_code ~ '^1[5-9]'
  ) THEN 'non_current'
  WHEN classification = 'asset' THEN 'current'
  WHEN classification = 'liability' AND (
    lower(account_name) ~ '(long.?term|non.?current|partner loan|mortgage|lease liability|deferred tax|debenture|bond)'
    OR account_code ~ '^2[4-9]'
  ) THEN 'non_current'
  WHEN classification = 'liability' THEN 'current'
  WHEN classification = 'equity' AND lower(account_name) LIKE '%drawing%' THEN 'partner_drawings'
  WHEN classification = 'equity' AND lower(account_name) LIKE '%capital%' THEN 'partner_capital'
  WHEN classification = 'equity' AND lower(account_name) LIKE '%current account%' THEN 'partner_current'
  WHEN classification = 'equity' AND lower(account_name) LIKE '%reserve%' THEN 'other_reserve'
  WHEN classification = 'equity' THEN 'retained_earnings'
  WHEN classification = 'revenue' AND lower(account_name) ~ '(discount|waiver|return)' THEN 'contra_revenue'
  WHEN classification = 'revenue' AND lower(account_name) ~ '(foreign exchange|miscellaneous|interest|other)' THEN 'other_income'
  WHEN classification = 'revenue' THEN 'operating_revenue'
  WHEN classification = 'expense' AND lower(account_name) LIKE '%depreciation%' THEN 'depreciation'
  WHEN classification = 'expense' AND lower(account_name) ~ '(salar|wage|payroll|allowance|bonus|nssa|pension|medical aid|staff)' THEN 'payroll_expense'
  WHEN classification = 'expense' AND lower(account_name) ~ '(foreign exchange|rounding|interest|bank charge|imtt)' THEN 'finance_fx_cost'
  WHEN classification = 'expense' AND account_code ~ '^5' THEN 'direct_cost'
  WHEN classification = 'expense' THEN 'operating_expense'
  ELSE NULL
END
WHERE sub_classification IS NULL;

-- 2. Extend accounting_journals.source_entity check for payroll & fixed assets
ALTER TABLE public.accounting_journals
  DROP CONSTRAINT IF EXISTS accounting_journals_source_entity_check;

ALTER TABLE public.accounting_journals
  ADD CONSTRAINT accounting_journals_source_entity_check CHECK (
    source_entity IS NULL OR source_entity = ANY (ARRAY[
      'invoice', 'receipt', 'expense', 'quote', 'reconciliation', 'manual',
      'payroll', 'payroll_payment', 'asset_acquisition', 'asset_depreciation', 'asset_disposal'
    ])
  );

-- 3. Role helper for HR / Payroll / Asset registers
CREATE OR REPLACE FUNCTION public.payroll_active_staff()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles p
    WHERE p.id = (SELECT auth.uid())
      AND p.role::text IN ('owner', 'admin', 'finance', 'hr')
      AND NOT COALESCE(p.is_suspended, false)
  );
$$;

REVOKE ALL ON FUNCTION public.payroll_active_staff() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.payroll_active_staff() TO authenticated;

-- 4. Sequential ASP code generators for Employees, Payroll Runs & Fixed Assets
CREATE SEQUENCE IF NOT EXISTS public.asp_employee_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.asp_payroll_run_seq START 1;
CREATE SEQUENCE IF NOT EXISTS public.asp_asset_seq START 1;

-- 5. Employee Register (public.employees)
CREATE TABLE IF NOT EXISTS public.employees (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  employee_code text UNIQUE NOT NULL,
  profile_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 2 AND 160),
  preferred_name text,
  email text NOT NULL CHECK (length(trim(email)) BETWEEN 3 AND 200),
  phone_country_code text DEFAULT '+263',
  phone text,
  whatsapp_number text,
  date_of_birth date,
  gender text CHECK (gender IS NULL OR gender IN ('female', 'male', 'non_binary', 'prefer_not_to_say')),
  nationality text DEFAULT 'Zimbabwean',
  national_id_number text,
  passport_number text,
  tax_id_number text,
  nssa_number text,
  residential_address text,
  city text DEFAULT 'Harare',
  country text DEFAULT 'Zimbabwe',
  emergency_contact_name text,
  emergency_contact_relationship text,
  emergency_contact_phone text,
  department text NOT NULL DEFAULT 'Operations',
  job_title text NOT NULL DEFAULT 'Staff Member',
  employment_type text NOT NULL DEFAULT 'full_time' CHECK (
    employment_type IN ('full_time', 'part_time', 'contract', 'intern', 'tutor_commission', 'director_partner')
  ),
  assigned_role public.user_role NOT NULL DEFAULT 'employee',
  start_date date NOT NULL DEFAULT CURRENT_DATE,
  probation_end_date date,
  end_date date,
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'on_leave', 'suspended', 'terminated')
  ),
  work_location text DEFAULT 'Harare / Hybrid',
  reporting_to text,
  pay_frequency text NOT NULL DEFAULT 'monthly' CHECK (pay_frequency IN ('monthly', 'biweekly', 'weekly')),
  pay_currency text NOT NULL DEFAULT 'USD' CHECK (pay_currency ~ '^[A-Z]{3}$'),
  base_salary numeric(14,2) NOT NULL DEFAULT 0 CHECK (base_salary >= 0),
  housing_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (housing_allowance >= 0),
  transport_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (transport_allowance >= 0),
  other_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (other_allowance >= 0),
  default_bonus numeric(14,2) NOT NULL DEFAULT 0 CHECK (default_bonus >= 0),
  overtime_hourly_rate numeric(14,2) NOT NULL DEFAULT 0 CHECK (overtime_hourly_rate >= 0),
  tax_exempt boolean NOT NULL DEFAULT false,
  paye_rate numeric(6,3) NOT NULL DEFAULT 0 CHECK (paye_rate >= 0 AND paye_rate <= 60),
  paye_fixed numeric(14,2) NOT NULL DEFAULT 0 CHECK (paye_fixed >= 0),
  apply_aids_levy boolean NOT NULL DEFAULT true,
  aids_levy_rate numeric(6,3) NOT NULL DEFAULT 3.000 CHECK (aids_levy_rate >= 0 AND aids_levy_rate <= 20),
  nssa_employee_rate numeric(6,3) NOT NULL DEFAULT 4.500 CHECK (nssa_employee_rate >= 0 AND nssa_employee_rate <= 25),
  nssa_employer_rate numeric(6,3) NOT NULL DEFAULT 4.500 CHECK (nssa_employer_rate >= 0 AND nssa_employer_rate <= 25),
  nssa_ceiling numeric(14,2) NOT NULL DEFAULT 700.00 CHECK (nssa_ceiling >= 0),
  medical_aid_employee numeric(14,2) NOT NULL DEFAULT 0 CHECK (medical_aid_employee >= 0),
  medical_aid_employer numeric(14,2) NOT NULL DEFAULT 0 CHECK (medical_aid_employer >= 0),
  pension_employee_rate numeric(6,3) NOT NULL DEFAULT 0 CHECK (pension_employee_rate >= 0 AND pension_employee_rate <= 30),
  pension_employer_rate numeric(6,3) NOT NULL DEFAULT 0 CHECK (pension_employer_rate >= 0 AND pension_employer_rate <= 30),
  loan_deduction numeric(14,2) NOT NULL DEFAULT 0 CHECK (loan_deduction >= 0),
  other_deduction numeric(14,2) NOT NULL DEFAULT 0 CHECK (other_deduction >= 0),
  payment_method text NOT NULL DEFAULT 'bank_transfer' CHECK (
    payment_method IN ('bank_transfer', 'ecocash', 'innbucks', 'onemoney', 'mukuru', 'wise', 'paypal', 'cash', 'other')
  ),
  bank_name text,
  bank_branch text,
  bank_account_name text,
  bank_account_number text,
  bank_swift_iban text,
  mobile_money_number text,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_employees_status ON public.employees(status);
CREATE INDEX IF NOT EXISTS idx_employees_email_lower ON public.employees(lower(email));
CREATE INDEX IF NOT EXISTS idx_employees_department ON public.employees(department);

CREATE OR REPLACE FUNCTION public.assign_employee_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NEW.employee_code IS NULL OR length(trim(NEW.employee_code)) = 0 THEN
    NEW.employee_code := 'ASP-EMP-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('public.asp_employee_seq')::text, 4, '0');
  ELSE
    NEW.employee_code := upper(trim(NEW.employee_code));
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_employees_assign_code ON public.employees;
CREATE TRIGGER trg_employees_assign_code
  BEFORE INSERT OR UPDATE ON public.employees
  FOR EACH ROW EXECUTE FUNCTION public.assign_employee_code();

ALTER TABLE public.employees ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS employees_staff_read ON public.employees;
CREATE POLICY employees_staff_read ON public.employees
  FOR SELECT TO authenticated
  USING (public.payroll_active_staff() OR profile_id = (SELECT auth.uid()));

REVOKE INSERT, UPDATE, DELETE ON public.employees FROM authenticated, anon;

-- 6. Monthly Payroll Runs (public.payroll_runs)
CREATE TABLE IF NOT EXISTS public.payroll_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code text UNIQUE NOT NULL,
  period_month text NOT NULL CHECK (period_month ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  period_start date NOT NULL,
  period_end date NOT NULL,
  pay_date date NOT NULL,
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 160),
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  reporting_currency text NOT NULL DEFAULT 'USD' CHECK (reporting_currency ~ '^[A-Z]{3}$'),
  exchange_rate numeric(20,8) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
  fx_rate_quote text NOT NULL DEFAULT 'tx_per_reporting' CHECK (fx_rate_quote IN ('tx_per_reporting', 'reporting_per_tx')),
  fx_rate_source text,
  fx_rate_date date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'reviewed', 'approved', 'posted', 'paid', 'voided')),
  employee_count integer NOT NULL DEFAULT 0,
  total_basic numeric(16,2) NOT NULL DEFAULT 0,
  total_allowances numeric(16,2) NOT NULL DEFAULT 0,
  total_overtime_bonus numeric(16,2) NOT NULL DEFAULT 0,
  total_gross numeric(16,2) NOT NULL DEFAULT 0,
  total_paye numeric(16,2) NOT NULL DEFAULT 0,
  total_aids_levy numeric(16,2) NOT NULL DEFAULT 0,
  total_nssa_employee numeric(16,2) NOT NULL DEFAULT 0,
  total_medical_employee numeric(16,2) NOT NULL DEFAULT 0,
  total_pension_employee numeric(16,2) NOT NULL DEFAULT 0,
  total_other_deductions numeric(16,2) NOT NULL DEFAULT 0,
  total_deductions numeric(16,2) NOT NULL DEFAULT 0,
  total_net numeric(16,2) NOT NULL DEFAULT 0,
  total_nssa_employer numeric(16,2) NOT NULL DEFAULT 0,
  total_medical_employer numeric(16,2) NOT NULL DEFAULT 0,
  total_pension_employer numeric(16,2) NOT NULL DEFAULT 0,
  total_employer_cost numeric(16,2) NOT NULL DEFAULT 0,
  total_cost_to_company numeric(16,2) NOT NULL DEFAULT 0,
  reporting_total_gross numeric(16,2) NOT NULL DEFAULT 0,
  reporting_total_net numeric(16,2) NOT NULL DEFAULT 0,
  reporting_total_ctc numeric(16,2) NOT NULL DEFAULT 0,
  salary_expense_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  allowance_expense_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  employer_contrib_expense_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  net_pay_liability_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  paye_liability_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  nssa_liability_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  other_deductions_liability_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  payment_cash_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  accrual_journal_id uuid REFERENCES public.accounting_journals(id) ON DELETE SET NULL,
  payment_journal_id uuid REFERENCES public.accounting_journals(id) ON DELETE SET NULL,
  prepared_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  approved_at timestamptz,
  posted_at timestamptz,
  paid_at timestamptz,
  payment_reference text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payroll_runs_period ON public.payroll_runs(period_month DESC);
CREATE INDEX IF NOT EXISTS idx_payroll_runs_status ON public.payroll_runs(status);

ALTER TABLE public.payroll_runs ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON public.payroll_runs FROM authenticated, anon;

-- 7. Monthly Payroll Payslip Items (public.payroll_items)
CREATE TABLE IF NOT EXISTS public.payroll_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id uuid NOT NULL REFERENCES public.payroll_runs(id) ON DELETE CASCADE,
  employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  payslip_no text NOT NULL,
  employee_code text NOT NULL,
  full_name text NOT NULL,
  email text,
  department text,
  job_title text,
  employment_type text,
  national_id_number text,
  tax_id_number text,
  nssa_number text,
  payment_method text DEFAULT 'bank_transfer',
  bank_name text,
  bank_account_name text,
  bank_account_number text,
  mobile_money_number text,
  standard_days numeric(6,2) NOT NULL DEFAULT 22 CHECK (standard_days >= 0),
  days_worked numeric(6,2) NOT NULL DEFAULT 22 CHECK (days_worked >= 0),
  basic_salary numeric(14,2) NOT NULL DEFAULT 0 CHECK (basic_salary >= 0),
  housing_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (housing_allowance >= 0),
  transport_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (transport_allowance >= 0),
  other_allowance numeric(14,2) NOT NULL DEFAULT 0 CHECK (other_allowance >= 0),
  overtime_hours numeric(8,2) NOT NULL DEFAULT 0 CHECK (overtime_hours >= 0),
  overtime_pay numeric(14,2) NOT NULL DEFAULT 0 CHECK (overtime_pay >= 0),
  bonus numeric(14,2) NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  commission numeric(14,2) NOT NULL DEFAULT 0 CHECK (commission >= 0),
  reimbursements numeric(14,2) NOT NULL DEFAULT 0 CHECK (reimbursements >= 0),
  gross_pay numeric(14,2) NOT NULL DEFAULT 0 CHECK (gross_pay >= 0),
  paye_tax numeric(14,2) NOT NULL DEFAULT 0 CHECK (paye_tax >= 0),
  aids_levy numeric(14,2) NOT NULL DEFAULT 0 CHECK (aids_levy >= 0),
  nssa_employee numeric(14,2) NOT NULL DEFAULT 0 CHECK (nssa_employee >= 0),
  medical_aid_employee numeric(14,2) NOT NULL DEFAULT 0 CHECK (medical_aid_employee >= 0),
  pension_employee numeric(14,2) NOT NULL DEFAULT 0 CHECK (pension_employee >= 0),
  loan_deduction numeric(14,2) NOT NULL DEFAULT 0 CHECK (loan_deduction >= 0),
  unpaid_leave_deduction numeric(14,2) NOT NULL DEFAULT 0 CHECK (unpaid_leave_deduction >= 0),
  other_deduction numeric(14,2) NOT NULL DEFAULT 0 CHECK (other_deduction >= 0),
  total_deductions numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_deductions >= 0),
  net_pay numeric(14,2) NOT NULL DEFAULT 0,
  nssa_employer numeric(14,2) NOT NULL DEFAULT 0 CHECK (nssa_employer >= 0),
  medical_aid_employer numeric(14,2) NOT NULL DEFAULT 0 CHECK (medical_aid_employer >= 0),
  pension_employer numeric(14,2) NOT NULL DEFAULT 0 CHECK (pension_employer >= 0),
  total_employer_contrib numeric(14,2) NOT NULL DEFAULT 0 CHECK (total_employer_contrib >= 0),
  cost_to_company numeric(14,2) NOT NULL DEFAULT 0 CHECK (cost_to_company >= 0),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'paid', 'held')),
  payment_ref text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (payroll_run_id, employee_code)
);

CREATE INDEX IF NOT EXISTS idx_payroll_items_run ON public.payroll_items(payroll_run_id);
CREATE INDEX IF NOT EXISTS idx_payroll_items_employee ON public.payroll_items(employee_id);

ALTER TABLE public.payroll_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS payroll_runs_staff_read ON public.payroll_runs;
CREATE POLICY payroll_runs_staff_read ON public.payroll_runs
  FOR SELECT TO authenticated
  USING (
    public.payroll_active_staff()
    OR (
      status IN ('approved', 'posted', 'paid')
      AND EXISTS (
        SELECT 1 FROM public.payroll_items pi
        JOIN public.employees e ON e.id = pi.employee_id
        WHERE pi.payroll_run_id = payroll_runs.id
          AND e.profile_id = (SELECT auth.uid())
      )
    )
  );

DROP POLICY IF EXISTS payroll_items_read ON public.payroll_items;
CREATE POLICY payroll_items_read ON public.payroll_items
  FOR SELECT TO authenticated
  USING (
    public.payroll_active_staff()
    OR EXISTS (
      SELECT 1 FROM public.employees e
      JOIN public.payroll_runs r ON r.id = payroll_items.payroll_run_id
      WHERE e.id = payroll_items.employee_id
        AND e.profile_id = (SELECT auth.uid())
        AND r.status IN ('approved', 'posted', 'paid')
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.payroll_items FROM authenticated, anon;

-- 8. Business & Fixed Asset Register (public.fixed_assets)
CREATE TABLE IF NOT EXISTS public.fixed_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code text UNIQUE NOT NULL,
  asset_name text NOT NULL CHECK (length(trim(asset_name)) BETWEEN 2 AND 160),
  category text NOT NULL DEFAULT 'Computer & IT Equipment',
  balance_class text NOT NULL DEFAULT 'non_current' CHECK (balance_class IN ('non_current', 'current')),
  description text,
  serial_number text,
  tag_number text,
  manufacturer_model text,
  location text DEFAULT '55 Beeston Avenue, Mandara, Harare',
  custodian_employee_id uuid REFERENCES public.employees(id) ON DELETE SET NULL,
  custodian_name text,
  supplier_name text,
  invoice_ref text,
  acquisition_date date NOT NULL DEFAULT CURRENT_DATE,
  in_service_date date,
  currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  exchange_rate numeric(20,8) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0),
  fx_rate_quote text NOT NULL DEFAULT 'tx_per_reporting' CHECK (fx_rate_quote IN ('tx_per_reporting', 'reporting_per_tx')),
  purchase_cost numeric(16,2) NOT NULL DEFAULT 0 CHECK (purchase_cost >= 0),
  reporting_cost numeric(16,2) NOT NULL DEFAULT 0 CHECK (reporting_cost >= 0),
  residual_value numeric(16,2) NOT NULL DEFAULT 0 CHECK (residual_value >= 0),
  useful_life_months integer NOT NULL DEFAULT 36 CHECK (useful_life_months >= 0 AND useful_life_months <= 1200),
  depreciation_method text NOT NULL DEFAULT 'straight_line' CHECK (
    depreciation_method IN ('straight_line', 'reducing_balance', 'none')
  ),
  annual_depr_rate numeric(6,3) NOT NULL DEFAULT 0 CHECK (annual_depr_rate >= 0 AND annual_depr_rate <= 100),
  opening_acc_depreciation numeric(16,2) NOT NULL DEFAULT 0 CHECK (opening_acc_depreciation >= 0),
  accumulated_depreciation numeric(16,2) NOT NULL DEFAULT 0 CHECK (accumulated_depreciation >= 0),
  last_depreciation_date date,
  condition text NOT NULL DEFAULT 'good' CHECK (condition IN ('new', 'good', 'fair', 'poor', 'damaged')),
  warranty_expiry date,
  insurance_ref text,
  status text NOT NULL DEFAULT 'active' CHECK (
    status IN ('active', 'under_maintenance', 'fully_depreciated', 'disposed', 'written_off')
  ),
  disposal_date date,
  disposal_proceeds numeric(16,2),
  disposal_notes text,
  asset_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  acc_depr_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  depr_expense_account_id uuid REFERENCES public.accounting_accounts(id) ON DELETE SET NULL,
  acquisition_journal_id uuid REFERENCES public.accounting_journals(id) ON DELETE SET NULL,
  last_depr_journal_id uuid REFERENCES public.accounting_journals(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_fixed_assets_status ON public.fixed_assets(status);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_class ON public.fixed_assets(balance_class);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_category ON public.fixed_assets(category);
CREATE INDEX IF NOT EXISTS idx_fixed_assets_custodian ON public.fixed_assets(custodian_employee_id);

CREATE OR REPLACE FUNCTION public.assign_asset_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO ''
AS $$
BEGIN
  IF NEW.asset_code IS NULL OR length(trim(NEW.asset_code)) = 0 THEN
    NEW.asset_code := 'ASP-AST-' || to_char(CURRENT_DATE, 'YYYY') || '-' || lpad(nextval('public.asp_asset_seq')::text, 4, '0');
  ELSE
    NEW.asset_code := upper(trim(NEW.asset_code));
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_fixed_assets_assign_code ON public.fixed_assets;
CREATE TRIGGER trg_fixed_assets_assign_code
  BEFORE INSERT OR UPDATE ON public.fixed_assets
  FOR EACH ROW EXECUTE FUNCTION public.assign_asset_code();

ALTER TABLE public.fixed_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fixed_assets_staff_read ON public.fixed_assets;
CREATE POLICY fixed_assets_staff_read ON public.fixed_assets
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = (SELECT auth.uid())
        AND p.role::text IN ('owner', 'admin', 'finance', 'auditor', 'operations', 'it_support')
        AND NOT COALESCE(p.is_suspended, false)
    )
  );

REVOKE INSERT, UPDATE, DELETE ON public.fixed_assets FROM authenticated, anon;

-- 9. Asset Depreciation Run Schedule Log (applied only when GL journal executes!)
CREATE TABLE IF NOT EXISTS public.fixed_asset_depreciation_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid NOT NULL REFERENCES public.fixed_assets(id) ON DELETE CASCADE,
  journal_id uuid NOT NULL REFERENCES public.accounting_journals(id) ON DELETE CASCADE,
  period_date date NOT NULL,
  charge_amount numeric(16,2) NOT NULL CHECK (charge_amount > 0),
  nbv_before numeric(16,2) NOT NULL,
  nbv_after numeric(16,2) NOT NULL,
  applied boolean NOT NULL DEFAULT false,
  applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (asset_id, journal_id)
);

CREATE INDEX IF NOT EXISTS idx_asset_depr_logs_journal ON public.fixed_asset_depreciation_logs(journal_id);

ALTER TABLE public.fixed_asset_depreciation_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS asset_depr_logs_staff_read ON public.fixed_asset_depreciation_logs;
CREATE POLICY asset_depr_logs_staff_read ON public.fixed_asset_depreciation_logs
  FOR SELECT TO authenticated
  USING (public.accounting_active_staff() OR public.payroll_active_staff());

REVOKE INSERT, UPDATE, DELETE ON public.fixed_asset_depreciation_logs FROM authenticated, anon;
