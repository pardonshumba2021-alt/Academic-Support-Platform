"use client";
import { useState, useMemo, useRef, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Search,
  Printer,
  Download,
  FileSpreadsheet,
  MessageCircle,
  Mail,
  X,
  Save,
  FolderOpen,
  Bell,
  UserRound,
  Building2,
  MapPin,
  Copy,
  Check,
  Loader2,
  Send,
  AlertTriangle,
  Paperclip,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { DocumentBrand } from "@/lib/documents/brand";
import { downloadCsv, downloadExcel, openPrintableDocument } from "@/lib/documents/export";
import {
  COUNTRY_DIAL_CODES,
  INSTITUTION_TYPES,
  ORDER_STATUS_OPTIONS,
  buildMailtoUrl,
  buildWhatsAppDirectUrl,
  formatReadableDate,
  formatReadableDateTime,
} from "@/lib/constants/countries";
import OrderFilesPanel from "./OrderFilesPanel";

export type OrderHubRow = {
  id: string;
  order_code: string;
  student_id: string;
  student_code?: string | null;
  student_full_name?: string | null;
  student_email?: string | null;
  student_phone_country_code?: string | null;
  student_whatsapp?: string | null;
  student_country?: string | null;
  student_city?: string | null;
  student_institution_type?: string | null;
  student_institution_name?: string | null;
  service_id?: string | null;
  service_title?: string | null;
  academic_level?: string | null;
  subject?: string | null;
  requested_support?: string | null;
  deadline?: string | null;
  referencing_style?: string | null;
  instructions?: string | null;
  delivery_notes?: string | null;
  status: string;
  assigned_to?: string | null;
  integrity_flag?: boolean | null;
  workspace_revision?: number | null;
  created_at: string;
  updated_at?: string | null;
  file_count?: number;
  deliverable_count?: number;
};

export type StaffOption = {
  id: string;
  full_name: string;
  email: string;
  role: string;
};

type DispatchRow = {
  id: string;
  event_type: string;
  channel: string;
  recipient_label: string;
  recipient_target: string;
  subject?: string | null;
  message: string;
  status: string;
  provider?: string | null;
  created_at: string;
};

type ManualLink = { label: string; target: string; status: string; url: string };

function statusBadgeTone(status: string): string {
  switch (status) {
    case "completed":
      return "green";
    case "in_progress":
    case "accepted":
    case "quoted":
      return "blue";
    case "under_review":
    case "awaiting_review":
    case "submitted":
      return "gold";
    case "paused_integrity":
    case "cancelled":
      return "red";
    default:
      return "neutral";
  }
}

export default function OrdersHub({
  rows: initialRows,
  mode,
  currentUserId,
  currentRole,
  staffOptions = [],
  brand,
  error,
}: {
  rows: OrderHubRow[];
  mode: "staff" | "student";
  currentUserId: string;
  currentRole: string;
  staffOptions?: StaffOption[];
  brand?: DocumentBrand;
  error?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<OrderHubRow[]>(initialRows);
  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [selected, setSelected] = useState<OrderHubRow | null>(null);
  const [tab, setTab] = useState<"details" | "files" | "notifications">("details");
  const [copied, setCopied] = useState("");

  // Staff edit fields
  const [editStatus, setEditStatus] = useState("");
  const [editAssignee, setEditAssignee] = useState("");
  const [editFlag, setEditFlag] = useState(false);
  const [editDeliveryNotes, setEditDeliveryNotes] = useState("");
  const [notifyOnStatus, setNotifyOnStatus] = useState(true);
  // Owner/admin contact snapshot corrections
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editDial, setEditDial] = useState("+263");
  const [editWa, setEditWa] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editInstType, setEditInstType] = useState("");
  const [editInstName, setEditInstName] = useState("");

  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{
    text: string;
    isError?: boolean;
    waLinks?: ManualLink[];
    emLinks?: ManualLink[];
  } | null>(null);

  // Per-order notification history + quick composer
  const [dispatches, setDispatches] = useState<DispatchRow[]>([]);
  const [loadingDispatches, setLoadingDispatches] = useState(false);
  const [msgAudience, setMsgAudience] = useState<"student" | "team" | "both">("student");
  const [msgSubject, setMsgSubject] = useState("");
  const [msgBody, setMsgBody] = useState("");
  const [sendingMsg, setSendingMsg] = useState(false);
  const [msgFeedback, setMsgFeedback] = useState<{
    text: string;
    isError?: boolean;
    waLinks?: ManualLink[];
    emLinks?: ManualLink[];
  } | null>(null);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const canReassignOrder = ["owner", "admin", "manager", "operations"].includes(currentRole);
  const canEditStudentSnapshot = ["owner", "admin", "manager"].includes(currentRole);
  const canEditOrder = mode === "staff" && currentRole !== "student" && currentRole !== "finance";

  const [prevInitialRows, setPrevInitialRows] = useState(initialRows);
  if (initialRows !== prevInitialRows) {
    setPrevInitialRows(initialRows);
    setRows(initialRows);
  }

  // Auto-open order if `?order=ASP-ORD-2026-0001` is passed from a notification link
  const initialOrderParam = searchParams?.get("order");
  useEffect(() => {
    if (!initialOrderParam || selected) return;
    const found = rows.find(
      (r) => r.order_code === initialOrderParam || r.id === initialOrderParam,
    );
    if (found) {
      const id = window.setTimeout(() => openOrder(found, "details"), 0);
      return () => window.clearTimeout(id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialOrderParam, rows.length]);

  const staffMap = useMemo(
    () => new Map(staffOptions.map((s) => [s.id, s])),
    [staffOptions],
  );

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (!needle) return true;
      return [
        r.order_code,
        r.student_code,
        r.student_full_name,
        r.student_email,
        r.student_whatsapp,
        r.student_country,
        r.student_city,
        r.student_institution_type,
        r.student_institution_name,
        r.subject,
        r.academic_level,
        r.service_title,
        r.status,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(needle));
    });
  }, [rows, q, statusFilter]);

  async function loadDispatches(orderId: string) {
    if (mode !== "staff") return;
    setLoadingDispatches(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("notification_dispatches")
        .select("id,event_type,channel,recipient_label,recipient_target,subject,message,status,provider,created_at")
        .eq("order_id", orderId)
        .order("created_at", { ascending: false })
        .limit(40);
      setDispatches((data || []) as DispatchRow[]);
    } finally {
      setLoadingDispatches(false);
    }
  }

  function openOrder(row: OrderHubRow, initialTab: "details" | "files" | "notifications" = "details") {
    setSelected(row);
    setTab(initialTab);
    setEditStatus(row.status);
    setEditAssignee(row.assigned_to || "");
    setEditFlag(Boolean(row.integrity_flag));
    setEditDeliveryNotes(row.delivery_notes || "");
    setEditName(row.student_full_name || "");
    setEditEmail(row.student_email || "");
    setEditDial(row.student_phone_country_code || "+263");
    setEditWa(row.student_whatsapp || "");
    setEditCountry(row.student_country || "");
    setEditCity(row.student_city || "");
    setEditInstType(row.student_institution_type || "");
    setEditInstName(row.student_institution_name || "");
    setSaveFeedback(null);
    setMsgFeedback(null);
    setMsgSubject(`Update on Order ${row.order_code}`);
    setMsgBody("");
    dialogRef.current?.showModal();
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    if (mode === "staff") {
      loadDispatches(row.id);
    }
  }

  function copyValue(val: string, key: string) {
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopied(key);
    setTimeout(() => setCopied(""), 1600);
  }

  async function saveOrderChanges(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !canEditOrder) return;
    setSaving(true);
    setSaveFeedback(null);
    try {
      const supabase = createClient();
      const payload: Record<string, unknown> = {
        status: editStatus,
        integrity_flag: editFlag,
        delivery_notes: editDeliveryNotes,
      };
      if (canReassignOrder) {
        payload.assigned_to = editAssignee;
      }
      if (canEditStudentSnapshot) {
        payload.student_full_name = editName;
        payload.student_email = editEmail;
        payload.student_phone_country_code = editDial;
        payload.student_whatsapp = editWa;
        payload.student_country = editCountry;
        payload.student_city = editCity;
        payload.student_institution_type = editInstType;
        payload.student_institution_name = editInstName;
      }

      const statusChanged = editStatus !== selected.status;
      const { data: updated, error: rpcErr } = await supabase.rpc("workspace_update_order", {
        p_order_id: selected.id,
        p_values: payload,
        p_expected_revision: selected.workspace_revision ?? null,
      });
      if (rpcErr || !updated) {
        setSaveFeedback({
          text: rpcErr?.message || "Could not save order changes.",
          isError: true,
        });
        return;
      }

      const merged: OrderHubRow = {
        ...selected,
        ...updated,
        service_title: selected.service_title,
        file_count: selected.file_count,
        deliverable_count: selected.deliverable_count,
      };
      setSelected(merged);
      setRows((prev) => prev.map((r) => (r.id === merged.id ? merged : r)));

      let waLinks: ManualLink[] = [];
      let emLinks: ManualLink[] = [];
      let notifText = "";
      if (statusChanged && notifyOnStatus) {
        const res = await fetch("/api/notifications/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType: "order_status_changed",
            orderId: merged.id,
            note: editDeliveryNotes.trim(),
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok && d.ok) {
          waLinks = (d.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent");
          emLinks = (d.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent");
          notifText = " Student notification logged.";
          loadDispatches(merged.id);
        }
      }

      setSaveFeedback({
        text: `Order ${merged.order_code} updated (Revision ${merged.workspace_revision}).${notifText}`,
        waLinks,
        emLinks,
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function sendManualOrderNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !msgBody.trim()) return;
    setSendingMsg(true);
    setMsgFeedback(null);
    try {
      const res = await fetch("/api/notifications/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: "manual_message",
          orderId: selected.id,
          audience: msgAudience,
          subject: msgSubject.trim() || `Update on Order ${selected.order_code}`,
          note: msgBody.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setMsgFeedback({ text: data.error || "Failed to send notification.", isError: true });
      } else {
        const s = data.summary;
        const bits: string[] = [];
        if (s?.inAppCount) bits.push(`${s.inAppCount} in-app`);
        if (s?.whatsapp?.sent) bits.push(`${s.whatsapp.sent} WhatsApp auto-sent`);
        if (s?.email?.sent) bits.push(`${s.email.sent} email auto-sent`);
        if (s?.whatsapp?.queuedManual || s?.email?.queuedManual) {
          bits.push("1-click WhatsApp/Email links ready below");
        }
        setMsgFeedback({
          text: `Notification processed (${bits.join(" · ") || "saved"}).`,
          waLinks: (data.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent"),
          emLinks: (data.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent"),
        });
        setMsgBody("");
        loadDispatches(selected.id);
      }
    } finally {
      setSendingMsg(false);
    }
  }

  async function markManualSent(dispatchId: string) {
    const supabase = createClient();
    await supabase.rpc("mark_dispatch_sent_manual", { p_dispatch_id: dispatchId });
    setDispatches((prev) =>
      prev.map((d) => (d.id === dispatchId ? { ...d, status: "sent" } : d)),
    );
  }

  // Export helpers
  const exportHeaders = [
    "Order ID",
    "Student ID",
    "Student Full Name",
    "Email",
    "WhatsApp",
    "Country",
    "City",
    "Institution Type",
    "Institution Name",
    "Service",
    "Academic Level",
    "Subject / Topic",
    "Status",
    "Deadline",
    "Files",
    "Created At",
  ];

  const toExportRow = (r: OrderHubRow) => [
    r.order_code,
    r.student_code || "",
    r.student_full_name || "",
    r.student_email || "",
    r.student_whatsapp || "",
    r.student_country || "",
    r.student_city || "",
    r.student_institution_type || "",
    r.student_institution_name || "",
    r.service_title || "",
    r.academic_level || "",
    r.subject || "",
    r.status,
    r.deadline || "",
    r.file_count ?? 0,
    formatReadableDateTime(r.created_at),
  ];

  function printRegisterPdf() {
    openPrintableDocument({
      filename: mode === "staff" ? "asp-orders-register" : "my-asp-orders",
      badge: mode === "staff" ? "OPERATIONS · ORDERS REGISTER" : "STUDENT PORTAL · MY ORDERS",
      title: mode === "staff" ? "Orders & Student Contact Register" : "My Academic Support Orders",
      subtitle: `${filtered.length} order record(s) exported`,
      brand,
      tables: [
        {
          headers: [
            "Order ID",
            "Student ID",
            "Full Name",
            "WhatsApp / Email",
            "Institution & Location",
            "Subject",
            "Status",
            "Deadline",
          ],
          rows: filtered.map((r) => [
            r.order_code,
            r.student_code || "—",
            r.student_full_name || "—",
            [r.student_whatsapp, r.student_email].filter(Boolean).join(" / ") || "—",
            [
              r.student_institution_name,
              r.student_institution_type,
              [r.student_city, r.student_country].filter(Boolean).join(", "),
            ]
              .filter(Boolean)
              .join(" · ") || "—",
            r.subject || "—",
            r.status.replace(/_/g, " "),
            formatReadableDate(r.deadline),
          ]),
        },
      ],
    });
  }

  function printSingleOrderPdf(r: OrderHubRow) {
    const assignee = r.assigned_to ? staffMap.get(r.assigned_to) : null;
    openPrintableDocument({
      filename: `order-${r.order_code}`,
      badge: "ACADEMIC SUPPORT ORDER SHEET",
      title: r.subject || "Learning Support Order",
      subtitle: `${r.service_title || "Academic Support"} · ${r.academic_level || "General"}`,
      documentNo: r.order_code,
      status: r.status.replace(/_/g, " ").toUpperCase(),
      issuedAt: formatReadableDateTime(r.created_at),
      brand,
      meta: [
        { label: "Order ID", value: r.order_code },
        { label: "Student ID", value: r.student_code || "—" },
        { label: "Student Full Name", value: r.student_full_name || "—" },
        { label: "Email Address", value: r.student_email || "—" },
        { label: "WhatsApp Number", value: r.student_whatsapp || "—" },
        { label: "Country", value: r.student_country || "—" },
        { label: "City", value: r.student_city || "—" },
        { label: "Institution Type", value: r.student_institution_type || "—" },
        { label: "University / College / School", value: r.student_institution_name || "—" },
        { label: "Target Deadline", value: formatReadableDate(r.deadline) },
        { label: "Referencing Style", value: r.referencing_style || "—" },
        { label: "Assigned Staff", value: assignee ? `${assignee.full_name} (${assignee.role})` : "Unassigned" },
      ],
      notes: [
        r.requested_support ? `Requested Support: ${r.requested_support}` : "",
        r.instructions ? `Instructions / Learning Goals: ${r.instructions}` : "",
        r.delivery_notes ? `Delivery Notes: ${r.delivery_notes}` : "",
      ].filter(Boolean),
    });
  }

  const totalDeliverables = rows.reduce((s, r) => s + (r.deliverable_count || 0), 0);

  return (
    <>
      {error && (
        <div className="error-note" role="alert" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {/* Quick KPI Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div className="panel" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1 }}>TOTAL ORDERS</div>
          <div style={{ fontSize: 24, fontFamily: "Georgia, serif", marginTop: 4 }}>{rows.length}</div>
        </div>
        <div className="panel" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1 }}>ACTIVE / OPEN</div>
          <div style={{ fontSize: 24, fontFamily: "Georgia, serif", color: "var(--gold)", marginTop: 4 }}>
            {rows.filter((r) => !["completed", "cancelled"].includes(r.status)).length}
          </div>
        </div>
        <div className="panel" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1 }}>COMPLETED</div>
          <div style={{ fontSize: 24, fontFamily: "Georgia, serif", color: "var(--mint)", marginTop: 4 }}>
            {rows.filter((r) => r.status === "completed").length}
          </div>
        </div>
        <div className="panel" style={{ padding: "14px 16px" }}>
          <div style={{ fontSize: 10, color: "var(--muted)", letterSpacing: 1 }}>COMPLETED FILES</div>
          <div style={{ fontSize: 24, fontFamily: "Georgia, serif", marginTop: 4 }}>{totalDeliverables}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="module-toolbar" style={{ flexWrap: "wrap" }}>
        <div style={{ position: "relative", flex: "1 1 240px", maxWidth: 380 }}>
          <Search
            size={14}
            style={{
              position: "absolute",
              left: 11,
              top: "50%",
              transform: "translateY(-50%)",
              color: "var(--dim)",
            }}
          />
          <input
            className="workspace-input"
            style={{ paddingLeft: 34, maxWidth: "100%" }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search ASP Order ID, Student ID, name, WhatsApp, university, subject…"
            aria-label="Search orders"
          />
        </div>
        <select
          className="workspace-input"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
        >
          <option value="all">All statuses</option>
          {ORDER_STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="table-count">
          {filtered.length} of {rows.length} order{rows.length === 1 ? "" : "s"}
        </span>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          <button type="button" className="exec-button ghost" onClick={printRegisterPdf}>
            <Printer size={13} /> Print / PDF
          </button>
          <button
            type="button"
            className="exec-button ghost"
            onClick={() => downloadCsv("asp-orders-register", exportHeaders, filtered.map(toExportRow))}
          >
            <Download size={13} /> CSV
          </button>
          <button
            type="button"
            className="exec-button ghost"
            onClick={() =>
              downloadExcel(
                "asp-orders-register",
                "Orders Register",
                exportHeaders,
                filtered.map(toExportRow),
                brand,
                `${filtered.length} orders exported`,
              )
            }
          >
            <FileSpreadsheet size={13} /> Excel
          </button>
        </div>
      </div>

      {/* Main Orders Table */}
      <div className="panel" style={{ overflowX: "auto" }}>
        <table className="exec-table" style={{ minWidth: mode === "staff" ? 1020 : 760 }}>
          <thead>
            <tr>
              <th>ORDER ID</th>
              <th>STUDENT ID &amp; NAME</th>
              {mode === "staff" && <th>INSTITUTION &amp; LOCATION</th>}
              {mode === "staff" && <th>WHATSAPP &amp; EMAIL</th>}
              <th>SUBJECT &amp; DEADLINE</th>
              <th>FILES</th>
              <th>STATUS</th>
              <th>ACTIONS</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={mode === "staff" ? 8 : 6} style={{ textAlign: "center", padding: 34, color: "var(--muted)" }}>
                  {rows.length === 0
                    ? mode === "student"
                      ? "You haven't submitted any orders yet. Click 'New order' in the sidebar to start."
                      : "No orders recorded yet."
                    : "No orders match your search or status filter."}
                </td>
              </tr>
            ) : (
              filtered.map((r) => {
                const waUrl = buildWhatsAppDirectUrl(
                  r.student_whatsapp,
                  `Hello ${r.student_full_name || "Student"}, reaching out from Academic Support Platform regarding Order ${r.order_code} (${r.subject || "your request"}).`,
                );
                const mailUrl = buildMailtoUrl(
                  r.student_email,
                  `Order ${r.order_code} — ${r.subject || "Academic Support Platform"}`,
                  `Hello ${r.student_full_name || "Student"},\n\nRegarding your order ${r.order_code} (${r.student_code || ""}):\n\n`,
                );
                const loc = [r.student_city, r.student_country].filter(Boolean).join(", ");
                return (
                  <tr key={r.id}>
                    <td>
                      <strong
                        style={{
                          fontFamily: "monospace",
                          fontSize: 12,
                          color: "var(--mint)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {r.order_code}
                      </strong>
                      <div className="quiet-note" style={{ marginTop: 3, whiteSpace: "nowrap" }}>
                        {formatReadableDateTime(r.created_at)}
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          fontFamily: "monospace",
                          fontSize: 11,
                          color: "var(--gold)",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {r.student_code || "Pending ID"}
                      </div>
                      <strong style={{ fontSize: 12.5, color: "var(--ink)", display: "block", marginTop: 2 }}>
                        {r.student_full_name || "—"}
                      </strong>
                    </td>
                    {mode === "staff" && (
                      <td style={{ maxWidth: 220 }}>
                        <div style={{ fontSize: 12, color: "var(--ink)" }}>
                          {r.student_institution_name || (
                            <span style={{ color: "var(--dim)" }}>Institution not supplied</span>
                          )}
                        </div>
                        {r.student_institution_type && (
                          <div className="quiet-note">{r.student_institution_type}</div>
                        )}
                        <div className="quiet-note" style={{ marginTop: 2 }}>
                          {loc || "Location not supplied"}
                        </div>
                      </td>
                    )}
                    {mode === "staff" && (
                      <td>
                        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          {r.student_whatsapp ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                color: "#4ade80",
                                fontSize: 11.5,
                                whiteSpace: "nowrap",
                              }}
                              title="Message student on WhatsApp"
                            >
                              <MessageCircle size={12} /> {r.student_whatsapp}
                            </a>
                          ) : (
                            <span className="quiet-note">No WhatsApp saved</span>
                          )}
                          {r.student_email ? (
                            <a
                              href={mailUrl}
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 5,
                                color: "#a8c7e0",
                                fontSize: 11,
                                wordBreak: "break-all",
                              }}
                              title="Email student"
                            >
                              <Mail size={12} /> {r.student_email}
                            </a>
                          ) : (
                            <span className="quiet-note">No email</span>
                          )}
                        </div>
                      </td>
                    )}
                    <td style={{ maxWidth: 210 }}>
                      <strong style={{ fontSize: 12.5, color: "var(--ink)" }}>
                        {r.subject || "Learning request"}
                      </strong>
                      <div className="quiet-note" style={{ marginTop: 2 }}>
                        {[r.service_title, r.academic_level].filter(Boolean).join(" · ")}
                      </div>
                      <div className="quiet-note" style={{ marginTop: 2 }}>
                        Due: {formatReadableDate(r.deadline)}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="exec-button ghost"
                        style={{ padding: "5px 9px", fontSize: 11 }}
                        onClick={() => openOrder(r, "files")}
                      >
                        <Paperclip size={12} /> {r.file_count ?? 0}
                        {(r.deliverable_count ?? 0) > 0 && (
                          <span style={{ color: "var(--mint)", marginLeft: 2 }}>
                            ({r.deliverable_count} ready)
                          </span>
                        )}
                      </button>
                    </td>
                    <td>
                      <span className={`badge ${statusBadgeTone(r.status)}`}>
                        {r.status.replace(/_/g, " ")}
                      </span>
                      {r.integrity_flag && (
                        <div style={{ marginTop: 4 }}>
                          <span className="badge red">
                            <AlertTriangle size={10} /> Integrity flag
                          </span>
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <button
                          type="button"
                          className="exec-button primary"
                          style={{ padding: "6px 10px", fontSize: 11 }}
                          onClick={() => openOrder(r, "details")}
                        >
                          <FolderOpen size={12} /> Open
                        </button>
                        <button
                          type="button"
                          className="exec-button ghost"
                          style={{ padding: "6px 9px", fontSize: 11 }}
                          onClick={() => printSingleOrderPdf(r)}
                        >
                          <Printer size={12} /> PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Responsive 3-Part Order Workspace Modal (Pinned Header + Scroll Body + Pinned Footer) */}
      <dialog
        ref={dialogRef}
        className="detail-dialog management-dialog"
        style={{ width: "min(880px, calc(100vw - 20px))" }}
        aria-label={selected ? `Order ${selected.order_code}` : "Order details"}
        onClick={(e) => {
          if (e.target === dialogRef.current && !saving && !sendingMsg) {
            dialogRef.current?.close();
          }
        }}
      >
        {selected && (
          <>
            <div className="modal-header-sticky">
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 7 }}>
                  <span
                    className="badge green"
                    style={{ fontFamily: "monospace", letterSpacing: 0.4 }}
                  >
                    {selected.order_code}
                  </span>
                  <span
                    className="badge gold"
                    style={{ fontFamily: "monospace", letterSpacing: 0.4 }}
                  >
                    {selected.student_code || "ASP-STU"}
                  </span>
                  <span className={`badge ${statusBadgeTone(selected.status)}`}>
                    {selected.status.replace(/_/g, " ")}
                  </span>
                </div>
                <h2 style={{ marginTop: 6 }}>
                  {selected.subject || "Learning request"} — {selected.student_full_name || "Student"}
                </h2>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
                  <button
                    type="button"
                    className={`exec-button ${tab === "details" ? "primary" : "ghost"}`}
                    style={{ padding: "5px 11px", fontSize: 11 }}
                    onClick={() => setTab("details")}
                  >
                    <UserRound size={12} /> Profile &amp; Order
                  </button>
                  <button
                    type="button"
                    className={`exec-button ${tab === "files" ? "primary" : "ghost"}`}
                    style={{ padding: "5px 11px", fontSize: 11 }}
                    onClick={() => setTab("files")}
                  >
                    <Paperclip size={12} /> Files &amp; Work ({selected.file_count ?? 0})
                  </button>
                  {mode === "staff" && (
                    <button
                      type="button"
                      className={`exec-button ${tab === "notifications" ? "primary" : "ghost"}`}
                      style={{ padding: "5px 11px", fontSize: 11 }}
                      onClick={() => {
                        setTab("notifications");
                        loadDispatches(selected.id);
                      }}
                    >
                      <Bell size={12} /> Notify &amp; Log
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="Close order modal"
                onClick={() => dialogRef.current?.close()}
              >
                <X size={20} />
              </button>
            </div>

            <div ref={bodyRef} className="modal-scroll-body">
              {tab === "details" && (
                <div style={{ display: "grid", gap: 18 }}>
                  {/* Quick Direct Contact Strip */}
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 8,
                      paddingBottom: 14,
                      borderBottom: "1px solid var(--stroke)",
                    }}
                  >
                    {selected.student_whatsapp && (
                      <a
                        href={buildWhatsAppDirectUrl(
                          selected.student_whatsapp,
                          `Hello ${selected.student_full_name || "Student"}, this is Academic Support Platform regarding your order ${selected.order_code} (${selected.student_code || ""}).`,
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          background: "#25D366",
                          color: "#062111",
                          fontWeight: 700,
                          fontSize: 11.5,
                          padding: "7px 13px",
                          borderRadius: 999,
                        }}
                      >
                        <MessageCircle size={13} /> WhatsApp {selected.student_whatsapp}
                      </a>
                    )}
                    {selected.student_email && (
                      <a
                        href={buildMailtoUrl(
                          selected.student_email,
                          `Order ${selected.order_code} — ${selected.subject || "Update"}`,
                          `Hello ${selected.student_full_name || "Student"},\n\nRegarding Order ${selected.order_code} (${selected.student_code || ""}):\n\n`,
                        )}
                        className="exec-button ghost"
                      >
                        <Mail size={13} /> Email {selected.student_email}
                      </a>
                    )}
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => copyValue(selected.order_code, "ord")}
                    >
                      {copied === "ord" ? <Check size={13} /> : <Copy size={13} />}
                      {copied === "ord" ? "Copied Order ID" : "Copy Order ID"}
                    </button>
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => printSingleOrderPdf(selected)}
                    >
                      <Printer size={13} /> Print / PDF Sheet
                    </button>
                  </div>

                  {/* Student & Institution Cards */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))",
                      gap: 12,
                    }}
                  >
                    <div
                      style={{
                        background: "#101924",
                        border: "1px solid var(--stroke)",
                        borderRadius: 9,
                        padding: 14,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--gold)",
                          letterSpacing: 1,
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          marginBottom: 8,
                        }}
                      >
                        <UserRound size={12} /> STUDENT IDENTITY &amp; CONTACT
                      </div>
                      <dl style={{ margin: 0, display: "grid", gap: 6, fontSize: 12 }}>
                        <div>
                          <dt className="quiet-note">ASP Student ID</dt>
                          <dd style={{ margin: 0, fontFamily: "monospace", color: "var(--gold)" }}>
                            {selected.student_code || "—"}
                          </dd>
                        </div>
                        <div>
                          <dt className="quiet-note">Full Name</dt>
                          <dd style={{ margin: 0, fontWeight: 600 }}>{selected.student_full_name || "—"}</dd>
                        </div>
                        <div>
                          <dt className="quiet-note">WhatsApp (with country code)</dt>
                          <dd style={{ margin: 0 }}>{selected.student_whatsapp || "Not supplied"}</dd>
                        </div>
                        <div>
                          <dt className="quiet-note">Email Address</dt>
                          <dd style={{ margin: 0, wordBreak: "break-all" }}>
                            {selected.student_email || "Not supplied"}
                          </dd>
                        </div>
                      </dl>
                    </div>

                    <div
                      style={{
                        background: "#101924",
                        border: "1px solid var(--stroke)",
                        borderRadius: 9,
                        padding: 14,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--mint)",
                          letterSpacing: 1,
                          display: "flex",
                          alignItems: "center",
                          gap: 5,
                          marginBottom: 8,
                        }}
                      >
                        <Building2 size={12} /> INSTITUTION &amp; LOCATION
                      </div>
                      <dl style={{ margin: 0, display: "grid", gap: 6, fontSize: 12 }}>
                        <div>
                          <dt className="quiet-note">Institution Type</dt>
                          <dd style={{ margin: 0 }}>{selected.student_institution_type || "Not supplied"}</dd>
                        </div>
                        <div>
                          <dt className="quiet-note">University / College / School</dt>
                          <dd style={{ margin: 0, fontWeight: 600 }}>
                            {selected.student_institution_name || "Not supplied"}
                          </dd>
                        </div>
                        <div>
                          <dt className="quiet-note">
                            <MapPin size={10} style={{ display: "inline", marginRight: 3 }} />
                            City / Town
                          </dt>
                          <dd style={{ margin: 0 }}>{selected.student_city || "Not supplied"}</dd>
                        </div>
                        <div>
                          <dt className="quiet-note">Country</dt>
                          <dd style={{ margin: 0 }}>{selected.student_country || "Not supplied"}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  {/* Order Scope */}
                  <dl className="management-readonly-grid">
                    <div>
                      <dt>Service</dt>
                      <dd>{selected.service_title || "—"}</dd>
                    </div>
                    <div>
                      <dt>Academic Level</dt>
                      <dd>{selected.academic_level || "—"}</dd>
                    </div>
                    <div>
                      <dt>Target Deadline</dt>
                      <dd>{formatReadableDate(selected.deadline)}</dd>
                    </div>
                    <div>
                      <dt>Referencing Style</dt>
                      <dd>{selected.referencing_style || "—"}</dd>
                    </div>
                    <div>
                      <dt>Created At</dt>
                      <dd>{formatReadableDateTime(selected.created_at)}</dd>
                    </div>
                    <div>
                      <dt>Internal UUID (audit ref)</dt>
                      <dd style={{ fontFamily: "monospace", fontSize: 10.5, color: "var(--dim)" }}>
                        {selected.id}
                      </dd>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <dt>Requested Support</dt>
                      <dd>{selected.requested_support || "—"}</dd>
                    </div>
                    <div style={{ gridColumn: "1 / -1" }}>
                      <dt>Learning Goals &amp; Instructions</dt>
                      <dd style={{ whiteSpace: "pre-wrap" }}>{selected.instructions || "—"}</dd>
                    </div>
                    {!canEditOrder && selected.delivery_notes && (
                      <div style={{ gridColumn: "1 / -1" }}>
                        <dt>Staff Delivery Notes</dt>
                        <dd style={{ whiteSpace: "pre-wrap", color: "var(--mint)" }}>
                          {selected.delivery_notes}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {/* Staff Editable Workflow Form */}
                  {canEditOrder && (
                    <form
                      id="order-update-form"
                      onSubmit={saveOrderChanges}
                      style={{
                        borderTop: "1px solid var(--stroke)",
                        paddingTop: 16,
                        display: "grid",
                        gap: 14,
                      }}
                    >
                      <h3 style={{ margin: 0, fontSize: 14, fontFamily: "Georgia, serif" }}>
                        Staff Workflow &amp; Delivery Controls
                      </h3>
                      <div className="management-fields">
                        <label className="management-field">
                          <span>Order status</span>
                          <select
                            className="workspace-input"
                            value={editStatus}
                            disabled={saving}
                            onChange={(e) => setEditStatus(e.target.value)}
                          >
                            {ORDER_STATUS_OPTIONS.map((o) => (
                              <option key={o.value} value={o.value}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {canReassignOrder && (
                          <label className="management-field">
                            <span>Assigned tutor / specialist</span>
                            <select
                              className="workspace-input"
                              value={editAssignee}
                              disabled={saving}
                              onChange={(e) => setEditAssignee(e.target.value)}
                            >
                              <option value="">— Unassigned —</option>
                              {staffOptions.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.full_name} ({s.role})
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                        <label className="management-field wide">
                          <span>Delivery / progress notes (visible on order sheet)</span>
                          <textarea
                            className="workspace-input"
                            rows={2}
                            value={editDeliveryNotes}
                            disabled={saving}
                            placeholder="e.g. Draft chapter reviewed; completed feedback document uploaded under Files."
                            onChange={(e) => setEditDeliveryNotes(e.target.value)}
                          />
                        </label>
                        <label className="management-field">
                          <span className="management-check">
                            <input
                              type="checkbox"
                              checked={editFlag}
                              disabled={saving}
                              onChange={(e) => setEditFlag(e.target.checked)}
                            />
                            Flag for academic integrity review
                          </span>
                        </label>
                        <label className="management-field">
                          <span className="management-check">
                            <input
                              type="checkbox"
                              checked={notifyOnStatus}
                              disabled={saving}
                              onChange={(e) => setNotifyOnStatus(e.target.checked)}
                            />
                            Notify student if status changes
                          </span>
                        </label>
                      </div>

                      {canEditStudentSnapshot && (
                        <details
                          style={{
                            border: "1px solid var(--stroke)",
                            borderRadius: 8,
                            padding: "10px 14px",
                            background: "#101823",
                          }}
                        >
                          <summary style={{ cursor: "pointer", fontSize: 12, color: "var(--muted)" }}>
                            Edit / complete student contact &amp; institution snapshot (Owner/Admin)
                          </summary>
                          <div className="management-fields" style={{ marginTop: 12 }}>
                            <label className="management-field">
                              <span>Full name</span>
                              <input
                                className="workspace-input"
                                value={editName}
                                onChange={(e) => setEditName(e.target.value)}
                              />
                            </label>
                            <label className="management-field">
                              <span>Email</span>
                              <input
                                type="email"
                                className="workspace-input"
                                value={editEmail}
                                onChange={(e) => setEditEmail(e.target.value)}
                              />
                            </label>
                            <label className="management-field">
                              <span>Country dial code</span>
                              <select
                                className="workspace-input"
                                value={editDial}
                                onChange={(e) => setEditDial(e.target.value)}
                              >
                                {COUNTRY_DIAL_CODES.map((c) => (
                                  <option key={`${c.iso}-${c.dial}`} value={c.dial}>
                                    {c.country} ({c.dial})
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="management-field">
                              <span>WhatsApp phone number</span>
                              <input
                                className="workspace-input"
                                value={editWa}
                                placeholder="+263771234567"
                                onChange={(e) => setEditWa(e.target.value)}
                              />
                            </label>
                            <label className="management-field">
                              <span>Country</span>
                              <input
                                className="workspace-input"
                                value={editCountry}
                                onChange={(e) => setEditCountry(e.target.value)}
                              />
                            </label>
                            <label className="management-field">
                              <span>City / town</span>
                              <input
                                className="workspace-input"
                                value={editCity}
                                onChange={(e) => setEditCity(e.target.value)}
                              />
                            </label>
                            <label className="management-field">
                              <span>Institution type</span>
                              <select
                                className="workspace-input"
                                value={editInstType}
                                onChange={(e) => setEditInstType(e.target.value)}
                              >
                                <option value="">— Select —</option>
                                {INSTITUTION_TYPES.map((t) => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="management-field">
                              <span>University / College / School / Institution</span>
                              <input
                                className="workspace-input"
                                value={editInstName}
                                onChange={(e) => setEditInstName(e.target.value)}
                              />
                            </label>
                          </div>
                        </details>
                      )}
                    </form>
                  )}
                </div>
              )}

              {tab === "files" && (
                <OrderFilesPanel
                  orderId={selected.id}
                  orderCode={selected.order_code}
                  mode={mode}
                  currentUserId={currentUserId}
                  currentRole={currentRole}
                  onFilesChanged={(count) => {
                    setSelected((cur) => (cur ? { ...cur, file_count: count } : cur));
                    setRows((prev) =>
                      prev.map((r) => (r.id === selected.id ? { ...r, file_count: count } : r)),
                    );
                  }}
                />
              )}

              {tab === "notifications" && mode === "staff" && (
                <div style={{ display: "grid", gap: 18 }}>
                  <form
                    onSubmit={sendManualOrderNotification}
                    style={{
                      background: "#101823",
                      border: "1px solid var(--stroke)",
                      borderRadius: 10,
                      padding: 15,
                      display: "grid",
                      gap: 12,
                    }}
                  >
                    <strong style={{ fontSize: 13 }}>
                      Send WhatsApp + Email + In-App Notification for {selected.order_code}
                    </strong>
                    <div className="management-fields" style={{ gap: 10 }}>
                      <label className="management-field">
                        <span>Send to</span>
                        <select
                          className="workspace-input"
                          value={msgAudience}
                          onChange={(e) => setMsgAudience(e.target.value as any)}
                        >
                          <option value="student">
                            Student ({selected.student_full_name || "Student"})
                          </option>
                          <option value="team">ALL Team WhatsApp numbers &amp; emails</option>
                          <option value="both">Both Student &amp; All Team</option>
                        </select>
                      </label>
                      <label className="management-field">
                        <span>Subject / heading</span>
                        <input
                          className="workspace-input"
                          value={msgSubject}
                          onChange={(e) => setMsgSubject(e.target.value)}
                        />
                      </label>
                      <label className="management-field wide">
                        <span>Message *</span>
                        <textarea
                          className="workspace-input"
                          rows={3}
                          required
                          value={msgBody}
                          placeholder="e.g. Your completed work is uploaded and ready to download in your ASP portal!"
                          onChange={(e) => setMsgBody(e.target.value)}
                        />
                      </label>
                    </div>
                    <div>
                      <button type="submit" className="exec-button primary" disabled={sendingMsg}>
                        {sendingMsg ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                        Send notification
                      </button>
                    </div>
                    {msgFeedback && (
                      <div
                        className={`management-feedback${msgFeedback.isError ? " is-error" : ""}`}
                        style={{ display: "grid", gap: 8 }}
                      >
                        <span>{msgFeedback.text}</span>
                        <QuickLinksRow waLinks={msgFeedback.waLinks} emLinks={msgFeedback.emLinks} />
                      </div>
                    )}
                  </form>

                  <div>
                    <h4 style={{ margin: "0 0 8px", fontSize: 12, color: "var(--muted)", letterSpacing: 1 }}>
                      DISPATCH HISTORY ({dispatches.length})
                    </h4>
                    {loadingDispatches ? (
                      <p className="quiet-note">Loading notification history…</p>
                    ) : dispatches.length === 0 ? (
                      <p className="quiet-note">No external dispatches logged for this order yet.</p>
                    ) : (
                      <div style={{ display: "grid", gap: 8 }}>
                        {dispatches.map((d) => {
                          const waUrl =
                            d.channel === "whatsapp"
                              ? buildWhatsAppDirectUrl(d.recipient_target, d.message)
                              : "";
                          const emUrl =
                            d.channel === "email"
                              ? buildMailtoUrl(
                                  d.recipient_target,
                                  d.subject || `Order ${selected.order_code}`,
                                  d.message,
                                )
                              : "";
                          return (
                            <div
                              key={d.id}
                              style={{
                                padding: "10px 12px",
                                borderRadius: 8,
                                border: "1px solid var(--stroke)",
                                background: "#111a25",
                                display: "flex",
                                flexWrap: "wrap",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 10,
                                fontSize: 11.5,
                              }}
                            >
                              <div style={{ minWidth: 0, flex: "1 1 240px" }}>
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                                  <span className={`badge ${d.channel === "whatsapp" ? "green" : "blue"}`}>
                                    {d.channel.toUpperCase()}
                                  </span>
                                  <strong>{d.recipient_label || d.recipient_target}</strong>
                                  <span className="quiet-note">({d.recipient_target})</span>
                                  <span
                                    className={`badge ${
                                      d.status === "sent"
                                        ? "green"
                                        : d.status === "failed"
                                          ? "red"
                                          : "gold"
                                    }`}
                                  >
                                    {d.status === "queued_manual" ? "ready to send" : d.status}
                                  </span>
                                </div>
                                <div className="quiet-note" style={{ marginTop: 3 }}>
                                  {d.event_type.replace(/_/g, " ")} · {formatReadableDateTime(d.created_at)}
                                </div>
                              </div>
                              <div style={{ display: "flex", gap: 6 }}>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => {
                                      if (d.status !== "sent") markManualSent(d.id);
                                    }}
                                    className="exec-button ghost"
                                    style={{ fontSize: 11, padding: "5px 9px", color: "#4ade80" }}
                                  >
                                    <MessageCircle size={12} /> Open WhatsApp
                                  </a>
                                )}
                                {emUrl && (
                                  <a
                                    href={emUrl}
                                    onClick={() => {
                                      if (d.status !== "sent") markManualSent(d.id);
                                    }}
                                    className="exec-button ghost"
                                    style={{ fontSize: 11, padding: "5px 9px" }}
                                  >
                                    <Mail size={12} /> Open Email
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-footer-sticky">
              {saveFeedback && tab === "details" && (
                <div
                  role={saveFeedback.isError ? "alert" : "status"}
                  className={`management-feedback${saveFeedback.isError ? " is-error" : ""}`}
                  style={{ display: "grid", gap: 8 }}
                >
                  <span>{saveFeedback.text}</span>
                  <QuickLinksRow waLinks={saveFeedback.waLinks} emLinks={saveFeedback.emLinks} />
                </div>
              )}
              <div className="modal-footer-row">
                <button
                  type="button"
                  className="exec-button ghost"
                  disabled={saving}
                  onClick={() => dialogRef.current?.close()}
                >
                  Close
                </button>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {tab === "details" && (
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => setTab("files")}
                    >
                      <Paperclip size={13} /> Upload / Download Files
                    </button>
                  )}
                  {tab === "details" && canEditOrder && (
                    <button
                      type="submit"
                      form="order-update-form"
                      className="exec-button primary"
                      disabled={saving}
                    >
                      {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                      {saving ? "Saving…" : "Save order changes"}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}

function QuickLinksRow({
  waLinks,
  emLinks,
}: {
  waLinks?: ManualLink[];
  emLinks?: ManualLink[];
}) {
  if ((!waLinks || waLinks.length === 0) && (!emLinks || emLinks.length === 0)) return null;
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
      {waLinks?.map((l) => (
        <a
          key={`wa-${l.target}`}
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
            padding: "5px 10px",
            borderRadius: 999,
          }}
        >
          <MessageCircle size={12} /> Send WhatsApp · {l.label}
        </a>
      ))}
      {emLinks?.map((l) => (
        <a
          key={`em-${l.target}`}
          href={l.url}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 5,
            background: "#1c2d40",
            color: "#d9e9f7",
            border: "1px solid #3c5670",
            fontWeight: 600,
            fontSize: 11,
            padding: "5px 10px",
            borderRadius: 999,
          }}
        >
          <Mail size={12} /> Send Email · {l.label}
        </a>
      ))}
    </div>
  );
}
