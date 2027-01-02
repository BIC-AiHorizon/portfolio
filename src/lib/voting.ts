export const VOTING_DEVICE_COOKIE = "aihorizon_voting_device";
export const VOTING_DEVICE_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
export const DEFAULT_VOTING_RADIUS_METERS = 100;
export const MAX_ALLOWED_IPS = 20;
export const VOTING_TIME_ZONE = "Asia/Kathmandu";
export const TAB_SWITCH_FLAG_THRESHOLD = 2;

/**
 * Cookies marked Secure are rejected by browsers on plain HTTP origins (e.g. a
 * production build served over a venue LAN IP). Only mark the device cookie
 * Secure when the request actually reached us over HTTPS.
 */
export function shouldUseSecureCookies(
  headers: { get(name: string): string | null },
  protocol?: string | null
): boolean {
  const forwardedProto = headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto === "https") return true;
  if (forwardedProto === "http") return false;
  return (protocol ?? "").toLowerCase() === "https:";
}

export type PublicVotingSettings = {
  isOpen: boolean;
  endsAt: string | null;
  networkLockEnabled: boolean;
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
  votedTeamId: string | null;
  votedTeamName: string | null;
};

type ParsedIp = { version: 4 | 6; value: bigint };
type ParsedIpRange = ParsedIp & { prefix: number };

function parseIpv4Value(value: string): bigint | null {
  const parts = value.split(".");
  if (parts.length !== 4) return null;

  let result = BigInt(0);
  for (const part of parts) {
    if (!/^(0|[1-9]\d{0,2})$/.test(part)) return null;
    const octet = Number(part);
    if (octet > 255) return null;
    result = (result << BigInt(8)) | BigInt(octet);
  }
  return result;
}

function parseIpv6Value(value: string): bigint | null {
  if (value.length > 45) return null;

  const halves = value.split("::");
  if (halves.length > 2) return null;

  let groups: string[];
  if (halves.length === 2) {
    const head = halves[0] ? halves[0].split(":") : [];
    const tail = halves[1] ? halves[1].split(":") : [];
    if (head.length + tail.length >= 8) return null;
    groups = [
      ...head,
      ...Array<string>(8 - head.length - tail.length).fill("0"),
      ...tail,
    ];
  } else {
    groups = value.split(":");
    if (groups.length !== 8) return null;
  }

  let result = BigInt(0);
  for (const group of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
    result = (result << BigInt(16)) | BigInt(parseInt(group, 16));
  }
  return result;
}

function parseIp(input: string): ParsedIp | null {
  let raw = input.trim().toLowerCase();
  if (!raw) return null;

  if (raw.startsWith("[")) {
    const closing = raw.indexOf("]");
    if (closing === -1) return null;
    const rest = raw.slice(closing + 1);
    if (rest && !/^:\d+$/.test(rest)) return null;
    raw = raw.slice(1, closing);
  } else {
    const ipv4WithPort = raw.match(/^(\d{1,3}(?:\.\d{1,3}){3}):\d+$/);
    if (ipv4WithPort) raw = ipv4WithPort[1];
  }

  const zoneIndex = raw.indexOf("%");
  if (zoneIndex !== -1) raw = raw.slice(0, zoneIndex);
  if (!raw) return null;

  if (!raw.includes(":")) {
    const ipv4 = parseIpv4Value(raw);
    return ipv4 === null ? null : { version: 4, value: ipv4 };
  }

  let normalized = raw;
  if (normalized.includes(".")) {
    const lastColon = normalized.lastIndexOf(":");
    if (lastColon === -1) return null;
    const tail = normalized.slice(lastColon + 1);
    const ipv4 = parseIpv4Value(tail);
    if (ipv4 === null) return null;
    const high = ((ipv4 >> BigInt(16)) & BigInt(0xffff)).toString(16);
    const low = (ipv4 & BigInt(0xffff)).toString(16);
    normalized = `${normalized.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const ipv6 = parseIpv6Value(normalized);
  if (ipv6 === null) return null;

  // Treat IPv4-mapped IPv6 addresses as their IPv4 address.
  if (ipv6 >> BigInt(32) === BigInt(0xffff)) {
    return { version: 4, value: ipv6 & BigInt(0xffffffff) };
  }
  return { version: 6, value: ipv6 };
}

function formatIpv4(value: bigint): string {
  return [24, 16, 8, 0]
    .map((shift) => ((value >> BigInt(shift)) & BigInt(255)).toString())
    .join(".");
}

function formatIpv6(value: bigint): string {
  const groups: number[] = [];
  for (let index = 7; index >= 0; index -= 1) {
    groups.push(Number((value >> BigInt(index * 16)) & BigInt(0xffff)));
  }

  let bestStart = -1;
  let bestLength = 0;
  for (let index = 0; index < groups.length; ) {
    if (groups[index] !== 0) {
      index += 1;
      continue;
    }
    let end = index;
    while (end < groups.length && groups[end] === 0) end += 1;
    const length = end - index;
    if (length > bestLength) {
      bestStart = index;
      bestLength = length;
    }
    index = end;
  }

  if (bestLength < 2) {
    return groups.map((group) => group.toString(16)).join(":");
  }

  const before = groups
    .slice(0, bestStart)
    .map((group) => group.toString(16))
    .join(":");
  const after = groups
    .slice(bestStart + bestLength)
    .map((group) => group.toString(16))
    .join(":");
  return `${before}::${after}`;
}

function formatIp(ip: ParsedIp): string {
  return ip.version === 4 ? formatIpv4(ip.value) : formatIpv6(ip.value);
}

/** Canonicalises an IPv4/IPv6 address, stripping ports and IPv4-mapped prefixes. */
export function normalizeIpAddress(input: string | null | undefined): string | null {
  if (!input) return null;
  const parsed = parseIp(input);
  return parsed ? formatIp(parsed) : null;
}

function parseIpRange(input: string): ParsedIpRange | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const slash = trimmed.indexOf("/");
  if (slash === -1) {
    const ip = parseIp(trimmed);
    if (!ip) return null;
    return { ...ip, prefix: ip.version === 4 ? 32 : 128 };
  }
  if (trimmed.indexOf("/", slash + 1) !== -1) return null;

  const ip = parseIp(trimmed.slice(0, slash));
  if (!ip) return null;

  const prefixText = trimmed.slice(slash + 1).trim();
  if (!/^\d{1,3}$/.test(prefixText)) return null;

  const prefix = Number(prefixText);
  const maxPrefix = ip.version === 4 ? 32 : 128;
  if (prefix < 0 || prefix > maxPrefix) return null;
  return { ...ip, prefix };
}

/** Returns a canonical IP or CIDR entry, or null when the input is invalid. */
export function normalizeAllowedIpEntry(input: string): string | null {
  const range = parseIpRange(input);
  if (!range) return null;
  const maxPrefix = range.version === 4 ? 32 : 128;
  const address = formatIp(range);
  return range.prefix === maxPrefix ? address : `${address}/${range.prefix}`;
}

/**
 * Normalises an allowlist of public IPs/CIDR ranges, dropping blanks, invalid
 * entries and duplicates while keeping a stable insertion order.
 */
export function parseAllowedIps(input: unknown): string[] {
  const values = Array.isArray(input)
    ? input.filter((item): item is string => typeof item === "string")
    : typeof input === "string"
      ? input.split(/[\s,]+/)
      : [];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of values) {
    const entry = normalizeAllowedIpEntry(raw);
    if (!entry) continue;
    const key = entry.toLowerCase();
    if (seen.has(key)) continue;

    seen.add(key);
    result.push(entry);
    if (result.length >= MAX_ALLOWED_IPS) break;
  }

  return result;
}

export function parseAllowedIpsText(text: string): string[] {
  return parseAllowedIps(text.split(/[\s,]+/).filter(Boolean));
}

export function isIpAllowed(input: string, allowedIps: string[]): boolean {
  const candidate = parseIp(input);
  if (!candidate) return false;
  const bitLength = candidate.version === 4 ? 32 : 128;

  for (const entry of allowedIps) {
    const range = parseIpRange(entry);
    if (!range || range.version !== candidate.version) continue;
    if (range.prefix === 0) return true;

    const shift = BigInt(bitLength - range.prefix);
    if ((candidate.value >> shift) === (range.value >> shift)) return true;
  }

  return false;
}

/**
 * Reads the client IP set by the hosting proxy. Order favours headers that
 * proxies overwrite, falling back to the first X-Forwarded-For entry.
 */
export function getClientIpFromHeaders(headers: {
  get(name: string): string | null;
}): string | null {
  const candidates = [
    "cf-connecting-ip",
    "true-client-ip",
    "x-real-ip",
    "x-forwarded-for",
  ];

  for (const name of candidates) {
    const raw = headers.get(name);
    if (!raw) continue;
    const first = raw.split(",")[0]?.trim().replace(/^"|"$/g, "");
    const normalized = normalizeIpAddress(first);
    if (normalized) return normalized;
  }

  return null;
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

/**
 * Voting is open only when the admin switch is on and the optional automatic
 * deadline has not passed yet.
 */
export function isVotingOpen(
  isOpen: boolean,
  endsAt: Date | string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!isOpen) return false;
  if (!endsAt) return true;

  const deadline = endsAt instanceof Date ? endsAt : new Date(endsAt);
  if (Number.isNaN(deadline.getTime())) return true;
  return now.getTime() < deadline.getTime();
}

/** Formats a voting timestamp in the event's local timezone (Asia/Kathmandu). */
export function formatVotingDateTime(
  value: Date | string | null | undefined
): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  return new Intl.DateTimeFormat("en-US", {
    timeZone: VOTING_TIME_ZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}

/** Converts a timestamp to a `datetime-local` input value in Nepal time. */
export function toVotingDateTimeLocalInput(
  value: Date | string | null | undefined
): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: VOTING_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((item) => item.type === type)?.value ?? "";

  return `${part("year")}-${part("month")}-${part("day")}T${part("hour")}:${part("minute")}`;
}

/**
 * Parses a `datetime-local` value entered by the admin as Asia/Kathmandu time
 * (UTC+05:45) and returns an ISO timestamp, or null when invalid/empty.
 */
export function parseVotingDateTimeLocalInput(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return null;

  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  if (!match) return null;

  const [, year, month, day, hour, minute, second = "0"] = match;
  const yearNum = Number(year);
  const monthNum = Number(month);
  const dayNum = Number(day);
  const hourNum = Number(hour);
  const minuteNum = Number(minute);
  const secondNum = Number(second);

  if (
    monthNum < 1 ||
    monthNum > 12 ||
    dayNum < 1 ||
    dayNum > 31 ||
    hourNum > 23 ||
    minuteNum > 59 ||
    secondNum > 59
  ) {
    return null;
  }

  // Nepal is a fixed UTC+05:45 offset with no daylight saving time.
  const utcMs =
    Date.UTC(yearNum, monthNum - 1, dayNum, hourNum, minuteNum, secondNum) -
    (5 * 60 + 45) * 60_000;
  const date = new Date(utcMs);
  if (Number.isNaN(date.getTime())) return null;

  // Reject overflowing dates such as 2027-02-31.
  const check = new Date(utcMs + (5 * 60 + 45) * 60_000);
  if (
    check.getUTCFullYear() !== yearNum ||
    check.getUTCMonth() !== monthNum - 1 ||
    check.getUTCDate() !== dayNum
  ) {
    return null;
  }

  return date.toISOString();
}
