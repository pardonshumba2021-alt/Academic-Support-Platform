"use client";

import { useState } from "react";
import { ArrowRightLeft, Loader2, Save, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { fmtMoney, translateAmount, type AccountRow } from "@/lib/accounting/engine";

export type SubledgerTarget = {
  entity: "invoice" | "receipt" | "expense";
  id: string;
  docNo: string;
  amount: number;
  currency: string;
  defaultDate: string;
  debitAccountId?: string | null;
  creditAccountId?: string | null;
  description?: string;
};

export default function SubledgerJournalModal({
  target,
  accounts,
  reportingCurrency = "USD",
  precision = 2,
  defaultFxSource = "RBZ official daily interbank mid-rate",
  onClose,
  onCreated,
}: {
  target: SubledgerTarget;
  accounts: AccountRow[];
  reportingCurrency?: string;
  precision?: number;
  defaultFxSource?: string;
  onClose: () => void;
  onCreated: (journalId: string) => void;
}) {
  const activeReviewed = accounts
    .filter((a) => a.is_active && a.is_reviewed)
    .sort((a, b) => a.account_code.localeCompare(b.account_code, undefined, { numeric: true }));

  const txCur = (target.currency || reportingCurrency).toUpperCase();
  const repCur = reportingCurrency.toUpperCase();
  const needsFx = txCur !== repCur;

  const [debitId, setDebitId] = useState(target.debitAccountId || "");
  const [creditId, setCreditId] = useState(target.creditAccountId || "");
  const [entryDate, setEntryDate] = useState(
    (target.defaultDate || new Date().toISOString().slice(0, 10)).slice(0, 10),
  );
  const [narration, setNarration] = useState(
    target.description ||
      `${target.entity[0].toUpperCase() + target.entity.slice(1)} ${target.docNo}`,
  );
  const [fxQuote, setFxQuote] = useState<"tx_per_reporting" | "reporting_per_tx">(
    "tx_per_reporting",
  );
  const [fxRate, setFxRate] = useState("");
  const [fxDate, setFxDate] = useState(entryDate);
  const [fxSource, setFxSource] = useState(defaultFxSource);
  const [fxRef, setFxRef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const numericRate = Number(fxRate);
  const translated = needsFx
    ? translateAmount(target.amount, txCur, repCur, numericRate, fxQuote, precision)
    : target.amount;

  const hint =
    target.entity === "invoice"
      ? "Typical Accrual Entry: Debit Accounts Receivable (asset) · Credit Service Revenue (revenue) or Customer Advances (liability)."
      : target.entity === "receipt"
        ? "Typical Entry: Debit Bank / EcoCash / InnBucks (asset) · Credit Accounts Receivable (asset) or Customer Advances (liability if paid upfront before delivery)."
        : "Typical Entry: Debit Expense Account (expense) · Credit Bank / EcoCash / Petty Cash (asset) or Accounts Payable (liability if unpaid).";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!debitId || !creditId) {
      setError("Select both a Debit Account and a Credit Account.");
      return;
    }
    if (debitId === creditId) {
      setError("Debit Account and Credit Account cannot be the same.");
      return;
    }
    if (needsFx && (!Number.isFinite(numericRate) || numericRate <= 0)) {
      setError(`Enter a valid positive exchange rate for ${txCur} → ${repCur}.`);
      return;
    }
    if (needsFx && fxSource.trim().length < 3) {
      setError("Enter the exchange-rate source (e.g. RBZ daily interbank mid-rate).");
      return;
    }
    setBusy(true);
    try {
      const db = createClient();
      const { data, error: rpcErr } = await db.rpc("prepare_subledger_journal", {
        p_entity: target.entity,
        p_record_id: target.id,
        p_fx: {
          debit_account_id: debitId,
          credit_account_id: creditId,
          entry_date: entryDate,
          narration: narration.trim(),
          ...(needsFx
            ? {
                exchange_rate: fxRate.trim(),
                fx_rate_quote: fxQuote,
                fx_rate_source: fxSource.trim(),
                fx_rate_date: fxDate || entryDate,
                fx_rate_reference: fxRef.trim(),
              }
            : {}),
        },
      });
      if (rpcErr) {
        setError(rpcErr.message || "Database rejected journal creation.");
        setBusy(false);
        return;
      }
      onCreated(String(data || ""));
    } catch (err: any) {
      setError(err?.message || "Unexpected error creating draft journal.");
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Prepare GL journal for ${target.docNo}`}
      className="workspace-modal-backdrop"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="panel workspace-modal-card"
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        onInvalid={(e) => {
          const targetEl = e.target;
          if (
            targetEl instanceof HTMLElement &&
            e.currentTarget.querySelector(":invalid") === targetEl
          ) {
            targetEl.scrollIntoView({ block: "center", behavior: "smooth" });
          }
        }}
        style={{ width: "min(620px, 100%)" }}
      >
        <div className="modal-header-sticky">
          <div style={{ minWidth: 0 }}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 18 }}>
              <ArrowRightLeft size={16} /> Prepare Linked GL Journal · {target.docNo}
            </h2>
            <p className="quiet-note" style={{ margin: 0 }}>
              Creates a balanced <strong>draft journal</strong> linked to this {target.entity}. It
              still follows your maker-checker Approve &amp; Execute workflow in Accounting Controls.
            </p>
          </div>
          <button
            type="button"
            className="icon-button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="modal-scroll-body" style={{ display: "grid", gap: 14 }}>
          <p className="quiet-note" style={{ margin: 0 }}>
            <strong>Document amount:</strong> {txCur} {fmtMoney(target.amount, precision)}
            {needsFx && translated > 0 ? `  →  ${repCur} ${fmtMoney(translated, precision)}` : ""}
            <br />
            {hint}
          </p>

          {activeReviewed.length < 2 && (
            <p className="error-note" style={{ margin: 0 }}>
              You need at least 2 active, reviewed accounts across the relevant classes. Visit{" "}
              <strong>Accounting controls → Chart of accounts</strong> to load &amp; approve your
              accounts first.
            </p>
          )}

          <div className="governance-form-grid">
            <label className="governance-field">
              <span>Debit Account (Dr) *</span>
              <select value={debitId} onChange={(e) => setDebitId(e.target.value)} required>
                <option value="">Select reviewed account…</option>
                {activeReviewed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_code} · {a.account_name} ({a.classification})
                  </option>
                ))}
              </select>
            </label>
            <label className="governance-field">
              <span>Credit Account (Cr) *</span>
              <select value={creditId} onChange={(e) => setCreditId(e.target.value)} required>
                <option value="">Select reviewed account…</option>
                {activeReviewed.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.account_code} · {a.account_name} ({a.classification})
                  </option>
                ))}
              </select>
            </label>
            <label className="governance-field">
              <span>Journal Entry Date *</span>
              <input
                type="date"
                required
                value={entryDate}
                onChange={(e) => setEntryDate(e.target.value)}
              />
            </label>
            <label className="governance-field">
              <span>Currency</span>
              <input type="text" value={txCur} disabled />
            </label>
            <label className="governance-field governance-field-wide">
              <span>Journal Narration *</span>
              <input
                type="text"
                required
                minLength={3}
                maxLength={1000}
                value={narration}
                onChange={(e) => setNarration(e.target.value)}
              />
            </label>
          </div>

          {needsFx && (
            <div
              style={{
                border: "1px solid #6182a155",
                background: "#13202e",
                borderRadius: 8,
                padding: 14,
                display: "grid",
                gap: 12,
              }}
            >
              <strong style={{ fontSize: 12, color: "#a8bfd7" }}>
                IAS 21 Multi-Currency Translation ({txCur} → {repCur})
              </strong>
              <div className="governance-form-grid">
                <label className="governance-field">
                  <span>Rate Quote Direction</span>
                  <select
                    value={fxQuote}
                    onChange={(e) =>
                      setFxQuote(e.target.value as "tx_per_reporting" | "reporting_per_tx")
                    }
                  >
                    <option value="tx_per_reporting">
                      1 {repCur} = X {txCur} (e.g. 1 USD = 26.50 ZWG)
                    </option>
                    <option value="reporting_per_tx">
                      1 {txCur} = X {repCur} (e.g. 1 GBP = 1.27 USD)
                    </option>
                  </select>
                </label>
                <label className="governance-field">
                  <span>Spot Exchange Rate *</span>
                  <input
                    type="number"
                    step="any"
                    min="0.00000001"
                    required
                    placeholder={fxQuote === "tx_per_reporting" ? "e.g. 26.50" : "e.g. 0.0377"}
                    value={fxRate}
                    onChange={(e) => setFxRate(e.target.value)}
                  />
                </label>
                <label className="governance-field">
                  <span>Rate Source *</span>
                  <input
                    type="text"
                    required
                    value={fxSource}
                    onChange={(e) => setFxSource(e.target.value)}
                    placeholder="RBZ daily interbank mid-rate"
                  />
                </label>
                <label className="governance-field">
                  <span>Spot Rate Date *</span>
                  <input
                    type="date"
                    required
                    value={fxDate}
                    onChange={(e) => setFxDate(e.target.value)}
                  />
                </label>
                <label className="governance-field governance-field-wide">
                  <span>Source Reference / Bulletin # (optional)</span>
                  <input
                    type="text"
                    value={fxRef}
                    onChange={(e) => setFxRef(e.target.value)}
                    placeholder="e.g. RBZ Bulletin 05-Dec-2026"
                  />
                </label>
              </div>
              {translated > 0 && (
                <p style={{ margin: 0, fontSize: 12, color: "#b5d8c8" }}>
                  Translated posting: <strong>Dr {repCur} {fmtMoney(translated, precision)}</strong>{" "}
                  / <strong>Cr {repCur} {fmtMoney(translated, precision)}</strong> (original {txCur}{" "}
                  {fmtMoney(target.amount, precision)} retained for audit trail)
                </p>
              )}
            </div>
          )}

        </div>

        <div className="modal-footer-sticky">
          {error && (
            <p className="management-feedback is-error" role="alert">
              {error}
            </p>
          )}
          <div className="modal-footer-row">
            <button type="button" className="exec-button ghost" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="exec-button primary"
              disabled={busy || activeReviewed.length < 2}
            >
              {busy ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Preparing…
                </>
              ) : (
                <>
                  <Save size={14} /> Create Linked Draft Journal
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
