import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import {
  getVotingSettings,
  getPublicBaseUrl,
  getCurrentRequestIp,
} from "@/lib/voting-server";
import { getVotingQrDataUrl } from "@/lib/qr-cache";
import {
  TAB_SWITCH_FLAG_THRESHOLD,
  formatVotingDateTime,
  toVotingDateTimeLocalInput,
} from "@/lib/voting";
import {
  VotingAdminClient,
  type AdminTeam,
  type AdminTabSwitchRow,
  type AdminVotingSettings,
} from "@/components/admin/VotingAdminClient";
import styles from "./AdminVoting.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hackathon Voting Admin",
  robots: { index: false, follow: false },
};

export default async function AdminVotingPage() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as { role?: string }).role !== "ADMIN") {
    redirect("/");
  }

  const [settings, teams, baseUrl, uniqueDevices, detectedIp, tabSwitchActivities] =
    await Promise.all([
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
      getPublicBaseUrl(),
      prisma.vote.groupBy({ by: ["deviceHash"] }),
      getCurrentRequestIp(),
      prisma.votingActivity.findMany({
        where: { tabSwitchCount: { gte: TAB_SWITCH_FLAG_THRESHOLD } },
        orderBy: [{ tabSwitchCount: "desc" }, { lastTabSwitchAt: "desc" }],
        take: 100,
      }),
    ]);

  const flaggedHashes = tabSwitchActivities.map((activity) => activity.deviceHash);
  const flaggedVotes = flaggedHashes.length
    ? await prisma.vote.findMany({
        where: { deviceHash: { in: flaggedHashes } },
        select: {
          deviceHash: true,
          createdAt: true,
          team: { select: { name: true } },
        },
      })
    : [];
  const voteByDevice = new Map(flaggedVotes.map((vote) => [vote.deviceHash, vote]));

  const tabSwitchReport: AdminTabSwitchRow[] = tabSwitchActivities.map((activity) => {
    const vote = voteByDevice.get(activity.deviceHash);
    return {
      deviceHash: activity.deviceHash,
      teamName: vote?.team.name ?? null,
      tabSwitchCount: activity.tabSwitchCount,
      firstTabSwitchAtLabel: formatVotingDateTime(activity.firstTabSwitchAt),
      lastTabSwitchAtLabel: formatVotingDateTime(activity.lastTabSwitchAt),
      voteCastAtLabel: vote ? formatVotingDateTime(vote.createdAt) : null,
    };
  });

  const adminTeams: AdminTeam[] = await Promise.all(
    teams.map(async (team) => {
      const voteUrl = `${baseUrl}/vote/${team.id}`;
      return {
        id: team.id,
        name: team.name,
        solution: team.solution,
        voteCount: team._count.votes,
        createdAt: team.createdAt.toISOString(),
        voteUrl,
        qrDataUrl: await getVotingQrDataUrl(voteUrl, 360),
      };
    })
  );

  const initialSettings: AdminVotingSettings = {
    isOpen: settings.isOpen,
    endsAt: toVotingDateTimeLocalInput(settings.endsAt),
    networkLockEnabled: settings.networkLockEnabled,
    allowedIpsText: settings.allowedIps.join("\n"),
    locationLockEnabled: settings.locationLockEnabled,
    venueLabel: settings.venueLabel ?? "",
    venueLatitude:
      settings.venueLatitude === null ? "" : String(settings.venueLatitude),
    venueLongitude:
      settings.venueLongitude === null ? "" : String(settings.venueLongitude),
    venueRadiusMeters: String(settings.venueRadiusMeters),
  };

  const totalVotes = adminTeams.reduce((sum, team) => sum + team.voteCount, 0);

  const stats = [
    {
      label: "Teams",
      value: adminTeams.length,
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      ),
    },
    {
      label: "Votes cast",
      value: totalVotes,
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <polyline points="22 4 12 14.01 9 11.01" />
        </svg>
      ),
    },
    {
      label: "Devices voted",
      value: uniqueDevices.length,
      icon: (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
          <line x1="12" y1="18" x2="12.01" y2="18" />
        </svg>
      ),
    },
  ];

  return (
    <div className={styles.page}>
      <div className={styles.topBar}>
        <Link href="/admin" className={styles.backLink}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          Admin dashboard
        </Link>
        <Link href="/vote" target="_blank" rel="noopener noreferrer" className={styles.publicLink}>
          Open public voting portal
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
            <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </Link>
      </div>

      <div className={styles.header}>
        <h1 className={styles.title}>Hackathon Voting</h1>
        <p className={styles.subtitle}>
          Add teams with their name and solution, share each team&apos;s auto-generated
          QR code, and lock voting to your venue network, location, and deadline. Each
          device gets one vote total and can change it later.
        </p>
      </div>

      <div className={styles.stats}>
        {stats.map((stat) => (
          <div key={stat.label} className={styles.statCard}>
            <div className={styles.statIcon}>{stat.icon}</div>
            <div>
              <p className={styles.statNum}>{stat.value}</p>
              <p className={styles.statLabel}>{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      <VotingAdminClient
        initialSettings={initialSettings}
        teams={adminTeams}
        detectedIp={detectedIp}
        tabSwitchReport={tabSwitchReport}
      />
    </div>
  );
}
