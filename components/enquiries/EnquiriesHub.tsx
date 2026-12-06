"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Inbox,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  X,
  AlertCircle,
  Info,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { DocumentBrand } from "@/lib/documents/brand";
import {
  downloadCsv,
  downloadXlsx,
  openPrintableDocument,
} from "@/lib/documents/export";
import {
  buildMailtoUrl,
  buildWhatsAppDirectUrl,
  formatReadableDateTime,
} from "@/lib/constants/countries";
import { roleShortLabel } from "@/lib/constants/roles";
import {
  ACADEMIC_LEVEL_OPTIONS,
  ENQUIRY_CATEGORIES,
  ENQUIRY_PREFERRED_CONTACTS,
  ENQUIRY_PRIORITIES,
  ENQUIRY_SOURCES,
  ENQUIRY_STATUSES,
  buildEnquiryReplyTemplate,
  computeAverageFirstResponseHours,
  enquiryCategoryLabel,
  enquiryPriorityMeta,
  enquirySourceLabel,
  enquiryStatusMeta,
  isEnquiryOpen,
  preferredContactLabel,
  type EnquiryOrderOption,
  type EnquiryRow,
  type EnquiryStaffOption,
} from "@/lib/enquiries/types";
import {
  createManualEnquiryAction,
  deleteEnquiryAction,
  updateEnquiryAction,
} from "@/lib/enquiries/actions";

type Props = {
  rows: EnquiryRow[];
  staffOptions: EnquiryStaffOption[];
  orderOptions: EnquiryOrderOption[];
  currentUserId: string;
  currentRole: string;
  brand: DocumentBrand;
  hasPublishedPrivacyPolicy: boolean;
  basePath?: "/admin" | "/manage";
  error?: string | null;
};

function badgeClass(tone: "mint" | "amber" | "blue" | "red" | "neutral"): string {
  if (tone === "mint") return "badge";
  return `badge ${tone}`;
}

function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function EnquiriesHub({
  rows: initialRows,
  staffOptions,
  orderOptions,
  currentUserId,
  currentRole,
  brand,
  hasPublishedPrivacyPolicy,
  basePath = "/admin",
  error: loadError,
}: Props) {
  const router = useRouter();
  const [rows, setRows] = useState<EnquiryRow[]>(initialRows);
  const [prevInitial, setPrevInitial] = useState<EnquiryRow[]>(initialRows);
  if (prevInitial !== initialRows) {
    setPrevInitial(initialRows);
    setRows(initialRows);
  }

  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Realtime sync on public.enquiries
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel("enquiries-hub-live")
      .on("postgres_changes", { event: "*", schema: "public", table: "enquiries" }, () => {
        router.refresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [router]);

  const canDelete = currentRole === "owner" || currentRole === "admin";

  const staffMap = useMemo(() => {
    const m = new Map<string, EnquiryStaffOption>();
    for (const s of staffOptions) m.set(s.id, s);
    return m;
  }, [staffOptions]);

  const orderMap = useMemo(() => {
    const m = new Map<string, EnquiryOrderOption>();
    for (const o of orderOptions) m.set(o.id, o);
    return m;
  }, [orderOptions]);

  const selected = useMemo(
    () => (selectedId ? rows.find((r) => r.id === selectedId) || null : null),
    [rows, selectedId],
  );

  // Edit drawer state (reset when selected changes)
  const [editId, setEditId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState("new");
  const [editPriority, setEditPriority] = useState("normal");
  const [editCategory, setEditCategory] = useState("general");
  const [editPref, setEditPref] = useState("email");
  const [editPhone, setEditPhone] = useState("");
  const [editWhatsapp, setEditWhatsapp] = useState("");
  const [editLevel, setEditLevel] = useState("");
  const [editAssigned, setEditAssigned] = useState("");
  const [editOrderId, setEditOrderId] = useState("");
  const [editFollowUp, setEditFollowUp] = useState("");
  const [editResponse, setEditResponse] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editFeedback, setEditFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );

  function openEnquiry(row: EnquiryRow) {
    setSelectedId(row.id);
    setEditId(row.id);
    setEditStatus(row.status || "new");
    setEditPriority(row.priority || "normal");
    setEditCategory(row.category || "general");
    setEditPref(row.preferred_contact || "email");
    setEditPhone(row.phone || "");
    setEditWhatsapp(row.whatsapp_number || "");
    setEditLevel(row.academic_level || "");
    setEditAssigned(row.assigned_to || "");
    setEditOrderId(row.converted_order_id || "");
    setEditFollowUp(toDatetimeLocalValue(row.follow_up_at));
    setEditResponse(row.response_summary || "");
    setEditNotes(row.internal_notes || "");
    setConfirmDelete(false);
    setEditFeedback(null);
  }

  // Create manual enquiry state
  const [cName, setCName] = useState("");
  const [cEmail, setCEmail] = useState("");
  const [cPhone, setCPhone] = useState("");
  const [cSource, setCSource] = useState("whatsapp_manual");
  const [cCategory, setCCategory] = useState("general");
  const [cLevel, setCLevel] = useState("");
  const [cPref, setCPref] = useState("whatsapp");
  const [cPriority, setCPriority] = useState("normal");
  const [cStatus, setCStatus] = useState("new");
  const [cAssigned, setCAssigned] = useState(currentUserId);
  const [cFollowUp, setCFollowUp] = useState("");
  const [cSubject, setCSubject] = useState("");
  const [cMessage, setCMessage] = useState("");
  const [cNotes, setCNotes] = useState("");
  const [savingCreate, setSavingCreate] = useState(false);
  const [createErr, setCreateErr] = useState("");

  function resetCreateForm() {
    setCName("");
    setCEmail("");
    setCPhone("");
    setCSource("whatsapp_manual");
    setCCategory("general");
    setCLevel("");
    setCPref("whatsapp");
    setCPriority("normal");
    setCStatus("new");
    setCAssigned(currentUserId);
    setCFollowUp("");
    setCSubject("");
    setCMessage("");
    setCNotes("");
    setCreateErr("");
  }

  // KPI metrics
  const kpis = useMemo(() => {
    const total = rows.length;
    const newCount = rows.filter((r) => String(r.status).toLowerCase() === "new").length;
    const openCount = rows.filter((r) => isEnquiryOpen(r.status)).length;
    const quotedOrConverted = rows.filter((r) =>
      ["quoted", "converted"].includes(String(r.status).toLowerCase()),
    ).length;
    const dueFollowUps = rows.filter(
      (r) => isEnquiryOpen(r.status) && r.follow_up_at && new Date(r.follow_up_at).getTime() <= nowMs,
    ).length;
    const avgRespHours = computeAverageFirstResponseHours(rows);
    return { total, newCount, openCount, quotedOrConverted, dueFollowUps, avgRespHours };
  }, [rows, nowMs]);

  const statusCounts = useMemo(() => {
    const m: Record<string, number> = { all: rows.length, open: 0 };
    for (const s of ENQUIRY_STATUSES) m[s.value] = 0;
    for (const r of rows) {
      const st = String(r.status || "new").toLowerCase();
      m[st] = (m[st] || 0) + 1;
      if (isEnquiryOpen(st)) m.open += 1;
    }
    return m;
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      const st = String(r.status || "new").toLowerCase();
      if (statusFilter === "open" && !isEnquiryOpen(st)) return false;
      if (statusFilter !== "all" && statusFilter !== "open" && st !== statusFilter) return false;
      if (categoryFilter !== "all" && String(r.category || "general").toLowerCase() !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== "all" && String(r.priority || "normal").toLowerCase() !== priorityFilter) {
        return false;
      }
      if (!q) return true;
      const assignedName = r.assigned_to ? staffMap.get(r.assigned_to)?.full_name || "" : "";
      const hay = [
        r.enquiry_code,
        r.name,
        r.email,
        r.phone,
        r.whatsapp_number,
        r.subject,
        r.message,
        r.category,
        r.academic_level,
        r.internal_notes,
        assignedName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [rows, statusFilter, categoryFilter, priorityFilter, query, staffMap]);

  async function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 500);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateErr("");
    setSavingCreate(true);
    const res = await createManualEnquiryAction({
      name: cName.trim(),
      email: cEmail.trim() || undefined,
      phone: cPhone.trim() || undefined,
      whatsapp_number: cPhone.trim() || undefined,
      source: cSource,
      category: cCategory,
      academic_level: cLevel || undefined,
      preferred_contact: cPref,
      priority: cPriority,
      status: cStatus,
      assigned_to: cAssigned || null,
      follow_up_at: cFollowUp ? new Date(cFollowUp).toISOString() : null,
      subject: cSubject.trim(),
      message: cMessage.trim(),
      internal_notes: cNotes.trim() || undefined,
    });
    setSavingCreate(false);
    if (!res.ok) {
      setCreateErr(res.error);
      return;
    }
    setRows((prev) => [res.data, ...prev]);
    setCreateOpen(false);
    resetCreateForm();
    setBanner({
      kind: "ok",
      text: `Logged enquiry ${res.data.enquiry_code || ""} and recorded in the audit trail.`,
    });
    router.refresh();
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || editId !== selected.id) return;
    setSavingEdit(true);
    setEditFeedback(null);
    const res = await updateEnquiryAction(
      selected.id,
      {
        status: editStatus,
        priority: editPriority,
        category: editCategory,
        preferred_contact: editPref,
        phone: editPhone.trim() || null,
        whatsapp_number: editWhatsapp.trim() || null,
        academic_level: editLevel.trim() || null,
        assigned_to: editAssigned || null,
        converted_order_id: editOrderId || null,
        follow_up_at: editFollowUp ? new Date(editFollowUp).toISOString() : null,
        response_summary: editResponse.trim() || null,
        internal_notes: editNotes.trim() || null,
      },
      selected.workspace_revision,
    );
    setSavingEdit(false);
    if (!res.ok) {
      setEditFeedback({ kind: "err", text: res.error });
      return;
    }
    setRows((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
    setEditFeedback({
      kind: "ok",
      text: `Saved revision v${res.data.workspace_revision} (${enquiryStatusMeta(res.data.status).label}).`,
    });
    router.refresh();
  }

  async function handleQuickStatus(row: EnquiryRow, nextStatus: string) {
    const res = await updateEnquiryAction(row.id, { status: nextStatus }, row.workspace_revision);
    if (!res.ok) {
      setEditFeedback({ kind: "err", text: res.error });
      return;
    }
    setRows((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
    if (selected?.id === res.data.id) {
      setEditStatus(res.data.status);
      setEditFeedback({
        kind: "ok",
        text: `Marked as ${enquiryStatusMeta(res.data.status).label} (v${res.data.workspace_revision}).`,
      });
    }
    router.refresh();
  }

  async function handleDelete() {
    if (!selected) return;
    setSavingEdit(true);
    const res = await deleteEnquiryAction(selected.id);
    setSavingEdit(false);
    if (!res.ok) {
      setEditFeedback({ kind: "err", text: res.error });
      return;
    }
    setRows((prev) => prev.filter((r) => r.id !== selected.id));
    setSelectedId(null);
    setBanner({
      kind: "ok",
      text: `Deleted enquiry ${selected.enquiry_code || ""} (archived in change history).`,
    });
    router.refresh();
  }

  async function handleCopyReply(row: EnquiryRow) {
    const text = buildEnquiryReplyTemplate(row, brand.name);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(row.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setEditFeedback({ kind: "err", text: "Could not copy automatically. Use the Email or WhatsApp buttons." });
    }
  }

  function exportHeaders() {
    return [
      "Ref Code",
      "Name",
      "Email",
      "Phone / WhatsApp",
      "Category",
      "Academic Level",
      "Subject",
      "Status",
      "Priority",
      "Source",
      "Preferred Contact",
      "Assigned To",
      "Follow-up",
      "Received",
      "Responded",
      "Linked Order",
      "Message",
      "Response Summary",
      "Internal Notes",
    ];
  }

  function exportRows(list: EnquiryRow[]) {
    return list.map((r) => [
      r.enquiry_code || r.id.slice(0, 8).toUpperCase(),
      r.name || "",
      r.email || "",
      r.whatsapp_number || r.phone || "",
      enquiryCategoryLabel(r.category),
      r.academic_level || "",
      r.subject || "",
      enquiryStatusMeta(r.status).label,
      enquiryPriorityMeta(r.priority).label,
      enquirySourceLabel(r.source),
      preferredContactLabel(r.preferred_contact),
      r.assigned_to ? staffMap.get(r.assigned_to)?.full_name || r.assigned_to : "Unassigned",
      r.follow_up_at ? formatReadableDateTime(r.follow_up_at) : "",
      formatReadableDateTime(r.created_at),
      r.responded_at ? formatReadableDateTime(r.responded_at) : "",
      r.converted_order_id ? orderMap.get(r.converted_order_id)?.order_code || "" : "",
      r.message || "",
      r.response_summary || "",
      r.internal_notes || "",
    ]);
  }

  function handleExportCsv() {
    downloadCsv("asp-enquiries-register", exportHeaders(), exportRows(filtered));
  }

  function handleExportXlsx() {
    downloadXlsx("asp-enquiries-register", [
      {
        name: "Enquiries",
        title: `${brand.name} — Enquiries Register`,
        subtitle: `Exported ${filtered.length} records · Confidential intake log`,
        headers: exportHeaders(),
        rows: exportRows(filtered),
      },
    ]);
  }

  function handlePrintRegister() {
    openPrintableDocument({
      filename: "asp-enquiries-register",
      badge: "OPERATIONS · INBOUND INBOX",
      title: "Enquiries & Leads Register",
      subtitle: `${filtered.length} records shown (${kpis.openCount} open · ${kpis.newCount} new)`,
      brand,
      meta: [
        { label: "Total Enquiries", value: String(kpis.total) },
        { label: "New / Unread", value: String(kpis.newCount) },
        { label: "Quoted / Converted", value: String(kpis.quotedOrConverted) },
        {
          label: "Avg First Response",
          value: kpis.avgRespHours !== null ? `${kpis.avgRespHours} hrs` : "Not yet measured",
        },
      ],
      tables: [
        {
          caption: "Inbound Enquiry Records",
          headers: [
            "Ref",
            "Contact",
            "Category",
            "Subject",
            "Priority",
            "Status",
            "Assigned",
            "Received",
          ],
          rows: filtered.map((r) => [
            r.enquiry_code || r.id.slice(0, 8).toUpperCase(),
            [r.name, r.email, r.whatsapp_number || r.phone].filter(Boolean).join("\n"),
            enquiryCategoryLabel(r.category),
            r.subject || "—",
            enquiryPriorityMeta(r.priority).label,
            enquiryStatusMeta(r.status).label,
            r.assigned_to ? staffMap.get(r.assigned_to)?.full_name || "Staff" : "Unassigned",
            formatReadableDateTime(r.created_at),
          ]),
        },
      ],
      disclaimer:
        "Contains personal contact details submitted for enquiry handling. Handle in accordance with privacy and data minimisation rules.",
    });
  }

  function handlePrintSingle(row: EnquiryRow) {
    const ref = row.enquiry_code || row.id.slice(0, 8).toUpperCase();
    openPrintableDocument({
      filename: `enquiry-${ref}`,
      badge: "ENQUIRY RECORD",
      title: row.subject || "Inbound Enquiry",
      subtitle: `From ${row.name || "Prospect"}`,
      documentNo: ref,
      status: enquiryStatusMeta(row.status).label,
      issuedAt: formatReadableDateTime(row.created_at),
      brand,
      meta: [
        { label: "Reference", value: ref },
        { label: "Contact Name", value: row.name || "—" },
        { label: "Email", value: row.email || "—" },
        { label: "Phone / WhatsApp", value: row.whatsapp_number || row.phone || "—" },
        { label: "Preferred Channel", value: preferredContactLabel(row.preferred_contact) },
        { label: "Source", value: enquirySourceLabel(row.source) },
        { label: "Category", value: enquiryCategoryLabel(row.category) },
        { label: "Academic Level", value: row.academic_level || "—" },
        { label: "Priority", value: enquiryPriorityMeta(row.priority).label },
        {
          label: "Assigned Staff",
          value: row.assigned_to ? staffMap.get(row.assigned_to)?.full_name || "Staff" : "Unassigned",
        },
      ],
      notes: [
        `ENQUIRY MESSAGE:\n${row.message || "—"}`,
        ...(row.response_summary ? [`RESPONSE SUMMARY:\n${row.response_summary}`] : []),
        ...(row.internal_notes ? [`INTERNAL STAFF NOTES:\n${row.internal_notes}`] : []),
      ],
      disclaimer: "Internal record for accountable enquiry handling. Do not circulate externally.",
    });
  }

  const apptHrefBase = basePath === "/admin" ? "/admin/appointments" : "/manage/appointments";

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {loadError && (
        <div className="error-note" role="alert">
          <strong>Could not load enquiries:</strong> {loadError}
        </div>
      )}

      {banner && (
        <div
          className={banner.kind === "ok" ? "governance-success" : "error-note"}
          style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: 0 }}
        >
          <span>{banner.text}</span>
          <button type="button" className="icon-button" onClick={() => setBanner(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}

      {/* Helpful workflow & privacy notice guidance */}
      <div className="info-note" style={{ margin: 0 }}>
        <Info size={16} style={{ flexShrink: 0 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <strong style={{ color: "var(--ink)" }}>How Enquiries works:</strong> Messages sent from
          the public{" "}
          <Link href="/contact" target="_blank" className="text-link">
            /contact <ExternalLink size={11} />
          </Link>{" "}
          form arrive here automatically with sequential codes (<code>ENQ-YYYY-NNNN</code>) and
          in-app staff alerts. You can also log WhatsApp, phone, email, or walk-in leads manually,
          assign teammates, record responses, schedule a consultation, or link a converted ASP order.
          {!hasPublishedPrivacyPolicy && (
            <span style={{ display: "block", marginTop: 4, color: "var(--gold)" }}>
              Note: Your formal Privacy Notice is still in draft (
              <Link href="/admin/policies" style={{ color: "var(--gold)", textDecoration: "underline" }}>
                publish in Policies
              </Link>
              ). The /contact form remains open with an interim data-minimisation consent checkbox.
            </span>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="stat-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span>Total Enquiries</span>
            <span className="stat-icon">
              <Inbox size={14} />
            </span>
          </div>
          <div className="stat-value">{kpis.total}</div>
          <div className="stat-bottom">
            <em>{rows.filter((r) => r.source === "website_contact").length} web</em> ·{" "}
            {rows.filter((r) => r.source !== "website_contact").length} staff-logged
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>New / Unread</span>
            <span className="stat-icon">
              <AlertCircle size={14} />
            </span>
          </div>
          <div className="stat-value" style={{ color: kpis.newCount > 0 ? "var(--gold)" : undefined }}>
            {kpis.newCount}
          </div>
          <div className={`stat-bottom ${kpis.newCount > 0 ? "warn" : ""}`}>
            {kpis.newCount > 0 ? "Awaiting first triage" : "All caught up"}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Open Pipeline</span>
            <span className="stat-icon">
              <Clock size={14} />
            </span>
          </div>
          <div className="stat-value">{kpis.openCount}</div>
          <div className={`stat-bottom ${kpis.dueFollowUps > 0 ? "warn" : ""}`}>
            {kpis.dueFollowUps > 0
              ? `${kpis.dueFollowUps} follow-up${kpis.dueFollowUps === 1 ? "" : "s"} due`
              : kpis.avgRespHours !== null
                ? `Avg reply: ${kpis.avgRespHours}h`
                : "No overdue follow-ups"}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Quoted &amp; Converted</span>
            <span className="stat-icon">
              <UserCheck size={14} />
            </span>
          </div>
          <div className="stat-value" style={{ color: "var(--mint)" }}>
            {kpis.quotedOrConverted}
          </div>
          <div className="stat-bottom">
            {kpis.total > 0
              ? `${Math.round((kpis.quotedOrConverted / kpis.total) * 100)}% progression rate`
              : "Track conversions to orders"}
          </div>
        </div>
      </div>

      {/* Primary Toolbar */}
      <div className="panel panel-body" style={{ padding: "16px 18px", display: "grid", gap: 14 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <div style={{ position: "relative", flex: "1 1 240px", minWidth: 200 }}>
            <Search
              size={14}
              style={{
                position: "absolute",
                left: 11,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--dim)",
                pointerEvents: "none",
              }}
            />
            <input
              type="search"
              className="workspace-input"
              style={{ paddingLeft: 32 }}
              placeholder="Search ref, name, email, WhatsApp, subject…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="workspace-input"
            style={{ width: "auto", minWidth: 150 }}
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {ENQUIRY_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            className="workspace-input"
            style={{ width: "auto", minWidth: 120 }}
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
          >
            <option value="all">All priorities</option>
            {ENQUIRY_PRIORITIES.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="exec-button primary"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
          >
            <Plus size={14} /> Log enquiry
          </button>

          <button type="button" className="exec-button ghost" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={13} /> {refreshing ? "Refreshing…" : "Refresh"}
          </button>

          <button type="button" className="exec-button ghost" onClick={handlePrintRegister}>
            <Printer size={13} /> Print / PDF
          </button>
          <button type="button" className="exec-button ghost" onClick={handleExportCsv}>
            <Download size={13} /> CSV
          </button>
          <button type="button" className="exec-button ghost" onClick={handleExportXlsx}>
            <FileSpreadsheet size={13} /> Excel
          </button>
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {[
            { value: "all", label: "All" },
            { value: "open", label: "Open" },
            ...ENQUIRY_STATUSES.map((s) => ({ value: s.value, label: s.label })),
          ].map((pill) => {
            const active = statusFilter === pill.value;
            const count = statusCounts[pill.value] ?? 0;
            if (pill.value !== "all" && pill.value !== "open" && count === 0 && !active) {
              return null;
            }
            return (
              <button
                key={pill.value}
                type="button"
                onClick={() => setStatusFilter(pill.value)}
                style={{
                  border: active ? "1px solid rgba(141,213,195,0.45)" : "1px solid var(--stroke)",
                  background: active ? "rgba(141,213,195,0.14)" : "#101822",
                  color: active ? "var(--mint)" : "var(--muted)",
                  borderRadius: 999,
                  padding: "4px 10px",
                  fontSize: 11,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>{pill.label}</span>
                <span style={{ opacity: 0.75, fontVariantNumeric: "tabular-nums" }}>{count}</span>
              </button>
            );
          })}
          <span className="quiet-note" style={{ marginLeft: "auto", alignSelf: "center" }}>
            Showing {filtered.length} of {rows.length}
          </span>
        </div>
      </div>

      {/* Records Table */}
      <div className="panel">
        <div className="table-overflow">
          <table className="exec-table">
            <thead>
              <tr>
                <th>REF</th>
                <th>CONTACT</th>
                <th>SUBJECT &amp; CATEGORY</th>
                <th>PRIORITY</th>
                <th>STATUS</th>
                <th>ASSIGNED</th>
                <th>RECEIVED</th>
                <th>ACTION</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row) => {
                const st = enquiryStatusMeta(row.status);
                const pr = enquiryPriorityMeta(row.priority);
                const assignee = row.assigned_to ? staffMap.get(row.assigned_to) : null;
                const dueFollow =
                  isEnquiryOpen(row.status) &&
                  row.follow_up_at &&
                  new Date(row.follow_up_at).getTime() <= nowMs;
                return (
                  <tr
                    key={row.id}
                    onClick={() => openEnquiry(row)}
                    style={{ cursor: "pointer" }}
                  >
                    <td className="table-id">
                      <strong>{row.enquiry_code || row.id.slice(0, 8).toUpperCase()}</strong>
                      <small>{row.source === "website_contact" ? "Web form" : "Staff log"}</small>
                    </td>
                    <td>
                      <strong>{row.name || "Unnamed contact"}</strong>
                      <small>{row.email || row.whatsapp_number || row.phone || "No contact info"}</small>
                    </td>
                    <td style={{ whiteSpace: "normal", minWidth: 220, maxWidth: 340 }}>
                      <strong>{row.subject || "General enquiry"}</strong>
                      <small>
                        {enquiryCategoryLabel(row.category)}
                        {row.academic_level ? ` · ${row.academic_level}` : ""}
                      </small>
                    </td>
                    <td>
                      <span className={badgeClass(pr.tone)}>{pr.label}</span>
                    </td>
                    <td>
                      <span className={badgeClass(st.tone)}>{st.label}</span>
                      {dueFollow && (
                        <small style={{ color: "var(--gold)" }}>Follow-up due</small>
                      )}
                    </td>
                    <td>
                      {assignee ? (
                        <>
                          <strong>{assignee.full_name || assignee.email}</strong>
                          <small>{roleShortLabel(assignee.role)}</small>
                        </>
                      ) : (
                        <span className="muted">Unassigned</span>
                      )}
                    </td>
                    <td>
                      <span>{formatReadableDateTime(row.created_at)}</span>
                      {row.responded_at && (
                        <small style={{ color: "var(--mint)" }}>Replied</small>
                      )}
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        className="exec-button ghost"
                        style={{ minHeight: 30, padding: "4px 10px" }}
                        onClick={() => openEnquiry(row)}
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={8}>
                    <div className="empty-state">
                      <Inbox size={28} />
                      <h3>{rows.length === 0 ? "No enquiries received yet" : "No matching enquiries"}</h3>
                      <p>
                        {rows.length === 0
                          ? "Prospective students and partners can submit questions directly on your public /contact page, or click “Log enquiry” to capture a WhatsApp, phone, or email lead."
                          : "Adjust your search term or status, category, and priority filters to see other enquiries."}
                      </p>
                      <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="exec-button primary"
                          onClick={() => {
                            resetCreateForm();
                            setCreateOpen(true);
                          }}
                        >
                          <Plus size={14} /> Log manual enquiry
                        </button>
                        <Link href="/contact" target="_blank" className="exec-button ghost">
                          Open public /contact form <ExternalLink size={12} />
                        </Link>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Triage & Detail Modal */}
      {selected && (
        <div
          className="workspace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Manage enquiry"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="workspace-modal-card"
            style={{ width: "min(760px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                  <span className="table-id">{selected.enquiry_code || selected.id.slice(0, 8)}</span>
                  <span className={badgeClass(enquiryStatusMeta(selected.status).tone)}>
                    {enquiryStatusMeta(selected.status).label}
                  </span>
                  <span className={badgeClass(enquiryPriorityMeta(selected.priority).tone)}>
                    {enquiryPriorityMeta(selected.priority).label}
                  </span>
                  <span className="quiet-note">rev v{selected.workspace_revision}</span>
                </div>
                <h2>{selected.subject || "Inbound Enquiry"}</h2>
                <p className="quiet-note">
                  {selected.name || "Unnamed"} · Received {formatReadableDateTime(selected.created_at)} ·{" "}
                  {enquirySourceLabel(selected.source)}
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setSelectedId(null)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <form id="enquiry-edit-form" onSubmit={handleSaveEdit} className="modal-scroll-body">
              {/* Quick Reply & Conversion Actions */}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                {selected.email && (
                  <a
                    href={buildMailtoUrl(
                      selected.email,
                      `Re: ${selected.subject || "Your enquiry"} (${selected.enquiry_code || "ASP"})`,
                      buildEnquiryReplyTemplate(selected, brand.name),
                    )}
                    className="exec-button"
                  >
                    <Mail size={13} /> Reply via Email
                  </a>
                )}
                {(selected.whatsapp_number || selected.phone) && (
                  <a
                    href={buildWhatsAppDirectUrl(
                      selected.whatsapp_number || selected.phone,
                      buildEnquiryReplyTemplate(selected, brand.name),
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="exec-button"
                    style={{ borderColor: "rgba(37,211,102,0.4)", color: "#8ee6af" }}
                  >
                    <MessageCircle size={13} /> Reply via WhatsApp
                  </a>
                )}
                {selected.phone && (
                  <a href={`tel:${selected.phone.replace(/[^\d+]/g, "")}`} className="exec-button ghost">
                    <Phone size={13} /> Call
                  </a>
                )}
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => void handleCopyReply(selected)}
                >
                  {copiedId === selected.id ? <Check size={13} /> : <Copy size={13} />}
                  {copiedId === selected.id ? "Template copied" : "Copy reply template"}
                </button>
                <Link
                  href={`${apptHrefBase}?fromEnquiry=${selected.id}`}
                  className="exec-button ghost"
                  style={{ borderColor: "rgba(141,213,195,0.4)", color: "var(--mint)" }}
                >
                  <CalendarPlus size={13} /> Schedule consultation
                </Link>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => handlePrintSingle(selected)}
                >
                  <Printer size={13} /> Print
                </button>
              </div>

              {/* Message Body */}
              <div
                style={{
                  border: "1px solid var(--stroke)",
                  background: "#0f1722",
                  borderRadius: 8,
                  padding: "14px 16px",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    fontSize: 10,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    color: "var(--gold)",
                    marginBottom: 6,
                  }}
                >
                  Inbound Message
                </div>
                <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.7, color: "var(--ink)" }}>
                  {selected.message || "—"}
                </p>
              </div>

              {/* Contact Metadata */}
              <dl className="management-readonly-grid" style={{ marginBottom: 18 }}>
                <div>
                  <dt>Email address</dt>
                  <dd>{selected.email || "Not provided"}</dd>
                </div>
                <div>
                  <dt>Preferred reply channel</dt>
                  <dd>{preferredContactLabel(selected.preferred_contact)}</dd>
                </div>
                <div>
                  <dt>First response timestamp</dt>
                  <dd>{selected.responded_at ? formatReadableDateTime(selected.responded_at) : "Not yet marked replied"}</dd>
                </div>
                <div>
                  <dt>Privacy consent recorded</dt>
                  <dd>
                    {selected.privacy_consent_at
                      ? formatReadableDateTime(selected.privacy_consent_at)
                      : selected.source === "website_contact"
                        ? "Confirmed on submission"
                        : "Staff-logged offline enquiry"}
                  </dd>
                </div>
              </dl>

              {/* Quick status chips */}
              {selected.status === "new" && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
                  <span className="quiet-note" style={{ alignSelf: "center" }}>Quick triage:</span>
                  <button
                    type="button"
                    className="exec-button ghost"
                    style={{ minHeight: 30, padding: "4px 10px" }}
                    onClick={() => void handleQuickStatus(selected, "in_review")}
                  >
                    Mark In Review
                  </button>
                  <button
                    type="button"
                    className="exec-button ghost"
                    style={{ minHeight: 30, padding: "4px 10px" }}
                    onClick={() => void handleQuickStatus(selected, "responded")}
                  >
                    Mark Responded
                  </button>
                  <button
                    type="button"
                    className="exec-button ghost"
                    style={{ minHeight: 30, padding: "4px 10px" }}
                    onClick={() => void handleQuickStatus(selected, "quoted")}
                  >
                    Mark Quoted
                  </button>
                </div>
              )}

              {/* Editable Triage Form */}
              <div className="management-fields">
                <label className="management-field">
                  Workflow status
                  <select
                    className="workspace-input"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value)}
                  >
                    {ENQUIRY_STATUSES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Priority
                  <select
                    className="workspace-input"
                    value={editPriority}
                    onChange={(e) => setEditPriority(e.target.value)}
                  >
                    {ENQUIRY_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Category / topic
                  <select
                    className="workspace-input"
                    value={editCategory}
                    onChange={(e) => setEditCategory(e.target.value)}
                  >
                    {ENQUIRY_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Assigned staff member
                  <select
                    className="workspace-input"
                    value={editAssigned}
                    onChange={(e) => setEditAssigned(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name || s.email} ({roleShortLabel(s.role)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Phone number
                  <input
                    className="workspace-input"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="+263 7..."
                  />
                </label>

                <label className="management-field">
                  WhatsApp number
                  <input
                    className="workspace-input"
                    value={editWhatsapp}
                    onChange={(e) => setEditWhatsapp(e.target.value)}
                    placeholder="+263 7..."
                  />
                </label>

                <label className="management-field">
                  Preferred contact
                  <select
                    className="workspace-input"
                    value={editPref}
                    onChange={(e) => setEditPref(e.target.value)}
                  >
                    {ENQUIRY_PREFERRED_CONTACTS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Academic level
                  <input
                    className="workspace-input"
                    list="asp-academic-levels"
                    value={editLevel}
                    onChange={(e) => setEditLevel(e.target.value)}
                    placeholder="e.g. Master's / Undergraduate"
                  />
                </label>

                <label className="management-field">
                  Follow-up reminder
                  <input
                    type="datetime-local"
                    className="workspace-input"
                    value={editFollowUp}
                    onChange={(e) => setEditFollowUp(e.target.value)}
                  />
                </label>

                <label className="management-field">
                  Linked converted order
                  <select
                    className="workspace-input"
                    value={editOrderId}
                    onChange={(e) => setEditOrderId(e.target.value)}
                  >
                    <option value="">No linked order yet</option>
                    {orderOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.order_code || o.id.slice(0, 8)} — {o.student_full_name || "Learner"} ({o.subject || "Order"})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field wide">
                  Response summary (what was sent to the prospect)
                  <textarea
                    className="workspace-input"
                    rows={3}
                    value={editResponse}
                    onChange={(e) => setEditResponse(e.target.value)}
                    placeholder="e.g. Sent written scope explanation and consultation availability via WhatsApp."
                  />
                </label>

                <label className="management-field wide">
                  Private internal notes (staff-only, audit-logged)
                  <textarea
                    className="workspace-input"
                    rows={3}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    placeholder="Internal handover notes, pricing context, integrity screening…"
                  />
                </label>
              </div>

              {selected.converted_appointment_id && (
                <p className="quiet-note" style={{ marginTop: 12, color: "var(--mint)" }}>
                  A consultation appointment is linked to this enquiry —{" "}
                  <Link href={apptHrefBase} className="text-link">
                    open Appointments →
                  </Link>
                </p>
              )}
            </form>

            <div className="modal-footer-sticky">
              {editFeedback && (
                <div
                  className={`management-feedback ${editFeedback.kind === "err" ? "is-error" : ""}`}
                >
                  {editFeedback.text}
                </div>
              )}
              <div className="modal-footer-row">
                <div>
                  {canDelete &&
                    (!confirmDelete ? (
                      <button
                        type="button"
                        className="exec-button ghost"
                        style={{ color: "var(--danger)", borderColor: "rgba(241,166,166,0.35)" }}
                        onClick={() => setConfirmDelete(true)}
                      >
                        <Trash2 size={13} /> Delete
                      </button>
                    ) : (
                      <div style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                        <button
                          type="button"
                          className="exec-button"
                          style={{ background: "#682c31", borderColor: "#f1a6a666", color: "#fde8e8" }}
                          onClick={() => void handleDelete()}
                          disabled={savingEdit}
                        >
                          Confirm delete
                        </button>
                        <button
                          type="button"
                          className="exec-button ghost"
                          onClick={() => setConfirmDelete(false)}
                        >
                          Cancel
                        </button>
                      </div>
                    ))}
                </div>
                <div style={{ display: "flex", gap: 10 }}>
                  <button
                    type="button"
                    className="exec-button ghost"
                    onClick={() => setSelectedId(null)}
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    form="enquiry-edit-form"
                    className="exec-button primary"
                    disabled={savingEdit}
                  >
                    {savingEdit ? "Saving…" : "Save changes"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Log Manual Enquiry Modal */}
      {createOpen && (
        <div
          className="workspace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Log manual enquiry"
          onClick={() => setCreateOpen(false)}
        >
          <div className="workspace-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-sticky">
              <div>
                <span className="quiet-note" style={{ color: "var(--gold)", letterSpacing: "0.14em" }}>
                  MANUAL INTAKE
                </span>
                <h2>Log an inbound enquiry</h2>
                <p className="quiet-note">
                  Record enquiries received via WhatsApp, phone call, direct email, referral, or walk-in so nothing falls through the cracks.
                </p>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
              >
                <X size={16} />
              </button>
            </div>

            <form id="enquiry-create-form" onSubmit={handleCreateSubmit} className="modal-scroll-body">
              <div className="management-fields">
                <label className="management-field">
                  Contact name *
                  <input
                    className="workspace-input"
                    required
                    minLength={2}
                    maxLength={160}
                    value={cName}
                    onChange={(e) => setCName(e.target.value)}
                    placeholder="Full name"
                  />
                </label>

                <label className="management-field">
                  Source channel
                  <select
                    className="workspace-input"
                    value={cSource}
                    onChange={(e) => setCSource(e.target.value)}
                  >
                    {ENQUIRY_SOURCES.map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Phone / WhatsApp number
                  <input
                    className="workspace-input"
                    value={cPhone}
                    onChange={(e) => setCPhone(e.target.value)}
                    placeholder="+263 7..."
                  />
                  <small>Provide either a phone/WhatsApp number or email address.</small>
                </label>

                <label className="management-field">
                  Email address
                  <input
                    type="email"
                    className="workspace-input"
                    value={cEmail}
                    onChange={(e) => setCEmail(e.target.value)}
                    placeholder="name@example.com"
                  />
                </label>

                <label className="management-field">
                  Category / topic
                  <select
                    className="workspace-input"
                    value={cCategory}
                    onChange={(e) => setCCategory(e.target.value)}
                  >
                    {ENQUIRY_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Academic level
                  <input
                    className="workspace-input"
                    list="asp-academic-levels"
                    value={cLevel}
                    onChange={(e) => setCLevel(e.target.value)}
                    placeholder="Optional"
                  />
                </label>

                <label className="management-field">
                  Preferred reply channel
                  <select
                    className="workspace-input"
                    value={cPref}
                    onChange={(e) => setCPref(e.target.value)}
                  >
                    {ENQUIRY_PREFERRED_CONTACTS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Priority
                  <select
                    className="workspace-input"
                    value={cPriority}
                    onChange={(e) => setCPriority(e.target.value)}
                  >
                    {ENQUIRY_PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Initial status
                  <select
                    className="workspace-input"
                    value={cStatus}
                    onChange={(e) => setCStatus(e.target.value)}
                  >
                    {ENQUIRY_STATUSES.filter((s) => s.value !== "spam" && s.value !== "archived").map((s) => (
                      <option key={s.value} value={s.value}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Assign to
                  <select
                    className="workspace-input"
                    value={cAssigned}
                    onChange={(e) => setCAssigned(e.target.value)}
                  >
                    <option value="">Unassigned</option>
                    {staffOptions.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.full_name || s.email} ({roleShortLabel(s.role)})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field wide">
                  Follow-up reminder (optional)
                  <input
                    type="datetime-local"
                    className="workspace-input"
                    value={cFollowUp}
                    onChange={(e) => setCFollowUp(e.target.value)}
                  />
                </label>

                <label className="management-field wide">
                  Subject *
                  <input
                    className="workspace-input"
                    required
                    minLength={2}
                    maxLength={200}
                    value={cSubject}
                    onChange={(e) => setCSubject(e.target.value)}
                    placeholder="e.g. Quote for Master's proposal coaching"
                  />
                </label>

                <label className="management-field wide">
                  Enquiry details *
                  <textarea
                    className="workspace-input"
                    rows={4}
                    required
                    minLength={5}
                    maxLength={5000}
                    value={cMessage}
                    onChange={(e) => setCMessage(e.target.value)}
                    placeholder="Summarise what support the learner or partner asked about…"
                  />
                </label>

                <label className="management-field wide">
                  Internal notes (optional)
                  <textarea
                    className="workspace-input"
                    rows={2}
                    value={cNotes}
                    onChange={(e) => setCNotes(e.target.value)}
                    placeholder="Private notes for the team…"
                  />
                </label>
              </div>
            </form>

            <div className="modal-footer-sticky">
              {createErr && <div className="management-feedback is-error">{createErr}</div>}
              <div className="modal-footer-row" style={{ justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="exec-button ghost"
                  onClick={() => setCreateOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="enquiry-create-form"
                  className="exec-button primary"
                  disabled={savingCreate}
                >
                  {savingCreate ? "Saving…" : "Save enquiry"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <datalist id="asp-academic-levels">
        {ACADEMIC_LEVEL_OPTIONS.map((lvl) => (
          <option key={lvl} value={lvl} />
        ))}
      </datalist>
    </div>
  );
}
