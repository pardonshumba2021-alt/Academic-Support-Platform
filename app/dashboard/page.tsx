import Link from "next/link";
import { ArrowUpRight, Bell, ClipboardList, FolderLock, ListChecks } from "lucide-react";
import { workspaceAccess } from "@/lib/workspace/access";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import RecordTable from "@/components/workspace/RecordTable";

export const metadata = { title: "Student workspace" };

export default async function Page() {
  const { supabase, user, profile } = await workspaceAccess([
    "student",
    "owner",
    "admin",
    "finance",
  ]);
  const [{ data, error }, notifRes] = await Promise.all([
    supabase
      .from("orders")
      .select("id,order_code,subject,academic_level,status,deadline,created_at,integrity_flag")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("is_read", false),
  ]);

  const records = (data || []).map((o: any) => ({
    id: o.order_code || o.id,
    title: `${o.order_code ? `${o.order_code} · ` : ""}${o.subject || "Learning request"}`,
    subtitle: o.academic_level || "Level not specified",
    status: o.status,
    deadline: o.deadline,
    created_at: o.created_at,
    flagged: o.integrity_flag,
  }));

  const unread = notifRes.count || 0;

  return (
    <>
      <div className="page-heading">
        <ModuleHeading
          section={`YOUR LEARNING WORKSPACE · ${profile.student_code || "ASP STUDENT"}`}
          title={`Welcome back, ${profile.full_name.split(" ")[0]}.`}
          description="Submit orders, upload and download files (PDF, Word, Excel, CSV, photos), and track updates on every sequential ASP order."
        />
        {profile.role === "student" && <Link href="/dashboard/messages" className="exec-button ghost" style={{ marginTop: 15 }}>Join student discussions <ArrowUpRight size={14} /></Link>}
        <Link href="/dashboard/orders/new" className="exec-button primary" style={{ marginTop: 15 }}>
          Start a new order <ArrowUpRight size={14} />
        </Link>
      </div>
      {error && (
        <div className="error-note" role="alert">
          Orders unavailable ({error.code}). Missing records have not been treated as zero.
        </div>
      )}
      <div className="stat-grid">
        {[
          {
            label: "Your orders",
            value: error ? "—" : String(records.length).padStart(2, "0"),
            note: "Latest 25 · your account only",
            icon: ClipboardList,
            href: "/dashboard/orders",
          },
          {
            label: "Active / open",
            value: error
              ? "—"
              : String(
                  records.filter((x) => !["completed", "cancelled"].includes(x.status)).length,
                ).padStart(2, "0"),
            note: "Track progress & deadlines",
            icon: ListChecks,
            href: "/dashboard/orders",
          },
          {
            label: "Private file exchange",
            value: "Active",
            note: "Upload & download up to 50 MB",
            icon: FolderLock,
            href: "/dashboard/files",
          },
          {
            label: "Unread alerts",
            value: String(unread).padStart(2, "0"),
            note: "Order & completed work updates",
            icon: Bell,
            href: "/dashboard/notifications",
          },
        ].map((c) => (
          <Link href={c.href} className="stat-card" key={c.label}>
            <div className="stat-top">
              <span>{c.label}</span>
              <span className="stat-icon">
                <c.icon size={15} />
              </span>
            </div>
            <div className="stat-value" style={{ fontSize: 26, marginTop: 12 }}>
              {c.value}
            </div>
            <div className="stat-bottom">{c.note}</div>
          </Link>
        ))}
      </div>
      <div className="section-title-row">
        <div>
          <h2>Your recent orders</h2>
          <p>Open My Orders to attach files, download completed work, or print PDF sheets.</p>
        </div>
        <Link className="text-link" href="/dashboard/orders">
          View all &amp; files <ArrowUpRight size={13} />
        </Link>
      </div>
      <RecordTable
        records={records}
        compact
        error={error ? "Your requests could not be loaded." : undefined}
      />
    </>
  );
}
