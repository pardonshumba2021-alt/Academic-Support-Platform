import FinanceOverview from "@/components/workspace/FinanceOverview";
import { loadFinanceBooksData } from "@/lib/accounting/loader";
import { computeAccountingBooks } from "@/lib/accounting/engine";

export const dynamic = "force-dynamic";
export const metadata = { title: "Finance Centre" };

export default async function Page() {
  const data = await loadFinanceBooksData();
  const books = data.canReadAccounting
    ? computeAccountingBooks({
        config: data.config,
        accounts: data.accounts,
        journals: data.journals,
        lines: data.lines,
        review: data.review,
        periods: data.periods,
        invoices: data.invoices,
        receipts: data.receipts,
        expenses: data.expenses,
        ownerView: data.isOwner,
      })
    : null;

  return (
    <FinanceOverview
      invoices={data.invoices.map((r) => ({
        id: r.id,
        invoice_no: r.invoice_no,
        amount: r.amount,
        currency: r.currency,
        status: r.status,
        due_date: r.due_date,
        created_at: r.created_at,
      }))}
      error={data.error || undefined}
      liveSummary={
        books
          ? {
              postingEnabled: Boolean(data.config.posting_enabled),
              accountingBasis: String(data.config.accounting_basis || "unresolved"),
              reportingCurrency: books.reportingCurrency,
              transactionCurrencies: Array.isArray(data.config.transaction_currencies)
                ? data.config.transaction_currencies
                : [books.reportingCurrency],
              precision: books.precision,
              activeAccountsCount: data.accounts.filter((a: any) => a.is_active && a.is_reviewed).length,
              totalAccountsCount: data.accounts.length,
              missingClasses: books.missingClasses,
              postedJournalsCount: books.postedJournalsCount,
              pendingJournalsCount: books.draftJournalsCount + books.approvedJournalsCount,
              totalCashBalance: books.totalCashBalance,
              totalReceivables: books.totalReceivables,
              totalCustomerAdvances: books.totalCustomerAdvances,
              totalAssets: books.totalAssets,
              totalLiabilities: books.totalLiabilities,
              totalEquityWithEarnings: books.totalEquityWithEarnings,
              netProfitPeriod: books.netProfitPeriod,
              booksInAgreement: books.booksInAgreement,
              unpostedSubledgerCount: books.totalUnpostedSubledger,
              verifiedReceiptsCount: data.receipts.filter((r) => r.status === "verified").length,
              totalExpensesCount: data.expenses.length,
              verifiedConceptsCount: books.concepts.filter((c) => c.status === "verified").length,
              totalConceptsCount: books.concepts.length,
            }
          : undefined
      }
    />
  );
}
