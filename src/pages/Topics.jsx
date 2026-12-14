import React, { useState } from "react";
import { api } from "../api/learnforge.js";
import Btn from "../components/Btn.jsx";
import TopicCard, { prioText } from "../components/TopicCard.jsx";
import { Loading, Empty, ErrorState } from "../components/Loading.jsx";

export default function Topics({ go, subject, files, current, topics, loading, error, select, retry, refresh }) {
  const [filter, setFilter] = useState("all");
  const [lectureTopic, setLectureTopic] = useState("");
  const [processing, setProcessing] = useState(false);
  const [failure, setFailure] = useState("");
  const shown = topics.filter(t => filter === "all" || t.priority === filter);

  async function processFile() {
    setProcessing(true);
    setFailure("");
    try {
      await api.preprocessDocument(current.id);
      refresh(current.id);
    } catch (error) {
      setFailure(error.message);
    } finally {
      setProcessing(false);
    }
  }

  if (!current) return loading ? <Loading label="Loading documents..." /> : (
    <Empty title={subject ? "Upload a document to find topics" : "Select a subject"}
      action={<Btn onClick={() => go(subject ? "upload" : "material")}>{subject ? "Upload document" : "Manage subjects"}</Btn>} />
  );

  return (
    <>
      <div className="pageh">
        <h1 style={{ fontSize: 25 }}>Important topics</h1>
        <p>Ranked using headings and repeated phrases in the selected document.</p>
      </div>
      <label className="field">
        <span>Source document</span>
        <select value={current.id} disabled={processing} onChange={event => {
          setFilter("all");
          setFailure("");
          setLectureTopic("");
          select(files[event.target.selectedIndex].id);
        }}>
          {files.map((file, index) => <option key={file.id} value={file.id}>
            {index + 1}. {file.name} ({file.kind === "notes" ? "Notes" : "PYQ"})
          </option>)}
        </select>
      </label>
      {!current.processed ? (
        <>
          <p role="alert">{failure || "This document needs text extraction before topics can be generated."}</p>
          <Btn disabled={processing} onClick={processFile}>{processing ? "Processing..." : "Process document"}</Btn>
        </>
      ) : loading ? <Loading label="Finding topics in your document..." /> :
        error ? <ErrorState note={error} onRetry={retry} /> : (
          <>
            <div className="row" style={{ flexWrap: "wrap", marginBottom: 18 }}>
              {["all", "high", "medium", "low"].map(key => (
                <button key={key} className={"pill" + (filter === key ? " on" : "")} onClick={() => setFilter(key)}>
                  {key === "all" ? "All" : prioText(key)}
                </button>
              ))}
            </div>
            {!shown.length && <Empty title="No topics in this band" note="Try another frequency filter." />}
            <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(min(100%, 290px),1fr))" }}>
              {shown.map(topic => <TopicCard key={topic.id} topic={topic} onLearn={t => go("learn", t)} />)}
            </div>
          </>
        )}
      {current.processed && current.kind === "notes" && (
        <form style={{ marginTop: 24 }} onSubmit={event => {
          event.preventDefault();
          const name = lectureTopic.trim();
          if (name) go("audio", { id: current.id + "-" + name.slice(0, 108), name, custom: true });
        }}>
          <label className="field">
            <span>Custom lecture from these notes</span>
            <input value={lectureTopic} maxLength={120} onChange={event => setLectureTopic(event.target.value)} required />
          </label>
          <Btn type="submit" disabled={!lectureTopic.trim()}>Generate lecture</Btn>
        </form>
      )}
    </>
  );
}
