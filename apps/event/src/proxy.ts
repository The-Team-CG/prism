import { NextResponse, type NextRequest } from "next/server";
import { PRISM_SESSION_COOKIE_NAMES, isPrismSessionCookieActive } from "@prism/types";

export function proxy(request: NextRequest) {
  if (isPrismSessionCookieActive(request.cookies.get(PRISM_SESSION_COOKIE_NAMES.event)?.value, new Date())) {
    return NextResponse.next();
  }
  const signIn = request.nextUrl.clone();
  signIn.pathname = "/sign-in";
  signIn.search = "";
  signIn.searchParams.set("next", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/dashboard/:path*", "/coordinator/:path*"],
};
