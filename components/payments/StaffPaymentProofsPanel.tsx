"use client";
import { useState } from "react";
import {
  CheckCircle2,
  XCircle,
  Clock,
  Download,
  Loader2,
  MessageCircle,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatReadableDateTime } from "@/lib/constants/countries";
import type { PaymentSubmissionRow } from "./StudentPaymentProofPanel";

type ManualLink = { label: string; target: string; status: string; url: string };

export default function StaffPaymentProofsPanel({
  initialRows,
}: {
  initialRows: PaymentSubmissionRow[];
}) {
  const [rows, setRows] = useState<PaymentSubmissionRow[]>(initialRows);
  const [filter, setFilter] = useState<"all" | "pending" | "verified" | "rejected">("all");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    isError?: boolean;
    waLinks?: ManualLink[];
    emLinks?: ManualLink[];
  } | null>(null);

  const filtered = rows.filter((r) => {
    if (filter === "pending") return r.status === "submitted" || r.status === "under_review";
    if (filter === "verified") return r.status === "verified";
    if (filter === "rejected") return r.status === "rejected";
    return true;
  });

  async function downloadProof(r: PaymentSubmissionRow) {
    if (!r.proof_file_path) return;
    setDownloadingId(r.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from("private-files")
        .createSignedUrl(r.proof_file_path, 300, {
          download: r.proof_file_name || `${r.submission_code}-proof`,
        });
      if (error || !data?.signedUrl) {
        setFeedback({
          text: `Could not generate download link: ${error?.message || "unavailable"}`,
          isError: true,
        });
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingId(null);
    }
  }

  async function updateStatus(
    row: PaymentSubmissionRow,
    nextStatus: "under_review" | "verified" | "rejected",
  ) {
    setBusyId(row.id);
    setFeedback(null);
    try {
      const supabase = createClient();
      const note = (notes[row.id] ?? row.review_note ?? "").trim();
      const { data, error } = await supabase.rpc("workspace_review_payment_submission", {
        p_submission_id: row.id,
        p_status: nextStatus,
        p_review_note: note || null,
      });
      if (error) {
        setFeedback({ text: `Update failed: ${error.message}`, isError: true });
        return;
      }
      const updated = (data || { ...row, status: nextStatus, review_note: note }) as PaymentSubmissionRow;
      setRows((prev) => prev.map((x) => (x.id === row.id ? updated : x)));

      // Notify student across In-App, Web Push, WhatsApp & Email
      let waLinks: ManualLink[] = [];
      let emLinks: ManualLink[] = [];
      try {
        const res = await fetch("/api/notifications/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType: "payment_verified",
            paymentSubmissionId: row.id,
            note,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok && d.ok) {
          waLinks = (d.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent");
          emLinks = (d.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent");
        }
      } catch {
        // non-fatal
      }

      setFeedback({
        text: `Payment ${row.submission_code} marked as ${nextStatus.replace(/_/g, " ")}. Student notified in-app${waLinks.length || emLinks.length ? " — use buttons below to send WhatsApp/email if API key is not configured yet" : ""}.`,
        waLinks,
        emLinks,
      });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        {(["all", "pending", "verified", "rejected"] as const).map((k) => (
          <button
            key={k}
            type="button"
            className={`exec-button ${filter === k ? "primary" : "ghost"}`}
            style={{ fontSize: 12, padding: "6px 12px" }}
            onClick={() => setFilter(k)}
          >
            {k === "all"
              ? `All (${rows.length})`
              : k === "pending"
                ? `Pending (${rows.filter((r) => r.status === "submitted" || r.status === "under_review").length})`
                : k === "verified"
                  ? `Verified (${rows.filter((r) => r.status === "verified").length})`
                  : `Rejected (${rows.filter((r) => r.status === "rejected").length})`}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.isError ? "alert" : "status"}
          className={`management-feedback${feedback.isError ? " is-error" : ""}`}
          style={{ display: "grid", gap: 8 }}
        >
          <span>{feedback.text}</span>
          {((feedback.waLinks && feedback.waLinks.length > 0) ||
            (feedback.emLinks && feedback.emLinks.length > 0)) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {feedback.waLinks?.map((l) => (
                <a
                  key={l.target}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 5,
                    background: "#25D366",
                    color: "#062111",
                    fontWeight: 700,
                    fontSize: 11,
                    padding: "6px 11px",
                    borderRadius: 999,
                  }}
                >
                  <MessageCircle size={12} /> WhatsApp {l.label}
                </a>
              ))}
              {feedback.emLinks?.map((l) => (
                <a
                  key={l.target}
                  href={l.url}
                  className="exec-button ghost"
                  style={{ fontSize: 11, padding: "5px 10px" }}
                >
                  <Mail size={12} /> Email {l.label}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="panel panel-body">
          <p className="quiet-note" style={{ margin: 0 }}>
            No student payment proof submissions match this filter yet. Students can submit proofs
            on their <strong>Invoices &amp; Payments</strong> page (<code>/dashboard/invoices</code>).
          </p>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {filtered.map((r) => {
            const busy = busyId === r.id;
            const tone =
              r.status === "verified"
                ? "green"
                : r.status === "rejected"
                  ? "red"
                  : r.status === "under_review"
                    ? "gold"
                    : "neutral";
            return (
              <article key={r.id} className="panel panel-body" style={{ display: "grid", gap: 10 }}>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 10,
                  }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontFamily: "monospace", fontSize: 14 }}>
                        {r.submission_code}
                      </strong>
                      <span className={`badge ${tone}`}>{r.status.replace(/_/g, " ")}</span>
                      <span className="badge gold">
                        {r.currency} {Number(r.amount).toFixed(2)} · {r.method}
                      </span>
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: 13 }}>
                      <strong>{r.student_full_name || "Student"}</strong>{" "}
                      {r.student_code && (
                        <span className="quiet-note" style={{ fontFamily: "monospace" }}>
                          ({r.student_code})
                        </span>
                      )}
                      {r.student_whatsapp ? ` · ${r.student_whatsapp}` : ""}
                      {r.student_email ? ` · ${r.student_email}` : ""}
                    </p>
                    <p className="quiet-note" style={{ margin: "3px 0 0", fontSize: 12 }}>
                      Ref: <strong style={{ color: "#e6edf3", fontFamily: "monospace" }}>{r.transaction_reference}</strong>
                      {" · "}Paid: {r.payment_date}
                      {r.order_code ? ` · Order: ${r.order_code}` : ""}
                      {r.invoice_no ? ` · Invoice: ${r.invoice_no}` : ""}
                      {" · "}Submitted: {formatReadableDateTime(r.created_at)}
                    </p>
                    {r.notes && (
                      <p style={{ margin: "5px 0 0", fontSize: 12, color: "#cbd5e1" }}>
                        Student note: {r.notes}
                      </p>
                    )}
                  </div>
                  {r.proof_file_path && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      disabled={downloadingId === r.id}
                      onClick={() => downloadProof(r)}
                    >
                      {downloadingId === r.id ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : (
                        <Download size={13} />
                      )}{" "}
                      Download proof
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 8,
                    alignItems: "center",
                    paddingTop: 8,
                    borderTop: "1px solid var(--stroke)",
                  }}
                >
                  <input
                    className="workspace-input"
                    style={{ flex: "1 1 220px", fontSize: 12 }}
                    placeholder="Verification note / receipt number to send to student…"
                    value={notes[r.id] ?? r.review_note ?? ""}
                    disabled={busy}
                    onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="exec-button ghost"
                    disabled={busy}
                    onClick={() => updateStatus(r, "under_review")}
                  >
                    <Clock size={13} /> Under review
                  </button>
                  <button
                    type="button"
                    className="exec-button primary"
                    disabled={busy}
                    onClick={() => updateStatus(r, "verified")}
                  >
                    <CheckCircle2 size={13} /> Verify &amp; notify
                  </button>
                  <button
                    type="button"
                    className="exec-button ghost"
                    style={{ color: "#f87171", borderColor: "rgba(248,113,113,0.35)" }}
                    disabled={busy}
                    onClick={() => updateStatus(r, "rejected")}
                  >
                    <XCircle size={13} /> Reject
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
