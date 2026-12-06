"use client";

import { Printer, Download, FileText } from "lucide-react";
import type { DocumentBrand } from "@/lib/documents/brand";
import { downloadJson, openPrintableDocument } from "@/lib/documents/export";
import { fmtMoney } from "@/lib/accounting/engine";
import ModuleHeading from "./ModuleHeading";

type Row = Record<string, any>;

export default function MyPayslipsView({
  brand,
  employee,
  payslips,
}: {
  brand: DocumentBrand;
  employee: Row | null;
  payslips: Row[];
}) {
  function printPayslip(p: Row) {
    const run = p.payroll_runs || {};
    const c = run.currency || "USD";
    openPrintableDocument({
      filename: `payslip-${p.payslip_no}`,
      badge: "CONFIDENTIAL PAYSLIP",
      title: `Employee Payslip — ${run.period_month || ""}`,
      subtitle: `${run.title || "Monthly Payroll"} · Pay Date: ${run.pay_date || "—"}`,
      documentNo: p.payslip_no,
      status: p.payment_status || run.status || "approved",
      brand,
      meta: [
        { label: "Employee Name", value: p.full_name },
        { label: "Employee Code", value: p.employee_code },
        { label: "Department / Title", value: `${p.department || "—"} · ${p.job_title || "—"}` },
        { label: "Days Worked", value: `${p.days_worked ?? 22} / ${p.standard_days ?? 22}` },
        { label: "National ID", value: p.national_id_number || "—" },
        { label: "TIN / NSSA", value: `${p.tax_id_number || "—"} / ${p.nssa_number || "—"}` },
      ],
      highlightAmount: {
        label: "NET TAKE-HOME PAY",
        value: `${c} ${fmtMoney(Number(p.net_pay || 0))}`,
        note: `Gross ${c} ${fmtMoney(Number(p.gross_pay || 0))} − Deductions ${c} ${fmtMoney(Number(p.total_deductions || 0))}`,
      },
      tables: [
        {
          caption: `Earnings (${c})`,
          headers: ["Component", `Amount (${c})`],
          rows: [
            ["Basic Salary", Number(p.basic_salary || 0)],
            ["Housing Allowance", Number(p.housing_allowance || 0)],
            ["Transport Allowance", Number(p.transport_allowance || 0)],
            ["Other Allowances", Number(p.other_allowance || 0)],
            ["Overtime Pay", Number(p.overtime_pay || 0)],
            ["Bonus / Commission / Reimbursements", Number(p.bonus || 0) + Number(p.commission || 0) + Number(p.reimbursements || 0)],
          ].filter((r) => Number(r[1]) > 0 || r[0] === "Basic Salary"),
          numericColumns: [1],
          totalsRow: ["Total Gross Pay", fmtMoney(Number(p.gross_pay || 0))],
        },
        {
          caption: `Deductions (${c})`,
          headers: ["Component", `Amount (${c})`],
          rows: [
            ["PAYE Income Tax", Number(p.paye_tax || 0)],
            ["AIDS Levy", Number(p.aids_levy || 0)],
            ["NSSA Employee", Number(p.nssa_employee || 0)],
            ["Medical Aid Employee", Number(p.medical_aid_employee || 0)],
            ["Pension Employee", Number(p.pension_employee || 0)],
            ["Loan / Unpaid Leave / Other", Number(p.loan_deduction || 0) + Number(p.unpaid_leave_deduction || 0) + Number(p.other_deduction || 0)],
          ].filter((r) => Number(r[1]) > 0),
          numericColumns: [1],
          totalsRow: ["Total Deductions", fmtMoney(Number(p.total_deductions || 0))],
        },
      ],
      notes: ["Issued strictly in confidence. Please notify HR / Finance immediately if any statutory ID or banking detail needs updating."],
    });
  }

  return (
    <>
      <ModuleHeading
        section="SELF-SERVICE PAYSLIPS"
        title="My Payslips & Employment Profile."
        description="View and download branded PDF copies of your approved, posted, and paid monthly payslips."
      />

      {!employee ? (
        <section className="panel">
          <div className="panel-body">
            <div className="empty-state">
              <FileText size={24} style={{ margin: "0 auto 8px", opacity: 0.7 }} />
              <h3>Account not yet linked to an Employee record</h3>
              <p>Ask an Owner or HR administrator to link your login under <strong>Finance → Payroll &amp; Employees → Access</strong> to view your monthly payslips here.</p>
            </div>
          </div>
        </section>
      ) : (
        <div style={{ display: "grid", gap: 16 }}>
          <section className="panel">
            <div className="panel-body" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12, fontSize: 12 }}>
              <div><small style={{ color: "#8b98a9", display: "block" }}>Employee Code</small><strong>{employee.employee_code}</strong></div>
              <div><small style={{ color: "#8b98a9", display: "block" }}>Full Name</small><strong>{employee.full_name}</strong></div>
              <div><small style={{ color: "#8b98a9", display: "block" }}>Department / Role</small><strong>{employee.department} · {employee.job_title}</strong></div>
              <div><small style={{ color: "#8b98a9", display: "block" }}>Start Date</small><strong>{employee.start_date}</strong></div>
              <div><small style={{ color: "#8b98a9", display: "block" }}>Payout Method</small><strong>{String(employee.payment_method || "bank").replace(/_/g, " ")}</strong></div>
            </div>
          </section>

          <section className="panel">
            <div className="panel-header">
              <div>
                <h2>Approved &amp; Paid Payslips ({payslips.length})</h2>
                <p>Strictly visible only to your authenticated account under Row Level Security</p>
              </div>
            </div>
            <div className="table-overflow">
              <table className="exec-table">
                <thead>
                  <tr><th>PAYSLIP NO</th><th>PERIOD</th><th>PAY DATE</th><th>GROSS</th><th>DEDUCTIONS</th><th>NET PAY</th><th>STATUS</th><th>DOWNLOAD</th></tr>
                </thead>
                <tbody>
                  {payslips.map((p) => {
                    const run = p.payroll_runs || {};
                    const c = run.currency || "USD";
                    return (
                      <tr key={p.id}>
                        <td className="table-id">{p.payslip_no}</td>
                        <td><strong>{run.period_month || "—"}</strong></td>
                        <td>{run.pay_date || "—"}</td>
                        <td>{c} {fmtMoney(Number(p.gross_pay || 0))}</td>
                        <td>{c} {fmtMoney(Number(p.total_deductions || 0))}</td>
                        <td><strong style={{ color: "#9dd8c6" }}>{c} {fmtMoney(Number(p.net_pay || 0))}</strong></td>
                        <td><span className={`badge ${p.payment_status === "paid" ? "" : "blue"}`}>{p.payment_status || run.status}</span></td>
                        <td>
                          <div style={{ display: "flex", gap: 6 }}>
                            <button type="button" className="exec-button ghost" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => printPayslip(p)}>
                              <Printer size={12} /> PDF
                            </button>
                            <button type="button" className="exec-button ghost" style={{ padding: "4px 8px", fontSize: 11 }} onClick={() => downloadJson(`payslip-${p.payslip_no}`, p)}>
                              <Download size={12} /> JSON
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {!payslips.length && (
                    <tr>
                      <td colSpan={8}>
                        <div className="empty-state">
                          <h3>No approved payslips yet</h3>
                          <p>Once an owner approves or posts a monthly payroll run that includes you, your downloadable payslip will appear here automatically.</p>
                        </div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
