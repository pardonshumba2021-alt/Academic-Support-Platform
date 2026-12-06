"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setPerson, setRolePermission } from "@/lib/management/actions";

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
  const router = useRouter();

  async function permission(r: any) {
    setBusy(r.role + r.permission);
    setMessage("");
    setIsError(false);
    const result = await setRolePermission(r.role, r.permission, !r.enabled);
    if (result.ok) {
      setMessage(
        "Permission saved. The database checks the new permission on subsequent operations.",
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

  const roles = ["student", "tutor", "reviewer", "admin", "finance", "owner"];
  const capabilities = [
    "configuration",
    "services",
    "content",
    "operations",
    "finance",
    "governance",
  ];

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
              </div>
              <p className="quiet-note" style={{ margin: "2px 0" }}>
                {p.email}
                {(p.whatsapp_number || p.phone) ? ` · WhatsApp: ${p.whatsapp_number || p.phone}` : ""}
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
                {roles.map((r) => (
                  <option key={r}>{r}</option>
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
      <h2 style={{ fontSize: 18, margin: "28px 0 16px" }}>Role-permission matrix</h2>
      <p className="quiet-note" style={{ marginBottom: 12 }}>
        Owners retain recovery authority. Other roles receive only the permissions you enable. This
        matrix controls the management actions; legacy table/storage permissions remain governed by
        database RLS policies.
      </p>
      <div className="panel table-overflow">
        <table className="exec-table">
          <thead>
            <tr>
              <th>ROLE</th>
              {capabilities.map((c) => (
                <th key={c}>{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {roles
              .filter((r) => r !== "owner")
              .map((role) => (
                <tr key={role}>
                  <td>{role}</td>
                  {capabilities.map((cap) => {
                    const p = permissions.find((x) => x.role === role && x.permission === cap);
                    return (
                      <td key={cap}>
                        {p ? (
                          <button
                            className={`exec-button ${p.enabled ? "primary" : "ghost"}`}
                            disabled={!!busy}
                            aria-label={`${p.enabled ? "Disable" : "Enable"} ${cap} for ${role}`}
                            onClick={() => permission(p)}
                          >
                            {p.enabled ? "Enabled" : "Disabled"}
                          </button>
                        ) : (
                          "Not configured"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {message && (
        <p
          role={isError ? "alert" : "status"}
          className={`management-feedback${isError ? " is-error" : ""}`}
        >
          {message}
        </p>
      )}
    </>
  );
}
