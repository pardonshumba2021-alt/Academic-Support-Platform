import Link from "next/link";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import ReportsCentre from "@/components/workspace/ReportsCentre";

export const dynamic = "force-dynamic";
export const metadata = { title: "Financial & Operational Reports" };

export default async function Page() {
  const [{ supabase, profile }, cfg] = await Promise.all([
    workspaceAccess(["owner", "finance", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const canReadAccounting = ["owner", "finance"].includes(profile.role);

  const [inv, q, rec, exp, acctCfg, accts, jrnls, lines] = await Promise.all([
    supabase
      .from("invoices")
      .select("id,invoice_no,student_id,amount,currency,status,due_date,created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("quotes")
      .select("id,quote_no,student_id,amount,currency,status,validity_until,created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("receipts")
      .select("id,receipt_no,invoice_id,amount,currency,method,transaction_reference,payment_date,status,verified_by,created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    supabase
      .from("expenses")
      .select("id,expense_no,category,description,amount,currency,expense_date,paid_from,status,created_at")
      .order("created_at", { ascending: false })
      .limit(500),
    canReadAccounting
      ? supabase
          .from("accounting_configuration")
          .select("posting_enabled,reporting_currency,currency_precision,accounting_basis")
          .eq("id", 1)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_accounts")
          .select("id,account_code,account_name,classification,is_reviewed,is_active")
          .order("account_code")
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_journals")
          .select(
            "id,journal_no,entry_date,currency,reporting_currency,exchange_rate,fx_rate_quote,fx_rate_source,fx_rate_date,fx_rate_reference,source_entity,source_record_id,narration,status,reversal_of,prepared_by,approved_by,executed_by,created_at",
          )
          .order("entry_date", { ascending: false })
          .limit(500)
      : Promise.resolve({ data: [], error: null } as any),
    canReadAccounting
      ? supabase
          .from("accounting_journal_lines")
          .select("id,journal_id,account_id,debit,credit,tx_debit,tx_credit,memo")
          .limit(5000)
      : Promise.resolve({ data: [], error: null } as any),
  ]);

  return (
    <>
      <ModuleHeading
        section="FINANCE / REPORTS CENTRE"
        title="Download, print & share branded reports."
        description="Export live commercial registers and posted-ledger accounting statements as PDF (with the official platform logo), CSV, or Excel (.xls), and share summaries directly via Email or WhatsApp."
      />
      {canReadAccounting && <Link href="/finance/profit-loss" className="exec-button ghost" style={{ marginBottom: 16 }}>View statement of profit or loss</Link>}
      <ReportsCentre
        brand={brand}
        role={profile.role}
        postingEnabled={Boolean(acctCfg?.data?.posting_enabled)}
        reportingCurrency={String(acctCfg?.data?.reporting_currency || "")}
        invoices={inv.data || []}
        quotes={q.data || []}
        receipts={rec.data || []}
        expenses={exp.data || []}
        accounts={accts.data || []}
        journals={jrnls.data || []}
        lines={lines.data || []}
      />
    </>
  );
}
