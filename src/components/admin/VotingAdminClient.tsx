"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  TAB_SWITCH_FLAG_THRESHOLD,
  isIpAllowed,
  isVotingOpen,
  normalizeAllowedIpEntry,
  parseAllowedIpsText,
  parseVotingDateTimeLocalInput,
  toVotingDateTimeLocalInput,
} from "@/lib/voting";
import styles from "./VotingAdminClient.module.css";

export type AdminTeam = {
  id: string;
  name: string;
  solution: string;
  voteCount: number;
  createdAt: string;
  voteUrl: string;
  qrDataUrl: string;
};

export type AdminVotingSettings = {
  isOpen: boolean;
  endsAt: string;
  networkLockEnabled: boolean;
  allowedIpsText: string;
  locationLockEnabled: boolean;
  venueLabel: string;
  venueLatitude: string;
  venueLongitude: string;
  venueRadiusMeters: string;
};

export type AdminTabSwitchRow = {
  deviceHash: string;
  teamName: string | null;
  tabSwitchCount: number;
  firstTabSwitchAtLabel: string | null;
  lastTabSwitchAtLabel: string | null;
  voteCastAtLabel: string | null;
};

type TeamModalState =
  | { mode: "create" }
  | { mode: "edit"; team: AdminTeam }
  | null;

type ToggleProps = {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
};

function Toggle({ checked, onChange, label, disabled = false }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`${styles.toggle} ${checked ? styles.toggleOn : ""}`}
    >
      <span className={styles.toggleThumb} />
    </button>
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

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 1 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

function DeviceIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
      <line x1="12" y1="18" x2="12.01" y2="18" />
    </svg>
  );
}

function InfoIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="16" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12.01" y2="8" />
    </svg>
  );
}

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 50) || "team"
  );
}

export function VotingAdminClient({
  initialSettings,
  teams,
  detectedIp,
  tabSwitchReport,
}: {
  initialSettings: AdminVotingSettings;
  teams: AdminTeam[];
  detectedIp: string | null;
  tabSwitchReport: AdminTabSwitchRow[];
}) {
  const router = useRouter();

  const [settings, setSettings] = useState<AdminVotingSettings>(initialSettings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [settingsSuccess, setSettingsSuccess] = useState("");
  const [locating, setLocating] = useState(false);
  const [locationMessage, setLocationMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [teamModal, setTeamModal] = useState<TeamModalState>(null);
  const [teamName, setTeamName] = useState("");
  const [teamSolution, setTeamSolution] = useState("");
  const [teamError, setTeamError] = useState("");
  const [teamSaving, setTeamSaving] = useState(false);

  const [qrTeam, setQrTeam] = useState<AdminTeam | null>(null);
  const [copyState, setCopyState] = useState<"idle" | "copied">("idle");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");

  const anyModalOpen = Boolean(teamModal || qrTeam);

  useEffect(() => {
    if (!anyModalOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (teamSaving) return;
      setQrTeam(null);
      setTeamModal(null);
      setTeamError("");
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [anyModalOpen, teamSaving]);

  const showNotice = (text: string) => {
    setNotice(text);
    window.setTimeout(() => {
      setNotice((current) => (current === text ? "" : current));
    }, 4000);
  };

  const updateSetting = <K extends keyof AdminVotingSettings>(
    key: K,
    value: AdminVotingSettings[K]
  ) => {
    setSettings((previous) => ({ ...previous, [key]: value }));
    setSettingsError("");
    setSettingsSuccess("");
  };

  const openCreateModal = () => {
    setTeamName("");
    setTeamSolution("");
    setTeamError("");
    setTeamModal({ mode: "create" });
  };

  const openEditModal = (team: AdminTeam) => {
    setTeamName(team.name);
    setTeamSolution(team.solution);
    setTeamError("");
    setTeamModal({ mode: "edit", team });
  };

  const closeTeamModal = () => {
    if (teamSaving) return;
    setTeamModal(null);
    setTeamError("");
  };

  const handleTeamSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!teamModal || teamSaving) return;

    const name = teamName.trim();
    const solution = teamSolution.trim();

    if (!name) {
      setTeamError("Enter a team name.");
      return;
    }
    if (!solution) {
      setTeamError("Describe the team's solution.");
      return;
    }

    setTeamSaving(true);
    setTeamError("");

    try {
      const isEdit = teamModal.mode === "edit";
      const res = await fetch(
        isEdit
          ? `/api/admin/voting/teams/${teamModal.team.id}`
          : "/api/admin/voting/teams",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, solution }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Could not save the team.");
      }

      setTeamModal(null);
      showNotice(isEdit ? "Team updated." : "Team added and voting QR generated.");
      router.refresh();
    } catch (err) {
      setTeamError(
        err instanceof Error ? err.message : "Could not save the team."
      );
    } finally {
      setTeamSaving(false);
    }
  };

  const handleDeleteTeam = async (team: AdminTeam) => {
    if (deletingId) return;

    const confirmed = window.confirm(
      `Delete team "${team.name}" and all of its votes? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(team.id);
    try {
      const res = await fetch(`/api/admin/voting/teams/${team.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Could not delete the team.");
      }

      if (qrTeam?.id === team.id) setQrTeam(null);
      showNotice("Team deleted.");
      router.refresh();
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not delete the team.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleCopyLink = async () => {
    if (!qrTeam) return;
    try {
      await navigator.clipboard.writeText(qrTeam.voteUrl);
      setCopyState("copied");
      window.setTimeout(() => setCopyState("idle"), 2000);
    } catch {
      window.prompt("Copy this voting link:", qrTeam.voteUrl);
    }
  };

  const handleUseMyLocation = () => {
    setLocationMessage(null);

    if (!("geolocation" in navigator)) {
      setLocationMessage({
        type: "error",
        text: "This browser does not support geolocation.",
      });
      return;
    }

    if (!window.isSecureContext) {
      setLocationMessage({
        type: "error",
        text: "Location capture requires HTTPS (or localhost).",
      });
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setSettings((previous) => ({
          ...previous,
          venueLatitude: position.coords.latitude.toFixed(6),
          venueLongitude: position.coords.longitude.toFixed(6),
        }));
        setLocating(false);
        setSettingsError("");
        setSettingsSuccess("");
        setLocationMessage({
          type: "success",
          text: `Location captured (±${Math.round(position.coords.accuracy)} m). Save settings to apply it.`,
        });
      },
      (geoError) => {
        setLocating(false);
        const message =
          geoError.code === geoError.PERMISSION_DENIED
            ? "Location permission was denied. Enter the coordinates manually or allow location access."
            : geoError.code === geoError.TIMEOUT
              ? "Location capture timed out. Try again or enter the coordinates manually."
              : "Could not determine your location. Enter the coordinates manually.";
        setLocationMessage({ type: "error", text: message });
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 }
    );
  };

  const handleAddDetectedIp = () => {
    if (!detectedIp) return;
    const entries = parseAllowedIpsText(settings.allowedIpsText);
    if (isIpAllowed(detectedIp, entries)) {
      setSettingsSuccess(`${detectedIp} is already in the allowed list.`);
      return;
    }
    updateSetting("allowedIpsText", [...entries, detectedIp].join("\n"));
    setLocationMessage(null);
    setSettingsSuccess(`${detectedIp} added. Save voting settings to apply it.`);
  };

  const handleSaveSettings = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingSettings) return;

    setSettingsError("");
    setSettingsSuccess("");
    setLocationMessage(null);

    const rawIpEntries = settings.allowedIpsText
      .split(/[\s,]+/)
      .map((entry) => entry.trim())
      .filter(Boolean);
    const invalidIpEntry = rawIpEntries.find(
      (entry) => normalizeAllowedIpEntry(entry) === null
    );
    if (invalidIpEntry) {
      setSettingsError(
        `"${invalidIpEntry}" is not a valid IP address or CIDR range (for example 203.0.113.10 or 203.0.113.0/24).`
      );
      return;
    }

    const allowedIps = parseAllowedIpsText(settings.allowedIpsText);
    const endsAtText = settings.endsAt.trim();
    const parsedEndsAt = endsAtText ? parseVotingDateTimeLocalInput(endsAtText) : null;
    if (endsAtText && !parsedEndsAt) {
      setSettingsError("Enter a valid voting deadline.");
      return;
    }

    const latText = settings.venueLatitude.trim();
    const lngText = settings.venueLongitude.trim();
    const latitude = latText === "" ? null : Number(latText);
    const longitude = lngText === "" ? null : Number(lngText);
    const radius = Number(settings.venueRadiusMeters);

    if (settings.networkLockEnabled && allowedIps.length === 0) {
      setSettingsError(
        "Add at least one allowed public IP or CIDR range, or turn off the network lock."
      );
      return;
    }

    if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      setSettingsError("Latitude must be a number between -90 and 90.");
      return;
    }

    if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      setSettingsError("Longitude must be a number between -180 and 180.");
      return;
    }

    if (settings.locationLockEnabled && (latitude === null || longitude === null)) {
      if (latitude === null) setSettingsError("Set the venue latitude, or turn off the location lock.");
      else setSettingsError("Set the venue longitude, or turn off the location lock.");
      return;
    }

    if (latText !== "" && lngText !== "" && (latitude === null || longitude === null)) {
      setSettingsError("Enter both latitude and longitude, or leave both blank.");
      return;
    }

    if (!Number.isInteger(radius) || radius < 10 || radius > 50_000) {
      setSettingsError("Allowed radius must be a whole number of metres between 10 and 50,000.");
      return;
    }

    setSavingSettings(true);

    try {
      const payload = {
        isOpen: settings.isOpen,
        endsAt: parsedEndsAt,
        networkLockEnabled: settings.networkLockEnabled,
        allowedIps,
        locationLockEnabled: settings.locationLockEnabled,
        venueLabel: settings.venueLabel.trim() || null,
        venueLatitude: latitude,
        venueLongitude: longitude,
        venueRadiusMeters: radius,
      };

      const res = await fetch("/api/admin/voting/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || "Could not save voting settings.");
      }

      setSettings((previous) => ({
        ...previous,
        endsAt: parsedEndsAt ? toVotingDateTimeLocalInput(parsedEndsAt) : "",
        allowedIpsText: allowedIps.join("\n"),
        venueLabel: previous.venueLabel.trim(),
        venueLatitude: latitude === null ? "" : String(latitude),
        venueLongitude: longitude === null ? "" : String(longitude),
        venueRadiusMeters: String(radius),
      }));
      setSettingsSuccess("Voting settings saved.");
      router.refresh();
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : "Could not save voting settings."
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const allowedIpEntries = parseAllowedIpsText(settings.allowedIpsText);
  const detectedIpAllowed = detectedIp
    ? isIpAllowed(detectedIp, allowedIpEntries)
    : false;
  const parsedDeadline = parseVotingDateTimeLocalInput(settings.endsAt);
  const effectiveIsOpen = isVotingOpen(settings.isOpen, parsedDeadline);

  return (
    <>
      <div className={styles.layout}>
        <section className={styles.teamsPanel}>
          <div className={styles.panelHeader}>
            <div>
              <h2>Teams</h2>
              <p>Add each team with its name and solution. A voting QR is generated automatically.</p>
            </div>
            <button type="button" className="btn-primary" onClick={openCreateModal}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </svg>
              Add Team
            </button>
          </div>

          {notice && (
            <div className={styles.notice} role="status">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
              {notice}
            </div>
          )}

          {teams.length === 0 ? (
            <div className={styles.emptyTeams}>
              <div className={styles.emptyIcon}>
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
                  <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                </svg>
              </div>
              <h3>No teams added yet</h3>
              <p>Add the first hackathon team. Its voting page and QR code will be ready immediately.</p>
              <button type="button" className="btn-primary" onClick={openCreateModal}>
                + Add first team
              </button>
            </div>
          ) : (
            <div className={styles.teamList}>
              {teams.map((team, index) => (
                <article key={team.id} className={styles.teamCard}>
                  <div className={styles.teamBody}>
                    <div className={styles.teamMeta}>
                      <span className={styles.teamIndex}>
                        Team {String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={styles.teamUrl} title={team.voteUrl}>
                        {team.voteUrl}
                      </span>
                    </div>
                    <h3>{team.name}</h3>
                    <p className={styles.teamSolution}>{team.solution}</p>
                  </div>

                  <div className={styles.voteStat} aria-label={`${team.voteCount} votes`}>
                    <strong>{team.voteCount}</strong>
                    <span>{team.voteCount === 1 ? "vote" : "votes"}</span>
                  </div>

                  <button
                    type="button"
                    className={styles.qrButton}
                    onClick={() => {
                      setCopyState("idle");
                      setQrTeam(team);
                    }}
                    aria-label={`Show voting QR code for ${team.name}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- QR is a generated data URL */}
                    <img src={team.qrDataUrl} alt="" width={72} height={72} />
                    <span>QR</span>
                  </button>

                  <div className={styles.teamActions}>
                    <a
                      href={team.voteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.actionLink}
                    >
                      View public page
                    </a>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => openEditModal(team)}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className={`${styles.actionBtn} ${styles.deleteBtn}`}
                      onClick={() => handleDeleteTeam(team)}
                      disabled={deletingId === team.id}
                    >
                      {deletingId === team.id ? "Deleting…" : "Delete"}
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className={styles.settingsPanel}>
          <form
            className={`${styles.settingsCard} glass-card`}
            onSubmit={handleSaveSettings}
          >
            <div className={styles.settingsHeader}>
              <div>
                <h2>Voting locks</h2>
                <p>Control when and where votes can be cast.</p>
              </div>
              <span
                className={`${styles.stateBadge} ${
                  effectiveIsOpen ? styles.stateOpen : styles.stateClosed
                }`}
              >
                {effectiveIsOpen ? "Open" : "Closed"}
              </span>
            </div>

            <div className={styles.settingRow}>
              <div>
                <p className={styles.settingTitle}>Voting is open</p>
                <p className={styles.settingDesc}>
                  Turn off to lock all votes and close the public portal.
                </p>
              </div>
              <Toggle
                checked={settings.isOpen}
                onChange={(next) => updateSetting("isOpen", next)}
                label="Voting is open"
              />
            </div>

            <div className={styles.deadlineField}>
              <label htmlFor="voting-ends-at">Voting deadline (Nepal time, optional)</label>
              <input
                id="voting-ends-at"
                className="form-input"
                type="datetime-local"
                value={settings.endsAt}
                onChange={(event) => updateSetting("endsAt", event.target.value)}
              />
              <p className={styles.helper}>
                Voting closes automatically at this time, even if the switch above is on.
                Leave blank for no automatic deadline.
              </p>
            </div>

            <div className={styles.divider} />

            <div className={styles.lockBlock}>
              <div className={styles.settingRow}>
                <div>
                  <p className={styles.settingTitle}>
                    <WifiIcon />
                    Venue network lock
                  </p>
                  <p className={styles.settingDesc}>
                    Only allow votes from the venue&apos;s public internet connection (IP).
                  </p>
                </div>
                <Toggle
                  checked={settings.networkLockEnabled}
                  onChange={(next) => updateSetting("networkLockEnabled", next)}
                  label="Venue network lock"
                />
              </div>

              {settings.networkLockEnabled && (
                <div className={styles.subFields}>
                  <div className={styles.field}>
                    <label htmlFor="allowed-ips">Allowed public IPs or CIDR ranges</label>
                    <textarea
                      id="allowed-ips"
                      className="form-input"
                      rows={3}
                      value={settings.allowedIpsText}
                      onChange={(event) =>
                        updateSetting("allowedIpsText", event.target.value)
                      }
                      placeholder={"203.0.113.10\n203.0.113.0/24"}
                      spellCheck={false}
                    />
                    <p className={styles.helper}>
                      One IP or CIDR range per line (or comma separated). IPv4 and IPv6 are
                      supported.
                    </p>
                  </div>

                  <div className={styles.detectedIp}>
                    <div className={styles.detectedIpInfo}>
                      <span className={styles.detectedIpLabel}>Your current IP</span>
                      <code>{detectedIp ?? "Not available"}</code>
                    </div>
                    <button
                      type="button"
                      className={styles.locateBtn}
                      onClick={handleAddDetectedIp}
                      disabled={!detectedIp || detectedIpAllowed}
                    >
                      {detectedIpAllowed ? "Already allowed" : "Add this IP"}
                    </button>
                  </div>

                  <p className={styles.warningNote}>
                    <InfoIcon />
                    <span>
                      Checked automatically from each voter&apos;s connection — voters type
                      nothing. IPs can change if the venue ISP rotates them, and mobile data
                      or VPNs won&apos;t match. On localhost this shows a private address; in
                      production it shows your public IP.
                    </span>
                  </p>
                </div>
              )}
            </div>

            <div className={styles.divider} />

            <div className={styles.lockBlock}>
              <div className={styles.settingRow}>
                <div>
                  <p className={styles.settingTitle}>
                    <PinIcon />
                    Location lock
                  </p>
                  <p className={styles.settingDesc}>
                    Only allow votes from devices inside the venue radius.
                  </p>
                </div>
                <Toggle
                  checked={settings.locationLockEnabled}
                  onChange={(next) => updateSetting("locationLockEnabled", next)}
                  label="Location lock"
                />
              </div>

              {settings.locationLockEnabled && (
                <div className={styles.subFields}>
                  <div className={styles.field}>
                    <label htmlFor="venue-label">Venue label (optional)</label>
                    <input
                      id="venue-label"
                      className="form-input"
                      type="text"
                      value={settings.venueLabel}
                      onChange={(event) => updateSetting("venueLabel", event.target.value)}
                      placeholder="e.g. BIC Main Hall"
                      maxLength={120}
                    />
                  </div>

                  <div className={styles.coordGrid}>
                    <div className={styles.field}>
                      <label htmlFor="venue-lat">Latitude</label>
                      <input
                        id="venue-lat"
                        className="form-input"
                        type="text"
                        inputMode="decimal"
                        value={settings.venueLatitude}
                        onChange={(event) =>
                          updateSetting("venueLatitude", event.target.value)
                        }
                        placeholder="26.452500"
                      />
                    </div>
                    <div className={styles.field}>
                      <label htmlFor="venue-lng">Longitude</label>
                      <input
                        id="venue-lng"
                        className="form-input"
                        type="text"
                        inputMode="decimal"
                        value={settings.venueLongitude}
                        onChange={(event) =>
                          updateSetting("venueLongitude", event.target.value)
                        }
                        placeholder="87.271800"
                      />
                    </div>
                  </div>

                  <button
                    type="button"
                    className={styles.locateBtn}
                    onClick={handleUseMyLocation}
                    disabled={locating}
                  >
                    <PinIcon />
                    {locating ? "Getting your location…" : "Use my current location"}
                  </button>

                  {locationMessage && (
                    <p
                      className={
                        locationMessage.type === "error"
                          ? styles.inlineError
                          : styles.inlineSuccess
                      }
                    >
                      {locationMessage.text}
                    </p>
                  )}

                  <div className={styles.radiusRow}>
                    <div className={styles.field}>
                      <label htmlFor="venue-radius">Allowed radius (metres)</label>
                      <input
                        id="venue-radius"
                        className="form-input"
                        type="number"
                        min={10}
                        max={50_000}
                        step={5}
                        value={settings.venueRadiusMeters}
                        onChange={(event) =>
                          updateSetting("venueRadiusMeters", event.target.value)
                        }
                      />
                    </div>
                    <p className={styles.helper}>
                      Voters must be within this distance of the coordinates. 50–200 m works
                      well for a campus venue.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className={styles.alwaysOn}>
              <DeviceIcon />
              <span>One vote per device total — changing a vote moves it between teams.</span>
            </div>

            {settingsError && (
              <div className={styles.errorBox} role="alert">
                {settingsError}
              </div>
            )}
            {settingsSuccess && (
              <div className={styles.successBox} role="status">
                {settingsSuccess}
              </div>
            )}

            <button
              type="submit"
              className={`btn-primary ${styles.saveBtn}`}
              disabled={savingSettings}
            >
              {savingSettings ? "Saving…" : "Save voting settings"}
            </button>
          </form>
        </aside>
      </div>

      <section className={`${styles.reportPanel} glass-card`}>
        <div className={styles.reportHeader}>
          <div>
            <h2>Multiple tab switch report</h2>
            <p>
              Devices that switched tabs {TAB_SWITCH_FLAG_THRESHOLD}+ times while voting was
              open.
            </p>
          </div>
          <span className={styles.reportCount}>
            {tabSwitchReport.length} flagged
          </span>
        </div>

        {tabSwitchReport.length === 0 ? (
          <div className={styles.reportEmpty}>
            No devices with multiple tab switches have been detected.
          </div>
        ) : (
          <div className={styles.reportTableWrap}>
            <table className={styles.reportTable}>
              <thead>
                <tr>
                  <th>Device</th>
                  <th>Team voted</th>
                  <th>Tab switches</th>
                  <th>First switch</th>
                  <th>Last switch</th>
                  <th>Voted at</th>
                </tr>
              </thead>
              <tbody>
                {tabSwitchReport.map((row) => (
                  <tr key={row.deviceHash}>
                    <td>
                      <code title={row.deviceHash}>{row.deviceHash.slice(0, 12)}</code>
                    </td>
                    <td>{row.teamName ?? "No vote"}</td>
                    <td>
                      <strong>{row.tabSwitchCount}</strong>
                    </td>
                    <td>{row.firstTabSwitchAtLabel ?? "—"}</td>
                    <td>{row.lastTabSwitchAtLabel ?? "—"}</td>
                    <td>{row.voteCastAtLabel ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {teamModal && (
        <div
          className={styles.modalOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeTeamModal();
          }}
        >
          <div
            className={styles.modal}
            role="dialog"
            aria-modal="true"
            aria-labelledby="team-modal-title"
          >
            <button
              type="button"
              className={styles.modalClose}
              onClick={closeTeamModal}
              disabled={teamSaving}
              aria-label="Close team dialog"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            <p className={styles.modalEyebrow}>
              {teamModal.mode === "create" ? "New team" : "Edit team"}
            </p>
            <h2 id="team-modal-title" className={styles.modalTitle}>
              {teamModal.mode === "create" ? "Add a hackathon team" : "Update team details"}
            </h2>
            <p className={styles.modalDesc}>
              A voting QR code is generated automatically and always points to this team&apos;s
              public voting page.
            </p>

            <form className={styles.modalForm} onSubmit={handleTeamSubmit}>
              <div className={styles.modalField}>
                <label htmlFor="team-name">Team name</label>
                <input
                  id="team-name"
                  className="form-input"
                  type="text"
                  value={teamName}
                  onChange={(event) => setTeamName(event.target.value)}
                  placeholder="e.g. Team Neural Ninjas"
                  maxLength={100}
                  required
                  autoFocus
                  disabled={teamSaving}
                />
              </div>

              <div className={styles.modalField}>
                <label htmlFor="team-solution">Team solution</label>
                <textarea
                  id="team-solution"
                  className="form-input"
                  rows={6}
                  value={teamSolution}
                  onChange={(event) => setTeamSolution(event.target.value)}
                  placeholder="Describe the problem the team is solving and how their solution works…"
                  maxLength={3000}
                  required
                  disabled={teamSaving}
                />
                <p className={styles.charCount}>{teamSolution.length}/3000</p>
              </div>

              {teamError && (
                <div className={styles.errorBox} role="alert">
                  {teamError}
                </div>
              )}

              <div className={styles.modalActions}>
                <button type="submit" className="btn-primary" disabled={teamSaving}>
                  {teamSaving
                    ? "Saving…"
                    : teamModal.mode === "create"
                      ? "Add team"
                      : "Save changes"}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={closeTeamModal}
                  disabled={teamSaving}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {qrTeam && (
        <div
          className={styles.modalOverlay}
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setQrTeam(null);
          }}
        >
          <div
            className={`${styles.modal} ${styles.qrModal}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="qr-modal-title"
          >
            <button
              type="button"
              className={styles.modalClose}
              onClick={() => setQrTeam(null)}
              aria-label="Close QR dialog"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>

            <p className={styles.modalEyebrow}>Voting QR</p>
            <h2 id="qr-modal-title" className={styles.modalTitle}>
              {qrTeam.name}
            </h2>

            <div className={styles.qrFrame}>
              {/* eslint-disable-next-line @next/next/no-img-element -- QR is a generated data URL */}
              <img
                src={qrTeam.qrDataUrl}
                alt={`Voting QR code for ${qrTeam.name}`}
                width={300}
                height={300}
              />
            </div>

            <p className={styles.qrHint}>
              Print or display this QR code. Scanning it opens the team&apos;s public page where
              voters can read the solution and cast their vote.
            </p>

            <div className={styles.qrUrl}>{qrTeam.voteUrl}</div>

            <div className={styles.qrActions}>
              <a
                href={qrTeam.qrDataUrl}
                download={`vote-qr-${slugify(qrTeam.name)}.png`}
                className="btn-primary"
              >
                Download PNG
              </a>
              <button type="button" className="btn-secondary" onClick={handleCopyLink}>
                {copyState === "copied" ? "Link copied!" : "Copy link"}
              </button>
              <a
                href={qrTeam.voteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
              >
                Open page
              </a>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
