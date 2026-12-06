import { loadFinanceBooksData } from "@/lib/accounting/loader";
import FinancialBooksView from "@/components/workspace/FinancialBooksView";

export const dynamic = "force-dynamic";
export const metadata = { title: "Statement of Changes in Equity (IAS 1)" };

export default async function Page() {
  const data = await loadFinanceBooksData();
  return <FinancialBooksView view="equity" {...data} />;
}
