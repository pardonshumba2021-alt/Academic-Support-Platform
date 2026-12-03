import ModuleHeading from "@/components/workspace/ModuleHeading";
import DataRegister from "@/components/workspace/DataRegister";
import {workspaceAccess} from "@/lib/workspace/access";
import {dateLabel,statusLabel} from "@/lib/workspace/model";
export default async function Page(){
 const {supabase}=await workspaceAccess(["owner","admin"]);
 const {data,error}=await supabase.from("enquiries").select("id,name,email,subject,message,status,created_at").order("created_at",{ascending:false}).limit(100);
 return <><ModuleHeading section="CONVERSATIONS" title="The start of something worthwhile." description="A private register of enquiries. Review the request before confirming scope, feasibility, pricing, or a turnaround."/><DataRegister label="enquiries" columns={["Enquiry","From","Status","Received"]} error={error?`Enquiries unavailable (${error.code}). Check the workspace read-access migration.`:undefined} rows={(data||[]).map(r=>({id:r.id,cells:[r.subject||"General enquiry",r.name||"Not supplied",statusLabel(r.status),dateLabel(r.created_at)],details:{Reference:r.id,Name:r.name,Email:r.email,Message:r.message,Status:r.status,Received:dateLabel(r.created_at)}}))}/><p className="quiet-note" style={{marginTop:20}}>Latest 100 records. An empty result is not proof of no enquiries if the database's read policy has not been applied.</p></>;
}
