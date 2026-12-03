import ModuleHeading from "@/components/workspace/ModuleHeading";
import RecordTable from "@/components/workspace/RecordTable";
import {workspaceAccess} from "@/lib/workspace/access";
export default async function Page(){
 const {supabase}=await workspaceAccess(["owner","admin"]);
 const {data,error,count}=await supabase.from("orders").select("id,subject,academic_level,status,deadline,created_at,integrity_flag,requested_support,referencing_style,assigned_to",{count:"exact"}).order("created_at",{ascending:false}).limit(100);
 const records=(data||[]).map(o=>({id:o.id,title:o.subject||"Untitled learning request",subtitle:o.academic_level||"Level not set",status:o.status,deadline:o.deadline,created_at:o.created_at,flagged:o.integrity_flag,details:{"Requested support":o.requested_support,"Referencing style":o.referencing_style,"Assigned staff ID":o.assigned_to}}));
 return <><ModuleHeading section="OPERATIONS" title="Every request. A clear next step." description="Review learning requests, deadlines, and integrity flags without leaving your founder workspace."/><p className="quiet-note" style={{marginBottom:18}}>Latest {records.length} of {count??"unavailable"} records. Read-only in this release; assignments and delivery actions are not yet enabled.</p><RecordTable records={records} error={error?`Order query failed (${error.code}).`:undefined}/></>;
}
