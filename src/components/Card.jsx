import React from "react";

/** Plain white surface used for every block of content. */
export default function Card({ children, style, className = "" }) {
  return (
    <div className={`card ${className}`.trim()} style={style}>
      {children}
    </div>
  );
}
