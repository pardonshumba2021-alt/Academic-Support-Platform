"use client";
import { useRef, useState } from "react";
import {
  Search,
  ArrowUpRight,
  ClipboardList,
  X,
  ShieldCheck,
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
} from "lucide-react";
import { type WorkRecord, statusLabel, dateLabel } from "@/lib/workspace/model";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadExcel,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
} from "@/lib/documents/export";

export default function RecordTable({
  records,
  compact = false,
  label = "orders",
  error,
  preview = false,
  brand,
}: {
  records: WorkRecord[];
  compact?: boolean;
  label?: string;
  error?: string;
  preview?: boolean;
  brand?: DocumentBrand;
}) {
  const [tab, setTab] = useState("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<WorkRecord | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const active = (r: WorkRecord) =>
    !["completed", "cancelled", "closed", "resolved"].includes(r.status);
  const rows = records.filter(
    (r) =>
      (tab === "all" ||
        (tab === "active" && active(r)) ||
        (tab === "review" &&
          (r.flagged || ["under_review", "awaiting_review", "submitted"].includes(r.status)))) &&
      `${r.id} ${r.title} ${r.subtitle}`.toLowerCase().includes(query.toLowerCase()),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  const safeSlug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  function open(r: WorkRecord) {
    setSelected(r);
    dialog.current?.showModal();
  }

  function exportList(kind: "pdf" | "csv" | "excel") {
    const headers = [
      "Reference",
      "Title",
      "Details",
      "Status",
      label === "enquiries" ? "Received" : "Deadline",
    ];
    const matrix = rows.map((r) => [
      r.id.startsWith("ASP-") ? r.id : r.id.slice(0, 8).toUpperCase(),
      r.title,
      r.subtitle,
      r.flagged ? "Integrity review" : statusLabel(r.status),
      dateLabel(label === "enquiries" ? r.created_at : r.deadline),
    ]);
    const fileBase = `asp-${safeSlug}-${stamp}`;
    if (kind === "csv") downloadCsv(fileBase, headers, matrix);
    else if (kind === "excel")
      downloadExcel(fileBase, label, headers, matrix, brand, `${rows.length} records`);
    else
      openPrintableDocument({
        filename: fileBase,
        badge: `${label.toUpperCase()} REPORT`,
        title: `${label.charAt(0).toUpperCase()}${label.slice(1)} Register`,
        documentNo: `RPT-${safeSlug.toUpperCase()}-${stamp}`,
        isDraft: preview,
        brand,
        tables: [{ caption: `${label} (${rows.length})`, headers, rows: matrix }],
      });
  }

  function printSingle(r: WorkRecord) {
    const ref = r.id.startsWith("ASP-") ? r.id : r.id.slice(0, 8).toUpperCase();
    const pairs = Object.entries({
      Reference: r.id,
      Title: r.title,
      Description: r.subtitle,
      Status: r.flagged ? "Integrity review" : statusLabel(r.status),
      Deadline: dateLabel(r.deadline),
      Created: dateLabel(r.created_at),
      ...r.details,
    });
    openPrintableDocument({
      filename: `asp-${safeSlug}-${ref}`,
      badge: `${label.toUpperCase()} SUMMARY`,
      title: r.title,
      documentNo: ref,
      status: statusLabel(r.status),
      isDraft: preview,
      brand,
      tables: [
        {
          caption: "Record Details",
          headers: ["Field", "Value"],
          rows: pairs.map(([k, v]) => [k, String(v || "Not supplied")]),
        },
      ],
    });
  }

  function shareSingle(r: WorkRecord, ch: "email" | "whatsapp") {
    const ref = r.id.startsWith("ASP-") ? r.id : r.id.slice(0, 8).toUpperCase();
    const body = buildShareText({
      brand,
      docLabel: `${label} Summary`,
      documentNo: ref,
      lines: [
        ["Title", r.title],
        ["Details", r.subtitle],
        ["Status", statusLabel(r.status)],
        ["Deadline", dateLabel(r.deadline)],
      ],
    });
    if (ch === "email")
      shareViaEmail(`${brand?.name || "ACADEMIC SUPPORT PLATFORM"} — ${r.title} (${ref})`, body);
    else shareViaWhatsApp(body);
  }

  return (
    <>
      <div className="panel">
        <div className="table-tools" style={{ flexWrap: "wrap", gap: 8 }}>
          <div className="table-tabs">
            {[
              { id: "all", name: `All ${label}`, count: records.length },
              { id: "active", name: "Active", count: records.filter(active).length },
              {
                id: "review",
                name: "Needs review",
                count: records.filter(
                  (r) =>
                    r.flagged || ["under_review", "awaiting_review", "submitted"].includes(r.status),
                ).length,
              },
            ].map((t) => (
              <button
                key={t.id}
                className={`table-tab ${tab === t.id ? "selected" : ""}`}
                onClick={() => setTab(t.id)}
              >
                {t.name}
                <span>{t.count}</span>
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <label className="table-search">
              <Search size={13} />
              <input
                aria-label={`Search ${label}`}
                placeholder="Search…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {!compact && (
              <>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportList("pdf")}
                  title="Print / Save as PDF"
                >
                  <Printer size={12} /> PDF
                </button>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportList("csv")}
                  title="Download CSV"
                >
                  <Download size={12} /> CSV
                </button>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => exportList("excel")}
                  title="Download Excel"
                >
                  <FileSpreadsheet size={12} /> Excel
                </button>
              </>
            )}
          </div>
        </div>
        <div className="table-overflow">
          <table className="exec-table">
            <thead>
              <tr>
                <th>REFERENCE</th>
                <th>{label === "enquiries" ? "ENQUIRY" : "LEARNING REQUEST"}</th>
                <th>STATUS</th>
                <th>{label === "enquiries" ? "RECEIVED" : "DEADLINE"}</th>
                <th>
                  <span className="sr-only">Open details</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(compact ? rows.slice(0, 4) : rows).map((r) => (
                <tr key={r.id}>
                  <td>
                    <span className="table-id">
                      {r.id.startsWith("ASP-") ? r.id : r.id.slice(0, 8).toUpperCase()}
                    </span>
                  </td>
                  <td>
                    <strong>{r.title}</strong>
                    <small>{r.subtitle}</small>
                  </td>
                  <td>
                    <span
                      className={`badge ${r.flagged ? "red" : ["submitted", "under_review", "awaiting_review", "new"].includes(r.status) ? "amber" : ["completed", "resolved"].includes(r.status) ? "" : "blue"}`}
                    >
                      {r.flagged ? "Integrity review" : statusLabel(r.status)}
                    </span>
                  </td>
                  <td>{dateLabel(label === "enquiries" ? r.created_at : r.deadline)}</td>
                  <td>
                    <button
                      className="table-open"
                      onClick={() => open(r)}
                      aria-label={`Open ${r.title}`}
                    >
                      <ArrowUpRight size={12} />
                    </button>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <ClipboardList size={28} />
                      <h3>
                        {error
                          ? "Records unavailable"
                          : query || tab !== "all"
                            ? "No matching records"
                            : `Your ${label} will appear here`}
                      </h3>
                      <p>
                        {error
                          ? error
                          : query || tab !== "all"
                            ? "Try another search or switch to All."
                            : "A clear view of each request, its progress, and what needs your attention. No records have been returned yet."}
                      </p>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="panel-footer">
          <span>
            {error
              ? "Data not loaded"
              : `${Math.min(rows.length, compact ? 4 : rows.length)} of ${records.length} loaded records`}
          </span>
          <span>
            {preview ? "Illustrative sample data" : "Read-only register · latest records"}
          </span>
        </div>
      </div>
      <dialog
        ref={dialog}
        aria-label="Learning request details"
        className="detail-dialog"
        onClick={(e) => {
          if (e.target === e.currentTarget) dialog.current?.close();
        }}
      >
        <div className="detail-header">
          <div>
            <p className="eyebrow">{preview ? "DESIGN PREVIEW" : "RECORD DETAILS"}</p>
            <h2>{selected?.title}</h2>
            <span className="badge blue">{selected && statusLabel(selected.status)}</span>
          </div>
          <button
            className="icon-button"
            aria-label="Close record details"
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {selected && (
          <div
            style={{
              display: "flex",
              gap: 7,
              flexWrap: "wrap",
              padding: "8px 0 14px",
              marginBottom: 12,
              borderBottom: "1px solid var(--stroke)",
            }}
          >
            <button
              type="button"
              className="exec-button ghost"
              onClick={() => printSingle(selected)}
            >
              <Printer size={13} /> Print / PDF
            </button>
            <button
              type="button"
              className="exec-button ghost"
              onClick={() => shareSingle(selected, "email")}
            >
              <Mail size={13} /> Email
            </button>
            <button
              type="button"
              className="exec-button ghost"
              onClick={() => shareSingle(selected, "whatsapp")}
            >
              <MessageCircle size={13} /> WhatsApp
            </button>
          </div>
        )}
        {selected && (
          <dl>
            {Object.entries({
              Reference: selected.id,
              Description: selected.subtitle,
              Deadline: dateLabel(selected.deadline),
              Created: dateLabel(selected.created_at),
              ...selected.details,
            }).map(([k, v]) => (
              <div key={k} className="detail-field">
                <dt>{k}</dt>
                <dd>{v || "Not supplied"}</dd>
              </div>
            ))}
          </dl>
        )}
        <div className="info-note">
          <ShieldCheck size={17} />
          <span>
            Printable summaries carry the official platform logo. Assignment, messaging, and
            status-change workflows require authorized, audited actions.
          </span>
        </div>
      </dialog>
    </>
  );
}
