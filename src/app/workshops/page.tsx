import { getWorkshopsList } from "@/lib/data";
import Link from "next/link";
import styles from "./Workshops.module.css";
import { CalendarIcon } from "@/components/icons";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Workshops",
  description:
    "Hands-on AI workshops at AI Horizon — covering machine learning, deep learning, NLP, computer vision, and more at BIC Nepal.",
  alternates: { canonical: "/workshops" },
};

export const revalidate = 60;

const STATUS_LABEL: Record<string, string> = {
  OPEN_FOR_REGISTRATION: "Open",
  ONGOING: "Ongoing",
  COMPLETED: "Completed",
};

type WorkshopListItem = Awaited<ReturnType<typeof getWorkshopsList>>[number];

function getWorkshopDateLabel(workshop: WorkshopListItem) {
  const start = workshop.startDate || workshop.schedule;
  if (!start) return "Date TBD";

  const startLabel = new Date(start).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  if (workshop.eventType !== "MULTIPLE_DAY" || !workshop.endDate) {
    return startLabel;
  }

  const endLabel = new Date(workshop.endDate).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return `${new Date(start).toLocaleDateString("en-US", { month: "short", day: "numeric" })} - ${endLabel}`;
}

export default async function WorkshopsPage() {
  const workshops = await getWorkshopsList();

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1 className="section-title">Workshops</h1>
          <p className={styles.pageDesc}>Hands-on training sessions covering everything from ML basics to production AI systems.</p>
        </div>
        <div className={styles.filterBar}>
          <span className={styles.count}>{workshops.length} total</span>
        </div>
      </div>

      {workshops.length === 0 ? (
        <div className="empty-state">
          <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M12 2L2 7l10 5 10-5-10-5z"/><path d="M2 17l10 5 10-5"/><path d="M2 12l10 5 10-5"/></svg>
          <h3>No Workshops Scheduled</h3>
          <p>New learning opportunities are coming soon. Stay tuned!</p>
        </div>
      ) : (
        <div className={styles.grid}>
          {workshops.map((workshop) => (
            <div key={workshop.id} className={`${styles.card} glass-card`}>
              <div className={styles.cardTop}>
                <span className={`badge ${
                  workshop.status === "OPEN_FOR_REGISTRATION" ? "badge-open" :
                  workshop.status === "ONGOING" ? "badge-ongoing" : "badge-completed"
                }`}>
                  {(workshop.status === "OPEN_FOR_REGISTRATION" || workshop.status === "ONGOING") && <span className={styles.liveDot} />}
                  {STATUS_LABEL[workshop.status]}
                </span>
              </div>
              <h2 className={styles.cardTitle}>{workshop.title}</h2>
              <div className={styles.schedule}>
                <span className={styles.scheduleItem}>
                  <CalendarIcon />
                  <span>{getWorkshopDateLabel(workshop)}</span>
                </span>
                {workshop.startTime && (
                  <span className={styles.scheduleItem}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                    <span>{workshop.startTime} - {workshop.endTime}</span>
                  </span>
                )}
              </div>
              {workshop.speakers && (
                <div className={styles.conductedBy}>
                  Speaker: <strong>{workshop.speakers}</strong>
                </div>
              )}
              <Link href={`/workshops/${workshop.id}`} className={styles.viewBtn}>
                Learn More
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
