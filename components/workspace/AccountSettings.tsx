"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { LockKeyhole, UserRound, ShieldCheck, ArrowUpRight, LoaderCircle, Save } from "lucide-react";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import { createClient } from "@/lib/supabase/client";
import {
  COUNTRY_DIAL_CODES,
  INSTITUTION_TYPES,
  normalizeWhatsAppE164,
} from "@/lib/constants/countries";

export default function AccountSettings({ student = false }: { student?: boolean }) {
  const [studentCode, setStudentCode] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [country, setCountry] = useState("Zimbabwe");
  const [city, setCity] = useState("");
  const [dialCode, setDialCode] = useState("+263");
  const [whatsapp, setWhatsapp] = useState("");
  const [institutionType, setInstitutionType] = useState("University");
  const [institutionName, setInstitutionName] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const s = createClient();
        const {
          data: { user },
          error: authError,
        } = await s.auth.getUser();
        if (authError || !user) throw Error("The account session is unavailable.");
        const { data, error } = await s
          .from("profiles")
          .select(
            "student_code,full_name,email,role,phone_country_code,whatsapp_number,phone,country,city,institution_type,institution_name",
          )
          .eq("id", user.id)
          .single();
        if (error) throw Error(`Profile could not be loaded (${error.code}).`);
        if (active) {
          setStudentCode(data.student_code || "");
          setName(data.full_name || "");
          setEmail(data.email || "");
          setRole(data.role || "");
          if (data.country) setCountry(data.country);
          setCity(data.city || "");
          if (data.phone_country_code) setDialCode(data.phone_country_code);
          setWhatsapp(data.whatsapp_number || data.phone || "");
          if (data.institution_type) setInstitutionType(data.institution_type);
          setInstitutionName(data.institution_name || "");
          setLoaded(true);
        }
      } catch (e) {
        if (active) {
          setMessage(e instanceof Error ? e.message : "Unable to load your profile.");
          setIsError(true);
        }
      } finally {
        if (active) setBusy(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  function onCountryChange(next: string) {
    setCountry(next);
    const hit = COUNTRY_DIAL_CODES.find((c) => c.country === next);
    if (hit && hit.dial !== "+") setDialCode(hit.dial);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage("");
    setIsError(false);
    try {
      const s = createClient();
      const {
        data: { user },
        error: authError,
      } = await s.auth.getUser();
      if (authError || !user) throw Error("Please sign in again.");
      const cleanName = name.trim();
      if (cleanName.length < 2 || cleanName.length > 120) {
        throw Error("Use a name between 2 and 120 characters.");
      }
      const normWa = whatsapp.trim() ? normalizeWhatsAppE164(dialCode, whatsapp) : null;
      const { data, error } = await s
        .from("profiles")
        .update({
          full_name: cleanName,
          phone_country_code: dialCode.trim() || null,
          phone: normWa,
          whatsapp_number: normWa,
          country: country.trim() || null,
          city: city.trim() || null,
          institution_type: institutionType.trim() || null,
          institution_name: institutionName.trim() || null,
        })
        .eq("id", user.id)
        .select("id,whatsapp_number");
      if (error) throw Error(`Save failed (${error.code}): ${error.message}`);
      if (!data?.length) throw Error("No permitted profile was updated.");
      if (data[0]?.whatsapp_number) setWhatsapp(data[0].whatsapp_number);
      setMessage(
        "Your profile, WhatsApp contact, and institution details were saved. Future orders will auto-fill from here.",
      );
      setIsError(false);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to save.");
      setIsError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ModuleHeading
        section={student ? "SETTINGS & PRIVACY" : "WORKSPACE SETTINGS"}
        title="Make the essentials yours."
        description={
          student
            ? "Keep your WhatsApp number (with country code), location, and university/college/school up to date so our team can deliver completed work and notifications."
            : "Manage your profile, WhatsApp alert number, and contact details safely."
        }
      />
      <div className="bottom-grid">
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Your profile &amp; academic details</h2>
              <p>
                {studentCode ? (
                  <>
                    Assigned ASP ID:{" "}
                    <strong style={{ fontFamily: "monospace", color: "var(--gold)" }}>
                      {studentCode}
                    </strong>
                  </>
                ) : (
                  "Update your contact and institution fields below."
                )}
              </p>
            </div>
            <UserRound size={18} color="#b4d4c3" />
          </div>
          <form className="panel-body" onSubmit={save} style={{ display: "grid", gap: 14 }}>
            <div className="management-fields">
              <label className="management-field">
                <span>ASP Member / Student ID (assigned)</span>
                <input
                  className="workspace-input"
                  style={{ opacity: 0.75, fontFamily: "monospace" }}
                  value={studentCode || "—"}
                  disabled
                />
              </label>
              <label className="management-field">
                <span>Current role</span>
                <input className="workspace-input" style={{ opacity: 0.7 }} value={role} disabled />
              </label>
              <label className="management-field">
                <span>Full name *</span>
                <input
                  className="workspace-input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  minLength={2}
                  maxLength={120}
                  disabled={!loaded || busy}
                />
              </label>
              <label className="management-field">
                <span>Email address</span>
                <input className="workspace-input" style={{ opacity: 0.7 }} value={email} disabled />
              </label>
              <label className="management-field">
                <span>Country</span>
                <select
                  className="workspace-input"
                  value={country}
                  onChange={(e) => onCountryChange(e.target.value)}
                  disabled={!loaded || busy}
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={c.iso} value={c.country}>
                      {c.country}
                    </option>
                  ))}
                </select>
              </label>
              <label className="management-field">
                <span>City / Town</span>
                <input
                  className="workspace-input"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Harare"
                  disabled={!loaded || busy}
                />
              </label>
              <label className="management-field">
                <span>WhatsApp country dial code</span>
                <select
                  className="workspace-input"
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  disabled={!loaded || busy}
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={`${c.iso}-${c.dial}`} value={c.dial}>
                      {c.iso} {c.dial} ({c.country})
                    </option>
                  ))}
                </select>
              </label>
              <label className="management-field">
                <span>WhatsApp phone number</span>
                <input
                  type="tel"
                  className="workspace-input"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="+263771234567"
                  disabled={!loaded || busy}
                />
              </label>
              <label className="management-field">
                <span>Institution type</span>
                <select
                  className="workspace-input"
                  value={institutionType}
                  onChange={(e) => setInstitutionType(e.target.value)}
                  disabled={!loaded || busy}
                >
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
                  value={institutionName}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  placeholder="e.g. University of Zimbabwe, NUST, MSU, High School…"
                  disabled={!loaded || busy}
                />
              </label>
            </div>

            <div className="management-actions">
              <button className="exec-button primary" disabled={!loaded || busy}>
                {busy ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />}
                Save profile
              </button>
            </div>
            {message && (
              <p
                className={`management-feedback${isError ? " is-error" : ""}`}
                role={isError ? "alert" : "status"}
              >
                {message}
              </p>
            )}
          </form>
        </section>
        <div>
          <section className="panel module-card">
            <span className="module-card-icon">
              <LockKeyhole size={20} />
            </span>
            <h2>Account security</h2>
            <p>
              Use a unique password. The email recovery flow is separate from profile settings.
            </p>
            <Link className="text-link" href="/forgot-password">
              Request a password reset <ArrowUpRight size={13} />
            </Link>
          </section>
          <section className="panel module-card" style={{ marginTop: 18 }}>
            <span className="module-card-icon">
              <ShieldCheck size={20} />
            </span>
            <h2>{student ? "Notifications & files" : "Notification channels & governance"}</h2>
            <p>
              {student
                ? "Enable browser/phone alerts, download completed work, and inspect all past updates in your Notifications Centre."
                : "Manage team WhatsApp numbers, email alerts, app download links, and audit trail in the control centre."}
            </p>
            <Link
              className="text-link"
              href={student ? "/dashboard/notifications" : "/admin/notifications"}
            >
              Open notifications centre <ArrowUpRight size={13} />
            </Link>
          </section>
        </div>
      </div>
    </>
  );
}
