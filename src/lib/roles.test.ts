import { describe, expect, it } from "vitest";
import {
  canAccessPartnerTier,
  isAdminRoleName,
  isPartnerRoleName,
} from "@/lib/session";
import { can } from "@/lib/permissions";
import { intendedTriadRole } from "@/lib/airtable";

describe("admin-panel access by role", () => {
  it("grants access to Admin and to the legacy admin roles (transition)", () => {
    for (const r of [
      "Admin",
      "Managing Partner",
      "Operating Partner",
      "Associate Partner",
      "Network Operations",
    ]) {
      expect(isAdminRoleName(r)).toBe(true);
    }
  });

  it("denies Partner, Member, legacy non-admin, unassigned and unknown", () => {
    for (const r of ["Partner", "Member", "Network Expert", "Support", "", "nope"]) {
      expect(isAdminRoleName(r)).toBe(false);
    }
    expect(isAdminRoleName(null)).toBe(false);
    expect(isAdminRoleName(undefined)).toBe(false);
  });
});

describe("partner-tier access", () => {
  it("is open to Admin and Partner (and legacy admin roles)", () => {
    for (const r of ["Admin", "Partner", "Managing Partner", "Network Operations"]) {
      expect(canAccessPartnerTier(r)).toBe(true);
    }
  });
  it("is closed to Member and everyone else", () => {
    for (const r of ["Member", "Network Expert", "Support", "", "nope"]) {
      expect(canAccessPartnerTier(r)).toBe(false);
    }
  });
  it("isPartnerRoleName matches only Partner", () => {
    expect(isPartnerRoleName("Partner")).toBe(true);
    expect(isPartnerRoleName("Admin")).toBe(false);
    expect(isPartnerRoleName("Member")).toBe(false);
    expect(isPartnerRoleName("")).toBe(false);
  });
});

describe("can() permission resolution", () => {
  it("Admin (and legacy admin roles) get every page", () => {
    for (const r of ["Admin", "Managing Partner", "Operating Partner"]) {
      expect(can(r, "payments", "edit")).toBe(true);
      expect(can(r, "settings", "edit")).toBe(true);
    }
  });

  it("Partner and Member get nothing in the admin panel", () => {
    for (const r of ["Partner", "Member", "Network Expert", "Support", ""]) {
      expect(can(r, "payments", "view")).toBe(false);
      expect(can(r, "members", "view")).toBe(false);
      expect(can(r, "settings", "view")).toBe(false);
    }
  });
});

describe("intendedTriadRole from member code", () => {
  it("maps the admin codes to Admin", () => {
    for (const c of ["BOUTH1", "BOUPA1", "NOUTA1", "MARHE1"]) {
      expect(intendedTriadRole(c)).toBe("Admin");
    }
  });
  it("maps the partner codes to Partner", () => {
    for (const c of ["OUGRA1", "CUBJE1", "EICGA1", "DIBLI1"]) {
      expect(intendedTriadRole(c)).toBe("Partner");
    }
  });
  it("maps everyone else to Member and is case-insensitive", () => {
    expect(intendedTriadRole("ZZZXX9")).toBe("Member");
    expect(intendedTriadRole("")).toBe("Member");
    expect(intendedTriadRole("bouth1")).toBe("Admin");
  });
});
