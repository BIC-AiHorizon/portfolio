import { NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import prisma from "@/lib/prisma";

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || (session.user as any).role !== "ADMIN") {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;

    // deleteMany returns a count, so one round-trip handles both the
    // existence check and the delete.
    const { count } = await prisma.media.deleteMany({
      where: { id },
    });

    if (count === 0) {
      return NextResponse.json({ message: "Media not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Media deleted" });
  } catch (error) {
    return NextResponse.json({ message: "Internal server error" }, { status: 500 });
  }
}
