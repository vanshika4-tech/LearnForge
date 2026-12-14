import React from "react";

/**
 * Standard button.
 * variant: "" (primary) | "ghost" | "soft"
 * size:    "" (default) | "sm"
 * full:    stretch to container width
 */
export default function Btn({ children, variant = "", size = "", full = false, className = "", ...rest }) {
  const classes = ["btn", variant, size, full ? "full" : "", className].filter(Boolean).join(" ");
  return (
    <button className={classes} {...rest}>
      {children}
    </button>
  );
}
