import CommunityWorkspace, { type CommunityQuery } from "@/components/community/CommunityWorkspace";

export const metadata = { title: "Community Oversight" };
export default function Page({ searchParams }: { searchParams: CommunityQuery }) {
  return <CommunityWorkspace staff searchParams={searchParams} />;
}
