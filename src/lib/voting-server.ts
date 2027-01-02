import { cookies, headers } from "next/headers";
import prisma from "./prisma";
import {
  DEFAULT_VOTING_RADIUS_METERS,
  VOTING_DEVICE_COOKIE,
  getClientIpFromHeaders,
  isValidDeviceToken,
  isVotingOpen,
  parseAllowedIps,
  type PublicVotingSettings,
  type PublicVotingState,
} from "./voting";

export type VotingSettingsRecord = {
  id: string;
  isOpen: boolean;
  endsAt: Date | null;
  networkLockEnabled: boolean;
  allowedIps: string[];
  locationLockEnabled: boolean;
  venueLabel: string | null;
  venueLatitude: number | null;
  venueLongitude: number | null;
  venueRadiusMeters: number;
  updatedAt: Date;
};

export const DEFAULT_VOTING_SETTINGS: VotingSettingsRecord = {
  id: "default",
  isOpen: true,
  endsAt: null,
  networkLockEnabled: false,
  allowedIps: [],
  locationLockEnabled: false,
  venueLabel: null,
  venueLatitude: null,
  venueLongitude: null,
  venueRadiusMeters: DEFAULT_VOTING_RADIUS_METERS,
  updatedAt: new Date(0),
};

export async function getVotingSettings(): Promise<VotingSettingsRecord> {
  const row = await prisma.votingSettings.findUnique({ where: { id: "default" } });
  if (!row) return { ...DEFAULT_VOTING_SETTINGS, allowedIps: [] };

  return {
    id: row.id,
    isOpen: row.isOpen,
    endsAt: row.endsAt,
    networkLockEnabled: row.networkLockEnabled,
    allowedIps: parseAllowedIps(row.allowedIps),
    locationLockEnabled: row.locationLockEnabled,
    venueLabel: row.venueLabel,
    venueLatitude: row.venueLatitude,
    venueLongitude: row.venueLongitude,
    venueRadiusMeters: row.venueRadiusMeters,
    updatedAt: row.updatedAt,
  };
}

/** Strips secrets (allowed network list, exact venue coordinates) before sending to voters. */
export function toPublicVotingSettings(settings: VotingSettingsRecord): PublicVotingSettings {
  return {
    isOpen: isVotingOpen(settings.isOpen, settings.endsAt),
    endsAt: settings.endsAt ? settings.endsAt.toISOString() : null,
    networkLockEnabled: settings.networkLockEnabled,
    locationLockEnabled: settings.locationLockEnabled,
    venueLabel: settings.venueLabel,
    venueRadiusMeters: settings.venueRadiusMeters,
  };
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export async function hashDeviceToken(token: string | null | undefined): Promise<string | null> {
  if (!isValidDeviceToken(token)) return null;
  return sha256Hex(token);
}

export async function getRequestDeviceHash(): Promise<string | null> {
  const cookieStore = await cookies();
  return hashDeviceToken(cookieStore.get(VOTING_DEVICE_COOKIE)?.value);
}

export async function getPublicVotingState(
  deviceHash?: string | null
): Promise<PublicVotingState> {
  const [settings, teams, vote] = await Promise.all([
    getVotingSettings(),
    prisma.team.findMany({
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        solution: true,
        createdAt: true,
        _count: { select: { votes: true } },
      },
    }),
    deviceHash
      ? prisma.vote.findUnique({
          where: { deviceHash },
          select: { teamId: true, team: { select: { name: true } } },
        })
      : Promise.resolve(null),
  ]);

  const votedTeamId = vote?.teamId ?? null;

  return {
    settings: toPublicVotingSettings(settings),
    teams: teams.map((team) => ({
      id: team.id,
      name: team.name,
      solution: team.solution,
      voteCount: team._count.votes,
      hasVoted: votedTeamId === team.id,
      createdAt: team.createdAt.toISOString(),
    })),
    totalVotes: teams.reduce((sum, team) => sum + team._count.votes, 0),
    votedTeamId,
    votedTeamName: vote?.team.name ?? null,
  };
}

/** IP of the current request as reported by the hosting proxy headers. */
export async function getCurrentRequestIp(): Promise<string | null> {
  try {
    const requestHeaders = await headers();
    return getClientIpFromHeaders(requestHeaders);
  } catch {
    return null;
  }
}

/**
 * Base URL for the public voting links and QR codes. Uses the request host first
 * so QR codes are correct on whatever domain the admin is currently using.
 */
export async function getPublicBaseUrl(): Promise<string> {
  try {
    const requestHeaders = await headers();
    const rawHost = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
    const host = rawHost?.split(",")[0]?.trim();
    if (host) {
      const hostname = host.replace(/^\[|\](:\d+)?$/g, "").split(":")[0];
      const forwardedProto = requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim();
      const protocol =
        forwardedProto === "http" || forwardedProto === "https"
          ? forwardedProto
          : hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1"
            ? "http"
            : "https";
      return `${protocol}://${host}`;
    }
  } catch {
    // Fall through to environment-based URL.
  }

  const configured = process.env.NEXTAUTH_URL?.trim().replace(/\/+$/, "");
  return configured || "http://localhost:3000";
}
