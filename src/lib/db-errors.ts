import { Prisma } from "@prisma/client";

/**
 * Prisma maps unique violations from model operations to P2002, but raw
 * queries surface the underlying Postgres error as P2010. This helper
 * recognises both shapes.
 */
export function isUniqueConstraintError(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code === "P2002") return true;
  return (
    error.code === "P2010" &&
    (error.meta as { code?: string } | undefined)?.code === "23505"
  );
}
