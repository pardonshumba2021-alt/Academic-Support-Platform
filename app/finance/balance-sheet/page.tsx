import { loadFinanceBooksData } from "@/lib/accounting/loader";
import FinancialBooksView from "@/components/workspace/FinancialBooksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Balance Sheet & Financial Position" };

export default async function Page() {
  const data = await loadFinanceBooksData();
  return <FinancialBooksView view="balance-sheet" {...data} />;
}
