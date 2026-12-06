import { NextRequest, NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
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
import {
  isWebPushConfigured,
  sendWebPushNotification,
  type PushSubscriptionRow,
} from "@/lib/notifications/webpush";

export const runtime = "nodejs";

async function dispatchWebPushForUsers(
  supabase: SupabaseClient,
  targets: Array<{ user_id: string; title: string; body: string; url: string; tag: string }>,
): Promise<SendResult[]> {
  if (!isWebPushConfigured() || targets.length === 0) return [];
  const uniqueIds = Array.from(new Set(targets.map((t) => t.user_id).filter(Boolean)));
  if (uniqueIds.length === 0) return [];

  const { data: subs, error } = await supabase.rpc("get_push_subscriptions_for_users", {
    p_user_ids: uniqueIds,
  });
  if (error || !Array.isArray(subs) || subs.length === 0) return [];

  const targetMap = new Map(targets.map((t) => [t.user_id, t]));
  const rows = subs as PushSubscriptionRow[];

  const outcomes = await Promise.all(
    rows.map(async (sub) => {
      const payload = targetMap.get(sub.user_id);
      if (!payload) return null;
      const out = await sendWebPushNotification(sub, {
        title: payload.title,
        body: payload.body,
        url: payload.url,
        tag: payload.tag,
      });
      if (out.expired) {
        await supabase.rpc("prune_expired_push_subscription", { p_endpoint: sub.endpoint });
      }
      return {
        channel: "web_push" as const,
        recipient_label: out.device_label,
        recipient_target: `device:${sub.user_id.slice(0, 8)}`,
        subject: payload.title,
        message: payload.body,
        status: out.status,
        provider: "vapid_aes128gcm",
        provider_response: out.detail,
        manualUrl: "",
      };
    }),
  );

  return outcomes.filter((x): x is NonNullable<typeof x> => x !== null);
}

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
    const paymentSubmissionId = body?.paymentSubmissionId
      ? String(body.paymentSubmissionId).trim()
      : "";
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
      "payment_submitted",
      "payment_verified",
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

    // -------------------------------------------------------------------------
    // A. Payment Proof Submission / Verification Alerts
    // -------------------------------------------------------------------------
    if (eventType === "payment_submitted" || eventType === "payment_verified") {
      if (!paymentSubmissionId) {
        return NextResponse.json({ error: "paymentSubmissionId is required" }, { status: 400 });
      }
      const { data: ctx, error: ctxErr } = await supabase.rpc("get_payment_notification_context", {
        p_submission_id: paymentSubmissionId,
        p_event_type: eventType,
      });
      if (ctxErr || !ctx) {
        return NextResponse.json(
          { error: ctxErr?.message || "Could not load payment notification context" },
          { status: ctxErr?.code === "42501" ? 403 : 400 },
        );
      }

      const pay = ctx.payment || {};
      const cfgNotif = ctx.settings || {};
      const cfgFounders = ctx.founders || {};
      const cfgBusiness = ctx.business || {};
      const staffUsers: Array<{
        id: string;
        full_name: string;
        email: string;
        role: string;
        whatsapp?: string | null;
      }> = Array.isArray(ctx.staff_users) ? ctx.staff_users : [];

      const brandName = String(cfgBusiness.name || "Academic Support Platform").trim();
      const baseUrl = String(cfgBusiness.canonical_url || fallbackOrigin).replace(/\/+$/, "");
      const subCode = String(pay.submission_code || pay.id);
      const orderCode = String(pay.order_code || subCode);
      const studentCode = String(pay.student_code || "ASP-STU");
      const studentName = String(pay.student_full_name || "Student");
      const studentEmail = String(pay.student_email || "").trim();
      const studentWa = String(pay.student_whatsapp || "").trim();
      const amountLabel = `${pay.currency || "USD"} ${Number(pay.amount || 0).toFixed(2)}`;
      const adminUrl = `${baseUrl}/admin/notifications`;
      const studentUrl = `${baseUrl}/dashboard/invoices`;

      const inApp: Array<Record<string, unknown>> = [];
      const pushTargets: Array<{
        user_id: string;
        title: string;
        body: string;
        url: string;
        tag: string;
      }> = [];
      const dispatches: SendResult[] = [];

      if (eventType === "payment_submitted") {
        if (cfgNotif.notify_team_on_payment_submitted !== false) {
          const subject = `Payment Proof ${subCode} — ${amountLabel} via ${pay.method} (${studentName})`;
          const lines = [
            `NEW PAYMENT PROOF SUBMITTED — ${brandName}`,
            "",
            `Payment ID: ${subCode}`,
            `Amount: ${amountLabel}`,
            `Method: ${pay.method || "—"}`,
            `Transaction Ref: ${pay.transaction_reference || "—"}`,
            `Payment Date: ${pay.payment_date || "—"}`,
            pay.order_code ? `Order ID: ${pay.order_code}` : "",
            pay.invoice_no ? `Invoice: ${pay.invoice_no}` : "",
            `Student: ${studentName} (${studentCode})`,
            `WhatsApp: ${studentWa || "Not supplied"}`,
            `Email: ${studentEmail || "Not supplied"}`,
            pay.proof_file_name ? `Attached Proof: ${pay.proof_file_name}` : "",
            pay.notes ? `Student Note: ${pay.notes}` : "",
            "",
            `Review & verify payment: ${adminUrl}`,
          ].filter((x, i, arr) => x !== "" || (i > 0 && arr[i - 1] !== ""));
          const bodyText = lines.join("\n");

          const shortBody = `${studentName} (${studentCode}) submitted ${amountLabel} via ${pay.method} (Ref: ${pay.transaction_reference}).`;
          const seenStaff = new Set<string>();
          for (const s of staffUsers) {
            if (!s.id || seenStaff.has(s.id)) continue;
            seenStaff.add(s.id);
            const actionUrl =
              s.role === "finance"
                ? "/finance/notifications"
                : ["owner", "admin"].includes(s.role)
                  ? "/admin/notifications"
                  : "/manage/notifications";
            inApp.push({
              user_id: s.id,
              title: subject,
              body: shortBody,
              action_url: actionUrl,
              metadata: {
                submission_code: subCode,
                order_code: pay.order_code || null,
                amount: pay.amount,
                currency: pay.currency,
              },
            });
            pushTargets.push({
              user_id: s.id,
              title: `Payment Proof · ${amountLabel}`,
              body: shortBody,
              url: actionUrl,
              tag: `pay-${subCode}`,
            });
          }

          const teamWa = parseWhatsAppRecipients(
            cfgNotif.team_whatsapp_numbers,
            cfgFounders,
            cfgBusiness,
            staffUsers,
          );
          const teamEm = parseEmailRecipients(
            cfgNotif.team_emails,
            cfgFounders,
            cfgBusiness,
            staffUsers,
          );

          const [channelResults, pushResults] = await Promise.all([
            Promise.all([
              ...teamWa.map((r) => sendWhatsAppMessage(r, bodyText)),
              ...teamEm.map((r) =>
                sendEmailMessage(r, subject, bodyText, {
                  brandName,
                  ctaUrl: adminUrl,
                  ctaLabel: `Review Payment ${subCode}`,
                }),
              ),
            ]),
            dispatchWebPushForUsers(supabase, pushTargets),
          ]);
          dispatches.push(...channelResults, ...pushResults);
        }
      } else {
        // payment_verified (status may be verified, under_review, or rejected)
        const statusWord = String(pay.status || "verified").replace(/_/g, " ").toUpperCase();
        const subject =
          pay.status === "verified"
            ? `Payment Verified · ${subCode} (${amountLabel})`
            : pay.status === "rejected"
              ? `Payment Proof Needs Attention · ${subCode}`
              : `Payment Proof Under Review · ${subCode}`;
        const noteText = customNote || String(pay.review_note || "").trim();
        const lines = [
          `Hello ${studentName},`,
          "",
          `Your payment submission ${subCode} (${amountLabel} via ${pay.method}, ref: ${pay.transaction_reference}) is now: ${statusWord}.`,
          pay.order_code ? `Order ID: ${pay.order_code}` : "",
          pay.invoice_no ? `Invoice: ${pay.invoice_no}` : "",
          noteText ? `Note from our team: ${noteText}` : "",
          "",
          `View your invoices & payment history: ${studentUrl}`,
          "",
          `Thank you — ${brandName}`,
        ].filter((x, i, arr) => x !== "" || (i > 0 && arr[i - 1] !== ""));
        const bodyText = lines.join("\n");

        if (pay.student_id) {
          const shortBody = `${subCode} (${amountLabel}) is now ${statusWord}.${noteText ? ` Note: ${noteText}` : ""}`;
          inApp.push({
            user_id: pay.student_id,
            title: subject,
            body: shortBody,
            action_url: "/dashboard/invoices",
            metadata: { submission_code: subCode, status: pay.status },
          });
          pushTargets.push({
            user_id: pay.student_id,
            title: subject,
            body: shortBody,
            url: "/dashboard/invoices",
            tag: `pay-status-${subCode}`,
          });
        }

        const tasks: Array<Promise<SendResult>> = [];
        if (studentWa) {
          tasks.push(
            sendWhatsAppMessage({ label: `${studentName} (${studentCode})`, target: studentWa }, bodyText),
          );
        }
        if (studentEmail) {
          tasks.push(
            sendEmailMessage(
              { label: `${studentName} (${studentCode})`, target: studentEmail },
              subject,
              bodyText,
              {
                brandName,
                ctaUrl: studentUrl,
                ctaLabel: "Open Invoices & Payments",
              },
            ),
          );
        }
        const [channelResults, pushResults] = await Promise.all([
          Promise.all(tasks),
          dispatchWebPushForUsers(supabase, pushTargets),
        ]);
        dispatches.push(...channelResults, ...pushResults);
      }

      if (inApp.length > 0 || dispatches.length > 0) {
        const { error: recErr } = await supabase.rpc("record_notification_results", {
          p_order_id: pay.order_id || null,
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
        submissionCode: subCode,
        providerStatus,
        summary: summarize(inApp.length, dispatches),
        manualLinks: buildManualLinks(dispatches),
      });
    }

    // -------------------------------------------------------------------------
    // B. Direct manual broadcast without an order (owner/admin only)
    // -------------------------------------------------------------------------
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
      const pushTargets: Array<{
        user_id: string;
        title: string;
        body: string;
        url: string;
        tag: string;
      }> = [];

      if (recipientUserId) {
        inApp.push({
          user_id: recipientUserId,
          title: subject,
          body: message,
          action_url: "/dashboard/notifications",
        });
        pushTargets.push({
          user_id: recipientUserId,
          title: subject,
          body: message,
          url: "/dashboard/notifications",
          tag: `asp-direct-${Date.now()}`,
        });
      }
      const tasks: Array<Promise<SendResult>> = [];
      if (recipientWhatsApp) {
        tasks.push(
          sendWhatsAppMessage(
            { label: recipientName, target: recipientWhatsApp },
            `${subject}\n\n${message}`,
          ),
        );
      }
      if (recipientEmail) {
        tasks.push(
          sendEmailMessage({ label: recipientName, target: recipientEmail }, subject, message, {
            ctaUrl: `${fallbackOrigin}/dashboard`,
            ctaLabel: "Open ASP Portal",
          }),
        );
      }
      const [channelResults, pushResults] = await Promise.all([
        Promise.all(tasks),
        dispatchWebPushForUsers(supabase, pushTargets),
      ]);
      dispatches.push(...channelResults, ...pushResults);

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
        manualLinks: buildManualLinks(dispatches),
      });
    }

    // -------------------------------------------------------------------------
    // C. Order-Linked Alerts (new_order, student_file_uploaded, deliverable_uploaded, etc.)
    // -------------------------------------------------------------------------
    if (!orderId) {
      return NextResponse.json({ error: "orderId is required" }, { status: 400 });
    }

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
    const staffUsers: Array<{
      id: string;
      full_name: string;
      email: string;
      role: string;
      whatsapp?: string | null;
    }> = Array.isArray(ctx.staff_users) ? ctx.staff_users : [];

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
    const location =
      [order.student_city, order.student_country].filter(Boolean).join(", ") || "Not supplied";
    const institution =
      [
        order.student_institution_name,
        order.student_institution_type ? `(${order.student_institution_type})` : "",
      ]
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
    const pushTargets: Array<{
      user_id: string;
      title: string;
      body: string;
      url: string;
      tag: string;
    }> = [];
    const dispatches: SendResult[] = [];

    const notifyTeam =
      eventType === "new_order" ||
      eventType === "student_file_uploaded" ||
      (eventType === "manual_message" && (targetAudience === "team" || targetAudience === "both"));

    const notifyStudent =
      eventType === "deliverable_uploaded" ||
      eventType === "order_status_changed" ||
      (eventType === "manual_message" &&
        (targetAudience === "student" || targetAudience === "both" || !targetAudience));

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
        const shortBody =
          eventType === "new_order"
            ? `${studentName} (${studentCode}) from ${location} submitted ${orderCode}: ${order.subject}. Deadline: ${order.deadline || "TBC"}.`
            : eventType === "student_file_uploaded"
              ? `${studentName} uploaded ${filesSummary || "a file"} to ${orderCode}.`
              : customNote || subject;

        const seenStaff = new Set<string>();
        for (const s of staffUsers) {
          if (!s.id || seenStaff.has(s.id)) continue;
          seenStaff.add(s.id);
          const basePath =
            s.role === "owner" || s.role === "admin"
              ? "/admin/manage/orders"
              : s.role === "reviewer"
                ? "/reviewer"
                : s.role === "tutor" || s.role === "editor" || s.role === "researcher"
                  ? "/tutor"
                  : "/manage/orders";
          const actionPath = `${basePath}?order=${encodeURIComponent(orderCode)}`;
          inApp.push({
            user_id: s.id,
            title: subject,
            body: shortBody,
            action_url: actionPath,
            metadata: { order_code: orderCode, student_code: studentCode, fileNames },
          });
          pushTargets.push({
            user_id: s.id,
            title: subject,
            body: shortBody,
            url: actionPath,
            tag: `ord-${eventType}-${orderCode}`,
          });
        }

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
          eventType !== "manual_message" && customNote
            ? `Message from our team: ${customNote}`
            : "",
          "",
          eventType === "deliverable_uploaded"
            ? `Sign in to download your files: ${studentFilesUrl}`
            : `View your order: ${studentOrderUrl}`,
          "",
          `Thank you — ${brandName}`,
        ].filter((x, i, arr) => x !== "" || (i > 0 && arr[i - 1] !== ""));

        const bodyText = lines.join("\n");

        if (order.student_id) {
          const shortBody =
            eventType === "deliverable_uploaded"
              ? `Uploaded: ${filesSummary || "New deliverable"}. ${customNote ? customNote + " " : ""}Open Private Files or My Orders to download.`
              : customNote ||
                `Order ${orderCode} is now ${String(order.status || "").replace(/_/g, " ")}.`;
          const actionPath =
            eventType === "deliverable_uploaded"
              ? `/dashboard/files`
              : `/dashboard/orders?order=${encodeURIComponent(orderCode)}`;
          inApp.push({
            user_id: order.student_id,
            title: subject,
            body: shortBody,
            action_url: actionPath,
            metadata: { order_code: orderCode, student_code: studentCode, fileNames },
          });
          pushTargets.push({
            user_id: order.student_id,
            title: subject,
            body: shortBody,
            url: actionPath,
            tag: `stu-${eventType}-${orderCode}`,
          });
        }

        const tasks: Array<Promise<SendResult>> = [];
        if (studentWa) {
          tasks.push(
            sendWhatsAppMessage({ label: `${studentName} (${studentCode})`, target: studentWa }, bodyText),
          );
        }
        if (studentEmail) {
          tasks.push(
            sendEmailMessage(
              { label: `${studentName} (${studentCode})`, target: studentEmail },
              subject,
              bodyText,
              {
                brandName,
                ctaUrl: eventType === "deliverable_uploaded" ? studentFilesUrl : studentOrderUrl,
                ctaLabel:
                  eventType === "deliverable_uploaded"
                    ? "Download Your Files"
                    : `View Order ${orderCode}`,
              },
            ),
          );
        }
        dispatches.push(...(await Promise.all(tasks)));
      }
    }

    // Fire real RFC 8291 Web Push notifications to every subscribed device!
    const pushResults = await dispatchWebPushForUsers(supabase, pushTargets);
    dispatches.push(...pushResults);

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
      manualLinks: buildManualLinks(dispatches),
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Notification dispatch failed" },
      { status: 500 },
    );
  }
}

function buildManualLinks(dispatches: SendResult[]) {
  return {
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
  };
}

function summarize(inAppCount: number, dispatches: SendResult[]) {
  const waSent = dispatches.filter((d) => d.channel === "whatsapp" && d.status === "sent").length;
  const waManual = dispatches.filter(
    (d) => d.channel === "whatsapp" && d.status === "queued_manual",
  ).length;
  const waFailed = dispatches.filter((d) => d.channel === "whatsapp" && d.status === "failed").length;
  const emailSent = dispatches.filter((d) => d.channel === "email" && d.status === "sent").length;
  const emailManual = dispatches.filter(
    (d) => d.channel === "email" && d.status === "queued_manual",
  ).length;
  const emailFailed = dispatches.filter((d) => d.channel === "email" && d.status === "failed").length;
  const pushSent = dispatches.filter((d) => d.channel === "web_push" && d.status === "sent").length;
  const pushFailed = dispatches.filter(
    (d) => d.channel === "web_push" && d.status === "failed",
  ).length;
  return {
    inAppCount,
    whatsapp: {
      total: waSent + waManual + waFailed,
      sent: waSent,
      queuedManual: waManual,
      failed: waFailed,
    },
    email: {
      total: emailSent + emailManual + emailFailed,
      sent: emailSent,
      queuedManual: emailManual,
      failed: emailFailed,
    },
    webPush: {
      total: pushSent + pushFailed,
      sent: pushSent,
      failed: pushFailed,
    },
  };
}
