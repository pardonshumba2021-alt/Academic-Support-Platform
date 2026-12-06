import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  getNotificationProviderStatus,
  parseEmailRecipients,
  parseWhatsAppRecipients,
  sendEmailMessage,
  sendWhatsAppMessage,
  type NotificationEventType,
  type SendResult,
} from "@/lib/notifications/dispatcher";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();
    if (authErr || !user) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const eventType = String(body?.eventType || "") as NotificationEventType;
    const orderId = body?.orderId ? String(body.orderId).trim() : "";
    const fileNames: string[] = Array.isArray(body?.fileNames)
      ? body.fileNames.map((x: unknown) => String(x || "").trim()).filter(Boolean)
      : body?.fileName
        ? [String(body.fileName).trim()]
        : [];
    const customNote = String(body?.note || "").trim();
    const customSubject = String(body?.subject || "").trim();
    const targetAudience = String(body?.audience || "").trim(); // 'student' | 'team' | 'both'

    const allowedEvents: NotificationEventType[] = [
      "new_order",
      "deliverable_uploaded",
      "student_file_uploaded",
      "order_status_changed",
      "manual_message",
    ];
    if (!allowedEvents.includes(eventType)) {
      return NextResponse.json({ error: "Invalid eventType" }, { status: 400 });
    }

    const providerStatus = getNotificationProviderStatus();
    const fallbackOrigin =
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      req.nextUrl.origin ||
      "https://academic-support-platform-5gfn.vercel.app";

    // Handle direct manual broadcast without an order (owner/admin only)
    if (!orderId && eventType === "manual_message") {
      const { data: me } = await supabase
        .from("profiles")
        .select("role,is_suspended")
        .eq("id", user.id)
        .single();
      if (!me || me.is_suspended || !["owner", "admin"].includes(me.role)) {
        return NextResponse.json({ error: "Owner or admin permission required" }, { status: 403 });
      }
      const recipientEmail = String(body?.recipientEmail || "").trim();
      const recipientWhatsApp = String(body?.recipientWhatsApp || "").trim();
      const recipientUserId = String(body?.recipientUserId || "").trim();
      const recipientName = String(body?.recipientName || "Recipient").trim();
      const subject = customSubject || "Update from Academic Support Platform";
      const message = customNote;
      if (!message) {
        return NextResponse.json({ error: "Message text is required" }, { status: 400 });
      }

      const dispatches: SendResult[] = [];
      const inApp: Array<Record<string, unknown>> = [];

      if (recipientUserId) {
        inApp.push({
          user_id: recipientUserId,
          title: subject,
          body: message,
          action_url: "/dashboard/notifications",
        });
      }
      if (recipientWhatsApp) {
        dispatches.push(
          await sendWhatsAppMessage({ label: recipientName, target: recipientWhatsApp }, `${subject}\n\n${message}`),
        );
      }
      if (recipientEmail) {
        dispatches.push(
          await sendEmailMessage({ label: recipientName, target: recipientEmail }, subject, message, {
            ctaUrl: `${fallbackOrigin}/dashboard`,
            ctaLabel: "Open ASP Portal",
          }),
        );
      }

      await supabase.rpc("record_notification_results", {
        p_order_id: null,
        p_event_type: "manual_message",
        p_in_app: inApp,
        p_dispatches: dispatches.map((d) => ({
          channel: d.channel,
          recipient_label: d.recipient_label,
          recipient_target: d.recipient_target,
          subject: d.subject || null,
          message: d.message,
          status: d.status,
          provider: d.provider,
          provider_response: d.provider_response,
        })),
      });

      return NextResponse.json({
        ok: true,
        providerStatus,
        summary: summarize(inApp.length, dispatches),
        manualLinks: {
          whatsapp: dispatches
            .filter((d) => d.channel === "whatsapp" && d.manualUrl)
            .map((d) => ({ label: d.recipient_label, target: d.recipient_target, status: d.status, url: d.manualUrl })),
          email: dispatches
            .filter((d) => d.channel === "email" && d.manualUrl)
            .map((d) => ({ label: d.recipient_label, target: d.recipient_target, status: d.status, url: d.manualUrl })),
        },
      });
    }

    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

    // Fetch verified context via SECURITY DEFINER RPC (works without service role key!)
    const { data: ctx, error: ctxErr } = await supabase.rpc("get_notification_dispatch_context", {
      p_order_id: orderId,
      p_event_type: eventType,
    });
    if (ctxErr || !ctx) {
      return NextResponse.json(
        { error: ctxErr?.message || "Could not load order notification context" },
        { status: ctxErr?.code === "42501" ? 403 : 400 },
      );
    }

    const order = ctx.order || {};
    const cfgNotif = ctx.settings || {};
    const cfgFounders = ctx.founders || {};
    const cfgBusiness = ctx.business || {};
    const staffUsers: Array<{ id: string; full_name: string; email: string; role: string; whatsapp?: string | null }> =
      Array.isArray(ctx.staff_users) ? ctx.staff_users : [];

    const brandName = String(cfgBusiness.name || "Academic Support Platform").trim();
    const baseUrl = String(cfgBusiness.canonical_url || fallbackOrigin).replace(/\/+$/, "");
    const adminOrderUrl = `${baseUrl}/admin/manage/orders?order=${encodeURIComponent(order.order_code || order.id)}`;
    const studentOrderUrl = `${baseUrl}/dashboard/orders?order=${encodeURIComponent(order.order_code || order.id)}`;
    const studentFilesUrl = `${baseUrl}/dashboard/files`;

    const orderCode = String(order.order_code || order.id);
    const studentCode = String(order.student_code || "ASP-STU");
    const studentName = String(order.student_full_name || "Student");
    const studentEmail = String(order.student_email || "").trim();
    const studentWa = String(order.student_whatsapp || "").trim();
    const location = [order.student_city, order.student_country].filter(Boolean).join(", ") || "Not supplied";
    const institution =
      [order.student_institution_name, order.student_institution_type ? `(${order.student_institution_type})` : ""]
        .filter(Boolean)
        .join(" ") || "Not supplied";
    const filesSummary = fileNames.length > 0 ? fileNames.join(", ") : "";

    const teamWhatsApp = parseWhatsAppRecipients(
      cfgNotif.team_whatsapp_numbers,
      cfgFounders,
      cfgBusiness,
      staffUsers,
    );
    const teamEmails = parseEmailRecipients(
      cfgNotif.team_emails,
      cfgFounders,
      cfgBusiness,
      staffUsers,
    );

    const inApp: Array<Record<string, unknown>> = [];
    const dispatches: SendResult[] = [];

    const notifyTeam =
      eventType === "new_order" ||
      eventType === "student_file_uploaded" ||
      (eventType === "manual_message" && (targetAudience === "team" || targetAudience === "both"));

    const notifyStudent =
      eventType === "deliverable_uploaded" ||
      eventType === "order_status_changed" ||
      (eventType === "manual_message" && (targetAudience === "student" || targetAudience === "both" || !targetAudience));

    if (notifyTeam) {
      const enabled =
        eventType === "new_order"
          ? cfgNotif.notify_team_on_new_order !== false
          : eventType === "student_file_uploaded"
            ? cfgNotif.notify_team_on_student_upload !== false
            : true;

      if (enabled) {
        const subject =
          eventType === "new_order"
            ? `New Order ${orderCode} — ${studentName} (${order.subject || "Academic Request"})`
            : eventType === "student_file_uploaded"
              ? `New Student File on ${orderCode} — ${studentName}`
              : customSubject || `Team Alert · Order ${orderCode}`;

        const lines = [
          eventType === "new_order"
            ? `NEW ORDER RECEIVED — ${brandName}`
            : eventType === "student_file_uploaded"
              ? `STUDENT FILE UPLOADED — ${brandName}`
              : `TEAM ALERT — ${brandName}`,
          "",
          `Order ID: ${orderCode}`,
          `Student ID: ${studentCode}`,
          `Student Name: ${studentName}`,
          `WhatsApp: ${studentWa || "Not supplied"}`,
          `Email: ${studentEmail || "Not supplied"}`,
          `Location: ${location}`,
          `Institution: ${institution}`,
          `Service: ${order.service_title || "—"}`,
          `Subject / Topic: ${order.subject || "—"} (${order.academic_level || "—"})`,
          `Target Deadline: ${order.deadline || "—"}`,
          filesSummary ? `Uploaded File(s): ${filesSummary}` : "",
          customNote ? `Note: ${customNote}` : "",
          "",
          `Review & manage order: ${adminOrderUrl}`,
        ].filter((x, i, arr) => x !== "" || (i > 0 && arr[i - 1] !== ""));

        const bodyText = lines.join("\n");

        // In-app alert to every owner, admin, and assigned tutor
        const seenStaff = new Set<string>();
        for (const s of staffUsers) {
          if (!s.id || seenStaff.has(s.id)) continue;
          seenStaff.add(s.id);
          inApp.push({
            user_id: s.id,
            title: subject,
            body:
              eventType === "new_order"
                ? `${studentName} (${studentCode}) from ${location} submitted ${orderCode}: ${order.subject}. Deadline: ${order.deadline || "TBC"}.`
                : eventType === "student_file_uploaded"
                  ? `${studentName} uploaded ${filesSummary || "a file"} to ${orderCode}.`
                  : customNote || subject,
            action_url: `/admin/manage/orders?order=${encodeURIComponent(orderCode)}`,
            metadata: { order_code: orderCode, student_code: studentCode, fileNames },
          });
        }

        // Send to ALL configured WhatsApp numbers + ALL configured emails in parallel
        const tasks: Array<Promise<SendResult>> = [
          ...teamWhatsApp.map((r) => sendWhatsAppMessage(r, bodyText)),
          ...teamEmails.map((r) =>
            sendEmailMessage(r, subject, bodyText, {
              brandName,
              ctaUrl: adminOrderUrl,
              ctaLabel: `Open Order ${orderCode}`,
            }),
          ),
        ];
        dispatches.push(...(await Promise.all(tasks)));
      }
    }

    if (notifyStudent) {
      const enabled =
        eventType === "deliverable_uploaded"
          ? cfgNotif.notify_student_on_deliverable !== false
          : eventType === "order_status_changed"
            ? cfgNotif.notify_student_on_status_change !== false
            : true;

      if (enabled) {
        const subject =
          eventType === "deliverable_uploaded"
            ? `Your work is ready to download · Order ${orderCode}`
            : eventType === "order_status_changed"
              ? `Order ${orderCode} status updated: ${String(order.status || "").replace(/_/g, " ")}`
              : customSubject || `Update on Order ${orderCode} · ${brandName}`;

        const lines = [
          `Hello ${studentName},`,
          "",
          eventType === "deliverable_uploaded"
            ? `Our team at ${brandName} has uploaded completed work / files for your order.`
            : eventType === "order_status_changed"
              ? `Your order status has been updated to: ${String(order.status || "").replace(/_/g, " ").toUpperCase()}.`
              : customNote || `There is an update on your order with ${brandName}.`,
          "",
          `Order ID: ${orderCode}`,
          `Student ID: ${studentCode}`,
          `Subject: ${order.subject || "—"}`,
          filesSummary ? `File(s) uploaded: ${filesSummary}` : "",
          eventType !== "manual_message" && customNote ? `Message from our team: ${customNote}` : "",
          "",
          eventType === "deliverable_uploaded"
            ? `Sign in to download your files: ${studentFilesUrl}`
            : `View your order: ${studentOrderUrl}`,
          "",
          `Thank you — ${brandName}`,
        ].filter((x, i, arr) => x !== "" || (i > 0 && arr[i - 1] !== ""));

        const bodyText = lines.join("\n");

        if (order.student_id) {
          inApp.push({
            user_id: order.student_id,
            title: subject,
            body:
              eventType === "deliverable_uploaded"
                ? `Uploaded: ${filesSummary || "New deliverable"}. ${customNote ? customNote + " " : ""}Open Private Files or My Orders to download.`
                : customNote || `Order ${orderCode} is now ${String(order.status || "").replace(/_/g, " ")}.`,
            action_url:
              eventType === "deliverable_uploaded"
                ? `/dashboard/files`
                : `/dashboard/orders?order=${encodeURIComponent(orderCode)}`,
            metadata: { order_code: orderCode, student_code: studentCode, fileNames },
          });
        }

        const tasks: Array<Promise<SendResult>> = [];
        if (studentWa) {
          tasks.push(sendWhatsAppMessage({ label: `${studentName} (${studentCode})`, target: studentWa }, bodyText));
        }
        if (studentEmail) {
          tasks.push(
            sendEmailMessage({ label: `${studentName} (${studentCode})`, target: studentEmail }, subject, bodyText, {
              brandName,
              ctaUrl: eventType === "deliverable_uploaded" ? studentFilesUrl : studentOrderUrl,
              ctaLabel: eventType === "deliverable_uploaded" ? "Download Your Files" : `View Order ${orderCode}`,
            }),
          );
        }
        dispatches.push(...(await Promise.all(tasks)));
      }
    }

    // Record everything inside PostgreSQL audit + notifications tables
    if (inApp.length > 0 || dispatches.length > 0) {
      const { error: recErr } = await supabase.rpc("record_notification_results", {
        p_order_id: order.id,
        p_event_type: eventType,
        p_in_app: inApp,
        p_dispatches: dispatches.map((d) => ({
          order_code: orderCode,
          channel: d.channel,
          recipient_label: d.recipient_label,
          recipient_target: d.recipient_target,
          subject: d.subject || null,
          message: d.message,
          status: d.status,
          provider: d.provider,
          provider_response: d.provider_response,
        })),
      });
      if (recErr) {
        return NextResponse.json({ error: recErr.message }, { status: 500 });
      }
    }

    return NextResponse.json({
      ok: true,
      orderCode,
      studentCode,
      providerStatus,
      summary: summarize(inApp.length, dispatches),
      manualLinks: {
        whatsapp: dispatches
          .filter((d) => d.channel === "whatsapp" && d.manualUrl)
          .map((d) => ({
            label: d.recipient_label,
            target: d.recipient_target,
            status: d.status,
            url: d.manualUrl,
          })),
        email: dispatches
          .filter((d) => d.channel === "email" && d.manualUrl)
          .map((d) => ({
            label: d.recipient_label,
            target: d.recipient_target,
            status: d.status,
            url: d.manualUrl,
          })),
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Notification dispatch failed" },
      { status: 500 },
    );
  }
}

function summarize(inAppCount: number, dispatches: SendResult[]) {
  const waSent = dispatches.filter((d) => d.channel === "whatsapp" && d.status === "sent").length;
  const waManual = dispatches.filter((d) => d.channel === "whatsapp" && d.status === "queued_manual").length;
  const waFailed = dispatches.filter((d) => d.channel === "whatsapp" && d.status === "failed").length;
  const emailSent = dispatches.filter((d) => d.channel === "email" && d.status === "sent").length;
  const emailManual = dispatches.filter((d) => d.channel === "email" && d.status === "queued_manual").length;
  const emailFailed = dispatches.filter((d) => d.channel === "email" && d.status === "failed").length;
  return {
    inAppCount,
    whatsapp: { total: waSent + waManual + waFailed, sent: waSent, queuedManual: waManual, failed: waFailed },
    email: { total: emailSent + emailManual + emailFailed, sent: emailSent, queuedManual: emailManual, failed: emailFailed },
  };
}
