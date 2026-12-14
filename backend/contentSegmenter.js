function segmentContent(text) {
  if (typeof text !== "string" || !text.trim()) {
    return [];
  }

  const lines = text.replace(/\r\n?/g, "\n").split("\n");

  const segments = [];
  let current = [];
  let currentType = "content";

  const pagePattern =
    /^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/i;

  const questionPattern =
    /^\s*(?:Q(?:uestion)?\s*\.?\s*\d+|MCQ\s*\d*)\s*[.):\-]?\s+/i;

  const examplePattern =
    /^\s*(?:worked example|solved example|example scenario|example|illustration)\b/i;

  const directionPattern =
    /^\s*(?:directions?|instructions?)\s*:/i;

  const headingPattern =
    /^(?:types|advantages|disadvantages|features|characteristics|applications|components|operations|limitations|benefits|properties|models|issues|overview|introduction|conclusion)\b/i;

  function flush() {
    const content = current.join("\n").trim();

    if (content) {
      segments.push({
        id: segments.length + 1,
        hint: currentType,
        text: content
      });
    }

    current = [];
    currentType = "content";
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Preserve blank lines
    if (!line) {
      if (current.length) current.push(rawLine);
      continue;
    }

    // Separate page metadata
    if (pagePattern.test(line)) {
      flush();

      segments.push({
        id: segments.length + 1,
        hint: "metadata",
        text: rawLine
      });

      continue;
    }

    // Start a new question section
    if (directionPattern.test(line)) {
      flush();
      currentType = "question";
    }

    else if (questionPattern.test(line)) {
      if (
        currentType !== "question" ||
        current.some(item => questionPattern.test(item.trim()))
      ) {
        flush();
      }

      currentType = "question";
    }

    // Separate examples from theory
    else if (examplePattern.test(line)) {
      flush();
      currentType = "example";
    }

    // Separate conceptual headings
    else if (
      headingPattern.test(line) &&
      line.length <= 100 &&
      !/[.!?]$/.test(line) &&
      currentType !== "question"
    ) {
      flush();
      currentType = "theory";
    }

    current.push(rawLine);
  }

  flush();

  return segments;
}

module.exports = segmentContent;