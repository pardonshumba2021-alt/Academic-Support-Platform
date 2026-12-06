import ManagementPage from "@/components/management/ManagementPage";

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ module: string }>;
  searchParams: Promise<{ page?: string; fromEnquiry?: string }>;
}) {
  const [{ module }, sp] = await Promise.all([params, searchParams]);
  const page = Math.min(100000, Math.max(1, Math.floor(Number(sp.page) || 1)));
  return (
    <ManagementPage
      module={module}
      page={page}
      basePath="/manage"
      fromEnquiry={sp.fromEnquiry || null}
    />
  );
}
