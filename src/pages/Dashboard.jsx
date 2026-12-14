import React, { useEffect, useState } from "react";
import { api } from "../api/learnforge.js";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";
import StatCard from "../components/StatCard.jsx";

export default function Dashboard({ user, go, topics, files, subjectId }) {
  const [progress, setProgress] = useState(null);
  const semester = String(user.semester ?? "").trim();
  const profileLine = [
    user.branch,
    semester && (semester.toLowerCase().startsWith("semester ") ? semester : `Semester ${semester}`),
    user.subject
  ].filter(Boolean).join(" · ");

  useEffect(() => {
    setProgress(null);
    if (!subjectId) return;
    let alive = true;
    api.getProgress(subjectId).then((data) => { if (alive) setProgress(data); })
      .catch(() => { if (alive) setProgress({ error: true, quizzes: [], lectures: [] }); });
    return () => { alive = false; };
  }, [subjectId]);

  const belongs = item => topics.some(topic => topic.id === item.topic_key);
  const quizzes = (progress?.quizzes ?? []).filter(belongs);
  const lectures = (progress?.lectures ?? []).filter(belongs);
  const recentQuizzes = quizzes.slice(0, 5);
  const average = recentQuizzes.length
    ? Math.round(recentQuizzes.reduce((sum, quiz) => sum + quiz.score, 0) / recentQuizzes.length)
    : null;
  const completedTopics = new Set([...quizzes, ...lectures].map((item) => item.topic_key));
  const title = (key) => topics.find((topic) => topic.id === key)?.name || key;
  const activity = [
    ...recentQuizzes.map((quiz) => ({ a: "Quiz completed", m: title(quiz.topic_key) + " ? " + quiz.score + "%", d: quiz.completed_at })),
    ...lectures.slice(0, 5).map((lecture) => ({ a: "Lecture finished", m: title(lecture.topic_key), d: lecture.completed_at }))
  ].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 5);

  const highCount = topics.filter((t) => t.priority === "high").length;
  const pyqCount = files.filter((f) => f.kind === "pyq").length;

  return (
    <>
      <div className="pageh">
        <h1 style={{ fontSize: 25 }}>Hello, {user.name.split(" ")[0]}</h1>
        {profileLine && <p>{profileLine}</p>}
      </div>

      <Card style={{ background: "linear-gradient(140deg,#4f46e5,#7c3aed)", color: "#fff", border: 0, marginBottom: 20 }}>
        <h2 style={{ fontSize: 19, maxWidth: 520 }}>
          LearnForge studies your own material, not a generic syllabus.
        </h2>
        <p style={{ margin: "9px 0 16px", opacity: 0.92, fontSize: 14.5, maxWidth: 560 }}>
          Your notes tell it what you were taught. Your past papers tell it what gets asked. Where the two
          overlap is what you hear first.
        </p>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <Btn variant="ghost" onClick={() => go("upload")}>Upload study material</Btn>
          <Btn variant="ghost" onClick={() => go("topics")}>Start learning</Btn>
        </div>
      </Card>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 170px),1fr))", marginBottom: 20 }}>
        <StatCard label="Materials uploaded" value={files.length} sub={`${pyqCount} PYQ sets`} />
        <StatCard label="Topics detected" value={topics.length} sub={`${highCount} high frequency`} />
        <StatCard label="Quizzes completed" value={quizzes.length} />
        <StatCard label="Average quiz score" value={average === null ? "?" : average + "%"} sub="last 5 attempts" />
      </div>

      <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(min(100%, 290px),1fr))" }}>
        <Card>
          <h3 style={{ fontSize: 16, marginBottom: 4 }}>Recent study activity</h3>
          {progress?.error && <p role="alert">Could not load study activity.</p>}
          {!progress?.error && activity.length === 0 && <p className="muted" style={{ fontSize: 14 }}>Nothing here yet.</p>}
          {activity.map((item, i) => (
            <div key={i} style={{ padding: "12px 0", borderBottom: i < activity.length - 1 ? "1px solid var(--line)" : 0 }}>
              <div style={{ fontWeight: 500, fontSize: 14.5 }}>{item.a}</div>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <span className="muted" style={{ fontSize: 13 }}>{item.m}</span>
                <span className="muted" style={{ fontSize: 12.5 }}>{new Date(item.d).toLocaleDateString()}</span>
              </div>
            </div>
          ))}
        </Card>

        <Card>
          <h3 style={{ fontSize: 16, marginBottom: 12 }}>Next up</h3>
          {topics.filter((t) => !completedTopics.has(t.id)).slice(0, 3).map((t) => (
            <div key={t.id} className="row" style={{ justifyContent: "space-between", padding: "9px 0" }}>
              <span>
                <div style={{ fontWeight: 500, fontSize: 14.5 }}>{t.name}</div>
                <span className="muted" style={{ fontSize: 12.5 }}>{t.freq}&times; in this document</span>
              </span>
              <Btn size="sm" variant="soft" onClick={() => go("learn", t)}>Learn</Btn>
            </div>
          ))}
        </Card>
      </div>
    </>
  );
}
