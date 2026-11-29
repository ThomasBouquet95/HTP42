import { cache } from "react";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { env } from "./env";
import { findActiveMemberByEmail, getRolePermissions, type MemberRecord } from "./airtable";
import { canAccessPartnerTier, isAdmin, isAdminRoleName, type SessionPayload } from "./session";
import { ADMIN_PAGES, can, type AdminAction } from "./permissions";

const SESSION_COOKIE = "htp42_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days
const OAUTH_STATE_TTL_SECONDS = 60 * 10; // 10 minutes

const secret = () => new TextEncoder().encode(env.authSecret);

export { isAdmin };
export type { SessionPayload };

async function sign(payload: object, ttlSeconds: number): Promise<string> {
  return await new SignJWT(payload as Record<string, unknown>)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(Math.floor(Date.now() / 1000) + ttlSeconds)
    .sign(secret());
}

async function verify<T>(token: string): Promise<T | null> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return payload as T;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// OAuth / OIDC state token (carries CSRF state + PKCE verifier + returnTo)
// ---------------------------------------------------------------------------

export type OAuthStatePayload = {
  kind: "oauth";
  state: string;
  verifier: string;
  returnTo?: string;
};

export async function createOAuthStateToken(
  payload: Omit<OAuthStatePayload, "kind">,
): Promise<string> {
  return sign({ kind: "oauth", ...payload } satisfies OAuthStatePayload, OAUTH_STATE_TTL_SECONDS);
}

export async function verifyOAuthStateToken(token: string): Promise<OAuthStatePayload | null> {
  const payload = await verify<OAuthStatePayload & { kind?: string }>(token);
  if (!payload || payload.kind !== "oauth" || !payload.state || !payload.verifier) return null;
  return {
    kind: "oauth",
    state: payload.state,
    verifier: payload.verifier,
    returnTo: typeof payload.returnTo === "string" ? payload.returnTo : undefined,
  };
}

// ---------------------------------------------------------------------------
// Session cookie (set after a successful SSO callback)
// ---------------------------------------------------------------------------

export async function startSession(member: MemberRecord): Promise<void> {
  const token = await sign(
    {
      sub: member.id,
      memberCode: member.memberCode,
      email: member.email,
      fullName: member.fullName,
      role: member.role || "",
      photoUrl: member.photo?.url ?? null,
    } satisfies SessionPayload,
    SESSION_TTL_SECONDS,
  );
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

// Live access check. A signed cookie lasts 7 days, so on its own it would keep
// working after a member is deactivated or demoted. Every session read
// therefore confirms the member is still active and takes the role from the
// live record. The answer is remembered per server instance for a short time,
// so this costs at most one small Airtable read per user per 30 seconds rather
// than one per request.
type LiveAccess = { active: boolean; role: string; photoUrl: string | null };
const LIVE_ACCESS_TTL_MS = 30_000;
const liveAccessCache = new Map<string, { at: number; value: LiveAccess }>();

// Returns null only when the lookup failed and nothing is remembered.
async function liveAccess(email: string): Promise<LiveAccess | null> {
  const key = email.trim().toLowerCase();
  if (!key) return null;
  const hit = liveAccessCache.get(key);
  if (hit && Date.now() - hit.at < LIVE_ACCESS_TTL_MS) return hit.value;
  try {
    const member = await findActiveMemberByEmail(key);
    const value: LiveAccess = {
      active: !!member,
      role: member?.role || "",
      photoUrl: member?.photo?.thumbUrl ?? member?.photo?.url ?? null,
    };
    liveAccessCache.set(key, { at: Date.now(), value });
    return value;
  } catch (e) {
    console.error("live access check failed:", e);
    return hit?.value ?? null;
  }
}

// The signed-in member's current photo for the sidebar, from the same
// remembered lookup (so the sidebar adds no read of its own).
export async function livePhotoUrl(email: string): Promise<string | null> {
  return (await liveAccess(email))?.photoUrl ?? null;
}

// Call after changing a member's role or status so the change applies on the
// next request instead of after the short cache window.
export function invalidateLiveAccess(): void {
  liveAccessCache.clear();
}

// cache(): layouts, pages and guards all read the session during one request;
// they share a single verification.
export const getSession = cache(async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const payload = await verify<SessionPayload>(token);
  if (!payload?.memberCode || !payload.sub) return null;
  // Older sessions (pre-role) won't have role set. Treat as empty string.
  const session = { ...payload, role: payload.role ?? "" };
  if (!session.email) return session;
  const live = await liveAccess(session.email);
  // Lookup unavailable and nothing remembered: keep the signed claims so an
  // Airtable blip doesn't sign everyone out. Admin and partner gates below
  // still refuse in that case.
  if (!live) return session;
  if (!live.active) return null;
  return { ...session, role: live.role };
});

// Server-side admin re-verification: trust the JWT claim AND also re-check the
// live Airtable role so a demoted member loses access even before their
// cookie expires. Callers get null if the session isn't admin or has lapsed.
export async function requireAdminSession(): Promise<SessionPayload | null> {
  const session = await getSession();
  if (!session?.email) return null;
  // getSession already carries the live role; insist that the live check
  // actually answered, so admin access fails closed when it could not.
  const live = await liveAccess(session.email);
  if (!live?.active || !isAdminRoleName(live.role)) return null;
  return { ...session, role: live.role };
}

// Partner-tier gate for the Partner workspace's data routes (candidates,
// opportunities) and pages. Returns the session if the caller is Admin or
// Partner on the live record, else null. Admins qualify (they're partner-tier
// too).
export async function requirePartnerTierSession(): Promise<SessionPayload | null> {
  const session = await getSession();
  if (!session?.email) return null;
  const live = await liveAccess(session.email);
  if (!live?.active || !canAccessPartnerTier(live.role)) return null;
  return { ...session, role: live.role };
}

// Page-level admin gate: admin session AND the live role has `view` on the
// given admin page. Returns the session + whether the role may edit that page,
// or null (caller should redirect). Use in every admin page/route.
export async function requireAdminPage(
  pageKey: string,
): Promise<{ session: SessionPayload; canEdit: boolean } | null> {
  const session = await requireAdminSession();
  if (!session) return null;
  const stored = await getRolePermissions();
  if (!can(session.role, pageKey, "view", stored)) return null;
  return { session, canEdit: can(session.role, pageKey, "edit", stored) };
}

// Convenience for API mutation routes: returns the session only if the role
// may `edit` (or `view`) the page, else null.
export async function requireAdminAction(
  pageKey: string,
  action: AdminAction,
): Promise<SessionPayload | null> {
  const session = await requireAdminSession();
  if (!session) return null;
  const stored = await getRolePermissions();
  return can(session.role, pageKey, action, stored) ? session : null;
}

// True when the user genuinely has the admin panel available: an admin role
// AND at least one admin page they may view. A role that's admin-typed but has
// every page revoked doesn't "qualify" — used to hide the Admin nav + the
// report/suggest button for them (mirrors what the /admin landing allows).
export async function canAccessAdminPanel(
  session: SessionPayload | null | undefined,
): Promise<boolean> {
  if (!session || !isAdminRoleName(session.role)) return false;
  const stored = await getRolePermissions();
  return ADMIN_PAGES.some((p) => can(session.role, p.key, "view", stored));
}

export async function requireSession(): Promise<SessionPayload> {
  const session = await getSession();
  if (!session) throw new Error("UNAUTHENTICATED");
  return session;
}

// Re-check that the email still matches an active member before granting access.
export async function revalidateMember(email: string): Promise<MemberRecord | null> {
  return findActiveMemberByEmail(email);
}
