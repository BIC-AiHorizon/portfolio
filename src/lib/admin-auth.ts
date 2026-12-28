import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";

/** Returns the session only when the signed-in user is an admin. */
export async function getAdminSession() {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as { role?: string }).role !== "ADMIN") {
    return null;
  }
  return session;
}
