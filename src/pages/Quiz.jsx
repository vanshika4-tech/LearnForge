import React, { useEffect, useRef, useState } from "react";
import { api } from "../api/learnforge.js";
import Card from "../components/Card.jsx";
import Btn from "../components/Btn.jsx";
import ProgressBar from "../components/ProgressBar.jsx";
import QuizQuestion from "../components/QuizQuestion.jsx";
import { Loading, Modal } from "../components/Loading.jsx";
import "./Quiz.css";

export default function Quiz({ topic, go, subjectId, documentId }) {
  const [round, setRound] = useState(0);
  const [quiz, setQuiz] = useState(null);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [review, setReview] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(async () => {
      try {
        const data = await api.generateQuiz(topic.id, subjectId, documentId, signal);
        if (signal.aborted) return;
        if (data.topicName !== topic.name) throw new Error("Topic changed. Reopen Important Topics.");
        setQuiz(data);
        setAnswers(Array(data.questions.length).fill(null));
      } catch (err) {
        if (!signal.aborted) setError(err);
      }
    }, 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [topic.id, topic.name, subjectId, documentId, round]);

  function restart() {
    setQuiz(null);
    setIndex(0);
    setError(null);
    setAnswers([]);
    setReview(false);
    setResult(null);
    setRound(value => value + 1);
  }

  async function submit() {
    if (lock.current || result) return;
    lock.current = true;
    setSaving(true);
    setConfirm(false);
    setError(null);
    try {
      const saved = await api.submitQuiz(subjectId, topic.id, answers, quiz.attemptId, documentId);
      setResult(saved);
      window.scrollTo(0, 0);
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
      lock.current = false;
    }
  }

  const total = answers.length;
  const remaining = answers.filter(answer => answer === null).length;
  const answered = total - remaining;
  const progress = total ? Math.round(100 * answered / total) : 0;
  const back = <button className="back" onClick={() => go("learn", topic)}>&larr; Back to topic</button>;

  return (
    <div className="quiz-page">
      {back}
      <div className="pageh">
        <h1>{result ? "Quiz results" : "Quiz"} &middot; {topic.name}</h1>
        {quiz && <p>{quiz.fileName} &middot; {total} {total === 1 ? "question" : "questions"} &middot; 1 mark each</p>}
      </div>
      {error && <Card>
        <p role="alert">{error.message === "Failed to fetch" ? "Connection lost. Check the server and retry." : error.message}</p>
        <Btn onClick={!quiz || error.expired ? restart : submit}>
          {error.expired ? "Start a new attempt" : quiz ? "Retry submission" : "Retry generation"}
        </Btn>
      </Card>}
      {!quiz && !error && <Loading label="Finding source passages and validating your questions..." />}
      {quiz && !result && <>
        <div className="row quiz-meta" aria-live="polite">
          <strong>{answered} of {total} answered</strong>
          <span>{remaining} unanswered &middot; {progress}%</span>
        </div>
        <ProgressBar value={progress} />
        <nav className="quiz-jumps" aria-label="Questions">
          {answers.map((answer, i) => <button key={i} disabled={saving}
            aria-current={index === i ? "step" : undefined}
            aria-label={"Question " + (i + 1) + (answer === null ? ", unanswered" : ", answered")}
            className={answer === null ? "" : "answered"} onClick={() => setIndex(i)}>
            {i + 1}{answer !== null && <span aria-hidden="true"> &#10003;</span>}
          </button>)}
        </nav>
        <QuizQuestion item={quiz.questions[index]} index={index} total={total} picked={answers[index]}
          disabled={saving} onPick={choice => setAnswers(old => old.map((v,i) => i === index ? choice : v))} />
        <div className="row quiz-actions">
          <Btn variant="ghost" disabled={!index || saving} onClick={() => setIndex(index - 1)}>Previous</Btn>
          <Btn variant="soft" disabled={index === total - 1 || saving} onClick={() => setIndex(index + 1)}>Next</Btn>
          <Btn disabled={saving || error?.expired} onClick={() => remaining ? setConfirm(true) : submit()}>
            {saving ? "Saving result..." : "Submit quiz"}
          </Btn>
        </div>
      </>}
      {confirm && <Modal title="Submit this quiz?" onClose={() => setConfirm(false)}>
        <p>{remaining} unanswered {remaining === 1 ? "question" : "questions"} will receive zero marks. You cannot change your answers after submission.</p>
        <div className="row quiz-actions">
          <Btn variant="ghost" onClick={() => setConfirm(false)}>Keep working</Btn>
          <Btn onClick={submit}>Submit anyway</Btn>
        </div>
      </Modal>}
      {result && <>
        <Card>
          <div role="status" className="quiz-score">{result.score}%</div>
          <p>Result saved &middot; {result.marks} / {result.maximum} marks</p>
          <ProgressBar value={result.score} />
          <dl className="quiz-counts">
            {["total","attempted","correct","incorrect","unanswered"].map(key =>
              <div key={key}><dt>{key}</dt><dd>{result[key]}</dd></div>)}
          </dl>
        </Card>
        <div className="row quiz-actions">
          <Btn onClick={restart}>Retry quiz</Btn>
          <Btn variant="soft" aria-expanded={review} onClick={() => setReview(!review)}>{review ? "Hide answers" : "Review answers"}</Btn>
          <Btn variant="ghost" onClick={() => go("topics")}>Important topics</Btn>
        </div>
        {review && result.questions.map((item,i) => <QuizQuestion key={i} item={item} index={i}
          total={result.total} picked={result.answers[i]} reveal />)}
      </>}
    </div>
  );
}
