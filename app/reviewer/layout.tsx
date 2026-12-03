import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import {workspaceAccess} from "@/lib/workspace/access";
export const dynamic="force-dynamic";
export default async function Layout({children}:{children:React.ReactNode}){
 const {profile}=await workspaceAccess(["reviewer","owner","admin"]);
 return <WorkspaceShell name={profile.full_name} role={profile.role} kind="reviewer">{children}</WorkspaceShell>;
}
