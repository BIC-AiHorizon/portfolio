"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  describeRadius,
  formatVotingDateTime,
  type PublicTeam,
  type PublicVotingSettings,
  type PublicVotingState,
} from "@/lib/voting";
import styles from "./VotingExperience.module.css";

type VotingExperienceProps = {
  mode: "portal" | "team";
  initialSettings: PublicVotingSettings;
  initialTeams: PublicTeam[];
  initialTotalVotes: number;
  initialVotedTeamId: string | null;
  initialVotedTeamName: string | null;
};

type Coordinates = {
  latitude: number;
  longitude: number;
  accuracy: number;
};

type VoteResponse = {
  success?: boolean;
  voteCount?: number;
  hasVoted?: boolean;
  changed?: boolean;
  previousTeamId?: string | null;
  previousTeamName?: string | null;
  code?: string;
  message?: string;
};

function getBrowserCoordinates(): Promise<Coordinates> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") {
      reject(new Error("Location checks are only available in the browser."));
      return;
    }

    if (!window.isSecureContext) {
      reject(
        new Error(
          "Location verification needs a secure (HTTPS) connection. Open this page over HTTPS and try again."
        )
      );
      return;
    }

    if (!("geolocation" in navigator)) {
      reject(
        new Error(
          "This browser does not support location checks. Use a phone or browser with location enabled."
        )
      );
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      (geoError) => {
        if (geoError.code === geoError.PERMISSION_DENIED) {
          reject(
            new Error(
              "Location permission was denied. Allow location access for this site in your browser settings, then try again."
            )
          );
        } else if (geoError.code === geoError.POSITION_UNAVAILABLE) {
          reject(
            new Error(
              "We couldn't determine your location. Turn on location/GPS services and try again."
            )
          );
        } else if (geoError.code === geoError.TIMEOUT) {
          reject(
            new Error(
              "The location check timed out. Move somewhere with a clearer signal and try again."
            )
          );
        } else {
          reject(new Error("We couldn't verify your location. Please try again."));
        }
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 }
    );
  });
}

function LocationPinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 1 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function WifiIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 12.55a11 11 0 0 1 14.08 0" />
      <path d="M1.42 9a16 16 0 0 1 21.16 0" />
      <path d="M8.53 16.11a6 6 0 0 1 6.95 0" />
      <line x1="12" y1="20" x2="12.01" y2="20" />
    </svg>
  );
}

function DeviceIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
      <line x1="12" y1="18" x2="12.01" y2="18" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

function WarningIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function VotingRules({ settings }: { settings: PublicVotingSettings }) {
  return (
    <ul className={styles.rulesList}>
      <li className={styles.ruleItem}>
        <DeviceIcon />
        <span>One vote per device total — changeable</span>
      </li>
      {settings.networkLockEnabled && (
        <li className={styles.ruleItem}>
          <WifiIcon />
          <span>Venue network required</span>
        </li>
      )}
      {settings.locationLockEnabled && (
        <li className={styles.ruleItem}>
          <LocationPinIcon />
          <span>
            Within {describeRadius(settings.venueRadiusMeters)}
            {settings.venueLabel ? ` of ${settings.venueLabel}` : " of the venue"}
          </span>
        </li>
      )}
      {!settings.networkLockEnabled && !settings.locationLockEnabled && (
        <li className={styles.ruleItem}>
          <CheckIcon />
          <span>Open to everyone</span>
        </li>
      )}
    </ul>
  );
}

export function VotingExperience({
  mode,
  initialSettings,
  initialTeams,
  initialTotalVotes,
  initialVotedTeamId,
  initialVotedTeamName,
}: VotingExperienceProps) {
  const [settings, setSettings] = useState<PublicVotingSettings>(initialSettings);
  const [teams, setTeams] = useState<PublicTeam[]>(initialTeams);
  const [totalVotes, setTotalVotes] = useState(initialTotalVotes);
  const [votedTeamId, setVotedTeamId] = useState<string | null>(initialVotedTeamId);
  const [votedTeamName, setVotedTeamName] = useState<string | null>(initialVotedTeamName);

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittingLabel, setSubmittingLabel] = useState("");
  const [voteState, setVoteState] = useState<"idle" | "success">("idle");
  const [successInfo, setSuccessInfo] = useState<{
    changed: boolean;
    previousTeamName: string | null;
  } | null>(null);
  const [projectBasisConfirmed, setProjectBasisConfirmed] = useState(false);
  const [changeConfirmed, setChangeConfirmed] = useState(false);

  const selectedTeam = selectedTeamId
    ? teams.find((team) => team.id === selectedTeamId) ?? null
    : null;
  const isChangingVote = Boolean(
    selectedTeam && votedTeamId && votedTeamId !== selectedTeam.id
  );
  const previousTeamLabel = votedTeamName ?? "your previous project";
  const deadlineLabel = formatVotingDateTime(settings.endsAt);

  const syncStatus = useCallback(async () => {
    try {
      const res = await fetch("/api/voting/status", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!res.ok) return;

      const data = (await res.json()) as PublicVotingState;
      setSettings(data.settings);
      setTotalVotes(data.totalVotes);
      setVotedTeamId(data.votedTeamId ?? null);
      setVotedTeamName(data.votedTeamName ?? null);

      setTeams((previous) => {
        if (mode === "portal") return data.teams;
        return previous.map((team) => {
          const fresh = data.teams.find((item) => item.id === team.id);
          return fresh
            ? { ...team, voteCount: fresh.voteCount, hasVoted: fresh.hasVoted }
            : team;
        });
      });
    } catch {
      // Keep showing the last known state; the next poll can recover.
    }
  }, [mode]);

  useEffect(() => {
    // Defer the first sync out of the effect body so it doesn't trigger a
    // synchronous cascading render (and so the device cookie gets issued).
    const initialSyncId = window.setTimeout(() => {
      void syncStatus();
    }, 0);

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncStatus();
      }
    }, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncStatus();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      window.clearTimeout(initialSyncId);
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [syncStatus]);

  useEffect(() => {
    if (!settings.isOpen) return;

    const reportTabSwitch = () => {
      if (document.visibilityState !== "hidden") return;

      void fetch("/api/voting/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ type: "tab_switch" }),
        keepalive: true,
      }).catch(() => {
        // Activity reporting is best-effort and must not interrupt voting.
      });
    };

    document.addEventListener("visibilitychange", reportTabSwitch);
    return () => document.removeEventListener("visibilitychange", reportTabSwitch);
  }, [settings.isOpen]);

  useEffect(() => {
    if (!selectedTeamId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setSelectedTeamId(null);
        setError("");
        setVoteState("idle");
        setSuccessInfo(null);
        setProjectBasisConfirmed(false);
        setChangeConfirmed(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [selectedTeamId, submitting]);

  const openVoteModal = (team: PublicTeam) => {
    setSelectedTeamId(team.id);
    setError("");
    setVoteState("idle");
    setSuccessInfo(null);
    setProjectBasisConfirmed(false);
    setChangeConfirmed(false);
    setSubmitting(false);
    setSubmittingLabel("");
  };

  const closeVoteModal = () => {
    if (submitting) return;
    setSelectedTeamId(null);
    setError("");
    setVoteState("idle");
    setSuccessInfo(null);
    setProjectBasisConfirmed(false);
    setChangeConfirmed(false);
  };

  const handleVote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTeam || submitting || !settings.isOpen) return;

    setError("");
    setSubmitting(true);

    try {
      const payload: {
        projectBasisConfirmed: boolean;
        changeVoteConfirmed?: boolean;
        latitude?: number;
        longitude?: number;
        accuracy?: number;
      } = {
        projectBasisConfirmed,
      };

      if (isChangingVote) {
        payload.changeVoteConfirmed = changeConfirmed;
      }

      if (settings.locationLockEnabled) {
        setSubmittingLabel("Checking your location…");
        const coordinates = await getBrowserCoordinates();
        payload.latitude = coordinates.latitude;
        payload.longitude = coordinates.longitude;
        payload.accuracy = coordinates.accuracy;
      }

      setSubmittingLabel(
        isChangingVote ? "Changing your vote…" : "Casting your vote…"
      );

      const res = await fetch(`/api/voting/teams/${selectedTeam.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as VoteResponse;

      if (!res.ok) {
        if (data.code === "ALREADY_VOTED") {
          void syncStatus();
        }
        if (data.code === "VOTING_CLOSED") {
          setSettings((previous) => ({ ...previous, isOpen: false }));
        }
        throw new Error(data.message || "We could not record your vote. Please try again.");
      }

      const changed = Boolean(data.changed);
      const previousTeamId = data.previousTeamId ?? null;
      const previousTeamName = data.previousTeamName ?? votedTeamName;

      setTeams((previous) =>
        previous.map((team) => {
          if (team.id === selectedTeam.id) {
            return {
              ...team,
              voteCount:
                typeof data.voteCount === "number"
                  ? data.voteCount
                  : team.voteCount + 1,
              hasVoted: true,
            };
          }
          if (changed && team.id === previousTeamId) {
            return {
              ...team,
              voteCount: Math.max(0, team.voteCount - 1),
              hasVoted: false,
            };
          }
          return team.hasVoted ? { ...team, hasVoted: false } : team;
        })
      );
      if (!changed) {
        setTotalVotes((previous) => previous + 1);
      }
      setVotedTeamId(selectedTeam.id);
      setVotedTeamName(selectedTeam.name);
      setSuccessInfo({ changed, previousTeamName });
      setVoteState("success");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "We could not record your vote. Please try again."
      );
    } finally {
      setSubmitting(false);
      setSubmittingLabel("");
    }
  };

  const modal = selectedTeam ? (
    <div
      className={styles.modalOverlay}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeVoteModal();
      }}
    >
      <div
        className={styles.modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="vote-modal-title"
      >
        <button
          type="button"
          className={styles.modalClose}
          onClick={closeVoteModal}
          aria-label="Close voting dialog"
          disabled={submitting}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>

        {voteState === "success" ? (
          <div className={styles.modalState}>
            <div className={`${styles.stateIcon} ${styles.stateIconSuccess}`}>
              <CheckIcon />
            </div>
            <h2 id="vote-modal-title" className={styles.modalTitle}>
              {successInfo?.changed ? "Vote changed!" : "Vote recorded!"}
            </h2>
            {successInfo?.changed ? (
              <p className={styles.modalText}>
                Your vote has been moved to <strong>{selectedTeam.name}</strong>. Your
                previous vote for{" "}
                <strong>{successInfo.previousTeamName ?? "the previous project"}</strong>{" "}
                was subtracted.
              </p>
            ) : (
              <p className={styles.modalText}>
                Your vote for <strong>{selectedTeam.name}</strong> has been counted. Each
                device gets one vote total, and you can change it later if you change your
                mind.
              </p>
            )}
            <button type="button" className="btn-primary" onClick={closeVoteModal} autoFocus>
              Done
            </button>
          </div>
        ) : selectedTeam.hasVoted ? (
          <div className={styles.modalState}>
            <div className={`${styles.stateIcon} ${styles.stateIconInfo}`}>
              <DeviceIcon />
            </div>
            <h2 id="vote-modal-title" className={styles.modalTitle}>
              Your current vote
            </h2>
            <p className={styles.modalText}>
              This device&apos;s single vote is on <strong>{selectedTeam.name}</strong>. To
              move your vote to another team, close this dialog and choose that team — your
              vote will be subtracted from here.
            </p>
            <button type="button" className="btn-secondary" onClick={closeVoteModal} autoFocus>
              Close
            </button>
          </div>
        ) : !settings.isOpen ? (
          <div className={styles.modalState}>
            <div className={`${styles.stateIcon} ${styles.stateIconInfo}`}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
            </div>
            <h2 id="vote-modal-title" className={styles.modalTitle}>
              Voting is closed
            </h2>
            <p className={styles.modalText}>
              The organizers have closed public voting for this hackathon.
            </p>
            <button type="button" className="btn-secondary" onClick={closeVoteModal} autoFocus>
              Close
            </button>
          </div>
        ) : (
          <form className={styles.modalForm} onSubmit={handleVote}>
            <p className={styles.modalEyebrow}>
              {isChangingVote ? "Change your vote" : "Cast your vote"}
            </p>
            <h2 id="vote-modal-title" className={styles.modalTitle}>
              {selectedTeam.name}
            </h2>
            <p className={styles.modalText}>
              {isChangingVote ? (
                <>
                  Your vote is currently on <strong>{previousTeamLabel}</strong>.
                  Submitting this form will move your single vote to{" "}
                  <strong>{selectedTeam.name}</strong>.
                </>
              ) : (
                <>
                  You are voting for this team&apos;s solution. Each device gets one vote
                  total, which you can change later.
                </>
              )}
            </p>

            {isChangingVote && (
              <div className={styles.modalChangeWarning} role="note">
                <div className={styles.modalChangeHeader}>
                  <WarningIcon />
                  <p className={styles.modalChangeTitle}>
                    Warning: changing your vote
                  </p>
                </div>
                <p className={styles.modalChangeText}>
                  The new project <strong>{selectedTeam.name}</strong> will get your vote,
                  and your previous vote for <strong>{previousTeamLabel}</strong> will be
                  subtracted. <strong>{previousTeamLabel}</strong> will lose 1 vote and{" "}
                  <strong>{selectedTeam.name}</strong> will gain 1 vote.
                </p>
                <label className={styles.modalChangeCheck}>
                  <input
                    type="checkbox"
                    checked={changeConfirmed}
                    onChange={(event) => setChangeConfirmed(event.target.checked)}
                    disabled={submitting}
                    required
                  />
                  <span>
                    I understand that changing my vote removes my previous vote from{" "}
                    <strong>{previousTeamLabel}</strong> and gives it to{" "}
                    <strong>{selectedTeam.name}</strong>.
                  </span>
                </label>
              </div>
            )}

            {settings.networkLockEnabled && (
              <div className={styles.modalLocation}>
                <span className={styles.modalLocationIcon}>
                  <WifiIcon />
                </span>
                <div>
                  <p className={styles.modalLocationTitle}>Venue network check</p>
                  <p className={styles.modalHint}>
                    Your connection is checked automatically when you vote. Connect to the
                    venue Wi-Fi if your vote is rejected.
                  </p>
                </div>
              </div>
            )}

            {settings.locationLockEnabled && (
              <div className={styles.modalLocation}>
                <span className={styles.modalLocationIcon}>
                  <LocationPinIcon />
                </span>
                <div>
                  <p className={styles.modalLocationTitle}>Location check</p>
                  <p className={styles.modalHint}>
                    When you tap {isChangingVote ? "Change vote" : "Cast vote"}, your
                    browser will ask for your location. Voting is only allowed within{" "}
                    {describeRadius(settings.venueRadiusMeters)}
                    {settings.venueLabel ? ` of ${settings.venueLabel}` : " of the venue"}.
                    Your exact coordinates are not stored.
                  </p>
                </div>
              </div>
            )}

            <div className={styles.modalRuleNote}>
              <DeviceIcon />
              <span>
                One vote per device total. Changing your vote subtracts it from your
                previous team.
              </span>
            </div>

            <label className={styles.modalConfirm}>
              <input
                type="checkbox"
                checked={projectBasisConfirmed}
                onChange={(event) => setProjectBasisConfirmed(event.target.checked)}
                disabled={submitting}
                required
              />
              <span>
                I confirm that I am voting solely on the basis of the project and its
                merit, and not under any pressure from a pitcher or any other person.
              </span>
            </label>

            {error && (
              <div className={styles.modalError} role="alert">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="12" y1="8" x2="12" y2="12" />
                  <line x1="12" y1="16" x2="12.01" y2="16" />
                </svg>
                <span>{error}</span>
              </div>
            )}

            <div className={styles.modalActions}>
              <button
                type="submit"
                className="btn-primary"
                disabled={
                  submitting ||
                  !projectBasisConfirmed ||
                  (isChangingVote && !changeConfirmed)
                }
                autoFocus
              >
                {submitting
                  ? submittingLabel ||
                    (isChangingVote ? "Changing your vote…" : "Casting your vote…")
                  : isChangingVote
                    ? "Change vote"
                    : "Cast vote"}
              </button>
              <button
                type="button"
                className="btn-secondary"
                onClick={closeVoteModal}
                disabled={submitting}
              >
                Cancel
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  ) : null;

  if (mode === "team") {
    const team = initialTeams[0] ? teams.find((item) => item.id === initialTeams[0].id) : null;

    return (
      <div className={styles.teamPage}>
        <Link href="/vote" className={styles.backLink}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
          All hackathon teams
        </Link>

        {!team ? (
          <div className="empty-state">
            <h3>Team not found</h3>
            <p>This team may have been removed from the voting portal.</p>
          </div>
        ) : (
          <article className={`${styles.teamHero} glass-card`}>
            <div className={styles.teamHeroTop}>
              <div>
                <p className={styles.eyebrow}>Hackathon Project</p>
                <h1 className={styles.teamHeroTitle}>{team.name}</h1>
              </div>
              <div className={styles.heroVoteBox} aria-label={`${team.voteCount} votes`}>
                <strong>{team.voteCount}</strong>
                <span>{team.voteCount === 1 ? "vote" : "votes"}</span>
              </div>
            </div>

            <div className={styles.solutionBlock}>
              <p className={styles.solutionLabel}>Team solution</p>
              <p className={styles.teamHeroSolution}>{team.solution}</p>
            </div>

            <div className={styles.teamHeroFooter}>
              {settings.isOpen ? (
                <div>
                  <p className={styles.footerLabel}>Voting rules</p>
                  <VotingRules settings={settings} />
                </div>
              ) : (
                <div>
                  <p className={styles.footerLabel}>Final result</p>
                  <p className={styles.changeHint}>
                    Voting{" "}
                    {deadlineLabel ? `ended on ${deadlineLabel}` : "is closed"}.
                  </p>
                </div>
              )}
              <div className={styles.teamHeroActions}>
                {team.hasVoted ? (
                  <span className={styles.votedCallout}>
                    <CheckIcon />
                    Your vote is on this team
                  </span>
                ) : settings.isOpen ? (
                  <>
                    {votedTeamId && (
                      <p className={styles.changeHint}>
                        Your current vote is on {votedTeamName ?? "another team"}.
                        Changing your vote will subtract it from there.
                      </p>
                    )}
                    <button
                      type="button"
                      className="btn-primary"
                      onClick={() => openVoteModal(team)}
                    >
                      {votedTeamId ? "Change vote" : "Vote for this team"}
                    </button>
                  </>
                ) : null}
                <Link href="/vote" className={styles.secondaryLink}>
                  Explore other teams
                </Link>
              </div>
            </div>
          </article>
        )}

        {modal}
      </div>
    );
  }

  return (
    <div className={styles.portal}>
      <section className={styles.hero}>
        <div className={styles.heroGlow} aria-hidden="true" />
        <p className={styles.eyebrow}>
          <span className={styles.eyebrowDot} />
          AI Horizon Hackathon
        </p>
        <h1 className={styles.heroTitle}>
          Public Voting <span>Portal</span>
        </h1>
        <p className={styles.heroLead}>
          {settings.isOpen
            ? "Meet the teams, explore what they built, and vote for the solution that impresses you most. Every device gets one vote, and you can change it until voting closes."
            : "Public voting has ended. Final vote counts for every hackathon team are shown below."}
        </p>

        <div className={styles.heroMeta}>
          <span className={`${styles.statusText} ${settings.isOpen ? styles.statusOpen : styles.statusClosed}`}>
            <span className={styles.statusDot} />
            {settings.isOpen ? "Voting is open" : "Voting has ended"}
          </span>
          {settings.isOpen && deadlineLabel && (
            <span className={styles.statItem}>
              Closes: <strong>{deadlineLabel}</strong>
            </span>
          )}
          <span className={styles.statItem}>
            <strong>{teams.length}</strong> {teams.length === 1 ? "team" : "teams"}
          </span>
          <span className={styles.statItem}>
            <strong>{totalVotes}</strong> {totalVotes === 1 ? "vote" : "votes"} cast
          </span>
          {votedTeamName && (
            <span className={styles.statItem}>
              Your vote: <strong>{votedTeamName}</strong>
            </span>
          )}
        </div>
      </section>

      {settings.isOpen && (
        <section className={styles.rulesBar} aria-label="Voting rules">
          <span className={styles.rulesBarLabel}>Voting rules</span>
          <VotingRules settings={settings} />
        </section>
      )}

      {!settings.isOpen && (
        <div className={styles.closedBanner} role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>
            Voting {deadlineLabel ? `ended on ${deadlineLabel}` : "is closed"}. Results are
            final and can no longer be changed.
          </span>
        </div>
      )}

      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Hackathon Teams</h2>
          <p className={styles.sectionDesc}>
            {settings.isOpen
              ? "Read each team's solution, then cast your vote from your own device."
              : "Read each team's solution and final vote count."}
          </p>
        </div>
      </div>

      {teams.length === 0 ? (
        <div className="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
          </svg>
          <h3>No teams yet</h3>
          <p>Teams will appear here once the organizers publish them. Check back soon!</p>
        </div>
      ) : (
        <div className={styles.teamGrid}>
          {teams.map((team, index) => (
            <article key={team.id} className={`${styles.teamCard} glass-card`}>
              <div className={styles.cardTop}>
                <span className={styles.teamNumber}>
                  Team {String(index + 1).padStart(2, "0")}
                </span>
                {team.hasVoted && (
                  <span className={styles.votedBadge}>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    Your vote
                  </span>
                )}
              </div>

              <h3 className={styles.teamName}>{team.name}</h3>
              <p className={styles.teamSolution}>{team.solution}</p>

              <div className={styles.cardFooter}>
                <div className={styles.voteCount} aria-label={`${team.voteCount} votes`}>
                  <strong>{team.voteCount}</strong>
                  <span>{team.voteCount === 1 ? "vote" : "votes"}</span>
                </div>
                <div className={styles.cardActions}>
                  <Link href={`/vote/${team.id}`} className={styles.detailLink}>
                    Details
                  </Link>
                  {settings.isOpen && (
                    <button
                      type="button"
                      className={
                        team.hasVoted
                          ? styles.votedButton
                          : votedTeamId
                            ? "btn-secondary"
                            : "btn-primary"
                      }
                      onClick={() => openVoteModal(team)}
                      disabled={team.hasVoted}
                    >
                      {team.hasVoted
                        ? "Voted"
                        : votedTeamId
                          ? "Change vote"
                          : "Vote"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {modal}
    </div>
  );
}
