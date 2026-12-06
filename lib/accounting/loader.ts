import "server-only";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";

export async function loadFinanceBooksData() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(["owner", "finance", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const canReadAccounting = ["owner", "finance"].includes(profile.role);
  const isOwner = profile.role === "owner";

  const [acctCfg, accounts, journals, lines, periods, review, reconciliations, invoices, receipts, expenses] =
    await Promise.all([
      canReadAccounting
        ? supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle()
        : Promise.resolve({ data: null, error: null } as any),
      canReadAccounting
        ? supabase.from("accounting_accounts").select("*").order("account_code")
        : Promise.resolve({ data: [], error: null } as any),
      canReadAccounting
        ? supabase
            .from("accounting_journals")
            .select("*")
            .order("entry_date", { ascending: false })
            .limit(1000)
        : Promise.resolve({ data: [], error: null } as any),
      canReadAccounting
        ? supabase.from("accounting_journal_lines").select("*").limit(5000)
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
    error: [acctCfg, accounts, journals, lines].find((x) => x?.error)?.error?.message || null,
  };
}
