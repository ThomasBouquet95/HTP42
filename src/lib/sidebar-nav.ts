import { getRolePermissions } from "./airtable";
import { can } from "./permissions";

// The admin area of the sidebar: five task-oriented sections (was eight thin
// categories). `key` on each page is its permission key in lib/permissions, so
// a role only ever sees what it may view. Labels say what the page IS — the two
// former "Cockpit" entries are disambiguated.
export type SidebarNavPage = { key: string; href: string; label: string };
export type SidebarNavCategory = {
  key: string;
  label: string;
  // Collapsed until the user opens it (or lands inside it).
  quiet?: boolean;
  pages: SidebarNavPage[];
};

const SECTIONS: SidebarNavCategory[] = [
  {
    key: "people",
    label: "People",
    pages: [
      { key: "members", href: "/admin/members", label: "Members" },
      { key: "candidates", href: "/admin/candidates", label: "Candidates" },
      { key: "memberreviews", href: "/admin/member-reviews", label: "Client reviews" },
    ],
  },
  {
    key: "delivery",
    label: "Clients & projects",
    pages: [
      { key: "clients", href: "/admin/clients", label: "Clients" },
      { key: "opportunities", href: "/admin/opportunities", label: "Opportunities" },
      { key: "projects", href: "/admin/projects", label: "Projects" },
      { key: "staffing", href: "/admin/staffing", label: "Staffing" },
      { key: "timesheets", href: "/admin/timesheets", label: "Timesheets" },
      { key: "surveys", href: "/admin/surveys", label: "Client feedback" },
    ],
  },
  {
    key: "finance",
    label: "Finance",
    pages: [
      { key: "cockpit", href: "/admin/cockpit", label: "Overview" },
      { key: "payments", href: "/admin/payments", label: "Payments" },
      { key: "invoices", href: "/admin/invoices", label: "Invoices" },
      { key: "closing", href: "/admin/closing", label: "Monthly close" },
      { key: "bank", href: "/admin/qonto", label: "Bank" },
      { key: "reconciliation", href: "/admin/reconciliation", label: "Reconciliation" },
      { key: "retribution", href: "/admin/retribution", label: "Retribution" },
    ],
  },
  {
    key: "legal",
    label: "Legal & documents",
    quiet: true,
    pages: [
      { key: "legalcockpit", href: "/admin/legal", label: "Overview" },
      { key: "contracts", href: "/admin/contracts", label: "Contracts" },
      { key: "documents", href: "/admin/documents", label: "Document search" },
    ],
  },
  {
    key: "settings",
    label: "Settings",
    quiet: true,
    pages: [
      { key: "settings", href: "/admin/roles", label: "Roles & access" },
      { key: "emails", href: "/admin/emails", label: "Emails" },
      { key: "crons", href: "/admin/crons", label: "Scheduled jobs" },
      { key: "signins", href: "/admin/sign-ins", label: "App activity" },
      { key: "documentation", href: "/admin/docs", label: "Documentation" },
    ],
  },
];

// Permission-filtered sections for the given session, as serializable data.
export async function getAdminNavCategories(
  session: { role?: string } | null | undefined,
): Promise<SidebarNavCategory[]> {
  const role = session?.role ?? "";
  const stored = await getRolePermissions();
  return SECTIONS.map((s) => ({
    ...s,
    pages: s.pages.filter((p) => can(role, p.key, "view", stored)),
  })).filter((s) => s.pages.length > 0);
}
