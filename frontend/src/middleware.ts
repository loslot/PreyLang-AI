import { NextResponse, type NextRequest } from "next/server";

/**
 * Page guard, checked on the server for every /admin and /dashboard page:
 * asks the API who the session belongs to. No session -> /login. Wrong role -> own home.
 * The API checks the role again on every call; this only decides which page to show.
 */
const API = (process.env.API_PROXY_TARGET || "http://localhost:8002").replace(/\/$/, "");

interface Me {
  role: "MANAGER" | "USER";
  home: string;
}

async function whoAmI(req: NextRequest): Promise<Me | null> {
  const cookie = req.headers.get("cookie");
  if (!cookie || !cookie.includes("pl_session=")) return null;
  try {
    const res = await fetch(`${API}/api/v1/auth/me`, { headers: { cookie }, cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as Me;
  } catch {
    return null;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const me = await whoAmI(req);

  if (pathname === "/login" || pathname === "/register") {
    return me ? NextResponse.redirect(new URL(me.home, req.url)) : NextResponse.next();
  }

  const wantsAdmin = pathname === "/admin" || pathname.startsWith("/admin/");
  const wantsUser = pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  if (!wantsAdmin && !wantsUser) return NextResponse.next();

  if (!me) {
    const login = new URL("/login", req.url);
    login.searchParams.set("next", pathname + search);
    return NextResponse.redirect(login);
  }
  if (wantsAdmin && me.role !== "MANAGER") return NextResponse.redirect(new URL("/dashboard", req.url));
  if (wantsUser && me.role !== "USER") return NextResponse.redirect(new URL("/admin", req.url));
  const res = NextResponse.next();
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  matcher: ["/admin/:path*", "/admin", "/dashboard/:path*", "/dashboard", "/login", "/register"],
};
