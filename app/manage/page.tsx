import Link from "next/link";
import { workspaceAccess } from "@/lib/workspace/access";
import { modules, settings } from "@/lib/management/registry";
import { ALL_ROLES, roleLabel } from "@/lib/constants/roles";
import ModuleHeading from "@/components/workspace/ModuleHeading";

export default async function Page() {
  const { supabase, profile } = await workspaceAccess(ALL_ROLES);
  const { data: caps, error } = await supabase.rpc("workspace_my_capabilities");
  const permittedModules = Object.entries(modules).filter(([, m]) => caps?.[m.permission]);
  const canPayroll = ["owner", "admin", "finance", "hr"].includes(profile.role);
  const canAssets = ["owner", "admin", "finance", "operations", "auditor", "it_support"].includes(profile.role);
  const hasAny =
    permittedModules.length > 0 ||
    canPayroll ||
    canAssets ||
    Boolean(caps?.configuration) ||
    Boolean(caps?.owner) ||
    Boolean(caps?.governance);

  return (
    <>
      <ModuleHeading
        section="DELEGATED MANAGEMENT"
        title="Your authorised controls."
        description={`Signed in as ${roleLabel(profile.role)}. Owners assign management capabilities in the Role-Permission Matrix, and PostgreSQL rechecks your authority on every save.`}
      />
      {error ? (
        <p className="error-note">
          Apply the editable-management migration before using these controls.
        </p>
      ) : !hasAny ? (
        <div className="module-grid">
          <Link href="/manage/payslips" className="panel module-card">
            <h2>My Payslips</h2>
            <p>View and download branded PDF copies of your approved and paid monthly payslips.</p>
            <span className="text-link">View payslips →</span>
          </Link>
          <div className="panel panel-body">
            <div className="empty-state">
              <h3>No delegated management permissions</h3>
              <p>
                Your account role currently has no management capabilities enabled. An active owner
                can assign capabilities in the owner control centre if needed.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="module-grid">
          {permittedModules.map(([key, m]) => (
            <Link href={`/manage/${key}`} key={key} className="panel module-card">
              <h2>{m.title}</h2>
              <p>{m.description}</p>
              <span className="text-link">
                {m.fields.length > 0 || m.create || key === "orders"
                  ? "Manage records →"
                  : "View records →"}
              </span>
            </Link>
          ))}
          {caps?.configuration &&
            Object.entries(settings).map(([key, s]) => (
              <Link key={key} className="panel module-card" href={`/manage/config-${key}`}>
                <h2>{s.title}</h2>
                <p>{s.description}</p>
                <span className="text-link">Edit configuration →</span>
              </Link>
            ))}
          {caps?.owner && (
            <Link className="panel module-card" href="/manage/access">
              <h2>People &amp; permissions</h2>
              <p>Manage roles and delegated capabilities.</p>
              <span className="text-link">Manage access →</span>
            </Link>
          )}
          {canPayroll && (
            <Link href="/manage/payroll" className="panel module-card">
              <h2>Monthly Payroll &amp; Employees</h2>
              <p>Manage employee records, run monthly payroll, generate payslips, and export/import in all formats.</p>
              <span className="text-link">Open payroll hub →</span>
            </Link>
          )}
          {canAssets && (
            <Link href="/manage/assets" className="panel module-card">
              <h2>Fixed &amp; Business Asset Register</h2>
              <p>Track Non-Current &amp; Current assets, depreciation schedules, custodians, and CSV/PDF exports.</p>
              <span className="text-link">Open asset register →</span>
            </Link>
          )}
          <Link href="/manage/payslips" className="panel module-card">
            <h2>My Payslips</h2>
            <p>View and download branded PDF copies of your approved and paid monthly payslips.</p>
            <span className="text-link">View payslips →</span>
          </Link>
          {caps?.governance && (
            <Link href="/manage/history" className="panel module-card">
              <h2>Change history</h2>
              <p>Inspect append-only audit evidence.</p>
              <span className="text-link">Review history →</span>
            </Link>
          )}
        </div>
      )}
    </>
  );
}
