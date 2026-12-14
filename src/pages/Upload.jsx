import React, { useState } from "react";
import { api } from "../api/learnforge.js";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";
import FileUploader from "../components/FileUploader.jsx";

/** Two upload lanes: class notes on one side, PYQs on the other. */
export default function Upload({ go, notes, pyqs, setNotes, setPyqs, subjectId, selectedSubject, onComplete }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [uploaded, setUploaded] = useState({});
  const ready = notes.length + pyqs.length > 0;

  const startUpload = async () => {
    setBusy(true);
    setError("");
    try {
      for (const [file, kind] of [
        ...notes.map((file) => [file, "notes"]),
        ...pyqs.map((file) => [file, "pyq"])
      ]) {
        let entry = uploaded[file.id];
        if (entry?.processed) continue;
        try {
          if (!entry) {
            const { document } = await api.uploadDocument(file, subjectId, kind);
            entry = { id: document.id, processed: false };
            setUploaded((files) => ({ ...files, [file.id]: entry }));
          }
          await api.preprocessDocument(entry.id);
          setUploaded((files) => ({ ...files, [file.id]: { ...entry, processed: true } }));
        } catch (error) {
          throw new Error(file.name + ": " + error.message);
        }
      }
      onComplete();
      go(notes.length ? "processing" : "topics");
    } catch (error) {
      setError(error.message || "Could not upload study material.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="pageh">
        <h1 style={{ fontSize: 25 }}>Upload study material</h1>
        <p><b>{selectedSubject?.name}</b> · LearnForge needs both halves: what you were taught, and what has been asked.</p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 300px),1fr))" }}>
        <FileUploader
          label="Class notes and study material"
          hint="Lecture notes, handwritten scans, unit-wise material or a textbook chapter."
          accept=".pdf,.pptx,.docx,.png,.jpg,.jpeg,.webp,.bmp,.tif,.tiff"
          formats="PDF, PPTX, DOCX, images"
          disabled={busy}
          files={notes}
          onAdd={(added) => setNotes([...notes, ...added])}
          onRemove={(id) => setNotes(notes.filter((f) => f.id !== id))}
        />
        <FileUploader
          label="Previous year questions"
          hint="Question papers from past sessions. More papers make the frequency count more reliable."
          accept=".pdf"
          formats="PDF question papers"
          disabled={busy}
          files={pyqs}
          onAdd={(added) => setPyqs([...pyqs, ...added])}
          onRemove={(id) => setPyqs(pyqs.filter((f) => f.id !== id))}
        />
      </div>

      <Card style={{ marginTop: 18 }}>
        <div className="row" style={{ justifyContent: "space-between", flexWrap: "wrap", gap: 14 }}>
          <span className="muted" style={{ fontSize: 14 }}>
            {notes.length} notes file(s) · {pyqs.length} PYQ file(s) selected
          </span>
          <Btn disabled={!ready || busy} onClick={startUpload}>
            {busy ? "Uploading and reading notes..." : "Upload and analyse"}
          </Btn>
        </div>
        {error && <p className="err" role="alert">{error}</p>}
        {!ready && (
          <p className="muted" style={{ fontSize: 13, margin: "10px 0 0" }}>
            Add at least one notes file or question paper to continue.
          </p>
        )}
      </Card>
    </>
  );
}
