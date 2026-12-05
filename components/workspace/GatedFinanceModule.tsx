import Link from "next/link";
import { LockKeyhole, ShieldCheck, ArrowUpRight } from "lucide-react";
import ModuleHeading from "./ModuleHeading";
import { financeModules } from "@/lib/workspace/modules";

export default function GatedFinanceModule({ section }: { section: string }) {
  const m = financeModules[section] || financeModules.reports;
  return (
    <>
      <ModuleHeading
        section={`FINANCE / ${m.description}`}
        title={m.title}
        description="A structured implementation brief from your finance blueprint. Live branded downloads are available in the Reports Centre and Accounting Controls."
      />
      <div className="info-note">
        <LockKeyhole size={18} />
        <span>
          <strong>Automated workflow gated pending posting sign-off.</strong> To download, print
          (PDF with logo), or export CSV/Excel reports from live database records today, open the{" "}
          <Link href="/finance/reports" style={{ textDecoration: "underline", fontWeight: 600 }}>
            Reports Centre
          </Link>{" "}
          or manage approved accounts and journals in{" "}
          <Link href="/finance/accounting" style={{ textDecoration: "underline", fontWeight: 600 }}>
            Accounting Controls
          </Link>
          .
        </span>
      </div>
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2>{m.description}</h2>
            <p>Intended workflow · awaiting implementation and review</p>
          </div>
          <span className="panel-tag gold">REVIEW GATE</span>
        </div>
        <div className="panel-body">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
            <Link href="/finance/reports" className="exec-button primary">
              Open Branded Reports Centre <ArrowUpRight size={13} />
            </Link>
            <Link href="/finance/accounting" className="exec-button ghost">
              Open Accounting Controls <ArrowUpRight size={13} />
            </Link>
          </div>
          <div className="progress-steps">
            {m.steps.map((s, i) => (
              <span key={s}>
                {String(i + 1).padStart(2, "0")} &nbsp; {s}
              </span>
            ))}
          </div>
          {section === "balance-sheet" && (
            <div className="ledger-equation">
              <span>Assets</span>
              <span>=</span>
              <span>Liabilities + Equity</span>
            </div>
          )}
          {section === "ledger" && (
            <div className="ledger-equation">
              <span>Debits</span>
              <span>=</span>
              <span>Credits</span>
            </div>
          )}
          <div className="draft-preview">
            <h3>What must be true before this goes live</h3>
            {m.requirements.map((r, i) => (
              <p key={r} style={{ marginTop: 13 }}>
                <span style={{ color: "#cfbb8e", marginRight: 10 }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                {r}
              </p>
            ))}
          </div>
        </div>
        <div className="panel-footer">
          <span>[REVIEW GATE — ACCOUNTANT &amp; OWNER TO APPROVE]</span>
          <ShieldCheck size={14} />
        </div>
      </section>
    </>
  );
}
