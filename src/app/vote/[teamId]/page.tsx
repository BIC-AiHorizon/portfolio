import type { Metadata } from "next";
import { notFound } from "next/navigation";
import prisma from "@/lib/prisma";
import { VotingExperience } from "@/components/voting/VotingExperience";
import {
  getPublicVotingState,
  getRequestDeviceHash,
} from "@/lib/voting-server";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ teamId: string }>;
}): Promise<Metadata> {
  const { teamId } = await params;
  const team = await prisma.team.findUnique({
    where: { id: teamId },
    select: { name: true, solution: true },
  });

  if (!team) return { title: "Team Not Found" };

  return {
    title: `${team.name} · Hackathon Voting`,
    description: team.solution.slice(0, 155),
    alternates: { canonical: `/vote/${teamId}` },
  };
}

export default async function TeamVotePage({
  params,
}: {
  params: Promise<{ teamId: string }>;
}) {
  const { teamId } = await params;
  const deviceHash = await getRequestDeviceHash();
  const state = await getPublicVotingState(deviceHash);
  const team = state.teams.find((item) => item.id === teamId);

  if (!team) notFound();

  return (
    <VotingExperience
      mode="team"
      initialSettings={state.settings}
      initialTeams={[team]}
      initialTotalVotes={state.totalVotes}
      initialVotedTeamId={state.votedTeamId}
      initialVotedTeamName={state.votedTeamName}
    />
  );
}
