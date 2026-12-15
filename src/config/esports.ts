/**
 * Horizon Fest 2027 — Esports tournament configuration.
 *
 * Game details, artwork, fees and the official Google Form registration URLs
 * are carried over from the Horizon Fest 2027 tournament site.
 */

export const ESPORTS_EVENT = {
  eventName: "Horizon Fest 2027",
  dayLabel: "Day 02",
  datesFull: "2 January 2027",
  startTime: "10 AM onwards",
  venueName: "Biratnagar International College",
  venueAddress: "Bhrikuti Marg, Biratnagar-5",
  organizer: "BIC AI Horizon",
  coOrganizerNote: "AI Horizon × BIC DevCorps",
  instagramHandle: "@bic.ai_horizon",
  instagramUrl: "https://www.instagram.com/bic.ai_horizon/",
  heroImage: "/esports/bic-campus-winter.jpg",
  heroImageAlt:
    "Biratnagar International College campus illuminated at night during a snowy winter esports festival",
  heroDescription:
    "Four games. One festival. Free Fire, PUBG Mobile, EA SPORTS FC 26 and GTA VI take over Biratnagar International College on 2 January 2027. Pick your title, rally your squad, and lock in your slot.",
} as const;

export const REGISTRATION_URLS = {
  freeFire:
    "https://docs.google.com/forms/d/e/1FAIpQLSeTqUBZY-G8ITCgAV9QWOpMXdkT3RO0mu9xX_NmiUsrjfxPtQ/viewform?usp=header",
  pubgMobile: "https://forms.gle/Xs9WGfX31eEM38jm8",
  fc26: "https://forms.gle/RrCVNKXti5LPe3Az6",
  gta6: "https://forms.gle/nQNuXGkrUkhsvx2w5",
} as const;

export type EsportsGameId = "free-fire" | "pubg-mobile" | "fc26" | "gta6";

export interface EsportsGame {
  id: EsportsGameId;
  slotCode: string;
  title: string;
  eyebrow: string;
  description: string;
  registrationType: string;
  teamSize: string;
  feeLabel: string;
  isFreeEntry: boolean;
  ctaLabel: string;
  registrationUrl: string;
  imageSrc: string;
  imageAlt: string;
  imagePosition: string;
}

export const GAMES_CONFIG: readonly EsportsGame[] = [
  {
    id: "free-fire",
    slotCode: "TITLE 01",
    title: "Free Fire",
    eyebrow: "Battle Royale · Squads",
    description: "Bring your squad, sharpen your aim, and fight for victory.",
    registrationType: "Team registration",
    teamSize: "4 players per team",
    feeLabel: "NPR 200 per team",
    isFreeEntry: false,
    ctaLabel: "REGISTER FOR FREE FIRE",
    registrationUrl: REGISTRATION_URLS.freeFire,
    imageSrc: "/esports/game-free-fire.jpg",
    imageAlt: "Free Fire official Awakened Kelly tactical combat artwork",
    imagePosition: "72% 18%",
  },
  {
    id: "pubg-mobile",
    slotCode: "TITLE 02",
    title: "PUBG Mobile",
    eyebrow: "Survival Arena · Squads",
    description: "Drop in with your squad and prove your survival skills.",
    registrationType: "Team registration",
    teamSize: "4 players per team",
    feeLabel: "NPR 200 per team",
    isFreeEntry: false,
    ctaLabel: "REGISTER FOR PUBG MOBILE",
    registrationUrl: REGISTRATION_URLS.pubgMobile,
    imageSrc: "/esports/game-pubg-mobile.png",
    imageAlt: "PUBG Mobile armored battleground squad key artwork",
    imagePosition: "50% 20%",
  },
  {
    id: "fc26",
    slotCode: "TITLE 03",
    title: "EA SPORTS FC 26",
    eyebrow: "Football · Duo Matchup",
    description: "Take control of the pitch and compete for football supremacy.",
    registrationType: "Team registration",
    teamSize: "2 players per team",
    feeLabel: "NPR 100 per team",
    isFreeEntry: false,
    ctaLabel: "REGISTER FOR FC 26",
    registrationUrl: REGISTRATION_URLS.fc26,
    imageSrc: "/esports/game-fc26.jpg",
    imageAlt:
      "EA SPORTS FC 26 Cristiano Ronaldo and Portugal squad celebrating under stadium floodlights",
    imagePosition: "50% 18%",
  },
  {
    id: "gta6",
    slotCode: "TITLE 04",
    title: "GTA VI",
    eyebrow: "Open-World · Solo Showcase",
    description:
      "Step into the action and experience the ultimate gaming challenge.",
    registrationType: "Individual registration",
    teamSize: "Solo participation",
    feeLabel: "FREE ENTRY",
    isFreeEntry: true,
    ctaLabel: "REGISTER FOR GTA VI",
    registrationUrl: REGISTRATION_URLS.gta6,
    imageSrc: "/esports/game-gta6.jpg",
    imageAlt: "Grand Theft Auto VI official Jason and Lucia Vice City artwork",
    imagePosition: "58% 16%",
  },
];
