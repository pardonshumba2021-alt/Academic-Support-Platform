"use client";
import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  MessageCircle,
  Mail,
  CheckCheck,
  Trash2,
  Save,
  Send,
  ArrowUpRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Smartphone,
  Settings2,
  Receipt,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  buildMailtoUrl,
  buildWhatsAppDirectUrl,
  formatReadableDateTime,
} from "@/lib/constants/countries";
import type { ProviderStatus } from "@/lib/notifications/dispatcher";
import StaffPaymentProofsPanel from "@/components/payments/StaffPaymentProofsPanel";
import type { PaymentSubmissionRow } from "@/components/payments/StudentPaymentProofPanel";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    out[i] = rawData.charCodeAt(i);
  }
  return out;
}

type InAppItem = {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  action_url?: string | null;
  created_at: string;
};

type DispatchLogItem = {
  id: string;
  event_type: string;
  order_code?: string | null;
  channel: string;
  recipient_label?: string | null;
  recipient_target: string;
  subject?: string | null;
  message: string;
  status: string;
  provider?: string | null;
  provider_response?: string | null;
  created_at: string;
};

type PersonOption = {
  id: string;
  student_code?: string | null;
  full_name: string;
  email: string;
  whatsapp_number?: string | null;
  role: string;
};

type ManualLink = { label: string; target: string; status: string; url: string };

export default function NotificationsCentre({
  mode,
  initialInbox,
  initialDispatches = [],
  initialPayments = [],
  canReviewPayments = false,
  initialSettings,
  initialRevision = 0,
  providerStatus,
  people = [],
  canEditConfig = false,
}: {
  mode: "staff" | "student";
  initialInbox: InAppItem[];
  initialDispatches?: DispatchLogItem[];
  initialPayments?: PaymentSubmissionRow[];
  canReviewPayments?: boolean;
  initialSettings?: Record<string, any>;
  initialRevision?: number;
  providerStatus?: ProviderStatus;
  people?: PersonOption[];
  canEditConfig?: boolean;
}) {
  const pendingPayments = initialPayments.filter(
    (p) => p.status === "submitted" || p.status === "under_review",
  ).length;
  const [tab, setTab] = useState<"inbox" | "dispatches" | "payments" | "channels" | "compose">(
    mode === "staff" && canReviewPayments && pendingPayments > 0
      ? "payments"
      : mode === "staff" && initialDispatches.some((d) => d.status === "queued_manual")
        ? "dispatches"
        : "inbox",
  );
  const [inbox, setInbox] = useState<InAppItem[]>(initialInbox);
  const [dispatches, setDispatches] = useState<DispatchLogItem[]>(initialDispatches);
  const [channelFilter, setChannelFilter] = useState<"all" | "whatsapp" | "email">("all");

  // Team alert settings
  const [waNumbers, setWaNumbers] = useState(
    String(initialSettings?.team_whatsapp_numbers || ""),
  );
  const [emails, setEmails] = useState(String(initialSettings?.team_emails || ""));
  const [onNewOrder, setOnNewOrder] = useState(
    initialSettings?.notify_team_on_new_order !== false,
  );
  const [onStudentUpload, setOnStudentUpload] = useState(
    initialSettings?.notify_team_on_student_upload !== false,
  );
  const [onPaymentSubmitted, setOnPaymentSubmitted] = useState(
    initialSettings?.notify_team_on_payment_submitted !== false,
  );
  const [onDeliverable, setOnDeliverable] = useState(
    initialSettings?.notify_student_on_deliverable !== false,
  );
  const [onStatus, setOnStatus] = useState(
    initialSettings?.notify_student_on_status_change !== false,
  );
  const [revision, setRevision] = useState(initialRevision);
  const [savingCfg, setSavingCfg] = useState(false);
  const [cfgMsg, setCfgMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  // Direct message composer
  const [recipientId, setRecipientId] = useState(people[0]?.id || "");
  const [directSubject, setDirectSubject] = useState("");
  const [directBody, setDirectBody] = useState("");
  const [sendingDirect, setSendingDirect] = useState(false);
  const [directMsg, setDirectMsg] = useState<{
    text: string;
    isError?: boolean;
    waLinks?: ManualLink[];
    emLinks?: ManualLink[];
  } | null>(null);

  // Browser notification permission status
  const [pushMsg, setPushMsg] = useState("");

  async function enableDeviceAlerts() {
    setPushMsg("");
    if (typeof window === "undefined" || !("Notification" in window)) {
      setPushMsg("This browser does not support system push notifications. Install the ASP App in Chrome/Edge/Safari first.");
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm !== "granted") {
      setPushMsg("Notification permission was not granted. You can enable it in your browser site settings.");
      return;
    }
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
    if (vapidKey && "serviceWorker" in navigator && "PushManager" in window) {
      try {
        const reg = await navigator.serviceWorker.ready;
        let sub = await reg.pushManager.getSubscription();
        if (!sub) {
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: urlBase64ToUint8Array(vapidKey),
          });
        }
        const saveRes = await fetch("/api/notifications/push-subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...sub.toJSON(),
            deviceLabel: navigator.userAgent.slice(0, 80),
          }),
        });
        if (saveRes.ok) {
          setPushMsg(
            "Background phone/desktop push alerts are now ACTIVE on this device! You will receive alerts even when the app is closed.",
          );
          return;
        }
      } catch (err) {
        setPushMsg(
          `Could not register background push on this browser (${err instanceof Error ? err.message : "unsupported"}). On iPhone/iPad, install the app to Home Screen first.`,
        );
        return;
      }
    }
    setPushMsg(
      "Browser alerts enabled! (For background push when the app is closed, ensure NEXT_PUBLIC_VAPID_PUBLIC_KEY & VAPID_PRIVATE_KEY are deployed.)",
    );
  }

  async function markRead(id: string) {
    const s = createClient();
    const { error } = await s.from("notifications").update({ is_read: true }).eq("id", id);
    if (error) return;
    setInbox((prev) => prev.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
  }

  async function markAllRead() {
    const ids = inbox.filter((x) => !x.is_read).map((x) => x.id);
    if (!ids.length) return;
    const s = createClient();
    const { error } = await s.from("notifications").update({ is_read: true }).in("id", ids);
    if (error) return;
    setInbox((prev) => prev.map((x) => ({ ...x, is_read: true })));
  }

  async function deleteInboxItem(id: string) {
    const s = createClient();
    const { error } = await s.from("notifications").delete().eq("id", id);
    if (error) return;
    setInbox((prev) => prev.filter((x) => x.id !== id));
  }

  async function markDispatchSent(id: string) {
    const s = createClient();
    const { error } = await s.rpc("mark_dispatch_sent_manual", { p_dispatch_id: id });
    if (error) return;
    setDispatches((prev) => prev.map((d) => (d.id === id ? { ...d, status: "sent" } : d)));
  }

  async function saveChannels(e: React.FormEvent) {
    e.preventDefault();
    setSavingCfg(true);
    setCfgMsg(null);
    try {
      const s = createClient();
      const { data, error } = await s.rpc("workspace_save_setting", {
        p_key: "notifications",
        p_values: {
          team_whatsapp_numbers: waNumbers.trim(),
          team_emails: emails.trim(),
          notify_team_on_new_order: onNewOrder,
          notify_team_on_student_upload: onStudentUpload,
          notify_team_on_payment_submitted: onPaymentSubmitted,
          notify_student_on_deliverable: onDeliverable,
          notify_student_on_status_change: onStatus,
        },
        p_expected_revision: revision,
      });
      if (error) {
        setCfgMsg({ text: error.message, isError: true });
      } else {
        setRevision(Number((data as any)?.workspace_revision ?? revision + 1));
        setCfgMsg({
          text: "Saved! Every new order and student upload will now notify all listed WhatsApp numbers & emails.",
        });
      }
    } finally {
      setSavingCfg(false);
    }
  }

  async function sendDirect(e: React.FormEvent) {
    e.preventDefault();
    const person = people.find((p) => p.id === recipientId);
    if (!person || !directBody.trim()) return;
    setSendingDirect(true);
    setDirectMsg(null);
    try {
      const res = await fetch("/api/notifications/dispatch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventType: "manual_message",
          recipientUserId: person.id,
          recipientName: `${person.full_name} (${person.student_code || person.role})`,
          recipientEmail: person.email,
          recipientWhatsApp: person.whatsapp_number || "",
          subject: directSubject.trim() || "Message from Academic Support Platform",
          note: directBody.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setDirectMsg({ text: data.error || "Could not send message.", isError: true });
      } else {
        setDirectMsg({
          text: `In-app notification delivered to ${person.full_name}. WhatsApp/Email processed.`,
          waLinks: (data.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent"),
          emLinks: (data.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent"),
        });
        setDirectBody("");
        setDirectSubject("");
      }
    } finally {
      setSendingDirect(false);
    }
  }

  const unreadCount = inbox.filter((i) => !i.is_read).length;
  const pendingManual = dispatches.filter((d) => d.status === "queued_manual").length;
  const visibleDispatches = dispatches.filter(
    (d) => channelFilter === "all" || d.channel === channelFilter,
  );

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {/* Provider Status Strip (Staff) */}
      {mode === "staff" && providerStatus && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
            gap: 12,
          }}
        >
          <StatusPillCard
            icon={<Bell size={16} />}
            title="In-App Notifications"
            live
            detail="Active immediately for all accounts"
          />
          <StatusPillCard
            icon={<MessageCircle size={16} />}
            title="Automated WhatsApp API"
            live={providerStatus.whatsapp.configured}
            detail={
              providerStatus.whatsapp.configured
                ? `Connected via ${providerStatus.whatsapp.provider}`
                : "1-click WhatsApp active · add API key for zero-touch"
            }
          />
          <StatusPillCard
            icon={<Mail size={16} />}
            title="Automated Email API"
            live={providerStatus.email.configured}
            detail={
              providerStatus.email.configured
                ? `Connected via ${providerStatus.email.provider}`
                : "1-click Email active · add API key for zero-touch"
            }
          />
          <StatusPillCard
            icon={<Smartphone size={16} />}
            title="Phone / Desktop Push"
            live={providerStatus.webPush.configured}
            detail={
              providerStatus.webPush.configured
                ? "VAPID Web Push enabled"
                : "PWA ready · add VAPID keys for background push"
            }
          />
        </div>
      )}

      {/* Tabs + Device Push Button */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          <button
            type="button"
            className={`exec-button ${tab === "inbox" ? "primary" : "ghost"}`}
            onClick={() => setTab("inbox")}
          >
            <Bell size={13} /> My Inbox ({unreadCount} unread)
          </button>
          {mode === "staff" && (
            <>
              <button
                type="button"
                className={`exec-button ${tab === "dispatches" ? "primary" : "ghost"}`}
                onClick={() => setTab("dispatches")}
              >
                <MessageCircle size={13} /> WhatsApp &amp; Email Log
                {pendingManual > 0 && ` (${pendingManual} ready)`}
              </button>
              {canReviewPayments && (
                <button
                  type="button"
                  className={`exec-button ${tab === "payments" ? "primary" : "ghost"}`}
                  onClick={() => setTab("payments")}
                >
                  <Receipt size={13} /> Payment Proofs
                  {pendingPayments > 0 ? ` (${pendingPayments} pending)` : ""}
                </button>
              )}
              {canEditConfig && (
                <button
                  type="button"
                  className={`exec-button ${tab === "channels" ? "primary" : "ghost"}`}
                  onClick={() => setTab("channels")}
                >
                  <Settings2 size={13} /> Team Numbers &amp; Emails
                </button>
              )}
              {canEditConfig && people.length > 0 && (
                <button
                  type="button"
                  className={`exec-button ${tab === "compose" ? "primary" : "ghost"}`}
                  onClick={() => setTab("compose")}
                >
                  <Send size={13} /> Send Direct Alert
                </button>
              )}
            </>
          )}
        </div>
        <button type="button" className="exec-button ghost" onClick={enableDeviceAlerts}>
          <Smartphone size={13} /> Enable Device Alerts
        </button>
      </div>

      {pushMsg && (
        <p className="management-feedback" role="status" style={{ margin: 0 }}>
          {pushMsg}
        </p>
      )}

      {/* TAB 1: In-App Inbox */}
      {tab === "inbox" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>In-App Notification Inbox</h2>
              <p>Live updates for orders, file uploads, completed work downloads, and messages.</p>
            </div>
            {unreadCount > 0 && (
              <button type="button" className="exec-button ghost" onClick={markAllRead}>
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>
          <div className="panel-body" style={{ display: "grid", gap: 10 }}>
            {inbox.length === 0 ? (
              <p className="quiet-note" style={{ textAlign: "center", padding: 28 }}>
                You&apos;re all caught up — no notifications yet.
              </p>
            ) : (
              inbox.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: "13px 15px",
                    borderRadius: 8,
                    border: `1px solid ${n.is_read ? "var(--stroke)" : "#336358"}`,
                    background: n.is_read ? "#101823" : "#132624",
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    gap: 10,
                  }}
                >
                  <div style={{ minWidth: 0, flex: "1 1 280px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                      {!n.is_read && <span className="badge green">NEW</span>}
                      <strong style={{ fontSize: 13 }}>{n.title}</strong>
                    </div>
                    <p style={{ margin: "5px 0 6px", fontSize: 12, color: "#cbd6e2", lineHeight: 1.55 }}>
                      {n.body}
                    </p>
                    <span className="quiet-note">{formatReadableDateTime(n.created_at)}</span>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 7, flexShrink: 0 }}>
                    {n.action_url && (
                      <Link
                        href={n.action_url}
                        className="exec-button primary"
                        style={{ padding: "6px 11px", fontSize: 11 }}
                        onClick={() => {
                          if (!n.is_read) markRead(n.id);
                        }}
                      >
                        Open <ArrowUpRight size={12} />
                      </Link>
                    )}
                    {!n.is_read && (
                      <button
                        type="button"
                        className="exec-button ghost"
                        style={{ padding: "6px 10px", fontSize: 11 }}
                        onClick={() => markRead(n.id)}
                      >
                        Mark read
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Delete notification"
                      onClick={() => deleteInboxItem(n.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 2: External WhatsApp & Email Dispatch Log */}
      {tab === "dispatches" && mode === "staff" && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>WhatsApp &amp; Email Dispatch Log</h2>
              <p>
                Every new-order team alert and student completed-work notification is logged here.
                If automated API keys aren&apos;t active yet, tap any green WhatsApp or Email button
                to send immediately in 1 click.
              </p>
            </div>
            <select
              className="workspace-input"
              style={{ width: "auto", minWidth: 150 }}
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as any)}
            >
              <option value="all">All channels</option>
              <option value="whatsapp">WhatsApp only</option>
              <option value="email">Email only</option>
            </select>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="exec-table" style={{ minWidth: 820 }}>
              <thead>
                <tr>
                  <th>TIME</th>
                  <th>EVENT &amp; ORDER</th>
                  <th>CHANNEL</th>
                  <th>RECIPIENT</th>
                  <th>STATUS</th>
                  <th>ACTION</th>
                </tr>
              </thead>
              <tbody>
                {visibleDispatches.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", padding: 30, color: "var(--muted)" }}>
                      No WhatsApp or email dispatches logged yet.
                    </td>
                  </tr>
                ) : (
                  visibleDispatches.map((d) => {
                    const waUrl =
                      d.channel === "whatsapp"
                        ? buildWhatsAppDirectUrl(d.recipient_target, d.message)
                        : "";
                    const emUrl =
                      d.channel === "email"
                        ? buildMailtoUrl(
                            d.recipient_target,
                            d.subject || `ASP Notification ${d.order_code || ""}`,
                            d.message,
                          )
                        : "";
                    return (
                      <tr key={d.id}>
                        <td style={{ whiteSpace: "nowrap", fontSize: 11 }}>
                          {formatReadableDateTime(d.created_at)}
                        </td>
                        <td>
                          <strong style={{ fontSize: 12 }}>
                            {d.event_type.replace(/_/g, " ")}
                          </strong>
                          {d.order_code && (
                            <div style={{ fontFamily: "monospace", fontSize: 11, color: "var(--mint)" }}>
                              {d.order_code}
                            </div>
                          )}
                        </td>
                        <td>
                          <span className={`badge ${d.channel === "whatsapp" ? "green" : "blue"}`}>
                            {d.channel.toUpperCase()}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: 12 }}>{d.recipient_label || "—"}</div>
                          <div className="quiet-note">{d.recipient_target}</div>
                        </td>
                        <td>
                          <span
                            className={`badge ${
                              d.status === "sent"
                                ? "green"
                                : d.status === "failed"
                                  ? "red"
                                  : "gold"
                            }`}
                          >
                            {d.status === "queued_manual" ? "ready (1-click)" : d.status}
                          </span>
                        </td>
                        <td>
                          {waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() => {
                                if (d.status !== "sent") markDispatchSent(d.id);
                              }}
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
                                whiteSpace: "nowrap",
                              }}
                            >
                              <MessageCircle size={12} /> Send WhatsApp
                            </a>
                          )}
                          {emUrl && (
                            <a
                              href={emUrl}
                              onClick={() => {
                                if (d.status !== "sent") markDispatchSent(d.id);
                              }}
                              className="exec-button ghost"
                              style={{ fontSize: 11, padding: "5px 10px", whiteSpace: "nowrap" }}
                            >
                              <Mail size={12} /> Send Email
                            </a>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB 2B: Student Payment Proofs Review */}
      {tab === "payments" && canReviewPayments && (
        <StaffPaymentProofsPanel initialRows={initialPayments} />
      )}

      {/* TAB 3: Team Numbers & Emails + Automation Setup Guide */}
      {tab === "channels" && canEditConfig && (
        <div style={{ display: "grid", gap: 18 }}>
          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>ALL Team WhatsApp Numbers &amp; Emails</h2>
                <p>
                  Add every founder, admin, coordinator, or tutor WhatsApp number &amp; email address
                  that should be alerted whenever a new order or student file arrives.
                </p>
              </div>
              <span className="badge blue">Revision {revision}</span>
            </div>
            <form className="panel-body" onSubmit={saveChannels} style={{ display: "grid", gap: 14 }}>
              <div className="management-fields">
                <label className="management-field">
                  <span>Team WhatsApp Numbers (one per line, with country code)</span>
                  <textarea
                    className="workspace-input"
                    rows={5}
                    value={waNumbers}
                    onChange={(e) => setWaNumbers(e.target.value)}
                    placeholder={"+263787700388 (Pardon Shumba)\n+263782514255 (Tatenda Makuvaza)"}
                  />
                  <small className="quiet-note">
                    Founder &amp; active staff WhatsApp numbers from profiles are also merged &amp; deduplicated automatically.
                  </small>
                </label>
                <label className="management-field">
                  <span>Team Email Addresses (one per line)</span>
                  <textarea
                    className="workspace-input"
                    rows={5}
                    value={emails}
                    onChange={(e) => setEmails(e.target.value)}
                    placeholder={"pardonshumba2021@gmail.com\ntatendamakuvaza3@gmail.com"}
                  />
                  <small className="quiet-note">
                    Founder &amp; active owner/admin profile emails are also merged automatically.
                  </small>
                </label>
                <label className="management-field">
                  <span className="management-check">
                    <input
                      type="checkbox"
                      checked={onNewOrder}
                      onChange={(e) => setOnNewOrder(e.target.checked)}
                    />
                    Notify ALL team WhatsApp &amp; emails on every new order
                  </span>
                </label>
                <label className="management-field">
                  <span className="management-check">
                    <input
                      type="checkbox"
                      checked={onStudentUpload}
                      onChange={(e) => setOnStudentUpload(e.target.checked)}
                    />
                    Notify ALL team when a student uploads files
                  </span>
                </label>
                <label className="management-field">
                  <span className="management-check">
                    <input
                      type="checkbox"
                      checked={onPaymentSubmitted}
                      onChange={(e) => setOnPaymentSubmitted(e.target.checked)}
                    />
                    Notify ALL team &amp; finance when a student submits a payment proof
                  </span>
                </label>
                <label className="management-field">
                  <span className="management-check">
                    <input
                      type="checkbox"
                      checked={onDeliverable}
                      onChange={(e) => setOnDeliverable(e.target.checked)}
                    />
                    Notify student on WhatsApp &amp; email when completed work is uploaded
                  </span>
                </label>
                <label className="management-field">
                  <span className="management-check">
                    <input
                      type="checkbox"
                      checked={onStatus}
                      onChange={(e) => setOnStatus(e.target.checked)}
                    />
                    Notify student when order status changes
                  </span>
                </label>
              </div>
              <div className="management-actions">
                <button type="submit" className="exec-button primary" disabled={savingCfg}>
                  {savingCfg ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                  Save notification rules
                </button>
              </div>
              {cfgMsg && (
                <p
                  role={cfgMsg.isError ? "alert" : "status"}
                  className={`management-feedback${cfgMsg.isError ? " is-error" : ""}`}
                >
                  {cfgMsg.text}
                </p>
              )}
            </form>
          </section>

          <section className="panel panel-body" style={{ display: "grid", gap: 10 }}>
            <h3 style={{ margin: 0, fontFamily: "Georgia, serif", fontSize: 17 }}>
              Enabling 100% Zero-Touch Background WhatsApp &amp; Email Sending
            </h3>
            <p className="quiet-note" style={{ margin: 0, lineHeight: 1.65 }}>
              In-app notifications work immediately today, and all WhatsApp / Email alerts are
              logged with pre-filled 1-click send buttons. To fire <strong>fully automatic</strong>{" "}
              background messages with zero clicks, add any one Email provider and any one WhatsApp
              provider in <strong>Vercel → Project Settings → Environment Variables</strong>, then
              redeploy:
            </p>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                gap: 12,
                fontSize: 11.5,
              }}
            >
              <div style={{ background: "#101823", border: "1px solid var(--stroke)", borderRadius: 8, padding: 12 }}>
                <strong style={{ color: "var(--mint)" }}>Automated Email (choose one)</strong>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
                  <li><strong>Resend (easiest):</strong> <code>RESEND_API_KEY</code> + <code>EMAIL_FROM</code></li>
                  <li><strong>Brevo:</strong> <code>BREVO_API_KEY</code> + <code>EMAIL_FROM</code></li>
                  <li><strong>Make / Zapier / n8n Webhook:</strong> <code>EMAIL_WEBHOOK_URL</code></li>
                </ul>
              </div>
              <div style={{ background: "#101823", border: "1px solid var(--stroke)", borderRadius: 8, padding: 12 }}>
                <strong style={{ color: "#4ade80" }}>Automated WhatsApp (choose one)</strong>
                <ul style={{ margin: "8px 0 0", paddingLeft: 18, color: "var(--muted)", lineHeight: 1.7 }}>
                  <li><strong>Meta WhatsApp Cloud API:</strong> <code>WHATSAPP_ACCESS_TOKEN</code> + <code>WHATSAPP_PHONE_NUMBER_ID</code></li>
                  <li><strong>Twilio WhatsApp:</strong> <code>TWILIO_ACCOUNT_SID</code> + <code>TWILIO_AUTH_TOKEN</code> + <code>TWILIO_WHATSAPP_FROM</code></li>
                  <li><strong>Webhook (Make/n8n/UltraMsg):</strong> <code>WHATSAPP_WEBHOOK_URL</code></li>
                </ul>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 4: Direct Message Composer */}
      {tab === "compose" && canEditConfig && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Send Direct Notification</h2>
              <p>Notify any registered student or staff member across In-App, WhatsApp, and Email.</p>
            </div>
          </div>
          <form className="panel-body" onSubmit={sendDirect} style={{ display: "grid", gap: 14 }}>
            <div className="management-fields">
              <label className="management-field wide">
                <span>Recipient</span>
                <select
                  className="workspace-input"
                  value={recipientId}
                  onChange={(e) => setRecipientId(e.target.value)}
                >
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.student_code ? `${p.student_code} · ` : ""}
                      {p.full_name} ({p.role}) — {p.email}
                      {p.whatsapp_number ? ` · ${p.whatsapp_number}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              <label className="management-field wide">
                <span>Subject *</span>
                <input
                  className="workspace-input"
                  required
                  value={directSubject}
                  placeholder="e.g. Your dissertation feedback is ready"
                  onChange={(e) => setDirectSubject(e.target.value)}
                />
              </label>
              <label className="management-field wide">
                <span>Message *</span>
                <textarea
                  className="workspace-input"
                  rows={4}
                  required
                  value={directBody}
                  placeholder="Write your message here…"
                  onChange={(e) => setDirectBody(e.target.value)}
                />
              </label>
            </div>
            <div className="management-actions">
              <button type="submit" className="exec-button primary" disabled={sendingDirect}>
                {sendingDirect ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                Send notification
              </button>
            </div>
            {directMsg && (
              <div
                className={`management-feedback${directMsg.isError ? " is-error" : ""}`}
                style={{ display: "grid", gap: 8 }}
              >
                <span>{directMsg.text}</span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                  {directMsg.waLinks?.map((l) => (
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
                        padding: "5px 10px",
                        borderRadius: 999,
                      }}
                    >
                      <MessageCircle size={12} /> Send WhatsApp · {l.label}
                    </a>
                  ))}
                  {directMsg.emLinks?.map((l) => (
                    <a key={l.target} href={l.url} className="exec-button ghost" style={{ fontSize: 11 }}>
                      <Mail size={12} /> Send Email · {l.label}
                    </a>
                  ))}
                </div>
              </div>
            )}
          </form>
        </section>
      )}
    </div>
  );
}

function StatusPillCard({
  icon,
  title,
  live,
  detail,
}: {
  icon: React.ReactNode;
  title: string;
  live: boolean;
  detail: string;
}) {
  return (
    <div
      className="panel"
      style={{
        padding: "13px 15px",
        borderColor: live ? "#2e6456" : "var(--stroke)",
        display: "grid",
        gap: 6,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600 }}>
          {icon} {title}
        </span>
        {live ? (
          <CheckCircle2 size={15} color="#8dd5c3" />
        ) : (
          <AlertCircle size={15} color="#d5bb83" />
        )}
      </div>
      <span className="quiet-note" style={{ lineHeight: 1.4 }}>{detail}</span>
    </div>
  );
}
