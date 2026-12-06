"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import {
  Upload,
  Download,
  Trash2,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  Archive,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Mail,
  Bell,
  Paperclip,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  ACCEPTED_ORDER_FILE_ATTR,
  BLOCKED_FILE_EXT_RE,
  FILE_CATEGORY_META,
  MAX_ORDER_FILE_BYTES,
  fileTypeLabel,
  formatFileSize,
  formatReadableDateTime,
  sanitizeFileName,
} from "@/lib/constants/countries";
import type { OrderFileRecord } from "@/lib/types";

type ManualLink = { label: string; target: string; status: string; url: string };

type DispatchFeedback = {
  text: string;
  isError?: boolean;
  whatsappLinks?: ManualLink[];
  emailLinks?: ManualLink[];
};

function FileIcon({ fileName, mime }: { fileName: string; mime?: string | null }) {
  const kind = fileTypeLabel(fileName, mime);
  if (kind === "PHOTO") return <ImageIcon size={16} color="#8dd5c3" />;
  if (kind === "EXCEL" || kind === "CSV") return <FileSpreadsheet size={16} color="#8dd5c3" />;
  if (kind === "ARCHIVE") return <Archive size={16} color="#d5bb83" />;
  return <FileText size={16} color="#a8c7e0" />;
}

export default function OrderFilesPanel({
  orderId,
  orderCode,
  mode,
  currentUserId,
  currentRole,
  onFilesChanged,
}: {
  orderId: string;
  orderCode: string;
  mode: "student" | "staff";
  currentUserId: string;
  currentRole: string;
  onFilesChanged?: (count: number) => void;
}) {
  const [files, setFiles] = useState<OrderFileRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>(
    mode === "staff" ? "completed_work" : "student_brief",
  );
  const [description, setDescription] = useState("");
  const [notifyRecipient, setNotifyRecipient] = useState(true);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [feedback, setFeedback] = useState<DispatchFeedback | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const canUpload = currentRole !== "finance";
  const isOwnerOrAdmin = currentRole === "owner" || currentRole === "admin";

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("order_files")
        .select("*")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false });
      if (error) {
        setFeedback({ text: `Could not load files: ${error.message}`, isError: true });
      } else {
        const list = (data || []) as OrderFileRecord[];
        setFiles(list);
        onFilesChanged?.(list.length);
      }
    } finally {
      setLoading(false);
    }
  }, [orderId, onFilesChanged]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    supabase
      .from("order_files")
      .select("*")
      .eq("order_id", orderId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setFeedback({ text: `Could not load files: ${error.message}`, isError: true });
        } else {
          const list = (data || []) as OrderFileRecord[];
          setFiles(list);
          onFilesChanged?.(list.length);
        }
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderId, onFilesChanged]);

  function addPickedFiles(list: FileList | File[] | null) {
    if (!list) return;
    const arr = Array.from(list);
    const rejected: string[] = [];
    const accepted: File[] = [];
    for (const f of arr) {
      if (BLOCKED_FILE_EXT_RE.test(f.name)) {
        rejected.push(`${f.name} (executable files are blocked for security)`);
      } else if (f.size > MAX_ORDER_FILE_BYTES) {
        rejected.push(`${f.name} (exceeds 50 MB limit)`);
      } else {
        accepted.push(f);
      }
    }
    if (rejected.length > 0) {
      setFeedback({ text: `Skipped: ${rejected.join("; ")}`, isError: true });
    } else {
      setFeedback(null);
    }
    if (accepted.length > 0) {
      setPendingFiles((prev) => [...prev, ...accepted]);
    }
  }

  async function handleUpload() {
    if (pendingFiles.length === 0) return;
    setUploading(true);
    setFeedback(null);
    const supabase = createClient();
    const uploadedNames: string[] = [];
    const errors: string[] = [];

    try {
      for (const file of pendingFiles) {
        const safe = sanitizeFileName(file.name);
        const path = `orders/${orderId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;

        const { error: upErr } = await supabase.storage
          .from("private-files")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || "application/octet-stream",
          });

        if (upErr) {
          errors.push(`${file.name}: ${upErr.message}`);
          continue;
        }

        const isDeliverable = mode === "staff" && (category === "completed_work" || category === "feedback_review");
        const { error: dbErr } = await supabase.from("order_files").insert({
          order_id: orderId,
          file_name: file.name,
          file_path: path,
          file_size: file.size,
          mime_type: file.type || "application/octet-stream",
          file_category: category,
          description: description.trim() || null,
          is_deliverable: isDeliverable,
          scan_status: "stored_private",
        });

        if (dbErr) {
          // Clean up orphaned storage object
          await supabase.storage.from("private-files").remove([path]).catch(() => {});
          errors.push(`${file.name}: ${dbErr.message}`);
          continue;
        }
        uploadedNames.push(file.name);
      }

      await loadFiles();

      if (uploadedNames.length > 0) {
        setPendingFiles([]);
        const noteUsed = description.trim();
        setDescription("");
        if (inputRef.current) inputRef.current.value = "";

        let whatsappLinks: ManualLink[] = [];
        let emailLinks: ManualLink[] = [];
        let notifSummary = "";

        if (notifyRecipient) {
          const eventType =
            mode === "staff" ? "deliverable_uploaded" : "student_file_uploaded";
          try {
            const res = await fetch("/api/notifications/dispatch", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                eventType,
                orderId,
                fileNames: uploadedNames,
                note: noteUsed,
              }),
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok && data.ok) {
              const s = data.summary;
              const parts: string[] = [];
              if (s?.inAppCount) parts.push(`${s.inAppCount} in-app alert${s.inAppCount > 1 ? "s" : ""} sent`);
              if (s?.whatsapp?.sent) parts.push(`${s.whatsapp.sent} WhatsApp sent automatically`);
              if (s?.email?.sent) parts.push(`${s.email.sent} email${s.email.sent > 1 ? "s" : ""} sent automatically`);
              if (s?.whatsapp?.queuedManual || s?.email?.queuedManual) {
                parts.push("1-click WhatsApp / Email send buttons ready below");
              }
              notifSummary = parts.length ? ` · Notifications: ${parts.join(", ")}.` : "";
              whatsappLinks = (data.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent");
              emailLinks = (data.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent");
            }
          } catch {
            notifSummary = " · File saved (notification request encountered a network issue).";
          }
        }

        setFeedback({
          text: `Uploaded ${uploadedNames.length} file${uploadedNames.length > 1 ? "s" : ""} to ${orderCode}: ${uploadedNames.join(", ")}.${notifSummary}${errors.length ? ` Failed: ${errors.join("; ")}` : ""}`,
          isError: errors.length > 0,
          whatsappLinks,
          emailLinks,
        });
      } else if (errors.length > 0) {
        setFeedback({ text: `Upload failed — ${errors.join("; ")}`, isError: true });
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(file: OrderFileRecord) {
    setDownloadingId(file.id);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.storage
        .from("private-files")
        .createSignedUrl(file.file_path, 300, { download: file.file_name });
      if (error || !data?.signedUrl) {
        setFeedback({
          text: `Unable to generate download link: ${error?.message || "storage unavailable"}`,
          isError: true,
        });
        return;
      }
      const a = document.createElement("a");
      a.href = data.signedUrl;
      a.download = file.file_name;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
    } finally {
      setDownloadingId(null);
    }
  }

  async function handleDelete(file: OrderFileRecord) {
    if (!window.confirm(`Permanently delete "${file.file_name}"?`)) return;
    setDeletingId(file.id);
    try {
      const supabase = createClient();
      await supabase.storage.from("private-files").remove([file.file_path]);
      const { error } = await supabase.from("order_files").delete().eq("id", file.id);
      if (error) {
        setFeedback({ text: `Delete failed: ${error.message}`, isError: true });
      } else {
        setFeedback({ text: `Deleted "${file.file_name}".` });
        await loadFiles();
      }
    } finally {
      setDeletingId(null);
    }
  }

  const deliverables = files.filter(
    (f) => f.is_deliverable || f.file_category === "completed_work" || f.file_category === "feedback_review",
  );
  const studentFiles = files.filter((f) => !deliverables.includes(f));

  const categoryOptions = Object.entries(FILE_CATEGORY_META).filter(
    ([, meta]) => mode === "staff" || !meta.staffOnly,
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Uploader Card */}
      {canUpload && (
        <div
          style={{
            border: `1.5px dashed ${dragOver ? "var(--mint)" : "#3a4d62"}`,
            background: dragOver ? "#8dd5c310" : "#101823",
            borderRadius: 10,
            padding: 16,
            display: "grid",
            gap: 12,
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            addPickedFiles(e.dataTransfer.files);
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div>
              <strong style={{ fontSize: 13, color: "var(--ink)", display: "flex", alignItems: "center", gap: 7 }}>
                <Upload size={15} color="#8dd5c3" />
                {mode === "staff"
                  ? "Upload Completed Work, Feedback, or Files for Student"
                  : "Upload Your Work, Briefs, Datasets, or Photos"}
              </strong>
              <p className="quiet-note" style={{ margin: "3px 0 0" }}>
                Supports PDF, Word (.doc/.docx), Excel (.xls/.xlsx), CSV, PowerPoint, Photos
                (JPG/PNG/WEBP/HEIC), TXT, ZIP, SPSS/Stata/R/Python · Max 50 MB per file.
              </p>
            </div>
            <button
              type="button"
              className="exec-button ghost"
              disabled={uploading}
              onClick={() => inputRef.current?.click()}
            >
              <Paperclip size={13} /> Choose file(s)
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept={ACCEPTED_ORDER_FILE_ATTR}
              style={{ display: "none" }}
              onChange={(e) => addPickedFiles(e.target.files)}
            />
          </div>

          <div className="management-fields" style={{ gap: 10 }}>
            <label className="management-field">
              <span>File type / purpose</span>
              <select
                className="workspace-input"
                value={category}
                disabled={uploading}
                onChange={(e) => setCategory(e.target.value)}
              >
                {categoryOptions.map(([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="management-field">
              <span>Short note (included in notification)</span>
              <input
                className="workspace-input"
                value={description}
                maxLength={300}
                disabled={uploading}
                placeholder={
                  mode === "staff"
                    ? "e.g. Final edited dissertation chapter + Excel tables attached"
                    : "e.g. Supervisor feedback rubric and raw survey CSV"
                }
                onChange={(e) => setDescription(e.target.value)}
              />
            </label>
          </div>

          {pendingFiles.length > 0 && (
            <div style={{ display: "grid", gap: 6 }}>
              {pendingFiles.map((f, idx) => (
                <div
                  key={`${f.name}-${idx}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 10,
                    padding: "7px 10px",
                    borderRadius: 6,
                    background: "#172230",
                    border: "1px solid var(--stroke)",
                    fontSize: 12,
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                    <FileIcon fileName={f.name} mime={f.type} />
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {f.name}
                    </span>
                    <span className="badge neutral">{formatFileSize(f.size)}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    disabled={uploading}
                    aria-label={`Remove ${f.name}`}
                    onClick={() => setPendingFiles((p) => p.filter((_, i) => i !== idx))}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <label className="management-check" style={{ fontSize: 11, color: "var(--muted)" }}>
              <input
                type="checkbox"
                checked={notifyRecipient}
                disabled={uploading}
                onChange={(e) => setNotifyRecipient(e.target.checked)}
              />
              <Bell size={13} color="#d5bb83" />
              <span>
                {mode === "staff"
                  ? "Notify student via In-App, WhatsApp & Email on upload"
                  : "Notify all ASP team WhatsApp numbers & emails on upload"}
              </span>
            </label>
            <button
              type="button"
              className="exec-button primary"
              disabled={uploading || pendingFiles.length === 0}
              onClick={handleUpload}
            >
              {uploading ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Uploading…
                </>
              ) : (
                <>
                  <Upload size={14} /> Upload {pendingFiles.length > 0 ? `(${pendingFiles.length})` : ""}
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Feedback + Instant 1-Click WhatsApp/Email Send Pills */}
      {feedback && (
        <div
          role={feedback.isError ? "alert" : "status"}
          className={`management-feedback${feedback.isError ? " is-error" : ""}`}
          style={{ display: "grid", gap: 10 }}
        >
          <span>{feedback.text}</span>
          {((feedback.whatsappLinks && feedback.whatsappLinks.length > 0) ||
            (feedback.emailLinks && feedback.emailLinks.length > 0)) && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
              {feedback.whatsappLinks?.map((l) => (
                <a
                  key={`wa-${l.target}`}
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    background: "#25D366",
                    color: "#062111",
                    fontWeight: 700,
                    fontSize: 11,
                    padding: "6px 11px",
                    borderRadius: 999,
                  }}
                >
                  <MessageCircle size={13} /> Send WhatsApp · {l.label}
                </a>
              ))}
              {feedback.emailLinks?.map((l) => (
                <a
                  key={`em-${l.target}`}
                  href={l.url}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    background: "#1c2d40",
                    color: "#d9e9f7",
                    border: "1px solid #3c5670",
                    fontWeight: 600,
                    fontSize: 11,
                    padding: "6px 11px",
                    borderRadius: 999,
                  }}
                >
                  <Mail size={13} /> Send Email · {l.label}
                </a>
              ))}
            </div>
          )}
        </div>
      )}

      {/* File Lists Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 11, color: "var(--muted)", letterSpacing: 1, textTransform: "uppercase" }}>
          Stored files ({files.length})
        </span>
        <button type="button" className="exec-button ghost" disabled={loading} onClick={loadFiles}>
          <RefreshCw size={12} /> Refresh
        </button>
      </div>

      {loading ? (
        <p className="quiet-note">Loading private files…</p>
      ) : files.length === 0 ? (
        <div
          style={{
            padding: 20,
            borderRadius: 8,
            border: "1px solid var(--stroke)",
            textAlign: "center",
            color: "var(--muted)",
            fontSize: 12,
          }}
        >
          No files uploaded to {orderCode} yet. Use <strong>Choose file(s)</strong> above to upload
          PDF, Word, Excel, CSV, photos, slides, or ZIP files.
        </div>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          {deliverables.length > 0 && (
            <div style={{ display: "grid", gap: 8 }}>
              <h4
                style={{
                  margin: 0,
                  fontSize: 12,
                  color: "var(--mint)",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <CheckCircle2 size={14} /> Completed Work &amp; Staff Deliverables ({deliverables.length})
              </h4>
              {deliverables.map((f) => (
                <FileRow
                  key={f.id}
                  file={f}
                  highlight
                  downloading={downloadingId === f.id}
                  deleting={deletingId === f.id}
                  canDelete={isOwnerOrAdmin || f.uploaded_by === currentUserId}
                  onDownload={() => handleDownload(f)}
                  onDelete={() => handleDelete(f)}
                />
              ))}
            </div>
          )}

          {studentFiles.length > 0 && (
            <div style={{ display: "grid", gap: 8 }}>
              <h4 style={{ margin: 0, fontSize: 12, color: "var(--ink)" }}>
                Briefs, Drafts, Datasets &amp; Supporting Files ({studentFiles.length})
              </h4>
              {studentFiles.map((f) => (
                <FileRow
                  key={f.id}
                  file={f}
                  downloading={downloadingId === f.id}
                  deleting={deletingId === f.id}
                  canDelete={isOwnerOrAdmin || f.uploaded_by === currentUserId}
                  onDownload={() => handleDownload(f)}
                  onDelete={() => handleDelete(f)}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function FileRow({
  file,
  highlight = false,
  downloading,
  deleting,
  canDelete,
  onDownload,
  onDelete,
}: {
  file: OrderFileRecord;
  highlight?: boolean;
  downloading: boolean;
  deleting: boolean;
  canDelete: boolean;
  onDownload: () => void;
  onDelete: () => void;
}) {
  const cat = FILE_CATEGORY_META[file.file_category] || FILE_CATEGORY_META.other;
  const kind = fileTypeLabel(file.file_name, file.mime_type);
  return (
    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 10,
        padding: "11px 13px",
        borderRadius: 8,
        background: highlight ? "#152a28" : "#111a25",
        border: `1px solid ${highlight ? "#2d6458" : "var(--stroke)"}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "flex-start", gap: 10, minWidth: 0, flex: "1 1 240px" }}>
        <span style={{ marginTop: 2, flexShrink: 0 }}>
          <FileIcon fileName={file.file_name} mime={file.mime_type} />
        </span>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
            <strong
              style={{
                fontSize: 12.5,
                color: "var(--ink)",
                overflowWrap: "anywhere",
              }}
            >
              {file.file_name}
            </strong>
            <span className={`badge ${highlight ? "green" : "neutral"}`}>{kind}</span>
            <span className={`badge ${cat.badge}`}>{cat.label}</span>
          </div>
          {file.description && (
            <p style={{ margin: "3px 0 0", fontSize: 11.5, color: "#cbd6e2" }}>{file.description}</p>
          )}
          <p className="quiet-note" style={{ margin: "3px 0 0" }}>
            {formatFileSize(file.file_size)} · Uploaded by {file.uploader_name || "User"} (
            {file.uploader_role || "member"}) · {formatReadableDateTime(file.created_at)}
          </p>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
        <button
          type="button"
          className={`exec-button ${highlight ? "primary" : "ghost"}`}
          disabled={downloading}
          onClick={onDownload}
        >
          {downloading ? <Loader2 size={13} className="animate-spin" /> : <Download size={13} />}
          Download
        </button>
        {canDelete && (
          <button
            type="button"
            className="icon-button"
            disabled={deleting}
            aria-label={`Delete ${file.file_name}`}
            title="Delete file"
            onClick={onDelete}
          >
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} color="#f1a6a6" />}
          </button>
        )}
      </div>
    </div>
  );
}
