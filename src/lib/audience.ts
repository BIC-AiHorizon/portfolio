import prisma from "./prisma";

export const COLLEGE_DOMAIN = "bicnepal.edu.np";

export type AudienceCheck = {
  allowed: boolean;
  message: string;
};

/**
 * Audience eligibility check shared by every registration entry point.
 * Members-only events verify the role from the database instead of trusting
 * a possibly stale JWT.
 */
export async function checkAudienceAccess(
  userId: string,
  email: string,
  audienceType: string,
  itemLabel = "event"
): Promise<AudienceCheck> {
  const normalizedEmail = email.toLowerCase();
  const isCollegeEmail = normalizedEmail.endsWith(`@${COLLEGE_DOMAIN}`);
  const isGmail = normalizedEmail.endsWith("@gmail.com");

  switch (audienceType) {
    case "COLLEGE_ONLY":
      if (!isCollegeEmail) {
        return {
          allowed: false,
          message: `This ${itemLabel} is for college members only (@${COLLEGE_DOMAIN})`,
        };
      }
      break;
    case "PUBLIC_ONLY":
      if (!isGmail) {
        return {
          allowed: false,
          message: `This ${itemLabel} is for the general public only (@gmail.com)`,
        };
      }
      break;
    case "MEMBERS_ONLY": {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      if (!user || (user.role !== "MEMBER" && user.role !== "ADMIN")) {
        return {
          allowed: false,
          message: `This ${itemLabel} is for AI Horizon members only`,
        };
      }
      break;
    }
    case "BOTH":
    default:
      break;
  }

  return { allowed: true, message: "" };
}
