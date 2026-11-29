"use client";

import { useState } from "react";
import { SegmentedTabs } from "@/components/filters";
import type { TimesheetRecord } from "@/lib/airtable";
import { SummaryClient } from "@/app/summary/summary-client";
import { TimesheetsByWeekView } from "./by-week-view";

type View = "list" | "week";

type Props = {
  timesheets: TimesheetRecord[];
  memberLabel: string;
  memberCode: string;
};

export function MineViews({ timesheets, memberLabel, memberCode }: Props) {
  const [view, setView] = useState<View>("list");
  return (
    <div className="space-y-3">
      <ViewToggle value={view} onChange={setView} />
      {view === "list" ? (
        <SummaryClient
          timesheets={timesheets}
          memberLabel={memberLabel}
          memberCode={memberCode}
          editable
          defaultStatus="All"
          hideSummary
        />
      ) : (
        <TimesheetsByWeekView timesheets={timesheets} />
      )}
    </div>
  );
}

function ViewToggle({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <SegmentedTabs
      value={value}
      onChange={onChange}
      ariaLabel="Timesheet view"
      options={[
        { value: "list", label: "By timesheet" },
        { value: "week", label: "By week" },
      ]}
    />
  );
}
