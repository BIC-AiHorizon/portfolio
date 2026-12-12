import prisma from "@/lib/prisma";
import { cachedQuery } from "@/lib/cache";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import styles from "./AdminWorkshops.module.css";

export default async function AdminWorkshopsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const session = await getServerSession(authOptions);

  if (!session || (session.user as any).role !== "ADMIN") {
    redirect("/");
  }

  const query = ((await searchParams).q || "").trim();

  const workshops = await cachedQuery(
    `admin:workshops:${query}`,
    () =>
      prisma.workshop.findMany({
        where: query
          ? {
              OR: [
                { title: { contains: query, mode: "insensitive" } },
                { description: { contains: query, mode: "insensitive" } },
                { speakers: { contains: query, mode: "insensitive" } },
              ],
            }
          : undefined,
        orderBy: { startDate: "desc" },
        select: {
          id: true,
          title: true,
          schedule: true,
          startDate: true,
          status: true,
          _count: {
            select: { registrations: true, attendances: true },
          },
        },
      }),
    10_000
  );

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <h1 className="section-title">Workshop Management</h1>
        <div className={styles.headerActions}>
          <form className={styles.searchForm}>
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Search workshops..."
              className={styles.searchInput}
            />
            <button type="submit" className="btn-secondary">Search</button>
          </form>
          <Link href="/admin/workshops/new" className="btn-primary">
            + Create Workshop
          </Link>
        </div>
      </div>

      <div className={`${styles.tableWrapper} glass-card`}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Workshop Title</th>
              <th>Schedule</th>
              <th>Status</th>
              <th>Registrations</th>
              <th>Attendees</th>
              <th>Manage</th>
            </tr>
          </thead>
          <tbody>
            {workshops.map((workshop) => (
              <tr key={workshop.id}>
                <td className={styles.titleCell}>
                  <span>{workshop.title}</span>
                </td>
                <td className={styles.dateCell}>
                  {workshop.schedule || workshop.startDate 
                    ? new Date(workshop.schedule || workshop.startDate!).toLocaleDateString() 
                    : "TBD"}
                </td>
                <td>
                  <span className={styles.status} data-status={workshop.status}>
                    {workshop.status.replace(/_/g, " ")}
                  </span>
                </td>
                <td>{workshop._count.registrations}</td>
                <td>{workshop._count.attendances}</td>
                <td className={styles.actions}>
                  <Link href={`/admin/workshops/${workshop.id}`}>Manage</Link>
                  <Link href={`/workshops/${workshop.id}`} target="_blank" className={styles.viewLink}>Live</Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {workshops.length === 0 && <div className={styles.empty}>{query ? "No matching workshops found." : "No workshops initialized."}</div>}
      </div>
    </div>
  );
}
