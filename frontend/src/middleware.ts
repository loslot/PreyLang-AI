import { NextResponse, type NextRequest } from "next/server";

/**
 * Page guard, checked on the server for every private page using the matching role session.
 * The API checks the role again on every call; this only decides which page to show.
 */
const API = (process.env.API_PROXY_TARGET || "http://localhost:8002").replace(/\/$/, "");

interface Me {
  role: "MANAGER" | "USER";
  home: string;
  /** false = made by Google sign-in, no password created yet. */
  password_set?: boolean;
}

async function whoAmI(req: NextRequest, scope: "admin" | "user"): Promise<Me | null> {
  const cookie = req.headers.get("cookie");
  const sessionCookie = scope === "admin" ? "pl_admin_session=" : "pl_user_session=";
  if (!cookie || !cookie.includes(sessionCookie)) return null;
  try {
    const res = await fetch(`${API}/api/v1/auth/me`, { headers: { cookie, "X-Auth-Scope": scope }, cache: "no-store" });
    if (!res.ok) return null;
    const me = (await res.json()) as Me;
    if ((scope === "admin" && me.role !== "MANAGER") || (scope === "user" && me.role !== "USER")) return null;
    return me;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const adminLogin = pathname === "/admin/login";
  const userLogin = pathname === "/login" || pathname === "/register";
  const scope = pathname.startsWith("/admin") ? "admin" : "user";
  const me = await whoAmI(req, scope);

  if (adminLogin || userLogin) {
    return me ? NextResponse.redirect(new URL(scope === "admin" ? "/admin/dashboard" : "/dashboard", req.url)) : NextResponse.next();
  }

  // Google accounts create a password once, before the dashboard opens.
  const needsPassword = me?.role === "USER" && me.password_set === false;
  if (pathname === "/set-password") {
    if (needsPassword) return NextResponse.next();
    return NextResponse.redirect(new URL(me ? "/dashboard" : "/login", req.url));
  }

  const wantsAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const wantsUser = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  if (!wantsAdmin && !wantsUser) return NextResponse.next();

  if (!me) {
    const login = new URL(wantsAdmin ? "/admin/login" : "/login", req.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  if (wantsAdmin && me.role !== "MANAGER") {
    return NextResponse.redirect(new URL("/admin/login", req.url));
  }
  if (wantsUser && me.role !== "USER") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  if (needsPassword) return NextResponse.redirect(new URL("/set-password", req.url));
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/admin/:path*", "/admin", "/dashboard/:path*", "/dashboard", "/login", "/register", "/set-password"],
};
