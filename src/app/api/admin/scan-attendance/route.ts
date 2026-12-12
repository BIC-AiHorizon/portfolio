import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { invalidateCachedQueries } from "@/lib/cache";
import { isUniqueConstraintError } from "@/lib/db-errors";

/**
 * POST /api/admin/scan-attendance
 * Admin scans a user's QR code to mark attendance.
 * QR format: AIHORIZON:EVENT:<eventId>:USER:<userId>
 *         or AIHORIZON:WORKSHOP:<workshopId>:USER:<userId>
 */
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { qrData } = await req.json();

    if (!qrData || typeof qrData !== "string") {
      return NextResponse.json({ message: "Invalid QR data" }, { status: 400 });
    }

    // Parse QR format: AIHORIZON:EVENT:<id>:USER:<id> or AIHORIZON:WORKSHOP:<id>:USER:<id>
    const match = qrData.match(/^AIHORIZON:(EVENT|WORKSHOP):([^:]+):USER:([^:]+)$/);
    if (!match) {
      return NextResponse.json(
        { message: "Invalid QR code format. Not an AI Horizon registration QR." },
        { status: 400 }
      );
    }

    const type = match[1].toLowerCase(); // "event" or "workshop"
    const itemId = match[2];
    const userId = match[3];

    // All of these lookups are independent, so run them together instead of
    // paying sequential cross-region round-trips.
    const registrationWhere = type === "workshop"
      ? { userId, workshopId: itemId }
      : { userId, eventId: itemId };

    const attendanceWhere = type === "workshop"
      ? { userId_workshopId: { userId, workshopId: itemId } }
      : { userId_eventId: { userId, eventId: itemId } };

    const [item, user, registration, existingAttendance] = await Promise.all([
      type === "workshop"
        ? prisma.workshop.findUnique({ where: { id: itemId } })
        : prisma.event.findUnique({ where: { id: itemId } }),
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true },
      }),
      prisma.registration.findFirst({
        where: registrationWhere,
        select: { id: true },
      }),
      prisma.attendance.findUnique({
        where: attendanceWhere as any,
      }),
    ]);

    if (!item) {
      return NextResponse.json(
        { message: `${type === "workshop" ? "Workshop" : "Event"} not found` },
        { status: 404 }
      );
    }

    if (item.status !== "ONGOING" && item.status !== "OPEN_FOR_REGISTRATION") {
      return NextResponse.json(
        { message: `This ${type} is not currently active. Attendance can only be marked for ongoing or open ${type}s.` },
        { status: 400 }
      );
    }

    if (!user) {
      return NextResponse.json({ message: "User not found" }, { status: 404 });
    }

    if (!registration) {
      return NextResponse.json(
        { message: `${user.name} is not registered for this ${type}` },
        { status: 400 }
      );
    }

    if (existingAttendance) {
      return NextResponse.json({
        message: `${user.name} already has attendance marked`,
        alreadyMarked: true,
        user: { name: user.name, email: user.email },
        timestamp: existingAttendance.timestamp,
      }, { status: 200 });
    }

    // Insert the attendance and flip the registration status in a single
    // round-trip. The data-modifying CTE runs atomically inside Postgres,
    // which is much faster than Prisma's multi-statement transaction through
    // the remote pooler.
    const registrationFilter = type === "workshop"
      ? Prisma.sql`"workshopId" = ${itemId}`
      : Prisma.sql`"eventId" = ${itemId}`;

    const attendanceId = crypto.randomUUID();

    const [attendance] = await prisma.$queryRaw<
      { id: string; userId: string; eventId: string | null; workshopId: string | null; verifiedById: string; timestamp: Date }[]
    >`
      WITH inserted AS (
        INSERT INTO "Attendance" ("id", "userId", "eventId", "workshopId", "verifiedById")
        VALUES (
          ${attendanceId},
          ${userId},
          ${type === "event" ? itemId : null},
          ${type === "workshop" ? itemId : null},
          ${(session.user as any).id}
        )
        RETURNING "id", "userId", "eventId", "workshopId", "verifiedById", "timestamp"
      ), updated AS (
        UPDATE "Registration"
        SET "status" = 'ATTENDED', "updatedAt" = now()
        WHERE "userId" = ${userId} AND ${registrationFilter}
      )
      SELECT * FROM inserted
    `;

    invalidateCachedQueries();

    return NextResponse.json({
      success: true,
      user: { name: user.name, email: user.email },
      itemTitle: item.title,
      type,
      timestamp: attendance.timestamp,
    }, { status: 201 });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return NextResponse.json({ message: "Attendance is already marked", alreadyMarked: true }, { status: 200 });
    }
    console.error("Scan Attendance Error:", error);
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
