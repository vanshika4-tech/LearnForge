import React, { useState } from "react";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";
import { Empty, Modal } from "../components/Loading.jsx";

export default function Material({ files, go, selectedSubject, subjects, selectedSubjectId, onSubjectChange, onAddSubject }) {
  const [showAdd, setShowAdd] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [courseId, setCourseId] = useState("");
  const [subjectName, setSubjectName] = useState("");

  const addSubject = async (event) => {
    event.preventDefault();
    if (saving) return;
    const course = courseId.trim();
    const name = subjectName.trim();
    if (!course || !name) return setError("Enter a course ID and subject name.");
    setError("");
    setSaving(true);
    try {
      await onAddSubject(course, name);
      setShowAdd(false);
    } catch (error) {
      setError(error.message);
    } finally {
      setSaving(false);
    }
  };
  const groups = [
    { kind: "notes", title: "Class notes" },
    { kind: "pyq", title: "Previous year questions" }
  ];
  const courseGroups = subjects.reduce((acc, s) => {
    (acc[s.course] ||= []).push(s);
    return acc;
  }, Object.create(null));

  return (
    <>
      <div className="pageh">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 25 }}>Study material</h1>
            <p>Organise your courses and keep every subject's material separate.</p>
          </div>
          <Btn onClick={() => { setError(""); setCourseId(""); setSubjectName(""); setShowAdd(true); }}>＋ Add subject</Btn>
        </div>
      </div>

      <Card style={{ marginBottom: 18, padding: 16 }}>
        <div className="subject-head">
          <div>
            <div className="muted" style={{ fontSize: 12.5 }}>CURRENT SUBJECT</div>
            <b style={{ fontSize: 17 }}>{selectedSubject?.name || "Select a subject"}</b>
          </div>
          <select className="subject-select" value={selectedSubjectId ?? ""} onChange={(e) => onSubjectChange(e.target.value)}>
            {Object.entries(courseGroups).map(([course, list]) => (
              <optgroup label={course} key={course}>
                {list.map((s) => <option value={s.id} key={s.id}>{s.name}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
        <div className="subject-tree">
          {Object.entries(courseGroups).map(([course, list]) => (
            <div key={course} className="course-block">
              <div className="course-title">▾ {course}</div>
              {list.map((s) => (
                <button key={s.id} className={"subject-row" + (s.id === selectedSubjectId ? " active" : "")}
                  onClick={() => onSubjectChange(s.id)}>
                  <span>○</span>{s.name}
                  {s.id === selectedSubjectId && <span className="subject-check">✓</span>}
                </button>
              ))}
            </div>
          ))}
        </div>
      </Card>

      {files.length === 0 ? (
        <Empty title={`No material for ${selectedSubject?.name || "this subject"}`}
          note="Upload notes and PYQs for this subject. They will stay separate from other subjects."
          action={<Btn onClick={() => go("upload")}>Upload study material</Btn>} />
      ) : (
        <>
          {groups.map((group) => {
            const rows = files.filter((f) => f.kind === group.kind);
            return (
              <Card key={group.kind} style={{ marginBottom: 16 }}>
                <div className="row" style={{ justifyContent: "space-between" }}>
                  <h3 style={{ fontSize: 16 }}>{group.title}</h3>
                  <span className="pill">{rows.length} files</span>
                </div>
                {rows.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Nothing uploaded in this section.</p>}
                {rows.map((f) => (
                  <div key={f.id} className="file">
                    <span className="name">📄 {f.name}</span>
                    <span className="muted" style={{ fontSize: 13 }}>{[f.size, f.date].filter(Boolean).join(" · ")}</span>
                  </div>
                ))}
              </Card>
            );
          })}
          <Btn onClick={() => go("upload")}>Upload more material</Btn>
        </>
      )}

      {showAdd && (
        <Modal title="Add a subject" onClose={() => { if (!saving) setShowAdd(false); }}>
          <form onSubmit={addSubject}>
          <label className="field">
            <span>Course ID</span>
            <input value={courseId} onChange={(event) => setCourseId(event.target.value)} placeholder="e.g. ENG-101" required />
          </label>
          <label className="field">
            <span>Subject name</span>
            <input value={subjectName} onChange={(event) => setSubjectName(event.target.value)} placeholder="e.g. English or Operating Systems" required />
          </label>
          <div className="row" style={{ justifyContent: "flex-end" }}>
            <Btn type="button" variant="ghost" size="sm" disabled={saving} onClick={() => setShowAdd(false)}>Cancel</Btn>
            <Btn type="submit" size="sm" disabled={saving}>{saving ? "Saving?" : "Add subject"}</Btn>
          </div>
          {error && <p className="err" role="alert">{error}</p>}
          </form>
        </Modal>
      )}
    </>
  );
}
