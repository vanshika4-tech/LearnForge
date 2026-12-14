import React from "react";
import Btn from "../components/Btn.jsx";
import Card from "../components/Card.jsx";

export default function Processing({ go }) {
  return (
    <div style={{ maxWidth: 560, margin: "40px auto" }}>
      <Card>
        <h1 style={{ fontSize: 23 }}>Notes processed</h1>
        <p>Choose a document to explore topics and review its source passages.</p>
        <Btn onClick={() => go("topics")}>View important topics</Btn>
      </Card>
    </div>
  );
}
