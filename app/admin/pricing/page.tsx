import PlannedModule from "@/components/workspace/PlannedModule";

export default function Page() {
  return (
    <PlannedModule
      section="COMMERCIAL GOVERNANCE"
      title="Quote with clarity. Never guess a price."
      purpose="Pricing rules need owner-approved versions, currencies, inclusions, and validity. Service descriptions and commercial policy text can be managed in the Control Centre."
      requirements={[
        "Store approved, versioned rules rather than allowing arbitrary dashboard estimates.",
        "Define fees, deposit/balance rules, taxes if applicable, and complex-engagement quote review.",
        "Record both the rule version and approval behind each quote.",
      ]}
    />
  );
}
