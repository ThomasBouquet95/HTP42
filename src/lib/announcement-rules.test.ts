import { describe, expect, it } from "vitest";
import { announcementState, liveAnnouncements, type Announcement } from "./announcement-rules";

const a = (over: Partial<Announcement>): Announcement => ({
  id: "x", title: "t", body: "", published: true, expiresOn: "", createdAt: "2026-12-01T10:00:00.000Z", createdBy: "", ...over,
});

describe("announcements", () => {
  it("shows a published announcement up to and including its last day", () => {
    expect(announcementState(a({ expiresOn: "2026-12-30" }), "2026-12-30")).toBe("live");
    expect(announcementState(a({ expiresOn: "2026-12-30" }), "2026-12-31")).toBe("expired");
    expect(announcementState(a({}), "2030-01-01")).toBe("live");
    expect(announcementState(a({ published: false }), "2026-12-30")).toBe("hidden");
  });

  it("lists the live ones newest first and keeps the home page short", () => {
    const all = [
      a({ id: "old", createdAt: "2026-11-01T10:00:00.000Z" }),
      a({ id: "new", createdAt: "2026-12-20T10:00:00.000Z" }),
      a({ id: "hidden", published: false, createdAt: "2026-12-25T10:00:00.000Z" }),
      a({ id: "gone", expiresOn: "2026-12-01", createdAt: "2026-12-26T10:00:00.000Z" }),
      ...Array.from({ length: 6 }, (_, i) => a({ id: `m${i}`, createdAt: `2026-12-1${i}T10:00:00.000Z` })),
    ];
    const live = liveAnnouncements(all, "2026-12-30");
    expect(live[0].id).toBe("new");
    expect(live).toHaveLength(5);
    expect(live.some((x) => x.id === "hidden" || x.id === "gone" || x.id === "old")).toBe(false);
  });
});
