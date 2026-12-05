"use client";
import { useRef, useState } from "react";
import {
  Search,
  ArrowUpRight,
  X,
  FolderOpen,
  LockKeyhole,
  Printer,
  Download,
  FileSpreadsheet,
  Mail,
  MessageCircle,
} from "lucide-react";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  buildShareText,
  downloadCsv,
  downloadExcel,
  openPrintableDocument,
  shareViaEmail,
  shareViaWhatsApp,
} from "@/lib/documents/export";

export type RegisterRow = {
  id: string;
  cells: string[];
  details: Record<string, string | null>;
};

export default function DataRegister({
  columns,
  rows,
  label,
  error,
  brand,
  docBadge,
  includePaymentMethods = false,
}: {
  columns: string[];
  rows: RegisterRow[];
  label: string;
  error?: string;
  brand?: DocumentBrand;
  docBadge?: string;
  includePaymentMethods?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<RegisterRow | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const filtered = rows.filter((r) =>
    r.cells.join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  const safeSlug = label.toLowerCase().replace(/[^a-z0-9]+/g, "-");

  function printRow(r: RegisterRow) {
    const docNo = r.cells[0] || r.id.slice(0, 8);
    const amountCell = r.cells[1];
    const statusVal = r.details.Status || r.cells[2] || undefined;
    openPrintableDocument({
      filename: `asp-${safeSlug}-${docNo}`,
      badge: docBadge || label.toUpperCase(),
      title: `${docBadge ? docBadge.replace(/\b\w/g, (c) => c.toUpperCase()).toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : label} — ${docNo}`,
      documentNo: docNo,
      status: statusVal || undefined,
      isDraft: String(statusVal || "").toLowerCase() === "draft",
      brand,
      highlightAmount: includePaymentMethods
        ? { label: "Document Amount", value: amountCell || "Not supplied" }
        : undefined,
      meta: Object.entries(r.details).map(([k, v]) => ({
        label: k,
        value: v || "Not provided",
      })),
      tables: [
        {
          caption: "Summary",
          headers: columns,
          rows: [r.cells],
        },
      ],
      includePaymentMethods,
    });
  }

  function shareRowText(r: RegisterRow): string {
    const docNo = r.cells[0] || r.id.slice(0, 8);
    return buildShareText({
      brand,
      docLabel: docBadge || label,
      documentNo: docNo,
      lines: Object.entries(r.details).map(([k, v]) => [k, v || "Not provided"]),
    });
  }

  function exportAll(kind: "csv" | "excel" | "pdf") {
    const fileBase = `asp-${safeSlug}-${stamp}`;
    const matrix = filtered.map((r) => r.cells);
    if (kind === "csv") {
      downloadCsv(fileBase, columns, matrix);
    } else if (kind === "excel") {
      downloadExcel(fileBase, label, columns, matrix, brand, `${filtered.length} records`);
    } else {
      openPrintableDocument({
        filename: fileBase,
        badge: `${label.toUpperCase()} REPORT`,
        title: `${label.charAt(0).toUpperCase()}${label.slice(1)}`,
        documentNo: `RPT-${safeSlug.toUpperCase()}-${stamp}`,
        brand,
        tables: [{ caption: `${label} (${filtered.length})`, headers: columns, rows: matrix }],
        includePaymentMethods,
      });
    }
  }

  return (
    <>
      <div className="module-toolbar" style={{ flexWrap: "wrap", gap: 8 }}>
        <label className="table-search workspace-input" style={{ maxWidth: 320 }}>
          <Search size={15} />
          <input
            style={{ width: "100%" }}
            aria-label={`Search ${label}`}
            placeholder={`Search ${label}…`}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <span className="table-count">
          {filtered.length} of {rows.length} loaded records
        </span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginLeft: "auto" }}>
          <button type="button" className="exec-button ghost" onClick={() => exportAll("pdf")}>
            <Printer size={13} /> Print / PDF
          </button>
          <button type="button" className="exec-button ghost" onClick={() => exportAll("csv")}>
            <Download size={13} /> CSV
          </button>
          <button type="button" className="exec-button ghost" onClick={() => exportAll("excel")}>
            <FileSpreadsheet size={13} /> Excel
          </button>
          <span className="read-only-label">
            <LockKeyhole size={11} /> READ-ONLY REGISTER
          </span>
        </div>
      </div>
      {error && (
        <div role="alert" className="error-note">
          {error}
        </div>
      )}
      <div className="panel table-overflow">
        <table className="exec-table">
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c}>{c.toUpperCase()}</th>
              ))}
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((r) => (
              <tr key={r.id}>
                {r.cells.map((c, i) => (
                  <td key={i}>{i === 0 ? <strong>{c}</strong> : c}</td>
                ))}
                <td>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => printRow(r)}
                      aria-label={`Print PDF for ${r.cells[0]}`}
                    >
                      <Printer size={12} /> PDF
                    </button>
                    <button
                      type="button"
                      className="table-open"
                      aria-label={`Open details for ${r.cells[0]}`}
                      onClick={() => {
                        setSelected(r);
                        dialog.current?.showModal();
                      }}
                    >
                      <ArrowUpRight size={12} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {!filtered.length && (
              <tr>
                <td colSpan={columns.length + 1}>
                  <div className="empty-state">
                    <FolderOpen size={27} />
                    <h3>
                      {error
                        ? "Register unavailable"
                        : query
                          ? "No matching records"
                          : `No ${label} returned yet`}
                    </h3>
                    <p>
                      {error
                        ? "The query failed. No values have been substituted."
                        : query
                          ? "Try a different search."
                          : "New records will appear here when they exist and your account has permission to view them."}
                    </p>
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <dialog
        ref={dialog}
        aria-label="Record details"
        className="detail-dialog"
        onClick={(e) => {
          if (e.target === dialog.current) dialog.current?.close();
        }}
      >
        <div className="detail-header">
          <div>
            <p className="eyebrow">RECORD DETAILS</p>
            <h2>{selected?.cells[0]}</h2>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label="Close record details"
            onClick={() => dialog.current?.close()}
          >
            <X size={19} />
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
            <button type="button" className="exec-button ghost" onClick={() => printRow(selected)}>
              <Printer size={13} /> Print / PDF
            </button>
            <button
              type="button"
              className="exec-button ghost"
              onClick={() =>
                downloadCsv(
                  `asp-${safeSlug}-${selected.cells[0]}`,
                  ["Field", "Value"],
                  Object.entries(selected.details).map(([k, v]) => [k, v || ""]),
                )
              }
            >
              <Download size={13} /> CSV
            </button>
            <button
              type="button"
              className="exec-button ghost"
              onClick={() =>
                shareViaEmail(
                  `${brand?.name || "ACADEMIC SUPPORT PLATFORM"} — ${selected.cells[0]}`,
                  shareRowText(selected),
                )
              }
            >
              <Mail size={13} /> Email
            </button>
            <button
              type="button"
              className="exec-button ghost"
              onClick={() => shareViaWhatsApp(shareRowText(selected))}
            >
              <MessageCircle size={13} /> WhatsApp
            </button>
          </div>
        )}
        <dl>
          {Object.entries(selected?.details || {}).map(([k, v]) => (
            <div key={k} className="detail-field">
              <dt>{k}</dt>
              <dd>{v || "Not provided"}</dd>
            </div>
          ))}
        </dl>
        <p className="quiet-note" style={{ marginTop: 18 }}>
          Printable PDF documents carry the official platform logo. Never share PINs, OTPs,
          passwords, or full card numbers.
        </p>
      </dialog>
    </>
  );
}
