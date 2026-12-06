"use client";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { setPerson, setRolePermission } from "@/lib/management/actions";
import {
  MATRIX_ROLES,
  ROLE_CATALOG,
  ROLE_CATEGORY_LABELS,
  roleLabel,
  type RoleCategory,
} from "@/lib/constants/roles";

const CAPABILITIES = [
  { key: "configuration", label: "Configuration" },
  { key: "services", label: "Services" },
  { key: "content", label: "Content" },
  { key: "operations", label: "Operations" },
  { key: "finance", label: "Finance" },
  { key: "governance", label: "Governance" },
] as const;

const CATEGORY_ORDER: RoleCategory[] = ["leadership", "employees", "academic", "external"];

type FilterKey = "all" | RoleCategory;

export default function AccessEditor({
  people,
  permissions,
}: {
  people: any[];
  permissions: any[];
}) {
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<FilterKey>("all");
  const router = useRouter();

  const groupedSelectRoles = useMemo(
    () =>
      CATEGORY_ORDER.map((cat) => ({
        category: cat,
        label: ROLE_CATEGORY_LABELS[cat],
        items: ROLE_CATALOG.filter((r) => r.category === cat),
      })),
    [],
  );

  const visibleMatrixRoles = useMemo(
    () =>
      categoryFilter === "all"
        ? MATRIX_ROLES
        : MATRIX_ROLES.filter((r) => r.category === categoryFilter),
    [categoryFilter],
  );

  const filterCounts = useMemo(
    () => ({
      all: MATRIX_ROLES.length,
      leadership: MATRIX_ROLES.filter((r) => r.category === "leadership").length,
      employees: MATRIX_ROLES.filter((r) => r.category === "employees").length,
      academic: MATRIX_ROLES.filter((r) => r.category === "academic").length,
      external: MATRIX_ROLES.filter((r) => r.category === "external").length,
    }),
    [],
  );

  async function togglePermission(role: string, permissionKey: string, currentEnabled: boolean) {
    setBusy(`${role}:${permissionKey}`);
    setMessage("");
    setIsError(false);
    const result = await setRolePermission(role, permissionKey, !currentEnabled);
    if (result.ok) {
      setMessage(
        `${roleLabel(role)} → ${permissionKey} ${!currentEnabled ? "enabled" : "disabled"}. The database enforces this immediately.`,
      );
      setIsError(false);
    } else {
      setMessage(result.error);
      setIsError(true);
    }
    setBusy("");
    router.refresh();
  }

  async function person(e: React.FormEvent<HTMLFormElement>, p: any) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (
      !window.confirm(
        "Apply this role/suspension change? The last active owner cannot be removed.",
      )
    ) {
      return;
    }
    setBusy(p.id);
    setMessage("");
    setIsError(false);
    const r = await setPerson(
      p.id,
      String(f.get("role")),
      f.get("suspended") === "on",
      p.workspace_revision,
    );
    if (r.ok) {
      setMessage("Account access saved and audited.");
      setIsError(false);
    } else {
      setMessage(r.error);
      setIsError(true);
    }
    setBusy("");
    router.refresh();
  }

  return (
    <>
      <h2 style={{ fontSize: 18, marginBottom: 16 }}>People and account access</h2>
      <div className="panel panel-body">
        {people.map((p) => (
          <form key={p.id} onSubmit={(e) => person(e, p)} className="management-person">
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>{p.full_name}</strong>
                {p.student_code && (
                  <span className="badge gold" style={{ fontFamily: "monospace", fontSize: 10 }}>
                    {p.student_code}
                  </span>
                )}
                <span className="badge neutral" style={{ fontSize: 10 }}>
                  {roleLabel(p.role)}
                </span>
              </div>
              <p className="quiet-note" style={{ margin: "2px 0" }}>
                {p.email}
                {p.whatsapp_number || p.phone
                  ? ` · WhatsApp: ${p.whatsapp_number || p.phone}`
                  : ""}
              </p>
              {(p.city || p.country || p.institution_name) && (
                <small className="quiet-note" style={{ display: "block" }}>
                  {[p.city, p.country].filter(Boolean).join(", ")}
                  {p.institution_name
                    ? `${p.city || p.country ? " · " : ""}${p.institution_name}`
                    : ""}
                </small>
              )}
            </div>
            <label>
              Role
              <select className="workspace-input" name="role" defaultValue={p.role}>
                {groupedSelectRoles.map((group) => (
                  <optgroup key={group.category} label={group.label}>
                    {group.items.map((r) => (
                      <option key={r.key} value={r.key}>
                        {r.label} ({r.key})
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
            <label>
              <input name="suspended" type="checkbox" defaultChecked={p.is_suspended} /> Suspended
            </label>
            <button className="exec-button primary" disabled={!!busy}>
              Save access
            </button>
          </form>
        ))}
      </div>

      <h2 style={{ fontSize: 18, margin: "28px 0 8px" }}>Role-permission matrix</h2>
      <p className="quiet-note" style={{ marginBottom: 12 }}>
        Owners retain recovery authority and cannot be locked out. Other roles receive only the
        management capabilities you enable below. Swipe horizontally on mobile to reach{" "}
        <em>operations</em>, <em>finance</em>, and <em>governance</em>. Accounting journal
        preparer/approver segregation and file RLS remain enforced by PostgreSQL.
      </p>

      <div className="role-filter-bar" role="group" aria-label="Filter roles by department">
        {(
          [
            { key: "all", label: `All (${filterCounts.all})` },
            { key: "employees", label: `Employees (${filterCounts.employees})` },
            { key: "academic", label: `Academic (${filterCounts.academic})` },
            { key: "leadership", label: `Admin (${filterCounts.leadership})` },
            { key: "external", label: `External (${filterCounts.external})` },
          ] as { key: FilterKey; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            className={`exec-button ${categoryFilter === tab.key ? "primary" : "ghost"}`}
            onClick={() => setCategoryFilter(tab.key)}
            aria-pressed={categoryFilter === tab.key}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`management-feedback${isError ? " is-error" : ""}`}
          style={{ marginTop: 0, marginBottom: 12 }}
        >
          {message}
        </p>
      )}

      <div className="panel table-overflow">
        <table className="exec-table role-matrix-table">
          <thead>
            <tr>
              <th className="role-col-sticky">ROLE ({visibleMatrixRoles.length})</th>
              {CAPABILITIES.map((c) => (
                <th key={c.key}>{c.label.toLowerCase()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleMatrixRoles.map((roleMeta) => {
              const role = roleMeta.key;
              return (
                <tr key={role}>
                  <td className="role-col-sticky">
                    <div className="role-cell-meta">
                      <strong>{roleMeta.label}</strong>
                      <span className="role-slug-row">
                        <code>{role}</code>
                        {roleMeta.isNewGrowthRole && (
                          <span className="role-cat-tag">
                            {roleMeta.category === "employees"
                              ? "Employee"
                              : roleMeta.category === "academic"
                                ? "Academic"
                                : roleMeta.category === "leadership"
                                  ? "Management"
                                  : "External"}
                          </span>
                        )}
                      </span>
                      <small>{roleMeta.summary}</small>
                    </div>
                  </td>
                  {CAPABILITIES.map((cap) => {
                    const p = permissions.find((x) => x.role === role && x.permission === cap.key);
                    const isEnabled = Boolean(p?.enabled);
                    const cellKey = `${role}:${cap.key}`;
                    return (
                      <td key={cap.key}>
                        <button
                          type="button"
                          className={`exec-button role-toggle-btn ${isEnabled ? "primary" : "ghost"}`}
                          disabled={!!busy}
                          aria-label={`${isEnabled ? "Disable" : "Enable"} ${cap.key} for ${roleMeta.label}`}
                          aria-pressed={isEnabled}
                          onClick={() => void togglePermission(role, cap.key, isEnabled)}
                        >
                          {busy === cellKey ? "Saving…" : isEnabled ? "Enabled" : "Disabled"}
                        </button>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
