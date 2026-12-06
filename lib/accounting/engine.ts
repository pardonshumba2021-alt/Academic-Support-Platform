export type AccountClass = "asset" | "liability" | "equity" | "revenue" | "expense";

export type AccountSubClass =
  | "current"
  | "non_current"
  | "partner_capital"
  | "partner_current"
  | "partner_drawings"
  | "retained_earnings"
  | "other_reserve"
  | "operating_revenue"
  | "other_income"
  | "contra_revenue"
  | "direct_cost"
  | "payroll_expense"
  | "operating_expense"
  | "depreciation"
  | "finance_fx_cost";

export type AccountRow = {
  id: string;
  account_code: string;
  account_name: string;
  classification: AccountClass | string;
  sub_classification?: AccountSubClass | string | null;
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

/** Detect non-current / fixed asset accounts (IAS 1 — explicit sub_classification wins). */
export function isNonCurrentAsset(
  a: Pick<AccountRow, "classification" | "account_name"> & {
    account_code?: string;
    sub_classification?: string | null;
  },
): boolean {
  if (a.classification !== "asset") return false;
  if (a.sub_classification === "non_current") return true;
  if (a.sub_classification === "current") return false;
  if (a.account_code && /^1[5-9]/.test(a.account_code.trim())) return true;
  const n = a.account_name.toLowerCase();
  return (
    n.includes("equipment") ||
    n.includes("furniture") ||
    n.includes("computer") ||
    n.includes("vehicle") ||
    n.includes("property") ||
    n.includes("building") ||
    n.includes("accumulated depreciation") ||
    n.includes("intangible") ||
    n.includes("software") ||
    n.includes("patent") ||
    n.includes("leasehold") ||
    n.includes("non-current") ||
    n.includes("non current") ||
    n.includes("long-term") ||
    n.includes("long term")
  );
}

/** Detect non-current liabilities (IAS 1 — explicit sub_classification wins). */
export function isNonCurrentLiability(
  a: Pick<AccountRow, "classification" | "account_name"> & {
    account_code?: string;
    sub_classification?: string | null;
  },
): boolean {
  if (a.classification !== "liability") return false;
  if (a.sub_classification === "non_current") return true;
  if (a.sub_classification === "current") return false;
  if (a.account_code && /^2[4-9]/.test(a.account_code.trim())) return true;
  const n = a.account_name.toLowerCase();
  return (
    n.includes("non-current") ||
    n.includes("non current") ||
    n.includes("long-term") ||
    n.includes("long term") ||
    n.includes("partner loan") ||
    n.includes("mortgage") ||
    n.includes("lease liability") ||
    n.includes("deferred tax") ||
    n.includes("debenture") ||
    n.includes("bond")
  );
}

export type EquityBucket =
  | "partner_capital"
  | "partner_current"
  | "partner_drawings"
  | "retained_earnings"
  | "other_reserve";

export function classifyEquityBucket(
  a: Pick<AccountRow, "classification" | "account_name"> & { sub_classification?: string | null },
): EquityBucket {
  if (
    a.sub_classification === "partner_capital" ||
    a.sub_classification === "partner_current" ||
    a.sub_classification === "partner_drawings" ||
    a.sub_classification === "retained_earnings" ||
    a.sub_classification === "other_reserve"
  ) {
    return a.sub_classification;
  }
  const n = a.account_name.toLowerCase();
  if (n.includes("drawing")) return "partner_drawings";
  if (n.includes("capital")) return "partner_capital";
  if (n.includes("current account")) return "partner_current";
  if (n.includes("reserve") || n.includes("revaluation") || n.includes("translation") || n.includes("oci")) {
    return "other_reserve";
  }
  return "retained_earnings";
}

export function formatSubClassLabel(a: Pick<AccountRow, "classification" | "account_name" | "sub_classification"> & { account_code?: string }): string {
  if (a.classification === "asset") return isNonCurrentAsset(a) ? "Non-Current" : "Current";
  if (a.classification === "liability") return isNonCurrentLiability(a) ? "Non-Current" : "Current";
  if (a.classification === "equity") {
    const b = classifyEquityBucket(a);
    if (b === "partner_capital") return "Partner Capital";
    if (b === "partner_current") return "Partner Current";
    if (b === "partner_drawings") return "Drawings (Contra)";
    if (b === "other_reserve") return "Reserve / OCI";
    return "Retained Earnings";
  }
  if (a.sub_classification) {
    return String(a.sub_classification)
      .replace(/_/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return a.classification.charAt(0).toUpperCase() + a.classification.slice(1);
}

export function isReceivableAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "asset") return false;
  const n = a.account_name.toLowerCase();
  return n.includes("receivable") || n.includes("debtor") || n.includes("doubtful");
}

export function isPrepaymentAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "asset") return false;
  const n = a.account_name.toLowerCase();
  return n.includes("prepay") || n.includes("prepaid");
}

export function isCustomerAdvanceAccount(
  a: Pick<AccountRow, "classification" | "account_name">,
): boolean {
  if (a.classification !== "liability") return false;
  const n = a.account_name.toLowerCase();
  return n.includes("advance") || n.includes("unearned") || n.includes("deferred revenue") || n.includes("deposit");
}

export function isPayrollLiabilityAccount(a: Pick<AccountRow, "classification" | "account_name">): boolean {
  if (a.classification !== "liability") return false;
  const n = a.account_name.toLowerCase();
  return (
    n.includes("salar") ||
    n.includes("wage") ||
    n.includes("payroll") ||
    n.includes("paye") ||
    n.includes("aids levy") ||
    n.includes("nssa") ||
    n.includes("medical aid") ||
    n.includes("pension") ||
    n.includes("staff other")
  );
}

export type TrialBalanceRow = {
  id: string;
  code: string;
  name: string;
  classification: AccountClass;
  subClassification: string;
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

export type CashFlowCategory = "operating" | "investing" | "financing" | "fx";

export type CashFlowItem = {
  journalId: string;
  journalNo: string;
  entryDate: string;
  description: string;
  cashAccount: string;
  counterparty: string;
  amount: number; // positive = inflow, negative = outflow (in reporting currency)
  txAmount: number;
  currency: string;
  category: CashFlowCategory;
  subCategory: string;
  sourceEntity: string | null;
  fxLabel: string | null;
  fxSource: string | null;
};

export type CashFlowSummaryLine = {
  category: CashFlowCategory;
  label: string;
  inflows: number;
  outflows: number;
  net: number;
  txCount: number;
};

export type CashAccountBreakdownRow = {
  accountId: string;
  code: string;
  name: string;
  opening: number;
  externalInflows: number;
  externalOutflows: number;
  internalIn: number;
  internalOut: number;
  netChange: number;
  closing: number;
};

export type InternalCashTransferRow = {
  journalId: string;
  journalNo: string;
  entryDate: string;
  description: string;
  fromAccounts: string;
  toAccounts: string;
  amount: number;
  currency: string;
  fxLabel: string | null;
};

export type CashFlowIndirectRow = {
  section: "profit" | "non_cash" | "working_capital";
  label: string;
  amount: number;
  note?: string;
};

export type EquityRollForwardRow = {
  label: string;
  kind: "opening" | "movement" | "subtotal" | "closing";
  partnerCapital: number;
  partnerCurrent: number;
  partnerDrawings: number;
  retainedEarnings: number;
  otherReserves: number;
  total: number;
};

export type EquityAccountSummaryRow = {
  id: string;
  code: string;
  name: string;
  bucket: EquityBucket;
  isContra: boolean;
  opening: number;
  additions: number;
  reductions: number;
  netChange: number;
  closing: number;
};

export type EquityTransactionRow = {
  journalId: string;
  journalNo: string;
  entryDate: string;
  accountCode: string;
  accountName: string;
  bucket: EquityBucket;
  narration: string;
  memo: string;
  debit: number;
  credit: number;
  equityImpact: number; // credit - debit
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

  // Income Statement, Cash Flow & Equity Movements use posted journals inside [fromDate, toDate]
  const postedInPeriod = allPostedJournals.filter((j) => {
    const d = String(j.entry_date).slice(0, 10);
    if (from && d < from) return false;
    if (to && d > to) return false;
    return true;
  });

  // Opening balances prior to `fromDate`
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
      const isNC =
        cls === "asset"
          ? isNonCurrentAsset(a)
          : cls === "liability"
            ? isNonCurrentLiability(a)
            : false;
      out.push({
        id: a.id,
        code: a.account_code,
        name: a.account_name,
        classification: cls,
        subClassification: formatSubClassLabel(a),
        isContra: isContraAccount(a),
        isCash: isCashLikeAccount(a),
        isNonCurrent: isNC,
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

  // Balance Sheet (IAS 1 Current & Non-Current Assets AND Liabilities as of `toDate`)
  const assetRows = trialBalance.filter((r) => r.classification === "asset");
  const currentAssetRows = assetRows.filter((r) => !r.isNonCurrent);
  const nonCurrentAssetRows = assetRows.filter((r) => r.isNonCurrent);

  const liabilityRows = trialBalance.filter((r) => r.classification === "liability");
  const currentLiabilityRows = liabilityRows.filter((r) => !r.isNonCurrent);
  const nonCurrentLiabilityRows = liabilityRows.filter((r) => r.isNonCurrent);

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

  const totalCurrentLiabilities = roundHalfUp(
    currentLiabilityRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalNonCurrentLiabilities = roundHalfUp(
    nonCurrentLiabilityRows.reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const totalLiabilities = roundHalfUp(
    totalCurrentLiabilities + totalNonCurrentLiabilities,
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

  // Liquidity & Solvency ratios (IAS 1 / Management analysis)
  const workingCapital = roundHalfUp(totalCurrentAssets - totalCurrentLiabilities, precision);
  const currentRatio =
    totalCurrentLiabilities > 0.005
      ? roundHalfUp(totalCurrentAssets / totalCurrentLiabilities, 2)
      : null;
  const debtToEquityRatio =
    Math.abs(totalEquityWithEarnings) > 0.005
      ? roundHalfUp(totalLiabilities / totalEquityWithEarnings, 2)
      : null;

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
  const totalPayrollLiabilities = roundHalfUp(
    liabilityRows
      .filter((r) =>
        isPayrollLiabilityAccount({ classification: r.classification, account_name: r.name }),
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

  // =========================================================================
  // IAS 7 STATEMENT OF CASH FLOWS — FULL DIRECT + INDIRECT + ACCOUNT BREAKDOWN
  // =========================================================================
  const allCashAccounts = sortedAccounts.filter((a) => isCashLikeAccount(a));
  const priorBalByAcct = new Map(priorTb.map((r) => [r.id, r.normalBalance]));
  const closingBalByAcct = new Map(trialBalance.map((r) => [r.id, r.normalBalance]));
  const acctFlowTracker = new Map<
    string,
    { extIn: number; extOut: number; intIn: number; intOut: number }
  >();
  for (const ca of allCashAccounts) {
    acctFlowTracker.set(ca.id, { extIn: 0, extOut: 0, intIn: 0, intOut: 0 });
  }

  const openingCash = roundHalfUp(
    priorTb.filter((r) => r.isCash).reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const cashFlowItems: CashFlowItem[] = [];
  const internalTransfers: InternalCashTransferRow[] = [];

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

    // Pure internal bank/wallet transfer (e.g. EcoCash -> POSB): record transparently in internalTransfers!
    if (!nonCashLines.length) {
      const fromNames: string[] = [];
      const toNames: string[] = [];
      let totalIn = 0;
      for (const cl of cashLines) {
        const a = accountMap.get(cl.account_id);
        const dr = roundHalfUp(Number(cl.debit || 0), precision);
        const cr = roundHalfUp(Number(cl.credit || 0), precision);
        const tr = acctFlowTracker.get(cl.account_id);
        if (dr > 0) {
          if (a) toNames.push(`${a.account_code} ${a.account_name}`);
          totalIn = roundHalfUp(totalIn + dr, precision);
          if (tr) tr.intIn = roundHalfUp(tr.intIn + dr, precision);
        }
        if (cr > 0) {
          if (a) fromNames.push(`${a.account_code} ${a.account_name}`);
          if (tr) tr.intOut = roundHalfUp(tr.intOut + cr, precision);
        }
      }
      internalTransfers.push({
        journalId: j.id,
        journalNo: j.journal_no,
        entryDate: j.entry_date,
        description: j.narration,
        fromAccounts: fromNames.join(", ") || "—",
        toAccounts: toNames.join(", ") || "—",
        amount: totalIn,
        currency: String(j.currency || reportingCurrency).toUpperCase(),
        fxLabel: formatFxBadge(j, reportingCurrency),
      });
      continue;
    }

    // Track per-account external inflows/outflows
    for (const cl of cashLines) {
      const dr = roundHalfUp(Number(cl.debit || 0), precision);
      const cr = roundHalfUp(Number(cl.credit || 0), precision);
      const tr = acctFlowTracker.get(cl.account_id);
      if (tr) {
        if (dr > 0) tr.extIn = roundHalfUp(tr.extIn + dr, precision);
        if (cr > 0) tr.extOut = roundHalfUp(tr.extOut + cr, precision);
      }
    }

    const netCashChange = roundHalfUp(
      cashLines.reduce((s, l) => s + Number(l.debit || 0) - Number(l.credit || 0), 0),
      precision,
    );
    const netTxChange = roundHalfUp(
      cashLines.reduce(
        (s, l) => s + Number(l.tx_debit ?? l.debit ?? 0) - Number(l.tx_credit ?? l.credit ?? 0),
        0,
      ),
      precision,
    );
    if (Math.abs(netCashChange) < 0.0001) continue;

    // Classify by source_entity & dominant non-cash counterparty account
    let category: CashFlowCategory = "operating";
    let subCategory = netCashChange >= 0 ? "Other operating cash receipts" : "Other operating cash payments";

    const dominant = [...nonCashLines].sort(
      (a, b) =>
        Math.max(Number(b.debit || 0), Number(b.credit || 0)) -
        Math.max(Number(a.debit || 0), Number(a.credit || 0)),
    )[0];
    const domAcct = dominant ? accountMap.get(dominant.account_id) : undefined;
    const dn = (domAcct?.account_name || "").toLowerCase();
    const src = String(j.source_entity || "").toLowerCase();

    if (domAcct) {
      if (
        dn.includes("foreign exchange") ||
        dn.includes("fx gain") ||
        dn.includes("fx loss") ||
        dn.includes("translation reserve")
      ) {
        category = "fx";
        subCategory = netCashChange >= 0 ? "Foreign exchange gains on cash" : "Foreign exchange losses on cash";
      } else if (src === "asset_acquisition" || src === "asset_disposal" || isNonCurrentAsset(domAcct)) {
        category = "investing";
        if (netCashChange < 0) {
          subCategory =
            dn.includes("software") || dn.includes("intangible")
              ? "Purchase of software & intangible assets"
              : "Purchase of property, plant & equipment";
        } else {
          subCategory = "Proceeds from sale / disposal of non-current assets";
        }
      } else if (domAcct.classification === "equity") {
        category = "financing";
        if (dn.includes("drawing")) {
          subCategory = "Partner drawings & distributions";
        } else if (netCashChange >= 0) {
          subCategory = "Partner / owner capital contributions";
        } else {
          subCategory = "Capital withdrawals / partner distributions";
        }
      } else if (
        domAcct.classification === "liability" &&
        (isNonCurrentLiability(domAcct) || dn.includes("loan") || dn.includes("borrowing") || dn.includes("lease"))
      ) {
        category = "financing";
        subCategory =
          netCashChange >= 0
            ? "Proceeds from borrowings / partner loans"
            : "Repayment of borrowings, loans & leases";
      } else {
        category = "operating";
        if (src === "payroll_payment" || src === "payroll" || isPayrollLiabilityAccount(domAcct) || domAcct.sub_classification === "payroll_expense") {
          subCategory =
            dn.includes("paye") || dn.includes("aids") || dn.includes("nssa") || dn.includes("statutory")
              ? "Cash paid for statutory taxes (PAYE, AIDS Levy, NSSA)"
              : "Cash paid to and on behalf of employees (Payroll)";
        } else if (isCustomerAdvanceAccount(domAcct)) {
          subCategory =
            netCashChange >= 0
              ? "Customer deposits & advances received"
              : "Customer advance refunds paid";
        } else if (domAcct.classification === "revenue" || isReceivableAccount(domAcct) || src === "receipt") {
          subCategory =
            netCashChange >= 0
              ? "Cash receipts from students & customers"
              : "Student fee refunds & reversals";
        } else if (dn.includes("bank charge") || dn.includes("mobile money fee") || dn.includes("imtt") || dn.includes("interest")) {
          subCategory = "Bank charges, mobile money fees & IMTT paid";
        } else if (dn.includes("tax") || dn.includes("vat") || dn.includes("zimra")) {
          subCategory = "Tax & statutory remittances paid";
        } else if (dn.includes("tutor") || dn.includes("reviewer")) {
          subCategory = "Cash paid to external tutors & reviewers";
        } else if (domAcct.classification === "liability" && (dn.includes("payable") || dn.includes("accrued"))) {
          subCategory = "Cash paid to trade suppliers & payables";
        } else if (netCashChange < 0) {
          subCategory = "Cash paid for operating & admin expenses";
        }
      }
    }

    const cashLabel = cashLines
      .map((l) => {
        const a = accountMap.get(l.account_id);
        return a ? `${a.account_code} ${a.account_name}` : "Cash";
      })
      .join(", ");
    const cpLabel = nonCashLines
      .map((l) => {
        const a = accountMap.get(l.account_id);
        return a ? `${a.account_code} ${a.account_name}` : "Other";
      })
      .slice(0, 3)
      .join(", ");

    cashFlowItems.push({
      journalId: j.id,
      journalNo: j.journal_no,
      entryDate: j.entry_date,
      description: j.narration,
      cashAccount: cashLabel,
      counterparty: cpLabel,
      amount: netCashChange,
      txAmount: netTxChange,
      currency: String(j.currency || reportingCurrency).toUpperCase(),
      category,
      subCategory,
      sourceEntity: j.source_entity || null,
      fxLabel: formatFxBadge(j, reportingCurrency),
      fxSource: j.fx_rate_source || null,
    });
  }

  // Group direct method summary lines cleanly
  const summaryMap = new Map<string, CashFlowSummaryLine>();
  for (const item of cashFlowItems) {
    const key = `${item.category}::${item.subCategory}`;
    const existing = summaryMap.get(key) || {
      category: item.category,
      label: item.subCategory,
      inflows: 0,
      outflows: 0,
      net: 0,
      txCount: 0,
    };
    if (item.amount >= 0) existing.inflows = roundHalfUp(existing.inflows + item.amount, precision);
    else existing.outflows = roundHalfUp(existing.outflows + Math.abs(item.amount), precision);
    existing.net = roundHalfUp(existing.net + item.amount, precision);
    existing.txCount += 1;
    summaryMap.set(key, existing);
  }
  const catOrder: Record<CashFlowCategory, number> = { operating: 1, investing: 2, financing: 3, fx: 4 };
  const cashFlowDirectLines = [...summaryMap.values()].sort((a, b) =>
    catOrder[a.category] !== catOrder[b.category]
      ? catOrder[a.category] - catOrder[b.category]
      : b.net - a.net,
  );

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
  const fxEffectOnCash = roundHalfUp(
    cashFlowItems.filter((x) => x.category === "fx").reduce((s, x) => s + x.amount, 0),
    precision,
  );
  const totalCashInflows = roundHalfUp(
    cashFlowItems.filter((x) => x.amount > 0).reduce((s, x) => s + x.amount, 0),
    precision,
  );
  const totalCashOutflows = roundHalfUp(
    cashFlowItems.filter((x) => x.amount < 0).reduce((s, x) => s + Math.abs(x.amount), 0),
    precision,
  );
  const netCashChangePeriod = roundHalfUp(
    operatingCash + investingCash + financingCash + fxEffectOnCash,
    precision,
  );
  const closingCashComputed = roundHalfUp(openingCash + netCashChangePeriod, precision);
  const cashFlowVariance = roundHalfUp(closingCashComputed - totalCashBalance, precision);
  const cashFlowBalanced = Math.abs(cashFlowVariance) < 0.005;

  // Per-account Cash & Cash Equivalents breakdown (EVERY wallet/bank shown!)
  const cashAccountBreakdown: CashAccountBreakdownRow[] = allCashAccounts.map((ca) => {
    const opening = roundHalfUp(priorBalByAcct.get(ca.id) || 0, precision);
    const closing = roundHalfUp(closingBalByAcct.get(ca.id) || 0, precision);
    const tr = acctFlowTracker.get(ca.id) || { extIn: 0, extOut: 0, intIn: 0, intOut: 0 };
    return {
      accountId: ca.id,
      code: ca.account_code,
      name: ca.account_name,
      opening,
      externalInflows: tr.extIn,
      externalOutflows: tr.extOut,
      internalIn: tr.intIn,
      internalOut: tr.intOut,
      netChange: roundHalfUp(closing - opening, precision),
      closing,
    };
  });

  // Indirect Method Operating Cash Flow Reconciliation (IAS 7.18(b))
  const deprExpensePeriod = roundHalfUp(
    expenseRows
      .filter((r) => r.name.toLowerCase().includes("depreciation"))
      .reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const unrealisedFxPeriod = roundHalfUp(
    expenseRows
      .filter((r) => r.name.toLowerCase().includes("unrealised"))
      .reduce((s, r) => s + r.normalBalance, 0) -
      revenueRows
        .filter((r) => r.name.toLowerCase().includes("unrealised"))
        .reduce((s, r) => s + r.normalBalance, 0),
    precision,
  );
  const deltaAsset = (pred: (a: AccountRow) => boolean) => {
    let diff = 0;
    for (const a of sortedAccounts) {
      if (a.classification !== "asset" || !pred(a)) continue;
      diff += (closingBalByAcct.get(a.id) || 0) - (priorBalByAcct.get(a.id) || 0);
    }
    return roundHalfUp(-diff, precision); // increase in asset = cash outflow
  };
  const deltaLiability = (pred: (a: AccountRow) => boolean) => {
    let diff = 0;
    for (const a of sortedAccounts) {
      if (a.classification !== "liability" || !pred(a)) continue;
      diff += (closingBalByAcct.get(a.id) || 0) - (priorBalByAcct.get(a.id) || 0);
    }
    return roundHalfUp(diff, precision); // increase in liability = cash inflow
  };

  const wcReceivables = deltaAsset((a) => !isNonCurrentAsset(a) && !isCashLikeAccount(a) && isReceivableAccount(a));
  const wcPrepayments = deltaAsset((a) => !isNonCurrentAsset(a) && !isCashLikeAccount(a) && isPrepaymentAccount(a));
  const wcOtherCurrAssets = deltaAsset(
    (a) => !isNonCurrentAsset(a) && !isCashLikeAccount(a) && !isReceivableAccount(a) && !isPrepaymentAccount(a),
  );
  const wcAdvances = deltaLiability((a) => !isNonCurrentLiability(a) && isCustomerAdvanceAccount(a));
  const wcPayrollLiab = deltaLiability((a) => !isNonCurrentLiability(a) && isPayrollLiabilityAccount(a));
  const wcOtherCurrLiab = deltaLiability(
    (a) =>
      !isNonCurrentLiability(a) &&
      !isCustomerAdvanceAccount(a) &&
      !isPayrollLiabilityAccount(a) &&
      !a.account_name.toLowerCase().includes("loan") &&
      !a.account_name.toLowerCase().includes("borrowing"),
  );

  const cashFlowIndirectRows: CashFlowIndirectRow[] = [
    { section: "profit", label: "Net profit / (loss) for the period", amount: netProfitPeriod },
    { section: "non_cash", label: "Add back: Depreciation & amortisation (non-cash)", amount: deprExpensePeriod },
    { section: "non_cash", label: "Unrealised foreign exchange adjustments", amount: unrealisedFxPeriod },
    { section: "working_capital", label: "(Increase) / decrease in receivables (net of provision)", amount: wcReceivables },
    { section: "working_capital", label: "(Increase) / decrease in prepayments", amount: wcPrepayments },
    ...(Math.abs(wcOtherCurrAssets) >= 0.005
      ? [{ section: "working_capital" as const, label: "(Increase) / decrease in other current assets", amount: wcOtherCurrAssets }]
      : []),
    { section: "working_capital", label: "Increase / (decrease) in customer advances (unearned revenue)", amount: wcAdvances },
    { section: "working_capital", label: "Increase / (decrease) in payroll & statutory payables", amount: wcPayrollLiab },
    { section: "working_capital", label: "Increase / (decrease) in trade payables & accrued expenses", amount: wcOtherCurrLiab },
  ];
  const indirectOperatingCash = roundHalfUp(
    cashFlowIndirectRows.reduce((s, r) => s + r.amount, 0),
    precision,
  );
  const indirectVsDirectVariance = roundHalfUp(indirectOperatingCash - operatingCash, precision);

  // =========================================================================
  // IAS 1 STATEMENT OF CHANGES IN EQUITY (MULTI-COLUMN ROLL-FORWARD)
  // =========================================================================
  const allEquityAccounts = sortedAccounts.filter((a) => a.classification === "equity");
  const equityTransactions: EquityTransactionRow[] = [];
  const eqOpening = {
    partner_capital: 0,
    partner_current: 0,
    partner_drawings: 0,
    retained_earnings: 0,
    other_reserve: 0,
  };
  const eqAdditions = new Map<string, number>();
  const eqReductions = new Map<string, number>();

  for (const ea of allEquityAccounts) {
    const b = classifyEquityBucket(ea);
    const open = roundHalfUp(priorBalByAcct.get(ea.id) || 0, precision);
    eqOpening[b] = roundHalfUp(eqOpening[b] + open, precision);
    eqAdditions.set(ea.id, 0);
    eqReductions.set(ea.id, 0);
  }

  const eqCapitalInjected = { val: 0 };
  const eqCapitalWithdrawn = { val: 0 };
  const eqCurrentAlloc = { val: 0 };
  const eqDrawingsPeriod = { val: 0 };
  const eqRetainedAdj = { val: 0 };
  const eqOciReserve = { val: 0 };

  for (const j of postedInPeriod) {
    const jLines = [...(linesByJournal.get(j.id) || [])].sort((a, b) => a.line_no - b.line_no);
    for (const l of jLines) {
      const a = accountMap.get(l.account_id);
      if (!a || a.classification !== "equity") continue;
      const dr = roundHalfUp(Number(l.debit || 0), precision);
      const cr = roundHalfUp(Number(l.credit || 0), precision);
      const impact = roundHalfUp(cr - dr, precision);
      const bucket = classifyEquityBucket(a);

      eqAdditions.set(a.id, roundHalfUp((eqAdditions.get(a.id) || 0) + cr, precision));
      eqReductions.set(a.id, roundHalfUp((eqReductions.get(a.id) || 0) + dr, precision));

      if (bucket === "partner_capital") {
        if (impact >= 0) eqCapitalInjected.val = roundHalfUp(eqCapitalInjected.val + impact, precision);
        else eqCapitalWithdrawn.val = roundHalfUp(eqCapitalWithdrawn.val + impact, precision);
      } else if (bucket === "partner_current") {
        eqCurrentAlloc.val = roundHalfUp(eqCurrentAlloc.val + impact, precision);
      } else if (bucket === "partner_drawings") {
        eqDrawingsPeriod.val = roundHalfUp(eqDrawingsPeriod.val + impact, precision);
      } else if (bucket === "other_reserve") {
        eqOciReserve.val = roundHalfUp(eqOciReserve.val + impact, precision);
      } else {
        eqRetainedAdj.val = roundHalfUp(eqRetainedAdj.val + impact, precision);
      }

      equityTransactions.push({
        journalId: j.id,
        journalNo: j.journal_no,
        entryDate: j.entry_date,
        accountCode: a.account_code,
        accountName: a.account_name,
        bucket,
        narration: j.narration,
        memo: l.memo || "",
        debit: dr,
        credit: cr,
        equityImpact: impact,
        fxLabel: formatFxBadge(j, reportingCurrency),
      });
    }
  }

  const makeEqRow = (
    label: string,
    kind: EquityRollForwardRow["kind"],
    cols: Partial<Record<"cap" | "cur" | "drw" | "ret" | "res", number>>,
  ): EquityRollForwardRow => {
    const partnerCapital = roundHalfUp(cols.cap || 0, precision);
    const partnerCurrent = roundHalfUp(cols.cur || 0, precision);
    const partnerDrawings = roundHalfUp(cols.drw || 0, precision);
    const retainedEarnings = roundHalfUp(cols.ret || 0, precision);
    const otherReserves = roundHalfUp(cols.res || 0, precision);
    return {
      label,
      kind,
      partnerCapital,
      partnerCurrent,
      partnerDrawings,
      retainedEarnings,
      otherReserves,
      total: roundHalfUp(
        partnerCapital + partnerCurrent + partnerDrawings + retainedEarnings + otherReserves,
        precision,
      ),
    };
  };

  const openRetainedTotal = roundHalfUp(eqOpening.retained_earnings + priorUnclosedEarnings, precision);
  const openingEquityRow = makeEqRow(
    from ? `Opening balance at ${from}` : "Opening balance at inception",
    "opening",
    {
      cap: eqOpening.partner_capital,
      cur: eqOpening.partner_current,
      drw: eqOpening.partner_drawings,
      ret: openRetainedTotal,
      res: eqOpening.other_reserve,
    },
  );
  const profitRow = makeEqRow("Profit / (loss) for the period (from Income Statement)", "movement", {
    ret: netProfitPeriod,
  });
  const ociRow = makeEqRow("Other comprehensive income / reserve movements", "movement", {
    res: eqOciReserve.val,
  });
  const totalCompIncomeRow = makeEqRow("Total comprehensive income for the period", "subtotal", {
    ret: netProfitPeriod,
    res: eqOciReserve.val,
  });
  const capContribRow = makeEqRow("Partner / owner capital contributions", "movement", {
    cap: eqCapitalInjected.val,
  });
  const capWithdrawRow = makeEqRow("Partner capital reductions / redemptions", "movement", {
    cap: eqCapitalWithdrawn.val,
  });
  const drawingsRow = makeEqRow("Partner drawings / distributions", "movement", {
    drw: eqDrawingsPeriod.val,
  });
  const allocationsRow = makeEqRow("Partner current & retained earnings transfers / allocations", "movement", {
    cur: eqCurrentAlloc.val,
    ret: eqRetainedAdj.val,
  });
  const closingEquityRow = makeEqRow(
    to ? `Closing balance as at ${to}` : "Closing balance (all posted entries)",
    "closing",
    {
      cap: eqOpening.partner_capital + eqCapitalInjected.val + eqCapitalWithdrawn.val,
      cur: eqOpening.partner_current + eqCurrentAlloc.val,
      drw: eqOpening.partner_drawings + eqDrawingsPeriod.val,
      ret: openRetainedTotal + netProfitPeriod + eqRetainedAdj.val,
      res: eqOpening.other_reserve + eqOciReserve.val,
    },
  );

  const equityRollForward: EquityRollForwardRow[] = [
    openingEquityRow,
    profitRow,
    ociRow,
    totalCompIncomeRow,
    capContribRow,
    ...(Math.abs(eqCapitalWithdrawn.val) >= 0.005 ? [capWithdrawRow] : []),
    drawingsRow,
    allocationsRow,
    closingEquityRow,
  ];

  const equityAccountRollForward: EquityAccountSummaryRow[] = allEquityAccounts.map((ea) => {
    const opening = roundHalfUp(priorBalByAcct.get(ea.id) || 0, precision);
    const additions = roundHalfUp(eqAdditions.get(ea.id) || 0, precision);
    const reductions = roundHalfUp(eqReductions.get(ea.id) || 0, precision);
    const closing = roundHalfUp(closingBalByAcct.get(ea.id) || 0, precision);
    return {
      id: ea.id,
      code: ea.account_code,
      name: ea.account_name,
      bucket: classifyEquityBucket(ea),
      isContra: isContraAccount(ea),
      opening,
      additions,
      reductions,
      netChange: roundHalfUp(closing - opening, precision),
      closing,
    };
  });

  const equityVariance = roundHalfUp(closingEquityRow.total - totalEquityWithEarnings, precision);
  const equityBalanced = Math.abs(equityVariance) < 0.005;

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
      standard: "IFRS / IAS 1",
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
      name: "Changes in Equity ↔ Balance Sheet Tie-Out",
      standard: "IAS 1.106",
      status: equityBalanced ? "verified" : "attention",
      detail: equityBalanced
        ? `Closing Equity (${fmtMoney(closingEquityRow.total, precision)}) agrees exactly with Statement of Financial Position.`
        : `Equity Statement differs from Balance Sheet equity by ${fmtMoney(equityVariance, precision)}.`,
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
      status: fxPolicyOk && fxJournalsDocumented ? "verified" : "attention",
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

  const booksInAgreement = tbBalanced && equationBalanced && cashFlowBalanced && equityBalanced;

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
    currentLiabilityRows,
    nonCurrentLiabilityRows,
    equityRows,
    totalCurrentAssets,
    totalNonCurrentAssets,
    totalAssets,
    totalCurrentLiabilities,
    totalNonCurrentLiabilities,
    totalLiabilities,
    totalEquityAccounts,
    totalEquityWithEarnings,
    totalLiabilitiesAndEquity,
    equationVariance,
    equationBalanced,
    workingCapital,
    currentRatio,
    debtToEquityRatio,
    totalCashBalance,
    totalReceivables,
    totalCustomerAdvances,
    totalPayrollLiabilities,
    ledgerByAccount,
    openingCash,
    cashFlowItems,
    cashFlowDirectLines,
    cashAccountBreakdown,
    internalTransfers,
    cashFlowIndirectRows,
    indirectOperatingCash,
    indirectVsDirectVariance,
    operatingCash,
    investingCash,
    financingCash,
    fxEffectOnCash,
    totalCashInflows,
    totalCashOutflows,
    netCashChangePeriod,
    closingCashComputed,
    cashFlowVariance,
    cashFlowBalanced,
    equityRollForward,
    equityAccountRollForward,
    equityTransactions,
    openingEquityTotal: openingEquityRow.total,
    closingEquityTotal: closingEquityRow.total,
    equityVariance,
    equityBalanced,
    classCounts,
    missingClasses,
    activeReviewedCount: activeReviewed.length,
    subledgerTieOuts,
    totalUnpostedSubledger,
    concepts,
    allPostedJournals: postedUpToDate,
  };
}
