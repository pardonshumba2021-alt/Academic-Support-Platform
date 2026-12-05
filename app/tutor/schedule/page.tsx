import PlannedModule from "@/components/workspace/PlannedModule";

export default function Page() {
  return (
    <PlannedModule
      section="TUTOR / SCHEDULE"
      title="Session scheduling, governed cleanly."
      purpose="Confirmed coaching sessions linked to assigned cases will appear here once appointment workflows and time-zone rules are enabled."
      requirements={[
        "Limit visibility to assigned tutor and enrolled student participants.",
        "Confirm session time zone, duration, and rescheduling rules before notifying learners.",
        "Connect external calendars or meeting providers only after owner approval.",
      ]}
    />
  );
}
