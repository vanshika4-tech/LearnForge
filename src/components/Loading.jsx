import React from "react";
import Card from "./Card.jsx";

/** Loading state. */
export function Loading({ label }) {
  return (
    <div style={{ padding: 40, textAlign: "center" }} className="muted">
      {label || "Loading…"}
    </div>
  );
}

/** Empty state — always offers a way forward. */
export function Empty({ title, note, action }) {
  return (
    <Card style={{ textAlign: "center", padding: 40 }}>
      <h3>{title}</h3>
      <p className="muted" style={{ margin: "8px 0 16px" }}>{note}</p>
      {action}
    </Card>
  );
}

/** Error state. */
export function ErrorState({ note, onRetry }) {
  return (
    <Card style={{ textAlign: "center", padding: 32 }}>
      <h3>Something went wrong</h3>
      <p className="muted" style={{ margin: "8px 0 16px" }}>{note || "The request did not complete."}</p>
      {onRetry && <button className="btn" onClick={onRetry}>Try again</button>}
    </Card>
  );
}

/** Centered dialog. Click the backdrop to dismiss. */
export function Modal({ title, children, onClose }) {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="card" style={{ maxWidth: 420, width: "100%" }} onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <div style={{ marginTop: 10 }}>{children}</div>
      </div>
    </div>
  );
}

export default Loading;
