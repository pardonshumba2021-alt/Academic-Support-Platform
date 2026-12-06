import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import {workspaceAccess} from "@/lib/workspace/access";
export const dynamic="force-dynamic";
export default async function Layout({children}:{children:React.ReactNode}){
 const {profile}=await workspaceAccess(["student","owner","admin","finance"]);
 return <WorkspaceShell name={profile.full_name} role={profile.role} kind="student">{children}</WorkspaceShell>;
}
