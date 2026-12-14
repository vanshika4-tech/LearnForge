function cleanContent(text) {
  if (typeof text !== "string" || !text.trim()) {
    return "";
  }

  // Step 1: Basic text normalization
  const normalizedText = text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  // Step 2: Split into paragraphs
  const blocks = normalizedText.split(/\n\s*\n/);

  const cleanedBlocks = [];

  for (const block of blocks) {
    const current = block.trim();

    if (!current) continue;

    const previous = cleanedBlocks[
      cleanedBlocks.length - 1
    ];

    // Step 3: Remove consecutive identical paragraphs
    if (
      previous &&
      current.length >= 60 &&
      current === previous
    ) {
      continue;
    }

    cleanedBlocks.push(current);
  }

  // Step 4: Return cleaned content
  return cleanedBlocks.join("\n\n");
}

module.exports = cleanContent;