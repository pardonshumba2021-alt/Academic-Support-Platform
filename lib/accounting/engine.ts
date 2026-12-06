export type AccountClass = "asset" | "liability" | "equity" | "revenue" | "expense";

export type AccountRow = {
  id: string;
  account_code: string;
  account_name: string;
  classification: AccountClass | string;
  intended_use?: string | null;
  is_active: boolean;
  is_reviewed: boolean;
  review_note?: string | null;
};

export type JournalRow = {
  id: string;
  journal_no: string;
  entry_date: string;
  narration: string;
  currency: string;
  reporting_currency?: string | null;
  exchange_rate?: number | string | null;
  fx_rate_quote?: "tx_per_reporting" | "reporting_per_tx" | string | null;
  fx_rate_source?: string | null;
  fx_rate_date?: string | null;
  fx_rate_reference?: string | null;
  source_entity?: string | null;
  source_record_id?: string | null;
  status: "draft" | "approved" | "posted" | "cancelled" | string;
  reversal_of?: string | null;
  prepared_by?: string | null;
  approved_by?: string | null;
  executed_by?: string | null;
  executed_at?: string | null;
  created_at?: string | null;
};

export type JournalLineRow = {
  id: string;
  journal_id: string;
  line_no: number;
  account_id: string;
  debit: number | string;
  credit: number | string;
  tx_debit?: number | string | null;
  tx_credit?: number | string | null;
  memo?: string | null;
};

export function roundHalfUp(value: number, precision = 2): number {
  if (!Number.isFinite(value)) return 0;
  const factor = Math.pow(10, precision);
  return Math.round((value + (value >= 0 ? Number.EPSILON : -Number.EPSILON)) * factor) / factor;
}

export function fmtMoney(n: number, precision = 2): string {
  const safe = Math.abs(n) < 0.000001 ? 0 : n;
  return safe.toLocaleString("en-GB", {
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  });
}

export function translateAmount(
  amount: number,
  txCurrency: string,
  reportingCurrency: string,
  rate: number,
  quote: string = "tx_per_reporting",
  precision = 2,
): number {
  if (!Number.isFinite(amount) || amount === 0) return 0;
  if (txCurrency.toUpperCase() === reportingCurrency.toUpperCase()) {
    return roundHalfUp(amount, precision);
  }
  if (!Number.isFinite(rate) || rate <= 0) return 0;
  const raw = quote === "reporting_per_tx" ? amount * rate : amount / rate;
  return roundHalfUp(raw, precision);
}

export function formatFxBadge(j: JournalRow, defaultReporting = "USD"): string | null {
  const cur = String(j.currency || defaultReporting).toUpperCase();
  const rep = String(j.reporting_currency || defaultReporting).toUpperCase();
  if (cur === rep) return null;
  const r = Number(j.exchange_rate || 1);
  if (!Number.isFinite(r) || r <= 0) return `${cur} → ${rep}`;
  if (j.fx_rate_quote === "reporting_per_tx") {
    return `1 ${cur} = ${r} ${rep}`;
  }
  return `1 ${rep} = ${r} ${cur}`;
}

/** Detect cash, bank, and mobile-money wallet accounts (IAS 7 Cash & Cash Equivalents). */
export function isCashLikeAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "asset") return false;
  const n = a.account_name.toLowerCase();
  return (
    n.includes("cash") ||
    n.includes("bank") ||
    n.includes("posb") ||
    n.includes("ecocash") ||
    n.includes("innbucks") ||
    n.includes("onemoney") ||
    n.includes("one money") ||
    n.includes("wallet") ||
    n.includes("petty")
  );
}

/** Detect contra accounts for clean IFRS presentation. */
export function isContraAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  const n = a.account_name.toLowerCase();
  if (a.classification === "asset") {
    return (
      n.includes("accumulated depreciation") ||
      n.includes("provision for doubtful") ||
      n.includes("allowance for doubtful") ||
      n.includes("impairment")
    );
  }
  if (a.classification === "equity") {
    return n.includes("drawing");
  }
  if (a.classification === "revenue") {
    return n.includes("discount") || n.includes("waiver") || n.includes("return");
  }
  return false;
}

/** Detect non-current / fixed asset accounts. */
export function isNonCurrentAsset(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "asset") return false;
  const n = a.account_name.toLowerCase();
  return (
    n.includes("equipment") ||
    n.includes("furniture") ||
    n.includes("computer") ||
    n.includes("vehicle") ||
    n.includes("property") ||
    n.includes("building") ||
    n.includes("accumulated depreciation") ||
    n.includes("intangible")
  );
}

export function isReceivableAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "asset") return false;
  const n = a.account_name.toLowerCase();
  return n.includes("receivable") || n.includes("debtor") || n.includes("doubtful");
}

export function isCustomerAdvanceAccount(
  a: Pick<AccountRow, "classification" | "account_name">,
): boolean {
  if (a.classification !== "liability") return false;
  const n = a.account_name.toLowerCase();
  return n.includes("advance") || n.includes("unearned") || n.includes("deferred revenue") || n.includes("deposit");
}

export type TrialBalanceRow = {
  id: string;
  code: string;
  name: string;
  classification: AccountClass;
  isContra: boolean;
  isCash: boolean;
  isNonCurrent: boolean;
  debit: number;
  credit: number;
  /** Signed balance in natural display direction (Asset/Expense: Dr-Cr; Liab/Equity/Rev: Cr-Dr). */
  normalBalance: number;
  /** Raw Dr - Cr. */
  rawNet: number;
  netDebit: number;
  netCredit: number;
};

export type LedgerEntryRow = {
  journalId: string;
  journalNo: string;
  entryDate: string;
  narration: string;
  memo: string;
  currency: string;
  fxLabel: string | null;
  fxSource: string | null;
  sourceEntity: string | null;
  debit: number;
  credit: number;
  txDebit: number;
  txCredit: number;
  runningBalance: number;
};

export type CashFlowItem = {
  journalNo: string;
  entryDate: string;
  description: string;
  cashAccount: string;
  counterparty: string;
  amount: number; // positive = inflow, negative = outflow (in reporting currency)
  category: "operating" | "investing" | "financing";
  fxLabel: string | null;
};

export type ConceptCheck = {
  name: string;
  standard: string;
  status: "verified" | "attention";
  detail: string;
};

export type SubledgerTieOut = {
  entity: "invoice" | "receipt" | "expense";
  label: string;
  totalCount: number;
  eligibleCount: number;
  linkedPostedCount: number;
  linkedPendingCount: number;
  unpostedEligibleCount: number;
};

export function computeAccountingBooks(input: {
  config?: Record<string, any> | null;
  accounts: AccountRow[];
  journals: JournalRow[];
  lines: JournalLineRow[];
  review?: Record<string, any> | null;
  periods?: { period_start: string; is_closed: boolean }[];
  invoices?: Record<string, any>[];
  receipts?: Record<string, any>[];
  expenses?: Record<string, any>[];
  fromDate?: string;
  toDate?: string;
  ownerView?: boolean;
}) {
  const cfg = input.config || {};
  const reportingCurrency = String(cfg.reporting_currency || "USD").toUpperCase();
  const precision = Number.isInteger(Number(cfg.currency_precision))
    ? Number(cfg.currency_precision)
    : 2;
  const from = (input.fromDate || "").slice(0, 10);
  const to = (input.toDate || "").slice(0, 10);

  const accountMap = new Map<string, AccountRow>(input.accounts.map((a) => [a.id, a]));
  const sortedAccounts = [...input.accounts].sort((a, b) =>
    a.account_code.localeCompare(b.account_code, undefined, { numeric: true }),
  );

  // Strictly POSTED journals only (accrual / immutability rule — drafts never enter financial statements)
  const allPostedJournals = input.journals
    .filter((j) => j.status === "posted")
    .sort((a, b) =>
      a.entry_date !== b.entry_date
        ? a.entry_date.localeCompare(b.entry_date)
        : a.journal_no.localeCompare(b.journal_no),
    );

  // Balance Sheet & cumulative Trial Balance use all posted journals up to `toDate` (point-in-time)
  const postedUpToDate = to
    ? allPostedJournals.filter((j) => String(j.entry_date).slice(0, 10) <= to)
    : allPostedJournals;

  // Income Statement & Cash Flow use posted journals inside [fromDate, toDate]
  const postedInPeriod = allPostedJournals.filter((j) => {
    const d = String(j.entry_date).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  // Opening balances prior to `fromDate` (for Cash Flow opening cash & ledger opening)
  const postedBeforeFrom = from
    ? allPostedJournals.filter((j) => String(j.entry_date).slice(0, 10) < from)
    : [];

  const upToIds = new Set(postedUpToDate.map((j) => j.id));
  const periodIds = new Set(postedInPeriod.map((j) => j.id));
  const beforeIds = new Set(postedBeforeFrom.map((j) => j.id));
  const journalMap = new Map(input.journals.map((j) => [j.id, j]));

  function buildTrialBalance(idSet: Set<string>, includeZero = false): TrialBalanceRow[] {
    const agg = new Map<string, { dr: number; cr: number }>();
    for (const l of input.lines) {
      if (!idSet.has(l.journal_id)) continue;
      const cur = agg.get(l.account_id) || { dr: 0, cr: 0 };
      cur.dr = roundHalfUp(cur.dr + Number(l.debit || 0), precision);
      cur.cr = roundHalfUp(cur.cr + Number(l.credit || 0), precision);
      agg.set(l.account_id, cur);
    }
    const out: TrialBalanceRow[] = [];
    for (const a of sortedAccounts) {
      const pair = agg.get(a.id);
      if (!pair && !includeZero) continue;
      const dr = pair?.dr || 0;
      const cr = pair?.cr || 0;
      const rawNet = roundHalfUp(dr - cr, precision);
      const cls = a.classification as AccountClass;
      const isDebitNormal = cls === "asset" || cls === "expense";
      const normalBalance = isDebitNormal ? rawNet : roundHalfUp(cr - dr, precision);
      out.push({
        id: a.id,
        code: a.account_code,
        name: a.account_name,
        classification: cls,
        isContra: isContraAccount(a),
        isCash: isCashLikeAccount(a),
        isNonCurrent: isNonCurrentAsset(a),
        debit: dr,
        credit: cr,
        normalBalance,
        rawNet,
        netDebit: rawNet > 0 ? rawNet : 0,
        netCredit: rawNet < 0 ? Math.abs(rawNet) : 0,
      });
    }
    return out;
  }

  // Cumulative Trial Balance (as of `toDate`) -> proves A = L + E + Cumulative Net Profit
  const trialBalance = buildTrialBalance(upToIds, false);
  const tbTotalDebit = roundHalfUp(
    trialBalance.reduce((s, r) => s + r.debit, 0),
    precision,
  );
  const tbTotalCredit = roundHalfUp(
    trialBalance.reduce((s, r) => s + r.credit, 0),
    precision,
  );
  const tbNetDebit = roundHalfUp(
    trialBalance.reduce((s, r) => s + r.netDebit, 0),
    precision,
  );
  const tbNetCredit = roundHalfUp(
    trialBalance.reduce((s, r) => s + r.netCredit, 0),
    precision,
  );
  const tbVariance = roundHalfUp(tbTotalDebit - tbTotalCredit, precision);
  const tbBalanced = Math.abs(tbVariance) < 0.005;

  // Period Income Statement (Revenue & Expenses inside [fromDate, toDate])
  const periodTb = buildTrialBalance(periodIds, false);
  const revenueRows = periodTb.filter((r) => r.classification === "revenue");
  const expenseRows = periodTb.filter((r) => r.classification === "expense");
  const totalRevenue = roundHalfUp(
    revenueRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalExpenses = roundHalfUp(
    expenseRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const netProfitPeriod = roundHalfUp(totalRevenue - totalExpenses, precision);

  // Prior-period unclosed earnings (before `fromDate`) so Balance Sheet ALWAYS ties even when filtered!
  const priorTb = buildTrialBalance(beforeIds, false);
  const priorRevenue = priorTb
    .filter((r) => r.classification === "revenue")
    .reduce((s, r) => s + r.normalBalance, 0);
  const priorExpenses = priorTb
    .filter((r) => r.classification === "expense")
    .reduce((s, r) => s + r.normalBalance, 0);
  const priorUnclosedEarnings = roundHalfUp(priorRevenue - priorExpenses, precision);

  // Cumulative Net Profit (up to `toDate`) = priorUnclosedEarnings + netProfitPeriod
  const cumulativeNetProfit = roundHalfUp(priorUnclosedEarnings + netProfitPeriod, precision);

  // Balance Sheet (as of `toDate`)
  const assetRows = trialBalance.filter((r) => r.classification === "asset");
  const currentAssetRows = assetRows.filter((r) => !r.isNonCurrent);
  const nonCurrentAssetRows = assetRows.filter((r) => r.isNonCurrent);
  const liabilityRows = trialBalance.filter((r) => r.classification === "liability");
  const equityRows = trialBalance.filter((r) => r.classification === "equity");

  const totalCurrentAssets = roundHalfUp(
    currentAssetRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalNonCurrentAssets = roundHalfUp(
    nonCurrentAssetRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalAssets = roundHalfUp(totalCurrentAssets + totalNonCurrentAssets, precision);
  const totalLiabilities = roundHalfUp(
    liabilityRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalEquityAccounts = roundHalfUp(
    equityRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalEquityWithEarnings = roundHalfUp(
    totalEquityAccounts + cumulativeNetProfit,
    precision,
  );
  const totalLiabilitiesAndEquity = roundHalfUp(
    totalLiabilities + totalEquityWithEarnings,
    precision,
  );
  const equationVariance = roundHalfUp(totalAssets - totalLiabilitiesAndEquity, precision);
  const equationBalanced = Math.abs(equationVariance) < 0.005;

  // Key dashboard balances (point-in-time as of `toDate`)
  const totalCashBalance = roundHalfUp(
    assetRows.filter((r) => r.isCash).reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalReceivables = roundHalfUp(
    assetRows
      .filter((r) => isReceivableAccount({ classification: r.classification, account_name: r.name }))
      .reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalCustomerAdvances = roundHalfUp(
    liabilityRows
      .filter((r) =>
        isCustomerAdvanceAccount({ classification: r.classification, account_name: r.name }),
      )
      .reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );

  // Per-account General Ledger running balances (as of `toDate`)
  const ledgerByAccount = new Map<string, LedgerEntryRow[]>();
  const linesByJournal = new Map<string, JournalLineRow[]>();
  for (const l of input.lines) {
    const arr = linesByJournal.get(l.journal_id) || [];
    arr.push(l);
    linesByJournal.set(l.journal_id, arr);
  }
  const runningMap = new Map<string, number>();
  for (const j of postedUpToDate) {
    const jLines = [...(linesByJournal.get(j.id) || [])].sort((a, b) => a.line_no - b.line_no);
    for (const l of jLines) {
      const acct = accountMap.get(l.account_id);
      if (!acct) continue;
      const dr = roundHalfUp(Number(l.debit || 0), precision);
      const cr = roundHalfUp(Number(l.credit || 0), precision);
      const txDr = Number(l.tx_debit ?? l.debit ?? 0);
      const txCr = Number(l.tx_credit ?? l.credit ?? 0);
      const isDebitNormal = acct.classification === "asset" || acct.classification === "expense";
      const delta = isDebitNormal ? dr - cr : cr - dr;
      const nextBal = roundHalfUp((runningMap.get(acct.id) || 0) + delta, precision);
      runningMap.set(acct.id, nextBal);
      const list = ledgerByAccount.get(acct.id) || [];
      list.push({
        journalId: j.id,
        journalNo: j.journal_no,
        entryDate: j.entry_date,
        narration: j.narration,
        memo: l.memo || "",
        currency: String(j.currency || reportingCurrency).toUpperCase(),
        fxLabel: formatFxBadge(j, reportingCurrency),
        fxSource: j.fx_rate_source || null,
        sourceEntity: j.source_entity || null,
        debit: dr,
        credit: cr,
        txDebit: txDr,
        txCredit: txCr,
        runningBalance: nextBal,
      });
      ledgerByAccount.set(acct.id, list);
    }
  }

  // IAS 7 Statement of Cash Flows (Direct method derived strictly from posted cash/bank/wallet lines)
  const openingCash = roundHalfUp(
    priorTb.filter((r) => r.isCash).reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const cashFlowItems: CashFlowItem[] = [];
  for (const j of postedInPeriod) {
    const jLines = linesByJournal.get(j.id) || [];
    const cashLines = jLines.filter((l) => {
      const a = accountMap.get(l.account_id);
      return a ? isCashLikeAccount(a) : false;
    });
    if (!cashLines.length) continue;

    const nonCashLines = jLines.filter((l) => {
      const a = accountMap.get(l.account_id);
      return a ? !isCashLikeAccount(a) : false;
    });
    // Pure internal bank/wallet transfer (e.g. EcoCash -> POSB): net effect on total cash is 0!
    if (!nonCashLines.length) continue;

    const netCashChange = roundHalfUp(
      cashLines.reduce((s, l) => s + Number(l.debit || 0) - Number(l.credit || 0), 0),
      precision,
    );
    if (Math.abs(netCashChange) < 0.0001) continue;

    // Classify by dominant non-cash counterparty class (Investing / Financing / Operating)
    let category: "operating" | "investing" | "financing" = "operating";
    const dominant = [...nonCashLines].sort(
      (a, b) =>
        Math.max(Number(b.debit || 0), Number(b.credit || 0)) -
        Math.max(Number(a.debit || 0), Number(a.credit || 0)),
    )[0];
    const domAcct = dominant ? accountMap.get(dominant.account_id) : undefined;
    if (domAcct) {
      const dn = domAcct.account_name.toLowerCase();
      if (isNonCurrentAsset(domAcct)) {
        category = "investing";
      } else if (
        domAcct.classification === "equity" ||
        (domAcct.classification === "liability" && dn.includes("loan"))
      ) {
        category = "financing";
      }
    }

    const cashLabel = cashLines
      .map((l) => accountMap.get(l.account_id)?.account_name || "Cash")
      .join(", ");
    const cpLabel = nonCashLines
      .map((l) => {
        const a = accountMap.get(l.account_id);
        return a ? `${a.account_code} ${a.account_name}` : "Other";
      })
      .slice(0, 2)
      .join(", ");

    cashFlowItems.push({
      journalNo: j.journal_no,
      entryDate: j.entry_date,
      description: j.narration,
      cashAccount: cashLabel,
      counterparty: cpLabel,
      amount: netCashChange,
      category,
      fxLabel: formatFxBadge(j, reportingCurrency),
    });
  }

  const operatingCash = roundHalfUp(
    cashFlowItems.filter((x) => x.category === "operating").reduce((s, x) => s + x.amount, 0),
    precision,
  );
  const investingCash = roundHalfUp(
    cashFlowItems.filter((x) => x.category === "investing").reduce((s, x) => s + x.amount, 0),
    precision,
  );
  const financingCash = roundHalfUp(
    cashFlowItems.filter((x) => x.category === "financing").reduce((s, x) => s + x.amount, 0),
    precision,
  );
  const netCashChangePeriod = roundHalfUp(operatingCash + investingCash + financingCash, precision);
  const closingCashComputed = roundHalfUp(openingCash + netCashChangePeriod, precision);
  const cashFlowVariance = roundHalfUp(closingCashComputed - totalCashBalance, precision);
  const cashFlowBalanced = Math.abs(cashFlowVariance) < 0.005;

  // Class coverage
  const activeReviewed = input.accounts.filter((a) => a.is_active && a.is_reviewed);
  const classCounts: Record<AccountClass, { total: number; activeReviewed: number }> = {
    asset: { total: 0, activeReviewed: 0 },
    liability: { total: 0, activeReviewed: 0 },
    equity: { total: 0, activeReviewed: 0 },
    revenue: { total: 0, activeReviewed: 0 },
    expense: { total: 0, activeReviewed: 0 },
  };
  for (const a of input.accounts) {
    const cls = a.classification as AccountClass;
    if (classCounts[cls]) {
      classCounts[cls].total++;
      if (a.is_active && a.is_reviewed) classCounts[cls].activeReviewed++;
    }
  }
  const missingClasses = (Object.keys(classCounts) as AccountClass[]).filter(
    (c) => classCounts[c].activeReviewed === 0,
  );

  // Sub-ledger <-> General Ledger tie-out
  function tieOut(
    entity: "invoice" | "receipt" | "expense",
    label: string,
    rows: Record<string, any>[] | undefined,
    eligibleStatuses: string[],
  ): SubledgerTieOut {
    const list = rows || [];
    const eligible = list.filter((r) => eligibleStatuses.includes(String(r.status || "")));
    let linkedPosted = 0;
    let linkedPending = 0;
    let unposted = 0;
    for (const r of eligible) {
      const j = r.journal_id ? journalMap.get(r.journal_id) : undefined;
      if (j && j.status === "posted") linkedPosted++;
      else if (j && (j.status === "draft" || j.status === "approved")) linkedPending++;
      else unposted++;
    }
    return {
      entity,
      label,
      totalCount: list.length,
      eligibleCount: eligible.length,
      linkedPostedCount: linkedPosted,
      linkedPendingCount: linkedPending,
      unpostedEligibleCount: unposted,
    };
  }

  const subledgerTieOuts: SubledgerTieOut[] = [
    tieOut("invoice", "Invoices (sent / paid / overdue)", input.invoices, ["sent", "paid", "overdue"]),
    tieOut("receipt", "Receipts (verified)", input.receipts, ["verified"]),
    tieOut("expense", "Expenses (approved / paid)", input.expenses, ["approved", "paid"]),
  ];
  const totalUnpostedSubledger = subledgerTieOuts.reduce((s, t) => s + t.unpostedEligibleCount, 0);

  // Fundamental Accounting Concepts Live Compliance Monitor
  const hasAllFiveClasses = missingClasses.length === 0;
  const hasCustomerAdv = activeReviewed.some(isCustomerAdvanceAccount);
  const hasRoundingAcct = activeReviewed.some((a) =>
    a.account_name.toLowerCase().includes("rounding"),
  );
  const fxPolicyOk =
    String(cfg.fx_rate_source || "").trim().length >= 5 &&
    String(cfg.fx_date_policy || "").trim().length >= 5 &&
    String(cfg.exchange_difference_treatment || "").trim().length >= 10;
  const taxOk =
    cfg.tax_status &&
    cfg.tax_status !== "unresolved" &&
    String(cfg.tax_jurisdiction || "").trim().length >= 2 &&
    String(cfg.tax_treatment || "").trim().length >= 10;
  const reviewOk = !input.ownerView
    ? true
    : (
        [
          "reviewer_name",
          "qualification",
          "relationship_to_partnership",
          "scope_reviewed",
          "reviewed_on",
          "conclusions",
          "supporting_document_reference",
        ] as const
      ).every((k) => Boolean(String(input.review?.[k] || "").trim()));

  const fxJournalsCount = postedUpToDate.filter(
    (j) => String(j.currency || reportingCurrency).toUpperCase() !== reportingCurrency,
  ).length;
  const fxJournalsDocumented = postedUpToDate
    .filter((j) => String(j.currency || reportingCurrency).toUpperCase() !== reportingCurrency)
    .every((j) => Number(j.exchange_rate || 0) > 0 && Boolean(j.fx_rate_source) && Boolean(j.fx_rate_date));

  const concepts: ConceptCheck[] = [
    {
      name: "Dual Aspect (Double-Entry)",
      standard: "Core Principle",
      status: tbBalanced ? "verified" : "attention",
      detail: tbBalanced
        ? `Total Posted Debits (${reportingCurrency} ${fmtMoney(tbTotalDebit, precision)}) = Total Credits (${reportingCurrency} ${fmtMoney(tbTotalCredit, precision)}).`
        : `Trial Balance out of balance by ${reportingCurrency} ${fmtMoney(tbVariance, precision)}.`,
    },
    {
      name: "Accounting Equation (A = L + E)",
      standard: "IFRS Framework",
      status: equationBalanced ? "verified" : "attention",
      detail: equationBalanced
        ? `Assets (${fmtMoney(totalAssets, precision)}) = Liabilities (${fmtMoney(totalLiabilities, precision)}) + Equity & Earnings (${fmtMoney(totalEquityWithEarnings, precision)}).`
        : `Balance Sheet variance of ${fmtMoney(equationVariance, precision)}.`,
    },
    {
      name: "Cash Flow ↔ Balance Sheet Tie-Out",
      standard: "IAS 7",
      status: cashFlowBalanced ? "verified" : "attention",
      detail: cashFlowBalanced
        ? `Closing Cash (${fmtMoney(closingCashComputed, precision)}) agrees exactly with Balance Sheet Cash & Bank accounts.`
        : `Cash Flow differs from Balance Sheet cash by ${fmtMoney(cashFlowVariance, precision)}.`,
    },
    {
      name: "Accrual & Matching Basis",
      standard: "IAS 1 / IFRS for SMEs §2",
      status: cfg.accounting_basis && String(cfg.basis_rationale || "").length >= 10 ? "verified" : "attention",
      detail: cfg.accounting_basis
        ? `${String(cfg.accounting_basis).toUpperCase()} basis configured. Only approved, executed (posted) journals enter statements.`
        : "Accounting basis not yet selected.",
    },
    {
      name: "Revenue Recognition & Customer Advances",
      standard: "IFRS 15 / SMEs §23",
      status:
        String(cfg.customer_deposit_policy || "").length >= 10 && hasCustomerAdv
          ? "verified"
          : "attention",
      detail: hasCustomerAdv
        ? "Customer Advances (unearned liability) policy & active liability account configured."
        : "Policy recorded, but add/activate a Customer Advances (liability) account (e.g. 2100) before taking upfront deposits.",
    },
    {
      name: "Multi-Currency FX Translation",
      standard: "IAS 21 / SMEs §30",
      status: fxPolicyOk && fxJournalsDocumented && hasRoundingAcct ? "verified" : fxPolicyOk && fxJournalsDocumented ? "verified" : "attention",
      detail: fxPolicyOk
        ? `Reporting currency ${reportingCurrency} (${(cfg.transaction_currencies || [reportingCurrency]).join(", ")}). ${fxJournalsCount} posted FX journal(s) documented.${hasRoundingAcct ? " Rounding account active." : " Tip: activate 6230 Rounding Adjustments for multi-line FX rounding."}`
        : "Complete FX source, date policy, and exchange-difference treatment.",
    },
    {
      name: "Complete 5-Class Chart of Accounts",
      standard: "Entity & Classification",
      status: hasAllFiveClasses ? "verified" : "attention",
      detail: hasAllFiveClasses
        ? `All 5 classes active & reviewed (${activeReviewed.length} total accounts).`
        : `Missing active reviewed accounts in: ${missingClasses.join(", ")}. Load starter accounts under Chart of Accounts.`,
    },
    {
      name: "Sub-Ledger ↔ General Ledger Agreement",
      standard: "Completeness & Cut-Off",
      status: totalUnpostedSubledger === 0 ? "verified" : "attention",
      detail:
        totalUnpostedSubledger === 0
          ? "All eligible invoices, verified receipts, and approved/paid expenses have linked GL journals."
          : `${totalUnpostedSubledger} eligible sub-ledger record(s) awaiting linked GL journal draft.`,
    },
    {
      name: "Segregation of Duties & Immutability",
      standard: "Internal Control / ISA 315",
      status:
        cfg.require_distinct_approver && cfg.require_distinct_executor && reviewOk
          ? "verified"
          : "attention",
      detail: `Preparer (${cfg.preparer_role || "finance"}) → Approver (${cfg.approver_role || "owner"}) → Executor (${cfg.executor_role || "owner"}). Posted journals cannot be edited or deleted — corrections use linked reversals only.`,
    },
    {
      name: "Tax Resolution & ZIMRA Compliance",
      standard: "IAS 12 / Zimbabwe VAT Act",
      status: taxOk ? "verified" : "attention",
      detail: taxOk
        ? `Tax status: ${String(cfg.tax_status).replace(/_/g, " ")} (${cfg.tax_jurisdiction}).`
        : "Document tax registration status and jurisdiction.",
    },
  ];

  const booksInAgreement = tbBalanced && equationBalanced && cashFlowBalanced;

  return {
    reportingCurrency,
    precision,
    postingEnabled: Boolean(cfg.posting_enabled),
    postedJournalsCount: postedUpToDate.length,
    postedInPeriodCount: postedInPeriod.length,
    draftJournalsCount: input.journals.filter((j) => j.status === "draft").length,
    approvedJournalsCount: input.journals.filter((j) => j.status === "approved").length,
    closedPeriodsCount: (input.periods || []).filter((p) => p.is_closed).length,
    booksInAgreement,
    trialBalance,
    tbTotalDebit,
    tbTotalCredit,
    tbNetDebit,
    tbNetCredit,
    tbVariance,
    tbBalanced,
    revenueRows,
    expenseRows,
    totalRevenue,
    totalExpenses,
    netProfitPeriod,
    priorUnclosedEarnings,
    cumulativeNetProfit,
    assetRows,
    currentAssetRows,
    nonCurrentAssetRows,
    liabilityRows,
    equityRows,
    totalCurrentAssets,
    totalNonCurrentAssets,
    totalAssets,
    totalLiabilities,
    totalEquityAccounts,
    totalEquityWithEarnings,
    totalLiabilitiesAndEquity,
    equationVariance,
    equationBalanced,
    totalCashBalance,
    totalReceivables,
    totalCustomerAdvances,
    ledgerByAccount,
    openingCash,
    cashFlowItems,
    operatingCash,
    investingCash,
    financingCash,
    netCashChangePeriod,
    closingCashComputed,
    cashFlowVariance,
    cashFlowBalanced,
    classCounts,
    missingClasses,
    activeReviewedCount: activeReviewed.length,
    subledgerTieOuts,
    totalUnpostedSubledger,
    concepts,
    allPostedJournals: postedUpToDate,
  };
}
