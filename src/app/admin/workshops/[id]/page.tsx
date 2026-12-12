import prisma from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { redirect, notFound } from "next/navigation";
import styles from "./AdminWorkshopDetail.module.css";
import { SearchInput } from "@/components/admin/SearchInput";
import { StatusUpdater } from "@/components/admin/StatusUpdater";
import { AttendanceMarker } from "@/components/admin/AttendanceMarker";
import { MediaUpload } from "@/components/admin/MediaUpload";
import { DeleteMediaButton } from "@/components/admin/DeleteMediaButton";
import { AdminDeleteButton } from "@/components/admin/AdminDeleteButton";
import { ManualEnrollmentForm } from "@/components/admin/ManualEnrollmentForm";
import { RemoveRegistrationButton } from "@/components/admin/RemoveRegistrationButton";
import { RealtimeRefresher } from "@/components/admin/RealtimeRefresher";
import Link from "next/link";

export default async function AdminWorkshopDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ users?: string }>;
}) {
  const session = await getServerSession(authOptions);
  if (!session || (session.user as any).role !== "ADMIN") redirect("/");

  const { id } = await params;
  const userQuery = ((await searchParams).users || "").trim();

  // Fetch each relation independently so the remote database round-trips run
  // in parallel instead of one after another.
  const [workshop, registrations, attendances, media] = await Promise.all([
    prisma.workshop.findUnique({ where: { id } }),
    prisma.registration.findMany({
      where: {
        workshopId: id,
        ...(userQuery
          ? {
              user: {
                OR: [
                  { name: { contains: userQuery, mode: "insensitive" } },
                  { email: { contains: userQuery, mode: "insensitive" } },
                ],
              },
            }
          : {}),
      },
      select: {
        id: true,
        userId: true,
        createdAt: true,
        status: true,
        user: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.attendance.findMany({
      where: { workshopId: id },
      select: { userId: true, timestamp: true },
    }),
    prisma.media.findMany({
      where: { workshopId: id },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  if (!workshop) notFound();

  const attendeeIds = new Set(attendances.map((a) => a.userId));

  // Build attendance timestamp lookup
  const attendanceTimestamps = new Map<string, Date>();
  for (const att of attendances) {
    attendanceTimestamps.set(att.userId, att.timestamp);
  }

  return (
    <div className={styles.page}>
      {/* Live attendance only matters while an item is ongoing; open items
          just need new registrations, and completed items are frozen. */}
      {workshop.status !== "COMPLETED" && (
        <RealtimeRefresher intervalMs={workshop.status === "ONGOING" ? 5000 : 15000} />
      )}
      <header className={styles.header}>
        <div className={styles.headerTop}>
          <div className={styles.headerTitle}>
            <p className={styles.breadcrumb}>Admin / Workshops / {id.substring(0, 8)}</p>
            <h1>{workshop.title}</h1>
          </div>
          <div className={styles.primaryActions}>
            <AdminDeleteButton id={id} type="workshop" />
            <Link href={`/admin/workshops/edit/${id}`} className="btn-secondary" style={{ padding: "0.5rem 1rem" }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" style={{ marginRight: "0.5rem", display: "inline-block" }}><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              Edit Workshop
            </Link>
          </div>
        </div>
        <div className={styles.utilityGrid}>
          <StatusUpdater id={id} type="workshop" currentStatus={workshop.status} />
        </div>
      </header>

      <div className={styles.stats}>
        <div className={`${styles.statCard} glass-card`}>
          <h3>Enrolled Students</h3>
          <p>{registrations.length}</p>
        </div>
        <div className={`${styles.statCard} glass-card`} style={{ color: "var(--success)" }}>
          <h3>Verified Attendees</h3>
          <p>{attendances.length}</p>
        </div>
      </div>

      <div className={styles.grid}>
        <div className={styles.main}>

          <section className={styles.section}>
            <div className={styles.sectionHeader}>
              <h2>Enrollment List</h2>
            </div>
            <div className={styles.sectionToolbar}>
              <ManualEnrollmentForm workshopId={id} />
              <SearchInput placeholder="Search enrolled users..." queryKey="users" />
            </div>
            <div className={`${styles.tableWrapper} glass-card`}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>Student Name</th>
                    <th>User ID</th>
                    <th>Status</th>
                    <th>Verification</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {registrations.map((reg) => {
                    const isPresent = attendeeIds.has(reg.userId);
                    return (
                      <tr key={reg.id}>
                        <td>
                          <div className={styles.userName}>{reg.user.name}</div>
                          <div className={styles.userEmail}>{reg.user.email}</div>
                        </td>
                        <td><code className={styles.nodeId}>{reg.userId.substring(0, 8)}</code></td>
                        <td>
                          {isPresent ? (
                            <span className={styles.attended}>VERIFIED</span>
                          ) : (
                            <span className={styles.registered}>ENROLLED</span>
                          )}
                        </td>
                        <td>
                          <AttendanceMarker
                            workshopId={id}
                            userId={reg.userId}
                            isAttended={isPresent}
                            disabled={workshop.status !== "ONGOING"}
                          />
                        </td>
                        <td>
                          <RemoveRegistrationButton userId={reg.userId} workshopId={id} />
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
                {registrations.length === 0 && (
                  <p className={styles.noData}>{userQuery ? "No matching enrollments found." : "No enrollments yet."}</p>
                )}
              </div>
          </section>
        </div>

        <aside className={styles.sidebar}>
          <section className={styles.section}>
            <h2>Workshop Assets</h2>
            <div className={`${styles.mediaSection} glass-card`}>
              <div className={styles.mediaGrid}>
                {media.map((m) => (
                  <div key={m.id} className={styles.mediaItem} style={{ position: "relative" }}>
                    <DeleteMediaButton id={m.id} />
                    <img src={m.url} alt="Workshop Media" />
                  </div>
                ))}
              </div>
              <MediaUpload id={id} type="workshop" />
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
