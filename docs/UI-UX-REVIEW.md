# HTP42 portal — UI/UX review (Attio direction)

Reviewed by rendering every screen locally against mock data (admin, partner and
member roles; desktop 1440px and phone 390px). Most admin screens were seen in
their empty state, so row-level behaviour on Payments, Contracts, Timesheets and
Candidates was read from code rather than exercised with real records.

## Findings, worst first

| # | Where | Problem | Status |
|---|-------|---------|--------|
| 1 | Every page | After the sidebar landed, pages shrink-wrapped to their content width (a flex column plus `mx-auto`). Members sat in a 660px strip, the Candidates board in 400px. This was the main reason the app felt broken. | Fixed |
| 2 | Sidebar | Admin had 8 thin groups and ~25 links, two of them both called "Cockpit". Hard to predict where a page lives. | Fixed: 5 sections (People, Clients & projects, Finance, Legal & documents, Settings), clearer labels, open/closed state remembered |
| 3 | Sidebar | No fast way to reach a page; every jump meant scanning the list. | Fixed: Cmd/Ctrl+K quick-jump |
| 4 | Sidebar footer | Orange "Report / suggest" pill and a demo toggle competed with navigation. | Fixed: one account row opening a menu (profile, report issue, demo mode, sign out) |
| 5 | Members (admin, partner) | Stacked cards with two buttons per row; ~7 members per screen, no column scanning. | Fixed: dense records table (row click = quick view, "Open" = full profile) |
| 6 | Partner | Oversized hero and four card-tabs pushed the data below the fold. | Fixed: plain header, one underline tab row, lock icon on read-only sections |
| 7 | Page titles | Titles did not match the nav ("Project Staffing", "Bank (Qonto)", "Legal cockpit", "Cron jobs"). | Fixed |
| 8 | Dashboard | Blue gradient banner with a second logo repeated the sidebar brand and was the loudest thing in the app. | Fixed: quiet greeting |
| 9 | My timesheets (phone) | Four month-cutoff cards stacked above the list; the timesheets were two screens down. | Fixed: phone shows the current month only |
| 10 | My timesheets | View switch was a solid-blue toggle, unlike every other view switch. | Fixed: shared segmented control |
| 11 | Staffing | A one-off "Migrate lead roles" button sat permanently in the header. | Fixed: shown only while there is something to migrate |
| 12 | Tasks, My timesheets | Filters are a boxed panel of labelled dropdowns; every other list uses compact filter chips. | Open |
| 13 | Payments, Contracts, Staffing, Clients, Projects | Already tables, but each hand-rolls its own markup (12px rows, slightly different headers). | Open: migrate to `DataTable` |
| 14 | Candidates on Partner | "View member" on an onboarded candidate links to an admin-only page; a partner is bounced to Home. | Open |
| 15 | Member detail | Left rail is seven stacked cards; availability and documents are below the fold. | Open |
| 16 | Projects (admin) | Status is a native dropdown in every row, so the column reads as a form, not data. | Open |
| 17 | Phone | Wide tables scroll sideways inside their frame; no card fallback. | Open (acceptable for an admin tool; revisit for member screens) |

## Rules now in place

- Page-level sections use underline tabs; switching the view of one list uses the segmented control.
- Lists of records use `src/components/data-table.tsx`.
- One accent (HTP42 blue) for primary actions and the active state; status colour only in pills.
- Page title equals the sidebar label.

## Suggested next steps

1. Move the remaining hand-rolled tables onto `DataTable` (finding 13).
2. Replace the two labelled-dropdown filter panels with filter chips (12).
3. Member detail: two-column record layout with the key fields first (15).
4. Review Payments, Contracts and the Candidates board again with real data.

## Second pass

- **Type scale**: 16 font sizes (8px to 15px, mixed per page) reduced to three working sizes: 11px labels, 13px text and tables, 14px emphasis. Page titles are all 18px. Nothing renders below 11px.
- **Cards**: one treatment (8px radius, hairline border, no drop shadow).
- **Sidebar**: admin sections are an accordion; Partner lists its three parts (Network, Business, Finance).
- **Paired pages**: Members/Candidates, Projects/Opportunities and Clients/Client feedback each share a tab row and one sidebar entry.
- **Home**: rebuilt (greeting plus the week's one action, earnings frame, flat key figures, chart beside projects).
- **Monthly close**: summary in one frame, quieter table header, no zebra rows, follow-up note and date compacted.
- **Tables on laptop screens**: secondary columns hide below 1280px; an expanded row can no longer widen its table.
- **Partner data**: internal notes, rates, bank and billing details are blanked on the server before the member list is sent to a partner.

Checked by script on every page: no sideways scrolling or clipped frames at 1280px and 1440px, and no runtime errors for admin, partner or member. At 1024px the Timesheets, Payments and Monthly close tables scroll inside their frame.
