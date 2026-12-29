import { NextRequest, NextResponse } from "next/server";
import { getPublicVotingState, hashDeviceToken } from "@/lib/voting-server";
import {
  VOTING_DEVICE_COOKIE,
  VOTING_DEVICE_COOKIE_MAX_AGE,
  isValidDeviceToken,
  shouldUseSecureCookies,
} from "@/lib/voting";

export async function GET(req: NextRequest) {
  try {
    const existingToken = req.cookies.get(VOTING_DEVICE_COOKIE)?.value;
    const token = isValidDeviceToken(existingToken) ? existingToken : crypto.randomUUID();
    const isNewDevice = token !== existingToken;

    const deviceHash = await hashDeviceToken(token);
    const state = await getPublicVotingState(deviceHash);

    const res = NextResponse.json(state, {
      headers: { "Cache-Control": "no-store" },
    });

    if (isNewDevice) {
      res.cookies.set({
        name: VOTING_DEVICE_COOKIE,
        value: token,
        httpOnly: true,
        sameSite: "lax",
        secure: shouldUseSecureCookies(req.headers, req.nextUrl.protocol),
        path: "/",
        maxAge: VOTING_DEVICE_COOKIE_MAX_AGE,
      });
    }

    return res;
  } catch (error) {
    console.error("Voting status error:", error);
    return NextResponse.json(
      { message: "Unable to load voting status right now." },
      { status: 500 }
    );
  }
}
