"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Home, ChevronRight } from "lucide-react";

const STACK_KEY = "asp_in_site_nav_stack_v1";
const MAX_STACK = 30;

const ROUTE_LABELS: Record<string, string> = {
  services: "Services",
  payments: "Payments & Terms",
  founders: "Founders",
  testimonials: "Testimonials",
  "plagiarism-checker": "Plagiarism Checker",
  resources: "Resources",
  faq: "FAQs & Help",
  contact: "Contact Us",
  ai: "AI Assistant",
  login: "Sign In",
  "founder-login": "Founder Login",
  register: "Register",
  "forgot-password": "Forgot Password",
  "reset-password": "Reset Password",
  privacy: "Privacy Notice",
  terms: "Terms",
  "integrity-policy": "Integrity Policy",
  accessibility: "Accessibility",
};

function labelForSegment(seg: string): string {
  if (ROUTE_LABELS[seg]) return ROUTE_LABELS[seg];
  return seg
    .replace(/^config-/, "Settings: ")
    .replace(/-/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function fallbackParentFor(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  const clean = pathname.replace(/\/+$/, "") || "/";

  // Workspace smart parents
  if (clean.startsWith("/admin/manage/")) return "/admin/manage";
  if (clean.startsWith("/admin/") && clean !== "/admin/founder") return "/admin/founder";
  if (clean === "/admin" || clean === "/admin/founder") return "/";
  if (clean.startsWith("/finance/manage/")) return "/finance";
  if (clean.startsWith("/finance/")) return "/finance";
  if (clean.startsWith("/dashboard/orders/")) return "/dashboard/orders";
  if (clean.startsWith("/dashboard/")) return "/dashboard";
  if (clean.startsWith("/tutor/")) return "/tutor";
  if (clean.startsWith("/manage/")) return "/manage";

  // Public smart parents
  const parts = clean.split("/").filter(Boolean);
  if (parts.length <= 1) return "/";
  return "/" + parts.slice(0, -1).join("/");
}

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(STACK_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeStack(stack: string[]) {
  try {
    sessionStorage.setItem(STACK_KEY, JSON.stringify(stack.slice(-MAX_STACK)));
  } catch {
    // sessionStorage unavailable
  }
}

/** Tracks in-site navigation history so Back stays safely inside the website. */
export function useTrackInSiteHistory() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname) return;
    const stack = readStack();
    if (stack[stack.length - 1] !== pathname) {
      stack.push(pathname);
      writeStack(stack);
    }
  }, [pathname]);
}

export function BackButton({
  fallbackHref,
  label = "Back",
  variant = "public",
}: {
  fallbackHref?: string;
  label?: string;
  variant?: "public" | "workspace";
}) {
  const router = useRouter();
  const pathname = usePathname() || "/";

  function handleBack() {
    const fallback = fallbackHref || fallbackParentFor(pathname);
    const stack = readStack();
    // Pop current page if at top
    if (stack[stack.length - 1] === pathname) {
      stack.pop();
    }
    const previous = stack.pop();
    if (previous && previous !== pathname && previous.startsWith("/")) {
      writeStack([...stack, previous]);
      router.push(previous);
      return;
    }
    router.push(fallback);
  }

  if (variant === "workspace") {
    return (
      <button
        type="button"
        onClick={handleBack}
        aria-label="Go back to previous page"
        className="exec-button ghost"
        style={{ padding: "5px 10px", fontSize: 12, marginRight: 6 }}
      >
        <ArrowLeft size={13} />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleBack}
      aria-label="Go back to previous page"
      className="inline-flex items-center gap-1.5 text-xs font-semibold text-navy bg-white border border-slate-300 hover:border-teal hover:text-teal px-3 py-1.5 rounded-full shadow-xs transition"
    >
      <ArrowLeft className="w-3.5 h-3.5" />
      <span>{label}</span>
    </button>
  );
}

export function PublicBackBar() {
  useTrackInSiteHistory();
  const pathname = usePathname() || "/";
  if (pathname === "/") return null;

  const segments = pathname.split("/").filter(Boolean);
  const crumbs = segments.map((seg, i) => ({
    href: "/" + segments.slice(0, i + 1).join("/"),
    label: labelForSegment(seg),
    isLast: i === segments.length - 1,
  }));

  return (
    <div className="bg-slate-50 border-b border-slate-200">
      <div className="mx-auto max-w-7xl px-4 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <BackButton variant="public" />
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-slate-500 overflow-x-auto whitespace-nowrap"
          >
            <Link
              href="/"
              className="inline-flex items-center gap-1 hover:text-teal font-medium"
            >
              <Home className="w-3.5 h-3.5" />
              Home
            </Link>
            {crumbs.map((c) => (
              <span key={c.href} className="inline-flex items-center gap-1.5">
                <ChevronRight className="w-3 h-3 text-slate-400" aria-hidden />
                {c.isLast ? (
                  <span className="font-semibold text-navy truncate max-w-[200px] sm:max-w-xs">
                    {c.label}
                  </span>
                ) : (
                  <Link href={c.href} className="hover:text-teal">
                    {c.label}
                  </Link>
                )}
              </span>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
