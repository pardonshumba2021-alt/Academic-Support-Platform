"use client";
import { useState, useRef } from "react";
import {
  Upload,
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  Mail,
  Receipt,
  Paperclip,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ACCEPTED_ORDER_FILE_ATTR,
  BLOCKED_FILE_EXT_RE,
  MAX_ORDER_FILE_BYTES,
  formatFileSize,
  formatReadableDateTime,
  sanitizeFileName,
} from "@/lib/constants/countries";

export type PaymentSubmissionRow = {
  id: string;
  submission_code: string;
  student_id: string;
  student_code?: string | null;
  student_full_name?: string | null;
  student_email?: string | null;
  student_whatsapp?: string | null;
  order_id?: string | null;
  order_code?: string | null;
  invoice_id?: string | null;
  invoice_no?: string | null;
  amount: number;
  currency: string;
  method: string;
  transaction_reference: string;
  payment_date: string;
  proof_file_name?: string | null;
  proof_file_path?: string | null;
  proof_file_size?: number | null;
  notes?: string | null;
  status: "submitted" | "under_review" | "verified" | "rejected";
  review_note?: string | null;
  reviewed_at?: string | null;
  created_at: string;
};

type OrderOption = { id: string; order_code: string; subject: string };
type InvoiceOption = { id: string; invoice_no: string; amount: number | null; currency: string | null };
type ManualLink = { label: string; target: string; status: string; url: string };

const PAYMENT_METHODS = [
  "EcoCash",
  "OneMoney",
  "InnBucks",
  "POSB USD Account",
  "POSB ZWG Account",
  "Bank Transfer",
  "PayPal",
  "Card Payment",
  "Cash",
  "Other",
];

const CURRENCIES = ["USD", "ZWG", "ZAR", "GBP", "EUR", "BWP", "AUD", "CAD"];

function statusTone(s: string) {
  if (s === "verified") return "green";
  if (s === "rejected") return "red";
  if (s === "under_review") return "gold";
  return "neutral";
}

export default function StudentPaymentProofPanel({
  userId,
  orders,
  invoices,
  initialSubmissions,
}: {
  userId: string;
  orders: OrderOption[];
  invoices: InvoiceOption[];
  initialSubmissions: PaymentSubmissionRow[];
}) {
  const [rows, setRows] = useState<PaymentSubmissionRow[]>(initialSubmissions);
  const [orderId, setOrderId] = useState(orders[0]?.id || "");
  const [invoiceId, setInvoiceId] = useState(invoices[0]?.id || "");
  const [amount, setAmount] = useState(
    invoices[0]?.amount ? String(invoices[0].amount) : "",
  );
  const [currency, setCurrency] = useState(invoices[0]?.currency || "USD");
  const [method, setMethod] = useState("EcoCash");
  const [txRef, setTxRef] = useState("");
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    text: string;
    isError?: boolean;
    waLinks?: ManualLink[];
    emLinks?: ManualLink[];
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickFile(list: FileList | null) {
    const f = list?.[0];
    if (!f) return;
    if (BLOCKED_FILE_EXT_RE.test(f.name)) {
      setFeedback({ text: `Blocked file type: ${f.name}`, isError: true });
      return;
    }
    if (f.size > MAX_ORDER_FILE_BYTES) {
      setFeedback({ text: `File too large (max 50 MB): ${f.name}`, isError: true });
      return;
    }
    setFeedback(null);
    setProofFile(f);
  }

  function handleInvoiceChange(nextId: string) {
    setInvoiceId(nextId);
    const inv = invoices.find((i) => i.id === nextId);
    if (inv) {
      if (inv.amount && !amount) setAmount(String(inv.amount));
      if (inv.currency && CURRENCIES.includes(inv.currency)) setCurrency(inv.currency);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFeedback({ text: "Enter a valid payment amount greater than zero.", isError: true });
      return;
    }
    if (txRef.trim().length < 2) {
      setFeedback({ text: "Enter the transaction reference / confirmation code.", isError: true });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const supabase = createClient();
      let proofPath: string | null = null;
      let proofName: string | null = null;
      let proofSize: number | null = null;
      let proofMime: string | null = null;

      if (proofFile) {
        const safe = sanitizeFileName(proofFile.name);
        const path = `payments/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
        const { error: upErr } = await supabase.storage
          .from("private-files")
          .upload(path, proofFile, {
            cacheControl: "3600",
            upsert: false,
            contentType: proofFile.type || "application/octet-stream",
          });
        if (upErr) {
          setFeedback({ text: `Receipt upload failed: ${upErr.message}`, isError: true });
          return;
        }
        proofPath = path;
        proofName = proofFile.name;
        proofSize = proofFile.size;
        proofMime = proofFile.type || "application/octet-stream";
      }

      const { data: inserted, error: insErr } = await supabase
        .from("payment_submissions")
        .insert({
          student_id: userId,
          order_id: orderId || null,
          invoice_id: invoiceId || null,
          amount: numericAmount,
          currency,
          method,
          transaction_reference: txRef.trim(),
          payment_date: payDate,
          proof_file_name: proofName,
          proof_file_path: proofPath,
          proof_file_size: proofSize,
          proof_mime_type: proofMime,
          notes: notes.trim() || null,
        })
        .select("*")
        .single();

      if (insErr || !inserted) {
        if (proofPath) {
          await supabase.storage.from("private-files").remove([proofPath]).catch(() => {});
        }
        setFeedback({
          text: insErr?.message || "Could not record payment submission.",
          isError: true,
        });
        return;
      }

      setRows((prev) => [inserted as PaymentSubmissionRow, ...prev]);

      // Notify ALL team WhatsApp numbers, emails, in-app inboxes, and registered devices!
      let waLinks: ManualLink[] = [];
      let emLinks: ManualLink[] = [];
      let alertNote = "";
      try {
        const res = await fetch("/api/notifications/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType: "payment_submitted",
            paymentSubmissionId: inserted.id,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok && d.ok) {
          const s = d.summary;
          const pushSent = s?.webPush?.sent || 0;
          if (s?.whatsapp?.sent || s?.email?.sent || pushSent) {
            alertNote = ` Alerts sent: ${s?.inAppCount || 0} in-app${pushSent ? `, ${pushSent} device push` : ""}${s?.whatsapp?.sent ? `, ${s.whatsapp.sent} WhatsApp` : ""}${s?.email?.sent ? `, ${s.email.sent} email` : ""}.`;
          } else {
            alertNote = " Our founders & finance team have been notified in-app. You can also send an instant WhatsApp or email ping below.";
          }
          waLinks = (d.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent");
          emLinks = (d.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent");
        }
      } catch {
        alertNote = " Saved! You can also share your reference directly with our team on WhatsApp.";
      }

      setTxRef("");
      setNotes("");
      setProofFile(null);
      if (fileRef.current) fileRef.current.value = "";
      setFeedback({
        text: `Payment proof ${inserted.submission_code} submitted for verification!${alertNote}`,
        waLinks,
        emLinks,
      });
    } finally {
      setBusy(false);
    }
  }

  async function downloadProof(row: PaymentSubmissionRow) {
    if (!row.proof_file_path) return;
    setDownloadingId(row.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from("private-files")
        .createSignedUrl(row.proof_file_path, 300, {
          download: row.proof_file_name || "payment-proof",
        });
      if (error || !data?.signedUrl) {
        setFeedback({ text: `Could not open receipt file: ${error?.message || "unavailable"}`, isError: true });
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div style={{ display: "grid", gap: 20, marginTop: 28 }}>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Receipt size={17} color="#e7cf98" /> Submit Proof of Payment
            </h2>
            <p>
              Paid via EcoCash, OneMoney, InnBucks, POSB, bank transfer, or PayPal? Submit your
              reference &amp; screenshot/PDF receipt here to alert our founders &amp; finance team
              immediately.
            </p>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="panel-body" style={{ display: "grid", gap: 16 }}>
          <div className="management-fields">
            <label className="management-field">
              <span>Order (optional)</span>
              <select
                className="workspace-input"
                value={orderId}
                disabled={busy}
                onChange={(e) => setOrderId(e.target.value)}
              >
                <option value="">General / not tied to one order</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.order_code} · {o.subject}
                  </option>
                ))}
              </select>
            </label>
            <label className="management-field">
              <span>Invoice (optional)</span>
              <select
                className="workspace-input"
                value={invoiceId}
                disabled={busy}
                onChange={(e) => handleInvoiceChange(e.target.value)}
              >
                <option value="">Deposit / uninvoiced payment</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.invoice_no}
                    {i.amount !== null ? ` (${i.currency || "USD"} ${Number(i.amount).toFixed(2)})` : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="management-field">
              <span>Amount paid *</span>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                disabled={busy}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="e.g. 50.00"
                className="workspace-input"
              />
            </label>
            <label className="management-field">
              <span>Currency *</span>
              <select
                className="workspace-input"
                value={currency}
                disabled={busy}
                onChange={(e) => setCurrency(e.target.value)}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="management-field">
              <span>Payment method *</span>
              <select
                className="workspace-input"
                value={method}
                disabled={busy}
                onChange={(e) => setMethod(e.target.value)}
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
            <label className="management-field">
              <span>Payment date *</span>
              <input
                type="date"
                required
                disabled={busy}
                value={payDate}
                onChange={(e) => setPayDate(e.target.value)}
                className="workspace-input"
              />
            </label>
            <label className="management-field wide">
              <span>Transaction reference / approval code *</span>
              <input
                required
                minLength={2}
                maxLength={160}
                disabled={busy}
                value={txRef}
                onChange={(e) => setTxRef(e.target.value)}
                placeholder="e.g. PP261206.1023.A12345 or bank transfer reference"
                className="workspace-input"
              />
            </label>
            <label className="management-field wide">
              <span>Additional notes (payer name / phone / bank, optional)</span>
              <textarea
                rows={2}
                maxLength={800}
                disabled={busy}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Paid from EcoCash number 077... (50% deposit)"
                className="workspace-input"
              />
            </label>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: 10,
              padding: "10px 14px",
              borderRadius: 8,
              border: "1px dashed var(--stroke)",
              background: "#101823",
            }}
          >
            <div style={{ fontSize: 12 }}>
              <strong>Attach receipt photo or PDF</strong>{" "}
              <span className="quiet-note">(optional, max 50 MB · JPG, PNG, HEIC, PDF)</span>
              {proofFile && (
                <div style={{ marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="badge green">
                    {proofFile.name} ({formatFileSize(proofFile.size)})
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Remove proof file"
                    onClick={() => {
                      setProofFile(null);
                      if (fileRef.current) fileRef.current.value = "";
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              )}
            </div>
            <button
              type="button"
              className="exec-button ghost"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <Paperclip size={14} /> {proofFile ? "Replace file" : "Choose receipt"}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPTED_ORDER_FILE_ATTR}
              style={{ display: "none" }}
              onChange={(e) => pickFile(e.target.files)}
            />
          </div>

          <div className="management-actions">
            <button className="exec-button primary" disabled={busy}>
              {busy ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Submitting &amp; notifying team…
                </>
              ) : (
                <>
                  <Upload size={14} /> Submit payment proof
                </>
              )}
            </button>
          </div>

          {feedback && (
            <div
              role={feedback.isError ? "alert" : "status"}
              className={`management-feedback${feedback.isError ? " is-error" : ""}`}
              style={{ display: "grid", gap: 8 }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 7 }}>
                {!feedback.isError && (
                  <CheckCircle2 size={15} color="#8dd5c3" style={{ flexShrink: 0, marginTop: 2 }} />
                )}
                <span>{feedback.text}</span>
              </div>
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
                  {feedback.emLinks?.slice(0, 2).map((l) => (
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
        </form>
      </section>

      {rows.length > 0 && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Your Submitted Payment Proofs ({rows.length})</h2>
              <p>Track verification status after submitting a payment reference or receipt.</p>
            </div>
          </div>
          <div className="table-overflow">
            <table className="exec-table">
              <thead>
                <tr>
                  <th>CODE</th>
                  <th>ORDER / INVOICE</th>
                  <th>AMOUNT</th>
                  <th>METHOD &amp; REF</th>
                  <th>STATUS</th>
                  <th>PROOF</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontFamily: "monospace", whiteSpace: "nowrap" }}>
                      {r.submission_code}
                      <div className="quiet-note" style={{ fontSize: 10 }}>
                        {formatReadableDateTime(r.created_at)}
                      </div>
                    </td>
                    <td>
                      {r.order_code || "—"}
                      {r.invoice_no ? <div className="quiet-note">{r.invoice_no}</div> : null}
                    </td>
                    <td style={{ whiteSpace: "nowrap", fontWeight: 600 }}>
                      {r.currency} {Number(r.amount).toFixed(2)}
                    </td>
                    <td>
                      <div>{r.method}</div>
                      <small className="quiet-note" style={{ fontFamily: "monospace" }}>
                        {r.transaction_reference}
                      </small>
                      {r.review_note && (
                        <div style={{ fontSize: 11, color: "#e7cf98", marginTop: 3 }}>
                          Team note: {r.review_note}
                        </div>
                      )}
                    </td>
                    <td>
                      <span className={`badge ${statusTone(r.status)}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td>
                      {r.proof_file_path ? (
                        <button
                          type="button"
                          className="exec-button ghost"
                          style={{ padding: "4px 9px", fontSize: 11 }}
                          disabled={downloadingId === r.id}
                          onClick={() => downloadProof(r)}
                        >
                          {downloadingId === r.id ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <Download size={12} />
                          )}{" "}
                          Receipt
                        </button>
                      ) : (
                        <span className="quiet-note">Ref only</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
