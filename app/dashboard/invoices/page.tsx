import { workspaceAccess } from "@/lib/workspace/access";
import { publicConfig } from "@/lib/management/public-config";
import { documentBrandFromConfig } from "@/lib/documents/brand";
import ModuleHeading from "@/components/workspace/ModuleHeading";
import DataRegister from "@/components/workspace/DataRegister";
import { dateLabel, statusLabel } from "@/lib/workspace/model";

export default async function Page() {
  const [{ supabase, user }, cfg] = await Promise.all([
    workspaceAccess(["student", "owner", "admin"]),
    publicConfig(),
  ]);
  const brand = documentBrandFromConfig(cfg);
  const { data, error } = await supabase
    .from("invoices")
    .select("id,invoice_no,amount,currency,status,due_date")
    .eq("student_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <>
      <ModuleHeading
        section="YOUR ACCOUNT"
        title="Your invoices, clearly presented."
        description="Download, print as PDF with our official logo, export to CSV/Excel, or share via email and WhatsApp. Online automated checkout is disabled — follow the payment methods listed on each invoice."
      />
      <DataRegister
        label="invoices"
        docBadge="OFFICIAL INVOICE"
        includePaymentMethods
        brand={brand}
        columns={["Invoice", "Amount", "Status", "Due"]}
        error={error ? `Invoices could not be loaded (${error.code}).` : undefined}
        rows={(data || []).map((r) => ({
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
    </>
  );
}
