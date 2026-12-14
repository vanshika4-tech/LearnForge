import React, { useState } from "react";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";

export default function Profile({ user, onLogout, onSave, subject }) {
  const [editing, setEditing] = useState(false);
  const [branch, setBranch] = useState("");
  const [semester, setSemester] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const startEditing = () => {
    setBranch(user.branch ?? "");
    setSemester(String(user.semester ?? ""));
    setSaved(false);
    setError("");
    setEditing(true);
  };

  const submit = (event) => {
    event.preventDefault();
    const nextBranch = branch.trim();
    const nextSemester = semester.trim();
    if (!nextBranch || !nextSemester) {
      setError("Enter your branch and semester.");
      return;
    }
    try {
      onSave({ branch: nextBranch, semester: nextSemester });
      setEditing(false);
      setSaved(true);
    } catch {
      setError("Your browser could not save these profile details.");
    }
  };
  const rows = [
    ["Branch", user.branch],
    ["Semester", user.semester],
    ["Active subject", subject ?? user.subject]
  ];

  return (
    <div style={{ maxWidth: 520 }}>
      <div className="pageh"><h1 style={{ fontSize: 25 }}>Profile</h1></div>

      <Card>
        <div className="row">
          <span className="dot" style={{ width: 48, height: 48, borderRadius: 14, fontSize: 19 }}>
            {user.name[0]}
          </span>
          <span>
            <div style={{ fontWeight: 600, fontSize: 17 }}>{user.name}</div>
            <div className="muted" style={{ fontSize: 14 }}>{user.email}</div>
          </span>
        </div>

        <div style={{ marginTop: 18 }}>
          {rows.map(([label, value]) => (
            <div key={label} className="row" style={{ justifyContent: "space-between", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
              <span className="muted" style={{ fontSize: 14 }}>{label}</span>
              <b style={{ fontWeight: 500 }}>{value || "Not provided"}</b>
            </div>
          ))}
        </div>
        {editing ? (
          <form onSubmit={submit} style={{ marginTop: 16 }}>
            <label className="field">
              <span>Branch</span>
              <input value={branch} onChange={(event) => setBranch(event.target.value)} maxLength={100} required />
            </label>
            <label className="field">
              <span>Semester</span>
              <input value={semester} onChange={(event) => setSemester(event.target.value)} maxLength={10} required />
            </label>
            {error && <p className="err" role="alert">{error}</p>}
            <div className="row" style={{ flexWrap: "wrap" }}>
              <Btn type="submit">Save details</Btn>
              <Btn type="button" variant="ghost" onClick={() => setEditing(false)}>Cancel</Btn>
            </div>
          </form>
        ) : (
          <Btn type="button" variant="ghost" style={{ marginTop: 12 }} onClick={startEditing}>Edit details</Btn>
        )}
        {saved && <p role="status">Profile details saved.</p>}
      </Card>

      <Btn variant="ghost" style={{ marginTop: 16 }} onClick={onLogout}>Log out</Btn>
    </div>
  );
}
