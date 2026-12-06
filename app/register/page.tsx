"use client";
import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import {
  COUNTRY_DIAL_CODES,
  INSTITUTION_TYPES,
  normalizeWhatsAppE164,
} from "@/lib/constants/countries";

export default function Register() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [country, setCountry] = useState("Zimbabwe");
  const [city, setCity] = useState("");
  const [dialCode, setDialCode] = useState("+263");
  const [phoneLocal, setPhoneLocal] = useState("");
  const [institutionType, setInstitutionType] = useState("University");
  const [institutionName, setInstitutionName] = useState("");
  const [msg, setMsg] = useState("");
  const [isError, setIsError] = useState(false);
  const [loading, setLoading] = useState(false);

  function handleCountryChange(nextCountry: string) {
    setCountry(nextCountry);
    const match = COUNTRY_DIAL_CODES.find((c) => c.country === nextCountry);
    if (match && match.dial !== "+") {
      setDialCode(match.dial);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setMsg("Please enter your full name.");
      setIsError(true);
      return;
    }
    const normalizedWa = normalizeWhatsAppE164(dialCode, phoneLocal);
    if (!normalizedWa || normalizedWa.replace(/\D/g, "").length < 8) {
      setMsg("Please enter a valid WhatsApp phone number with its country code.");
      setIsError(true);
      return;
    }
    if (!country.trim() || !city.trim()) {
      setMsg("Please provide both your country and city / town.");
      setIsError(true);
      return;
    }
    if (password.length < 8) {
      setMsg("Use a password of at least 8 characters.");
      setIsError(true);
      return;
    }

    setLoading(true);
    setMsg("");
    setIsError(false);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: cleanName,
            phone_country_code: dialCode.trim(),
            phone: normalizedWa,
            whatsapp_number: normalizedWa,
            country: country.trim(),
            city: city.trim(),
            institution_type: institutionType.trim(),
            institution_name: institutionName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/auth/callback?type=signup`,
        },
      });
      if (error) {
        setMsg(error.message);
        setIsError(true);
        return;
      }
      setPassword("");
      setMsg(
        "Account created! Your unique ASP Student ID (ASP-STU-…) has been assigned. Please check your inbox to verify your email, then log in.",
      );
      setIsError(false);
    } catch {
      setMsg("Unable to register right now. Check your connection and try again.");
      setIsError(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 sm:p-8">
        <p className="text-xs font-bold uppercase tracking-widest text-teal">
          Student Registration
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold text-navy mt-1">
          Create Your ASP Student Account
        </h1>
        <p className="text-sm text-slate-600 mt-1.5">
          You will automatically receive a sequential ASP Student ID (e.g.{" "}
          <code className="bg-slate-100 px-1.5 py-0.5 rounded text-xs">ASP-STU-2026-0004</code>).
          Your WhatsApp number and email are used to deliver completed files and order alerts.
        </p>

        <form onSubmit={submit} className="space-y-5 mt-6">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="reg-name" className="font-semibold text-sm text-navy">
                Full Name *
              </label>
              <input
                id="reg-name"
                required
                minLength={2}
                maxLength={120}
                autoComplete="name"
                disabled={loading}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Tendai Moyo"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="reg-email" className="font-semibold text-sm text-navy">
                Email Address *
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                disabled={loading}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="reg-password" className="font-semibold text-sm text-navy">
                Password *
              </label>
              <input
                id="reg-password"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                disabled={loading}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="reg-country" className="font-semibold text-sm text-navy">
                Country *
              </label>
              <select
                id="reg-country"
                required
                disabled={loading}
                value={country}
                onChange={(e) => handleCountryChange(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm bg-white"
              >
                {COUNTRY_DIAL_CODES.map((c) => (
                  <option key={c.iso} value={c.country}>
                    {c.country}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="reg-city" className="font-semibold text-sm text-navy">
                City / Town *
              </label>
              <input
                id="reg-city"
                required
                maxLength={100}
                disabled={loading}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Harare, Johannesburg, London"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="reg-phone" className="font-semibold text-sm text-navy">
                WhatsApp Phone Number (with Country Code) *
              </label>
              <div className="flex gap-2 mt-1">
                <select
                  aria-label="Country dial code"
                  disabled={loading}
                  value={dialCode}
                  onChange={(e) => setDialCode(e.target.value)}
                  className="w-36 sm:w-44 shrink-0 border border-slate-300 rounded-lg px-2.5 py-2.5 text-base sm:text-sm bg-white"
                >
                  {COUNTRY_DIAL_CODES.map((c) => (
                    <option key={`${c.iso}-${c.dial}`} value={c.dial}>
                      {c.iso} {c.dial} ({c.country})
                    </option>
                  ))}
                </select>
                <input
                  id="reg-phone"
                  type="tel"
                  required
                  autoComplete="tel-national"
                  disabled={loading}
                  value={phoneLocal}
                  onChange={(e) => setPhoneLocal(e.target.value)}
                  placeholder="77 123 4567"
                  className="min-w-0 flex-1 border border-slate-300 rounded-lg px-3 py-2.5 text-base sm:text-sm"
                />
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Saved as:{" "}
                <strong>{normalizeWhatsAppE164(dialCode, phoneLocal) || `${dialCode}…`}</strong> ·
                Used for WhatsApp order updates &amp; sending completed documents.
              </p>
            </div>

            <div>
              <label htmlFor="reg-inst-type" className="font-semibold text-sm text-navy">
                Institution Type
              </label>
              <select
                id="reg-inst-type"
                disabled={loading}
                value={institutionType}
                onChange={(e) => setInstitutionType(e.target.value)}
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm bg-white"
              >
                {INSTITUTION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="reg-inst-name" className="font-semibold text-sm text-navy">
                University / College / School / Institution
              </label>
              <input
                id="reg-inst-name"
                maxLength={180}
                disabled={loading}
                value={institutionName}
                onChange={(e) => setInstitutionName(e.target.value)}
                placeholder="e.g. University of Zimbabwe, NUST, MSU, High School…"
                className="w-full border border-slate-300 rounded-lg px-3 py-2.5 mt-1 text-base sm:text-sm"
              />
            </div>
          </div>

          <button
            disabled={loading}
            className="w-full bg-teal hover:bg-teal-dark text-white py-3.5 rounded-lg font-bold transition disabled:opacity-60"
          >
            {loading ? "Creating account…" : "Create ASP Student Account"}
          </button>

          {msg && (
            <p
              role={isError ? "alert" : "status"}
              className={`text-sm rounded-lg p-3.5 border ${
                isError
                  ? "text-red-700 bg-red-50 border-red-200"
                  : "text-teal-dark bg-teal-light border-teal/30"
              }`}
            >
              {msg}
            </p>
          )}
        </form>

        <p className="text-sm text-slate-600 mt-5 text-center">
          Already have an account?{" "}
          <Link href="/login" className="text-teal font-semibold underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
