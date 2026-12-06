import Link from "next/link";
import {
  CreditCard,
  MessageSquare,
  Mail,
  Smartphone,
  CalendarDays,
  ScanText,
  BrainCircuit,
  FolderLock,
  ShieldCheck,
  ArrowUpRight,
} from "lucide-react";
import { getNotificationProviderStatus } from "@/lib/notifications/dispatcher";
import ModuleHeading from "./ModuleHeading";

export default function Integrations() {
  const status = getNotificationProviderStatus();

  const cards = [
    {
      icon: MessageSquare,
      title: "WhatsApp notifications",
      text: status.whatsapp.configured
        ? `Live automated dispatch connected via ${status.whatsapp.provider}. Every new order notifies all configured team numbers, and completed work notifies the student.`
        : "Server dispatcher wired for Meta WhatsApp Cloud API, Twilio WhatsApp, or custom webhook. Until keys are added in Vercel, dispatches log as 'queued_manual' with 1-click pre-filled wa.me buttons.",
      badge: status.whatsapp.configured ? `Live · ${status.whatsapp.provider}` : "Ready · Awaiting env keys",
      tone: status.whatsapp.configured ? "green" : "gold",
      href: "/admin/notifications",
      cta: "Open Notifications Centre",
    },
    {
      icon: Mail,
      title: "Email notifications",
      text: status.email.configured
        ? `Live automated email dispatch connected via ${status.email.provider}. New orders email all configured team addresses, and completed work emails the student.`
        : "Server dispatcher wired for Resend, Brevo, or custom webhook. Add RESEND_API_KEY (or BREVO_API_KEY) and EMAIL_FROM in Vercel for zero-click delivery. 1-click mailto: fallbacks work today.",
      badge: status.email.configured ? `Live · ${status.email.provider}` : "Ready · Awaiting env keys",
      tone: status.email.configured ? "green" : "gold",
      href: "/admin/notifications",
      cta: "Configure team emails",
    },
    {
      icon: FolderLock,
      title: "Private Order File Storage",
      text: "Supabase private-files bucket active with 50 MB per-file limit, multi-format support (PDF, Word, Excel, CSV, PPT, images, ZIP, data files), executable extension blocking, and signed download URLs.",
      badge: "Live · Supabase RLS",
      tone: "green",
      href: "/admin/orders",
      cta: "Open Orders & files",
    },
    {
      icon: Smartphone,
      title: "Installable App (PWA & Web Push)",
      text: status.webPush.configured
        ? "Installable on Android, iOS, Windows, and macOS via /download. VAPID Web Push keys are configured."
        : "Installable on Android, iOS, Windows, and macOS via /download with offline fallback & desktop shortcuts. Add optional store/APK URLs in App Downloads config or VAPID keys for background push.",
      badge: status.webPush.configured ? "Live · PWA + Push" : "Live · PWA ready",
      tone: "green",
      href: "/admin/manage/config-app_downloads",
      cta: "Manage app download links",
    },
    {
      icon: CreditCard,
      title: "Payment providers",
      text: "EcoCash, OneMoney, InnBucks, bank transfer, card, and PayPal are displayed as verified manual/offline payment instructions. Automated gateway callbacks require owner approval before activation.",
      badge: "Manual verified",
      tone: "neutral",
      href: "/admin/manage/config-payments",
      cta: "Payment instructions",
    },
    {
      icon: BrainCircuit,
      title: "AI Study Assistant",
      text: "Built-in public AI guidance workspace available at /ai. No external third-party training on private student documents.",
      badge: "Integrity-bounded",
      tone: "neutral",
      href: "/ai",
      cta: "View AI workspace",
    },
    {
      icon: ScanText,
      title: "Document similarity",
      text: "Self-check guidance is provided on /plagiarism-checker without sending student manuscripts to unapproved third-party repositories.",
      badge: "Not enabled externally",
      tone: "neutral",
    },
    {
      icon: CalendarDays,
      title: "External calendar sync",
      text: "External calendar OAuth access and automated meeting booking remain disabled until approved in a future release.",
      badge: "Not enabled",
      tone: "neutral",
    },
  ];

  return (
    <>
      <ModuleHeading
        section="INTEGRATIONS & DELIVERY CHANNELS"
        title="Honest status. Real readiness."
        description="Live verification of which channels are actively connected on this deployment versus awaiting API keys in Vercel environment variables."
      />
      <div className="info-note">
        <ShieldCheck size={18} />
        <span>
          This page never claims an unconfigured external provider sent a message. Add optional
          WhatsApp (Meta Cloud / Twilio), Email (Resend / Brevo), or VAPID Push keys in Vercel →
          Project Settings → Environment Variables, then redeploy to switch from 1-click manual
          dispatch to zero-click automated delivery.
        </span>
      </div>
      <div className="module-grid">
        {cards.map((c) => (
          <section className="panel module-card" key={c.title}>
            <span className="module-card-icon">
              <c.icon size={20} />
            </span>
            <h2>{c.title}</h2>
            <p>{c.text}</p>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8, marginTop: "auto", paddingTop: 10 }}>
              <span className={`badge ${c.tone}`}>{c.badge}</span>
              {c.href && (
                <Link href={c.href} className="text-link">
                  {c.cta} <ArrowUpRight size={13} />
                </Link>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
