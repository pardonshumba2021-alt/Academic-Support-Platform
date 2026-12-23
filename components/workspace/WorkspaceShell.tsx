"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  GraduationCap,
  ArrowUpRight,
  Search,
  ChevronDown,
  X,
  Menu,
  LogOut,
  ShieldCheck,
  CornerDownLeft,
  LockKeyhole,
  ArrowLeft,
  LoaderCircle,
} from "lucide-react";
import { navigationFor, searchablePages, type WorkspaceKind } from "@/lib/workspace/navigation";
import { roleShortLabel } from "@/lib/constants/roles";
import { createClient } from "@/lib/supabase/client";
import { BackButton, useTrackInSiteHistory } from "@/components/BackButton";
import NotificationBell from "@/components/workspace/NotificationBell";
import { InstallAppButton } from "@/components/pwa/InstallAppProvider";

const ROUTE_ALIASES: Record<string, string> = {
  "/admin/manage/enquiries": "/admin/enquiries",
  "/admin/manage/appointments": "/admin/appointments",
  "/admin/manage/orders": "/admin/orders",
  "/admin/manage/access": "/admin/users",
  "/admin/manage/services": "/admin/services",
  "/admin/manage/content": "/admin/content",
  "/admin/manage/decisions": "/admin/governance",
  "/admin/manage/config-business": "/admin/settings",
  "/finance/manage/quotes": "/finance/quotes",
  "/finance/manage/invoices": "/finance/invoices",
  "/finance/manage/receipts": "/finance/receipts",
  "/finance/manage/expenses": "/finance/expenses",
};

type Props = {
  children: React.ReactNode;
  name: string;
  role: string;
  kind?: WorkspaceKind;
  preview?: boolean;
  previewPath?: string;
};

export default function WorkspaceShell({
  children,
  name,
  role,
  kind = "founder",
  preview = false,
  previewPath,
}: Props) {
  const actualPath = usePathname();
  useTrackInSiteHistory();
  const path = preview && previewPath ? previewPath : actualPath;
  const normalizedPath = ROUTE_ALIASES[path] || path;
  const [prevPath, setPrevPath] = useState(path);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const [term, setTerm] = useState("");
  const [menu, setMenu] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [error, setError] = useState("");
  const sidebarRef = useRef<HTMLElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  if (path !== prevPath) {
    setPrevPath(path);
    if (mobile) setMobile(false);
    if (menu) setMenu(false);
    if (search) setSearch(false);
  }

  const canSeePage = ({ href }: { href: string }) => href === "/admin/community" ? role === "owner" : href === "/dashboard/messages" ? role === "student" : true;
  const baseGroups =
    kind === "employee"
      ? navigationFor(kind)
      : [
          ...navigationFor(kind),
          {
            label: "DELEGATED CONTROLS",
            items: [{ href: "/manage", label: "My management permissions", icon: ShieldCheck }],
          },
        ];
  const groups = baseGroups.map((group) => ({ ...group, items: group.items.filter(canSeePage) }));
  const allPages =
    kind === "founder" || (kind === "finance" && ["owner", "admin"].includes(role))
      ? searchablePages.filter(canSeePage)
      : groups.flatMap((g) => g.items);
  const results = allPages.filter(
    (x, i, a) =>
      a.findIndex((v) => v.href === x.href) === i &&
      x.label.toLowerCase().includes(term.toLowerCase()),
  );
  const current =
    allPages.find((x) => x.href === path || x.href === normalizedPath)?.label ||
    (path.startsWith("/admin/manage/")
      ? "Control centre"
      : path.startsWith("/manage/")
        ? "Delegated controls"
        : path.startsWith("/design-preview")
          ? "Overview"
          : "Workspace");
  const title =
    kind === "founder"
      ? "Founder workspace"
      : kind === "finance"
        ? "Finance workspace"
        : kind === "student"
          ? "Student workspace"
          : kind === "employee"
            ? "Employee workspace"
            : "Staff workspace";

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
      if (e.key === "Escape") {
        setMobile(false);
        setMenu(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setMenu(false);
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [menu]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (search) {
      if (!el.open) el.showModal();
      searchRef.current?.focus();
    } else if (el.open) {
      el.close();
    }
  }, [search]);

  useEffect(() => {
    if (!mobile) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sidebarRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const trap = (e: KeyboardEvent) => {
      if (e.key !== "Tab") return;
      const nodes = sidebarRef.current?.querySelectorAll<HTMLElement>(
        "a[href],button:not([disabled])",
      );
      if (!nodes?.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", trap);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", trap);
      previous?.focus();
    };
  }, [mobile]);

  const initials = name
    .split(" ")
    .filter(Boolean)
    .map((x) => x[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  function closeSearch() {
    setSearch(false);
    setTerm("");
  }

  async function signOut() {
    setSigningOut(true);
    setError("");
    try {
      const { error: signOutError } = await createClient().auth.signOut();
      if (signOutError) throw signOutError;
      const dest = kind === "founder" ? "/founder-login" : "/login";
      // Full navigation clears any cached authenticated RSC payload.
      window.location.assign(dest);
    } catch {
      setError("Sign-out failed. Please try again.");
      setSigningOut(false);
    }
  }

  return (
    <div className="executive-workspace">
      <a className="exec-skip" href="#workspace-main">
        Skip to workspace content
      </a>
      {mobile && (
        <button
          className="sidebar-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside
        ref={sidebarRef}
        className={`exec-sidebar ${mobile ? "is-open" : ""}`}
        aria-label="Workspace navigation"
      >
        <button
          type="button"
          className="mobile-close"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        >
          <X size={18} />
        </button>
        <Link
          href={
            preview
              ? "/design-preview"
              : kind === "founder"
                ? "/admin/founder"
                : kind === "finance"
                  ? "/finance"
                  : kind === "student"
                    ? "/dashboard"
                    : kind === "employee"
                      ? "/manage"
                      : `/${kind}`
          }
          className="exec-brand"
        >
          <span className="brand-mark">
            <GraduationCap size={24} />
          </span>
          <span>
            ACADEMIC SUPPORT<span>PLATFORM</span>
          </span>
        </Link>
        <div className="workspace-switch">
          <span className="workspace-orb">
            <ShieldCheck size={17} />
          </span>
          <span>
            {title}
            <small>{preview ? "Design review" : "Private workspace"}</small>
          </span>
          <LockKeyhole size={13} />
        </div>
        <nav className="exec-navigation">
          {groups.map((group) => (
            <div key={group.label} className="nav-group">
              <p>{group.label}</p>
              {group.items.map((item) => {
                const active = path === item.href || normalizedPath === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={preview ? `/design-preview?view=${item.href}` : item.href}
                    onClick={() => {
                      setMobile(false);
                      if (preview) closeSearch();
                    }}
                    className={`exec-nav-link ${active ? "active" : ""}`}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                    {active && <span className="active-pin" />}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          {kind === "finance" && ["owner", "admin"].includes(role) && (
            <Link
              className="back-workspace"
              href={preview ? "/design-preview" : "/admin/founder"}
            >
              <ArrowLeft size={15} /> Founder workspace
            </Link>
          )}
          <div className="environment-note">
            <span className="status-dot" />
            <span>
              {preview ? "Preview environment" : "Role-protected access"}
              <small>
                {preview ? "Illustrative data only" : "Permissions enforced by database RLS"}
              </small>
            </span>
          </div>
            <div style={{ marginTop: 10 }}>
              <InstallAppButton variant="workspace" label="Install ASP App" />
            </div>
            <Link
              href={preview ? "https://academic-support-platform-5gfn.vercel.app/" : "/"}
              className="public-site-link"
              target="_blank"
              rel="noopener noreferrer"
            >
              Open public website <ArrowUpRight size={14} />
            </Link>
        </div>
      </aside>
      <div className="exec-frame">
        <header className="exec-topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-toggle"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
            >
              <Menu size={21} />
            </button>
            {!preview &&
              !["/admin/founder", "/finance", "/dashboard", "/tutor", "/reviewer", "/manage"].includes(
                path,
              ) && <BackButton variant="workspace" />}
            <span className="breadcrumb-root">Workspace</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{current}</strong>
          </div>
          <div className="topbar-actions">
            <button
              aria-label="Search workspace pages"
              className="workspace-search"
              onClick={() => setSearch(true)}
            >
              <Search size={15} />
              <span>Find anything…</span>
              <kbd>⌘ K</kbd>
            </button>
            <NotificationBell
              isStaff={
                kind === "founder" ||
                kind === "finance" ||
                kind === "tutor" ||
                kind === "reviewer"
              }
              hubHref={
                kind === "founder"
                  ? "/admin/notifications"
                  : kind === "tutor"
                    ? "/tutor/notifications"
                    : kind === "reviewer"
                      ? "/reviewer/notifications"
                      : kind === "finance"
                        ? "/finance/notifications"
                        : kind === "employee"
                          ? "/manage/notifications"
                          : "/dashboard/notifications"
              }
              preview={preview}
              onOpenChange={(isOpen) => {
                if (isOpen) setMenu(false);
              }}
            />
            <span className="private-pill">
              <LockKeyhole size={12} /> PRIVATE
            </span>
            <div ref={profileRef} className="profile-area">
              <button
                className="profile-button"
                onClick={() => setMenu(!menu)}
                aria-expanded={menu}
                aria-label="Account menu"
              >
                <span className="avatar">{initials || "FW"}</span>
                <ChevronDown size={13} />
              </button>
              {menu && (
                <div className="account-menu">
                  <strong>{name}</strong>
                  <span>{roleShortLabel(role)}</span>
                  {preview ? (
                    <p>Design preview. No live account.</p>
                  ) : (
                    <>
                      <button disabled={signingOut} onClick={signOut}>
                        {signingOut ? <LoaderCircle size={15} /> : <LogOut size={15} />} Sign out
                      </button>
                      {error && <p role="alert">{error}</p>}
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
        {preview && (
          <div className="design-banner">
            <span>
              <span className="status-dot gold" /> DESIGN REVIEW · Illustrative sample records. Not
              your live database.
            </span>
            <Link href="/founder-login">
              Live login <ArrowUpRight size={13} />
            </Link>
          </div>
        )}
        {kind === "student" && ["owner", "admin"].includes(role) && (
          <div className="design-banner">
            <span>You are viewing the student workspace with an administrator account.</span>
            <Link href="/admin/founder">
              Return to Founder Workspace <ArrowUpRight size={13} />
            </Link>
          </div>
        )}
        <main id="workspace-main" className="exec-content">
          {children}
        </main>
        <footer className="exec-footer">
          <span>
            ACADEMIC SUPPORT PLATFORM <span className="footer-divider">/</span> {title}
          </span>
          <span>Built around learning. Governed with integrity.</span>
        </footer>
      </div>
      <dialog
        ref={dialogRef}
        aria-label="Search workspace"
        className="command-dialog"
        onCancel={closeSearch}
        onClick={(e) => {
          if (e.target === e.currentTarget) closeSearch();
        }}
      >
        <div className="command-head">
          <Search size={20} />
          <input
            ref={searchRef}
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search workspace pages…"
            aria-label="Search workspace pages"
          />
          <button className="icon-button" onClick={closeSearch} aria-label="Close search">
            <X size={18} />
          </button>
        </div>
        <p className="command-label">QUICK NAVIGATION</p>
        <div className="command-results">
          {results.map((item) => (
            <Link
              key={item.href}
              href={preview ? `/design-preview?view=${item.href}` : item.href}
              onClick={closeSearch}
            >
              <item.icon size={17} />
              {item.label}
              <CornerDownLeft size={13} />
            </Link>
          ))}
          {!results.length && (
            <p className="muted p-6">No matching pages. Try “finance” or “orders”.</p>
          )}
        </div>
        <div className="command-footer">
          Searches pages only—not private student records. <kbd>esc</kbd> to close
        </div>
      </dialog>
    </div>
  );
}
