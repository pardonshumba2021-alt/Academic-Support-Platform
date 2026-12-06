import { loadFinanceBooksData } from "@/lib/accounting/loader";
import FinancialBooksView from "@/components/workspace/FinancialBooksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "General Ledger & Trial Balance" };

export default async function Page() {
  const data = await loadFinanceBooksData();
  return <FinancialBooksView view="ledger" {...data} />;
}
