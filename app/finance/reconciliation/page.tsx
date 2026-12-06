import { loadFinanceBooksData } from "@/lib/accounting/loader";
import FinancialBooksView from "@/components/workspace/FinancialBooksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Bank & Sub-Ledger Reconciliation" };

export default async function Page() {
  const data = await loadFinanceBooksData();
  return <FinancialBooksView view="reconciliation" {...data} />;
}
