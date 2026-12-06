import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { workspaceAccess } from "@/lib/workspace/access";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";
import { publicConfig } from "@/lib/management/public-config";
import type {
  ActiveSessionRow,
  FounderRawPayload,
  TrackedBloggerDomainRow,
  VisitEventRow,
} from "@/lib/analytics/founder-engine";
import type { AccountRow, JournalLineRow, JournalRow } from "@/lib/accounting/engine";

async function safeList<T = Record<string, any>>(
  label: string,
  errors: string[],
  query: PromiseLike<{ data: T[] | null; error: { message?: string; code?: string } | null }>,
): Promise<T[]> {
  try {
    const res = await query;
    if (res.error) {
      errors.push(`${label} (${res.error.code || "unavailable"})`);
      return [];
    }
    return res.data || [];
  } catch {
    errors.push(`${label} (unavailable)`);
    return [];
  }
}

async function safeSingle<T = Record<string, any>>(
  label: string,
  errors: string[],
  query: PromiseLike<{ data: T | null; error: { message?: string; code?: string } | null }>,
): Promise<T | null> {
  try {
    const res = await query;
    if (res.error) {
      errors.push(`${label} (${res.error.code || "unavailable"})`);
      return null;
    }
    return res.data ?? null;
  } catch {
    errors.push(`${label} (unavailable)`);
    return null;
  }
}

async function safeCount(
  label: string,
  errors: string[],
  query: PromiseLike<{ count: number | null; error: { message?: string; code?: string } | null }>,
): Promise<number> {
  try {
    const res = await query;
    if (res.error) {
      errors.push(`${label} (${res.error.code || "unavailable"})`);
      return 0;
    }
    return res.count ?? 0;
  } catch {
    errors.push(`${label} (unavailable)`);
    return 0;
  }
}

export async function loadFounderDashboardWithClient(
  supabase: SupabaseClient,
  profile: { full_name?: string | null; role: string },
): Promise<FounderRawPayload> {
  const errors: string[] = [];
  const generatedAt = new Date().toISOString();
  const since24h = new Date(Date.now() - 24 * 3_600_000).toISOString();
  const since365d = new Date(Date.now() - 370 * 86_400_000).toISOString();

  const pubCfg = await publicConfig().catch(() => null);
  const siteUrl =
    String(pubCfg?.business?.canonical_url || "").trim() ||
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    "https://academic-support-platform-5gfn.vercel.app";

  const prov = getNotificationProviderStatus();

  const [
    activeSessions,
    visitEvents,
    trackedBloggers,
    profiles,
    orders,
    enquiries,
    services,
    pricingRules,
    contentPosts,
    faqs,
    testimonials,
    quotes,
    invoices,
    receipts,
    expenses,
    creditNotes,
    refunds,
    paymentSubmissions,
    accountingConfig,
    accountingAccounts,
    accountingJournals,
    accountingLines,
    accountingPeriods,
    accountingReview,
    accountingReconciliations,
    accountingAuditEvents,
    employees,
    payrollRuns,
    fixedAssets,
    complaints,
    appointments,
    assignments,
    milestones,
    reviews,
    timeLogs,
    orderFiles,
    messages,
    notifications,
    notificationDispatches,
    pushSubscriptionsCount,
    workspaceDecisions,
    workspaceRolePermissions,
    policies,
    policyAcknowledgements,
    auditLogs,
    workspaceHistory,
  ] = await Promise.all([
    safeList<ActiveSessionRow>(
      "Live sessions",
      errors,
      supabase
        .from("site_active_sessions")
        .select("*")
        .gte("last_seen_at", since24h)
        .order("last_seen_at", { ascending: false })
        .limit(500),
    ),
    safeList<VisitEventRow>(
      "Visit telemetry",
      errors,
      supabase
        .from("site_visit_events")
        .select(
          "id,session_id,visitor_id,event_type,path,page_title,section_group,referrer_url,referrer_domain,utm_source,utm_medium,utm_campaign,utm_content,traffic_channel,is_blogger,blogger_platform,blogger_signal,blogger_confidence,is_bot,device_type,browser_family,os_family,country_code,country_name,region,city,engagement_seconds,scroll_depth,is_authenticated,user_role,is_returning,action_label,action_target,created_at,last_seen_at",
        )
        .gte("created_at", since365d)
        .order("created_at", { ascending: false })
        .limit(5000),
    ),
    safeList<TrackedBloggerDomainRow>(
      "Tracked bloggers",
      errors,
      supabase
        .from("tracked_blogger_domains")
        .select("id,domain,blogger_name,category,contact_handle,utm_tag,notes,is_active,created_at,updated_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ),
    safeList(
      "Profiles",
      errors,
      supabase
        .from("profiles")
        .select("id,full_name,email,role,is_suspended,country,city,institution_type,institution_name,student_code,created_at")
        .order("created_at", { ascending: false })
        .limit(2000),
    ),
    safeList(
      "Orders",
      errors,
      supabase
        .from("orders")
        .select(
          "id,order_code,student_id,student_code,student_full_name,service_id,academic_level,subject,status,deadline,assigned_to,integrity_flag,student_country,student_city,student_institution_name,created_at,updated_at",
        )
        .order("created_at", { ascending: false })
        .limit(2000),
    ),
    safeList(
      "Enquiries",
      errors,
      supabase
        .from("enquiries")
        .select("id,name,email,subject,status,created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
    ),
    safeList(
      "Services",
      errors,
      supabase
        .from("services")
        .select("id,slug,title,category,currency,price_amount,is_active,sort_order,created_at")
        .order("sort_order", { ascending: true })
        .limit(200),
    ),
    safeList(
      "Pricing rules",
      errors,
      supabase
        .from("service_pricing_rules")
        .select("id,service_id,currency,amount,is_active,version,created_at")
        .limit(500),
    ),
    safeList(
      "Content posts",
      errors,
      supabase
        .from("content_posts")
        .select("id,slug,title,status,published_at,created_at,updated_at")
        .order("created_at", { ascending: false })
        .limit(300),
    ),
    safeList(
      "FAQs",
      errors,
      supabase.from("faqs").select("id,category,is_active").limit(300),
    ),
    safeList(
      "Testimonials",
      errors,
      supabase
        .from("testimonials")
        .select("id,name,rating,is_active,is_placeholder,created_at")
        .limit(300),
    ),
    safeList(
      "Quotes",
      errors,
      supabase
        .from("quotes")
        .select("id,quote_no,order_id,amount,currency,status,validity_until,created_at")
        .order("created_at", { ascending: false })
        .limit(1500),
    ),
    safeList(
      "Invoices",
      errors,
      supabase
        .from("invoices")
        .select("id,invoice_no,order_id,amount,currency,deposit_amount,balance_amount,due_date,status,journal_id,created_at")
        .order("created_at", { ascending: false })
        .limit(1500),
    ),
    safeList(
      "Receipts",
      errors,
      supabase
        .from("receipts")
        .select("id,receipt_no,invoice_id,amount,currency,method,payment_date,status,journal_id,created_at")
        .order("created_at", { ascending: false })
        .limit(1500),
    ),
    safeList(
      "Expenses",
      errors,
      supabase
        .from("expenses")
        .select("id,expense_no,expense_date,category,description,amount,currency,paid_from,status,journal_id,created_at")
        .order("created_at", { ascending: false })
        .limit(1500),
    ),
    safeList(
      "Credit notes",
      errors,
      supabase.from("credit_notes").select("id,credit_no,amount,status,created_at").limit(500),
    ),
    safeList(
      "Refunds",
      errors,
      supabase.from("refunds").select("id,amount,status,created_at").limit(500),
    ),
    safeList(
      "Payment submissions",
      errors,
      supabase
        .from("payment_submissions")
        .select("id,submission_code,student_full_name,order_code,invoice_no,amount,currency,method,transaction_reference,status,payment_date,created_at")
        .order("created_at", { ascending: false })
        .limit(1000),
    ),
    safeSingle(
      "Accounting config",
      errors,
      supabase.from("accounting_configuration").select("*").eq("id", 1).maybeSingle(),
    ),
    safeList<AccountRow>(
      "Chart of accounts",
      errors,
      supabase
        .from("accounting_accounts")
        .select("id,account_code,account_name,classification,sub_classification,intended_use,is_active,is_reviewed,review_note")
        .order("account_code", { ascending: true })
        .limit(500),
    ),
    safeList<JournalRow>(
      "Accounting journals",
      errors,
      supabase
        .from("accounting_journals")
        .select(
          "id,journal_no,entry_date,narration,currency,reporting_currency,exchange_rate,fx_rate_quote,fx_rate_source,fx_rate_date,fx_rate_reference,source_entity,source_record_id,status,reversal_of,prepared_by,approved_by,executed_by,executed_at,created_at",
        )
        .order("entry_date", { ascending: false })
        .limit(2000),
    ),
    safeList<JournalLineRow>(
      "Journal lines",
      errors,
      supabase
        .from("accounting_journal_lines")
        .select("id,journal_id,line_no,account_id,debit,credit,tx_debit,tx_credit,memo")
        .limit(6000),
    ),
    safeList<{ period_start: string; is_closed: boolean }>(
      "Accounting periods",
      errors,
      supabase.from("accounting_periods").select("period_start,is_closed").limit(200),
    ),
    safeSingle(
      "Professional review",
      errors,
      supabase
        .from("accounting_professional_review")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
    safeList(
      "Bank reconciliations",
      errors,
      supabase.from("accounting_reconciliations").select("id,account_id,statement_date,status,difference").limit(500),
    ),
    safeList(
      "Accounting audit",
      errors,
      supabase
        .from("accounting_audit_events")
        .select("id,event_type,entity_type,entity_id,created_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ),
    safeList(
      "Employees",
      errors,
      supabase
        .from("employees")
        .select(
          "id,employee_code,profile_id,full_name,department,job_title,employment_type,assigned_role,status,pay_currency,base_salary,housing_allowance,transport_allowance,other_allowance,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(500),
    ),
    safeList(
      "Payroll runs",
      errors,
      supabase
        .from("payroll_runs")
        .select(
          "id,run_code,period_month,title,currency,reporting_currency,status,employee_count,total_gross,total_net,total_paye,total_aids_levy,total_nssa_employee,total_nssa_employer,total_employer_cost,total_cost_to_company,reporting_total_gross,reporting_total_net,reporting_total_ctc,created_at,updated_at",
        )
        .order("period_month", { ascending: false })
        .limit(200),
    ),
    safeList(
      "Fixed assets",
      errors,
      supabase
        .from("fixed_assets")
        .select(
          "id,asset_code,asset_name,category,balance_class,status,condition,currency,purchase_cost,reporting_cost,residual_value,useful_life_months,depreciation_method,annual_depr_rate,accumulated_depreciation,acquisition_journal_id,created_at",
        )
        .order("created_at", { ascending: false })
        .limit(1000),
    ),
    safeList(
      "Complaints",
      errors,
      supabase.from("complaints").select("id,subject,status,created_at").order("created_at", { ascending: false }).limit(500),
    ),
    safeList(
      "Appointments",
      errors,
      supabase.from("appointments").select("id,scheduled_at,duration_minutes,status,created_at").limit(500),
    ),
    safeList(
      "Assignments",
      errors,
      supabase.from("assignments").select("id,order_id,tutor_id,status,conflict_declared,created_at").limit(1000),
    ),
    safeList(
      "Milestones",
      errors,
      supabase.from("milestones").select("id,order_id,status,due_date").limit(1500),
    ),
    safeList(
      "Reviews",
      errors,
      supabase.from("reviews").select("id,order_id,decision,created_at").limit(1000),
    ),
    safeList(
      "Time logs",
      errors,
      supabase.from("time_logs").select("id,tutor_id,order_id,duration_minutes,created_at").limit(2000),
    ),
    safeList(
      "Order files",
      errors,
      supabase.from("order_files").select("id,file_size,is_deliverable,file_category,created_at").limit(2000),
    ),
    safeList(
      "Messages",
      errors,
      supabase.from("messages").select("id,is_read,created_at").limit(2000),
    ),
    safeList(
      "Notifications",
      errors,
      supabase.from("notifications").select("id,type,is_read,channel,created_at").order("created_at", { ascending: false }).limit(500),
    ),
    safeList(
      "Notification dispatches",
      errors,
      supabase
        .from("notification_dispatches")
        .select("id,event_type,order_code,channel,recipient_label,subject,status,provider,created_at")
        .order("created_at", { ascending: false })
        .limit(500),
    ),
    safeCount(
      "Push subscriptions",
      errors,
      supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
    ),
    safeList(
      "Workspace decisions",
      errors,
      supabase.from("workspace_decisions").select("id,title,workflow_state,category,created_at").limit(300),
    ),
    safeList(
      "Role permissions",
      errors,
      supabase.from("workspace_role_permissions").select("role,permission,enabled").limit(300),
    ),
    safeList(
      "Policies",
      errors,
      supabase.from("policies").select("id,type,version,title,is_active").limit(100),
    ),
    safeList(
      "Policy acknowledgements",
      errors,
      supabase.from("policy_acknowledgements").select("id,policy_id,user_id,acknowledged_at").limit(1000),
    ),
    safeList(
      "Audit logs",
      errors,
      supabase
        .from("audit_logs")
        .select("id,user_id,action,entity_type,entity_id,created_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ),
    safeList(
      "Workspace history",
      errors,
      supabase
        .from("workspace_history")
        .select("id,actor_id,action,entity,record_id,created_at")
        .order("created_at", { ascending: false })
        .limit(200),
    ),
  ]);

  return {
    founderName: String(profile.full_name || "Founder"),
    founderRole: String(profile.role || "owner"),
    siteUrl: siteUrl.replace(/\/+$/, ""),
    generatedAt,
    errors,
    providerStatus: {
      inApp: Boolean(prov.inApp?.configured),
      webPush: Boolean(prov.webPush?.configured),
      email: Boolean(prov.email?.configured),
      whatsapp: Boolean(prov.whatsapp?.configured),
      emailProvider: prov.email?.provider || null,
      whatsappProvider: prov.whatsapp?.provider || null,
    },
    activeSessions,
    visitEvents,
    trackedBloggers,
    profiles,
    orders,
    enquiries,
    services,
    pricingRules,
    contentPosts,
    faqs,
    testimonials,
    quotes,
    invoices,
    receipts,
    expenses,
    creditNotes,
    refunds,
    paymentSubmissions,
    accountingConfig,
    accountingAccounts,
    accountingJournals,
    accountingLines,
    accountingPeriods,
    accountingReview,
    accountingReconciliations,
    accountingAuditEvents,
    employees,
    payrollRuns,
    fixedAssets,
    complaints,
    appointments,
    assignments,
    milestones,
    reviews,
    timeLogs,
    orderFiles,
    messages,
    notifications,
    notificationDispatches,
    pushSubscriptionsCount,
    workspaceDecisions,
    workspaceRolePermissions,
    policies,
    policyAcknowledgements,
    auditLogs,
    workspaceHistory,
  };
}

export async function loadFounderDashboardData(): Promise<FounderRawPayload> {
  const { supabase, profile } = await workspaceAccess(["owner", "admin"]);
  return loadFounderDashboardWithClient(supabase, profile);
}
