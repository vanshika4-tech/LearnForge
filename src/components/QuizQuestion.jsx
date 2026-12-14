import React from "react";
import Card from "./Card.jsx";

export default function QuizQuestion({ item, index, total, picked, onPick, reveal, disabled }) {
  const state = picked == null ? "Unanswered" : picked === item.a ? "Correct" : "Incorrect";
  return (
    <Card>
      <div className="row quiz-meta">
        <strong>Question {index + 1} of {total}</strong>
        <small>{reveal ? state : [item.type, item.difficulty].filter(Boolean).join(" / ")}</small>
      </div>
      <h3 id={"question-" + index}>{item.q}</h3>
      <div role="group" aria-labelledby={"question-" + index}>
        {item.o.map((option, i) => (
          <button key={i} className={"opt" + (reveal
            ? i === item.a ? " right" : i === picked ? " wrong" : ""
            : i === picked ? " sel" : "")}
            aria-pressed={picked === i} onClick={() => onPick(i)} disabled={disabled || reveal}>
            <b>{String.fromCharCode(65 + i)}.</b> {option}
          </button>
        ))}
      </div>
      {reveal && <div className="quiz-evidence">
        <p><b>Your answer</b> &middot; {item.o[picked] ?? "Unanswered"}</p>
        <p><b>Correct answer</b> &middot; {item.o[item.a]}</p>
        <p>{item.why}</p>
        <blockquote>{item.evidence}</blockquote>
        <small>{item.source}</small>
        {item.paper && <p>Related question paper &middot; {item.paper}</p>}
      </div>}
    </Card>
  );
}
