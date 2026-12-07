"use client";
import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { Paperclip, Trash2, MessageCircle, Mail, CheckCircle2, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import {
  ACCEPTED_ORDER_FILE_ATTR,
  BLOCKED_FILE_EXT_RE,
  COUNTRY_DIAL_CODES,
  INSTITUTION_TYPES,
  MAX_ORDER_FILE_BYTES,
  formatFileSize,
  normalizeWhatsAppE164,
  sanitizeFileName,
} from "@/lib/constants/countries";

type ServiceOption = { id: string; title: string };
type ManualLink = { label: string; target: string; status: string; url: string };

export default function NewOrder() {
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [loadingInit, setLoadingInit] = useState(true);
  const [busy, setBusy] = useState(false);

  // Student contact & academic profile snapshot
  const [studentCode, setStudentCode] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [country, setCountry] = useState("Zimbabwe");
  const [city, setCity] = useState("");
  const [dialCode, setDialCode] = useState("+263");
  const [whatsappLocal, setWhatsappLocal] = useState("");
  const [institutionType, setInstitutionType] = useState("University");
  const [institutionName, setInstitutionName] = useState("");

  // Optional initial files to attach right away
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<{
    orderCode: string;
    studentCode: string;
    waLinks: ManualLink[];
    emLinks: ManualLink[];
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function init() {
      const supabase = createClient();
      const [svcRes, userRes] = await Promise.all([
        supabase.from("services").select("id,title").eq("is_active", true).order("sort_order"),
        supabase.auth.getUser(),
      ]);
      if (!active) return;
      if (svcRes.error) {
        setMsg(`Unable to load services (${svcRes.error.code || "unavailable"}). Please refresh.`);
        setIsError(true);
      } else {
        const deduped: ServiceOption[] = [];
        const seen = new Set<string>();
        for (const s of (svcRes.data || []) as ServiceOption[]) {
          const key = String(s.title || "")
            .trim()
            .toLowerCase()
            .replace(/s$/, "");
          if (key && seen.has(key)) continue;
          if (key) seen.add(key);
          deduped.push(s);
        }
        setServices(deduped);
      }

      if (userRes.data.user) {
        const { data: prof } = await supabase
          .from("profiles")
          .select(
            "student_code,full_name,email,phone_country_code,whatsapp_number,phone,country,city,institution_type,institution_name",
          )
          .eq("id", userRes.data.user.id)
          .maybeSingle();
        if (active && prof) {
          setStudentCode(prof.student_code || "");
          setFullName(prof.full_name || "");
          setEmail(prof.email || userRes.data.user.email || "");
          if (prof.country) setCountry(prof.country);
          if (prof.city) setCity(prof.city);
          if (prof.phone_country_code) setDialCode(prof.phone_country_code);
          if (prof.whatsapp_number || prof.phone) {
            setWhatsappLocal(prof.whatsapp_number || prof.phone || "");
          }
          if (prof.institution_type) setInstitutionType(prof.institution_type);
          if (prof.institution_name) setInstitutionName(prof.institution_name);
        }
      }
      setLoadingInit(false);
    }
    init();
    return () => {
      active = false;
    };
  }, []);

  function onCountryChange(next: string) {
    setCountry(next);
    const hit = COUNTRY_DIAL_CODES.find((c) => c.country === next);
    if (hit && hit.dial !== "+") setDialCode(hit.dial);
  }

  function handlePickFiles(list: FileList | null) {
    if (!list) return;
    const rejected: string[] = [];
    const ok: File[] = [];
    for (const f of Array.from(list)) {
      if (BLOCKED_FILE_EXT_RE.test(f.name)) {
        rejected.push(`${f.name} (blocked file type)`);
      } else if (f.size > MAX_ORDER_FILE_BYTES) {
        rejected.push(`${f.name} (over 50 MB)`);
      } else {
        ok.push(f);
      }
    }
    if (rejected.length) {
      setMsg(`Skipped: ${rejected.join("; ")}`);
      setIsError(true);
    }
    if (ok.length) setAttachedFiles((prev) => [...prev, ...ok]);
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (!fd.get("integrity_ack")) {
      setMsg("You must acknowledge the Academic Integrity Policy.");
      setIsError(true);
      return;
    }
    const serviceId = String(fd.get("service_id") || "").trim();
    if (!serviceId) {
      setMsg("Please select a service.");
      setIsError(true);
      return;
    }
    const cleanWa = normalizeWhatsAppE164(dialCode, whatsappLocal);
    if (!cleanWa || cleanWa.replace(/\D/g, "").length < 8) {
      setMsg("Please enter a valid WhatsApp phone number with country code so we can send your documents.");
      setIsError(true);
      return;
    }

    setBusy(true);
    setMsg("");
    setIsError(false);
    setCreatedOrder(null);
    try {
      const supabase = createClient();
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();
      if (authError || !user) {
        setMsg("Your session expired. Please log in again.");
        setIsError(true);
        return;
      }

      // Sync latest contact details back to profile too
      await supabase
        .from("profiles")
        .update({
          full_name: fullName.trim() || undefined,
          phone_country_code: dialCode.trim(),
          phone: cleanWa,
          whatsapp_number: cleanWa,
          country: country.trim(),
          city: city.trim(),
          institution_type: institutionType.trim(),
          institution_name: institutionName.trim() || null,
        })
        .eq("id", user.id);

      const { data: inserted, error } = await supabase
        .from("orders")
        .insert({
          student_id: user.id,
          service_id: serviceId,
          academic_level: String(fd.get("level") || "").trim(),
          subject: String(fd.get("subject") || "").trim(),
          requested_support: String(fd.get("support") || "").trim(),
          deadline: String(fd.get("deadline") || "").trim(),
          referencing_style: String(fd.get("ref") || "").trim(),
          instructions: String(fd.get("instructions") || "").trim(),
          status: "submitted",
          student_full_name: fullName.trim(),
          student_email: email.trim().toLowerCase(),
          student_phone_country_code: dialCode.trim(),
          student_whatsapp: cleanWa,
          student_country: country.trim(),
          student_city: city.trim(),
          student_institution_type: institutionType.trim(),
          student_institution_name: institutionName.trim() || null,
        })
        .select("id,order_code,student_code")
        .single();

      if (error || !inserted) {
        setMsg(error?.message || "Could not submit your order.");
        setIsError(true);
        return;
      }

      // Upload any attached initial files directly to private-files bucket
      const uploadedNames: string[] = [];
      const fileErrors: string[] = [];
      for (const file of attachedFiles) {
        const safe = sanitizeFileName(file.name);
        const path = `orders/${inserted.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
        const { error: upErr } = await supabase.storage
          .from("private-files")
          .upload(path, file, {
            cacheControl: "3600",
            upsert: false,
            contentType: file.type || "application/octet-stream",
          });
        if (upErr) {
          fileErrors.push(`${file.name} (${upErr.message})`);
          continue;
        }
        const { error: metaErr } = await supabase.from("order_files").insert({
          order_id: inserted.id,
          file_name: file.name,
          file_path: path,
          file_size: file.size,
          mime_type: file.type || "application/octet-stream",
          file_category: "student_brief",
          description: "Attached on order submission",
          is_deliverable: false,
        });
        if (metaErr) {
          await supabase.storage.from("private-files").remove([path]).catch(() => {});
          fileErrors.push(`${file.name} (${metaErr.message})`);
          continue;
        }
        uploadedNames.push(file.name);
      }

      // Trigger multi-channel notifications to ALL team WhatsApp numbers & emails!
      let waLinks: ManualLink[] = [];
      let emLinks: ManualLink[] = [];
      let autoNote = "";
      try {
        const res = await fetch("/api/notifications/dispatch", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventType: "new_order",
            orderId: inserted.id,
            fileNames: uploadedNames,
          }),
        });
        const d = await res.json().catch(() => ({}));
        if (res.ok && d.ok) {
          const s = d.summary;
          if (s?.whatsapp?.sent || s?.email?.sent) {
            autoNote = ` Sent ${s.whatsapp.sent || 0} WhatsApp & ${s.email.sent || 0} email alerts automatically to the ASP team.`;
          } else {
            autoNote = " The ASP team has been notified inside the platform. You can also send an instant WhatsApp ping below.";
          }
          waLinks = (d.manualLinks?.whatsapp || []).filter((l: ManualLink) => l.status !== "sent");
          emLinks = (d.manualLinks?.email || []).filter((l: ManualLink) => l.status !== "sent");
        }
      } catch {
        autoNote = " Order saved; you can also ping our team directly via WhatsApp.";
      }

      setCreatedOrder({
        orderCode: inserted.order_code,
        studentCode: inserted.student_code || studentCode,
        waLinks,
        emLinks,
      });
      setAttachedFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      form.reset();
      setMsg(
        `Order ${inserted.order_code} submitted!${uploadedNames.length ? ` Attached ${uploadedNames.length} file(s).` : ""}${autoNote}${fileErrors.length ? ` Some files failed: ${fileErrors.join("; ")}. You can re-upload them under My Orders.` : ""}`,
      );
      setIsError(false);
    } catch {
      setMsg("Unable to submit your order right now. Please check your connection and try again.");
      setIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ModuleHeading
        section={`YOUR LEARNING${studentCode ? ` · ${studentCode}` : ""}`}
        title="Start a new order."
        description="Confirm your contact & institution details, describe your request, and optionally attach PDF, Word, Excel, CSV, or photos. Our team is alerted immediately."
      />
      <section className="panel" style={{ maxWidth: 860 }}>
        <form onSubmit={submit} className="panel-body" style={{ display: "grid", gap: 22 }}>
          {/* Section 1: Student Contact & Institution Details */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
              <h2 style={{ fontFamily: "Georgia, serif", fontSize: 17, margin: 0 }}>
                1. Student Identity, Contact &amp; Institution
              </h2>
              {studentCode && (
                <span className="badge gold" style={{ fontFamily: "monospace" }}>
                  Student ID: {studentCode}
                </span>
              )}
            </div>
            <div className="management-fields">
              <label className="management-field">
                <span>Full name *</span>
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  disabled={busy || loadingInit}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="workspace-input"
                  placeholder="Your full name"
                />
              </label>
              <label className="management-field">
                <span>Email address (for document delivery) *</span>
                <input
                  type="email"
                  required
                  disabled={busy || loadingInit}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="workspace-input"
                  placeholder="you@example.com"
                />
              </label>
              <label className="management-field">
                <span>Country *</span>
                <select
                  required
                  disabled={busy || loadingInit}
                  value={country}
                  onChange={(e) => onCountryChange(e.target.value)}
                  className="workspace-input"
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={c.iso} value={c.country}>
                      {c.country}
                    </option>
                  ))}
                </select>
              </label>
              <label className="management-field">
                <span>City / Town *</span>
                <input
                  required
                  maxLength={100}
                  disabled={busy || loadingInit}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="workspace-input"
                  placeholder="e.g. Harare, Bulawayo, Pretoria, London"
                />
              </label>
              <label className="management-field wide">
                <span>WhatsApp phone number (with country code) *</span>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <select
                    aria-label="WhatsApp country dial code"
                    disabled={busy || loadingInit}
                    value={dialCode}
                    onChange={(e) => setDialCode(e.target.value)}
                    className="workspace-input"
                    style={{ width: 175, flexShrink: 0 }}
                  >
                    {COUNTRY_DIAL_CODES.map((c) => (
                      <option key={`${c.iso}-${c.dial}`} value={c.dial}>
                        {c.iso} {c.dial} · {c.country}
                      </option>
                    ))}
                  </select>
                  <input
                    type="tel"
                    required
                    disabled={busy || loadingInit}
                    value={whatsappLocal}
                    onChange={(e) => setWhatsappLocal(e.target.value)}
                    className="workspace-input"
                    style={{ flex: "1 1 200px" }}
                    placeholder="77 123 4567 or +263771234567"
                  />
                </div>
                <small className="quiet-note">
                  Normalized WhatsApp:{" "}
                  <strong>{normalizeWhatsAppE164(dialCode, whatsappLocal) || "—"}</strong>
                </small>
              </label>
              <label className="management-field">
                <span>Institution type</span>
                <select
                  disabled={busy || loadingInit}
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  className="workspace-input"
                >
                  {INSTITUTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
              <label className="management-field">
                <span>University / College / School / Institution (if applicable)</span>
                <input
                  maxLength={180}
                  disabled={busy || loadingInit}
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  className="workspace-input"
                  placeholder="e.g. University of Zimbabwe, MSU, NUST, Polytechnic, High School…"
                />
              </label>
            </div>
          </div>

          {/* Section 2: Order Details */}
          <div style={{ borderTop: "1px solid var(--stroke)", paddingTop: 18 }}>
            <h2 style={{ fontFamily: "Georgia, serif", fontSize: 17, margin: "0 0 12px" }}>
              2. Request Details
            </h2>
            <div className="management-fields">
              <label className="management-field wide">
                <span>Service *</span>
                <select
                  name="service_id"
                  required
                  disabled={busy || loadingInit || services.length === 0}
                  className="workspace-input"
                >
                  {loadingInit ? (
                    <option value="">Loading services…</option>
                  ) : services.length === 0 ? (
                    <option value="">No active services available</option>
                  ) : (
                    services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))
                  )}
                </select>
              </label>
              <label className="management-field">
                <span>Academic level</span>
                <select name="level" disabled={busy} className="workspace-input">
                  <option>Primary</option>
                  <option>Secondary / High School</option>
                  <option>Certificate / Diploma</option>
                  <option>Undergraduate</option>
                  <option>Postgraduate / Masters</option>
                  <option>Doctoral / PhD</option>
                  <option>Professional / Other</option>
                </select>
              </label>
              <label className="management-field">
                <span>Subject / Course *</span>
                <input
                  name="subject"
                  required
                  maxLength={200}
                  disabled={busy}
                  className="workspace-input"
                  placeholder="e.g. Forensic Accounting, Social Work, Dissertation…"
                />
              </label>
              <label className="management-field wide">
                <span>Requested support *</span>
                <input
                  name="support"
                  required
                  maxLength={300}
                  disabled={busy}
                  className="workspace-input"
                  placeholder="e.g. Research methodology guidance, SPSS/Excel data analysis, proofreading…"
                />
              </label>
              <label className="management-field">
                <span>Target deadline *</span>
                <input name="deadline" type="date" required disabled={busy} className="workspace-input" />
              </label>
              <label className="management-field">
                <span>Referencing style</span>
                <select name="ref" disabled={busy} className="workspace-input">
                  <option>Harvard</option>
                  <option>APA</option>
                  <option>MLA</option>
                  <option>Chicago</option>
                  <option>Vancouver</option>
                  <option>OSCOLA</option>
                  <option>IEEE</option>
                  <option>Other / Not applicable</option>
                </select>
              </label>
              <label className="management-field wide">
                <span>Learning goals, instructions &amp; notes</span>
                <textarea
                  name="instructions"
                  rows={4}
                  maxLength={5000}
                  disabled={busy}
                  className="workspace-input"
                  placeholder="Share your goals, rubric requirements, word count, and questions."
                />
              </label>
            </div>
          </div>

          {/* Section 3: Optional File Attachments */}
          <div style={{ borderTop: "1px solid var(--stroke)", paddingTop: 18 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
              <div>
                <h2 style={{ fontFamily: "Georgia, serif", fontSize: 17, margin: 0 }}>
                  3. Attach Files (Optional — up to 50 MB each)
                </h2>
                <p className="quiet-note" style={{ margin: "3px 0 0" }}>
                  PDF, Word (.doc/.docx), Excel (.xls/.xlsx), CSV, PowerPoint, Photos
                  (JPG/PNG/HEIC), TXT, ZIP, SPSS/Stata/R/Python. You can also upload more files later.
                </p>
              </div>
              <button
                type="button"
                className="exec-button ghost"
                disabled={busy}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={14} /> Attach files
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept={ACCEPTED_ORDER_FILE_ATTR}
                style={{ display: "none" }}
                onChange={(e) => handlePickFiles(e.target.files)}
              />
            </div>

            {attachedFiles.length > 0 && (
              <div style={{ display: "grid", gap: 6, marginTop: 12 }}>
                {attachedFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 10,
                      padding: "7px 11px",
                      borderRadius: 6,
                      background: "#101823",
                      border: "1px solid var(--stroke)",
                      fontSize: 12,
                    }}
                  >
                    <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {f.name} <span className="badge neutral">{formatFileSize(f.size)}</span>
                    </span>
                    <button
                      type="button"
                      className="icon-button"
                      disabled={busy}
                      aria-label={`Remove ${f.name}`}
                      onClick={() => setAttachedFiles((prev) => prev.filter((_, i) => i !== idx))}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Payment Terms Note */}
          <div
            className="management-field wide"
            style={{
              padding: "11px 14px",
              borderRadius: 10,
              border: "1px solid rgba(14, 124, 123, 0.35)",
              background: "rgba(14, 124, 123, 0.08)",
              fontSize: 12.5,
              lineHeight: 1.55,
            }}
          >
            <strong>Standard payment terms:</strong> Submitting an order is free and receives a written
            quote after review. Once approved, a <strong>50% deposit</strong> is required prior to
            commencement of work on all services, with the remaining <strong>50% balance</strong>{" "}
            settled in full prior to delivery and release of the finished task.{" "}
            <Link href="/payments" target="_blank" className="text-link" style={{ display: "inline" }}>
              View payment methods →
            </Link>
          </div>

          {/* Integrity Ack */}
          <label className="management-field wide">
            <span className="management-check" style={{ alignItems: "flex-start" }}>
              <input type="checkbox" name="integrity_ack" required disabled={busy} style={{ marginTop: 3 }} />
              <span>
                I acknowledge the{" "}
                <Link href="/integrity-policy" target="_blank" className="text-link" style={{ display: "inline" }}>
                  Academic Integrity Policy
                </Link>{" "}
                and{" "}
                <Link href="/privacy" target="_blank" className="text-link" style={{ display: "inline" }}>
                  Privacy Notice
                </Link>
                . I understand the platform supports my learning and authorship and will notify me on
                my WhatsApp / email when work or feedback is uploaded.
              </span>
            </span>
          </label>

          <div className="management-actions">
            <button
              className="exec-button primary"
              disabled={busy || loadingInit || services.length === 0}
            >
              {busy ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Submitting order &amp; notifying team…
                </>
              ) : (
                "Submit order"
              )}
            </button>
            <Link href="/dashboard/orders" className="exec-button ghost">
              View my orders
            </Link>
          </div>

          {msg && (
            <div
              role={isError ? "alert" : "status"}
              className={`management-feedback${isError ? " is-error" : ""}`}
              style={{ display: "grid", gap: 10 }}
            >
              <div style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
                {!isError && <CheckCircle2 size={16} color="#8dd5c3" style={{ flexShrink: 0, marginTop: 2 }} />}
                <span>{msg}</span>
              </div>
              {createdOrder && (
                <div style={{ display: "grid", gap: 8 }}>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                    <span className="badge green" style={{ fontFamily: "monospace" }}>
                      Order ID: {createdOrder.orderCode}
                    </span>
                    <span className="badge gold" style={{ fontFamily: "monospace" }}>
                      Student ID: {createdOrder.studentCode}
                    </span>
                    <Link
                      href={`/dashboard/orders?order=${encodeURIComponent(createdOrder.orderCode)}`}
                      className="exec-button ghost"
                      style={{ padding: "4px 10px", fontSize: 11 }}
                    >
                      Open order &amp; files →
                    </Link>
                  </div>
                  {(createdOrder.waLinks.length > 0 || createdOrder.emLinks.length > 0) && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
                      {createdOrder.waLinks.map((l) => (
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
                      {createdOrder.emLinks.slice(0, 2).map((l) => (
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
            </div>
          )}
        </form>
      </section>
    </>
  );
}
