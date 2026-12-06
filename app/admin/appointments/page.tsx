import { redirect } from "next/navigation";

export default async function AdminAppointmentsRedirect({
  searchParams,
}: {
  searchParams: Promise<{ fromEnquiry?: string }>;
}) {
  const sp = await searchParams;
  const qs = sp.fromEnquiry
    ? `?fromEnquiry=${encodeURIComponent(sp.fromEnquiry)}`
    : "";
  redirect(`/admin/manage/appointments${qs}`);
}
