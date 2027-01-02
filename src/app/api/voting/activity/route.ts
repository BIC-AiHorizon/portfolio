import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getVotingSettings, hashDeviceToken } from "@/lib/voting-server";
import { VOTING_DEVICE_COOKIE, isVotingOpen } from "@/lib/voting";

const activitySchema = z.object({
  type: z.literal("tab_switch"),
});

function withNoStore(body: unknown, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(req: NextRequest) {
  try {
    const rawToken = req.cookies.get(VOTING_DEVICE_COOKIE)?.value;
    const deviceHash = await hashDeviceToken(rawToken);
    if (!deviceHash) {
      return withNoStore(
        { message: "A valid voting device cookie is required." },
        400
      );
    }

    const settings = await getVotingSettings();
    if (!isVotingOpen(settings.isOpen, settings.endsAt)) {
      return withNoStore({ message: "Voting is closed." }, 403);
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return withNoStore({ message: "Invalid activity request." }, 400);
    }

    const parsed = activitySchema.safeParse(rawBody);
    if (!parsed.success) {
      return withNoStore({ message: "Invalid activity request." }, 400);
    }

    const now = new Date();
    await prisma.votingActivity.upsert({
      where: { deviceHash },
      create: {
        deviceHash,
        tabSwitchCount: 1,
        firstTabSwitchAt: now,
        lastTabSwitchAt: now,
      },
      update: {
        tabSwitchCount: { increment: 1 },
        lastTabSwitchAt: now,
      },
    });

    return withNoStore({ success: true });
  } catch (error) {
    console.error("Voting activity error:", error);
    return withNoStore(
      { message: "Could not record voting activity." },
      500
    );
  }
}
