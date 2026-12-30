// Announcements from the HTP42 team to the whole network ("Looking for a CDISC
// expert from March"), shown on everyone's home page. Client-safe: types and
// the rules that decide what is on show. The store is announcements.ts.

export type Announcement = {
  id: string;
  title: string;
  body: string;
  // Hidden announcements stay in the admin list but are not shown to anyone.
  published: boolean;
  // Last day the announcement is shown (yyyy-mm-dd), or "" for no end date.
  expiresOn: string;
  createdAt: string; // ISO timestamp
  createdBy: string;
};

export const MAX_ANNOUNCEMENT_TITLE = 120;
export const MAX_ANNOUNCEMENT_BODY = 2000;
// The home page stays short: the newest few, the rest are not shown.
export const MAX_ANNOUNCEMENTS_ON_HOME = 5;

export type AnnouncementState = "live" | "hidden" | "expired";

export function announcementState(a: Pick<Announcement, "published" | "expiresOn">, today: string): AnnouncementState {
  if (!a.published) return "hidden";
  if (a.expiresOn && a.expiresOn < today) return "expired";
  return "live";
}

// What the home page shows: published and not past its last day, newest first.
export function liveAnnouncements(all: Announcement[], today: string): Announcement[] {
  return all
    .filter((a) => announcementState(a, today) === "live")
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, MAX_ANNOUNCEMENTS_ON_HOME);
}
