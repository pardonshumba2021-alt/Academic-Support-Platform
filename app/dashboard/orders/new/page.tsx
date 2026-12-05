"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import ModuleHeading from "@/components/workspace/ModuleHeading";

type ServiceOption = { id: string; title: string };

export default function NewOrder() {
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [loadingServices, setLoadingServices] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);

  useEffect(() => {
    let active = true;
    createClient()
      .from("services")
      .select("id,title")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setMsg(`Unable to load services (${error.code || "unavailable"}). Please refresh.`);
          setIsError(true);
        } else {
          setServices((data || []) as ServiceOption[]);
        }
        setLoadingServices(false);
      });
    return () => {
      active = false;
    };
  }, []);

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
    setBusy(true);
    setMsg("");
    setIsError(false);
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
      const { error } = await supabase.from("orders").insert({
        student_id: user.id,
        service_id: serviceId,
        academic_level: String(fd.get("level") || "").trim(),
        subject: String(fd.get("subject") || "").trim(),
        requested_support: String(fd.get("support") || "").trim(),
        deadline: String(fd.get("deadline") || "").trim(),
        referencing_style: String(fd.get("ref") || "").trim(),
        instructions: String(fd.get("instructions") || "").trim(),
        status: "submitted",
      });
      if (error) {
        setMsg(error.message);
        setIsError(true);
      } else {
        form.reset();
        setMsg(
          "Enquiry submitted. Staff will review feasibility and send a written quote. Turnaround is not confirmed until staff accept.",
        );
        setIsError(false);
      }
    } catch {
      setMsg("Unable to submit your enquiry right now. Please check your connection and try again.");
      setIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ModuleHeading
        section="YOUR LEARNING"
        title="Start a new learning enquiry."
        description="Describe the learning support you need. Final scope, quote, and turnaround are confirmed in writing after staff review."
      />
      <section className="panel" style={{ maxWidth: 760 }}>
        <form onSubmit={submit} className="panel-body">
          <div className="management-fields">
            <label className="management-field wide">
              <span>Service *</span>
              <select
                name="service_id"
                required
                disabled={busy || loadingServices || services.length === 0}
                className="workspace-input"
              >
                {loadingServices ? (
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
                <option>Secondary</option>
                <option>Undergraduate</option>
                <option>Postgraduate</option>
              </select>
            </label>
            <label className="management-field">
              <span>Subject *</span>
              <input name="subject" required maxLength={200} disabled={busy} className="workspace-input" />
            </label>
            <label className="management-field wide">
              <span>Requested support *</span>
              <input
                name="support"
                required
                maxLength={300}
                disabled={busy}
                className="workspace-input"
                placeholder="e.g. Tutoring in statistics, research methodology guidance…"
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
                <option>Other</option>
              </select>
            </label>
            <label className="management-field wide">
              <span>Learning goals &amp; notes</span>
              <textarea
                name="instructions"
                rows={4}
                maxLength={5000}
                disabled={busy}
                className="workspace-input"
                placeholder="Share your goals and questions. Do not paste sensitive identity, health, or payment details."
              />
            </label>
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
                  . I understand the platform supports my learning and authorship and will not write
                  assessed work for me.
                </span>
              </span>
            </label>
          </div>
          <p className="quiet-note" style={{ marginTop: 12 }}>
            A written quote showing currency, inclusions, validity, and any fees is issued after
            staff review. Online payment processing is not enabled by this release.
          </p>
          <div className="management-actions">
            <button
              className="exec-button primary"
              disabled={busy || loadingServices || services.length === 0}
            >
              {busy ? "Submitting…" : "Submit enquiry"}
            </button>
            <Link href="/dashboard/orders" className="exec-button ghost">
              View my orders
            </Link>
          </div>
          {msg && (
            <p
              role={isError ? "alert" : "status"}
              className={`management-feedback${isError ? " is-error" : ""}`}
            >
              {msg}
            </p>
          )}
        </form>
      </section>
    </>
  );
}
