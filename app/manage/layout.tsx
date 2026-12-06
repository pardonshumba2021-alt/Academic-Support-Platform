import WorkspaceShell from "@/components/workspace/WorkspaceShell";
import { workspaceAccess } from "@/lib/workspace/access";
import { ALL_ROLES, roleWorkspaceKind } from "@/lib/constants/roles";

export const dynamic = "force-dynamic";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const { profile } = await workspaceAccess(ALL_ROLES);
  const kind = roleWorkspaceKind(profile.role);
  return (
    <WorkspaceShell name={profile.full_name} role={profile.role} kind={kind}>
      {children}
    </WorkspaceShell>
  );
}
