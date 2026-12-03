import ExecutiveOverview from "@/components/workspace/ExecutiveOverview";
import { getExecutiveData } from "@/lib/workspace/data";
export const metadata={title:"Founder workspace"};
export default async function Page(){return <ExecutiveOverview data={await getExecutiveData()}/>}
