import React from "react";

/** Thin gradient progress bar. `value` is 0-100. */
export default function ProgressBar({ value = 0 }) {
  const safe = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="bar" role="progressbar" aria-valuenow={Math.round(safe)} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: safe + "%" }} />
    </div>
  );
}
