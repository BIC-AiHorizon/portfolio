import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { getAdminSession } from "@/lib/admin-auth";

const teamSchema = z.object({
  name: z.string().trim().min(1).max(100),
  solution: z.string().trim().min(1).max(3000),
});

export async function POST(req: Request) {
  try {
    const session = await getAdminSession();
    if (!session) {
      return NextResponse.json({ message: "Unauthorized" }, { status: 403 });
    }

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

    const team = await prisma.team.create({
      data: {
        name: parsed.data.name,
        solution: parsed.data.solution,
      },
    });

    return NextResponse.json({ team }, { status: 201 });
  } catch (error) {
    console.error("Create team error:", error);
    return NextResponse.json({ message: "Could not add the team." }, { status: 500 });
  }
}
