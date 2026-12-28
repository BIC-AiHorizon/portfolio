export const VOTING_DEVICE_COOKIE = "aihorizon_voting_device";
export const VOTING_SSID_STORAGE_KEY = "aihorizon_voting_ssid";
export const DEFAULT_VOTING_RADIUS_METERS = 100;
export const MAX_ALLOWED_SSIDS = 20;

export type PublicVotingSettings = {
  isOpen: boolean;
  wifiLockEnabled: boolean;
  locationLockEnabled: boolean;
  venueLabel: string | null;
  venueRadiusMeters: number;
};

export type PublicTeam = {
  id: string;
  name: string;
  solution: string;
  voteCount: number;
  hasVoted: boolean;
  createdAt: string;
};

export type PublicVotingState = {
  settings: PublicVotingSettings;
  teams: PublicTeam[];
  totalVotes: number;
};

export function normalizeSsid(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/**
 * Normalises the allowed SSID list coming from the database or API.
 * Keeps the admin's original casing, removes blanks/duplicates and caps the list.
 */
export function parseAllowedSsids(input: unknown): string[] {
  const values: string[] = Array.isArray(input)
    ? input.filter((item): item is string => typeof item === "string")
    : typeof input === "string"
      ? [input]
      : [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const ssid = raw.trim().replace(/\s+/g, " ").slice(0, 64);
    if (!ssid) continue;

    const key = normalizeSsid(ssid);
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(ssid);
    if (result.length >= MAX_ALLOWED_SSIDS) break;
  }

  return result;
}

export function parseSsidsText(text: string): string[] {
  return parseAllowedSsids(text.split(/[\n,]+/));
}

export function isSsidAllowed(input: string, allowedSsids: string[]): boolean {
  const candidate = normalizeSsid(input);
  if (!candidate) return false;
  return allowedSsids.some((ssid) => normalizeSsid(ssid) === candidate);
}

export function isValidDeviceToken(token: string | null | undefined): token is string {
  if (!token) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(token);
}

/** Great-circle distance in metres between two WGS84 coordinates. */
export function haversineDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const earthRadiusMeters = 6_371_000;
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRadians(lat1)) *
      Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) ** 2;

  return 2 * earthRadiusMeters * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function describeRadius(meters: number): string {
  if (meters >= 1000) {
    const km = meters / 1000;
    return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
  }
  return `${meters} m`;
}
