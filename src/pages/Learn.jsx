import React, { useEffect, useState } from "react";
import { api } from "../api/learnforge.js";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";
import { prioClass, prioText } from "../components/TopicCard.jsx";

export default function Learn({ topic, go, subjectId, file }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Saving");
  function track(action) {
    setStatus("Saving");
    api.topicProgress({subjectId,documentId:file.id,topicKey:topic.id,action})
      .then(row => setStatus(row.completed_at ? "Completed" : "In Progress"))
      .catch(() => setStatus(action === "open" ? "Retry opening" : "Retry completion"));
  }
  useEffect(() => {
    const timer = setTimeout(() => track("open"),0);
    return () => clearTimeout(timer);
  }, [subjectId,file.id,topic.id]);

  const hasSource = topic.excerpts?.some(text => text.trim());

  useEffect(() => {
    if (!hasSource) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Skip the discarded StrictMode mount before starting expensive generation.
    const timer = setTimeout(async () => {
      try {
        const data = await api.getTopicExplanation(subjectId, file.id, topic.id, signal);
        if (!signal.aborted) setResult(data);
      } catch (err) {
        if (!signal.aborted) setError(err.message || "Unable to load this explanation.");
      }
    }, 0);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [subjectId, file.id, topic.id, attempt, hasSource]);

  function retry() {
    setResult(null);
    setError("");
    setAttempt(value => value + 1);
  }

  const loading = hasSource && !result && !error;
  const excerpts = result?.excerpts || topic.excerpts || [];
  const examples = excerpts.filter(text =>
    /\b(?:for example|worked example|solution|for instance)\b/i.test(text) &&
    /\b(?:which is|therefore|hence|gives|equals|result|thus|yields)\b|=/.test(text.toLowerCase())
  );
  const points = excerpts.filter(text => !examples.includes(text) && !text.endsWith("?"))
    .map(text => text.split(/(?<=[.!])\s+/)[0])
    .filter((point, i, items) => items.indexOf(point) === i);
  const message = !hasSource ? "No readable passages are available for this topic." : error || result?.message;

  return (
    <div style={{ maxWidth: 760, overflowWrap: "anywhere" }}>
      <button className="back" onClick={() => go("topics")}>&larr; Important topics</button>
      <div className="pageh">
        <h1 style={{ fontSize: 26 }}>{topic.name}</h1>
        <p>
          <span className={"tag " + prioClass(topic.priority)}>{prioText(topic.priority)}</span>
          <span style={{ marginLeft: 8 }}>{topic.freq} {topic.freq === 1 ? "mention" : "mentions"} in {file.name}</span>
        </p>
      </div>
      <Card>
        <section className="sec" aria-busy={Boolean(loading)}>
          <h3>In simple words</h3>
          {loading && <p role="status">Preparing an explanation from your document...</p>}
          {result?.explanation && (
            <>
              <span className="tag t-med">AI-generated explanation</span>
              <p>{result.explanation}</p>
            </>
          )}
          {message && <p role={error || result?.retryable ? "alert" : "status"}>{message}</p>}
          {(error || result?.retryable) && <Btn variant="soft" size="sm" onClick={retry}>Retry</Btn>}
        </section>
        <section className="sec">
          <h3>Key points</h3>
          {points.length ? (
            <>
              <small className="muted">Selected from your document</small>
              <ul style={{ paddingLeft: 20 }}>
                {points.map(point => <li key={point} style={{ marginBottom: 6 }}>{point}</li>)}
              </ul>
            </>
          ) : <p className="muted">No separate key points were found.</p>}
        </section>
        <section className="sec">
          <h3>Worked examples</h3>
          {examples.length ? (
            <>
              <small className="muted">From your document</small>
              {examples.map(text => <p className="example-box" key={text}>{text}</p>)}
            </>
          ) : <p className="muted">No worked example was identified in these passages.</p>}
        </section>
        <section>
          <h3>From your document</h3>
          <small className="muted">Original excerpts &middot; {file.name}</small>
          {hasSource ? <details style={{ marginTop: 10 }}><summary style={{ cursor: "pointer", color: "var(--acc)" }}>Read original passages</summary>
            {excerpts.map(text => <p key={text}>{text}</p>)}
          </details> :
            <p className="muted">No excerpts available.</p>}
        </section>
      </Card>
      <div className="row" style={{ marginTop: 16, flexWrap: "wrap" }}>
        {status.startsWith("Retry") && <span role="alert">Progress could not be saved.</span>}
        <Btn variant="soft" disabled={["Completed","Saving"].includes(status)}
          onClick={() => track(status === "Retry opening" ? "open" : "complete")}>
          {status === "In Progress" ? "Mark as Completed" : status}
        </Btn>
        {file.kind === "notes" && <Btn onClick={() => go("audio", topic)}>Start audio lecture</Btn>}
        <Btn variant="ghost" onClick={() => go("quiz", topic)}>Take quiz</Btn>
      </div>
    </div>
  );
}
