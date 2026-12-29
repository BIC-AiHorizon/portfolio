import type { Metadata } from "next";
import { VotingExperience } from "@/components/voting/VotingExperience";
import {
  getPublicVotingState,
  getRequestDeviceHash,
} from "@/lib/voting-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hackathon Voting",
  description:
    "Explore the hackathon teams, read their solutions, and cast your vote in the AI Horizon public voting portal.",
  alternates: { canonical: "/vote" },
};

export default async function VotePage() {
  const deviceHash = await getRequestDeviceHash();
  const state = await getPublicVotingState(deviceHash);

  return (
    <VotingExperience
      mode="portal"
      initialSettings={state.settings}
      initialTeams={state.teams}
      initialTotalVotes={state.totalVotes}
      initialVotedTeamId={state.votedTeamId}
      initialVotedTeamName={state.votedTeamName}
    />
  );
}
