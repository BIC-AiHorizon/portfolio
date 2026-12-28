import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getVotingSettings, sha256Hex } from "@/lib/voting-server";
import {
  VOTING_DEVICE_COOKIE,
  describeRadius,
  haversineDistanceMeters,
  isSsidAllowed,
  isValidDeviceToken,
  normalizeSsid,
} from "@/lib/voting";

const DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

const voteSchema = z.object({
  wifiSsid: z.string().trim().max(64).nullish(),
  latitude: z.number().finite().min(-90).max(90).nullish(),
  longitude: z.number().finite().min(-180).max(180).nullish(),
  accuracy: z.number().finite().min(0).max(10_000_000).nullish(),
});

function withNoStore(body: unknown, status: number) {
  return NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const rawToken = req.cookies.get(VOTING_DEVICE_COOKIE)?.value;
    const token = isValidDeviceToken(rawToken) ? rawToken : crypto.randomUUID();
    const isNewDevice = token !== rawToken;
    const deviceHash = await sha256Hex(token);

    const respond = (body: unknown, status = 200) => {
      const res = withNoStore(body, status);
      if (isNewDevice) {
        res.cookies.set({
          name: VOTING_DEVICE_COOKIE,
          value: token,
          httpOnly: true,
          sameSite: "lax",
          secure: process.env.NODE_ENV === "production",
          path: "/",
          maxAge: DEVICE_COOKIE_MAX_AGE,
        });
      }
      return res;
    };

    let rawBody: unknown = {};
    try {
      rawBody = await req.json();
    } catch {
      return respond(
        { code: "INVALID_INPUT", message: "Invalid voting request." },
        400
      );
    }

    const parsed = voteSchema.safeParse(rawBody);
    if (!parsed.success) {
      return respond(
        { code: "INVALID_INPUT", message: "Invalid voting details." },
        400
      );
    }

    const { id: teamId } = await params;
    if (!teamId) {
      return respond(
        { code: "TEAM_NOT_FOUND", message: "This team could not be found." },
        404
      );
    }

    const [settings, team, existingVote] = await Promise.all([
      getVotingSettings(),
      prisma.team.findUnique({
        where: { id: teamId },
        select: { id: true, name: true },
      }),
      prisma.vote.findUnique({
        where: { teamId_deviceHash: { teamId, deviceHash } },
        select: { id: true },
      }),
    ]);

    if (!team) {
      return respond(
        { code: "TEAM_NOT_FOUND", message: "This team could not be found." },
        404
      );
    }

    if (!settings.isOpen) {
      return respond(
        {
          code: "VOTING_CLOSED",
          message: "Voting is currently closed for this hackathon.",
        },
        403
      );
    }

    if (existingVote) {
      return respond(
        {
          code: "ALREADY_VOTED",
          message: `This device has already voted for ${team.name}.`,
          hasVoted: true,
        },
        409
      );
    }

    let wifiSsid: string | null = null;
    if (settings.wifiLockEnabled) {
      if (settings.allowedSsids.length === 0) {
        return respond(
          {
            code: "WIFI_NOT_CONFIGURED",
            message:
              "Venue Wi-Fi voting is not configured yet. Please contact the event organizer.",
          },
          403
        );
      }

      const submittedSsid = parsed.data.wifiSsid?.trim() ?? "";
      if (!normalizeSsid(submittedSsid)) {
        return respond(
          {
            code: "WIFI_REQUIRED",
            message:
              "Connect to the venue Wi-Fi and enter its network name to vote.",
          },
          403
        );
      }

      if (!isSsidAllowed(submittedSsid, settings.allowedSsids)) {
        return respond(
          {
            code: "WIFI_REJECTED",
            message:
              "That Wi-Fi network is not allowed for voting. Connect to the venue Wi-Fi and check the network name in your device settings.",
          },
          403
        );
      }

      wifiSsid = submittedSsid.replace(/\s+/g, " ");
    }

    let distanceMeters: number | null = null;
    let accuracyMeters: number | null = null;

    if (settings.locationLockEnabled) {
      if (settings.venueLatitude === null || settings.venueLongitude === null) {
        return respond(
          {
            code: "LOCATION_NOT_CONFIGURED",
            message:
              "Venue location voting is not configured yet. Please contact the event organizer.",
          },
          403
        );
      }

      const { latitude, longitude, accuracy } = parsed.data;
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        return respond(
          {
            code: "LOCATION_REQUIRED",
            message:
              "Allow location access so we can confirm you are at the venue, then try again.",
          },
          403
        );
      }

      distanceMeters = haversineDistanceMeters(
        latitude,
        longitude,
        settings.venueLatitude,
        settings.venueLongitude
      );

      if (distanceMeters > settings.venueRadiusMeters) {
        const venueName = settings.venueLabel?.trim() || "the venue";
        return respond(
          {
            code: "LOCATION_OUTSIDE",
            message: `You are about ${Math.round(distanceMeters)} m from ${venueName}. Voting is limited to ${describeRadius(
              settings.venueRadiusMeters
            )} around the venue.`,
          },
          403
        );
      }

      if (typeof accuracy === "number") {
        accuracyMeters = Math.min(Math.round(accuracy * 10) / 10, 100_000);
      }
    }

    try {
      await prisma.vote.create({
        data: {
          teamId: team.id,
          deviceHash,
          wifiSsid,
          distanceMeters:
            distanceMeters === null ? null : Math.round(distanceMeters * 10) / 10,
          accuracyMeters,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        return respond(
          {
            code: "ALREADY_VOTED",
            message: `This device has already voted for ${team.name}.`,
            hasVoted: true,
          },
          409
        );
      }
      throw error;
    }

    const voteCount = await prisma.vote.count({ where: { teamId: team.id } });

    return respond(
      {
        success: true,
        teamId: team.id,
        voteCount,
        hasVoted: true,
      },
      201
    );
  } catch (error) {
    console.error("Vote error:", error);
    return withNoStore(
      {
        code: "SERVER_ERROR",
        message: "We could not record your vote. Please try again.",
      },
      500
    );
  }
}
