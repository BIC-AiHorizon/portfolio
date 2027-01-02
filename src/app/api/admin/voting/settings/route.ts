import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";
import { normalizeAllowedIpEntry, parseAllowedIps } from "@/lib/voting";

const settingsSchema = z.object({
  isOpen: z.boolean(),
  endsAt: z.string().trim().nullish(),
  networkLockEnabled: z.boolean(),
  allowedIps: z.array(z.string()).optional().default([]),
  locationLockEnabled: z.boolean(),
  venueLabel: z.string().max(120).nullish(),
  venueLatitude: z.number().finite().min(-90).max(90).nullish(),
  venueLongitude: z.number().finite().min(-180).max(180).nullish(),
  venueRadiusMeters: z.number().int().min(10).max(50_000),
});

export async function PUT(req: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ message: "Invalid request body." }, { status: 400 });
    }

    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            "Check the voting settings: coordinates must be valid and the radius must be between 10 m and 50 km.",
        },
        { status: 400 }
      );
    }

    const {
      isOpen,
      endsAt: rawEndsAt,
      networkLockEnabled,
      locationLockEnabled,
      venueLabel,
      venueLatitude,
      venueLongitude,
      venueRadiusMeters,
    } = parsed.data;

    let endsAt: Date | null | undefined;
    if (rawEndsAt === undefined) {
      endsAt = undefined;
    } else if (!rawEndsAt) {
      endsAt = null;
    } else {
      const parsedEndsAt = new Date(rawEndsAt);
      if (Number.isNaN(parsedEndsAt.getTime())) {
        return NextResponse.json(
          { message: "The voting deadline is not a valid date and time." },
          { status: 400 }
        );
      }
      endsAt = parsedEndsAt;
    }

    const invalidIp = parsed.data.allowedIps
      .map((entry) => entry.trim())
      .find((entry) => entry && normalizeAllowedIpEntry(entry) === null);
    if (invalidIp) {
      return NextResponse.json(
        {
          message: `"${invalidIp}" is not a valid IP address or CIDR range.`,
        },
        { status: 400 }
      );
    }

    const allowedIps = parseAllowedIps(parsed.data.allowedIps);

    if (networkLockEnabled && allowedIps.length === 0) {
      return NextResponse.json(
        {
          message:
            "Add at least one allowed public IP or CIDR range, or turn off the network lock.",
        },
        { status: 400 }
      );
    }

    if (
      locationLockEnabled &&
      (typeof venueLatitude !== "number" || typeof venueLongitude !== "number")
    ) {
      return NextResponse.json(
        { message: "Set the venue latitude and longitude, or turn off the location lock." },
        { status: 400 }
      );
    }

    const sharedData = {
      isOpen,
      ...(endsAt !== undefined ? { endsAt } : {}),
      networkLockEnabled,
      allowedIps,
      locationLockEnabled,
      venueLabel: venueLabel?.trim() || null,
      venueLatitude: venueLatitude ?? null,
      venueLongitude: venueLongitude ?? null,
      venueRadiusMeters,
    };

    await prisma.votingSettings.upsert({
      where: { id: "default" },
      create: { id: "default", ...sharedData },
      update: sharedData,
    });

    return NextResponse.json({ success: true, settings: sharedData });
  } catch (error) {
    console.error("Update voting settings error:", error);
    return NextResponse.json({ message: "Could not save voting settings." }, { status: 500 });
  }
}
