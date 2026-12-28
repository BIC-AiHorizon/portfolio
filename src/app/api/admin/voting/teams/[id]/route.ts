import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const teamSchema = z.object({
  name: z.string().trim().min(1).max(100),
  solution: z.string().trim().min(1).max(3000),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ message: "Invalid request body." }, { status: 400 });
    }

    const parsed = teamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Team name (max 100 chars) and team solution (max 3000 chars) are required." },
        { status: 400 }
      );
    }

    const team = await prisma.team.update({
      where: { id },
      data: {
        name: parsed.data.name,
        solution: parsed.data.solution,
      },
    });

    return NextResponse.json({ team });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ message: "Team not found." }, { status: 404 });
    }
    console.error("Update team error:", error);
    return NextResponse.json({ message: "Could not update the team." }, { status: 500 });
  }
}

export async function DELETE(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

    const { id } = await params;

    await prisma.team.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ message: "Team not found." }, { status: 404 });
    }
    console.error("Delete team error:", error);
    return NextResponse.json({ message: "Could not delete the team." }, { status: 500 });
  }
}
