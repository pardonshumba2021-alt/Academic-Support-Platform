import { roundHalfUp, type TrialBalanceRow } from "./engine";

type ProfitRows = { revenueRows: TrialBalanceRow[]; expenseRows: TrialBalanceRow[]; precision: number };

export function summarizeProfitLoss({ revenueRows, expenseRows, precision }: ProfitRows) {
  const sum = (rows: TrialBalanceRow[]) => roundHalfUp(rows.reduce((total, row) => total + row.normalBalance, 0), precision);
  const net = (value: number) => roundHalfUp(value, precision);
  const otherIncome = revenueRows.filter((row) => row.subClassification === "Other Income");
  const sales = revenueRows.filter((row) => row.subClassification !== "Other Income");
  const tax = expenseRows.filter((row) => /^(?:(?:current|deferred|corporate) )?income tax(?:\s+expense)?$/i.test(row.name.trim()));
  const direct = expenseRows.filter((row) => row.subClassification === "Direct Cost" && !tax.includes(row));
  const finance = expenseRows.filter((row) => /\b(interest expense|interest on|borrowing costs?|finance costs?|loan interest)\b/i.test(row.name) && !tax.includes(row) && !direct.includes(row));
  const bankFx = expenseRows.filter((row) => row.subClassification === "Finance Fx Cost" && !finance.includes(row) && !tax.includes(row));
  const operating = expenseRows.filter((row) => !direct.includes(row) && !finance.includes(row) && !bankFx.includes(row) && !tax.includes(row));
  const groups = { sales, direct, otherIncome, operating, bankFx, finance, tax };
  const salesRevenue = sum(sales);
  const totalExpenses = sum(expenseRows);
  const grossProfit = net(salesRevenue - sum(direct));
  const profitBeforeTax = net(sum(revenueRows) - totalExpenses + sum(tax));
  const netProfit = net(sum(revenueRows) - totalExpenses);
  return { groups, sum, salesRevenue, totalExpenses, grossProfit, profitBeforeTax, netProfit };
}

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function priorYearDate(value: string): string {
  const date = new Date(`${value}T00:00:00Z`);
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}
