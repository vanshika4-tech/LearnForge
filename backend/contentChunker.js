function splitSections(text) {
  const lines = text.split(/\r?\n/);
  const sections = [];
  let current = [];

  // Detect numbered conceptual headings
  const headingPattern =
    /^\s*(?:\d+[.)]|[A-Z][.)])\s+.{3,100}:\s*$/;

  for (const line of lines) {
    if (headingPattern.test(line) && current.length) {
      const section = current.join("\n").trim();

      if (section) sections.push(section);

      current = [];
    }

    current.push(line);
  }

  const last = current.join("\n").trim();

  if (last) sections.push(last);

  return sections;
}


function splitLongText(text, maxSize, overlap) {
  const sentences = text.match(
    /[^.!?।\n]+[.!?।]?|\n/g
  ) || [text];

  const units = [];

  for (const sentence of sentences) {
    const value = sentence.trim();

    if (!value) continue;

    if (value.length <= maxSize) {
      units.push(value);
      continue;
    }

    // Word-aware fallback for oversized sentences
    let current = "";

    for (const word of value.split(/\s+/)) {
      if (
        current &&
        current.length + word.length + 1 > maxSize
      ) {
        units.push(current);
        current = "";
      }

      current += (current ? " " : "") + word;
    }

    if (current) units.push(current);
  }

  const chunks = [];
  let current = [];

  for (const unit of units) {
    const combined = [...current, unit].join("\n");

    if (current.length && combined.length > maxSize) {
      chunks.push(current.join("\n"));

      const previous = current[current.length - 1];

      current =
        previous.length <= overlap &&
        previous.length + unit.length + 1 <= maxSize
          ? [previous]
          : [];
    }

    current.push(unit);
  }

  if (current.length) {
    chunks.push(current.join("\n"));
  }

  return chunks;
}


function createChunks(blocks, maxSize = 1000, overlap = 150) {
  if (!Array.isArray(blocks)) return [];

  const chunks = [];

  function addChunk(block, text) {
    chunks.push({
      id: chunks.length + 1,
      blockId: block.id,
      type: block.type,
      text,
      length: text.length
    });
  }

  for (const block of blocks) {
    if (
      typeof block.text !== "string" ||
      !block.text.trim() ||
      block.type === "metadata"
    ) {
      continue;
    }

    const text = block.text.trim();

    // Preserve complete questions and options
    if (block.type === "question") {
      addChunk(block, text);
      continue;
    }

    // Keep short blocks intact
    if (text.length <= maxSize) {
      addChunk(block, text);
      continue;
    }

    // Separate conceptual sections
    const sections = splitSections(text);

    for (const section of sections) {
      if (section.length <= maxSize) {
        addChunk(block, section);
      } else {
        const parts = splitLongText(
          section,
          maxSize,
          overlap
        );

        for (const part of parts) {
          addChunk(block, part);
        }
      }
    }
  }

  return chunks;
}

module.exports = createChunks;