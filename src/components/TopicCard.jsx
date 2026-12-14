import React from "react";
import Card from "./Card.jsx";
import Btn from "./Btn.jsx";
import ProgressBar from "./ProgressBar.jsx";

/** Priority helpers — shared by TopicCard and the Learn page. */
export const prioClass = (p) => (p === "high" ? "t-high" : p === "medium" ? "t-med" : "t-low");
export const prioText = (p) =>
  p === "high" ? "High frequency" : p === "medium" ? "Medium frequency" : "Less frequent";

/** One detected document topic. */
export default function TopicCard({ topic, onLearn }) {
  return (
    <Card>
      <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <h3 style={{ fontSize: 17 }}>{topic.name}</h3>
        <span className={"tag " + prioClass(topic.priority)}>{prioText(topic.priority)}</span>
      </div>
      <p className="muted" style={{ margin: "8px 0 14px", fontSize: 14 }}>{topic.desc}</p>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6, fontSize: 13 }}>
        <span className="muted">Mentions in this document</span>
        <b>{topic.freq}&times;</b>
      </div>
      <ProgressBar value={Math.min(100, topic.freq * 14)} />
      <Btn full style={{ marginTop: 14 }} onClick={() => onLearn(topic)}>Learn topic</Btn>
    </Card>
  );
}
