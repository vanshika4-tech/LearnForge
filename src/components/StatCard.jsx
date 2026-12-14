import React from "react";

/** Small number tile used on the dashboard and progress page. */
export default function StatCard({ label, value, sub }) {
  return (
    <div className="stat">
      <span className="muted" style={{ fontSize: 13.5 }}>{label}</span>
      <b>{value}</b>
      {sub && <span className="muted" style={{ fontSize: 12.5 }}>{sub}</span>}
    </div>
  );
}
