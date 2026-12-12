import styles from "./Admin.module.css";

export default function AdminLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div style={{ width: "100%" }}>
          <div className="skeleton" style={{ height: "38px", width: "260px", marginBottom: "0.75rem" }} />
          <div className="skeleton" style={{ height: "18px", width: "320px", maxWidth: "100%" }} />
        </div>
      </div>

      <div className={styles.stats}>
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className={`${styles.statCard} glass-card`}>
            <div className="skeleton" style={{ width: "42px", height: "42px", borderRadius: "10px" }} />
            <div style={{ flex: 1 }}>
              <div className="skeleton" style={{ height: "26px", width: "60px", marginBottom: "0.4rem" }} />
              <div className="skeleton" style={{ height: "14px", width: "80px" }} />
            </div>
          </div>
        ))}
      </div>

      <div className="glass-card" style={{ padding: "1.25rem", marginTop: "1.5rem" }}>
        <div className="skeleton" style={{ height: "22px", width: "180px", marginBottom: "1.25rem" }} />
        {[1, 2, 3, 4, 5].map((i) => (
          <div key={i} style={{ display: "flex", gap: "1rem", marginBottom: "0.9rem" }}>
            <div className="skeleton" style={{ height: "18px", flex: 2 }} />
            <div className="skeleton" style={{ height: "18px", flex: 1 }} />
            <div className="skeleton" style={{ height: "18px", flex: 1 }} />
          </div>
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
