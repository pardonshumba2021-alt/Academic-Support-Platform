import "server-only";
import { workspaceAccess } from "./access";
import type { ExecutiveData, WorkRecord } from "./model";

export async function getExecutiveData(): Promise<ExecutiveData> {
 const {supabase, profile}=await workspaceAccess(["owner","admin"]);
 const since=new Date(); since.setUTCMonth(since.getUTCMonth()-5); since.setUTCDate(1);since.setUTCHours(0,0,0,0);
 const [people,orders,enquiries,audit,volume]=await Promise.all([
  supabase.from("profiles").select("id",{count:"exact",head:true}),
  supabase.from("orders").select("id,order_code,student_code,student_full_name,subject,academic_level,status,deadline,created_at,integrity_flag,assigned_to",{count:"exact"}).order("created_at",{ascending:false}).limit(25),
  supabase.from("enquiries").select("id,name,subject,status,created_at",{count:"exact"}).order("created_at",{ascending:false}).limit(25),
  supabase.from("audit_logs").select("id,action,entity_type,created_at").order("created_at",{ascending:false}).limit(5),
  supabase.from("orders").select("created_at,status,integrity_flag",{count:"exact"}).gte("created_at",since.toISOString()).order("created_at",{ascending:false}).limit(1000),
 ]);
 const errors=[people,orders,enquiries,audit,volume].map((r,i)=>r.error?`${["People","Orders","Enquiries","Audit trail","Activity chart"][i]} unavailable (${r.error.code || "query failed"})`:null).filter(Boolean) as string[];
 if((volume.count||0)>1000)errors.push("Activity chart is limited to the latest 1,000 records in the six-month window.");
 const monthly=Array.from({length:6},(_,i)=>{const d=new Date(since);d.setUTCMonth(since.getUTCMonth()+i);return {label:d.toLocaleDateString("en",{month:"short",timeZone:"UTC"}),key:d.toISOString().slice(0,7),count:0}});
 for(const o of volume.data||[]){const m=monthly.find(x=>x.key===o.created_at?.slice(0,7));if(m)m.count++}
 const records:WorkRecord[]=(orders.data||[]).map((o:any)=>({id:o.order_code||o.id,title:`${o.order_code?`${o.order_code} · `:""}${o.subject||"Untitled learning request"}`,subtitle:[o.student_full_name,o.student_code,o.academic_level].filter(Boolean).join(" · ")||"Level not specified",status:o.status,deadline:o.deadline,created_at:o.created_at,flagged:o.integrity_flag}));
 return {name:profile.full_name, people:people.error?null:people.count??0, orders:orders.error?null:orders.count??0, enquiries:enquiries.error?null:enquiries.count??0, records, monthly, audit:audit.data||[], errors, reviewCount:volume.error?null:(volume.data||[]).filter(x=>["submitted","under_review","awaiting_review","paused_integrity"].includes(x.status)||x.integrity_flag).length, generatedAt:new Date().toISOString(), preview:false};
}
