import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getVotingSettings, sha256Hex } from "@/lib/voting-server";
import {
  VOTING_DEVICE_COOKIE,
  describeRadius,
  getClientIpFromHeaders,
  haversineDistanceMeters,
  isIpAllowed,
  isValidDeviceToken,
  isVotingOpen,
} from "@/lib/voting";

const voteSchema = z.object({
  projectBasisConfirmed: z.boolean().optional().default(false),
  changeVoteConfirmed: z.boolean().optional().default(false),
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
    if (!isValidDeviceToken(rawToken)) {
      return withNoStore(
        {
          code: "DEVICE_COOKIE_REQUIRED",
          message:
            "Your browser did not send this device's voting cookie. Enable cookies, refresh the page, and try again.",
        },
        400
      );
    }
    const deviceHash = await sha256Hex(rawToken);

    const respond = (body: unknown, status = 200) => withNoStore(body, status);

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
        where: { deviceHash },
        select: {
          id: true,
          teamId: true,
          team: { select: { name: true } },
        },
      }),
    ]);

    if (!team) {
      return respond(
        { code: "TEAM_NOT_FOUND", message: "This team could not be found." },
        404
      );
    }

    if (!isVotingOpen(settings.isOpen, settings.endsAt)) {
      const deadlinePassed = Boolean(
        settings.endsAt && new Date() >= settings.endsAt
      );
      return respond(
        {
          code: "VOTING_CLOSED",
          message: deadlinePassed
            ? "Voting has ended for this hackathon."
            : "Voting is currently closed for this hackathon.",
        },
        403
      );
    }

    if (existingVote?.teamId === team.id) {
      return respond(
        {
          code: "ALREADY_VOTED",
          message: `This device's vote is already on ${team.name}.`,
          hasVoted: true,
          votedTeamId: team.id,
        },
        409
      );
    }

    if (!parsed.data.projectBasisConfirmed) {
      return respond(
        {
          code: "PROJECT_BASIS_REQUIRED",
          message:
            "Confirm that you are voting solely on the basis of the project and not under pressure from any pitcher or other person.",
        },
        400
      );
    }

    const isChangingVote = Boolean(existingVote && existingVote.teamId !== team.id);
    if (isChangingVote && existingVote && !parsed.data.changeVoteConfirmed) {
      return respond(
        {
          code: "CHANGE_CONFIRMATION_REQUIRED",
          message: `Confirm that changing your vote will remove it from ${existingVote.team.name} and give it to ${team.name}.`,
          previousTeamId: existingVote.teamId,
          previousTeamName: existingVote.team.name,
        },
        400
      );
    }

    if (settings.networkLockEnabled) {
      if (settings.allowedIps.length === 0) {
        return respond(
          {
            code: "NETWORK_NOT_CONFIGURED",
            message:
              "Venue network voting is not configured yet. Please contact the event organizer.",
          },
          403
        );
      }

      const clientIp = getClientIpFromHeaders(req.headers);
      if (!clientIp) {
        return respond(
          {
            code: "NETWORK_UNKNOWN",
            message:
              "We could not determine your network address. Connect to the venue Wi-Fi and try again.",
          },
          403
        );
      }

      if (!isIpAllowed(clientIp, settings.allowedIps)) {
        return respond(
          {
            code: "NETWORK_REJECTED",
            message:
              "Voting is limited to the venue network. Connect to the venue Wi-Fi and try again.",
          },
          403
        );
      }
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

    const voteMetrics = {
      distanceMeters:
        distanceMeters === null ? null : Math.round(distanceMeters * 10) / 10,
      accuracyMeters,
    };

    let changed = false;
    let previousTeamId: string | null = null;
    let previousTeamName: string | null = null;

    if (existingVote) {
      changed = true;
      previousTeamId = existingVote.teamId;
      previousTeamName = existingVote.team.name;

      await prisma.vote.update({
        where: { id: existingVote.id },
        data: {
          teamId: team.id,
          ...voteMetrics,
          createdAt: new Date(),
        },
      });
    } else {
      try {
        await prisma.vote.create({
          data: {
            teamId: team.id,
            deviceHash,
            ...voteMetrics,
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
              message: "This device already has a vote. Refresh the page and try again.",
              hasVoted: true,
            },
            409
          );
        }
        throw error;
      }
    }

    const voteCount = await prisma.vote.count({ where: { teamId: team.id } });

    return respond(
      {
        success: true,
        teamId: team.id,
        voteCount,
        hasVoted: true,
        changed,
        previousTeamId,
        previousTeamName,
      },
      changed ? 200 : 201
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
