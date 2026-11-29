import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";
import { canAccessPartnerTier, isAdminRoleName } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/auth/signin", "/api/auth/callback"];
const ADMIN_PATH_PREFIXES = ["/admin", "/print", "/api/admin", "/api/support-tickets"];
// Partner-tier areas: the Partner page, Tasks, Profile and Chat (+ their APIs).
// Open to Admin and Partner; Members (Home + Projects only) are kept out.
const PARTNER_PATH_PREFIXES = [
  "/partner",
  "/tasks",
  "/profile",
  "/chat",
  "/api/tasks",
  "/api/profile",
  "/api/chat",
];
// Admin API subtrees the Partner workspace needs (candidates + opportunities
// editing). Partner-tier is allowed through to these; the routes themselves
// re-gate with requirePartnerTierSession. Everything else under /api/admin
// stays admin-only.
const PARTNER_ADMIN_API_PREFIXES = [
  "/api/admin/candidates",
  "/api/admin/opportunities",
  // Read-only code generators the onboard / convert flows call.
  "/api/admin/members/suggest-code",
  "/api/admin/projects/next-code",
];

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
function isAdminPath(pathname: string): boolean {
  return matchesPrefix(pathname, ADMIN_PATH_PREFIXES);
}
function isPartnerTierPath(pathname: string): boolean {
  return matchesPrefix(pathname, PARTNER_PATH_PREFIXES);
}

function rejectApiOrRedirectLogin(req: NextRequest, status: 403 | "login" = "login") {
  if (req.nextUrl.pathname.startsWith("/api/") || status === 403) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  return NextResponse.redirect(url);
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }
  // Vercel cron (and manual "Run") authenticate with the CRON_SECRET bearer, not
  // a session cookie. Let those through here — the /api/admin cron routes
  // re-verify the secret themselves, and every other admin route still enforces
  // its own session/permission guard, so this bypass grants nothing extra.
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && req.headers.get("authorization") === `Bearer ${cronSecret}`) {
    return NextResponse.next();
  }
  const token = req.cookies.get("htp42_session")?.value;
  if (!token) return rejectApiOrRedirectLogin(req);

  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    // Fail closed on every protected path if the secret is missing at runtime.
    return rejectApiOrRedirectLogin(req);
  }

  let role = "";
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
      algorithms: ["HS256"],
    });
    role = typeof (payload as { role?: unknown }).role === "string"
      ? ((payload as { role?: string }).role ?? "")
      : "";
  } catch {
    return rejectApiOrRedirectLogin(req);
  }

  // Partner workspace data APIs (candidates/opportunities): let the partner tier
  // through the admin gate; the route re-verifies with requirePartnerTierSession.
  const partnerAdminApi =
    matchesPrefix(pathname, PARTNER_ADMIN_API_PREFIXES) && canAccessPartnerTier(role);

  if (isAdminPath(pathname) && !isAdminRoleName(role) && !partnerAdminApi) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  // Partner-tier areas (Partner page, Tasks, Profile): Members are redirected
  // to Home (or 403 for their APIs).
  if (isPartnerTierPath(pathname) && !canAccessPartnerTier(role)) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const url = req.nextUrl.clone();
    url.pathname = "/dashboard";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/timesheets/:path*",
    "/summary/:path*",
    "/profile/:path*",
    "/tasks/:path*",
    "/partner/:path*",
    "/admin/:path*",
    "/chat/:path*",
    "/print/:path*",
    "/api/staffings/:path*",
    "/api/timesheets/:path*",
    "/api/profile/:path*",
    "/api/tasks/:path*",
    "/api/admin/:path*",
    // Every other signed-in API. Each route checks the session itself; listing
    // them here means a request without a valid cookie never reaches the code.
    "/api/chat/:path*",
    "/api/invoices/:path*",
    "/api/members/:path*",
    "/api/projects/:path*",
    "/api/founder-earnings/:path*",
    "/api/fx-rate/:path*",
    "/api/support-tickets/:path*",
  ],
};
