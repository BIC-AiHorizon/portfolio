import { NextResponse, type NextRequest } from "next/server";
import {
  VOTING_DEVICE_COOKIE,
  VOTING_DEVICE_COOKIE_MAX_AGE,
  isValidDeviceToken,
  shouldUseSecureCookies,
} from "@/lib/voting";

/**
 * Ensure every visitor gets one stable device cookie before the voting UI
 * hydrates. Without this, multiple tabs opened at once could each start
 * without a cookie and receive different device identities.
 */
export function proxy(request: NextRequest) {
  const existingToken = request.cookies.get(VOTING_DEVICE_COOKIE)?.value;
  if (isValidDeviceToken(existingToken)) {
    return NextResponse.next();
  }

  const response = NextResponse.next();
  response.cookies.set({
    name: VOTING_DEVICE_COOKIE,
    value: crypto.randomUUID(),
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookies(request.headers, request.nextUrl.protocol),
    path: "/",
    maxAge: VOTING_DEVICE_COOKIE_MAX_AGE,
  });
  return response;
}

export const config = {
  matcher: ["/vote", "/vote/:path*"],
};
