"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Pencil, Eye, X, Save, Check, Copy } from "lucide-react";
import { modules, type Field } from "@/lib/management/registry";
import { saveRecord, recordApproval } from "@/lib/management/actions";
import Fields from "./Fields";

function projectFieldValues(fields: Field[], row: any): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const f of fields) {
    v[f.key] =
      row?.[f.key] ??
      (f.type === "checkbox"
        ? false
        : f.type === "select"
          ? (f.options?.[0] ?? "")
          : f.key === "required_approvals"
            ? 2
            : f.key === "version"
              ? "1.0"
              : "");
  }
  return v;
}

function formatCell(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return String(value);
}

export default function EntityManager({
  entity,
  rows,
  approvals = [],
  reviews = [],
}: {
  entity: string;
  rows: any[];
  approvals?: any[];
  reviews?: any[];
}) {
  const def = modules[entity];
  const editable = def.fields.length > 0;
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [isError, setIsError] = useState(false);
  const [reason, setReason] = useState("");
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();

  const filtered = rows.filter((r) =>
    def.columns
      .map((k) => String(r[k] ?? ""))
      .join(" ")
      .toLowerCase()
      .includes(q.toLowerCase()),
  );

  function open(row: any, copy = false) {
    const v = editable ? projectFieldValues(def.fields, row) : {};
    if (copy && def.policy && row) {
      v.version = `${String(row.version)}.1`;
      v.is_active = false;
    }
    setSelected(copy || !row ? null : row);
    setValues(v);
    setFeedback("");
    setIsError(false);
    setReason("");
    dialog.current?.showModal();
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!editable) return;
    setBusy(true);
    setFeedback("");
    setIsError(false);
    const payload = projectFieldValues(def.fields, values);
    const res = await saveRecord(entity, selected?.id || null, payload, selected?.workspace_revision || 0);
    if (res.ok) {
      setSelected(res.record);
      setValues(projectFieldValues(def.fields, res.record));
      setFeedback("Saved. Your authenticated account and the before/after revision were recorded.");
      setIsError(false);
      router.refresh();
    } else {
      setFeedback(res.error);
      setIsError(true);
    }
    setBusy(false);
  }

  async function approve(outcome: string) {
    if (!selected) return;
    setBusy(true);
    setFeedback("");
    setIsError(false);
    const r = await recordApproval(selected.id, selected.workspace_revision, outcome, reason);
    if (r.ok) {
      setReason("");
      setFeedback(
        "Your decision was recorded for this revision. A distinct owner must provide any additional required approval.",
      );
      setIsError(false);
      router.refresh();
    } else {
      setFeedback(r.error);
      setIsError(true);
    }
    setBusy(false);
  }

  function decisionStatus(row: any) {
    const r = reviews.find((x) => x.id === row.review_id);
    const prof = ["legal_review", "accountant_review"].includes(row.category);
    const a = approvals.filter(
      (x) =>
        x.decision_id === row.id &&
        x.decision_revision === row.workspace_revision &&
        (!prof || (r && r.outcome === "approved" && x.review_revision === r.workspace_revision)),
    );
    if (a.some((x) => x.outcome === "reject")) return "Changes requested";
    const n = a.filter((x) => x.outcome === "approve").length;
    return n >= row.required_approvals
      ? "Owner-approved revision"
      : `${n}/${row.required_approvals} owner approvals`;
  }

  const detailKeys = Array.from(new Set([...def.columns, ...(def.detailColumns || [])]));

  return (
    <>
      <div className="module-toolbar">
        <label className="table-search workspace-input" style={{ maxWidth: 360 }}>
          <Search size={14} />
          <input
            style={{ width: "100%" }}
            aria-label={`Search ${def.title}`}
            placeholder={`Search ${def.title.toLowerCase()}…`}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="table-count">{rows.length} records on this page</span>
        {def.create && editable && (
          <button className="exec-button primary" onClick={() => open(null)}>
            <Plus size={14} />
            Create {def.policy ? "new version" : "record"}
          </button>
        )}
      </div>
      <div className="panel table-overflow">
        <table className="exec-table">
          <thead>
            <tr>
              {def.columns.map((k) => (
                <th key={k}>{k.replace(/_placeholder/g, "").replace(/_/g, " ").toUpperCase()}</th>
              ))}
              {entity === "decisions" && <th>RECORDED APPROVALS</th>}
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                {def.columns.map((k, i) => (
                  <td key={k}>
                    {i === 0 ? <strong>{formatCell(r[k])}</strong> : formatCell(r[k])}
                  </td>
                ))}
                {entity === "decisions" && <td>{decisionStatus(r)}</td>}
                <td>
                  <button
                    className="exec-button ghost"
                    onClick={() => open(r)}
                    aria-label={`${editable ? "Edit" : "View"} ${r[def.columns[0]] ?? r.id}`}
                  >
                    {editable ? <Pencil size={12} /> : <Eye size={12} />}{" "}
                    {editable ? "Edit" : "View"}
                  </button>
                  {def.policy && editable && (
                    <button
                      className="exec-button ghost"
                      style={{ marginLeft: 7 }}
                      onClick={() => open(r, true)}
                    >
                      <Copy size={12} />
                      New version
                    </button>
                  )}
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={def.columns.length + (entity === "decisions" ? 2 : 1)}>
                  <div className="empty-state">
                    <h3>No matching records</h3>
                    <p>
                      {def.create && editable
                        ? "Create your first record using the button above."
                        : "Records appear here after intake. Use search to find an existing entry."}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <p className="quiet-note" style={{ marginTop: 12 }}>
        {editable
          ? "No destructive delete is exposed. Use archive/cancel/inactive states so history remains available."
          : "This register is read-only through the database management policy. Records remain visible for review and audit."}
      </p>
      <dialog
        ref={dialog}
        className="detail-dialog management-dialog"
        aria-label={`${!editable ? "View" : selected ? "Edit" : "Create"} ${def.title}`}
      >
        <div className="detail-header">
          <div>
            <p className="eyebrow">{editable ? "SAVED DATABASE EDITOR" : "READ-ONLY RECORD"}</p>
            <h2>{!editable ? "Record details" : selected ? "Edit record" : "Create record"}</h2>
            <p className="quiet-note">{def.description}</p>
            {selected && <span className="badge blue">Revision {selected.workspace_revision}</span>}
          </div>
          <button
            className="icon-button"
            type="button"
            disabled={busy}
            aria-label="Close editor"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {editable ? (
          <form onSubmit={submit}>
            <Fields
              fields={def.fields}
              values={values}
              disabled={busy}
              onChange={(k, v) => setValues((x) => ({ ...x, [k]: v }))}
            />
            <div className="management-actions">
              <button className="exec-button primary" disabled={busy}>
                <Save size={14} />
                {busy ? "Saving…" : "Save record"}
              </button>
            </div>
          </form>
        ) : (
          selected && (
            <dl className="management-readonly-grid">
              {detailKeys.map((k) => (
                <div key={k}>
                  <dt>{k.replace(/_/g, " ")}</dt>
                  <dd>{formatCell(selected[k])}</dd>
                </div>
              ))}
            </dl>
          )
        )}
        {entity === "decisions" && selected && (
          <section className="management-approval">
            <h3>Your approval for revision {selected.workspace_revision}</h3>
            <p className="quiet-note">
              You can record only your own decision. Editing the proposal starts a new approval
              revision. External-review categories also require linked, recorded evidence.
            </p>
            <label>
              Reason
              <textarea
                className="workspace-input"
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className="management-actions">
              <button
                type="button"
                className="exec-button primary"
                disabled={busy || reason.trim().length < 3}
                onClick={() => approve("approve")}
              >
                <Check size={14} />
                Approve this revision
              </button>
              <button
                type="button"
                className="exec-button ghost"
                disabled={busy || reason.trim().length < 3}
                onClick={() => approve("reject")}
              >
                Request changes
              </button>
            </div>
          </section>
        )}
        {feedback && (
          <p
            className={`management-feedback${isError ? " is-error" : ""}`}
            role={isError ? "alert" : "status"}
          >
            {feedback}
          </p>
        )}
      </dialog>
    </>
  );
}
