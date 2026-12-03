import "server-only";
import {workspaceAccess} from "./access";
export async function getInvoices(){const {supabase}=await workspaceAccess(["owner","admin","finance"]);const {data,error}=await supabase.from("invoices").select("id,invoice_no,amount,currency,status,due_date,created_at").order("created_at",{ascending:false}).limit(100);return {invoices:data||[],error:error?`Invoice query failed (${error.code}). Missing data is not a zero balance.`:undefined};}
