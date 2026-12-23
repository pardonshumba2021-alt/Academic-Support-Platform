import CommunityWorkspace, { type CommunityQuery } from "@/components/community/CommunityWorkspace";

export const metadata = { title: "Student Discussions" };
export default function Page({ searchParams }: { searchParams: CommunityQuery }) {
  return <CommunityWorkspace searchParams={searchParams} />;
}
