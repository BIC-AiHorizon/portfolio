"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  VOTING_SSID_STORAGE_KEY,
  describeRadius,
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

function VotingRules({ settings }: { settings: PublicVotingSettings }) {
  return (
    <ul className={styles.rulesList}>
      <li className={styles.ruleItem}>
        <DeviceIcon />
        <span>One vote per device, per team</span>
      </li>
      {settings.wifiLockEnabled && (
        <li className={styles.ruleItem}>
          <WifiIcon />
          <span>Venue Wi-Fi required</span>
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
      {!settings.wifiLockEnabled && !settings.locationLockEnabled && (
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
}: VotingExperienceProps) {
  const [settings, setSettings] = useState<PublicVotingSettings>(initialSettings);
  const [teams, setTeams] = useState<PublicTeam[]>(initialTeams);
  const [totalVotes, setTotalVotes] = useState(initialTotalVotes);

  const [selectedTeamId, setSelectedTeamId] = useState<string | null>(null);
  const [wifiSsid, setWifiSsid] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittingLabel, setSubmittingLabel] = useState("");
  const [voteState, setVoteState] = useState<"idle" | "success">("idle");

  const selectedTeam = selectedTeamId
    ? teams.find((team) => team.id === selectedTeamId) ?? null
    : null;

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
    if (!selectedTeamId) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) {
        setSelectedTeamId(null);
        setError("");
        setVoteState("idle");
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
    let savedSsid = "";
    try {
      savedSsid = window.localStorage.getItem(VOTING_SSID_STORAGE_KEY) ?? "";
    } catch {
      savedSsid = "";
    }

    setSelectedTeamId(team.id);
    setWifiSsid(savedSsid);
    setError("");
    setVoteState("idle");
    setSubmitting(false);
    setSubmittingLabel("");
  };

  const closeVoteModal = () => {
    if (submitting) return;
    setSelectedTeamId(null);
    setError("");
    setVoteState("idle");
  };

  const handleVote = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedTeam || submitting || !settings.isOpen) return;

    setError("");
    const trimmedSsid = wifiSsid.trim();

    if (settings.wifiLockEnabled && !trimmedSsid) {
      setError("Enter the name of the venue Wi-Fi network you are connected to.");
      return;
    }

    setSubmitting(true);

    try {
      const payload: {
        wifiSsid?: string;
        latitude?: number;
        longitude?: number;
        accuracy?: number;
      } = {};

      if (settings.wifiLockEnabled) {
        payload.wifiSsid = trimmedSsid;
      }

      if (settings.locationLockEnabled) {
        setSubmittingLabel("Checking your location…");
        const coordinates = await getBrowserCoordinates();
        payload.latitude = coordinates.latitude;
        payload.longitude = coordinates.longitude;
        payload.accuracy = coordinates.accuracy;
      }

      setSubmittingLabel("Casting your vote…");

      const res = await fetch(`/api/voting/teams/${selectedTeam.id}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as VoteResponse;

      if (!res.ok) {
        if (data.code === "ALREADY_VOTED") {
          setTeams((previous) =>
            previous.map((team) =>
              team.id === selectedTeam.id ? { ...team, hasVoted: true } : team
            )
          );
        }
        if (data.code === "VOTING_CLOSED") {
          setSettings((previous) => ({ ...previous, isOpen: false }));
        }
        throw new Error(data.message || "We could not record your vote. Please try again.");
      }

      if (settings.wifiLockEnabled) {
        try {
          window.localStorage.setItem(VOTING_SSID_STORAGE_KEY, trimmedSsid);
        } catch {
          // Private mode or blocked storage: the SSID is simply not remembered.
        }
      }

      setTeams((previous) =>
        previous.map((team) =>
          team.id === selectedTeam.id
            ? {
                ...team,
                voteCount:
                  typeof data.voteCount === "number"
                    ? data.voteCount
                    : team.voteCount + 1,
                hasVoted: true,
              }
            : team
        )
      );
      setTotalVotes((previous) => previous + 1);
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
              Vote recorded!
            </h2>
            <p className={styles.modalText}>
              Your vote for <strong>{selectedTeam.name}</strong> has been counted. One vote
              per device is allowed for each team.
            </p>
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
              Already voted
            </h2>
            <p className={styles.modalText}>
              This device has already voted for <strong>{selectedTeam.name}</strong>. Each
              device gets one vote per team, but you can still vote for other teams.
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
            <p className={styles.modalEyebrow}>Cast your vote</p>
            <h2 id="vote-modal-title" className={styles.modalTitle}>
              {selectedTeam.name}
            </h2>
            <p className={styles.modalText}>
              You are voting for this team&apos;s solution. This action cannot be undone.
            </p>

            {settings.wifiLockEnabled && (
              <div className={styles.modalSection}>
                <label className={styles.modalLabel} htmlFor="voting-ssid">
                  <WifiIcon />
                  Venue Wi-Fi network name
                </label>
                <input
                  id="voting-ssid"
                  type="text"
                  className="form-input"
                  value={wifiSsid}
                  onChange={(event) => setWifiSsid(event.target.value)}
                  placeholder="Exact name from your Wi-Fi settings"
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={64}
                  disabled={submitting}
                  autoFocus
                />
                <p className={styles.modalHint}>
                  Open Wi-Fi settings on this device, check the connected network name, and
                  type it here. It must match the venue network.
                </p>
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
                    When you tap Cast vote, your browser will ask for your location. Voting
                    is only allowed within {describeRadius(settings.venueRadiusMeters)}
                    {settings.venueLabel ? ` of ${settings.venueLabel}` : " of the venue"}.
                    Your exact coordinates are not stored.
                  </p>
                </div>
              </div>
            )}

            <div className={styles.modalRuleNote}>
              <DeviceIcon />
              <span>One vote per device for this team.</span>
            </div>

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
                disabled={submitting}
                autoFocus={!settings.wifiLockEnabled}
              >
                {submitting
                  ? submittingLabel || "Casting your vote…"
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
              <div>
                <p className={styles.footerLabel}>Voting rules</p>
                <VotingRules settings={settings} />
              </div>
              <div className={styles.teamHeroActions}>
                {team.hasVoted ? (
                  <span className={styles.votedCallout}>
                    <CheckIcon />
                    You voted for this team
                  </span>
                ) : (
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => openVoteModal(team)}
                    disabled={!settings.isOpen}
                  >
                    {settings.isOpen ? "Vote for this team" : "Voting is closed"}
                  </button>
                )}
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
          Meet the teams, explore what they built, and vote for the solutions that impress
          you most. Every device gets one vote per team.
        </p>

        <div className={styles.heroMeta}>
          <span className={`${styles.statusText} ${settings.isOpen ? styles.statusOpen : styles.statusClosed}`}>
            <span className={styles.statusDot} />
            {settings.isOpen ? "Voting is open" : "Voting is closed"}
          </span>
          <span className={styles.statItem}>
            <strong>{teams.length}</strong> {teams.length === 1 ? "team" : "teams"}
          </span>
          <span className={styles.statItem}>
            <strong>{totalVotes}</strong> {totalVotes === 1 ? "vote" : "votes"} cast
          </span>
        </div>
      </section>

      <section className={styles.rulesBar} aria-label="Voting rules">
        <span className={styles.rulesBarLabel}>Voting rules</span>
        <VotingRules settings={settings} />
      </section>

      {!settings.isOpen && (
        <div className={styles.closedBanner} role="status">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
            <path d="M7 11V7a5 5 0 0 1 10 0v4" />
          </svg>
          <span>Voting is currently closed. You can still browse the teams and their solutions.</span>
        </div>
      )}

      <div className={styles.sectionHeader}>
        <div>
          <h2 className={styles.sectionTitle}>Hackathon Teams</h2>
          <p className={styles.sectionDesc}>
            Read each team&apos;s solution, then cast your vote from your own device.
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
                    Voted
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
                  <button
                    type="button"
                    className={team.hasVoted ? styles.votedButton : "btn-primary"}
                    onClick={() => openVoteModal(team)}
                    disabled={!settings.isOpen || team.hasVoted}
                  >
                    {team.hasVoted
                      ? "Voted"
                      : settings.isOpen
                        ? "Vote"
                        : "Closed"}
                  </button>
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
