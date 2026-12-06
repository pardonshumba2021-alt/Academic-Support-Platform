import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { workspaceAccess } from "@/lib/workspace/access";
import { DELIVERY_STAFF_ROLES } from "@/lib/constants/roles";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { profile } = await workspaceAccess([...DELIVERY_STAFF_ROLES, "owner", "admin"]);
  return (
    <WorkspaceShell name={profile.full_name} role={profile.role} kind="tutor">
      {children}
    </WorkspaceShell>
  );
}
