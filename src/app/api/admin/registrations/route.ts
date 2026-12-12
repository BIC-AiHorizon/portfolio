import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { invalidateCachedQueries } from "@/lib/cache";
import { isUniqueConstraintError } from "@/lib/db-errors";

export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { email, eventId, workshopId } = await req.json();

    if (!email || (!eventId && !workshopId)) {
      return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
    }

    // Insert only when the email belongs to an existing user, in one
    // round-trip. An empty result means the user was not found.
    const registrationId = crypto.randomUUID();
    const [registration] = await prisma.$queryRaw<
      { id: string; userId: string; eventId: string | null; workshopId: string | null; status: string }[]
    >`
      INSERT INTO "Registration" ("id", "userId", "eventId", "workshopId", "status", "createdAt", "updatedAt")
      SELECT
        ${registrationId},
        u."id",
        ${eventId ?? null},
        ${workshopId ?? null},
        'REGISTERED',
        now(),
        now()
      FROM "User" u
      WHERE u."email" = ${email}
      RETURNING "id", "userId", "eventId", "workshopId", "status"
    `;

    if (!registration) {
      return NextResponse.json({ message: "User not found with this email" }, { status: 404 });
    }

    invalidateCachedQueries();

    return NextResponse.json(registration, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ message: "User is already registered" }, { status: 400 });
    }
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const url = new URL(req.url);
    const userId = url.searchParams.get("userId");
    const eventId = url.searchParams.get("eventId");
    const workshopId = url.searchParams.get("workshopId");

    if (!userId || (!eventId && !workshopId)) {
      return NextResponse.json({ message: "Missing required fields" }, { status: 400 });
    }

    // Delete attendance + registration atomically in one round-trip so the
    // admin UI doesn't wait on two sequential remote queries.
    const filter = eventId
      ? Prisma.sql`"eventId" = ${eventId}`
      : Prisma.sql`"workshopId" = ${workshopId}`;

    await prisma.$executeRaw`
      WITH deleted AS (
        DELETE FROM "Attendance"
        WHERE "userId" = ${userId} AND ${filter}
      )
      DELETE FROM "Registration"
      WHERE "userId" = ${userId} AND ${filter}
    `;

    invalidateCachedQueries();

    return NextResponse.json({ message: "Registration deleted successfully" });
  } catch (error) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
