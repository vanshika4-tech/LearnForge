const segmentContent = require("./contentSegmenter");

function classifySegment(segment) {
  const content = segment.text.trim();

  // Respect structural hints from the segmenter
  if (
    ["metadata", "question", "example", "theory"]
      .includes(segment.hint)
  ) {
    return segment.hint;
  }

  const theoryPattern =
    /\b(?:definition|concepts?|types|advantages|disadvantages|features|characteristics|refers to|defined as|is a|is an|are used|consists of|based on|explains|describes|components|operations|models|issues|properties|applications|resources|limitations|benefits)\b/i;

  const questionPattern =
    /^\s*(?:Q(?:uestion)?\s*\.?\s*\d+|MCQ\s*\d*)\s*[.):\-]?\s+/i;

  const lines = content
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);

  // Explicit question
  if (questionPattern.test(content)) {
    return "question";
  }

  // Conceptual explanations
  if (theoryPattern.test(content)) {
    return "theory";
  }

  // Detect standalone questions
  if (lines.length === 1 && content.endsWith("?")) {
    return "question";
  }

  // Keep uncertain content instead of deleting it
  return "unknown";
}

function classifyContent(text) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  const segments = segmentContent(text);

  return segments.map((segment, index) => ({
    id: index + 1,
    type: classifySegment(segment),
    text: segment.text
  }));
}

module.exports = classifyContent;