import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { workspaceAccess } from "@/lib/workspace/access";
import type { FinanceCustomer } from "@/lib/management/customer";
import { modules, settings } from "@/lib/management/registry";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import { loadOrdersForHub } from "@/lib/orders/loader";
import { loadEnquiriesForHub } from "@/lib/enquiries/loader";
import { loadAppointmentsForHub } from "@/lib/appointments/loader";
import { ALL_ROLES } from "@/lib/constants/roles";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import OrdersHub from "@/components/orders/OrdersHub";
import EnquiriesHub from "@/components/enquiries/EnquiriesHub";
import AppointmentsHub from "@/components/appointments/AppointmentsHub";
import SettingEditor from "./SettingEditor";
import FoundersEditor from "./FoundersEditor";
import EntityManager from "./EntityManager";
import AccessEditor from "./AccessEditor";
import HistoryExportBar from "./HistoryExportBar";

function Setup({ error }: { error: any }) {
  return (
    <div className="error-note" role="alert">
      <strong>The database needs the editable-management migration.</strong>
      <p>
        Apply the editable-management migration after the profiles repair, then refresh. No
        browser-only or pretend save is used. Code: {error?.code || "not configured"}.
      </p>
    </div>
  );
}

export default async function ManagementPage({
  module,
  page = 1,
  basePath = "/admin",
  fromEnquiry = null,
}: {
  module: string;
  page?: number;
  basePath?: "/admin" | "/manage";
  fromEnquiry?: string | null;
}) {
  const { supabase, profile } = await workspaceAccess(ALL_ROLES);
  const { data: caps, error: capError } = await supabase.rpc("workspace_my_capabilities");
  if (capError) {
    return (
      <>
        <ModuleHeading
          section="CONTROL CENTRE"
          title="Connect the saved controls."
          description="The editing interface is installed. Its database functions and permissions must also be applied to your project."
        />
        <Setup error={capError} />
      </>
    );
  }

  if (module === "history") {
    if (!caps?.governance) {
      return <div className="error-note">Governance permission is required.</div>;
    }
    const [{ data, error }, cfg] = await Promise.all([
      supabase
        .from("workspace_history")
        .select("*")
        .order("created_at", { ascending: false })
        .range((page - 1) * 50, page * 50 - 1),
      publicConfig(),
    ]);
    if (error) return <Setup error={error} />;
    const brand = documentBrandFromConfig(cfg);
    return (
      <>
        <ModuleHeading
          section="AUDIT HISTORY"
          title="Changes with an accountable actor."
          description="Append-only evidence is intentionally protected from editing. Correct a business record through its editor; the correction creates a new history entry."
        />
        <HistoryExportBar rows={data || []} page={page} brand={brand} />
        <div className="panel panel-body">
          {(data || []).map((r: any) => (
            <details
              key={r.id}
              style={{ padding: "16px 0", borderBottom: "1px solid var(--stroke)" }}
            >
              <summary style={{ fontSize: 12, cursor: "pointer" }}>
                {r.created_at} · {r.action} · {r.entity} · {r.record_id}
              </summary>
              <p className="quiet-note" style={{ margin: "12px 0" }}>
                Actor: {r.actor_id || "Database migration / trusted database process (no user signature)"}
              </p>
              <pre style={{ fontSize: 11, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>
                {JSON.stringify({ before: r.before_value, after: r.after_value }, null, 2)}
              </pre>
            </details>
          ))}
          {!data?.length && (
            <div className="empty-state">
              <h3>No history entries yet</h3>
              <p>Changes saved through the control centre will appear here with before/after revisions.</p>
            </div>
          )}
        </div>
        <nav aria-label="History pages" className="management-actions">
          {page > 1 && (
            <Link className="exec-button ghost" href={`?page=${page - 1}`}>
              Previous
            </Link>
          )}
          {data?.length === 50 && (
            <Link className="exec-button ghost" href={`?page=${page + 1}`}>
              Next
            </Link>
          )}
        </nav>
      </>
    );
  }

  if (module === "access") {
    if (!caps?.owner) {
      return (
        <div className="error-note">
          Only an active owner can manage people and role permissions.
        </div>
      );
    }
    const [p, r] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "id,student_code,full_name,email,phone,whatsapp_number,country,city,institution_type,institution_name,role,is_suspended,workspace_revision",
        )
        .order("full_name")
        .limit(200),
      supabase.from("workspace_role_permissions").select("*"),
    ]);
    if (p.error || r.error) return <Setup error={p.error || r.error} />;
    return (
      <>
        <ModuleHeading
          section="OWNER ACCESS MANAGEMENT"
          title="Delegate deliberately."
          description="Changes are enforced by the database functions, not just by hidden buttons."
        />
        <AccessEditor people={p.data || []} permissions={r.data || []} />
      </>
    );
  }

  if (module.startsWith("config-")) {
    const key = module.slice(7);
    const def = settings[key];
    if (!def) notFound();
    if (!caps?.configuration) {
      return <div className="error-note">Your role does not have configuration permission.</div>;
    }
    const { data, error } = await supabase
      .from("workspace_settings")
      .select("*")
      .eq("key", key)
      .single();
    if (error) return <Setup error={error} />;
    return (
      <>
        <ModuleHeading
          section="SAVED CONFIGURATION"
          title={def.title}
          description={
            key === "founders"
              ? "Upload profile portraits, photo galleries, and videos (up to 50 MB or YouTube/Vimeo links), and manage biographies, contacts, social handles, and essential links."
              : "Not hard-coded. Edit, save, and review each revision."
          }
        />
        {key === "founders" ? (
          <FoundersEditor row={data} />
        ) : (
          <SettingEditor key={key} settingKey={key} row={data} />
        )}
      </>
    );
  }

  const def = modules[module];
  if (!def) notFound();
  if (!caps?.[def.permission]) {
    return (
      <div className="error-note">
        Your role does not have {def.permission} management permission. An owner can change role
        permissions in the control centre.
      </div>
    );
  }

  // Dedicated rich Enquiries & Inbound Lead Triage Hub
  if (module === "enquiries") {
    const [hubData, cfg] = await Promise.all([
      loadEnquiriesForHub(supabase, { page, pageSize: 100 }),
      publicConfig(),
    ]);
    const brand = documentBrandFromConfig(cfg);
    return (
      <>
        <div className="page-heading">
          <ModuleHeading section="MANAGEMENT" title={def.title} description={def.description} />
          <Link
            href={basePath === "/admin" ? "/admin/appointments" : "/manage/appointments"}
            className="exec-button ghost"
            style={{ marginTop: 15 }}
          >
            Appointments schedule →
          </Link>
        </div>
        <Suspense fallback={<p className="quiet-note">Loading enquiries…</p>}>
          <EnquiriesHub
            rows={hubData.rows}
            staffOptions={hubData.staffOptions}
            orderOptions={hubData.orderOptions}
            currentUserId={profile.id}
            currentRole={profile.role}
            brand={brand}
            hasPublishedPrivacyPolicy={hubData.hasPublishedPrivacyPolicy}
            basePath={basePath}
            error={hubData.error}
          />
        </Suspense>
        <nav aria-label="Record pages" className="management-actions">
          {page > 1 && (
            <Link className="exec-button ghost" href={`?page=${page - 1}`}>
              Previous 100
            </Link>
          )}
          <span className="quiet-note">
            Page {page} · sequential ENQ reference codes · all changes audit-logged
          </span>
          {hubData.rows.length === 100 && (
            <Link className="exec-button ghost" href={`?page=${page + 1}`}>
              Next 100
            </Link>
          )}
        </nav>
      </>
    );
  }

  // Dedicated rich Appointments & Scheduling Command Hub
  if (module === "appointments") {
    const [hubData, cfg] = await Promise.all([
      loadAppointmentsForHub(supabase, {
        scope: "staff",
        userId: profile.id,
        fromEnquiryId: fromEnquiry,
      }),
      publicConfig(),
    ]);
    const brand = documentBrandFromConfig(cfg);
    return (
      <>
        <div className="page-heading">
          <ModuleHeading section="MANAGEMENT" title={def.title} description={def.description} />
          <Link
            href={basePath === "/admin" ? "/admin/enquiries" : "/manage/enquiries"}
            className="exec-button ghost"
            style={{ marginTop: 15 }}
          >
            Enquiries inbox →
          </Link>
        </div>
        <Suspense fallback={<p className="quiet-note">Loading appointments…</p>}>
          <AppointmentsHub
            rows={hubData.rows}
            notes={hubData.notes}
            directory={hubData.directory}
            mode="staff"
            currentUserId={profile.id}
            currentRole={profile.role}
            brand={brand}
            prefillEnquiry={hubData.prefillEnquiry}
            error={hubData.error}
          />
        </Suspense>
      </>
    );
  }

  // Dedicated rich Orders & Multi-Format File Delivery Hub (replaces bare UUID read-only table)
  if (module === "orders") {
    const [hubData, cfg] = await Promise.all([
      loadOrdersForHub(supabase, {
        scope: "all",
        userId: profile.id,
        page,
        pageSize: 100,
        includeStaff: true,
      }),
      publicConfig(),
    ]);
    const brand = documentBrandFromConfig(cfg);
    return (
      <>
        <div className="page-heading">
          <ModuleHeading section="MANAGEMENT" title={def.title} description={def.description} />
          <Link href="/admin/notifications" className="exec-button ghost" style={{ marginTop: 15 }}>
            Notification alerts &amp; log →
          </Link>
        </div>
        <Suspense fallback={<p className="quiet-note">Loading orders…</p>}>
          <OrdersHub
            rows={hubData.rows}
            mode="staff"
            currentUserId={profile.id}
            currentRole={profile.role}
            staffOptions={hubData.staffOptions}
            brand={brand}
            error={hubData.error}
          />
        </Suspense>
        <nav aria-label="Record pages" className="management-actions">
          {page > 1 && (
            <Link className="exec-button ghost" href={`?page=${page - 1}`}>
              Previous 100
            </Link>
          )}
          <span className="quiet-note">
            Page {page} · showing sequential ASP Order IDs &amp; ASP Student IDs
          </span>
          {hubData.rows.length === 100 && (
            <Link className="exec-button ghost" href={`?page=${page + 1}`}>
              Next 100
            </Link>
          )}
        </nav>
      </>
    );
  }

  const keys = Array.from(
    new Set([
      "id",
      "workspace_revision",
      ...def.columns,
      ...def.fields.map((f) => f.key),
      ...(def.detailColumns || []),
    ]),
  );

  const [{ data, error }, cfg] = await Promise.all([
    supabase
      .from(def.table)
      .select(keys.join(","))
      .order("id", { ascending: false })
      .range((page - 1) * 100, page * 100 - 1),
    publicConfig(),
  ]);
  if (error) return <Setup error={error} />;
  const brand = documentBrandFromConfig(cfg);

  let approvals: any[] = [];
  let reviews: any[] = [];
  if (module === "decisions") {
    const [a, r] = await Promise.all([
      supabase.from("workspace_approvals").select("*").limit(1000),
      supabase.from("workspace_reviews").select("id,outcome,workspace_revision").limit(500),
    ]);
    if (a.error || r.error) return <Setup error={a.error || r.error} />;
    approvals = a.data || [];
    reviews = r.data || [];
  }

  const linkedIds = ["invoices", "quotes"].includes(module)
    ? Array.from(new Set<string>((data || []).flatMap((row: any) => row.student_id ? [row.student_id] : [])))
    : [];
  const linkedCustomers: FinanceCustomer[] = linkedIds.length
    ? (await supabase.rpc("workspace_finance_customers", { p_linked_ids: linkedIds })).data || []
    : [];

  // Load Chart of Accounts, linked journals, and FX config for posting finance sub-ledgers
  const isPostingSubledger = ["invoices", "receipts", "expenses"].includes(module);
  const canReadAccounting = ["owner", "finance"].includes(profile.role);
  let accounts: any[] = [];
  let journals: any[] = [];
  let accountingConfig: { reportingCurrency: string; precision: number; fxRateSource: string } | undefined;
  if (isPostingSubledger && canReadAccounting) {
    const [aRes, jRes, cRes] = await Promise.all([
      supabase
        .from("accounting_accounts")
        .select("id,account_code,account_name,classification,is_reviewed,is_active")
        .order("account_code"),
      supabase
        .from("accounting_journals")
        .select("id,journal_no,status,currency,reporting_currency,entry_date")
        .order("created_at", { ascending: false })
        .limit(500),
      supabase
        .from("accounting_configuration")
        .select("reporting_currency,currency_precision,fx_rate_source")
        .eq("id", 1)
        .maybeSingle(),
    ]);
    accounts = aRes.data || [];
    journals = jRes.data || [];
    if (cRes.data) {
      accountingConfig = {
        reportingCurrency: String(cRes.data.reporting_currency || "USD").toUpperCase(),
        precision: Number(cRes.data.currency_precision ?? 2),
        fxRateSource: String(cRes.data.fx_rate_source || "RBZ official daily interbank mid-rate")
          .split(".")[0]
          .trim(),
      };
    }
  }

  return (
    <>
      <ModuleHeading section="MANAGEMENT" title={def.title} description={def.description} />
      <EntityManager
        key={`${module}-${page}`}
        entity={module}
        rows={data || []}
        approvals={approvals}
        reviews={reviews}
        brand={brand}
        accounts={accounts}
        linkedCustomers={linkedCustomers}
        journals={journals}
        accountingConfig={accountingConfig}
      />
      <nav aria-label="Record pages" className="management-actions">
        {page > 1 && (
          <Link className="exec-button ghost" href={`?page=${page - 1}`}>
            Previous 100
          </Link>
        )}
        <span className="quiet-note">Page {page} · record search filters this page</span>
        {data?.length === 100 && (
          <Link className="exec-button ghost" href={`?page=${page + 1}`}>
            Next 100
          </Link>
        )}
      </nav>
    </>
  );
}
