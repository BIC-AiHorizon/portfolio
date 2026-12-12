import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { checkAudienceAccess } from "@/lib/audience";
import { getQrFriendlyError } from "@/lib/qr-errors";

export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session) {
      return NextResponse.json(
        { message: "You must be logged in to register" },
        { status: 401 }
      );
    }

    const { id } = await params;
    const userId = (session.user as any).id;
    const url = new URL(_req.url);
    const type = url.searchParams.get("type") || "event";

    let item;
    if (type === "workshop") {
      item = await prisma.workshop.findUnique({ where: { id } });
    } else {
      item = await prisma.event.findUnique({ where: { id } });
    }

    if (!item) {
      return NextResponse.json({ message: `${type === 'workshop' ? 'Workshop' : 'Event'} not found` }, { status: 404 });
    }

    if (item.status !== "OPEN_FOR_REGISTRATION") {
      return NextResponse.json(
        { message: `Registration is closed for this ${type}` },
        { status: 400 }
      );
    }

    if (!item.showQr) {
      return NextResponse.json(
        { message: `QR registration is currently disabled for this ${type}` },
        { status: 403 }
      );
    }

    const audienceCheck = await checkAudienceAccess(
      userId,
      session.user?.email || "",
      item.audienceType,
      type
    );
    if (!audienceCheck.allowed) {
      return NextResponse.json({ message: audienceCheck.message }, { status: 403 });
    }

    const registration = await prisma.registration.create({
      data: { 
        userId, 
        eventId: type === "event" ? id : null,
        workshopId: type === "workshop" ? id : null,
        status: "REGISTERED" 
      },
    });

    return NextResponse.json(
      { success: true, registration, eventTitle: item.title },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { message: "You are already registered", alreadyRegistered: true },
        { status: 200 }
      );
    }
    console.error("QR Register Error:", error);
    const friendlyError = getQrFriendlyError(error);
    if (friendlyError) {
      return NextResponse.json(
        { message: friendlyError.message },
        { status: friendlyError.status }
      );
    }
    return NextResponse.json(
      { message: "Internal server error" },
      { status: 500 }
    );
  }
}
