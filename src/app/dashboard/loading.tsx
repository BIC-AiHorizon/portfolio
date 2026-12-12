import styles from "./Dashboard.module.css";

export default function DashboardLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <div className="skeleton" style={{ height: "38px", width: "280px", marginBottom: "0.75rem" }} />
          <div className="skeleton" style={{ height: "18px", width: "340px", maxWidth: "100%" }} />
        </div>
      </div>

      <div className={styles.statsGrid}>
        {[1, 2].map((row) => (
          <div key={row} className={styles.statsRow}>
            {[1, 2].map((i) => (
              <div key={i} className={`${styles.statCard} glass-card`}>
                <div className="skeleton" style={{ width: "42px", height: "42px", borderRadius: "10px" }} />
                <div style={{ flex: 1 }}>
                  <div className="skeleton" style={{ height: "26px", width: "60px", marginBottom: "0.4rem" }} />
                  <div className="skeleton" style={{ height: "14px", width: "90px" }} />
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div className="glass-card" style={{ padding: "1.5rem", marginTop: "1.5rem" }}>
        <div className="skeleton" style={{ height: "24px", width: "200px", marginBottom: "1.25rem" }} />
        {[1, 2, 3].map((i) => (
          <div key={i} className="skeleton" style={{ height: "64px", marginBottom: "0.75rem", borderRadius: "12px" }} />
        ))}
      </div>

      <style>{`
        .skeleton {
          background: linear-gradient(90deg, var(--bg-card-2) 25%, var(--border) 50%, var(--bg-card-2) 75%);
          background-size: 200% 100%;
          animation: shimmer 2s infinite linear;
          border-radius: 8px;
        }
        @keyframes shimmer {
          from { background-position: 200% 0; }
          to { background-position: -200% 0; }
        }
      `}</style>
    </div>
  );
}
