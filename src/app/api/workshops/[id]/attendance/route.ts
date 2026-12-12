import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { invalidateCachedQueries } from "@/lib/cache";
import { isUniqueConstraintError } from "@/lib/db-errors";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { id: workshopId } = await params;
    const { userId } = await req.json();

    const workshop = await prisma.workshop.findUnique({
      where: { id: workshopId },
      select: { status: true },
    });
    if (!workshop) return NextResponse.json({ message: "Workshop not found" }, { status: 404 });

    if (workshop.status !== "ONGOING") {
      return NextResponse.json({ message: "Attendance can only be marked during ongoing workshops" }, { status: 400 });
    }

    // Insert attendance and flip the registration status atomically in one
    // round-trip (a Prisma transaction costs several remote round-trips).
    const attendanceId = crypto.randomUUID();

    const [attendance] = await prisma.$queryRaw<
      { id: string; userId: string; eventId: string | null; workshopId: string | null; verifiedById: string; timestamp: Date }[]
    >`
      WITH inserted AS (
        INSERT INTO "Attendance" ("id", "userId", "eventId", "workshopId", "verifiedById")
        VALUES (${attendanceId}, ${userId}, NULL, ${workshopId}, ${(session.user as any).id})
        RETURNING "id", "userId", "eventId", "workshopId", "verifiedById", "timestamp"
      ), updated AS (
        UPDATE "Registration"
        SET "status" = 'ATTENDED', "updatedAt" = now()
        WHERE "userId" = ${userId} AND "workshopId" = ${workshopId}
      )
      SELECT * FROM inserted
    `;

    invalidateCachedQueries();

    return NextResponse.json(attendance);
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ message: "Attendance is already marked" }, { status: 200 });
    }
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { id: workshopId } = await params;
    const url = new URL(req.url);
    const userId = url.searchParams.get("userId");

    if (!userId) {
      return NextResponse.json({ message: "Missing userId" }, { status: 400 });
    }

    await prisma.$executeRaw`
      WITH deleted AS (
        DELETE FROM "Attendance"
        WHERE "userId" = ${userId} AND "workshopId" = ${workshopId}
      )
      UPDATE "Registration"
      SET "status" = 'REGISTERED', "updatedAt" = now()
      WHERE "userId" = ${userId} AND "workshopId" = ${workshopId}
    `;

    invalidateCachedQueries();

    return NextResponse.json({ message: "Attendance removed" });
  } catch (error) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}

