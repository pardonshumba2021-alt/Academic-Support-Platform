"use client";
import { useEffect, useState, useRef, useCallback, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CheckCheck, ArrowUpRight, Sparkles, X } from "lucide-react";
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

type AnchorPos = {
  isMobile: boolean;
  top: number;
  right: number;
};

function computeAnchor(el: HTMLElement | null): AnchorPos {
  if (typeof window === "undefined") {
    return { isMobile: false, top: 72, right: 16 };
  }
  const vw = window.innerWidth;
  const vh = window.visualViewport?.height || window.innerHeight;
  const isMobile = vw <= 760;
  if (!el) {
    return { isMobile, top: isMobile ? 76 : 74, right: 16 };
  }
  const rect = el.getBoundingClientRect();
  const minTop = 12;
  const maxTop = Math.max(minTop, Math.round(vh - 220));
  const top = Math.max(minTop, Math.min(Math.round(rect.bottom + 8), maxTop));
  const right = Math.max(12, Math.min(Math.round(vw - rect.right), Math.max(12, vw - 260)));
  return { isMobile, top, right };
}

export default function NotificationBell({
  isStaff,
  hubHref: hubHrefProp,
  preview = false,
  onOpenChange,
}: {
  isStaff: boolean;
  hubHref?: string;
  preview?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const pathname = usePathname();
  const [prevPath, setPrevPath] = useState(pathname);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<AnchorPos>({ isMobile: false, top: 72, right: 16 });
  const [items, setItems] = useState<InAppNotif[]>([]);
  const [unread, setUnread] = useState(0);
  const [hasLoaded, setHasLoaded] = useState(false);
  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  if (pathname !== prevPath) {
    setPrevPath(pathname);
    if (open) setOpen(false);
  }

  const hubHref = hubHrefProp || (isStaff ? "/admin/notifications" : "/dashboard/notifications");

  const closePanel = useCallback(
    (restoreFocus = false) => {
      setOpen(false);
      onOpenChange?.(false);
      if (restoreFocus) {
        window.requestAnimationFrame(() => btnRef.current?.focus());
      }
    },
    [onOpenChange],
  );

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
      setHasLoaded(true);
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
    if (!open) return;

    const reposition = () => {
      setAnchor(computeAnchor(btnRef.current));
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      closePanel(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closePanel(true);
      }
    };

    const lockScroll = window.innerWidth <= 760;
    const prevOverflow = lockScroll ? document.body.style.overflow : "";
    if (lockScroll) {
      document.body.style.overflow = "hidden";
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition, { passive: true });
    window.addEventListener("orientationchange", reposition);
    window.addEventListener("scroll", reposition, { passive: true });

    return () => {
      if (lockScroll) {
        document.body.style.overflow = prevOverflow;
      }
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("orientationchange", reposition);
      window.removeEventListener("scroll", reposition);
    };
  }, [open, closePanel]);

  async function markRead(id: string) {
    const supabase = createClient();
    const { error } = await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    if (error) return;
    setItems((prev) => prev.map((x) => (x.id === id ? { ...x, is_read: true } : x)));
    setUnread((c) => Math.max(0, c - 1));
  }

  async function markAllRead() {
    const unreadIds = items.filter((i) => !i.is_read).map((i) => i.id);
    if (!unreadIds.length) return;
    const supabase = createClient();
    const { error } = await supabase.from("notifications").update({ is_read: true }).in("id", unreadIds);
    if (error) return;
    setItems((prev) => prev.map((x) => ({ ...x, is_read: true })));
    setUnread(0);
  }

  if (preview) return null;

  const panelStyle: CSSProperties = anchor.isMobile
    ? {
        top: anchor.top,
        maxHeight: `calc(100dvh - ${anchor.top}px - max(14px, var(--asp-safe-bottom, 0px)))`,
      }
    : {
        top: anchor.top,
        right: anchor.right,
        maxHeight: `min(560px, calc(100dvh - ${anchor.top}px - 20px))`,
      };

  const portalContent =
    open && typeof document !== "undefined"
      ? createPortal(
          <>
            <div
              className={`asp-notif-scrim ${anchor.isMobile ? "is-mobile" : ""}`}
              aria-hidden="true"
              onClick={() => closePanel(false)}
            />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal={anchor.isMobile ? true : undefined}
              aria-label="Notifications"
              className={`asp-notif-panel ${anchor.isMobile ? "is-mobile" : ""}`}
              style={panelStyle}
            >
              <div className="asp-notif-head">
                <strong className="asp-notif-title">
                  <Sparkles size={14} color="#d5bb83" aria-hidden="true" />
                  <span>Notifications</span>
                  {unread > 0 && <span className="asp-notif-pill">{unread} new</span>}
                </strong>
                <div className="asp-notif-head-actions">
                  {unread > 0 && (
                    <button
                      type="button"
                      className="asp-notif-mark-all"
                      onClick={() => void markAllRead()}
                    >
                      <CheckCheck size={14} aria-hidden="true" />
                      <span>Mark all</span>
                    </button>
                  )}
                  <button
                    type="button"
                    className="asp-notif-close"
                    aria-label="Close notifications"
                    onClick={() => closePanel(true)}
                  >
                    <X size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="asp-notif-list">
                {!hasLoaded && items.length === 0 ? (
                  <p className="asp-notif-empty">Loading notifications…</p>
                ) : items.length === 0 ? (
                  <p className="asp-notif-empty">
                    No notifications yet. New orders, payment proofs, uploaded files, and delivery
                    updates will appear right here.
                  </p>
                ) : (
                  items.map((n) => (
                    <div
                      key={n.id}
                      className={`asp-notif-item ${n.is_read ? "is-read" : "is-unread"}`}
                    >
                      <div className="asp-notif-item-top">
                        <strong>{n.title}</strong>
                        {!n.is_read && (
                          <button
                            type="button"
                            className="asp-notif-read-btn"
                            onClick={() => void markRead(n.id)}
                          >
                            Read
                          </button>
                        )}
                      </div>
                      <p className="asp-notif-item-body">{n.body}</p>
                      <div className="asp-notif-item-meta">
                        <span>{formatReadableDateTime(n.created_at)}</span>
                        {n.action_url && (
                          <Link
                            href={n.action_url}
                            className="asp-notif-open-link"
                            onClick={() => {
                              if (!n.is_read) void markRead(n.id);
                              closePanel(false);
                            }}
                          >
                            Open <ArrowUpRight size={13} aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="asp-notif-foot">
                <Link
                  href={hubHref}
                  className="asp-notif-hub-link"
                  onClick={() => closePanel(false)}
                >
                  <span>
                    Open Notification Centre
                    {isStaff ? " & alert settings" : ""}
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="asp-notif-wrap">
      <button
        ref={btnRef}
        type="button"
        className={`icon-button asp-notif-btn ${unread > 0 ? "has-unread" : ""} ${open ? "is-open" : ""}`}
        aria-label={unread > 0 ? `Notifications (${unread} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          const next = !open;
          if (next) {
            setAnchor(computeAnchor(btnRef.current));
            void load();
          }
          setOpen(next);
          onOpenChange?.(next);
        }}
      >
        <Bell className="asp-notif-icon" size={18} aria-hidden="true" />
        {unread > 0 && (
          <span className="asp-notif-badge" aria-hidden="true">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {portalContent}
    </div>
  );
}
