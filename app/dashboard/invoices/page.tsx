import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import DataRegister from "@/components/workspace/DataRegister";
import StudentPaymentProofPanel, {
  type PaymentSubmissionRow,
} from "@/components/payments/StudentPaymentProofPanel";
import { dateLabel, statusLabel } from "@/lib/workspace/model";

export const metadata = { title: "Invoices & Payments" };

export default async function Page() {
  const [{ supabase, user }, cfg] = await Promise.all([
    workspaceAccess(["student", "owner", "admin", "finance"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const [invRes, ordRes, payRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("id,invoice_no,amount,currency,status,due_date")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("orders")
      .select("id,order_code,subject")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("payment_submissions")
      .select("*")
      .eq("student_id", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const data = invRes.data || [];
  const error = invRes.error;

  return (
    <>
      <ModuleHeading
        section="YOUR ACCOUNT"
        title="Your invoices & proof of payment."
        description="Download invoices as PDF, CSV, or Excel, then submit your payment reference or receipt screenshot below to notify our founders and finance team immediately."
      />
      <DataRegister
        label="invoices"
        docBadge="OFFICIAL INVOICE"
        includePaymentMethods
        brand={brand}
        columns={["Invoice", "Amount", "Status", "Due"]}
        error={error ? `Invoices could not be loaded (${error.code}).` : undefined}
        rows={data.map((r) => ({
          id: r.id,
          cells: [
            r.invoice_no,
            r.amount === null
              ? "Not supplied"
              : `${r.currency || "USD"} ${Number(r.amount).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            statusLabel(r.status),
            dateLabel(r.due_date),
          ],
          details: {
            Reference: r.id,
            "Invoice number": r.invoice_no,
            Amount:
              r.amount === null
                ? "Not supplied"
                : `${r.currency || "USD"} ${Number(r.amount).toFixed(2)}`,
            Status: r.status,
            "Due date": dateLabel(r.due_date),
          },
        }))}
      />

      <StudentPaymentProofPanel
        userId={user.id}
        orders={(ordRes.data || []).map((o: any) => ({
          id: o.id,
          order_code: o.order_code || o.id,
          subject: o.subject || "Order",
        }))}
        invoices={data.map((i: any) => ({
          id: i.id,
          invoice_no: i.invoice_no,
          amount: i.amount,
          currency: i.currency,
        }))}
        initialSubmissions={(payRes.data || []) as PaymentSubmissionRow[]}
      />
    </>
  );
}
