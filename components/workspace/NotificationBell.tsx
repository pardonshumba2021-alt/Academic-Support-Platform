"use client";
import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { Bell, CheckCheck, ArrowUpRight, Sparkles } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatReadableDateTime } from "@/lib/constants/countries";

type InAppNotif = {
  id: string;
  type: string;
  title: string;
  body: string;
  is_read: boolean;
  action_url?: string | null;
  created_at: string;
};

export default function NotificationBell({
  isStaff,
  hubHref: hubHrefProp,
  preview = false,
}: {
  isStaff: boolean;
  hubHref?: string;
  preview?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<InAppNotif[]>([]);
  const [unread, setUnread] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);

  const hubHref = hubHrefProp || (isStaff ? "/admin/notifications" : "/dashboard/notifications");

  const load = useCallback(async () => {
    if (preview) return;
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("notifications")
        .select("id,type,title,body,is_read,action_url,created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(12);
      const list = (data || []) as InAppNotif[];
      setItems(list);
      setUnread(list.filter((n) => !n.is_read).length);
    } catch {
      // ignore transient offline polling failure
    }
  }, [preview]);

  useEffect(() => {
    if (preview) return;
    const initial = window.setTimeout(() => {
      void load();
    }, 0);
    const timer = window.setInterval(() => {
      void load();
    }, 45000);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(timer);
    };
  }, [load, preview]);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  async function markRead(id: string) {
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
    setUnread((c) => Math.max(0, c - 1));
  }

  async function markAllRead() {
    const unreadIds = items.filter((i) => !i.is_read).map((i) => i.id);
    if (!unreadIds.length) return;
    const supabase = createClient();
    await supabase.from("notifications").update({ is_read: true }).in("id", unreadIds);
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    setUnread(0);
  }

  if (preview) return null;

  return (
    <div ref={boxRef} style={{ position: "relative" }}>
      <button
        type="button"
        className="icon-button"
        aria-label={`Notifications (${unread} unread)`}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) load();
        }}
        style={{
          position: "relative",
          border: "1px solid #2e3b4b",
          borderRadius: 7,
          padding: 7,
          color: unread > 0 ? "var(--gold)" : "var(--muted)",
        }}
      >
        <Bell size={16} />
        {unread > 0 && (
          <span
            style={{
              position: "absolute",
              top: -5,
              right: -5,
              minWidth: 17,
              height: 17,
              borderRadius: 999,
              background: "#e11d48",
              color: "#fff",
              fontSize: 10,
              fontWeight: 700,
              display: "grid",
              placeItems: "center",
              padding: "0 4px",
              border: "1.5px solid #0e1620",
            }}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            right: 0,
            top: 44,
            width: "min(360px, calc(100vw - 24px))",
            maxHeight: "70dvh",
            display: "flex",
            flexDirection: "column",
            background: "#16212e",
            border: "1px solid #3c4f63",
            borderRadius: 10,
            boxShadow: "0 20px 60px #000b",
            zIndex: 70,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 14px",
              borderBottom: "1px solid var(--stroke)",
            }}
          >
            <strong style={{ fontSize: 12.5, display: "flex", alignItems: "center", gap: 6 }}>
              <Sparkles size={13} color="#d5bb83" /> Notifications
              {unread > 0 && <span className="badge gold">{unread} new</span>}
            </strong>
            {unread > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                style={{
                  background: "none",
                  border: 0,
                  color: "var(--mint)",
                  fontSize: 11,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                <CheckCheck size={13} /> Mark all read
              </button>
            )}
          </div>

          <div style={{ overflowY: "auto", flex: 1, minHeight: 0 }}>
            {items.length === 0 ? (
              <p className="quiet-note" style={{ padding: 20, textAlign: "center", margin: 0 }}>
                No notifications yet. New orders, uploaded files, and delivery updates will appear
                right here.
              </p>
            ) : (
              items.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: "11px 14px",
                    borderBottom: "1px solid var(--stroke)",
                    background: n.is_read ? "transparent" : "#8dd5c30d",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <strong style={{ fontSize: 12, color: "var(--ink)", lineHeight: 1.35 }}>
                      {n.title}
                    </strong>
                    {!n.is_read && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        style={{
                          background: "none",
                          border: 0,
                          color: "var(--mint)",
                          fontSize: 10,
                          cursor: "pointer",
                          flexShrink: 0,
                        }}
                      >
                        Read
                      </button>
                    )}
                  </div>
                  <p style={{ fontSize: 11, color: "var(--muted)", margin: "4px 0 6px", lineHeight: 1.45 }}>
                    {n.body}
                  </p>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 10, color: "var(--dim)" }}>
                      {formatReadableDateTime(n.created_at)}
                    </span>
                    {n.action_url && (
                      <Link
                        href={n.action_url}
                        onClick={() => {
                          if (!n.is_read) markRead(n.id);
                          setOpen(false);
                        }}
                        style={{
                          fontSize: 10.5,
                          color: "var(--mint)",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 3,
                        }}
                      >
                        Open <ArrowUpRight size={11} />
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div
            style={{
              padding: "10px 14px",
              borderTop: "1px solid var(--stroke)",
              background: "#101823",
              textAlign: "center",
            }}
          >
            <Link
              href={hubHref}
              onClick={() => setOpen(false)}
              style={{
                fontSize: 11.5,
                color: "var(--mint)",
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontWeight: 600,
              }}
            >
              Open Notification Centre {isStaff ? "& WhatsApp/Email settings" : ""}
              <ArrowUpRight size={12} />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
