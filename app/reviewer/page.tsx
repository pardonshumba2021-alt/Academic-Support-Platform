import PlannedModule from "@/components/workspace/PlannedModule";

export const metadata = { title: "Reviewer workspace" };

export default function Reviewer() {
  return (
    <PlannedModule
      section="QUALITY & INTEGRITY REVIEW"
      title="Review queue."
      purpose="Assigned quality, privacy, and academic-integrity checks will appear here once the review workflow tables are enabled with database permissions."
      requirements={[
        "Display only orders and reviews explicitly assigned to the signed-in reviewer.",
        "Verify student authorship, flag integrity/privacy/quality issues, and capture actionable comments.",
        "Record append-only approval or return-for-revision reasons tied to each review revision.",
      ]}
    />
  );
}
