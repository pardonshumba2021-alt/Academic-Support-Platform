import "server-only";
import { buildMailtoUrl, buildWhatsAppDirectUrl } from "@/lib/constants/countries";

export type NotificationEventType =
  | "new_order"
  | "deliverable_uploaded"
  | "student_file_uploaded"
  | "order_status_changed"
  | "payment_submitted"
  | "payment_verified"
  | "manual_message";

export type ProviderStatus = {
  whatsapp: {
    configured: boolean;
    provider: "meta_whatsapp" | "twilio_whatsapp" | "webhook" | null;
  };
  email: {
    configured: boolean;
    provider: "resend" | "brevo" | "webhook" | null;
  };
  webPush: {
    configured: boolean;
  };
  inApp: {
    configured: true;
  };
};

export function getNotificationProviderStatus(): ProviderStatus {
  const hasMetaWa = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN?.trim() && process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
  );
  const hasTwilioWa = Boolean(
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
      process.env.TWILIO_AUTH_TOKEN?.trim() &&
      process.env.TWILIO_WHATSAPP_FROM?.trim(),
  );
  const hasWaWebhook = Boolean(process.env.WHATSAPP_WEBHOOK_URL?.trim());

  const hasResend = Boolean(process.env.RESEND_API_KEY?.trim());
  const hasBrevo = Boolean(process.env.BREVO_API_KEY?.trim());
  const hasEmailWebhook = Boolean(process.env.EMAIL_WEBHOOK_URL?.trim());

  const hasVapid = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim(),
  );

  return {
    whatsapp: {
      configured: hasMetaWa || hasTwilioWa || hasWaWebhook,
      provider: hasMetaWa
        ? "meta_whatsapp"
        : hasTwilioWa
          ? "twilio_whatsapp"
          : hasWaWebhook
            ? "webhook"
            : null,
    },
    email: {
      configured: hasResend || hasBrevo || hasEmailWebhook,
      provider: hasResend ? "resend" : hasBrevo ? "brevo" : hasEmailWebhook ? "webhook" : null,
    },
    webPush: { configured: hasVapid },
    inApp: { configured: true },
  };
}

export type ParsedRecipient = {
  label: string;
  target: string; // E.164 phone like +263787700388 or lowercase email
};

export function parseWhatsAppRecipients(
  rawLines: string | null | undefined,
  founders?: Record<string, unknown>,
  business?: Record<string, unknown>,
  staffUsers?: Array<{ full_name?: string; whatsapp?: string | null; role?: string }>,
): ParsedRecipient[] {
  const seen = new Map<string, ParsedRecipient>();

  const add = (rawPhone: unknown, fallbackLabel: string) => {
    const str = String(rawPhone || "").trim();
    if (!str) return;
    const digits = str.replace(/\D/g, "");
    if (digits.length < 7 || digits.length > 16) return;
    const e164 = `+${digits}`;
    if (!seen.has(digits)) {
      seen.set(digits, { label: fallbackLabel || e164, target: e164 });
    }
  };

  // Lines like: "+263787700388 (Pardon Shumba)" or "+263787700388" or comma/semicolon-separated
  for (const chunk of String(rawLines || "").split(/[\n,;]+/)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const paren = trimmed.match(/^([+\d\s().-]+?)\s*\(([^)]+)\)\s*$/);
    if (paren) {
      add(paren[1], paren[2].trim());
    } else {
      const dash = trimmed.match(/^([+\d\s().-]+?)\s[-–—:]\s(.+)$/);
      if (dash) {
        add(dash[1], dash[2].trim());
      } else {
        add(trimmed, "Team WhatsApp");
      }
    }
  }

  if (founders) {
    add(
      founders.pardon_whatsapp || founders.pardon_phone,
      String(founders.pardon_name || "Founder 1"),
    );
    add(
      founders.tatenda_whatsapp || founders.tatenda_phone,
      String(founders.tatenda_name || "Founder 2"),
    );
  }
  if (business) {
    add(business.whatsapp || business.phone, String(business.name || "ASP Main Desk"));
  }
  if (Array.isArray(staffUsers)) {
    for (const u of staffUsers) {
      if (u.whatsapp) add(u.whatsapp, `${u.full_name || "Staff"} (${u.role || "team"})`);
    }
  }

  return Array.from(seen.values());
}

export function parseEmailRecipients(
  rawLines: string | null | undefined,
  founders?: Record<string, unknown>,
  business?: Record<string, unknown>,
  staffUsers?: Array<{ full_name?: string; email?: string | null; role?: string }>,
): ParsedRecipient[] {
  const seen = new Map<string, ParsedRecipient>();

  const add = (rawEmail: unknown, fallbackLabel: string) => {
    const clean = String(rawEmail || "")
      .trim()
      .toLowerCase();
    if (!clean || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return;
    if (!seen.has(clean)) {
      seen.set(clean, { label: fallbackLabel || clean, target: clean });
    }
  };

  for (const chunk of String(rawLines || "").split(/[\n,;]+/)) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const angle = trimmed.match(/^(.+?)\s*<([^>]+)>$/);
    if (angle) {
      add(angle[2], angle[1].trim());
    } else {
      const paren = trimmed.match(/^(\S+@\S+)\s*\(([^)]+)\)$/);
      if (paren) {
        add(paren[1], paren[2].trim());
      } else {
        add(trimmed, trimmed);
      }
    }
  }

  if (founders) {
    add(founders.pardon_email, String(founders.pardon_name || "Founder 1"));
    add(founders.tatenda_email, String(founders.tatenda_name || "Founder 2"));
  }
  if (business) {
    add(business.public_email, String(business.name || "ASP Public Desk"));
  }
  if (Array.isArray(staffUsers)) {
    for (const u of staffUsers) {
      if (u.email) add(u.email, `${u.full_name || "Staff"} (${u.role || "team"})`);
    }
  }

  return Array.from(seen.values());
}

export type SendResult = {
  channel: "whatsapp" | "email" | "web_push";
  recipient_label: string;
  recipient_target: string;
  subject?: string;
  message: string;
  status: "sent" | "queued_manual" | "failed";
  provider: string;
  provider_response: string;
  manualUrl: string;
};

export async function sendWhatsAppMessage(
  recipient: ParsedRecipient,
  message: string,
): Promise<SendResult> {
  const digits = recipient.target.replace(/\D/g, "");
  const manualUrl = buildWhatsAppDirectUrl(recipient.target, message);

  // 1. Meta WhatsApp Business Cloud API
  const metaToken = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const metaPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (metaToken && metaPhoneId) {
    const ver = process.env.WHATSAPP_API_VERSION?.trim() || "v21.0";
    try {
      const res = await fetch(`https://graph.facebook.com/${ver}/${metaPhoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${metaToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: digits,
          type: "text",
          text: { preview_url: true, body: message.slice(0, 4096) },
        }),
      });
      const txt = await res.text();
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "meta_whatsapp",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: "failed",
        provider: "meta_whatsapp",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  // 2. Twilio WhatsApp API
  const twSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const twToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const twFrom = process.env.TWILIO_WHATSAPP_FROM?.trim();
  if (twSid && twToken && twFrom) {
    try {
      const form = new URLSearchParams();
      form.set("From", twFrom.startsWith("whatsapp:") ? twFrom : `whatsapp:${twFrom}`);
      form.set("To", `whatsapp:+${digits}`);
      form.set("Body", message.slice(0, 1600));
      const basic = Buffer.from(`${twSid}:${twToken}`).toString("base64");
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(twSid)}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${basic}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        },
      );
      const txt = await res.text();
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "twilio_whatsapp",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: "failed",
        provider: "twilio_whatsapp",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  // 3. Generic WhatsApp Webhook (Make / Zapier / n8n / UltraMsg / Evolution API / Green-API)
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (process.env.WHATSAPP_WEBHOOK_SECRET?.trim()) {
        headers["X-ASP-Webhook-Secret"] = process.env.WHATSAPP_WEBHOOK_SECRET.trim();
      }
      const res = await fetch(webhookUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: `+${digits}`,
          digits,
          recipientName: recipient.label,
          message,
          timestamp: new Date().toISOString(),
        }),
      });
      const txt = await res.text();
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "webhook",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "whatsapp",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        message,
        status: "failed",
        provider: "webhook",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  // Fallback: logged & queued for instant 1-click WhatsApp open
  return {
    channel: "whatsapp",
    recipient_label: recipient.label,
    recipient_target: recipient.target,
    message,
    status: "queued_manual",
    provider: "manual_link",
    provider_response:
      "Automated WhatsApp API key not configured on Vercel yet — use 1-click WhatsApp button or add WHATSAPP_ACCESS_TOKEN / TWILIO_* / WHATSAPP_WEBHOOK_URL.",
    manualUrl,
  };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildBrandEmailHtml(brandName: string, subject: string, textBody: string, ctaUrl?: string, ctaLabel?: string): string {
  const paragraphs = textBody
    .split("\n")
    .map((line) => (line.trim() ? `<p style="margin:0 0 8px;line-height:1.6;color:#1e293b;font-size:14px;">${escapeHtml(line)}</p>` : `<div style="height:8px;"></div>`))
    .join("");
  return `<!doctype html>
<html>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #cbd5e1;border-radius:12px;overflow:hidden;">
    <div style="background:#0F2A44;color:#ffffff;padding:20px 24px;border-bottom:3px solid #F2A900;">
      <div style="font-size:11px;letter-spacing:2px;color:#F2A900;font-weight:700;text-transform:uppercase;">${escapeHtml(brandName)}</div>
      <h1 style="margin:6px 0 0;font-size:20px;font-family:Georgia,serif;font-weight:700;color:#ffffff;">${escapeHtml(subject)}</h1>
    </div>
    <div style="padding:24px;">
      ${paragraphs}
      ${
        ctaUrl
          ? `<div style="margin-top:22px;"><a href="${escapeHtml(ctaUrl)}" style="display:inline-block;background:#0E7C7B;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:700;font-size:14px;">${escapeHtml(ctaLabel || "Open Portal")}</a></div>`
          : ""
      }
    </div>
    <div style="background:#f8fafc;padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
      ${escapeHtml(brandName)} · Sent automatically by the ASP Notification Centre.
    </div>
  </div>
</body>
</html>`;
}

export async function sendEmailMessage(
  recipient: ParsedRecipient,
  subject: string,
  message: string,
  opts?: { brandName?: string; ctaUrl?: string; ctaLabel?: string },
): Promise<SendResult> {
  const brandName = opts?.brandName || "Academic Support Platform";
  const fromAddr = process.env.EMAIL_FROM?.trim() || "Academic Support Platform <onboarding@resend.dev>";
  const html = buildBrandEmailHtml(brandName, subject, message, opts?.ctaUrl, opts?.ctaLabel);
  const manualUrl = buildMailtoUrl(recipient.target, subject, message);

  // 1. Resend REST API
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromAddr,
          to: [recipient.target],
          subject,
          text: message,
          html,
        }),
      });
      const txt = await res.text();
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "resend",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: "failed",
        provider: "resend",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  // 2. Brevo (Sendinblue) REST API — works with any verified Gmail/sender email (no custom domain needed)
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  if (brevoKey) {
    const rawFrom = process.env.EMAIL_FROM?.trim();
    const emailMatch = rawFrom?.match(/<([^>]+)>/);
    const senderEmail = (emailMatch ? emailMatch[1] : rawFrom) || "";
    if (!senderEmail || !senderEmail.includes("@")) {
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: "failed",
        provider: "brevo",
        provider_response:
          "EMAIL_FROM env var is required for Brevo (set it to your verified Brevo sender email).",
        manualUrl,
      };
    }
    try {
      const res = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "api-key": brevoKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sender: { name: brandName, email: senderEmail },
          to: [{ email: recipient.target, name: recipient.label }],
          subject,
          textContent: message,
          htmlContent: html,
        }),
      });
      const txt = await res.text();
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "brevo",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: "failed",
        provider: "brevo",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  // 3. Generic Email Webhook (Make / Zapier / n8n / SMTP relay)
  const emailWebhook = process.env.EMAIL_WEBHOOK_URL?.trim();
  if (emailWebhook) {
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (process.env.EMAIL_WEBHOOK_SECRET?.trim()) {
        headers["X-ASP-Webhook-Secret"] = process.env.EMAIL_WEBHOOK_SECRET.trim();
      }
      const res = await fetch(emailWebhook, {
        method: "POST",
        headers,
        body: JSON.stringify({
          to: recipient.target,
          recipientName: recipient.label,
          subject,
          text: message,
          html,
          timestamp: new Date().toISOString(),
        }),
      });
      const txt = await res.text();
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: res.ok ? "sent" : "failed",
        provider: "webhook",
        provider_response: `HTTP ${res.status}: ${txt.slice(0, 260)}`,
        manualUrl,
      };
    } catch (err) {
      return {
        channel: "email",
        recipient_label: recipient.label,
        recipient_target: recipient.target,
        subject,
        message,
        status: "failed",
        provider: "webhook",
        provider_response: err instanceof Error ? err.message : "Network error",
        manualUrl,
      };
    }
  }

  return {
    channel: "email",
    recipient_label: recipient.label,
    recipient_target: recipient.target,
    subject,
    message,
    status: "queued_manual",
    provider: "manual_link",
    provider_response:
      "Automated email API key not configured on Vercel yet — use 1-click Email button or add RESEND_API_KEY / BREVO_API_KEY / EMAIL_WEBHOOK_URL.",
    manualUrl,
  };
}
