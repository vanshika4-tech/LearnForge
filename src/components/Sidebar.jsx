import React from "react";
import Btn from "./Btn.jsx";

export const NAV = [
  ["dashboard", "Dashboard", "▦"],
  ["material", "Study material", "🗂"],
  ["topics", "Important topics", "★"],
  ["learn", "Learn", "▤"],
  ["audio", "Audio lectures", "🎧"],
  ["quiz", "Quizzes", "✎"],
  ["progress", "Progress", "📈"],
  ["profile", "Profile", "👤"]
];

export default function Sidebar({ page, go, open, onLogout, subjects = [], selectedSubjectId, onSubjectChange }) {
  return (
    <aside className={"side" + (open ? " open" : "")}>
      <div className="logo"><span className="dot">L</span>LearnForge</div>

      <div className="sidebar-subject">
        <div className="muted" style={{fontSize:11.5,fontWeight:600,marginBottom:6}}>STUDYING</div>
        <select className="side-select" value={selectedSubjectId || ""} onChange={(e) => onSubjectChange(e.target.value)}>
          {subjects.map((s) => <option key={s.id} value={s.id}>{s.course} · {s.shortName}</option>)}
        </select>
        <button className="side-add" onClick={() => go("material")}>＋ Add / manage subjects</button>
      </div>

      {NAV.map(([key, label, icon]) => (
        <button key={key} className={"nav" + (page === key ? " on" : "")} onClick={() => go(key)}>
          <span aria-hidden="true">{icon}</span>{label}
        </button>
      ))}

      <button className="nav" style={{ marginTop: 6 }} onClick={onLogout}>
        <span aria-hidden="true">⎋</span>Log out
      </button>

      <div className="sidebar-cta">
        <div style={{ fontSize: 13.5, fontWeight: 600 }}>Notes + PYQs</div>
        <p className="muted" style={{ fontSize: 12.5, margin: "5px 0 10px" }}>
          Add another paper set to sharpen topic frequency.
        </p>
        <Btn size="sm" full onClick={() => go("upload")}>Upload material</Btn>
      </div>
    </aside>
  );
}
