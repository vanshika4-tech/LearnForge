const { createHash } = require("node:crypto");

const stop = new Set("a an the of in for and or on with from to at as by it its that this these those is are was were be been being has have had do does did how when why which what where who can could may will would should must if then than not but also only any all each such other some their they them there here more most one two into between about given following find explain describe discuss define write answer question example using used use called another same way while certain side these than none below above either both next previous his her him he she so we you your our".split(" "));
const tokens = text => text.match(/[\p{L}][\p{L}\p{M}\d-]*/gu) || [];
const normalize = text => text.replace(/\s+/g, " ").trim();
const hash = value => createHash("sha256").update(value).digest("hex");

function termPattern(name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("(?<![\\p{L}\\p{M}\\d])" + escaped + "(?![\\p{L}\\p{M}\\d])", "giu");
}

// Compare concepts independently of outline labels, punctuation and simple plurals.
function concept(name) {
  return tokens(name.toLowerCase().replace(/^(?:introduction to|basics of|what (?:is|are))\s+(?:an? |the )?/, "")
    .replace(/[-/]/g, " ")).map(w => w.replace(/([^siu])s$/, "$1")).join(" ");
}

function studyLines(text) {
  const raw = text.split(/\r?\n/).map(normalize).filter(Boolean);
  const counts = new Map();
  for (const line of raw) {
    const key = line.toLowerCase();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  const lines = [];
  const questions = new Set();
  let inQuestion = false;
  for (const line of raw) {
    if (/^(?:\d+$|-- \d+ of \d+ --|directions?\s*:|answers?\s*:|thank you\b)/i.test(line)) continue;
    const prompt = line.match(/^Q(?:uestion)?\.?\s*\d+\s*[.):-]?\s*(.*)/i);
    if (prompt || /\?(?:$|\s+(?:\([aA1]\)|[aA1][.)]))/.test(line) || /^\d+[.)]\s+(?:find|which|what|how|if|calculate|determine)\b/i.test(line)) {
      const stem = (prompt?.[1] ?? line).replace(/^\d+[.)]\s*/, "").split(/\s+(?:\([aA1]\)|[aA1][.)]\s)/)[0];
      questions.add(stem);
      inQuestion = true;
      lines.push("");
      continue;
    }
    if (/^\([a-h\d]\)|^[a-h\d]\)/i.test(line) ||
        (inQuestion && /^(?:[a-h]|\d+)[.)]\s*/i.test(line))) continue;
    inQuestion = false;
    // A recurring short standalone line is layout, not evidence of importance.
    if (counts.get(line.toLowerCase()) > 1 && line.length < 90 && !/[.!;]$/.test(line)) {
      lines.push("");
      continue;
    }
    if (/^(?:course (?:name|code)|project (?:title|report)|presented by|under the supervision|.*\bevaluation$|.*\(\d{6,}\)|we now know\b|let.s take a look)/i.test(line)) {
      lines.push("");
      continue;
    }
    // Join wrapped definitions without joining separate bullets or options.
    const previous = lines.at(-1);
    if (previous && /\s[\u2013\u2014-]\s/.test(previous) && !/[.!?]$/.test(previous) && /^\p{Ll}/u.test(line)) {
      lines[lines.length - 1] += " " + line;
    } else {
      lines.push(line);
    }
  }
  return { lines, questions: [...questions] };
}

function generateTopics({ id, cleaned_text }) {
  if (!cleaned_text?.trim()) return [];
  const { lines, questions } = studyLines(cleaned_text);
  const candidates = new Map();
  const passages = [];
  let heading;
  function record(name, passage, weight) {
    const key = concept(name);
    if (!key || stop.has(key) || /^(?:introduction|conclusion|overview|objective|reference|example|summary|index|problem statement|proposed solution|expected outcome|project description|feature description|component description|future enhancement|challenge solution|evaluation|proposed methodology implementation)$/i.test(key)) return;
    let item = candidates.get(key);
    if (!item) {
      item = { name, count: 0, weight: 0, sources: new Set() };
      candidates.set(key, item);
    }
    if (weight > item.weight) item.name = name;
    item.count++;
    item.weight = Math.max(item.weight, weight);
    if (passage && item.sources.size < 5) item.sources.add(passage);
  }

  // Keep short headings with their following text. Join wrapped PDF lines.
  let buffer = "";
  function flush() {
    for (const part of buffer.split(/(?<=[.!?।])\s+/)) {
      const text = part.trim().replace(/\.{2,}$/, ".");
      if (tokens(text).length < 4 || text.length > 1000) continue;
      passages.push(text);
      if (heading) {
        record(heading, text, 8);
        heading = null;
      }
    }
    buffer = "";
  }
  for (const line of lines) {
    if (!line) { flush(); heading = null; continue; }
    const title = line.replace(/^(?:\d+(?:\.\d+)*\.?|[A-Z]\.)\s+|^[•-]\s*/, "").replace(/:-?$/, "").trim();
    const labelled = title.match(/^([\p{L}][\p{L}\p{M} /-]{1,60}?)\s*(?:\s[–—-]\s*|:\s+)(.+)$/u);
    if (labelled && !/^[a-z]/.test(line) && !stop.has(labelled[1].toLowerCase()) && tokens(labelled[1]).length <= 6 &&
        (tokens(labelled[2]).length >= 2 || /\d\s*,\s*\d/.test(labelled[2]))) {
      flush();
      const evidence = title.replace(/(?:\s*\.){2,}$|…+.*$/, "").replace(/,\s*$/, "");
      if (heading) record(heading, evidence, 8);
      heading = null;
      record(labelled[1], evidence, 7);
      continue;
    }
    const words = tokens(title);
    if (/^\p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+ \p{Lu}\p{Ll}+$/u.test(title) && /^Features?\s/i.test(title)) continue;
    if (words.length && words.length <= 8 && title.length <= 90 &&
        !/[.!;,=\u00b7]$/.test(line) && !/[=:,→]|\d{4,}|@/.test(title) &&
        !stop.has(words.at(-1).toLowerCase()) &&
        (/^\p{Lu}/u.test(title) || /:$/.test(line)) &&
        (/:$/.test(line) || words.length <= 4 || words.filter(w => /^\p{Lu}/u.test(w)).length >= 2)) {
      flush();
      heading = title;
    } else {
      buffer = normalize(buffer + " " + line.replace(/^[•-]\s+/, ""));
      if (/[.!?।]$/.test(line) || buffer.length > 400) flush();
    }
  }
  flush();

  // Rank repeated contiguous phrases and definition subjects within this file only.
  for (const text of passages) {
    const words = [...text.matchAll(/[\p{L}][\p{L}\p{M}\d-]*/gu)];
    let run = [];
    for (const [i, match] of words.entries()) {
      const word = match[0];
      if (stop.has(word.toLowerCase()) || word.length < 2) {
        run = [];
        continue;
      }
      if (i && text.slice(words[i-1].index + words[i-1][0].length, match.index) !== " ") run = [];
      run.push(word);
      if (run.length > 3) run.shift();
      const definition = i < 5 && /^(is|are|means|refers)$/i.test(words[i+1]?.[0]);
      for (let n = 1; n <= run.length; n++) {
        const name = run.slice(-n).join(" ");
        if (name.length > 90) continue;
        record(name, text, definition && n === run.length ? 6 : 0);
      }
    }
  }
  // Question text may support a recurring concept, never a whole question as a heading.
  const vocabulary = new Set(tokens(lines.join(" ").toLowerCase()).filter(w => !stop.has(w)));
  for (const stem of questions) {
    const sentence = stem.split(/(?<=[.!?])\s+/)[0];
    if (!sentence.endsWith(".") || tokens(sentence).length < 5 ||
        /^(?:find|which|what|how|calculate|determine|choose|select)\b/i.test(sentence)) continue;
    for (const match of sentence.matchAll(/\b([\p{L}]{4,}) (?=([\p{L}]{3,})\b)/gu)) {
      const first = match[1].toLowerCase(), last = match[2].toLowerCase();
      if (!stop.has(last) && vocabulary.has(first) && !/ly$/.test(first)) {
        record(match[0] + match[2], sentence, 0);
      }
    }
  }
  const ranked = [];
  const headingCount = [...candidates.values()].filter(item => item.weight >= 7).length;
  for (const item of candidates.values()) {
    const size = tokens(item.name).length;
    if (headingCount && size === 1 && item.weight < 7) continue;
    if (headingCount >= 4 && item.weight < 7 && item.sources.size < 3) continue;
    if (item.weight < 6 && (item.sources.size < 2 || /(?:ly\b|ing the\b)/i.test(item.name))) continue;
    if (!item.weight && size === 1 && item.name.length < 4) continue;
    item.score = (item.weight >= 7 ? item.weight + 4 : item.weight)
      + Math.min(4, Math.log2(item.count + 1)) + (size > 1 ? 2 : 0);
    ranked.push(item);
  }
  const topics = [];
  const source = hash(cleaned_text);
  const content = [...lines, ...questions].join("\n");
  for (const item of ranked.sort((a,b) => b.score - a.score)) {
    const key = item.name.toLowerCase();
    if (topics.some(t => {
      const other = t.name.toLowerCase();
      if (t.desc === item.sources.values().next().value && item.weight < 7) return true;
      return (tokens(key).length === 1 && other.split(" ").includes(key)) ||
        (tokens(other).length === 1 && key.split(" ").includes(other) && item.weight < 2);
    })) continue;
    const excerpts = [...item.sources];
    if (!excerpts.length) continue;
    const base = key.replace(/^(?:introduction to|basics of) /, "");
    const singular = base.replace(/([^siu])s$/, "$1");
    const freq = [...content.matchAll(termPattern(singular))].length
      + [...content.matchAll(termPattern(singular + "s"))].length;
    if (!freq) continue;
    topics.push({
      id: id + "-" + hash(source + key).slice(0, 24),
      name: item.name, desc: excerpts[0], excerpts, freq,
      priority: freq >= 5 ? "high" : freq >= 2 ? "medium" : "low"
    });
    if (topics.length === 12) break;
  }
  return topics;
}

function buildQuiz(topics, topicId) {
  const topic = topics.find(t => t.id === topicId);
  if (!topic) return [];
  const questions = [];
  for (const text of topic.excerpts) {
    const answer = termPattern(topic.name).test(text) ? topic : topics.find(t => termPattern(t.name).test(text));
    if (!answer) {
      const choices = topics.filter(t => t.id !== topicId && t.desc !== text).slice(0, 3).map(t => t.desc);
      if (choices.length) {
        const a = parseInt(hash(text).slice(0, 8), 16) % (choices.length + 1);
        choices.splice(a, 0, text);
        questions.push({ q: "Which passage appears under " + topic.name + "?", o: choices, a, why: text });
      }
      continue;
    }
    const options = topics.filter(t => !text.toLowerCase().includes(t.name.toLowerCase())).slice(0, 3).map(t => t.name);
    if (!options.length) continue;
    const a = parseInt(hash(text).slice(0, 8), 16) % (options.length + 1);
    options.splice(a, 0, answer.name);
    questions.push({ q: text.replace(termPattern(answer.name), "_____"), o: options, a, why: text });
  }
  return questions;
}

module.exports = { generateTopics, buildQuiz };
