import PlannedModule from "@/components/workspace/PlannedModule";

export default function Page() {
  return (
    <PlannedModule
      section="TUTOR / TIME LOG"
      title="Record teaching hours with evidence."
      purpose="Case-linked time logging and review approvals are scheduled for the operations release."
      requirements={[
        "Tie each time entry to an assigned case with activity notes and reviewer sign-off.",
        "Keep submitted logs immutable after approval, using audited adjustments for corrections.",
        "Apply database grants and row-level policies restricting entries to the assigned staff member and reviewers.",
      ]}
    />
  );
}
