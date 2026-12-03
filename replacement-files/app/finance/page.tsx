import FinanceOverview from "@/components/workspace/FinanceOverview";
import {getInvoices} from "@/lib/workspace/finance";
export default async function Page(){return <FinanceOverview {...await getInvoices()}/>}
