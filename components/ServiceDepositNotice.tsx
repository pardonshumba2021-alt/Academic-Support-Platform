import Link from "next/link";
import { ArrowRight, Wallet } from "lucide-react";
import { DEFAULT_DEPOSIT_POLICY } from "@/lib/management/public-config";

type Props = {
  depositMode?: string | null;
  compact?: boolean;
  className?: string;
};

/**
 * Clean, single-source-of-truth payment & deposit schedule banner displayed
 * across the Services catalogue and Home page services section. Reads directly
 * from `workspace_settings.commercial.deposit_mode` so Founders can update it
 * anytime in Admin Settings without a code deploy.
 */
export default function ServiceDepositNotice({
  depositMode,
  compact = false,
  className = "",
}: Props) {
  const raw = String(depositMode || "").trim();
  if (raw.toLowerCase() === "none") return null;

  const policyText = raw || DEFAULT_DEPOSIT_POLICY;
  const showsFiftySplit = /\b50%\b/.test(policyText);

  return (
    <aside
      aria-label="Standard payment terms"
      className={`rounded-2xl border border-teal/25 bg-white shadow-sm ${
        compact ? "p-4 sm:p-5" : "p-5 sm:p-6"
      } ${className}`}
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            className="w-10 h-10 rounded-xl bg-teal-light text-teal flex items-center justify-center shrink-0 mt-0.5"
            aria-hidden="true"
          >
            <Wallet className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-teal">
              Standard Payment Terms · All Services
            </p>
            <p className="text-sm text-navy font-medium mt-1 leading-relaxed public-copy">
              {policyText}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 lg:shrink-0 sm:pl-14 lg:pl-0">
          {showsFiftySplit && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-navy/5 border border-navy/15 px-3 py-1.5 font-semibold text-navy whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-teal" aria-hidden="true" />
                50% deposit to commence
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/15 border border-amber/30 px-3 py-1.5 font-semibold text-amber-800 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-700" aria-hidden="true" />
                50% balance before delivery
              </span>
            </div>
          )}
          <Link
            href="/payments"
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal hover:text-navy hover:underline whitespace-nowrap sm:ml-1"
          >
            Payment terms
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </aside>
  );
}
