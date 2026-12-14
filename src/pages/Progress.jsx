import React, { useEffect, useState } from "react";
import { api } from "../api/learnforge.js";
import Card from "../components/Card.jsx";
import StatCard from "../components/StatCard.jsx";
import ProgressBar from "../components/ProgressBar.jsx";
import { Loading } from "../components/Loading.jsx";

export default function Progress({ subject, subjectId, topics }) {
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!subjectId) return;
    let alive = true;
    api.getProgress(subjectId).then((data) => { if (alive) setProgress(data); })
      .catch((error) => { if (alive) setError(error.message); });
    return () => { alive = false; };
  }, [subjectId]);

  if (!subjectId) return <p>Add a subject to track your progress.</p>;
  if (error) return <p role="alert">{error}</p>;
  if (!progress) return <Loading />;

  const titles = new Map(topics.map((topic) => [topic.id, topic.name]));
  const completed = new Set([...progress.quizzes, ...progress.lectures]
    .map((item) => item.topic_key).filter((key) => titles.has(key)));
  const scores = progress.quizzes.filter(quiz => titles.has(quiz.topic_key)).slice(0, 5);
  const average = scores.length
    ? Math.round(scores.reduce((sum, quiz) => sum + quiz.score, 0) / scores.length)
    : 0;
  const recent = scores.map((quiz) => ({
    t: titles.get(quiz.topic_key) || quiz.topic_key,
    s: quiz.score,
    d: new Date(quiz.completed_at).toLocaleDateString()
  })).reverse();
  const topicScores = topics.map((topic) => ({
    t: topic.name,
    s: progress.quizzes.find((quiz) => quiz.topic_key === topic.id)?.score
  }));

  return (
    <>
      <div className="pageh">
        <h1 style={{ fontSize: 25 }}>Your progress</h1>
        <p>{subject} · updated after every quiz and lecture.</p>
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 170px),1fr))", marginBottom: 20 }}>
        <StatCard label="Overall progress" value={(topics.length ? Math.round(100 * completed.size / topics.length) : 0) + "%"} sub="of detected topics" />
        <StatCard label="Quiz average" value={scores.length ? average + "%" : "?"} sub="last 5 quizzes" />
        <StatCard label="Topics completed" value={`${completed.size}/${topics.length}`} />
        <StatCard label="Lectures finished" value={progress.lectures.filter(item => titles.has(item.topic_key)).length} sub="audio lectures" />
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 290px),1fr))" }}>
        <Card>
          <h3 style={{ fontSize: 16, marginBottom: 14 }}>Recent quiz scores</h3>
          <div className="mini">
            {recent.map((r, i) => (
              <div key={i} style={{ height: r.s + "%" }} title={`${r.t} — ${r.s}% (${r.d})`} />
            ))}
          </div>
          <div className="row" style={{ justifyContent: "space-between", marginTop: 8 }}>
            {recent.map((r, i) => (
              <span key={i} className="muted" style={{ fontSize: 11.5, flex: 1, textAlign: "center" }}>{r.s}%</span>
            ))}
          </div>
        </Card>

        <Card>
          <h3 style={{ fontSize: 16, marginBottom: 14 }}>Topic-wise performance</h3>
          {topicScores.map((t) => (
            <div key={t.t} style={{ marginBottom: 12 }}>
              <div className="row" style={{ justifyContent: "space-between", fontSize: 13.5, marginBottom: 5 }}>
                <span>{t.t}</span>
                <span className="muted">{t.s == null ? "not attempted" : t.s + "%"}</span>
              </div>
              <ProgressBar value={t.s ?? 0} />
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
