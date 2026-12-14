function normalizeQuestion(text) {
  let lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map(line => line.trim())
    .filter(Boolean);

  const questionPattern =
    /^Q(?:uestion)?\s*\.?\s*\d+\s*[.):\-]?\s*/i;

  const optionPattern =
    /^(?:[1-9]\d*|[a-eA-E])[.)]\s+/;

  const questionIndex = lines.findIndex(
    line => questionPattern.test(line)
  );

  // Conservative fallback for unnumbered questions
  if (questionIndex === -1) {
    return "RAW:" + lines.join(" ")
      .replace(/\s+/g, " ")
      .trim();
  }

  // Remove closing slide text from comparison only
  while (
    lines.length > questionIndex + 1 &&
    /^(?:thank you|thanks|the end)[.!]?\s*$/i
      .test(lines[lines.length - 1])
  ) {
    lines.pop();
  }

  // Ignore trailing standalone uppercase headings
  

  const normalized = lines.map((line, index) => {

    if (index === questionIndex) {
      return line.replace(questionPattern, "QUESTION ");
    }

    if (index > questionIndex) {
  return line.replace(
    /^([1-9]\d*|[a-eA-E])[.)]\s+/,
    "$1) "
  );
}
    return line;
  });

  return normalized
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}


function deduplicateContent(blocks) {
  if (!Array.isArray(blocks)) {
    return {
      blocks: [],
      removed: [],
      originalCount: 0,
      finalCount: 0,
      duplicatesRemoved: 0
    };
  }

  const seenQuestions = new Map();
  const uniqueBlocks = [];
  const removed = [];

  for (const block of blocks) {

    if (
      block.type !== "question" ||
      typeof block.text !== "string" ||
      !block.text.trim()
    ) {
      uniqueBlocks.push(block);
      continue;
    }

    const key = normalizeQuestion(block.text);

    if (seenQuestions.has(key)) {
      removed.push({
        id: block.id,
        duplicateOf: seenQuestions.get(key),
        text: block.text
      });

      continue;
    }

    seenQuestions.set(key, block.id);
    uniqueBlocks.push(block);
  }

  return {
    blocks: uniqueBlocks,
    removed,
    originalCount: blocks.length,
    finalCount: uniqueBlocks.length,
    duplicatesRemoved: removed.length
  };
}

module.exports = deduplicateContent;