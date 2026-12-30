import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Every admin page and admin API must check who is asking, on the server, by
// itself. The middleware and the admin layout check too, but neither is enough
// alone: a layout does not run for an API, and a page that relies on another
// file's check stays open the day that file changes. This fails when someone
// adds a page or a route without one.

const APP = join(__dirname, "../app");
const files = (dir: string, name: string): string[] =>
  readdirSync(join(APP, dir), { recursive: true, encoding: "utf8" })
    .filter((f) => f === name || f.endsWith(`/${name}`))
    .map((f) => join(dir, f));
const read = (file: string) => readFileSync(join(APP, file), "utf8");

// Pages that only forward to another admin page and read nothing.
const FORWARDS = ["admin/network/page.tsx", "admin/payment-review/page.tsx", "admin/vendor-invoices/page.tsx"];

// The Partner workspace edits candidates and opportunities, so Partners may
// call these. Everything else under /api/admin is for admins only.
const PARTNER_APIS = [
  "api/admin/candidates/",
  "api/admin/opportunities/route.ts",
  "api/admin/opportunities/[id]/route.ts",
  "api/admin/members/suggest-code/",
  "api/admin/projects/next-code/",
];

const ADMIN_GUARD = /\b(requireAdminPage|requireAdminSession|requireAdminAction)\(/;

describe("admin areas are for admins only", () => {
  it.each([...files("admin", "page.tsx"), ...files("print", "page.tsx"), "admin/layout.tsx"])("%s", (file) => {
    const source = read(file);
    if (FORWARDS.includes(file)) {
      expect(source).toMatch(/redirect\("\/admin\//);
      expect(source).not.toMatch(/@\/lib\/airtable/);
      return;
    }
    expect(source).toMatch(ADMIN_GUARD);
  });

  it.each(files("api/admin", "route.ts"))("%s", (file) => {
    const partner = PARTNER_APIS.some((p) => file.startsWith(p));
    expect(read(file)).toMatch(partner ? /\b(requirePartnerTierSession|requireAdmin\w+)\(/ : ADMIN_GUARD);
    if (!partner) expect(read(file)).not.toMatch(/requirePartnerTierSession\(/);
  });
});
