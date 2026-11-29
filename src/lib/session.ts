// Client-safe session shape + pure helpers. Keep this file free of any
// server-only imports (next/headers, Airtable SDK, Node APIs) so client
// components can import it.

export type SessionPayload = {
  sub: string; // Network Members record ID
  memberCode: string;
  email: string;
  fullName: string;
  role: string; // a partner/ops role gates admin UI; expert/support/empty = member
  photoUrl?: string | null; // optional Airtable photo URL for the header avatar
};

// The member-role model is a simple triad: Admin / Partner / Member.
//   - Admin   → the admin panel + everything.
//   - Partner → the partner tier (Home, Projects, Partner, Tasks, Profile).
//   - Member  → Home + Projects only.
// The legacy partner/ops role names are still ACCEPTED as admin here so that
// existing admins (and not-yet-migrated records / live cookies) never lock out
// during the migration to the new model. They are intentionally NOT in
// MEMBER_ROLES, so they can't be picked for a new/edited member.
// Kept inline (not imported from airtable) so this stays client-safe; mirrors
// ADMIN_ROLES in src/lib/airtable.ts.
export const ADMIN_ACCESS_ROLES = [
  "Admin",
  // Legacy admin-tier roles, accepted for access only during/after migration.
  "Managing Partner",
  "Operating Partner",
  "Associate Partner",
  "Network Operations",
] as const;

export function isAdminRoleName(role: string | null | undefined): boolean {
  return !!role && (ADMIN_ACCESS_ROLES as readonly string[]).includes(role);
}

export function isAdmin(session: SessionPayload | null | undefined): boolean {
  return !!session && isAdminRoleName(session.role);
}

// The "Partner" tier role. Partners get the partner areas but NOT the admin
// panel.
export function isPartnerRoleName(role: string | null | undefined): boolean {
  return role === "Partner";
}

// Who may reach the partner-tier areas — the Partner page, Tasks and Profile.
// Admins always qualify; Members never do.
export function canAccessPartnerTier(role: string | null | undefined): boolean {
  return isAdminRoleName(role) || isPartnerRoleName(role);
}

export function canAccessPartnerTierSession(session: SessionPayload | null | undefined): boolean {
  return !!session && canAccessPartnerTier(session.role);
}
