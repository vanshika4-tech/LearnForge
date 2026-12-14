const { randomInt } = require("node:crypto");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { createInterface } = require("node:readline");

const clean = s => s.replace(/\s+/g, " ").trim();
const key = s => clean(s.toLowerCase().replace(/[^\p{L}\p{N}+\-*\/=]+/gu, " "));
const unique = values => [...new Map(values.map(value => [key(value), value])).values()];
const norm = s => key(s).replace(/\b([a-z]{4,})s\b/g, "$1");
const terms = s => norm(s).split(" ").filter(t => t.length > 2 && !/^(?:the|and|based|with|for|from|into|introduction|basic|type|key|how|what|are)$/.test(t));
const words = s => new Set(terms(s));
const overlap = (a,b) => [...a].filter(t => b.has(t)).length;
function similar(a,b) {
  const x = words(a), y = words(b);
  const common = overlap(x,y);
  return key(a) === key(b) || (common >= 3 && common / (x.size + y.size - common) >= 0.8);
}

function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// Serialize calls to one short-lived local worker. It never receives identities or answer keys.
let worker, idle, queue = Promise.resolve();
function retrieve(topic, batches) {
  const job = queue.then(() => new Promise((resolve, reject) => {
    clearTimeout(idle);
    if (!worker) {
      const python = process.env.QUIZ_PYTHON || path.resolve(__dirname, "../AI_Model/venv",
        process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
      worker = spawn(python, ["-B", "-X", "utf8", path.join(__dirname,"quiz_retrieve.py")],
        { windowsHide: true, stdio: ["pipe","pipe","ignore"] });
      worker.lines = createInterface({ input: worker.stdout });
      const child = worker;
      child.on("exit", () => { if (worker === child) worker = null; });
      child.stdin.on("error", () => child.kill());
    }
    const child = worker;
    const timeout = setTimeout(fail, 120000);
    function end() {
      clearTimeout(timeout);
      child.off("error", fail);
      child.off("exit", fail);
      child.lines.off("line", receive);
    }
    function fail() {
      end();
      worker = null;
      child.kill();
      reject(new Error("Quiz retrieval failed"));
    }
    function receive(line) {
      let selected;
      try { selected = JSON.parse(line); } catch { return fail(); }
      if (!Array.isArray(selected) || !selected.every(value => typeof value === "string")) return fail();
      end();
      idle = setTimeout(() => { if (worker === child) { worker = null; child.stdin.end(); } }, 90000);
      idle.unref();
      resolve(new Set(selected));
    }
    child.once("error", fail);
    child.once("exit", fail);
    child.lines.once("line", receive);
    child.stdin.write(JSON.stringify({ topic, batches }) + "\n");
  }));
  queue = job.catch(() => {});
  return job;
}

const strip = s => s.replace(/^(?:[\u2022-]|\d+\.|[A-Z]\.)\s+/, "").replace(/:-?$/, "").trim();
const isQuestion = s => /^(?:Q(?:uestion)?\s*\d|\([a-e1-5]\)|[a-e]\)|directions?:)|\?/i.test(s);

function collect(document, topic, topics, papers) {
  const lines = document.cleaned_text.split(/\r?\n/).map(clean).filter(Boolean);
  const anchor = norm(topic.name);
  const vocabulary = words(topic.name);
  const source = clean(document.cleaned_text);
  const facts = [];
  const add = (text, doc = document, group = false) => {
    const evidence = clean(text);
    // A new inline definition can start mid-paragraph after a worked example.
    if (/^[A-Z]\w+ (?:The|This|An?)\s/.test(evidence) &&
        !vocabulary.has(norm(evidence.split(" ")[0]))) return;
    if (!evidence || evidence.length > 500 || isQuestion(evidence) ||
        /(?:\([a-e]\)\s*){1}|(?:^|\s)(?:page|slide)\s+\d+/i.test(evidence) ||
        !(doc===document ? source : clean(doc.cleaned_text)).includes(evidence) ||
        facts.some(f => key(f.evidence) === key(evidence))) return;
    facts.push({ evidence, source: doc.file_name, sourceId: doc.id, group });
  };
  // Recover complete sections instead of limiting a quiz to the card's first few excerpts.
  let inside = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i], title = strip(line);
    if (norm(title) === anchor) { inside = true; continue; }
    if (/^(?:Q(?:uestion)?\s*\d|directions?:|-- |\d+$)/i.test(line)) { inside = false; continue; }
    const bullet = /^(?:[\u2022-]|\d+\.)\s+/.test(line);
    if (topics.some(t => norm(t.name) === norm(title)) || /^\d+(?:\.\d+)+\s+/.test(line)) inside = false;
    if (inside && !bullet && !/[=.,;]$/.test(line) && !line.includes("=") &&
        (/^[A-Z][\w-]*(?: (?:[A-Z][\w-]*|of|and|in|vs|a|the)){0,7}:?$/.test(line))) inside = false;
    if (!inside) continue;
    let block = line;
    while (!/[.!?]$/.test(block) && /^[a-z]/.test(lines[i+1] || "") && block.length < 400) block += " " + lines[++i];
    for (const sentence of block.split(/(?<=[!?]|\w\.)\s+(?=[A-Z])/)) add(sentence,document,true);
  }
  for (const text of topic.excerpts) {
    if (source.includes(text) && !facts.some(f => f.evidence.includes(text) || text.includes(f.evidence))) add(text);
  }
  // Only include an auxiliary paper when the exact concept and a supporting fact match.
  for (const paper of papers) {
    // A PYQ can establish relevance, but its unverified options cannot establish a key.
    for (const prompt of paper.cleaned_text.split(/\r?\n/).map(clean)) {
      if (!/^(?:Q(?:uestion)?\s*\d+|\d+[.)])|[?]$/i.test(prompt) || !vocabulary.size) continue;
      const clues = words(prompt);
      if (overlap(clues, vocabulary) < vocabulary.size) continue;
      for (const f of facts) {
        if (f.sourceId === document.id && overlap(clues, words(f.evidence)) >= 2) f.paper = paper.file_name;
      }
    }
    for (const sentence of paper.cleaned_text.split(/\n+|(?<=[.!?])\s+/).map(clean)) {
      if (isQuestion(sentence) || !/[.!]$/.test(sentence) || !norm(sentence).includes(anchor)) continue;
      const content = words(sentence);
      if (content.size >= 4 && facts.some(f => f.sourceId === document.id &&
          overlap(content, words(f.evidence)) >= Math.max(3, vocabulary.size + 1))) add(sentence, paper);
    }
  }
  return facts;
}

const labelPair = text => strip(text).match(/^([\p{L}][\p{L}\d ()/-]{1,65}?)\s+(?:[-\u2013\u2014])\s*(.+)$/u);
const listNumbers = s => s.match(/(?<![\w.])\d+(?:\.\d+)?/g) || [];
const formula = s => s.match(/^([^=]{3,90})\s*=\s*([^=]{1,90})$/);
const blank = "_____";

function buildBank(topic, facts, selected) {
  const questions = [];
  const used = new Set();
  const pairs = facts.map(f => labelPair(f.evidence)).filter(Boolean);
  const formulas = facts.map(f => formula(f.evidence)).filter(Boolean);
  const numbers = unique(facts.flatMap(f => listNumbers(strip(f.evidence))));
  const labels = unique(pairs.map(p=>p[1]));
  const textTerms = unique(facts.flatMap(f => f.evidence.match(/[\p{L}][\p{L}-]{3,}/gu) || []))
    .filter(t => !/^(?:provides|supplies|providing|helps|having|group|classified|advantages|disadvantages|however|calculated|would|certain|uses|about|another|given|this|these|that|those|there|their|with|which|from|what|have|when|them|must|will|through|such|first|same|each|they|into|using|only|than|both|different|other|also|then|following|where|whether|because|being|should|could|would|more|most|used|shown|example|during|after|before|either|between|while|does|well|like|based|presented|supplied|provided|form|certain|another|throughout|select|enough|specific|similar)$/i.test(t));
  const counts = new Map();
  for (const f of facts) for (const word of words(f.evidence)) counts.set(word,(counts.get(word)||0)+1);
  function emit(f, q, correct, pool, why, difficulty, type) {
    const distractors = unique(pool.map(clean)).filter(o => o && norm(o) !== norm(correct) &&
      !q.toLowerCase().includes(" "+o.toLowerCase()+" ") && !similar(correct,o));
    const options = [clean(correct)];
    for (const o of shuffle(distractors)) {
      if (!options.some(x=>norm(x) === norm(o))) options.push(o);
      if (options.length === 4) break;
    }
    if (options.length !== 4 || !options[0] || !why || !f.evidence.includes(correct) ||
        questions.some(item => key(item.q)===key(q) || (type==="Recall" && similar(item.evidence,f.evidence)))) return false;
    used.add(norm(correct));
    questions.push({ q, options, why, paper:f.paper, difficulty, type, evidence:f.evidence, source:f.source, sourceId:f.sourceId });
    return true;
  }

  for (const f of facts) {
    if (!selected.has(f.input)) continue;
    const text = strip(f.evidence);
    const pair = labelPair(f.evidence);
    const eq = formula(text);
    if (eq && formulas.length >= 4) {
      const left = eq[1].trim(), right = eq[2].trim();
      if (formulas.some(p=>p[1].trim()===left && p[2].trim()!==right)) continue;
      emit(f,"Which expression is given for "+left+"?",right,formulas.map(p=>p[2]),
        "The document defines "+left+" using the expression "+right+".","Medium","Formula");
      continue;
    }
    if (pair && /^\d[\d,.\s\u2026]+$/.test(pair[2])) {
      const values = listNumbers(pair[2]);
      if (values.length < 4) continue;
      const n = Math.min(4,values.length-1);
      if (pairs.length > 1) {
        emit(f,"Which list is shown as "+pair[1]+"?",values.slice(0,n).join(", "),
          pairs.map(p=>listNumbers(p[2]).slice(0,n).join(", ")).filter(o=>o.split(", ").length===n),
          "These are the first "+n+" entries in the source list for "+pair[1]+".","Easy","Classification");
      } else {
        emit(f,"In the sequence shown, what follows "+values.slice(0,n).join(", ")+"?",values[n],
          values.filter(v=>!values.slice(0,n).includes(v)),"Reading the list in order, "+values[n-1]+" is followed by "+values[n]+".","Medium","Sequence");
      }
      continue;
    }
    if (pair && labels.length >= 4 && pair[2].length>8) {
      const description = pair[2].replace(/[.]$/, "");
      if (pairs.some(p=>p[1]!==pair[1] && similar(p[2],pair[2]))) continue;
      emit(f,"Which term matches this description: "+description+"?",pair[1],labels,
        pair[1]+" is the term linked to this description in the source.","Easy","Definition");
      continue;
    }
    const worked = text.match(/(\d+) divided by (\d+),? (?:which )?(?:is|equals) (\d+)\b/i);
    if (worked && +worked[2] && +worked[1]/+worked[2]===+worked[3]) {
      emit(f,"In the worked example, what is "+worked[1]+" divided by "+worked[2]+"?",worked[3],numbers,
        worked[2]+" multiplied by "+worked[3]+" equals "+worked[1]+".","Medium","Calculation");
      continue;
    }
    if (eq || /\.{2,}|\b\w\/\w\b|\.\s*\.\s*\.|\d,\s*\d,/.test(text) || !/[.!]$/.test(text) || text.length<24 || /[?]|\b(?:options|candidates must|directions|none of these)\b/i.test(text)) continue;
    const candidates = textTerms.filter(term => !used.has(norm(term)) && !words(topic.name).has(norm(term)) && !text.startsWith(term) &&
      text.toLowerCase().split(term.toLowerCase()).length===2 &&
      text.split(/[^\p{L}-]+/u).includes(term)).sort((a,b)=>
        Number(/ing$/.test(a))-Number(/ing$/.test(b)) || b.length-a.length || (counts.get(norm(b))||0)-(counts.get(norm(a))||0));
    for (const term of candidates) {
      const stem = text.replace(term, blank);
      const alternatives = textTerms.filter(t=>!text.toLowerCase().includes(t.toLowerCase()) && !/^(?:another|also|and|using|after|before)$/i.test(t));
      const [before, after] = stem.split(blank);
      if (facts.some(other=>other!==f && other.evidence.startsWith(before) && other.evidence.endsWith(after))) continue;
      if (emit(f,"Which word completes the source statement? "+stem,term,alternatives,
        "The missing word is “"+term+"”. The complete statement below shows how it is used.",
        "Easy","Recall")) break;
    }
  }
  return questions;
}

async function generateBank(document, topic, topics, papers) {
  const facts = collect(document,topic,topics,papers);
  if (!facts.length) return [];
  // Keep the section heading attached to its bullets during semantic retrieval.
  const batches = [];
  for (const f of facts) {
    f.input = f.group ? topic.name + ": " + f.evidence : f.evidence;
    if (!batches.length || batches.at(-1).length === 8) batches.push([]);
    batches.at(-1).push(f.input);
  }
  return buildBank(topic,facts,await retrieve(topic.name,batches));
}

function issue(bank) {
  return shuffle(bank).sort((a,b) => Number(Boolean(b.paper)) - Number(Boolean(a.paper))).map(({options, ...item}) => {
    const o = shuffle(options);
    return { ...item, o, a:o.indexOf(options[0]) };
  });
}

module.exports = { generateBank, issue };

