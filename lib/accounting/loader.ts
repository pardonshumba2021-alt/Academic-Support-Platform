import "server-only";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";

// PostgREST caps individual responses. Count in the first request so a capped
// response is not mistaken for a complete ledger.
async function loadAccountingRows(supabase: Awaited<ReturnType<typeof workspaceAccess>>["supabase"], table: string) {
  const size = 500;
  const fetchPage = (start: number, count = false) => supabase.from(table)
    .select("*", count ? { count: "exact" } : undefined)
    .order("id", { ascending: true }).range(start, start + size - 1);
  const first = await fetchPage(0, true);
  if (first.error) return first;
  const data: any[] = [...(first.data || [])];
  const count = first.count ?? data.length;
  while (data.length < count) {
    const page = await fetchPage(data.length);
    if (page.error) return { data: null, error: page.error };
    if (!page.data?.length) break;
    data.push(...page.data);
  }
  if (data.length !== count || new Set(data.map((row) => row.id)).size !== data.length) {
    return { data: null, error: { message: "The ledger changed while loading. Refresh to retry." } };
  }
  return { data, error: null };
}

export async function loadFinanceBooksData() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(["owner", "finance", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const canReadAccounting = ["owner", "finance"].includes(profile.role);
  const isOwner = profile.role === "owner";

  const [
    acctCfg,
    accounts,
    journals,
    lines,
    periods,
    review,
    reconciliations,
    invoices,
    receipts,
    expenses,
    payrollRuns,
    fixedAssets,
  ] = await Promise.all([
    canReadAccounting
      ? supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    canReadAccounting
      ? loadAccountingRows(supabase, "accounting_accounts")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? loadAccountingRows(supabase, "accounting_journals")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? loadAccountingRows(supabase, "accounting_journal_lines")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_periods")
          .select("*")
          .order("period_start", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [], error: null } as any),
    isOwner
      ? supabase.from("accounting_professional_review").select("*").eq("id", 1).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_reconciliations")
          .select("*")
          .order("statement_date", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [], error: null } as any),
    supabase
      .from("invoices")
      .select(
        "id,invoice_no,student_id,amount,currency,status,due_date,debit_account_id,credit_account_id,journal_id,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("receipts")
      .select(
        "id,receipt_no,invoice_id,amount,currency,method,transaction_reference,payment_date,status,debit_account_id,credit_account_id,journal_id,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("expenses")
      .select(
        "id,expense_no,expense_date,category,description,amount,currency,paid_from,status,debit_account_id,credit_account_id,journal_id,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("payroll_runs")
      .select(
        "id,run_code,period_month,pay_date,title,currency,reporting_currency,total_gross,total_net,total_cost_to_company,reporting_total_net,status,employee_count,accrual_journal_id,payment_journal_id",
      )
      .order("period_month", { ascending: false })
      .limit(120),
    supabase
      .from("fixed_assets")
      .select(
        "id,asset_code,asset_name,category,balance_class,acquisition_date,currency,purchase_cost,reporting_cost,accumulated_depreciation,residual_value,status,acquisition_journal_id",
      )
      .order("asset_code", { ascending: true })
      .limit(500),
  ]);

  return {
    role: profile.role,
    isOwner,
    canReadAccounting,
    brand,
    config: acctCfg.data || {},
    accounts: accounts.data || [],
    journals: journals.data || [],
    lines: lines.data || [],
    periods: periods.data || [],
    review: review.data || null,
    reconciliations: reconciliations.error ? [] : reconciliations.data || [],
    invoices: invoices.data || [],
    receipts: receipts.data || [],
    expenses: expenses.data || [],
    payrollRuns: payrollRuns.error ? [] : payrollRuns.data || [],
    fixedAssets: fixedAssets.error ? [] : fixedAssets.data || [],
    error: [acctCfg, accounts, journals, lines].find((x) => x?.error)?.error?.message || null,
  };
}

export async function loadPayrollWorkspaceData() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(["owner", "admin", "finance", "hr"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const isOwner = profile.role === "owner";
  const canReadAccounting = ["owner", "finance"].includes(profile.role);

  const [acctCfg, accounts, journals, employees, runs, items, profilesRes] = await Promise.all([
    canReadAccounting
      ? supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    canReadAccounting
      ? supabase.from("accounting_accounts").select("*").order("account_code")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_journals")
          .select("id,journal_no,entry_date,status,source_entity,source_record_id,currency,narration")
          .in("source_entity", ["payroll", "payroll_payment"])
          .order("created_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [], error: null } as any),
    supabase.from("employees").select("*").order("employee_code", { ascending: true }).limit(1000),
    supabase.from("payroll_runs").select("*").order("period_month", { ascending: false }).limit(200),
    supabase
      .from("payroll_items")
      .select("*")
      .order("employee_code", { ascending: true })
      .limit(5000),
    isOwner
      ? supabase
          .from("profiles")
          .select("id,full_name,email,role,is_suspended,student_code")
          .order("full_name", { ascending: true })
          .limit(1000)
      : Promise.resolve({ data: [], error: null } as any),
  ]);

  return {
    role: profile.role,
    isOwner,
    canReadAccounting,
    brand,
    config: acctCfg.data || {},
    accounts: accounts.error ? [] : accounts.data || [],
    journals: journals.error ? [] : journals.data || [],
    employees: employees.error ? [] : employees.data || [],
    runs: runs.error ? [] : runs.data || [],
    items: items.error ? [] : items.data || [],
    profiles: profilesRes.error ? [] : profilesRes.data || [],
    error: [employees, runs, items].find((x) => x?.error)?.error?.message || null,
  };
}

export async function loadAssetRegisterData() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(["owner", "admin", "finance", "operations", "auditor", "it_support"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const isOwner = profile.role === "owner";
  const canReadAccounting = ["owner", "finance"].includes(profile.role);
  const canEdit = ["owner", "admin", "finance", "operations"].includes(profile.role);

  const [acctCfg, accounts, journals, assets, deprLogs, employees] = await Promise.all([
    canReadAccounting
      ? supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    canReadAccounting
      ? supabase.from("accounting_accounts").select("*").order("account_code")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_journals")
          .select("id,journal_no,entry_date,status,source_entity,source_record_id,currency,narration")
          .in("source_entity", ["asset_acquisition", "asset_depreciation", "asset_disposal"])
          .order("created_at", { ascending: false })
          .limit(300)
      : Promise.resolve({ data: [], error: null } as any),
    supabase.from("fixed_assets").select("*").order("asset_code", { ascending: true }).limit(2000),
    canReadAccounting
      ? supabase
          .from("fixed_asset_depreciation_logs")
          .select("*")
          .order("period_date", { ascending: false })
          .limit(1000)
      : Promise.resolve({ data: [], error: null } as any),
    ["owner", "admin", "finance", "hr"].includes(profile.role)
      ? supabase
          .from("employees")
          .select("id,employee_code,full_name,department,job_title,status")
          .order("full_name", { ascending: true })
          .limit(1000)
      : Promise.resolve({ data: [], error: null } as any),
  ]);

  return {
    role: profile.role,
    isOwner,
    canEdit,
    canReadAccounting,
    brand,
    config: acctCfg.data || {},
    accounts: accounts.error ? [] : accounts.data || [],
    journals: journals.error ? [] : journals.data || [],
    assets: assets.error ? [] : assets.data || [],
    deprLogs: deprLogs.error ? [] : deprLogs.data || [],
    employees: employees.error ? [] : employees.data || [],
    error: assets.error?.message || null,
  };
}
