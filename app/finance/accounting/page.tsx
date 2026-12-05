import AccountingWorkspace from "@/components/workspace/AccountingWorkspace";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";

export const dynamic = "force-dynamic";

export default async function Page() {
  const { supabase, profile } = await workspaceAccess(["owner", "admin", "finance"]);
  if (!["owner", "finance"].includes(profile.role)) {
    return (
      <>
        <ModuleHeading
          section="ACCOUNTING CONTROLS"
          title="Owner or finance role required."
          description="Accounting configuration, chart of accounts, journals, and period locks are enforced by database security policies."
        />
        <div className="error-note" role="alert">
          <strong>Access restricted by database policy.</strong>
          <p>
            Only active <code>owner</code> and <code>finance</code> accounts can read or manage
            accounting control records. Ask an owner to update your role in People &amp; access if
            required.
          </p>
        </div>
      </>
    );
  }
  const [c, a, j, l, p, r, e] = await Promise.all([
    supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle(),
    supabase.from("accounting_accounts").select("*").order("account_code"),
    supabase.from("accounting_journals").select("*").order("created_at", { ascending: false }).limit(100),
    supabase.from("accounting_journal_lines").select("*").limit(1000),
    supabase.from("accounting_periods").select("*").order("period_start", { ascending: false }).limit(60),
    profile.role === "owner"
      ? supabase.from("accounting_professional_review").select("*").eq("id", 1).maybeSingle()
      : Promise.resolve({ data: null, error: null } as any),
    supabase.from("accounting_audit_events").select("*").order("created_at", { ascending: false }).limit(100),
  ]);
  const missing = [c, a, j, l, p, e, ...(profile.role === "owner" ? [r] : [])].find((x) => x?.error);
  if (missing) {
    return (
      <>
        <ModuleHeading
          section="ACCOUNTING CONTROLS"
          title="Install the accounting migration."
          description="The editor uses database-backed controls. It will not pretend a local screen is a saved decision."
        />
        <div className="error-note" role="alert">
          <strong>Accounting controls are not installed yet.</strong>
          <p>
            Apply <code>supabase/migrations/20261204_accounting_controls.sql</code> to this Supabase
            project, then reload this page. Database error code:{" "}
            {missing?.error?.code || "unavailable"}.
          </p>
        </div>
      </>
    );
  }
  const cfg = await publicConfig();
  const brand = documentBrandFromConfig(cfg);
  return (
    <AccountingWorkspace
      role={profile.role}
      config={c.data || {}}
      accounts={a.data || []}
      journals={j.data || []}
      lines={l.data || []}
      periods={p.data || []}
      review={r.data || null}
      events={e.data || []}
      brand={brand}
    />
  );
}
