import prisma from "./prisma";
import { cachedQuery } from "./cache";

const PUBLIC_TTL = 30_000;
const ADMIN_TTL = 15_000;

export const getHomeTimeline = () =>
  cachedQuery(
    "home:timeline",
    () =>
      Promise.all([
        prisma.event.findMany({
          take: 3,
          orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
          select: { id: true, title: true, description: true, createdAt: true, startDate: true },
        }),
        prisma.workshop.findMany({
          take: 3,
          orderBy: [{ startDate: "desc" }, { schedule: "desc" }, { createdAt: "desc" }],
          select: {
            id: true,
            title: true,
            description: true,
            createdAt: true,
            startDate: true,
            schedule: true,
          },
        }),
      ]),
    PUBLIC_TTL
  );

export const getEventsList = () =>
  cachedQuery(
    "events:list",
    () =>
      prisma.event.findMany({
        orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          title: true,
          description: true,
          startDate: true,
          endDate: true,
          startTime: true,
          endTime: true,
          status: true,
        },
      }),
    PUBLIC_TTL
  );

export const getWorkshopsList = () =>
  cachedQuery(
    "workshops:list",
    () =>
      prisma.workshop.findMany({
        orderBy: [{ startDate: "desc" }, { schedule: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          title: true,
          startDate: true,
          endDate: true,
          startTime: true,
          endTime: true,
          status: true,
          eventType: true,
          schedule: true,
          speakers: true,
        },
      }),
    PUBLIC_TTL
  );

export const getEventDetail = (id: string) =>
  cachedQuery(
    `event:detail:${id}`,
    async () => {
      const [event, media] = await Promise.all([
        prisma.event.findUnique({ where: { id } }),
        prisma.media.findMany({
          where: { eventId: id },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return event ? { ...event, media } : null;
    },
    PUBLIC_TTL
  );

export const getWorkshopDetail = (id: string) =>
  cachedQuery(
    `workshop:detail:${id}`,
    async () => {
      const [workshop, media] = await Promise.all([
        prisma.workshop.findUnique({ where: { id } }),
        prisma.media.findMany({
          where: { workshopId: id },
          orderBy: { createdAt: "asc" },
        }),
      ]);

      return workshop ? { ...workshop, media } : null;
    },
    PUBLIC_TTL
  );

export const getAdminCounts = () =>
  cachedQuery(
    "admin:counts",
    async () => {
      const [counts] = await prisma.$queryRaw<
        { events: number; workshops: number; users: number; registrations: number }[]
      >`
        SELECT
          (SELECT COUNT(*)::int FROM "Event") AS events,
          (SELECT COUNT(*)::int FROM "Workshop") AS workshops,
          (SELECT COUNT(*)::int FROM "User") AS users,
          (SELECT COUNT(*)::int FROM "Registration") AS registrations
      `;

      return counts;
    },
    ADMIN_TTL
  );

export const getSitemapEntries = () =>
  cachedQuery(
    "sitemap:entries",
    () =>
      Promise.all([
        prisma.event.findMany({ select: { id: true, updatedAt: true } }),
        prisma.workshop.findMany({ select: { id: true, updatedAt: true } }),
      ]),
    60_000
  );
