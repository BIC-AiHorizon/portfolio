import type { Metadata } from "next";
import Image from "next/image";
import { ESPORTS_EVENT, GAMES_CONFIG } from "@/config/esports";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  CompassIcon,
  MapPinIcon,
  UserIcon,
  UsersIcon,
} from "@/components/esports/Icons";
import styles from "./Esports.module.css";

export const metadata: Metadata = {
  title: "Esports",
  description:
    "Horizon Fest 2027 Esports at Biratnagar International College — Free Fire, PUBG Mobile, EA SPORTS FC 26 and GTA VI tournaments on 2 January 2027. Register your squad through the official forms.",
  alternates: { canonical: "/esports" },
};

const REGISTRATION_STEPS = [
  {
    number: "01",
    title: "Pick your title",
    text: "Team up for Free Fire, PUBG Mobile or EA SPORTS FC 26, or go solo in GTA VI.",
  },
  {
    number: "02",
    title: "Fill the official form",
    text: "Every game card links straight to its official registration form with the entry details for your title.",
  },
  {
    number: "03",
    title: "Show up at BIC",
    text: "Join us on 2 January 2027 from 10 AM at Biratnagar International College for Day 02 of Horizon Fest.",
  },
];

export default function EsportsPage() {
  return (
    <div className={styles.page}>
      {/* ─── Hero ─── */}
      <section className={styles.hero} aria-labelledby="esports-heading">
        <Image
          src={ESPORTS_EVENT.heroImage}
          alt={ESPORTS_EVENT.heroImageAlt}
          fill
          loading="eager"
          sizes="(max-width: 1280px) 100vw, 1200px"
          className={styles.heroImage}
        />
        <div className={styles.heroOverlay} aria-hidden="true" />
        <div className={styles.heroGrid} aria-hidden="true" />

        <div className={styles.heroContent}>
          <h1 id="esports-heading" className={styles.heroTitle}>
            Esports <span className={styles.heroAccent}>Arena</span>
          </h1>
          <p className={styles.heroLead}>{ESPORTS_EVENT.heroDescription}</p>
          <div className={styles.heroActions}>
            <a href="#games" className={styles.primaryBtn}>
              <span>Choose your game</span>
              <ArrowRightIcon />
            </a>
          </div>
        </div>
      </section>

      {/* ─── Event Info Strip ─── */}
      <section className={styles.infoStrip} aria-label="Event details">
        <div className={styles.infoItem}>
          <span className={styles.infoIcon} aria-hidden="true">
            <CalendarIcon />
          </span>
          <div className={styles.infoText}>
            <p className={styles.infoLabel}>Date</p>
            <p className={styles.infoPrimary}>
              {ESPORTS_EVENT.datesFull} · {ESPORTS_EVENT.startTime}
            </p>
            <p className={styles.infoSecondary}>
              {ESPORTS_EVENT.dayLabel} — Esports &amp; Carnival at Horizon Fest 2027
            </p>
          </div>
        </div>

        <div className={styles.infoItem}>
          <span className={styles.infoIcon} aria-hidden="true">
            <MapPinIcon />
          </span>
          <div className={styles.infoText}>
            <p className={styles.infoLabel}>Venue</p>
            <p className={styles.infoPrimary}>{ESPORTS_EVENT.venueName}</p>
            <p className={styles.infoSecondary}>{ESPORTS_EVENT.venueAddress}</p>
          </div>
        </div>

        <div className={styles.infoItem}>
          <span className={styles.infoIcon} aria-hidden="true">
            <CompassIcon />
          </span>
          <div className={styles.infoText}>
            <p className={styles.infoLabel}>Organized by</p>
            <p className={styles.infoPrimary}>{ESPORTS_EVENT.organizer}</p>
            <p className={styles.infoSecondary}>{ESPORTS_EVENT.coOrganizerNote}</p>
          </div>
        </div>
      </section>

      {/* ─── Games ─── */}
      <section id="games" className={styles.gamesSection} aria-labelledby="games-heading">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              Day 02 Esports Lineup · 4 featured titles
            </p>
            <h2 id="games-heading" className={styles.sectionTitle}>
              Choose your battle
            </h2>
          </div>
          <p className={styles.sectionDesc}>
            Pick a title and lock in your spot through that game&apos;s official
            registration form.
          </p>
        </div>

        <div className={styles.gamesGrid}>
          {GAMES_CONFIG.map((game) => {
            const isSolo = game.teamSize.toLowerCase().includes("solo");
            return (
              <article
                key={game.id}
                id={`game-${game.id}`}
                className={`${styles.gameCard} ${game.isFreeEntry ? styles.freeCard : ""}`}
              >
                <div className={styles.gameMedia}>
                  <Image
                    src={game.imageSrc}
                    alt={game.imageAlt}
                    fill
                    sizes="(max-width: 900px) 100vw, 50vw"
                    className={styles.gameImage}
                    style={{ objectPosition: game.imagePosition }}
                  />
                </div>
                <span
                  className={`${styles.reticle} ${styles.reticleTL}`}
                  aria-hidden="true"
                />
                <span
                  className={`${styles.reticle} ${styles.reticleTR}`}
                  aria-hidden="true"
                />

                <div className={styles.gameBody}>
                  <h3 className={styles.gameTitle}>{game.title}</h3>
                  <p className={styles.gameDesc}>{game.description}</p>

                  <dl className={styles.specStrip}>
                    <div className={styles.specItem}>
                      <dt className={styles.specLabel}>Registration</dt>
                      <dd className={styles.specValue}>{game.registrationType}</dd>
                    </div>
                    <div className={styles.specItem}>
                      <dt className={styles.specLabel}>Squad</dt>
                      <dd className={`${styles.specValue} ${styles.specValueWithIcon}`}>
                        {isSolo ? <UserIcon /> : <UsersIcon />}
                        <span>{game.teamSize}</span>
                      </dd>
                    </div>
                    <div className={styles.specItem}>
                      <dt className={styles.specLabel}>Entry fee</dt>
                      <dd
                        className={`${styles.specValue} ${
                          game.isFreeEntry ? styles.specValueFree : ""
                        }`}
                      >
                        {game.feeLabel}
                      </dd>
                    </div>
                  </dl>

                  <a
                    href={game.registrationUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${styles.registerBtn} ${
                      game.isFreeEntry ? styles.registerBtnFree : ""
                    }`}
                    aria-label={`${game.ctaLabel} (opens in a new tab)`}
                  >
                    <span>{game.ctaLabel}</span>
                    <ArrowUpRightIcon />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* ─── How to Register ─── */}
      <section className={styles.guideSection} aria-labelledby="how-heading">
        <div className={styles.sectionHead}>
          <div>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowDot} aria-hidden="true" />
              Registration
            </p>
            <h2 id="how-heading" className={styles.sectionTitle}>
              Three steps to the arena
            </h2>
          </div>
        </div>

        <div className={styles.stepsGrid}>
          {REGISTRATION_STEPS.map((step) => (
            <article key={step.number} className={styles.stepCard}>
              <span className={styles.stepNumber}>{step.number}</span>
              <h3 className={styles.stepTitle}>{step.title}</h3>
              <p className={styles.stepText}>{step.text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
