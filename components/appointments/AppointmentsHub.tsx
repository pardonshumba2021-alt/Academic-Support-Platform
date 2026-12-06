"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  User,
  Video,
  X,
  XCircle,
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
  COMMON_TIMEZONES,
  DEFAULT_RESCHEDULE_POLICY,
  DURATION_OPTIONS,
  MEETING_MODES,
  SESSION_TYPES,
  appointmentStatusMeta,
  buildAppointmentIcs,
  defaultTomorrowLocalSlot,
  formatInTimeZone,
  formatRelativeSlot,
  isSafeHttpUrl,
  isWithinRescheduleNoticeWindow,
  meetingModeLabel,
  sessionTypeLabel,
  type AppointmentDirectory,
  type AppointmentNoteRow,
  type AppointmentRow,
  type DirectoryOrder,
  type DirectoryPerson,
  type PrefillEnquiry,
} from "@/lib/appointments/types";
import {
  addAppointmentNoteAction,
  requestAppointmentAction,
  respondAppointmentAction,
} from "@/lib/appointments/actions";

type Props = {
  rows: AppointmentRow[];
  notes: AppointmentNoteRow[];
  directory: AppointmentDirectory;
  mode: "student" | "tutor" | "staff";
  currentUserId: string;
  currentRole: string;
  brand: DocumentBrand;
  prefillEnquiry?: PrefillEnquiry | null;
  error?: string | null;
};

type ViewTab = "action" | "upcoming" | "all" | "past";
type ActiveSubAction =
  | null
  | "confirm"
  | "propose"
  | "reschedule"
  | "details"
  | "complete"
  | "no_show"
  | "decline"
  | "cancel";

function badgeClass(tone: "mint" | "amber" | "blue" | "red" | "neutral"): string {
  if (tone === "mint") return "badge";
  return `badge ${tone}`;
}

function toDatetimeLocal(iso: string | null | undefined): string {
  if (!iso) return defaultTomorrowLocalSlot(10, 0);
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return defaultTomorrowLocalSlot(10, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function detectInitialTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz || "Africa/Harare";
  } catch {
    return "Africa/Harare";
  }
}

export default function AppointmentsHub({
  rows: initialRows,
  notes: initialNotes,
  directory,
  mode,
  currentUserId,
  brand,
  prefillEnquiry = null,
  error: loadError,
}: Props) {
  const router = useRouter();
  const isStaff = mode === "staff";
  const isTutor = mode === "tutor";
  const isStudent = mode === "student";
  const canActAsStaff = isStaff || isTutor;

  const [rows, setRows] = useState<AppointmentRow[]>(initialRows);
  const [prevRows, setPrevRows] = useState<AppointmentRow[]>(initialRows);
  if (prevRows !== initialRows) {
    setPrevRows(initialRows);
    setRows(initialRows);
  }

  const [notes, setNotes] = useState<AppointmentNoteRow[]>(initialNotes);
  const [prevNotes, setPrevNotes] = useState<AppointmentNoteRow[]>(initialNotes);
  if (prevNotes !== initialNotes) {
    setPrevNotes(initialNotes);
    setNotes(initialNotes);
  }

  const [displayTz, setDisplayTz] = useState<string>("Africa/Harare");
  const [tab, setTab] = useState<ViewTab>("all");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Selection & detail modal
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [subAction, setSubAction] = useState<ActiveSubAction>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(
    null,
  );

  // Sub-action form fields
  const [fTime, setFTime] = useState(defaultTomorrowLocalSlot(10, 0));
  const [fDuration, setFDuration] = useState(60);
  const [fTutorId, setFTutorId] = useState("");
  const [fMode, setFMode] = useState("video");
  const [fProvider, setFProvider] = useState("");
  const [fLink, setFLink] = useState("");
  const [fLocation, setFLocation] = useState("");
  const [fPolicy, setFPolicy] = useState(DEFAULT_RESCHEDULE_POLICY);
  const [fTitle, setFTitle] = useState("");
  const [fAgenda, setFAgenda] = useState("");
  const [fNote, setFNote] = useState("");

  // Thread note composer
  const [noteBody, setNoteBody] = useState("");
  const [noteInternal, setNoteInternal] = useState(false);
  const [noteBusy, setNoteBusy] = useState(false);

  // Create modal
  const [createOpen, setCreateOpen] = useState<boolean>(Boolean(prefillEnquiry && isStaff));
  const [cTitle, setCTitle] = useState(
    prefillEnquiry
      ? `Consultation: ${prefillEnquiry.subject || prefillEnquiry.name || "Enquiry"}`
      : "",
  );
  const [cType, setCType] = useState(prefillEnquiry ? "consultation" : "tutoring");
  const [cOrderId, setCOrderId] = useState("");
  const [cStudentId, setCStudentId] = useState("");
  const [cTutorId, setCTutorId] = useState(isTutor ? currentUserId : "");
  const [cEnquiryId, setCEnquiryId] = useState(prefillEnquiry?.id || "");
  const [cDateTime, setCDateTime] = useState(defaultTomorrowLocalSlot(10, 0));
  const [cDuration, setCDuration] = useState(60);
  const [cTimezone, setCTimezone] = useState("Africa/Harare");
  const [cMode, setCMode] = useState("video");
  const [cProvider, setCProvider] = useState("");
  const [cLink, setCLink] = useState("");
  const [cLocation, setCLocation] = useState("");
  const [cPolicy, setCPolicy] = useState(DEFAULT_RESCHEDULE_POLICY);
  const [cAgenda, setCAgenda] = useState(
    prefillEnquiry
      ? `Follow-up to enquiry ${prefillEnquiry.enquiry_code || ""} (${prefillEnquiry.name || ""} · ${prefillEnquiry.email || ""}):\n${prefillEnquiry.message || ""}`.slice(
          0,
          1200,
        )
      : "",
  );
  const [cProposalNote, setCProposalNote] = useState("");
  const [cAlreadyAgreed, setCAlreadyAgreed] = useState(false);
  const [createBusy, setCreateBusy] = useState(false);
  const [createErr, setCreateErr] = useState("");

  // Real-time browser TZ option + Supabase Realtime
  const timezoneOptions = useMemo(() => {
    const base = [...COMMON_TIMEZONES];
    if (displayTz && !base.some((t) => t.value === displayTz)) {
      base.unshift({ value: displayTz, label: `${displayTz} (Local)` });
    }
    return base;
  }, [displayTz]);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`appointments-hub-${mode}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "appointments" }, () => {
        router.refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "appointment_notes" }, () => {
        router.refresh();
      })
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [mode, router]);

  const peopleMap = useMemo(() => {
    const m = new Map<string, DirectoryPerson>();
    for (const p of directory.people) m.set(p.id, p);
    for (const s of directory.staff) if (!m.has(s.id)) m.set(s.id, s);
    for (const st of directory.students) if (!m.has(st.id)) m.set(st.id, st);
    return m;
  }, [directory]);

  const orderMap = useMemo(() => {
    const m = new Map<string, DirectoryOrder>();
    for (const o of directory.orders) m.set(o.id, o);
    return m;
  }, [directory.orders]);

  const notesByAppointment = useMemo(() => {
    const m = new Map<string, AppointmentNoteRow[]>();
    for (const n of notes) {
      const list = m.get(n.appointment_id) || [];
      list.push(n);
      m.set(n.appointment_id, list);
    }
    return m;
  }, [notes]);

  const selected = useMemo(
    () => (selectedId ? rows.find((r) => r.id === selectedId) || null : null),
    [rows, selectedId],
  );

  function openCreateModal() {
    const detected = detectInitialTimezone();
    setCTitle("");
    setCType("tutoring");
    setCOrderId("");
    setCStudentId("");
    setCTutorId(isTutor ? currentUserId : "");
    setCEnquiryId("");
    setCDateTime(defaultTomorrowLocalSlot(10, 0));
    setCDuration(60);
    setCTimezone(detected);
    setCMode("video");
    setCProvider("");
    setCLink("");
    setCLocation("");
    setCPolicy(DEFAULT_RESCHEDULE_POLICY);
    setCAgenda("");
    setCProposalNote("");
    setCAlreadyAgreed(false);
    setCreateErr("");
    setCreateOpen(true);
  }

  function handleSelectOrderInCreate(orderId: string) {
    setCOrderId(orderId);
    const o = orderMap.get(orderId);
    if (!o) return;
    if (!cTitle.trim() && o.subject) {
      setCTitle(`Coaching session: ${o.subject.slice(0, 90)}`);
    }
    if (canActAsStaff && o.student_id) {
      setCStudentId(o.student_id);
    }
    if (isStaff && o.assigned_to) {
      setCTutorId(o.assigned_to);
    }
  }

  function openDetail(row: AppointmentRow, initialSub: ActiveSubAction = null) {
    setSelectedId(row.id);
    setActionFeedback(null);
    setNoteBody("");
    setNoteInternal(false);
    prepareSubAction(row, initialSub);
  }

  function prepareSubAction(row: AppointmentRow, next: ActiveSubAction) {
    setSubAction(next);
    setActionFeedback(null);
    setFTime(toDatetimeLocal(row.proposed_scheduled_at || row.scheduled_at));
    setFDuration(row.duration_minutes || 60);
    setFTutorId(row.tutor_id || (canActAsStaff ? currentUserId : ""));
    setFMode(row.meeting_mode || "video");
    setFProvider(row.meeting_provider || "");
    setFLink(row.meeting_link_placeholder || "");
    setFLocation(row.meeting_location || "");
    setFPolicy(row.reschedule_policy || DEFAULT_RESCHEDULE_POLICY);
    setFTitle(row.title || "");
    setFAgenda(row.agenda || "");
    setFNote(next === "complete" ? row.session_summary || "" : "");
  }

  // Categorise rows
  const counts = useMemo(() => {
    let action = 0;
    let upcoming = 0;
    let completed = 0;
    let past = 0;
    for (const r of rows) {
      const meta = appointmentStatusMeta(r.status);
      const t = new Date(r.scheduled_at).getTime();
      if (meta.isPending) {
        action += 1;
      } else if (meta.isActiveConfirmed) {
        if (t >= nowMs - (r.duration_minutes || 60) * 60_000) upcoming += 1;
        else past += 1;
      } else {
        past += 1;
        if (r.status === "completed") completed += 1;
      }
    }
    return { action, upcoming, completed, past, all: rows.length };
  }, [rows, nowMs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = rows.filter((r) => {
      const meta = appointmentStatusMeta(r.status);
      const t = new Date(r.scheduled_at).getTime();
      if (tab === "action" && !meta.isPending) return false;
      if (tab === "upcoming" && !(meta.isActiveConfirmed && t >= nowMs - (r.duration_minutes || 60) * 60_000)) {
        return false;
      }
      if (
        tab === "past" &&
        !(meta.isClosed || (meta.isActiveConfirmed && t < nowMs - (r.duration_minutes || 60) * 60_000))
      ) {
        return false;
      }
      if (!q) return true;
      const studentName = r.student_id ? peopleMap.get(r.student_id)?.full_name || "" : "";
      const tutorName = r.tutor_id ? peopleMap.get(r.tutor_id)?.full_name || "" : "";
      const orderCode = r.order_id ? orderMap.get(r.order_id)?.order_code || "" : "";
      const hay = [
        r.appointment_code,
        r.title,
        r.session_type,
        r.status,
        r.agenda,
        r.timezone,
        studentName,
        tutorName,
        orderCode,
        r.meeting_provider,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    // Sort: pending/upcoming soonest first, closed newest first
    return [...list].sort((a, b) => {
      const aClosed = Boolean(appointmentStatusMeta(a.status).isClosed);
      const bClosed = Boolean(appointmentStatusMeta(b.status).isClosed);
      if (aClosed !== bClosed) return aClosed ? 1 : -1;
      const ta = new Date(a.scheduled_at).getTime();
      const tb = new Date(b.scheduled_at).getTime();
      return aClosed ? tb - ta : ta - tb;
    });
  }, [rows, tab, query, peopleMap, orderMap, nowMs]);

  function handleRefresh() {
    setRefreshing(true);
    router.refresh();
    setTimeout(() => setRefreshing(false), 500);
  }

  function handleDetectTimezone() {
    setDisplayTz(detectInitialTimezone());
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    setCreateErr("");
    if (!cDateTime) {
      setCreateErr("Please pick a preferred date and time.");
      return;
    }
    const iso = new Date(cDateTime).toISOString();
    if (Number.isNaN(new Date(iso).getTime())) {
      setCreateErr("Invalid date/time selected.");
      return;
    }
    setCreateBusy(true);
    const res = await requestAppointmentAction({
      title: cTitle.trim() || sessionTypeLabel(cType),
      session_type: cType,
      scheduled_at: iso,
      duration_minutes: Number(cDuration) || 60,
      timezone: cTimezone || "Africa/Harare",
      meeting_mode: cMode,
      agenda: cAgenda.trim() || undefined,
      order_id: cOrderId || null,
      student_id: canActAsStaff ? cStudentId || null : null,
      tutor_id: isStaff ? cTutorId || null : isTutor ? currentUserId : null,
      enquiry_id: isStaff ? cEnquiryId || null : null,
      meeting_provider: canActAsStaff ? cProvider.trim() || null : null,
      meeting_location: canActAsStaff ? cLocation.trim() || null : null,
      meeting_link_placeholder: canActAsStaff ? cLink.trim() || null : null,
      reschedule_policy: canActAsStaff ? cPolicy.trim() || null : null,
      proposed_note: canActAsStaff ? cProposalNote.trim() || null : null,
      already_agreed: canActAsStaff ? cAlreadyAgreed : false,
      as_student: isStudent,
    });
    setCreateBusy(false);
    if (!res.ok) {
      setCreateErr(res.error);
      return;
    }
    setRows((prev) => [res.data, ...prev]);
    setCreateOpen(false);
    setBanner({
      kind: "ok",
      text: isStudent
        ? `Session request ${res.data.appointment_code || ""} submitted (tentative). Our team has been notified — your time will be confirmed once assigned staff accepts.`
        : res.data.status === "confirmed"
          ? `Session ${res.data.appointment_code || ""} confirmed and participant notified.`
          : `Proposed session ${res.data.appointment_code || ""} sent to the learner for confirmation.`,
    });
    router.refresh();
  }

  async function runRespond(
    row: AppointmentRow,
    action: Parameters<typeof respondAppointmentAction>[1],
    payload: Record<string, unknown>,
    successMsg: string,
  ) {
    setActionBusy(true);
    setActionFeedback(null);
    const res = await respondAppointmentAction(row.id, action, payload, row.workspace_revision);
    setActionBusy(false);
    if (!res.ok) {
      setActionFeedback({ kind: "err", text: res.error });
      return;
    }
    setRows((prev) => prev.map((r) => (r.id === res.data.id ? res.data : r)));
    setSubAction(null);
    setActionFeedback({ kind: "ok", text: successMsg });
    router.refresh();
  }

  async function handleSubActionSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !subAction) return;

    if (subAction === "confirm") {
      await runRespond(
        selected,
        "confirm",
        {
          scheduled_at: fTime ? new Date(fTime).toISOString() : selected.scheduled_at,
          duration_minutes: Number(fDuration) || selected.duration_minutes,
          ...(isStaff ? { tutor_id: fTutorId || null } : {}),
          meeting_mode: fMode,
          meeting_provider: fProvider.trim() || null,
          meeting_location: fLocation.trim() || null,
          meeting_link_placeholder: fLink.trim() || null,
          reschedule_policy: fPolicy.trim() || DEFAULT_RESCHEDULE_POLICY,
        },
        `Session ${selected.appointment_code || ""} confirmed! Participant has been notified.`,
      );
    } else if (subAction === "propose") {
      await runRespond(
        selected,
        "propose_time",
        {
          proposed_scheduled_at: new Date(fTime).toISOString(),
          duration_minutes: Number(fDuration) || selected.duration_minutes,
          note: fNote.trim() || undefined,
        },
        "Alternative time proposed. Awaiting learner confirmation.",
      );
    } else if (subAction === "reschedule") {
      await runRespond(
        selected,
        "request_reschedule",
        {
          proposed_scheduled_at: new Date(fTime).toISOString(),
          note: fNote.trim() || undefined,
        },
        "Reschedule request sent (tentative until staff accepts).",
      );
    } else if (subAction === "details") {
      if (isStaff && fTutorId !== (selected.tutor_id || "")) {
        const assignRes = await respondAppointmentAction(
          selected.id,
          "assign",
          { tutor_id: fTutorId || null },
          selected.workspace_revision,
        );
        if (!assignRes.ok) {
          setActionFeedback({ kind: "err", text: assignRes.error });
          return;
        }
        setRows((prev) => prev.map((r) => (r.id === assignRes.data.id ? assignRes.data : r)));
        await runRespond(
          assignRes.data,
          "update_details",
          {
            title: fTitle.trim(),
            agenda: fAgenda.trim() || null,
            duration_minutes: Number(fDuration) || assignRes.data.duration_minutes,
            meeting_mode: fMode,
            meeting_provider: fProvider.trim() || null,
            meeting_location: fLocation.trim() || null,
            meeting_link_placeholder: fLink.trim() || null,
            reschedule_policy: fPolicy.trim() || DEFAULT_RESCHEDULE_POLICY,
          },
          "Session details and assigned contact saved.",
        );
        return;
      }
      await runRespond(
        selected,
        "update_details",
        {
          title: fTitle.trim(),
          agenda: fAgenda.trim() || null,
          duration_minutes: Number(fDuration) || selected.duration_minutes,
          meeting_mode: fMode,
          meeting_provider: fProvider.trim() || null,
          meeting_location: fLocation.trim() || null,
          meeting_link_placeholder: fLink.trim() || null,
          reschedule_policy: fPolicy.trim() || DEFAULT_RESCHEDULE_POLICY,
        },
        "Session details updated.",
      );
    } else if (subAction === "complete") {
      await runRespond(
        selected,
        "complete",
        { session_summary: fNote.trim() || null },
        "Session marked completed with summary saved.",
      );
    } else if (subAction === "no_show") {
      await runRespond(
        selected,
        "no_show",
        { reason: fNote.trim() || undefined },
        "Session recorded as no-show.",
      );
    } else if (subAction === "decline") {
      await runRespond(
        selected,
        "decline",
        { reason: fNote.trim() || undefined },
        "Request declined and learner notified.",
      );
    } else if (subAction === "cancel") {
      await runRespond(
        selected,
        "cancel",
        { reason: fNote.trim() || undefined },
        "Session cancelled and counterparty notified.",
      );
    }
  }

  async function handleAddNote(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !noteBody.trim()) return;
    setNoteBusy(true);
    const res = await addAppointmentNoteAction(
      selected.id,
      noteBody.trim(),
      canActAsStaff ? noteInternal : false,
    );
    setNoteBusy(false);
    if (!res.ok) {
      setActionFeedback({ kind: "err", text: res.error });
      return;
    }
    setNotes((prev) => [...prev, res.data]);
    setNoteBody("");
    setNoteInternal(false);
    router.refresh();
  }

  function handleDownloadIcs(row: AppointmentRow) {
    const contact = row.tutor_id ? peopleMap.get(row.tutor_id)?.full_name || undefined : undefined;
    const orderCode = row.order_id ? orderMap.get(row.order_id)?.order_code || undefined : undefined;
    const content = buildAppointmentIcs(row, {
      contactName: contact,
      orderCode,
      brandName: brand.name,
    });
    const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(row.appointment_code || "appointment").toLowerCase()}.ics`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleCopyLink(row: AppointmentRow) {
    if (!row.meeting_link_placeholder) return;
    try {
      await navigator.clipboard.writeText(row.meeting_link_placeholder);
      setCopiedLinkId(row.id);
      setTimeout(() => setCopiedLinkId(null), 1800);
    } catch {
      // ignore
    }
  }

  function handleExportCsv() {
    downloadCsv(
      "asp-appointments-schedule",
      [
        "Ref Code",
        "Title",
        "Session Type",
        "Status",
        "Date & Time",
        "Time Zone",
        "Duration (min)",
        "Mode",
        "Student",
        "Assigned Contact",
        "Order",
        "Provider",
        "Meeting Link",
        "Agenda",
        "Summary",
      ],
      filtered.map((r) => [
        r.appointment_code || r.id.slice(0, 8),
        r.title,
        sessionTypeLabel(r.session_type),
        appointmentStatusMeta(r.status).label,
        formatInTimeZone(r.scheduled_at, r.timezone || displayTz),
        r.timezone || "Africa/Harare",
        r.duration_minutes,
        meetingModeLabel(r.meeting_mode),
        r.student_id ? peopleMap.get(r.student_id)?.full_name || "Learner" : "Prospect",
        r.tutor_id ? peopleMap.get(r.tutor_id)?.full_name || "Assigned staff" : "Unassigned",
        r.order_id ? orderMap.get(r.order_id)?.order_code || "" : "",
        r.meeting_provider || "",
        r.meeting_link_placeholder || "",
        r.agenda || "",
        r.session_summary || "",
      ]),
    );
  }

  function handleExportXlsx() {
    downloadXlsx("asp-appointments-schedule", [
      {
        name: "Appointments",
        title: `${brand.name} — Tutoring & Coaching Schedule`,
        subtitle: `Displaying ${filtered.length} sessions · Timezone ${displayTz}`,
        headers: [
          "Ref Code",
          "Title",
          "Type",
          "Status",
          "Scheduled",
          "Time Zone",
          "Minutes",
          "Mode",
          "Student",
          "Assigned Staff",
          "Order",
        ],
        numericColumns: [6],
        rows: filtered.map((r) => [
          r.appointment_code || r.id.slice(0, 8),
          r.title,
          sessionTypeLabel(r.session_type),
          appointmentStatusMeta(r.status).label,
          formatInTimeZone(r.scheduled_at, displayTz),
          r.timezone,
          r.duration_minutes,
          meetingModeLabel(r.meeting_mode),
          r.student_id ? peopleMap.get(r.student_id)?.full_name || "Learner" : "Prospect",
          r.tutor_id ? peopleMap.get(r.tutor_id)?.full_name || "Staff" : "Unassigned",
          r.order_id ? orderMap.get(r.order_id)?.order_code || "" : "",
        ]),
      },
    ]);
  }

  function handlePrintSchedule() {
    openPrintableDocument({
      filename: "asp-appointments-schedule",
      badge: "SCHEDULING · COACHING SESSIONS",
      title: "Appointments & Coaching Schedule",
      subtitle: `${filtered.length} sessions · Display time zone: ${displayTz}`,
      brand,
      meta: [
        { label: "Pending / Needs Action", value: String(counts.action) },
        { label: "Confirmed Upcoming", value: String(counts.upcoming) },
        { label: "Completed", value: String(counts.completed) },
        { label: "Time Zone", value: displayTz },
      ],
      tables: [
        {
          caption: "Sessions",
          headers: [
            "Ref",
            "Session",
            "Status",
            `Date & Time (${displayTz})`,
            "Dur.",
            "Learner",
            "Assigned Contact",
          ],
          rows: filtered.map((r) => [
            r.appointment_code || r.id.slice(0, 8),
            `${r.title}\n${sessionTypeLabel(r.session_type)}`,
            appointmentStatusMeta(r.status).shortLabel,
            formatInTimeZone(r.scheduled_at, displayTz),
            `${r.duration_minutes}m`,
            r.student_id ? peopleMap.get(r.student_id)?.full_name || "Learner" : "Consultation",
            r.tutor_id ? peopleMap.get(r.tutor_id)?.full_name || "Staff" : "Unassigned",
          ]),
        },
      ],
      disclaimer:
        "Sessions marked Requested, Proposed, or Reschedule Requested are tentative and not confirmed until accepted by staff.",
    });
  }

  function handlePrintSingle(row: AppointmentRow) {
    const code = row.appointment_code || row.id.slice(0, 8);
    const contact = row.tutor_id ? peopleMap.get(row.tutor_id) : null;
    const learner = row.student_id ? peopleMap.get(row.student_id) : null;
    const order = row.order_id ? orderMap.get(row.order_id) : null;
    openPrintableDocument({
      filename: `session-${code}`,
      badge: "APPOINTMENT SHEET",
      title: row.title,
      subtitle: sessionTypeLabel(row.session_type),
      documentNo: code,
      status: appointmentStatusMeta(row.status).label,
      isDraft: Boolean(appointmentStatusMeta(row.status).isPending),
      brand,
      meta: [
        { label: "Reference", value: code },
        { label: "Status", value: appointmentStatusMeta(row.status).label },
        {
          label: `Session Time (${row.timezone})`,
          value: formatInTimeZone(row.scheduled_at, row.timezone),
        },
        { label: "Duration", value: `${row.duration_minutes} minutes` },
        { label: "Meeting Mode", value: meetingModeLabel(row.meeting_mode) },
        { label: "Provider / Venue", value: row.meeting_provider || row.meeting_location || "TBA on confirmation" },
        { label: "Assigned Contact", value: contact?.full_name || "Pending assignment" },
        { label: "Learner", value: learner?.full_name || "Consultation prospect" },
        ...(order?.order_code ? [{ label: "Linked Order", value: order.order_code }] : []),
        ...(row.confirmed_at ? [{ label: "Confirmed At", value: formatReadableDateTime(row.confirmed_at) }] : []),
      ],
      notes: [
        ...(row.agenda ? [`SESSION AGENDA / GOALS:\n${row.agenda}`] : []),
        ...(row.session_summary ? [`SESSION SUMMARY / OUTCOMES:\n${row.session_summary}`] : []),
        `RESCHEDULING RULES:\n${row.reschedule_policy || DEFAULT_RESCHEDULE_POLICY}`,
      ],
    });
  }

  const stepIndex = (status: string): number => {
    if (status === "requested") return 0;
    if (status === "proposed" || status === "reschedule_requested") return 1;
    if (status === "confirmed" || status === "scheduled") return 2;
    if (status === "completed") return 3;
    return -1;
  };

  return (
    <div style={{ display: "grid", gap: 18 }}>
      {loadError && (
        <div className="error-note" role="alert">
          <strong>Could not load appointments:</strong> {loadError}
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

      {/* Governance Rules & Timezone Bar */}
      <div
        className="info-note"
        style={{
          margin: 0,
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flex: "1 1 320px" }}>
          <ShieldCheck size={17} style={{ color: "var(--mint)", marginTop: 2, flexShrink: 0 }} />
          <div style={{ fontSize: 11, lineHeight: 1.7 }}>
            <strong style={{ color: "var(--ink)" }}>Scheduling rules:</strong>{" "}
            {isStudent
              ? "Every requested slot stays tentative until assigned staff accepts and confirms it. Please request reschedules or cancellations at least 12 hours before a confirmed session. Optional .ics calendar invites download locally only when you click."
              : "Learner requests stay tentative until explicitly confirmed by staff. Never promise a turnaround outside a written agreement. Meeting links are added manually with consent — no external calendar is auto-connected."}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0, flexWrap: "wrap" }}>
          <Globe size={13} style={{ color: "var(--gold)" }} />
          <select
            className="workspace-input"
            style={{ width: "auto", minWidth: 190, padding: "6px 10px", fontSize: 11 }}
            value={displayTz}
            onChange={(e) => setDisplayTz(e.target.value)}
            aria-label="Display time zone"
          >
            {timezoneOptions.map((tz) => (
              <option key={tz.value} value={tz.value}>
                {tz.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="exec-button ghost"
            style={{ minHeight: 30, padding: "4px 9px" }}
            onClick={handleDetectTimezone}
          >
            Use my TZ
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="stat-grid" style={{ marginBottom: 0 }}>
        <div className="stat-card">
          <div className="stat-top">
            <span>{isStudent ? "Awaiting Confirmation" : "Pending Review"}</span>
            <span className="stat-icon">
              <CalendarClock size={14} />
            </span>
          </div>
          <div className="stat-value" style={{ color: counts.action > 0 ? "var(--gold)" : undefined }}>
            {counts.action}
          </div>
          <div className={`stat-bottom ${counts.action > 0 ? "warn" : ""}`}>
            {counts.action > 0 ? "Tentative — action needed" : "No pending requests"}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Confirmed Upcoming</span>
            <span className="stat-icon">
              <CalendarCheck2 size={14} />
            </span>
          </div>
          <div className="stat-value" style={{ color: "var(--mint)" }}>
            {counts.upcoming}
          </div>
          <div className="stat-bottom">
            <em>Staff-accepted</em> sessions
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Completed</span>
            <span className="stat-icon">
              <CheckCircle2 size={14} />
            </span>
          </div>
          <div className="stat-value">{counts.completed}</div>
          <div className="stat-bottom">Finished coaching sessions</div>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Total Sessions</span>
            <span className="stat-icon">
              <CalendarDays size={14} />
            </span>
          </div>
          <div className="stat-value">{counts.all}</div>
          <div className="stat-bottom">Scoped to your account</div>
        </div>
      </div>

      {/* Toolbar & Tabs */}
      <div className="panel panel-body" style={{ padding: "14px 18px", display: "grid", gap: 12 }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <div style={{ position: "relative", flex: "1 1 220px", minWidth: 180 }}>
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
              placeholder="Search code, topic, contact, order…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <button type="button" className="exec-button primary" onClick={openCreateModal}>
            <Plus size={14} /> {isStudent ? "Request session" : "Schedule session"}
          </button>

          <button type="button" className="exec-button ghost" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw size={13} /> {refreshing ? "Refreshing…" : "Refresh"}
          </button>

          {canActAsStaff && (
            <>
              <button type="button" className="exec-button ghost" onClick={handlePrintSchedule}>
                <Printer size={13} /> PDF
              </button>
              <button type="button" className="exec-button ghost" onClick={handleExportCsv}>
                <Download size={13} /> CSV
              </button>
              <button type="button" className="exec-button ghost" onClick={handleExportXlsx}>
                <FileSpreadsheet size={13} /> Excel
              </button>
            </>
          )}
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {(
            [
              { key: "all", label: "All sessions", count: counts.all },
              { key: "action", label: isStudent ? "Pending / Proposed" : "Needs action", count: counts.action },
              { key: "upcoming", label: "Upcoming confirmed", count: counts.upcoming },
              { key: "past", label: "Past & closed", count: counts.past },
            ] as const
          ).map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                style={{
                  border: active ? "1px solid rgba(141,213,195,0.45)" : "1px solid var(--stroke)",
                  background: active ? "rgba(141,213,195,0.14)" : "#101822",
                  color: active ? "var(--mint)" : "var(--muted)",
                  borderRadius: 999,
                  padding: "5px 12px",
                  fontSize: 11,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <span>{t.label}</span>
                <span style={{ opacity: 0.75, fontVariantNumeric: "tabular-nums" }}>{t.count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Session Cards List (great on both mobile phones and desktop screens) */}
      {filtered.length === 0 ? (
        <div className="panel panel-body">
          <div className="empty-state">
            <CalendarDays size={30} />
            <h3>
              {rows.length === 0
                ? isStudent
                  ? "No sessions scheduled yet"
                  : isTutor
                    ? "No coaching sessions assigned yet"
                    : "No appointment requests yet"
                : "No sessions match this view"}
            </h3>
            <p>
              {rows.length === 0
                ? isStudent
                  ? "Request a 1-on-1 tutoring, dissertation coaching, or data analysis session. Pick a preferred slot and time zone — staff will confirm or propose an alternative before anything is locked in."
                  : "Sessions requested by learners or created by staff will appear here with time-zone clarity, meeting links, rescheduling rules, and an audit trail."
                : "Switch to All sessions or clear your search filter to see other appointments."}
            </p>
            <div style={{ marginTop: 18 }}>
              <button type="button" className="exec-button primary" onClick={openCreateModal}>
                <CalendarPlus size={14} />{" "}
                {isStudent ? "Request your first session" : "Schedule a session"}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div style={{ display: "grid", gap: 12 }}>
          {filtered.map((row) => {
            const meta = appointmentStatusMeta(row.status);
            const contact = row.tutor_id ? peopleMap.get(row.tutor_id) : null;
            const learner = row.student_id ? peopleMap.get(row.student_id) : null;
            const order = row.order_id ? orderMap.get(row.order_id) : null;
            const rowNotes = notesByAppointment.get(row.id) || [];
            const isConfirmed = meta.isActiveConfirmed;
            const hasSafeLink = isConfirmed && isSafeHttpUrl(row.meeting_link_placeholder);
            const differentTz = row.timezone && row.timezone !== displayTz;
            const relative = formatRelativeSlot(row.proposed_scheduled_at || row.scheduled_at, nowMs);
            const studentCanAcceptProposal =
              isStudent && row.status === "proposed" && row.proposed_by !== currentUserId;
            const staffNeedsConfirm =
              canActAsStaff &&
              (row.status === "requested" || row.status === "reschedule_requested");

            return (
              <article
                key={row.id}
                className="panel"
                style={{
                  padding: "18px 20px",
                  borderColor:
                    studentCanAcceptProposal || staffNeedsConfirm
                      ? "rgba(213,187,131,0.45)"
                      : isConfirmed
                        ? "rgba(141,213,195,0.28)"
                        : undefined,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "flex-start",
                    gap: 12,
                  }}
                >
                  <div style={{ minWidth: 0, flex: "1 1 280px" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <span className="table-id">{row.appointment_code || row.id.slice(0, 8)}</span>
                      <span className={badgeClass(meta.tone)}>{meta.label}</span>
                      {order?.order_code && (
                        <span className="badge neutral">{order.order_code}</span>
                      )}
                      {relative && !meta.isClosed && (
                        <span className="quiet-note" style={{ color: isConfirmed ? "var(--mint)" : "var(--gold)" }}>
                          · {relative}
                        </span>
                      )}
                    </div>

                    <h3
                      style={{
                        margin: "0 0 4px",
                        fontSize: 16,
                        fontWeight: 500,
                        color: "var(--ink)",
                        fontFamily: "Georgia, 'Times New Roman', serif",
                      }}
                    >
                      {row.title}
                    </h3>
                    <p className="quiet-note" style={{ margin: 0 }}>
                      {sessionTypeLabel(row.session_type)} · {meetingModeLabel(row.meeting_mode)}
                      {row.meeting_provider ? ` (${row.meeting_provider})` : ""}
                    </p>
                  </div>

                  {/* Card Quick Actions */}
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                    {hasSafeLink && (
                      <a
                        href={row.meeting_link_placeholder!}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="exec-button primary"
                      >
                        <Video size={13} /> Join session <ExternalLink size={11} />
                      </a>
                    )}
                    {studentCanAcceptProposal && (
                      <button
                        type="button"
                        className="exec-button primary"
                        onClick={() =>
                          void runRespond(
                            row,
                            "confirm",
                            {},
                            `Confirmed proposed session ${row.appointment_code || ""}!`,
                          )
                        }
                        disabled={actionBusy}
                      >
                        <Check size={13} /> Accept time
                      </button>
                    )}
                    {staffNeedsConfirm && (
                      <button
                        type="button"
                        className="exec-button primary"
                        onClick={() => openDetail(row, "confirm")}
                      >
                        <Check size={13} /> Review &amp; confirm
                      </button>
                    )}
                    <button
                      type="button"
                      className="exec-button ghost"
                      onClick={() => handleDownloadIcs(row)}
                      title="Download optional .ics calendar invite"
                    >
                      <Calendar size={13} /> .ics
                    </button>
                    <button
                      type="button"
                      className="exec-button"
                      onClick={() => openDetail(row, null)}
                    >
                      Details{rowNotes.length > 0 ? ` (${rowNotes.length})` : ""}
                    </button>
                  </div>
                </div>

                {/* Slot & Participants Grid */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                    gap: 12,
                    marginTop: 14,
                    paddingTop: 12,
                    borderTop: "1px solid var(--stroke)",
                    fontSize: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 10, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      {isConfirmed ? "Confirmed date & time" : "Requested date & time"}
                    </div>
                    <div style={{ color: "var(--ink)", fontWeight: 500, marginTop: 2 }}>
                      {formatInTimeZone(row.scheduled_at, displayTz)}
                    </div>
                    <div className="quiet-note">
                      {displayTz} · {row.duration_minutes} min
                      {differentTz && (
                        <span>
                          {" "}
                          ({formatInTimeZone(row.scheduled_at, row.timezone)} {row.timezone})
                        </span>
                      )}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 10, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Assigned contact
                    </div>
                    <div style={{ color: "var(--ink)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                      <User size={12} style={{ color: "var(--mint)" }} />
                      <span>
                        {contact?.full_name || "Pending staff assignment"}
                      </span>
                    </div>
                    {contact?.role && (
                      <div className="quiet-note">{roleShortLabel(contact.role)}</div>
                    )}
                  </div>

                  {canActAsStaff && (
                    <div>
                      <div style={{ fontSize: 10, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                        Learner / client
                      </div>
                      <div style={{ color: "var(--ink)", marginTop: 2 }}>
                        {learner?.full_name || "Enquiry consultation"}
                      </div>
                      <div className="quiet-note">
                        {learner?.student_code || learner?.email || "—"}
                      </div>
                    </div>
                  )}

                  <div>
                    <div style={{ fontSize: 10, color: "var(--dim)", textTransform: "uppercase", letterSpacing: "0.06em" }}>
                      Rescheduling rule
                    </div>
                    <div className="quiet-note" style={{ marginTop: 2, lineHeight: 1.5 }}>
                      {row.reschedule_policy || DEFAULT_RESCHEDULE_POLICY}
                    </div>
                  </div>
                </div>

                {/* Proposed / Reschedule highlight banner */}
                {row.proposed_scheduled_at &&
                  (row.status === "proposed" || row.status === "reschedule_requested") && (
                    <div
                      style={{
                        marginTop: 12,
                        padding: "10px 13px",
                        borderRadius: 7,
                        border: "1px solid rgba(213,187,131,0.4)",
                        background: "rgba(213,187,131,0.08)",
                        fontSize: 12,
                        color: "#f0ddb0",
                      }}
                    >
                      <strong>
                        {row.status === "proposed"
                          ? "Staff proposed alternative time:"
                          : "Requested new reschedule time (tentative):"}
                      </strong>{" "}
                      {formatInTimeZone(row.proposed_scheduled_at, displayTz)} ({displayTz})
                      {row.proposed_note && (
                        <div style={{ color: "var(--ink)", marginTop: 3, fontSize: 11 }}>
                          Note: {row.proposed_note}
                        </div>
                      )}
                    </div>
                  )}

                {row.cancellation_reason &&
                  (row.status === "cancelled" || row.status === "declined" || row.status === "no_show") && (
                    <p className="quiet-note" style={{ marginTop: 10, color: "var(--danger)" }}>
                      Reason: {row.cancellation_reason}
                    </p>
                  )}
              </article>
            );
          })}
        </div>
      )}

      {/* ================================================================
          REQUEST / SCHEDULE APPOINTMENT MODAL
         ================================================================ */}
      {createOpen && (
        <div
          className="workspace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={isStudent ? "Request session" : "Schedule session"}
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="workspace-modal-card"
            style={{ width: "min(700px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header-sticky">
              <div>
                <span className="quiet-note" style={{ color: "var(--gold)", letterSpacing: "0.14em" }}>
                  {isStudent ? "TENTATIVE SESSION REQUEST" : "SCHEDULE COACHING SESSION"}
                </span>
                <h2>{isStudent ? "Request an appointment" : "Schedule or propose a session"}</h2>
                <p className="quiet-note">
                  {isStudent
                    ? "Your preferred slot is not confirmed until an assigned tutor or founder reviews and accepts it."
                    : "Propose a slot for the learner to accept, or mark confirmed only if already agreed in writing."}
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

            <form id="appointment-create-form" onSubmit={handleCreateSubmit} className="modal-scroll-body">
              {prefillEnquiry && cEnquiryId === prefillEnquiry.id && (
                <div className="governance-success" style={{ marginBottom: 14 }}>
                  Linking consultation to enquiry{" "}
                  <strong>{prefillEnquiry.enquiry_code || prefillEnquiry.id.slice(0, 8)}</strong> —{" "}
                  {prefillEnquiry.name} ({prefillEnquiry.email})
                </div>
              )}

              <div className="management-fields">
                {directory.orders.length > 0 && (
                  <label className="management-field wide">
                    Link to an existing order (optional)
                    <select
                      className="workspace-input"
                      value={cOrderId}
                      onChange={(e) => handleSelectOrderInCreate(e.target.value)}
                    >
                      <option value="">Standalone consultation / no linked order</option>
                      {directory.orders.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.order_code || o.id.slice(0, 8)} — {o.subject || "Order"}
                          {canActAsStaff && o.student_full_name ? ` (${o.student_full_name})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {canActAsStaff && (
                  <label className="management-field">
                    Learner / student {cEnquiryId ? "(optional if prospect)" : "*"}
                    <select
                      className="workspace-input"
                      value={cStudentId}
                      onChange={(e) => setCStudentId(e.target.value)}
                      required={!cEnquiryId && !cOrderId}
                    >
                      <option value="">Select learner…</option>
                      {directory.students.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.full_name || st.email}
                          {st.student_code ? ` · ${st.student_code}` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {isStaff && (
                  <label className="management-field">
                    Assign tutor / advisor
                    <select
                      className="workspace-input"
                      value={cTutorId}
                      onChange={(e) => setCTutorId(e.target.value)}
                    >
                      <option value="">Unassigned (assign later)</option>
                      {directory.staff.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.full_name || st.email} ({roleShortLabel(st.role)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <label className="management-field wide">
                  Session title *
                  <input
                    className="workspace-input"
                    required
                    minLength={3}
                    maxLength={160}
                    value={cTitle}
                    onChange={(e) => setCTitle(e.target.value)}
                    placeholder="e.g. Chapter 3 methodology review & sampling plan"
                  />
                </label>

                <label className="management-field">
                  Session type
                  <select
                    className="workspace-input"
                    value={cType}
                    onChange={(e) => setCType(e.target.value)}
                  >
                    {SESSION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  Preferred meeting mode
                  <select
                    className="workspace-input"
                    value={cMode}
                    onChange={(e) => setCMode(e.target.value)}
                  >
                    {MEETING_MODES.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field">
                  {isStudent ? "Preferred date & time *" : "Date & time *"}
                  <input
                    type="datetime-local"
                    className="workspace-input"
                    required
                    value={cDateTime}
                    onChange={(e) => setCDateTime(e.target.value)}
                  />
                </label>

                <label className="management-field">
                  Duration
                  <select
                    className="workspace-input"
                    value={cDuration}
                    onChange={(e) => setCDuration(Number(e.target.value))}
                  >
                    {DURATION_OPTIONS.map((d) => (
                      <option key={d.value} value={d.value}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="management-field wide">
                  Time zone
                  <select
                    className="workspace-input"
                    value={cTimezone}
                    onChange={(e) => setCTimezone(e.target.value)}
                  >
                    {timezoneOptions.map((tz) => (
                      <option key={tz.value} value={tz.value}>
                        {tz.label}
                      </option>
                    ))}
                  </select>
                  <small>Shown alongside the session time for both learner and assigned staff.</small>
                </label>

                {canActAsStaff && (
                  <>
                    <label className="management-field">
                      Meeting provider label (manual, optional)
                      <input
                        className="workspace-input"
                        value={cProvider}
                        onChange={(e) => setCProvider(e.target.value)}
                        placeholder="e.g. Google Meet, Zoom, WhatsApp"
                      />
                    </label>
                    <label className="management-field">
                      Meeting link (https://..., optional)
                      <input
                        type="url"
                        className="workspace-input"
                        value={cLink}
                        onChange={(e) => setCLink(e.target.value)}
                        placeholder="https://meet.google.com/..."
                      />
                    </label>
                    <label className="management-field wide">
                      Location / call instructions (optional)
                      <input
                        className="workspace-input"
                        value={cLocation}
                        onChange={(e) => setCLocation(e.target.value)}
                        placeholder="e.g. 55 Beeston Avenue, Mandara, Harare or dial-in instructions"
                      />
                    </label>
                  </>
                )}

                <label className="management-field wide">
                  Agenda / learning goals
                  <textarea
                    className="workspace-input"
                    rows={3}
                    maxLength={3000}
                    value={cAgenda}
                    onChange={(e) => setCAgenda(e.target.value)}
                    placeholder="Topics, chapters, questions, or software (e.g. SPSS/R/Excel) you want to walk through…"
                  />
                </label>

                {canActAsStaff && (
                  <>
                    <label className="management-field wide">
                      Rescheduling &amp; cancellation rule
                      <input
                        className="workspace-input"
                        maxLength={600}
                        value={cPolicy}
                        onChange={(e) => setCPolicy(e.target.value)}
                      />
                    </label>
                    <label className="management-field wide">
                      Note to learner (optional)
                      <input
                        className="workspace-input"
                        maxLength={1000}
                        value={cProposalNote}
                        onChange={(e) => setCProposalNote(e.target.value)}
                        placeholder="e.g. Please have your draft methodology ready."
                      />
                    </label>
                    <div className="management-field wide">
                      <label className="management-check">
                        <input
                          type="checkbox"
                          checked={cAlreadyAgreed}
                          onChange={(e) => setCAlreadyAgreed(e.target.checked)}
                        />
                        <span>
                          Mark as <strong>Confirmed</strong> immediately (tick ONLY if this exact
                          time is already agreed with the learner; otherwise leave unticked to send
                          as a proposed slot).
                        </span>
                      </label>
                    </div>
                  </>
                )}
              </div>

              {isStudent && (
                <div className="info-note" style={{ marginBottom: 0, marginTop: 14 }}>
                  <Clock size={14} style={{ flexShrink: 0 }} />
                  <span>
                    Submitting saves a <strong>tentative request</strong>. No appointment time or
                    turnaround is guaranteed until staff reviews and confirms it. You will receive
                    an in-app notification once staff responds.
                  </span>
                </div>
              )}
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
                  form="appointment-create-form"
                  className="exec-button primary"
                  disabled={createBusy}
                >
                  {createBusy
                    ? "Submitting…"
                    : isStudent
                      ? "Submit request (tentative)"
                      : cAlreadyAgreed
                        ? "Confirm & save session"
                        : "Send proposed time"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          APPOINTMENT DETAIL & WORKFLOW MODAL
         ================================================================ */}
      {selected && (
        <div
          className="workspace-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Appointment details"
          onClick={() => setSelectedId(null)}
        >
          <div
            className="workspace-modal-card"
            style={{ width: "min(780px, 100%)" }}
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const meta = appointmentStatusMeta(selected.status);
              const contact = selected.tutor_id ? peopleMap.get(selected.tutor_id) : null;
              const learner = selected.student_id ? peopleMap.get(selected.student_id) : null;
              const order = selected.order_id ? orderMap.get(selected.order_id) : null;
              const curStep = stepIndex(selected.status);
              const isConfirmed = meta.isActiveConfirmed;
              const isClosed = Boolean(meta.isClosed);
              const hasSafeLink = isSafeHttpUrl(selected.meeting_link_placeholder);
              const inside12h =
                isConfirmed && isWithinRescheduleNoticeWindow(selected.scheduled_at, 12, nowMs);
              const rowNotes = notesByAppointment.get(selected.id) || [];
              const studentCanAccept =
                isStudent &&
                selected.status === "proposed" &&
                selected.proposed_by !== currentUserId;

              return (
                <>
                  <div className="modal-header-sticky">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                        <span className="table-id">
                          {selected.appointment_code || selected.id.slice(0, 8)}
                        </span>
                        <span className={badgeClass(meta.tone)}>{meta.label}</span>
                        {order?.order_code && (
                          <span className="badge neutral">{order.order_code}</span>
                        )}
                        <span className="quiet-note">rev v{selected.workspace_revision}</span>
                      </div>
                      <h2>{selected.title}</h2>
                      <p className="quiet-note">
                        {sessionTypeLabel(selected.session_type)} ·{" "}
                        {meetingModeLabel(selected.meeting_mode)}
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

                  <div className="modal-scroll-body" style={{ display: "grid", gap: 16 }}>
                    {/* 4-Step Progress Bar */}
                    {curStep >= 0 && (
                      <div className="progress-steps" style={{ margin: 0 }}>
                        {["1. Requested", "2. Staff review", "3. Confirmed", "4. Completed"].map(
                          (label, idx) => (
                            <span
                              key={label}
                              style={
                                idx <= curStep
                                  ? {
                                      borderColor: "rgba(141,213,195,0.45)",
                                      background: "rgba(141,213,195,0.14)",
                                      color: "var(--mint)",
                                    }
                                  : undefined
                              }
                            >
                              {label}
                            </span>
                          ),
                        )}
                      </div>
                    )}

                    {/* Proposed / Reschedule Alert */}
                    {selected.proposed_scheduled_at &&
                      (selected.status === "proposed" ||
                        selected.status === "reschedule_requested") && (
                        <div
                          style={{
                            border: "1px solid rgba(213,187,131,0.45)",
                            background: "rgba(213,187,131,0.1)",
                            borderRadius: 8,
                            padding: "12px 15px",
                            fontSize: 12,
                            color: "#f3dca6",
                          }}
                        >
                          <strong>
                            {selected.status === "proposed"
                              ? "Proposed session slot awaiting learner confirmation:"
                              : "Reschedule requested (tentative until staff accepts):"}
                          </strong>
                          <div style={{ fontSize: 14, color: "var(--ink)", marginTop: 4, fontWeight: 600 }}>
                            {formatInTimeZone(selected.proposed_scheduled_at, displayTz)} ({displayTz})
                          </div>
                          {selected.proposed_note && (
                            <p style={{ margin: "6px 0 0", color: "var(--ink)" }}>
                              Note: {selected.proposed_note}
                            </p>
                          )}
                        </div>
                      )}

                    {/* Key Details Grid */}
                    <dl className="management-readonly-grid" style={{ margin: 0 }}>
                      <div>
                        <dt>{isConfirmed ? "Confirmed time" : "Requested time"}</dt>
                        <dd>
                          <strong>{formatInTimeZone(selected.scheduled_at, displayTz)}</strong>
                          <div className="quiet-note">
                            Displayed in {displayTz}
                            {selected.timezone !== displayTz &&
                              ` · Booked in ${selected.timezone}: ${formatInTimeZone(selected.scheduled_at, selected.timezone)}`}
                          </div>
                        </dd>
                      </div>
                      <div>
                        <dt>Duration &amp; mode</dt>
                        <dd>
                          {selected.duration_minutes} minutes · {meetingModeLabel(selected.meeting_mode)}
                          {selected.meeting_provider && (
                            <div className="quiet-note">Provider: {selected.meeting_provider}</div>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Assigned contact</dt>
                        <dd>
                          {contact?.full_name || "Pending staff assignment"}
                          {contact?.role && (
                            <div className="quiet-note">{roleShortLabel(contact.role)}</div>
                          )}
                        </dd>
                      </div>
                      {canActAsStaff && (
                        <div>
                          <dt>Learner / participant</dt>
                          <dd>
                            {learner?.full_name || "Enquiry consultation"}
                            <div className="quiet-note">
                              {[learner?.student_code, learner?.email, learner?.whatsapp_number]
                                .filter(Boolean)
                                .join(" · ") || "—"}
                            </div>
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt>Meeting link / location</dt>
                        <dd>
                          {hasSafeLink ? (
                            isConfirmed || canActAsStaff ? (
                              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                                <a
                                  href={selected.meeting_link_placeholder!}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-link"
                                >
                                  Open meeting room <ExternalLink size={12} />
                                </a>
                                <button
                                  type="button"
                                  className="exec-button ghost"
                                  style={{ minHeight: 26, padding: "2px 8px" }}
                                  onClick={() => void handleCopyLink(selected)}
                                >
                                  {copiedLinkId === selected.id ? <Check size={11} /> : <Copy size={11} />}
                                  {copiedLinkId === selected.id ? "Copied" : "Copy"}
                                </button>
                              </div>
                            ) : (
                              <span className="quiet-note">Visible once confirmed by staff</span>
                            )
                          ) : selected.meeting_location ? (
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                              <MapPin size={12} /> {selected.meeting_location}
                            </span>
                          ) : (
                            <span className="quiet-note">Added by staff when confirming</span>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Rescheduling rules</dt>
                        <dd>
                          {selected.reschedule_policy || DEFAULT_RESCHEDULE_POLICY}
                          {selected.reschedule_count > 0 && (
                            <div className="quiet-note">
                              Reschedule requests: {selected.reschedule_count}
                            </div>
                          )}
                        </dd>
                      </div>
                    </dl>

                    {selected.agenda && (
                      <div
                        style={{
                          border: "1px solid var(--stroke)",
                          background: "#0f1722",
                          borderRadius: 8,
                          padding: "12px 14px",
                        }}
                      >
                        <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--gold)", letterSpacing: "0.08em", marginBottom: 4 }}>
                          Agenda / Learning Goals
                        </div>
                        <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 12, lineHeight: 1.7 }}>
                          {selected.agenda}
                        </p>
                      </div>
                    )}

                    {selected.session_summary && (
                      <div
                        style={{
                          border: "1px solid rgba(141,213,195,0.35)",
                          background: "rgba(141,213,195,0.07)",
                          borderRadius: 8,
                          padding: "12px 14px",
                        }}
                      >
                        <div style={{ fontSize: 10, textTransform: "uppercase", color: "var(--mint)", letterSpacing: "0.08em", marginBottom: 4 }}>
                          Shared Session Summary &amp; Next Steps
                        </div>
                        <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: 12, lineHeight: 1.7 }}>
                          {selected.session_summary}
                        </p>
                      </div>
                    )}

                    {selected.cancellation_reason && isClosed && (
                      <div className="error-note" style={{ margin: 0 }}>
                        <strong>Closure reason:</strong> {selected.cancellation_reason}
                      </div>
                    )}

                    {/* Action Bar */}
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                      {studentCanAccept && (
                        <button
                          type="button"
                          className="exec-button primary"
                          onClick={() =>
                            void runRespond(
                              selected,
                              "confirm",
                              {},
                              `Session ${selected.appointment_code || ""} confirmed!`,
                            )
                          }
                          disabled={actionBusy}
                        >
                          <Check size={13} /> Accept proposed time
                        </button>
                      )}

                      {canActAsStaff &&
                        !isClosed &&
                        ["requested", "reschedule_requested", "proposed"].includes(selected.status) && (
                          <button
                            type="button"
                            className="exec-button primary"
                            onClick={() => prepareSubAction(selected, "confirm")}
                          >
                            <Check size={13} /> Confirm session
                          </button>
                        )}

                      {canActAsStaff && !isClosed && (
                        <>
                          <button
                            type="button"
                            className="exec-button"
                            onClick={() => prepareSubAction(selected, "propose")}
                          >
                            <CalendarClock size={13} /> Propose new time
                          </button>
                          <button
                            type="button"
                            className="exec-button ghost"
                            onClick={() => prepareSubAction(selected, "details")}
                          >
                            Edit details / link
                          </button>
                        </>
                      )}

                      {canActAsStaff && isConfirmed && (
                        <>
                          <button
                            type="button"
                            className="exec-button"
                            style={{ borderColor: "rgba(141,213,195,0.4)", color: "var(--mint)" }}
                            onClick={() => prepareSubAction(selected, "complete")}
                          >
                            <CheckCircle2 size={13} /> Mark completed
                          </button>
                          <button
                            type="button"
                            className="exec-button ghost"
                            onClick={() => prepareSubAction(selected, "no_show")}
                          >
                            No-show
                          </button>
                        </>
                      )}

                      {!isClosed && (isStudent || isStaff) && (
                        <button
                          type="button"
                          className="exec-button"
                          onClick={() => prepareSubAction(selected, "reschedule")}
                        >
                          <CalendarClock size={13} /> Request reschedule
                        </button>
                      )}

                      {canActAsStaff && !isClosed && selected.status === "requested" && (
                        <button
                          type="button"
                          className="exec-button ghost"
                          style={{ color: "var(--danger)", borderColor: "rgba(241,166,166,0.35)" }}
                          onClick={() => prepareSubAction(selected, "decline")}
                        >
                          <XCircle size={13} /> Decline
                        </button>
                      )}

                      {!isClosed && (
                        <button
                          type="button"
                          className="exec-button ghost"
                          style={{ color: "var(--danger)", borderColor: "rgba(241,166,166,0.35)" }}
                          onClick={() => prepareSubAction(selected, "cancel")}
                        >
                          Cancel session
                        </button>
                      )}

                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => handleDownloadIcs(selected)}
                      >
                        <Calendar size={13} /> Download .ics
                      </button>
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => handlePrintSingle(selected)}
                      >
                        <Printer size={13} /> Print sheet
                      </button>

                      {canActAsStaff && learner?.whatsapp_number && (
                        <a
                          href={buildWhatsAppDirectUrl(
                            learner.whatsapp_number,
                            `Hello ${learner.full_name || ""}, update regarding your session "${selected.title}" (${selected.appointment_code || ""}) scheduled for ${formatInTimeZone(selected.scheduled_at, selected.timezone)} (${selected.timezone}).`,
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="exec-button ghost"
                          style={{ color: "#8ee6af" }}
                        >
                          <MessageCircle size={13} /> WhatsApp learner
                        </a>
                      )}
                      {canActAsStaff && learner?.email && (
                        <a
                          href={buildMailtoUrl(
                            learner.email,
                            `Session ${selected.appointment_code || ""}: ${selected.title}`,
                            `Hello ${learner.full_name || ""},\n\nRegarding your session "${selected.title}" (${selected.appointment_code || ""}) — ${formatInTimeZone(selected.scheduled_at, selected.timezone)} (${selected.timezone}).\n\nWarm regards,\n${brand.name}`,
                          )}
                          className="exec-button ghost"
                        >
                          <Mail size={13} /> Email learner
                        </a>
                      )}
                    </div>

                    {/* Inline Sub-Action Form */}
                    {subAction && (
                      <form
                        onSubmit={handleSubActionSubmit}
                        style={{
                          border: "1px solid rgba(141,213,195,0.35)",
                          background: "#101a26",
                          borderRadius: 9,
                          padding: 16,
                          display: "grid",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <strong style={{ fontSize: 13, color: "var(--mint)" }}>
                            {subAction === "confirm" && "Confirm session & attach meeting details"}
                            {subAction === "propose" && "Propose alternative date & time"}
                            {subAction === "reschedule" && "Request a reschedule (tentative until staff accepts)"}
                            {subAction === "details" && "Edit session details & meeting link"}
                            {subAction === "complete" && "Mark session completed & record summary"}
                            {subAction === "no_show" && "Record participant no-show"}
                            {subAction === "decline" && "Decline session request"}
                            {subAction === "cancel" && "Cancel session"}
                          </strong>
                          <button
                            type="button"
                            className="icon-button"
                            onClick={() => setSubAction(null)}
                            aria-label="Close action"
                          >
                            <X size={14} />
                          </button>
                        </div>

                        {inside12h && (subAction === "reschedule" || subAction === "cancel") && (
                          <div className="error-note" style={{ margin: 0, display: "flex", gap: 8, alignItems: "center" }}>
                            <AlertTriangle size={14} />
                            <span>
                              This confirmed session starts within 12 hours. Please include a brief
                              reason so your assigned contact can respond appropriately.
                            </span>
                          </div>
                        )}

                        {(subAction === "confirm" || subAction === "details") && (
                          <div className="management-fields">
                            {subAction === "details" && (
                              <label className="management-field wide">
                                Title
                                <input
                                  className="workspace-input"
                                  required
                                  value={fTitle}
                                  onChange={(e) => setFTitle(e.target.value)}
                                />
                              </label>
                            )}
                            {subAction === "confirm" && (
                              <label className="management-field">
                                Confirmed date &amp; time *
                                <input
                                  type="datetime-local"
                                  className="workspace-input"
                                  required
                                  value={fTime}
                                  onChange={(e) => setFTime(e.target.value)}
                                />
                              </label>
                            )}
                            <label className="management-field">
                              Duration
                              <select
                                className="workspace-input"
                                value={fDuration}
                                onChange={(e) => setFDuration(Number(e.target.value))}
                              >
                                {DURATION_OPTIONS.map((d) => (
                                  <option key={d.value} value={d.value}>
                                    {d.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            {isStaff && (
                              <label className="management-field">
                                Assigned contact
                                <select
                                  className="workspace-input"
                                  value={fTutorId}
                                  onChange={(e) => setFTutorId(e.target.value)}
                                >
                                  <option value="">Assign to myself / unassigned</option>
                                  {directory.staff.map((st) => (
                                    <option key={st.id} value={st.id}>
                                      {st.full_name || st.email} ({roleShortLabel(st.role)})
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <label className="management-field">
                              Meeting mode
                              <select
                                className="workspace-input"
                                value={fMode}
                                onChange={(e) => setFMode(e.target.value)}
                              >
                                {MEETING_MODES.map((m) => (
                                  <option key={m.value} value={m.value}>
                                    {m.label}
                                  </option>
                                ))}
                              </select>
                            </label>
                            <label className="management-field">
                              Provider label (optional)
                              <input
                                className="workspace-input"
                                value={fProvider}
                                onChange={(e) => setFProvider(e.target.value)}
                                placeholder="e.g. Google Meet, Zoom, WhatsApp"
                              />
                            </label>
                            <label className="management-field">
                              Meeting link (https://..., optional)
                              <input
                                type="url"
                                className="workspace-input"
                                value={fLink}
                                onChange={(e) => setFLink(e.target.value)}
                                placeholder="https://..."
                              />
                            </label>
                            <label className="management-field wide">
                              Location / instructions
                              <input
                                className="workspace-input"
                                value={fLocation}
                                onChange={(e) => setFLocation(e.target.value)}
                                placeholder="Office venue or call instructions"
                              />
                            </label>
                            {subAction === "details" && (
                              <label className="management-field wide">
                                Agenda
                                <textarea
                                  className="workspace-input"
                                  rows={2}
                                  value={fAgenda}
                                  onChange={(e) => setFAgenda(e.target.value)}
                                />
                              </label>
                            )}
                            <label className="management-field wide">
                              Rescheduling rule
                              <input
                                className="workspace-input"
                                value={fPolicy}
                                onChange={(e) => setFPolicy(e.target.value)}
                              />
                            </label>
                          </div>
                        )}

                        {(subAction === "propose" || subAction === "reschedule") && (
                          <div className="management-fields">
                            <label className="management-field">
                              New date &amp; time *
                              <input
                                type="datetime-local"
                                className="workspace-input"
                                required
                                value={fTime}
                                onChange={(e) => setFTime(e.target.value)}
                              />
                            </label>
                            {subAction === "propose" && (
                              <label className="management-field">
                                Duration
                                <select
                                  className="workspace-input"
                                  value={fDuration}
                                  onChange={(e) => setFDuration(Number(e.target.value))}
                                >
                                  {DURATION_OPTIONS.map((d) => (
                                    <option key={d.value} value={d.value}>
                                      {d.label}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            )}
                            <label className="management-field wide">
                              Note / reason
                              <textarea
                                className="workspace-input"
                                rows={2}
                                value={fNote}
                                onChange={(e) => setFNote(e.target.value)}
                                placeholder={
                                  subAction === "propose"
                                    ? "Explain why you are suggesting this slot…"
                                    : "Briefly explain why you need to reschedule…"
                                }
                              />
                            </label>
                          </div>
                        )}

                        {(subAction === "complete" ||
                          subAction === "no_show" ||
                          subAction === "decline" ||
                          subAction === "cancel") && (
                          <label className="management-field">
                            {subAction === "complete"
                              ? "Shared session summary & action items (visible to learner)"
                              : "Reason / note"}
                            <textarea
                              className="workspace-input"
                              rows={3}
                              required={subAction === "decline" || subAction === "cancel"}
                              value={fNote}
                              onChange={(e) => setFNote(e.target.value)}
                              placeholder={
                                subAction === "complete"
                                  ? "Topics covered, recommended readings, next milestones…"
                                  : "Provide a brief, clear reason…"
                              }
                            />
                          </label>
                        )}

                        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                          <button
                            type="button"
                            className="exec-button ghost"
                            onClick={() => setSubAction(null)}
                          >
                            Back
                          </button>
                          <button type="submit" className="exec-button primary" disabled={actionBusy}>
                            {actionBusy ? "Saving…" : "Confirm action"}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Notes Thread */}
                    <div
                      style={{
                        borderTop: "1px solid var(--stroke)",
                        paddingTop: 14,
                        display: "grid",
                        gap: 10,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 12, fontWeight: 600 }}>
                        <MessageSquare size={14} style={{ color: "var(--mint)" }} />
                        <span>Session notes ({rowNotes.length})</span>
                      </div>

                      {rowNotes.length === 0 ? (
                        <p className="quiet-note" style={{ margin: 0 }}>
                          No notes yet. Share preparation instructions, questions, or post-session links here.
                        </p>
                      ) : (
                        <div style={{ display: "grid", gap: 8 }}>
                          {rowNotes.map((n) => {
                            const author = peopleMap.get(n.author_id);
                            return (
                              <div
                                key={n.id}
                                style={{
                                  border: n.is_internal
                                    ? "1px solid rgba(213,187,131,0.4)"
                                    : "1px solid var(--stroke)",
                                  background: n.is_internal ? "rgba(213,187,131,0.06)" : "#0f1722",
                                  borderRadius: 7,
                                  padding: "9px 12px",
                                }}
                              >
                                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", marginBottom: 4 }}>
                                  <strong style={{ fontSize: 11 }}>
                                    {author?.full_name || (n.author_id === currentUserId ? "You" : "Participant")}
                                  </strong>
                                  {author?.role && (
                                    <span className="quiet-note">{roleShortLabel(author.role)}</span>
                                  )}
                                  {n.is_internal && (
                                    <span className="badge amber" style={{ display: "inline-flex", gap: 3 }}>
                                      <Lock size={9} /> Internal staff note
                                    </span>
                                  )}
                                  <span className="quiet-note" style={{ marginLeft: "auto" }}>
                                    {formatReadableDateTime(n.created_at)}
                                  </span>
                                </div>
                                <p style={{ margin: 0, fontSize: 12, whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                                  {n.body}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <form onSubmit={handleAddNote} style={{ display: "grid", gap: 8 }}>
                        <textarea
                          className="workspace-input"
                          rows={2}
                          maxLength={3000}
                          placeholder={
                            canActAsStaff && noteInternal
                              ? "Write a private internal staff note (hidden from learner)…"
                              : "Add a shared note about this session…"
                          }
                          value={noteBody}
                          onChange={(e) => setNoteBody(e.target.value)}
                        />
                        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
                          {canActAsStaff ? (
                            <label className="management-check" style={{ minHeight: 0, fontSize: 11 }}>
                              <input
                                type="checkbox"
                                checked={noteInternal}
                                onChange={(e) => setNoteInternal(e.target.checked)}
                              />
                              <span>Internal staff note (hidden from learner)</span>
                            </label>
                          ) : (
                            <span className="quiet-note">Visible to you and your assigned contact.</span>
                          )}
                          <button
                            type="submit"
                            className="exec-button"
                            disabled={noteBusy || !noteBody.trim()}
                          >
                            <Send size={12} /> {noteBusy ? "Posting…" : "Post note"}
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>

                  <div className="modal-footer-sticky">
                    {actionFeedback && (
                      <div
                        className={`management-feedback ${actionFeedback.kind === "err" ? "is-error" : ""}`}
                      >
                        {actionFeedback.text}
                      </div>
                    )}
                    <div className="modal-footer-row" style={{ justifyContent: "flex-end" }}>
                      <button
                        type="button"
                        className="exec-button ghost"
                        onClick={() => setSelectedId(null)}
                      >
                        Close
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
