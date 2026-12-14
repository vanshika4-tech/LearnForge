import React, { useRef, useState } from "react";
import Card from "./Card.jsx";
import Btn from "./Btn.jsx";

/**
 * Drag-and-drop file picker. Purely client side for now — the selected files
 * are handed to api.uploadNotes() / api.uploadPYQs() by the Upload page.
 */
export default function FileUploader({ label, hint, accept, formats, disabled, files, onAdd, onRemove }) {
  const inputRef = useRef(null);
  const [over, setOver] = useState(false);

  const [error, setError] = useState("");

  const add = (list) => {
    if (disabled) return;
    const extensions = accept.split(",");
    const accepted = [...list].filter((file) =>
      extensions.some((extension) => file.name.toLowerCase().endsWith(extension))
      && file.size > 0 && file.size <= 25 * 1024 * 1024
    );
    setError(accepted.length === list.length ? "" : "Choose supported, non-empty files up to 25 MB each.");
    const picked = accepted.map((f) => ({
      id: Math.random().toString(36).slice(2),
      name: f.name,
      size: (f.size / 1048576).toFixed(1) + " MB",
      raw: f
    }));
    if (picked.length) onAdd(picked);
  };

  return (
    <Card>
      <h3 style={{ fontSize: 16 }}>{label}</h3>
      <p className="muted" style={{ margin: "6px 0 14px", fontSize: 13.5 }}>{hint}</p>

      <div
        className={"drop" + (over ? " over" : "")}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}
      >
        <div style={{ fontSize: 26 }}>⬆</div>
        <p style={{ margin: "8px 0 12px", fontSize: 14 }}>Drag files here, or</p>
        <Btn variant="ghost" size="sm" disabled={disabled} onClick={() => inputRef.current && inputRef.current.click()}>
          Browse files
        </Btn>
        <input ref={inputRef} type="file" accept={accept} multiple hidden disabled={disabled}
          onChange={(event) => { add(event.target.files); event.target.value = ""; }} />
        <p className="muted" style={{ margin: "12px 0 0", fontSize: 12.5 }}>{formats} · up to 25 MB each</p>
      </div>

      {error && <p className="err" role="alert">{error}</p>}
      {files.map((f) => (
        <div key={f.id} className="file">
          <span className="name">📄 {f.name}</span>
          <span className="row" style={{ flex: "0 0 auto" }}>
            <span className="muted" style={{ fontSize: 13 }}>{f.size}</span>
            <button
              className="link"
              style={{ border: 0, background: "none", color: "var(--bad)" }}
              disabled={disabled}
              onClick={() => onRemove(f.id)}
            >
              Remove
            </button>
          </span>
        </div>
      ))}
    </Card>
  );
}
