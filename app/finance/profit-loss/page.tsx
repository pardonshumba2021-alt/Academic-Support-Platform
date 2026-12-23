import Link from "next/link";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import { computeAccountingBooks, fmtMoney } from "@/lib/accounting/engine";
import { loadFinanceBooksData } from "@/lib/accounting/loader";
import { isIsoDate, priorYearDate, summarizeProfitLoss } from "@/lib/accounting/profit-loss";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statement of Profit or Loss" };

export default async function Page({ searchParams }: {
  searchParams: Promise<{ from?: string | string[]; to?: string | string[] }>;
}) {
  const [params, data] = await Promise.all([searchParams, loadFinanceBooksData()]);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Harare", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (key: string) => parts.find(({ type }) => type === key)!.value;
  const today = `${part("year")}-${part("month")}-${part("day")}`;
  const from = params.from ?? `${part("year")}-01-01`;
  const to = params.to ?? today;
  const valid = isIsoDate(from) && isIsoDate(to) && from <= to;
  const heading = <ModuleHeading section="FINANCE / FINANCIAL STATEMENTS" title="Statement of profit or loss"
    description="Posted general ledger activity, with prior-year comparatives, in the reporting currency." />;
  if (!data.canReadAccounting) return <>{heading}<p className="error-note">An owner or finance role is required to view ledger balances.</p></>;
  if (data.error || !data.config.reporting_currency) return <>{heading}<p className="error-note" role="alert">The ledger or reporting currency could not be loaded. Check Accounting controls and retry.</p></>;

  const filter = (
    <form className="profit-loss-period" method="get">
      <label>From <input className="workspace-input" type="date" name="from" required defaultValue={isIsoDate(from) ? from : ""} /></label>
      <label>To <input className="workspace-input" type="date" name="to" required defaultValue={isIsoDate(to) ? to : ""} /></label>
      <button type="submit" className="exec-button primary">Apply period</button>
      <Link href="/finance" className="exec-button ghost">Finance overview</Link>
    </form>
  );
  if (!valid) return <>{heading}{filter}<p className="error-note" role="alert">Select valid dates and make sure the start date is on or before the end date.</p></>;

  const priorFrom = priorYearDate(from);
  const priorTo = priorYearDate(to);
  const books = computeAccountingBooks({ ...data, fromDate: from, toDate: to });
  const priorBooks = computeAccountingBooks({ ...data, fromDate: priorFrom, toDate: priorTo });
  const current = summarizeProfitLoss(books);
  const prior = summarizeProfitLoss(priorBooks);
  const money = (n: number) => n < 0 ? `(${fmtMoney(-n, books.precision)})` : fmtMoney(n, books.precision);
  const row = (label: string, first: number, previous: number, subtotal = false) => (
    <tr className={subtotal ? "profit-loss-total" : undefined} key={label}>
      <th scope="row">{subtotal ? <strong>{label}</strong> : label}</th>
      <td className="profit-loss-amount">{money(first)}</td>
      <td className="profit-loss-amount">{money(previous)}</td>
    </tr>
  );
  const group = (key: keyof typeof current.groups, label: string, sign = 1) => {
    const thisById = new Map(current.groups[key].map((account) => [account.id, account]));
    const priorById = new Map(prior.groups[key].map((account) => [account.id, account]));
    const accounts = [...new Map([...priorById, ...thisById]).values()].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
    return <>{row(label, sign * current.sum(current.groups[key]), sign * prior.sum(prior.groups[key]), true)}
      {accounts.map((account) => row(`${account.code} · ${account.name}`, sign * (thisById.get(account.id)?.normalBalance ?? 0), sign * (priorById.get(account.id)?.normalBalance ?? 0)))}</>;
  };
  const taxPosted = current.groups.tax.length > 0 || prior.groups.tax.length > 0;
  return (
    <>
      {heading}{filter}
      {data.config.accounting_basis !== "accrual" && <p className="info-note">The ledger is not configured on an accrual basis. Treat this statement as management information, not an IFRS accrual statement.</p>}
      {(!books.tbBalanced || !priorBooks.tbBalanced) && <p className="error-note" role="alert">The trial balance does not agree. Review the General Ledger before relying on this statement.</p>}
      {(books.postedInPeriodCount === 0 || priorBooks.postedInPeriodCount === 0) && <p className="info-note">No posted journals in {books.postedInPeriodCount === 0 && priorBooks.postedInPeriodCount === 0 ? "either period" : books.postedInPeriodCount === 0 ? "the selected period" : "the comparative period"}. Zeroes do not indicate that records are complete.</p>}
      <section className="panel table-overflow" aria-label="Comparative profit or loss">
        <table className="exec-table">
          <caption className="quiet-note" style={{ padding: 12 }}>Amounts in {books.reportingCurrency} · {String(data.config.accounting_basis || "Basis not configured")}</caption>
          <thead><tr><th scope="col">Account</th><th scope="col" className="profit-loss-amount">{from} to {to}</th><th scope="col" className="profit-loss-amount">{priorFrom} to {priorTo}<br />Prior year</th></tr></thead>
          <tbody>
            {group("sales", "Net sales revenue")}
            {group("direct", "Direct service costs", -1)}
            {row("Gross profit / (loss)", current.grossProfit, prior.grossProfit, true)}
            {group("otherIncome", "Other income")}
            {group("operating", "Operating expenses", -1)}
            {group("bankFx", "Bank and foreign exchange expenses", -1)}
            {group("finance", "Finance costs", -1)}
            {taxPosted && <>{row("Profit / (loss) before income tax", current.profitBeforeTax, prior.profitBeforeTax, true)}{group("tax", "Income tax expense", -1)}</>}
            {row("Profit / (loss) for the period", current.netProfit, prior.netProfit, true)}
          </tbody>
        </table>
      </section>
      <p className="quiet-note" style={{ marginTop: 16 }}>Draft journals, unposted documents and customer advances held as liabilities do not count as revenue. {taxPosted ? "Income tax reflects amounts posted to recognised income-tax expense accounts." : "No separately identified income-tax expense is shown; this does not establish that no tax is due."}</p>
      <p className="quiet-note">The layout is informed by IAS 1 and shows prior-year comparatives. It is not a complete set of IFRS financial statements: other comprehensive income, disclosures and final account classifications require separate accountant review. Assess IFRS 18 presentation for annual periods beginning on or after 1 January 2027, or earlier if adopted.</p>
    </>
  );
}
